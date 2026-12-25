from datetime import date
import json
import sqlite3

from atualizar import PASTA, URL, validar


def exportar(banco):
    referencia, bruto, sha = banco.execute("""
        SELECT referencia, bruto, sha FROM coletas JOIN arquivos USING (sha)
        ORDER BY id DESC LIMIT 1
    """).fetchone()
    itens = validar(bruto, date.fromisoformat(referencia))
    with banco:
        banco.execute("""CREATE TABLE IF NOT EXISTS nomenclatura (
            codigo TEXT PRIMARY KEY, descricao TEXT NOT NULL,
            descricao_completa TEXT NOT NULL, inicio TEXT, ato TEXT
        )""")
        banco.execute("DELETE FROM nomenclatura")
        for codigo, item in itens.items():
            caminho = [itens[codigo[:n]]["Descricao"].lstrip("- ")
                       for n in range(2, len(codigo) + 1) if codigo[:n] in itens]
            ato = f"{item['Tipo_Ato_Ini']} {item['Numero_Ato_Ini']}/{item['Ano_Ato_Ini']}"
            banco.execute("INSERT INTO nomenclatura VALUES (?, ?, ?, ?, ?)",
                          (codigo, item["Descricao"], " › ".join(caminho), item["Data_Inicio"], ato))
    banco.row_factory = sqlite3.Row
    linhas = banco.execute("SELECT * FROM nomenclatura WHERE length(codigo)=8 ORDER BY codigo")
    dados = {"referencia": referencia, "fonte": URL, "sha256_fonte": sha,
             "itens": [dict(linha) for linha in linhas]}
    destino = PASTA.parent / "dados.json"
    temporario = destino.with_suffix(".tmp")
    temporario.write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf8")
    temporario.replace(destino)


if __name__ == "__main__":
    with sqlite3.connect(PASTA / "ncm.sqlite") as banco:
        exportar(banco)
