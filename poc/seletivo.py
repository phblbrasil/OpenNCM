"""Importa NCMIS, CSTIS e cClassTribIS do Portal Nacional da NF-e."""
from datetime import datetime
from hashlib import sha256
from html import unescape
from io import BytesIO
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urljoin
from zipfile import ZipFile

from openpyxl import load_workbook

from edicoes import revisar
from tipi import exigir

PORTAL = "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=%2FNJarYc9nus%3D"
LC = "https://www2.camara.leg.br/legin/fed/leicom/2025/leicomplementar-214-16-janeiro-2025-796905-normaatualizada-pl.html"
LEI = "https://www2.camara.leg.br/legin/fed/lei/2026/lei-15588-15-dezembro-2026-800522-publicacaooriginal-182546-pl.html"
INDICE = Path("tributos/is.json")
PASTA = INDICE.with_suffix("")
SAIDA = Path(".coletas/proposta-is")
COLUNAS = {
    "ncm": "NCM|EXTIPI|Descrição na TIPI|Linha do Anexo|pIS|Regra da Alíquota|adRemIS|uTrib|Fator na importação|Regra da base de cálculo do produto|ind_adRemIS|ind_qTrib|ind_gInfAlcool|dIniVig|dFimVig",
    "cst": "CST-IS|Descrição CST-IS|ind_gIS|ind_gRed|dIniVig|dFimVig",
    "classes": "CST-IS|Descrição CST-IS|cClassTribIS|Nome cClassTribIS|Descrição cClassTribIS|LC Redação|LC 214/25|Lei Redação|Lei 15.588/26|NCM Aplicável|Outras normas|Tipo de Alíquota|pIS|pRedIS|Regra de Redução|ind_gTribRegular|dIniVig|dFimVig|DataAtualização|indNFe|indNFCe|indDERE|indDIR|indDUIMP|Link|Regra da base de cálculo do cClassTribIS"
}


def baixar(url, cookies):
    # O Portal da NF-e negocia um cookie de sessão antes de entregar os arquivos.
    return subprocess.check_output([
        "curl", "-fsSL", "--proto", "=https", "--max-redirs", "6", "--retry", "2",
        "--max-time", "60", "--max-filesize", "8000000", "-b", cookies, "-c", cookies, url
    ])


def localizar(html):
    links = {}
    for url, titulo, data in re.findall(
        r'href="(exibirArquivo\.aspx\?conteudo=[A-Za-z0-9%+/=]+)"[^>]*>\s*<span[^>]*>'
        r'Tabela de (NCM|Classificação Tributária) do Imposto Seletivo - Publicada em (\d\d/\d\d/\d{4})',
        unescape(html.decode("utf8")), flags=re.I
    ):
        tipo = "ncm" if titulo.upper() == "NCM" else "classes"
        dia = datetime.strptime(data, "%d/%m/%Y").date().isoformat()
        if tipo not in links or dia > links[tipo]["publicacao"]:
            links[tipo] = {"arquivo": urljoin(PORTAL, url), "publicacao": dia}
    exigir(set(links) == {"classes", "ncm"}, "Tabelas do IS não localizadas no Portal NF-e")
    return links


def trechos(html, cortes):
    texto = " ".join(unescape(re.sub("<[^>]+>", " ", html.decode("utf8"))).split())
    partes = []
    for inicio, fim in cortes:
        a = texto.index(inicio)
        b = texto.index(fim, a + len(inicio))
        partes.append(texto[a:b])
    return sha256("\n".join(partes).encode()).hexdigest()


def ler(arquivo, folhas):
    with ZipFile(BytesIO(arquivo)) as z:
        exigir(sum(i.file_size for i in z.infolist()) <= 16000000, "Planilha muito grande")
    wb = load_workbook(BytesIO(arquivo), read_only=True, keep_links=False)
    try:
        exigir(len(wb.worksheets) == len(folhas), "Planilhas inesperadas")
        for folha, nome in zip(wb.worksheets, folhas):
            exigir(folha.max_row <= 5000 and folha.max_column <= 50, "Dimensões inesperadas")
            linhas = iter(folha.values)
            exigir(list(next(linhas)) == COLUNAS[nome].split("|"), "Cabeçalho alterado em " + nome)
            yield [r for r in linhas if any(v is not None for v in r)]
    finally:
        wb.close()


def vigencia(inicio, fim):
    exigir(isinstance(inicio, datetime) and (fim is None or fim >= inicio), "Vigência inválida")
    return {"inicio": inicio.date().isoformat(), "fim": fim.date().isoformat() if fim else None}


def numero(valor):
    if valor is not None:
        exigir(type(valor) in (int, float) and 0 <= valor <= 1000, "Valor fiscal inválido")
    return valor


