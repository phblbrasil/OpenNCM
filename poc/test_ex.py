import json
from datetime import datetime
import unittest
from collections import Counter

import ex
from edicoes import identificador


class TestEx(unittest.TestCase):
    def test_historico(self):
        indice = json.loads(ex.INDICE.read_bytes())
        self.assertEqual(indice["ultima"], indice["versoes"][0]["versao"])
        for v in indice["versoes"]:
            dados = json.loads((ex.PASTA / (v["versao"] + ".json")).read_bytes())
            self.assertEqual(dados.pop("versao"), v["versao"])
            self.assertEqual(identificador(dados), v["versao"])
            self.assertEqual(len(dados["itens"]), v["total_ncm"])
            totais = Counter(r["tipo"] for g in dados["itens"].values() for r in g)
            self.assertEqual(totais, {"BK": v["total_bk"], "BIT": v["total_bit"]})

    def setUp(self):
        self.r = ["8407.90.00", 87, "Descrição", next(iter(ex.ATOS)), "Único",
                  "Ato", datetime(2026, 1, 1), datetime(2027, 1, 1), None]

    def test_sobreposicao(self):
        outro = self.r.copy()
        outro[1:3] = ["087", "Outro produto"]
        itens = ex.extrair(iter([ex.COLUNAS, self.r, outro]))["84079000"]
        self.assertEqual(len(itens), 2)
        for r in itens:
            self.assertEqual(r["ex"], "087")
            self.assertIsNone(r["aliquota_condicional_percentual"])
            self.assertTrue(r["alerta"])

    def test_interrupcao(self):
        itens = ex.extrair(iter([ex.COLUNAS, self.r]))
        cab = [None] * 5 + ["Data de interrupção da vigência", "TIPO"]
        ex.conferir_interrupcoes(iter([cab, ["8407.90.00", 87, "", "Motivo", "-", datetime(2026, 2, 1), "BK"]]), itens)
        self.assertIsNone(itens["84079000"][0]["aliquota_condicional_percentual"])

    def test_rejeita_mudanca(self):
        for i, valor in [(3, "Outro ato"), (7, datetime(2025, 1, 1)), (8, "Revogado")]:
            r = self.r.copy()
            r[i] = valor
            with self.assertRaises(ValueError):
                ex.extrair(iter([ex.COLUNAS, r]))


if __name__ == "__main__":
    unittest.main()
