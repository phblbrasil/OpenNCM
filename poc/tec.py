"""Importa o consolidado oficial da Resolução Gecex 272/2021."""
from datetime import datetime
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

from openpyxl import load_workbook
from edicoes import revisar
from tipi import exigir

FONTE = "https://www.gov.br/mdic/pt-br/assuntos/camex/se-camex/strat/tarifas/vigentes/tarifas-vigentes"
INDICE = Path("tributos/ii.json")
PASTA = INDICE.with_suffix("")
ANEXOS = ["I", "II", "III", "IV", "V", "VI", "VIII", "IX", "X", "XI"]
NCM = re.compile(r"\d{4}\.\d{2}\.\d{2}")


def baixar(url):
    return subprocess.check_output(["curl", "-fsSL", "--proto", "=https", "--retry", "2",
                                    "--max-time", "90", "--max-filesize", "16000000", url])


def localizar(html):
    links = re.findall(r'href="(https://www.gov.br/mdic/[^"]+\.xlsx)"[^>]*>[^<]+</a>[^<]*?Anexos I a XI[^<]*?atualizada em (\d\d/\d\d/\d{4})', html)
    exigir(len(links) == 1, "Confira a publicação dos anexos da Resolução 272")
    url, data = links[0]
    return url, dia(data)


def dia(valor):
    if isinstance(valor, str):
        valor = datetime.strptime(valor.strip(), "%d/%m/%Y")
    return valor.date().isoformat()


def texto(valor):
    s = "" if valor is None else " ".join(str(valor).split())
    return None if s in ("", "-") else s


def taxa(valor):
    exigir(type(valor) in (float, int) and 0 <= valor <= 100, f"Alíquota inválida {valor}")
    return valor


def excecao(anexo, r):
    if anexo == "IV":
        descricao, valor, ato, obs, inicio, fim = r[2], r[3], r[6], r[7], r[9], r[10]
    elif anexo == "VI":
        descricao, valor, ato, obs, inicio, fim = r[2], r[3], r[6], None, r[7], r[8]
    elif anexo == "VIII":
        descricao, valor, ato, obs, inicio, fim = r[3], r[2], r[7], r[6], r[8], "-"
    else:
        descricao, valor, ato, obs, inicio, fim = r[3], r[2], r[8], None, r[6], r[7]
    inicio, fim = dia(inicio), None if fim == "-" else dia(fim)
    exigir((not fim or inicio <= fim) and texto(ato), f"Vigência ou ato inválido {r[0]}")
    ex = texto(r[1])
    exigir(not ex or ex.isdigit(), f"Ex inválido {ex}")
    return dict(anexo=anexo, ex=ex.zfill(3) if ex else None, descricao=texto(descricao),
                aliquota_percentual=taxa(valor), cota=texto(r[4]), unidade=texto(r[5]),
                inicio=inicio, fim=fim, ato=texto(ato), observacao=texto(obs),
                enquadramento=texto(r[8]) if anexo == "IV" else None)


def aeronautica(linhas, itens):
    # A ressalva de 8517.14* só pertence à primeira tabela.
    exigir(any(r[0] == "* Exceto os compreendidos no subitem 8517.14.31" for r in linhas),
           "Revisar ressalvas do Anexo III")
    tabela = 0
    prefixos = {}
    for r in linhas:
        if r[0] == "NCM":
            tabela += 1
            continue
        if not tabela or not any(r) or str(r[0]).startswith(("* Exceto", "TABELA 2")):
            continue
        for n in filter(None, r):
            exigir(n == "8517.14*" or re.fullmatch(r"\d{4}\.\d\d", n), f"Prefixo inválido {n}")
            prefixos.setdefault(n.replace(".", "")[:6], []).append((tabela, n.endswith("*")))
    exigir(tabela == 2 and len(prefixos) > 800, "Anexo III incompleto")
    for codigo, item in itens.items():
        item["tabelas_aeronauticas"] = [t for t, ressalva in prefixos.get(codigo[:6], [])
                                         if not ressalva or codigo != "85171431"]


def extrair(arquivo):
    with ZipFile(BytesIO(arquivo)) as z:
        exigir(sum(f.file_size for f in z.infolist()) < 100_000_000, "XLSX muito grande")
    w = load_workbook(BytesIO(arquivo), read_only=True, data_only=True)
    exigir([a.title.split()[1] for a in w] == ANEXOS, "Revisar anexos do MDIC")
    itens, notas = {}, {}
    for a, planilha in zip(ANEXOS, w):
        linhas = list(planilha.values)
        notas[a] = {"titulo": planilha.title, "atualizacao": texto(linhas[2 if a == "III" else 1][0])}
        if a == "III":
            aeronautica(linhas, itens)
            continue
        if a in ("IV", "V", "X", "XI"):
            notas[a]["condicoes"] = texto(linhas[2][0])
        pos = next(i for i, r in enumerate(linhas) if r[0] == "NCM")
        cab = list(map(texto, linhas[pos]))
        if a == "II":
            exigir(cab[5] == "Alíquota aplicada (%)", "Layout Anexo II")
        elif a != "I":
            coluna = 3 if a in ("IV", "VI") else 2
            exigir(cab[coluna] == "Alíquota (%)" and cab[4] == "Quota" and
                   cab[5].startswith("Unidade") and cab[5-coluna] == "Descrição", planilha.title)
        total = 0
        for r in linhas[pos+1:]:
            if not any(r):
                continue
            if a == "I" and (r[0] == "NCM" or r[2] is None and not NCM.fullmatch(str(r[0]).strip())):
                continue
            exigir(NCM.fullmatch(str(r[0]).strip()), f"NCM inválida {r[0]}")
            codigo = r[0].strip().replace(".", "")
            total += 1
            if a == "I":
                m = re.fullmatch(r"(\d+(?:[.,]\d+)?)(BK|BIT)?", str(r[2]))
                exigir(m and codigo not in itens, f"TEC ausente ou duplicada {codigo}")
                itens[codigo] = dict(tec_percentual=taxa(float(m[1].replace(",", "."))),
                                     categoria=m[2], anexo_ii=None, excecoes=[])
            elif a == "II":
                item = itens[codigo]
                exigir(not item["anexo_ii"] and r[2] == item["tec_percentual"], f"TEC divergente {codigo}")
                item["anexo_ii"] = dict(aliquota_percentual=taxa(r[5]), fundamento=texto(r[6]), atos=texto(r[7]))
            else:
                itens[codigo]["excecoes"].append(excecao(a, r))
        exigir(total >= {"I": 10000, "II": 9000}.get(a, 1), f"Anexo {a} incompleto")
    w.close()
    return itens, notas


def coletar(aprovacao=""):
    url, data = localizar(baixar(FONTE).decode())
    arquivo = baixar(url)
    itens, notas = extrair(arquivo)
    dados = dict(fonte=FONTE, arquivo=url, atualizacao=data, sha256_fonte=sha256(arquivo).hexdigest(),
                 anexos=notas, itens=itens)
    totais = dict(total_ncm=len(itens), total_excecoes=sum(len(i["excecoes"]) for i in itens.values()),
                  atualizacao=data)
    revisar(dados, aprovacao, INDICE, PASTA, Path(".coletas/proposta-ii"), totais)


if __name__ == "__main__":
    coletar(sys.argv[1] if len(sys.argv) > 1 else "")
