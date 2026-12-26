"""Notifica apenas páginas públicas da tabela após a verificação de produção."""
import json
import os
import re
import subprocess
from pathlib import Path
from urllib.request import Request, urlopen

from producao import indexar

HOST = "openncm.pedrobrasil.com.br"
ORIGEM = "https://" + HOST
CHAVE = "e354b82505498f3770bf30aceef50e26"
ARQUIVO = f"/{CHAVE}.txt"


def paginas(itens):
    # Mesmas rotas, ordem, títulos e paginação de build.mjs.
    capitulos = {}
    for item in itens:
        codigo = item["codigo"]
        if not re.fullmatch("[0-9]{8}", codigo):
            raise ValueError("NCM inválida")
        partes = item["descricao_completa"].split(" › ")
        yield "/ncm/" + codigo, item
        nome, lista = capitulos.setdefault(codigo[:2], (partes[0], []))
        lista.append((codigo, partes[-2:]))
    nomes = [(cap, nome) for cap, (nome, _) in capitulos.items()]
    yield "/capitulos", nomes
    yield "/api", nomes
    yield "/", (nomes, len(itens), itens[:10])
    for cap, (nome, lista) in capitulos.items():
        for i in range(0, len(lista), 100):
            sufixo = f"-{i // 100 + 1}" if i else ""
            yield f"/capitulo/{cap}{sufixo}", (nome, len(lista), lista[i:i+100])


def mudancas(antes, depois):
    anterior = dict(paginas(antes))
    atual = dict(paginas(depois))
    return sorted(ORIGEM + rota for rota in anterior.keys() | atual.keys()
                  if anterior.get(rota) != atual.get(rota))


def enviar(urls):
    if not urls:
        print("Sem mudanças nas NCMs. Nenhuma notificação.")
        return False
    if len(urls) > 10000:
        raise ValueError("Revisar volume acima do limite por envio do IndexNow")
    with urlopen(ORIGEM + ARQUIVO, timeout=15) as resposta:
        if resposta.geturl() != ORIGEM + ARQUIVO or resposta.read().decode().strip() != CHAVE:
            raise ValueError("Chave IndexNow incorreta em produção")
    dados = dict(host=HOST, key=CHAVE, keyLocation=ORIGEM + ARQUIVO, urlList=urls)
    pedido = Request("https://api.indexnow.org/indexnow", json.dumps(dados).encode(),
                     {"Content-Type": "application/json; charset=utf-8"})
    with urlopen(pedido, timeout=30) as resposta:
        if resposta.status not in (200, 202) or resposta.geturl() != pedido.full_url:
            raise RuntimeError(f"Resposta inesperada do IndexNow: {resposta.status}")
        print(f"IndexNow HTTP {resposta.status}, {len(urls)} URLs recebidas")
    return True


if __name__ == "__main__":
    base = subprocess.check_output(["git", "show", "origin/indexnow-confirmado:dados.json"])
    antes = indexar(json.loads(base))
    depois = indexar(json.loads(Path("dados.json").read_bytes()))
    if enviar(mudancas(list(antes.values()), list(depois.values()))):
        (Path(os.environ["RUNNER_TEMP"]) / "indexnow-aceito").touch()
