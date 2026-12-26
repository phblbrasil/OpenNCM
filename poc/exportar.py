from datetime import date
import json
import re
import sqlite3

from atualizar import PASTA, URL, validar


INDICES = {
    "sup": str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻"),
    "sub": str.maketrans("0123456789+-", "₀₁₂₃₄₅₆₇₈₉₊₋"),
}


def texto_ncm(descricao):
    """Converte a tipografia do Classif sem interpretar HTML no navegador."""
    texto = re.sub(r"</?i>", "", descricao, flags=re.I)
    texto = re.sub(r"<(sup|sub)>([0-9+\s-]+)</\1>",
                   lambda m: m[2].translate(INDICES[m[1].lower()]), texto, flags=re.I)
    if re.search(r"</?[a-zA-Z][^>]*>", texto):
        raise ValueError("Marcação desconhecida na descrição do Classif")
    return texto


def exportar(banco):
    referencia, bruto, sha = banco.execute("""
        SELECT referencia, bruto, sha FROM coletas JOIN arquivos USING (sha)
        ORDER BY id DESC LIMIT 1
    """).fetchone()
    itens = validar(bruto, date.fromisoformat(referencia))
    descricoes = {codigo: texto_ncm(item["Descricao"]) for codigo, item in itens.items()}
    with banco:
        banco.execute("""CREATE TABLE IF NOT EXISTS nomenclatura (
            codigo TEXT PRIMARY KEY, descricao TEXT NOT NULL,
            descricao_completa TEXT NOT NULL, inicio TEXT, ato TEXT
        )""")
        banco.execute("DELETE FROM nomenclatura")
        for codigo, item in itens.items():
            caminho = [descricoes[codigo[:n]].lstrip("- ")
                       for n in range(2, len(codigo) + 1) if codigo[:n] in itens]
            ato = f"{item['Tipo_Ato_Ini']} {item['Numero_Ato_Ini']}/{item['Ano_Ato_Ini']}"
            banco.execute("INSERT INTO nomenclatura VALUES (?, ?, ?, ?, ?)",
                          (codigo, descricoes[codigo], " › ".join(caminho), item["Data_Inicio"], ato))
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
