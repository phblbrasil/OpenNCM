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


def mudancas_ipi(antes, depois, codigos):
    urls = {ORIGEM + "/tipi"}
    for codigo in codigos:
        if antes.get(codigo) != depois.get(codigo):
            urls.add(ORIGEM + "/ncm/" + codigo)
    return urls


def notificacoes_ipi(codigos):
    arquivo = "tributos/ipi.json"
    ref = "origin/indexnow-confirmado"
    anterior = {}
    atual = json.loads(Path(arquivo).read_bytes())
    if subprocess.check_output(["git", "ls-tree", ref, "--", arquivo]):
        versao = json.loads(subprocess.check_output(["git", "show", ref + ":" + arquivo]))["ultima"]
        if versao == atual["ultima"]:
            return set()
        anterior = json.loads((Path("tributos/ipi") / (versao + ".json")).read_bytes())["itens"]
    nova = json.loads((Path("tributos/ipi") / (atual["ultima"] + ".json")).read_bytes())["itens"]
    return mudancas_ipi(anterior, nova, codigos)


def notificacoes_fiscais(tipo, antes, depois):
    arquivo = f"tributos/{tipo}.json"
    ref = "origin/indexnow-confirmado"
    atual = json.loads(Path(arquivo).read_bytes())["ultima"]
    anterior = None
    if subprocess.check_output(["git", "ls-tree", ref, "--", arquivo]):
        anterior = json.loads(subprocess.check_output(["git", "show", ref + ":" + arquivo]))["ultima"]
    if anterior == atual and antes == depois:
        return set()
    # Reutiliza a seleção da API para detectar inclusive início e fim de vigência.
    rotas = subprocess.check_output(["node", "poc/urls_fiscais.mjs", tipo, anterior or "", antes, depois])
    return {ORIGEM + rota for rota in json.loads(rotas)}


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
    antiga = json.loads(base)
    atual = json.loads(Path("dados.json").read_bytes())
    antes, depois = indexar(antiga), indexar(atual)
    urls = sorted(set(mudancas(list(antes.values()), list(depois.values())))
                  | notificacoes_ipi(depois)
                  | notificacoes_fiscais("ibs-cbs", antiga["referencia"], atual["referencia"])
                  | notificacoes_fiscais("ex-tarifarios", antiga["referencia"], atual["referencia"])
                  | notificacoes_fiscais("ii", antiga["referencia"], atual["referencia"])
                  | notificacoes_fiscais("is", antiga["referencia"], atual["referencia"]))
    for inicio in range(0, len(urls), 10000):
        enviar(urls[inicio:inicio+10000])
    if urls:
        (Path(os.environ["RUNNER_TEMP"]) / "indexnow-aceito").touch()
    else:
        print("Sem alterações nas fichas ou tabelas tributárias.")
