"""Reproduz cenários em memória a partir de uma coleta real."""
import json
import sqlite3
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch
from urllib.error import HTTPError

import atualizar
from exportar import texto_ncm


class TesteDescricao(unittest.TestCase):
    def test_tipografia_classif(self):
        self.assertEqual(texto_ncm("<i>waffles</i> e <i>wafers</i>:"), "waffles e wafers:")
        self.assertEqual(texto_ncm("10 m<sup>2</sup> e CO<sub>2</sub>"), "10 m² e CO₂")
        self.assertEqual(texto_ncm("C<sub>12</sub> e 10<sup>-</sup><sup>6</sup>"), "C₁₂ e 10⁻⁶")
        self.assertEqual(texto_ncm("teor < 5%"), "teor < 5%")
        with self.assertRaises(ValueError):
            texto_ncm("<span>revisar</span>")


class TesteColeta(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        arquivo = atualizar.PASTA / "ncm.sqlite"
        banco = sqlite3.connect(arquivo.as_uri() + "?mode=ro", uri=True)
        try:
            instante, cls.bruto = banco.execute(
                "SELECT instante, bruto FROM coletas JOIN arquivos USING (sha) ORDER BY id DESC LIMIT 1"
            ).fetchone()
            cls.inicio = datetime.fromisoformat(instante)
        finally:
            banco.close()

    def setUp(self):
        self.banco = sqlite3.connect(":memory:")
        self.addCleanup(self.banco.close)
        self.base = atualizar.gravar(self.banco, self.bruto, self.inicio)
        self.tabela = json.loads(self.bruto)
        self.linhas = self.tabela["Nomenclaturas"]

    def repetir(self):
        return atualizar.gravar(self.banco, json.dumps(self.tabela).encode(),
                                self.inicio + timedelta(seconds=1))

    def test_ordem_e_metadados(self):
        self.linhas.reverse()
        self.tabela["Ato"] = "Cabeçalho de teste"
        resultado = self.repetir()
        self.assertEqual(resultado["versao"], self.base["versao"])
        self.assertNotEqual(resultado["sha"], self.base["sha"])
        self.assertEqual(resultado["evento"], "sem mudança")

    def test_diferencas(self):
        antigos = [r for r in self.linhas if len(r["Codigo"]) == 10]
        retirado = antigos[0]["Codigo"].replace(".", "")
        self.assertFalse(any(r["Codigo"] == "0101.99.99" for r in antigos))
        antigos[0]["Codigo"] = "0101.99.99"
        antigos[1]["Descricao"] += " teste"
        antigos[2]["Numero_Ato_Ini"] += "1"
        antigos[3]["Data_Inicio"] = "01/01/1996"
        diff = self.repetir()["diferencas"]
        self.assertEqual(diff["incluidos"], ["01019999"])
        self.assertEqual(diff["retirados"], [retirado])
        self.assertCountEqual(diff["alterados"].values(),
                              [["Descricao"], ["Numero_Ato_Ini"], ["Data_Inicio"]])

    def test_rejeicoes(self):
        with self.assertRaises(json.JSONDecodeError):
            atualizar.gravar(self.banco, self.bruto[:200], self.inicio)
        self.linhas.append(self.linhas[0])
        with self.assertRaisesRegex(ValueError, "duplicado"):
            self.repetir()
        self.linhas.pop()
        for linha in self.linhas[:1000]:
            linha["Descricao"] += " teste"
        with self.assertRaisesRegex(ValueError, "5%"):
            self.repetir()
        del self.linhas[0]["Codigo"]
        with self.assertRaisesRegex(ValueError, "Contrato"):
            self.repetir()
        self.assertEqual(self.banco.execute("SELECT versao FROM coletas").fetchall(),
                         [(self.base["versao"],)])

    def test_indisponibilidade(self):
        erro = HTTPError(atualizar.URL, 503, "teste", {}, None)
        with patch("atualizar.urlopen", side_effect=erro) as abrir, patch("time.sleep"):
            with self.assertRaises(HTTPError):
                atualizar.baixar()
            self.assertEqual(abrir.call_count, 3)


if __name__ == "__main__":
    unittest.main()
