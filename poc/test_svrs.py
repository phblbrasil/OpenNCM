import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import svrs


class TestSVRS(unittest.TestCase):
    def test_historico(self):
        indice = json.loads(svrs.INDICE.read_bytes())
        self.assertEqual(indice["ultima"], indice["versoes"][0]["versao"])
        for meta in indice["versoes"]:
            dados = json.loads((svrs.PASTA / (meta["versao"] + ".json")).read_bytes())
            self.assertEqual(dados.pop("versao"), meta["versao"])
            self.assertEqual(svrs.identificador(dados), meta["versao"])
            self.assertEqual(len(dados["classificacoes"]), meta["total_classes"])
            self.assertEqual(len(dados["cst"]), meta["total_cst"])
            self.assertEqual(sum(map(len, dados["itens"].values())), meta["total_vinculos_ncm"])

    def test_entrada_invalida(self):
        for valor in [b"<html></html>", b"var dadosOriginais = []", b"var dadosOriginais = [{"]:
            with self.assertRaises(ValueError):
                svrs.extrair(valor)
        with self.assertRaises(ValueError):
            svrs.vigencia({"DthIniVig": "2026-10-30", "DthFimVig": "2026-10-20"})

    def test_aprovacao(self):
        base = json.loads((svrs.PASTA / "d002a2761787324a1403be32390984efa346ed4b5c105d5c5c0a7ad3f6643a9b.json").read_bytes())
        base.pop("versao")
        base["classificacoes"]["200003"]["nome"] = "Versão de teste"
        chave = svrs.identificador(base)
        with tempfile.TemporaryDirectory() as pasta:
            local = Path(pasta)
            with patch.multiple(svrs, PASTA=local / "arquivos", SAIDA=local / "diff",
                                INDICE=local / "indice.json"), patch.object(svrs, "baixar"), \
                    patch.object(svrs, "extrair", side_effect=lambda _: base.copy()):
                with self.assertRaises(SystemExit):
                    svrs.coletar()
                with self.assertRaises(ValueError):
                    svrs.coletar("incorreta")
                self.assertFalse(svrs.INDICE.exists())
                svrs.coletar(chave)
                svrs.coletar()
                indice = json.loads(svrs.INDICE.read_bytes())
                self.assertEqual(indice["ultima"], chave)
                self.assertEqual(len(indice["versoes"]), 1)


if __name__ == "__main__":
    unittest.main()