def extrair(produtos, classes, situacoes):
    itens, classificacoes, cst = {}, {}, {}
    for codigo, nome, gis, red, inicio, fim in situacoes:
        exigir(re.fullmatch("[0-9]{3}", codigo) and codigo not in cst, "CSTIS inválido")
        cst[codigo] = {"nome": nome, "ind_gIS": gis, "ind_gRed": red, **vigencia(inicio, fim)}
    for r in classes:
        cod, nome, classe = r[:3]
        exigir(cod in cst and nome == cst[cod]["nome"] and re.fullmatch(cod + "[0-9]{3}", classe)
               and classe not in classificacoes, "cClassTribIS inconsistente")
        exigir(r[9] in ("todos", "não se aplica") or re.fullmatch(r"[0-9]{4,8}(;\s*[0-9]{4,8})*", r[9]),
               "Revisar o filtro de NCM")
        exigir(all(i in (0, 1) for i in r[19:24]), "Indicadores de documento inválidos")
        alerta = None
        regra = r[14]
        if isinstance(regra, datetime):
            alerta = "A fonte traz uma data no campo de redução. Consulte a legislação antes de aplicar."
            regra = None
        classificacoes[classe] = {
            "cst": cod, "nome": r[3], "descricao": r[4], "lc_214": r[6], "lei_15588": r[8],
            "ncm_aplicavel": r[9], "outras_normas": r[10], "tipo_aliquota": r[11],
            "pIS": numero(r[12]), "pRedIS": numero(r[13]), "regra_reducao": regra, "alerta": alerta,
            "ind_gTribRegular": r[15], "nfe": bool(r[19]), "nfce": bool(r[20]),
            "dere": bool(r[21]), "dir": bool(r[22]), "duimp": bool(r[23]),
            "base_calculo": r[25], **vigencia(*r[16:18])
        }
    for r in produtos:
        codigo, ex = r[:2]
        exigir(re.fullmatch("[0-9]{8}", codigo) and (ex is None or re.fullmatch("[0-9]{2}", ex)),
               "NCMIS ou EXTIPI inválido")
        exigir(r[4] is not None or r[5], "Alíquota sem valor nem regra")
        exigir(bool(r[10]) == (r[6] is not None) == bool(r[7]), "Valor específico sem unidade")
        lista = itens.setdefault(codigo, [])
        linha = {"ex": ex, "descricao": r[2], "linha_anexo": r[3], "pIS": numero(r[4]),
                 "regra_aliquota": r[5], "adRemIS": numero(r[6]), "uTrib": r[7],
                 "fator_importacao": numero(r[8]), "base_calculo": r[9],
                 "ind_adRemIS": r[10], "ind_qTrib": r[11], "ind_gInfAlcool": r[12],
                 **vigencia(*r[13:15])}
        for anterior in lista:
            if anterior["ex"] == ex:
                exigir((anterior["fim"] or "9999") < linha["inicio"]
                       or (linha["fim"] or "9999") < anterior["inicio"], "Vigências sobrepostas")
        lista.append(linha)
    for lista in itens.values():
        lista.sort(key=lambda v: (v["ex"] or "", v["inicio"]))
    exigir(len(itens) >= 100 and len(cst) >= 5 and len(classificacoes) >= 35, "Tabela incompleta")
    return {"itens": itens, "cst": cst, "classificacoes": classificacoes}


def coletar(aprovacao=""):
    with TemporaryDirectory() as tmp:
        cookies = str(Path(tmp) / "sessao")
        fontes = localizar(baixar(PORTAL, cookies))
        arquivos = {}
        for tipo, meta in fontes.items():
            arquivos[tipo] = baixar(meta["arquivo"], cookies)
            meta["sha256"] = sha256(arquivos[tipo]).hexdigest()
        fontes["lc214"] = {"url": LC, "sha256_trechos": trechos(baixar(LC, cookies), [
            ("Art. 409. Fica instituído", "Art. 439."), ("ANEXO XVII BENS E SERVIÇOS", "ANEXO XVIII")])}
        fontes["lei15588"] = {"url": LEI, "sha256_trechos": trechos(baixar(LEI, cookies), [
            ("Art. 17. Este Capítulo", "Art. 35."), ("Art. 40. Esta lei", "Brasília, 15 de dezembro")])}
    produtos, = ler(arquivos["ncm"], ["ncm"])
    classes, situacoes = ler(arquivos["classes"], ["classes", "cst"])
    dados = {"fonte": PORTAL, "fontes": fontes, **extrair(produtos, classes, situacoes)}
    revisar(dados, aprovacao, INDICE, PASTA, SAIDA)


if __name__ == "__main__":
    coletar(sys.argv[1] if len(sys.argv) > 1 else "")
