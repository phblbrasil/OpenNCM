import json
from pathlib import Path
import unittest
from unittest.mock import patch

import tipi


class TestTipi(unittest.TestCase):
    def test_linhas(self):
        itens = {}
        tipi.ler_linhas([["0101.21.00", "Produto", "0"], ["", "Ex 01 - teste", "NT"],
                         ["", "Ex 02 ‐ outro", "6,5"]], itens)
        linha = itens["01012100"]
        self.assertEqual(linha["aliquota_percentual"], 0)
        self.assertIsNone(linha["excecoes"][0]["aliquota_percentual"])
        self.assertEqual(linha["excecoes"][1]["aliquota_percentual"], 6.5)

    def test_falhas(self):
        item = ["0101.21.00", "Produto", "0"]
        ex = ["", "Ex 01 - teste", "NT"]
        for linhas in [[ex], [item, item], [item, ex, ex], [item, ["01", "outro", ""], ex],
                       [["0000.00.00", "Produto", "?"]], [["1234", "produto", "5"]]]:
            with self.assertRaises(ValueError):
                tipi.ler_linhas(linhas, {})

    def test_origem(self):
        for url in ["http://www.gov.br/receitafederal/tipi.docx", "https://exemplo.org/teste"]:
            with self.assertRaises(ValueError):
                tipi.oficial(url)
        with patch("tipi.baixar", return_value=b"<html></html>"):
            with self.assertRaises(ValueError):
                tipi.coletar()

    def test_catalogo(self):
        indice = json.loads(tipi.INDICE.read_bytes())
        self.assertEqual(indice["ultima"], indice["versoes"][0]["versao"])
        for v in indice["versoes"]:
            dados = json.loads((tipi.PASTA / (v["versao"] + ".json")).read_bytes())
            self.assertEqual(dados.pop("versao"), v["versao"])
            self.assertEqual(tipi.identificador(dados), v["versao"])
            self.assertEqual(v["sha256_fonte"], dados["sha256_fonte"])
            for codigo in dados["itens"]:
                self.assertRegex(codigo, "^[0-9]{8}$")

    def test_edicao_inicial(self):
        dados = json.loads(Path("tributos/ipi/48e456837917e97138ede8e7ce2a9ba2481e2f7b3863a857bdc15eb6db5792fc.json").read_bytes())
        itens = dados["itens"]
        self.assertEqual(len(itens), 10516)
        self.assertEqual(sum(len(i["excecoes"]) for i in itens.values()), 587)
        self.assertEqual(sum(bool(i["excecoes"]) for i in itens.values()), 488)
        self.assertEqual(itens["84181000"]["aliquota_percentual"], 9.75)
        self.assertEqual(itens["84502020"]["aliquota_percentual"], 13)
        self.assertEqual(itens["09012100"]["aliquota_percentual"], 0)
        self.assertEqual(itens["10062010"]["situacao"], "nao_tributado")
        self.assertEqual([x["ex"] for x in itens["22011000"]["excecoes"]], ["01","02"])


if __name__ == "__main__":
    unittest.main()
