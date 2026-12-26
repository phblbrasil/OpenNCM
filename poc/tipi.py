"""Extrai a TIPI publicada pela Receita. Só promove uma edição revisada pelo hash."""
from datetime import datetime
from hashlib import sha256
from html.parser import HTMLParser
from io import BytesIO
import json
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree as ET
from zipfile import ZipFile
from zoneinfo import ZoneInfo

FONTE = "https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/tipi-tabela-de-incidencia-do-imposto-sobre-produtos-industrializados"
PASTA = Path("tributos/ipi")
INDICE = PASTA.parent / "ipi.json"
SAIDA = Path(".coletas/tipi")
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
CODIGO = re.compile(r"[0-9]{4}\.[0-9]{2}\.[0-9]{2}")
EX = re.compile(r"Ex (\d{2})\s*[-‐–]\s*(.+)")
LIMITE = 12_000_000


def exigir(condicao, mensagem):
    if not condicao:
        raise ValueError(mensagem)


class Pagina(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}
        self.titulo = ""
        self.em_titulo = False

    def handle_starttag(self, tag, attrs):
        if tag in ("h2", "h3", "h4"):
            self.titulo = ""
            self.em_titulo = True
        if tag == "a":
            url = urljoin(FONTE, dict(attrs).get("href") or "")
            if ".docx" in url.lower() and "tipi" in self.titulo.lower():
                self.links[url] = " ".join(self.titulo.split())

    def handle_endtag(self, tag):
        if tag in ("h2", "h3", "h4"):
            self.em_titulo = False

    def handle_data(self, data):
        if self.em_titulo:
            self.titulo += data


def oficial(url):
    u = urlsplit(url)
    exigir(u.scheme == "https" and u.netloc == "www.gov.br"
           and u.path.startswith("/receitafederal/"), "Origem da Receita não reconhecida")


def baixar(url):
    oficial(url)
    with urlopen(url, timeout=50) as resposta:
        oficial(resposta.geturl())
        dados = resposta.read(LIMITE + 1)
    exigir(0 < len(dados) <= LIMITE, "Tamanho inesperado da resposta")
    return dados


