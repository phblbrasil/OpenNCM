"""Verificações para a publicação no GitHub Actions."""
import json
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import urlopen

URL = "https://openncm.pedrobrasil.com.br/v1/ncm.json"


def indexar(dados):
    itens = dados["itens"]
    indice = {item["codigo"]: item for item in itens}
    if len(indice) != len(itens) or len(indice) < 10000:
        raise ValueError("Tabela incompleta ou com duplicações")
    return indice


def validar_mudancas(anterior, nova):
    antes = indexar(anterior)
    depois = indexar(nova)
    alterados = sorted(c for c in antes.keys() | depois.keys() if antes.get(c) != depois.get(c))
    print(f"{len(alterados)} códigos afetados. Amostra: {alterados[:20]}")
    if nova["referencia"] < anterior["referencia"] or len(alterados) > len(antes) * 0.05:
        raise ValueError("Revisar a data ou a variação acima de 5% antes de publicar")


def verificar_publicacao(esperada, url=URL):
    for tentativa in range(15):
        if tentativa:
            time.sleep(20)
        try:
            with urlopen(url, timeout=12) as resposta:
                if json.load(resposta) == esperada:
                    print("Produção confirmada", url)
                    return
        except (OSError, ValueError) as erro:
            print(erro)
    raise RuntimeError("A tabela em produção diverge da coleta validada")


if __name__ == "__main__":
    atual = json.loads(Path("dados.json").read_bytes())
    if sys.argv[1] == "validar":
        base = subprocess.check_output(["git", "show", "HEAD:dados.json"])
        validar_mudancas(json.loads(base), atual)
    elif sys.argv[1] == "verificar":
        verificar_publicacao(atual)
    elif sys.argv[1] in ("tipi", "svrs", "is", "ii", "ex-tarifarios"):
        prefixo = "tributos/" + {"tipi": "ipi", "svrs": "ibs-cbs", "is": "is", "ii": "ii", "ex-tarifarios": "ex-tarifarios"}[sys.argv[1]]
        indice = json.loads(Path(prefixo + ".json").read_bytes())
        base_url = "https://openncm.pedrobrasil.com.br/v1/"
        verificar_publicacao(indice, base_url + prefixo + ".json")
        arquivo = prefixo + "/" + indice["ultima"] + ".json"
        verificar_publicacao(json.loads(Path(arquivo).read_bytes()), base_url + arquivo)
    else:
        raise SystemExit("Use validar, verificar, tipi, svrs, is, ii ou ex-tarifarios")
