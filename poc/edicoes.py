"""Revisão de edições tributárias por hash do conteúdo normalizado."""
from datetime import datetime
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from tipi import exigir, gravar, identificador


def diferencas(antes, depois):
    diff = {}
    for campo in ("cst", "classificacoes", "itens"):
        a, b = antes.get(campo, {}), depois[campo]
        diff[campo] = {k: [a.get(k), b.get(k)] for k in sorted(a.keys() | b.keys())
                       if a.get(k) != b.get(k)}
    for chave, valor in depois.items():
        if chave not in diff and antes.get(chave) != valor:
            diff[chave] = [antes.get(chave), valor]
    return diff


def revisar(dados, aprovacao, indice_path, pasta, saida):
    versao = identificador(dados)
    indice = json.loads(indice_path.read_bytes()) if indice_path.exists() else {"versoes": []}
    ncms = {x["codigo"] for x in json.loads(Path("dados.json").read_bytes())["itens"]}
    ausentes = sorted(dados["itens"].keys() - ncms)
    print(versao, len(dados["cst"]), "CST,", len(dados["classificacoes"]), "classes,",
          sum(map(len, dados["itens"].values())), "vínculos NCM")
    print(len(ausentes), "códigos sem correspondência no Classif", ausentes[:15])
    arquivo = pasta / (versao + ".json")
    dados = {**dados, "versao": versao}
    if indice.get("ultima") == versao:
        exigir(json.loads(arquivo.read_bytes()) == dados, "Edição publicada inconsistente")
        exigir(not aprovacao or aprovacao == versao, "Hash divergente")
        return
    exigir(not arquivo.exists(), "Retorno a uma versão anterior. Conferir a fonte")
    antes = json.loads((pasta / (indice["ultima"] + ".json")).read_bytes()) if indice["versoes"] else {}
    diff = diferencas(antes, dados)
    print("Alterações", {k: len(v) for k, v in diff.items()})
    gravar(saida / (versao + ".json"), dados)
    gravar(saida / (versao + "-diff.json"), {**diff, "sem_classif": ausentes})
    exigir(len(ausentes) <= len(dados["itens"]) * 0.05, "Divergência excessiva com o Classif")
    if not aprovacao:
        raise SystemExit("Nova edição aguardando revisão. Consulte o artefato do workflow.")
    exigir(aprovacao == versao, "Aprovação não corresponde à versão coletada")
    gravar(arquivo, dados)
    indice["ultima"] = versao
    indice["versoes"].insert(0, {
        "versao": versao, "fonte": dados["fonte"],
        "publicada_em": datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat(),
        "total_cst": len(dados["cst"]), "total_classes": len(dados["classificacoes"]),
        "total_vinculos_ncm": sum(map(len, dados["itens"].values())),
    })
    gravar(indice_path, indice)
