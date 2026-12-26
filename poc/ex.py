"""Base completa vinculada pelo painel público de Ex-tarifários da SDIC."""
from collections import Counter
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import subprocess
import sys
from zipfile import ZipFile

from openpyxl import load_workbook
from edicoes import revisar
from tec import NCM, dia, texto
from tipi import exigir

FONTE = "https://www.gov.br/mdic/pt-br/assuntos/sdic/ex-tarifario/estatisticas/ex-tarifarios-vigentes"
LEIS = "https://www.gov.br/mdic/pt-br/assuntos/sdic/ex-tarifario/legislacao/legislacao-ex-tarifario"
PAINEL = "a6a66832-4e28-4d18-9ebb-8dc698798bc9"
RELATORIO = f"https://wabi-brazil-south-b-primary-api.analysis.windows.net/public/reports/{PAINEL}/modelsAndExploration?preferReadOnlySession"
INDICE = Path("tributos/ex-tarifarios.json")
PASTA = INDICE.with_suffix("")
COLUNAS = ["NCM", "EX", "DESCRIÇÃO", "Ato Legal", "ANEXO", "Resolução de Inclusão",
           "Início da vigência", "Fim da vigência", "Resolução de Revogação"]
ATOS = {f"Resolução Gecex nº {n}, de 28 de agosto de 2025": tipo for n, tipo in [(780, "BK"), (781, "BIT")]}


def baixar(url, *opcoes):
    return subprocess.check_output(["curl", "-fsSL", "--proto", "=https", "--retry", "2",
                                    "--max-time", "90", "--max-filesize", "25000000", *opcoes, url])


def localizar():
    import base64
    import json
    pagina = baixar(FONTE).decode()
    ids = re.findall(r'<iframe[^>]*src="https://app\.powerbi\.com/view\?r=([\w=-]+)', pagina)
    exigir(len(ids) == 1 and json.loads(base64.urlsafe_b64decode(ids[0] + "==="))["k"] == PAINEL,
           "O painel da SDIC mudou. Revise a fonte.")
    relatorio = baixar(RELATORIO, "-H", "X-PowerBI-ResourceKey: " + PAINEL).decode()
    links = set(re.findall(r"https://docs\.google\.com/spreadsheets/d/([\w-]+)", relatorio))
    exigir(len(links) == 1, "Confira o link Acessar Base Completa no painel da SDIC")
    return links.pop()


def extrair(linhas):
    exigir(list(next(linhas)[:9]) == COLUNAS, "Layout dos Ex-tarifários mudou")
    itens = {}
    for r in linhas:
        if not any(r):
            continue
        ncm, ex, descricao, ato, anexo, inclusao, inicio, fim, revogacao = r[:9]
        exigir(NCM.fullmatch(str(ncm)) and re.fullmatch(r"\d{1,3}", str(ex)), "NCM ou Ex inválido")
        exigir(ato in ATOS and anexo == "Único" and not revogacao, f"Revisar ato ou revogação {ncm}")
        inicio, fim = dia(inicio), dia(fim)
        exigir(inicio <= fim and texto(descricao) and texto(inclusao), f"Ex incompleto {ncm}")
        registro = dict(tipo=ATOS[ato], ex=str(ex).zfill(3), descricao=texto(descricao),
                        ato=ato, inclusao=texto(inclusao), inicio=inicio, fim=fim,
                        aliquota_condicional_percentual=0)
        itens.setdefault(ncm.replace(".", ""), []).append(registro)
    for registros in itens.values():
        registros.sort(key=lambda r: (r["ex"], r["inicio"], r["inclusao"], r["descricao"]))
        for i, a in enumerate(registros):
            for b in registros[i+1:]:
                if a["ex"] != b["ex"]:
                    break
                exigir(a != b, "Duplicação idêntica de Ex")
                if a["fim"] >= b["inicio"]:
                    for r in (a, b):
                        r["aliquota_condicional_percentual"] = None
                        r["alerta"] = "NCM e Ex com registros sobrepostos na fonte. Confira os atos no Diário Oficial."
    return itens


def conferir_interrupcoes(linhas, itens):
    # Uma combinação NCM/Ex pode ser reutilizada em atos diferentes.
    cab = next(linhas)
    exigir(cab[5] == "Data de interrupção da vigência" and cab[6] == "TIPO",
           "Revisar o layout da aba de revogações")
    for r in linhas:
        if not r[0]:
            continue
        codigo, ex, data = str(r[0]).replace(".", ""), str(r[1]).zfill(3), dia(r[5])
        for atual in itens.get(codigo, []):
            if atual["ex"] == ex and atual["tipo"] == r[6] and atual["inicio"] < data <= atual["fim"]:
                atual["aliquota_condicional_percentual"] = None
                atual["alerta"] = "Há interrupção de outro registro com a mesma chave no período. Confira os atos."
                atual.setdefault("interrupcoes", []).append(dict(data=data, motivo=texto(r[3]), ato=texto(r[4])))


def coletar(aprovacao=""):
    chave = localizar()
    arquivo = baixar("https://drive.google.com/uc?export=download&id=" + chave)
    with ZipFile(BytesIO(arquivo)) as z:
        exigir(sum(f.file_size for f in z.infolist()) < 120_000_000, "Planilha muito grande")
    w = load_workbook(BytesIO(arquivo), read_only=True, data_only=True)
    exigir(w.sheetnames == ["Planilha1", "REVOGAÇÕES"], "Revisar abas da SDIC")
    itens = extrair(iter(w["Planilha1"].values))
    conferir_interrupcoes(iter(w["REVOGAÇÕES"].values), itens)
    modificado = dia(w.properties.modified)
    w.close()
    totais = Counter(r["tipo"] for grupo in itens.values() for r in grupo)
    exigir(totais["BK"] >= 7000 and totais["BIT"] >= 700, "Base incompleta ou mudança ampla")
    dados = dict(fonte=FONTE, legislacao=LEIS, arquivo="https://docs.google.com/spreadsheets/d/" + chave,
                 sha256_fonte=sha256(arquivo).hexdigest(), arquivo_modificado_em=modificado, itens=itens)
    revisar(dados, aprovacao, INDICE, PASTA, Path(".coletas/proposta-ex"),
            dict(total_ncm=len(itens), total_bk=totais["BK"], total_bit=totais["BIT"],
                 arquivo_modificado_em=modificado))


if __name__ == "__main__":
    coletar(sys.argv[1] if len(sys.argv) > 1 else "")