def texto(celula):
    partes = []
    for p in celula.findall(W + "p"):
        linha = ""
        for run in p.iter(W + "r"):
            trecho = "".join(t.text or "" for t in run.iter(W + "t"))
            estilo = run.find(W + "rPr/" + W + "vertAlign")
            if estilo is not None:
                mapa = {"superscript": "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "subscript": "₀₁₂₃₄₅₆₇₈₉₊₋"}
                digitos = mapa.get(estilo.get(W + "val"))
                if digitos:
                    trecho = trecho.translate(str.maketrans("0123456789+-", digitos))
            linha += trecho
        partes.append(linha)
    return " ".join(" ".join(partes).split())


def aliquota(valor):
    if valor == "NT":
        return {"situacao": "nao_tributado", "aliquota_percentual": None}
    exigir(re.fullmatch(r"\d{1,3}(,\d{1,4})?", valor), f"Alíquota inválida {valor!r}")
    return {"situacao": "aliquota", "aliquota_percentual": float(valor.replace(",", "."))}


def ler_linhas(linhas, itens):
    codigo = None
    for campos in linhas:
        if len(campos) != 3:
            exigir(not any(campos), f"Linha inesperada {campos[:1]}")
            continue
        chave, descricao, valor = campos
        if CODIGO.fullmatch(chave):
            codigo = chave.replace(".", "")
            exigir(codigo not in itens and descricao, f"NCM duplicada ou incompleta {codigo}")
            itens[codigo] = {"descricao": descricao, **aliquota(valor), "excecoes": []}
        elif not chave and (valor or descricao.startswith("Ex ")):
            ex = EX.fullmatch(descricao)
            exigir(codigo and ex, f"Ex órfão ou inválido {descricao[:45]}")
            lista = itens[codigo]["excecoes"]
            exigir(all(i["ex"] != ex[1] for i in lista), f"Ex repetido em {codigo}")
            lista.append({"ex": ex[1], "descricao": ex[2], **aliquota(valor)})
        else:
            exigir(not valor, f"Código inesperado {chave}")
            codigo = None


def extrair(bruto):
    itens = {}
    with ZipFile(BytesIO(bruto)) as z:
        exigir(z.getinfo("word/document.xml").file_size <= 60_000_000, "DOCX muito grande")
        xml = z.read("word/document.xml")
    exigir(b"<!DOCTYPE" not in xml and b"<!ENTITY" not in xml, "Declaração XML inválida")
    for _, tabela in ET.iterparse(BytesIO(xml)):
        if tabela.tag != W + "tbl":
            continue
        linhas = [[texto(c) for c in r.findall(W + "tc")] for r in tabela.findall(W + "tr")]
        if linhas and linhas[0][:2] == ["NCM", "DESCRIÇÃO"]:
            exigir(len(linhas[0]) == 3 and linhas[0][2].replace(" ", "") == "ALÍQUOTA(%)",
                   "Cabeçalho de alíquota desconhecido")
            exigir(tabela.find(".//" + W + "strike") is None and tabela.find(".//" + W + "del") is None,
                   "Há revisões na tabela. Revisar o extrator")
            ler_linhas(linhas[1:], itens)
        tabela.clear()
    exigir(len(itens) >= 10000 and sum(len(i["excecoes"]) for i in itens.values()) >= 400,
           "Cobertura da TIPI insuficiente")
    return itens


def gravar(arquivo, obj):
    arquivo.parent.mkdir(exist_ok=True, parents=True)
    arquivo.write_bytes((json.dumps(obj, ensure_ascii=False, indent=1) + "\n").encode())


def identificador(dados):
    return sha256(json.dumps(dados, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def coletar(aprovacao=""):
    pagina = Pagina()
    pagina.feed(baixar(FONTE).decode("utf8"))
    exigir(pagina.links, "Nenhum DOCX da TIPI localizado")
    indice = json.loads(INDICE.read_bytes()) if INDICE.exists() else {"versoes": []}
    anteriores = {v["versao"]: v for v in indice["versoes"]}
    antes = json.loads((PASTA / (indice["ultima"] + ".json")).read_bytes())["itens"] if anteriores else {}
    ncms = {i["codigo"] for i in json.loads(Path("dados.json").read_bytes())["itens"]}
    candidatas = {}
    encontradas = set()
    for url, titulo in pagina.links.items():
        bruto = baixar(url)
        sha = sha256(bruto).hexdigest()
        itens = extrair(bruto)
        dados = {"edicao": titulo, "fonte": FONTE, "arquivo": url, "sha256_fonte": sha, "itens": itens}
        versao = identificador(dados)
        encontradas.add(versao)
        dados["versao"] = versao
        print(titulo, versao, len(itens), "códigos,", sum(len(i["excecoes"]) for i in itens.values()), "Ex")
        if versao in anteriores:
            exigir(json.loads((PASTA / (versao + ".json")).read_bytes()) == dados,
                   "Versão publicada inconsistente")
            continue
        alteracoes = {k: [antes.get(k), itens.get(k)] for k in sorted(antes.keys() | itens.keys())
                      if antes.get(k) != itens.get(k)}
        gravar(SAIDA / (versao + ".json"), dados)
        gravar(SAIDA / (versao + "-diff.json"), {"alteracoes": alteracoes,
               "sem_tipi": sorted(ncms - itens.keys()), "sem_classif": sorted(itens.keys() - ncms)})
        exigir(len(ncms & itens.keys()) >= 0.95 * len(ncms), "Divergência excessiva com o Classif")
        print(len(alteracoes), "mudanças. Conferir também as notas do documento original.")
        candidatas[versao] = dados
    if aprovacao:
        exigir(aprovacao in candidatas, "A edição aprovada não corresponde à nova coleta")
        dados = candidatas[aprovacao]
        exigir(not (PASTA / (aprovacao + ".json")).exists(), "Arquivo já existe")
        gravar(PASTA / (aprovacao + ".json"), dados)
        meta = {k: v for k, v in dados.items() if k != "itens"}
        meta["publicada_em"] = datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
        indice["versoes"].insert(0, meta)
        indice["ultima"] = aprovacao
        gravar(INDICE, indice)
    elif candidatas:
        raise SystemExit("Nova edição aguardando revisão. Consulte o artefato TIPI.")
    elif indice.get("ultima") not in encontradas:
        raise SystemExit("Edição de referência ausente na página oficial")


if __name__ == "__main__":
    coletar(sys.argv[1] if len(sys.argv) > 1 else "")
