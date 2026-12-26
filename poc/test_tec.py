import json
import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

import tec
from edicoes import identificador, revisar


class TestTEC(unittest.TestCase):
    def test_historico(self):
        indice = json.loads(tec.INDICE.read_bytes())
        self.assertEqual(indice["ultima"], indice["versoes"][0]["versao"])
        for v in indice["versoes"]:
            dados = json.loads((tec.PASTA / (v["versao"] + ".json")).read_bytes())
            self.assertEqual(dados.pop("versao"), v["versao"])
            self.assertEqual(identificador(dados), v["versao"])
            self.assertEqual(len(dados["itens"]), v["total_ncm"])
            self.assertEqual(sum(len(i["excecoes"]) for i in dados["itens"].values()), v["total_excecoes"])

    def test_fonte(self):
        with self.assertRaises(ValueError):
            tec.localizar("Apenas tabela de correlação")
        for valor in [None, -1, 101, "0BK"]:
            with self.assertRaises(ValueError):
                tec.taxa(valor)

    def test_cota(self):
        linha = ["1109.00.00", 1, "Glúten", 0, 28000, "Toneladas", "Ato", None,
                 "Art. 2º", datetime(2026, 1, 21), "20/01/2027"]
        regra = tec.excecao("IV", linha)
        self.assertEqual(regra["ex"], "001")
        self.assertEqual(regra["cota"], "28000")
        self.assertEqual(regra["fim"], "2027-01-20")
        linha[-1] = "20/01/2026"
        with self.assertRaises(ValueError):
            tec.excecao("IV", linha)

    def test_revisao(self):
        dados = dict(fonte=tec.FONTE, itens={"11090000": {"tec_percentual": 9}})
        with TemporaryDirectory() as tmp:
            base = Path(tmp)
            args = base / "ii.json", base / "ii", base / "proposta", dict(total_ncm=1)
            with self.assertRaises(SystemExit):
                revisar(dados, "", *args)
            with self.assertRaises(ValueError):
                revisar(dados, "errada", *args)
            self.assertFalse(args[0].exists())
            revisar(dados, identificador(dados), *args)
            revisar(dados, "", *args)
            self.assertEqual(len(json.loads(args[0].read_bytes())["versoes"]), 1)


if __name__ == "__main__":
    unittest.main()
