"""Importa o conjunto público da SVRS sem executar scripts da página."""
from datetime import datetime
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from tipi import exigir, gravar, identificador

FONTE = "https://dfe-portal.svrs.rs.gov.br/Cff/ClassificacaoTributaria"
INDICE = Path("tributos/ibs-cbs.json")
PASTA = INDICE.with_suffix("")
SAIDA = Path(".coletas/proposta-svrs")
LIMITE = 16_000_000


def baixar():
    with urlopen(FONTE, timeout=50) as resposta:
        exigir(resposta.geturl() == FONTE, "Redirecionamento inesperado")
        html = resposta.read(LIMITE + 1)
    exigir(0 < len(html) <= LIMITE, "Tamanho inválido")
    return html


def vigencia(registro):
    inicio = datetime.fromisoformat(registro["DthIniVig"]).date().isoformat()
    fim = registro["DthFimVig"]
    if fim is not None:
        fim = datetime.fromisoformat(fim).date().isoformat()
        exigir(fim >= inicio, "Intervalo de vigência inválido")
    return {"inicio": inicio, "fim": fim}


def extrair(html):
    partes = re.split(r"\bvar\s+dadosOriginais\s*=\s*", html.decode("utf8"))
    exigir(len(partes) == 2, "Tabela da SVRS ausente ou ambígua")
    origem, _ = json.JSONDecoder().raw_decode(partes[1])
    csts, classes, itens = {}, {}, {}
    ids = set()
    for s in origem:
        cst = s["Cst"]
        exigir(re.fullmatch("[0-9]{3}", cst) and cst not in csts, "CST inválido ou repetido")
        csts[cst] = {"nome": s["NomeCst"], **vigencia(s)}
        for c in s["ClassificacoesTributarias"]:
            codigo = c["CodClassTrib"]
            exigir(re.fullmatch(cst + "[0-9]{3}", codigo) and codigo not in classes
                   and c["Cst"] == cst, "Classe duplicada ou incompatível com CST")
            exigir(type(c["IndNfe"]) is bool and c["NomeReduzido"], "Classe incompleta")
            for p in (c["PercRedIbs"], c["PercRedCbs"]):
                exigir(type(p) in (int, float) and 0 <= p <= 100, "Redução inválida")
            lei = c["TexUrlLegislacao"].strip()
            exigir(re.fullmatch(r"https://www\.planalto\.gov\.br/ccivil_03/leis/lcp/lcp214\.htm#art[0-9]+", lei),
                   "Revisar o novo formato do fundamento legal")
            classes[codigo] = {
                "cst": cst, "nome": c["NomeReduzido"], "descricao": c["NomeClassTrib"],
                "nfe": c["IndNfe"], "reducao_ibs_percentual": c["PercRedIbs"],
                "reducao_cbs_percentual": c["PercRedCbs"], "legislacao": lei,
                "publicacao": c["DthPublicacao"], **vigencia(c)
            }
            for a in c["Anexos"]:
                if a["TipoCodigo"] == "NBS":
                    continue
                ncm = a["CodNcmNbs"]
                exigir(a["TipoCodigo"] == "NCM" and re.fullmatch("[0-9]{8}", ncm),
                       "Tipo de código ou NCM inválido")
                chave = (codigo, a["CodIntProdServ"])
                exigir(chave not in ids and a["NroAnexo"] == c["NroAnexo"], "Anexo inconsistente")
                ids.add(chave)
                exigir(a["TipoPermissao"] in ("PERMITIDO", "VEDADO"), "Permissão desconhecida")
                itens.setdefault(ncm, []).append({
                    "cClassTrib": codigo, "id": chave[1], "permissao": a["TipoPermissao"],
                    "anexo_svrs": a["NroAnexo"], "item": a["NroItemAnexoLei"],
                    "descricao": a["DescItemAnexo"], "condicao": a["DescCondicao"],
                    "excecao": a["DescExcecao"], "observacao": a["Observacao"], **vigencia(a)
                })
    exigir(len(csts) >= 15 and len(classes) >= 150 and len(ids) >= 3500,
           "Volume da tabela abaixo do esperado")
    for lista in itens.values():
        lista.sort(key=lambda v: (v["cClassTrib"], v["id"]))
    return {"fonte": FONTE, "cst": csts, "classificacoes": classes, "itens": itens}


def diferencas(antes, depois):
    diff = {}
    for campo in ("cst", "classificacoes", "itens"):
        a, b = antes.get(campo, {}), depois[campo]
        diff[campo] = {k: [a.get(k), b.get(k)] for k in sorted(a.keys() | b.keys())
                       if a.get(k) != b.get(k)}
    return diff


def coletar(aprovacao=""):
    dados = extrair(baixar())
    versao = identificador(dados)
    indice = json.loads(INDICE.read_bytes()) if INDICE.exists() else {"versoes": []}
    ncms = {x["codigo"] for x in json.loads(Path("dados.json").read_bytes())["itens"]}
    ausentes = sorted(dados["itens"].keys() - ncms)
    print(versao, len(dados["cst"]), "CST,", len(dados["classificacoes"]), "classes,",
          sum(map(len, dados["itens"].values())), "vínculos NCM")
    print(len(ausentes), "códigos sem correspondência no Classif", ausentes[:15])
    arquivo = PASTA / (versao + ".json")
    dados["versao"] = versao
    if indice.get("ultima") == versao:
        exigir(json.loads(arquivo.read_bytes()) == dados, "Edição publicada inconsistente")
        exigir(not aprovacao or aprovacao == versao, "Hash divergente")
        return
    exigir(not arquivo.exists(), "Retorno a uma versão anterior. Conferir a fonte")
    antes = json.loads((PASTA / (indice["ultima"] + ".json")).read_bytes()) if indice["versoes"] else {}
    diff = diferencas(antes, dados)
    print("Alterações", {k: len(v) for k, v in diff.items()})
    gravar(SAIDA / (versao + ".json"), dados)
    gravar(SAIDA / (versao + "-diff.json"), {**diff, "sem_classif": ausentes})
    exigir(len(ausentes) <= len(dados["itens"]) * 0.05, "Divergência excessiva com o Classif")
    if not aprovacao:
        raise SystemExit("Nova edição aguardando revisão. Consulte o artefato SVRS.")
    exigir(aprovacao == versao, "Aprovação não corresponde à versão coletada")
    gravar(arquivo, dados)
    indice["ultima"] = versao
    indice["versoes"].insert(0, {
        "versao": versao, "fonte": FONTE,
        "publicada_em": datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat(),
        "total_cst": len(dados["cst"]), "total_classes": len(dados["classificacoes"]),
        "total_vinculos_ncm": sum(map(len, dados["itens"].values())),
    })
    gravar(INDICE, indice)


if __name__ == "__main__":
    coletar(sys.argv[1] if len(sys.argv) > 1 else "")
