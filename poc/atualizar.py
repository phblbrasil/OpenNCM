"""Coleta experimental da NCM brasileira. Somente biblioteca padrão."""
import hashlib
import json
import re
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

URL = "https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json"
PASTA = Path(__file__).resolve().parents[1] / ".coletas"
BRASILIA = timezone(timedelta(hours=-3))
CAMPOS = {"Codigo", "Descricao", "Data_Inicio", "Data_Fim",
          "Tipo_Ato_Ini", "Numero_Ato_Ini", "Ano_Ato_Ini"}


def baixar():
    for espera in (2, 8, None):
        try:
            with urlopen(URL, timeout=40) as resposta:
                if resposta.status != 200 or resposta.headers.get_content_type() != "application/json":
                    raise ValueError("Resposta inesperada do Classif")
                return resposta.read()
        except OSError as erro:
            if isinstance(erro, HTTPError) and erro.code < 500 and erro.code != 429:
                raise
            if espera is None:
                raise
            time.sleep(espera)


def data(valor):
    return datetime.strptime(valor, "%d/%m/%Y").date()


def validar(bruto, hoje):
    tabela = json.loads(bruto)
    referencia = data(tabela["Data_Ultima_Atualizacao_NCM"].removeprefix("Vigente em "))
    if referencia != hoje or not tabela["Ato"].strip():
        raise ValueError("Referência diferente de hoje ou ato ausente")
    registros = {}
    for item in tabela["Nomenclaturas"]:
        if item.keys() != CAMPOS or not all(isinstance(v, str) and v.strip() for v in item.values()):
            raise ValueError("Contrato de registro inesperado")
        codigo = item["Codigo"].replace(".", "")
        if not re.fullmatch(r"[0-9]{2}|[0-9]{4,8}", codigo) or codigo in registros:
            raise ValueError(f"Código inválido ou duplicado: {codigo}")
        if not data(item["Data_Inicio"]) <= referencia <= data(item["Data_Fim"]):
            raise ValueError(f"Vigência inconsistente: {codigo}")
        registros[codigo] = item
    # Limites conservadores para a carga inicial, baseados na amostra de dezembro.
    if sum(len(c) == 2 for c in registros) != 96 or sum(len(c) == 8 for c in registros) < 10000:
        raise ValueError("Quantidade inesperada de capítulos ou subitens")
    if any(c[:2] not in registros for c in registros):
        raise ValueError("Capítulo ausente")
    return registros


def comparar(antes, depois):
    alterados = {}
    for codigo in sorted(antes.keys() & depois.keys()):
        campos = sorted(k for k in CAMPOS if antes[codigo][k] != depois[codigo][k])
        if campos:
            alterados[codigo] = campos
    return {"incluidos": sorted(depois.keys() - antes.keys()),
            "retirados": sorted(antes.keys() - depois.keys()), "alterados": alterados}


def gravar(banco, bruto, instante):
    hoje = instante.astimezone(BRASILIA).date()
    registros = validar(bruto, hoje)
    canonico = json.dumps(registros, sort_keys=True, separators=(",", ":")).encode()
    versao = hashlib.sha256(canonico).hexdigest()
    original = hashlib.sha256(bruto).hexdigest()
    with banco:
        banco.execute("BEGIN IMMEDIATE")
        banco.execute("CREATE TABLE IF NOT EXISTS arquivos (sha TEXT PRIMARY KEY, bruto BLOB)")
        banco.execute("""CREATE TABLE IF NOT EXISTS coletas (
            id INTEGER PRIMARY KEY, instante TEXT, referencia TEXT, fonte TEXT,
            sha TEXT, versao TEXT, evento TEXT, diferencas TEXT)""")
        ultima = banco.execute("""SELECT instante, referencia, versao, bruto FROM coletas
            JOIN arquivos USING (sha) ORDER BY id DESC LIMIT 1""").fetchone()
        evento = "inicial"
        diff = {}
        if ultima:
            if instante <= datetime.fromisoformat(ultima[0]):
                raise ValueError("Coleta fora de ordem")
            evento = "sem mudança"
            if versao != ultima[2]:
                anterior = validar(ultima[3], datetime.fromisoformat(ultima[1]).date())
                diff = comparar(anterior, registros)
                if sum(map(len, diff.values())) > len(anterior) * 0.05:
                    raise ValueError("Mais de 5% de mudanças. Revisão necessária")
                evento = "alteração"
        banco.execute("INSERT OR IGNORE INTO arquivos VALUES (?, ?)", (original, bruto))
        banco.execute("""INSERT INTO coletas
            (instante, referencia, fonte, sha, versao, evento, diferencas)
            VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (instante.isoformat(), hoje.isoformat(), URL, original, versao, evento, json.dumps(diff)))
    return {"evento": evento, "referencia": hoje.isoformat(), "registros": len(registros),
            "subitens": sum(len(c) == 8 for c in registros), "versao": versao,
            "sha": original, "diferencas": diff}


if __name__ == "__main__":
    PASTA.mkdir(exist_ok=True)
    inicio = datetime.now(timezone.utc)
    arquivo = baixar()
    conexao = sqlite3.connect(PASTA / "ncm.sqlite", timeout=30)
    try:
        print(json.dumps(gravar(conexao, arquivo, inicio), ensure_ascii=False))
    finally:
        conexao.close()
