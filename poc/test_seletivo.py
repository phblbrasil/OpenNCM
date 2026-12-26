import json
import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

import seletivo as isel
from edicoes import identificador


class TestIS(unittest.TestCase):
    def test_publicacao_exige_revisao(self):
        versao = json.loads(isel.INDICE.read_bytes())["ultima"]
        dados = json.loads((isel.PASTA / (versao + ".json")).read_bytes())
        dados.pop("versao")
        with TemporaryDirectory() as tmp:
            base = Path(tmp)
            destinos = base / "is.json", base / "is", base / "proposta"
            with self.assertRaises(SystemExit):
                isel.revisar(dados, "", *destinos)
            with self.assertRaises(ValueError):
                isel.revisar(dados, "incorreta", *destinos)
            self.assertFalse(destinos[0].exists())
            isel.revisar(dados, versao, *destinos)
            isel.revisar(dados, "", *destinos)
            indice = json.loads(destinos[0].read_bytes())
            self.assertEqual(indice["ultima"], versao)
            self.assertEqual(len(indice["versoes"]), 1)

    def test_historico(self):
        indice = json.loads(isel.INDICE.read_bytes())
        self.assertEqual(indice["ultima"], indice["versoes"][0]["versao"])
        for meta in indice["versoes"]:
            dados = json.loads((isel.PASTA / (meta["versao"] + ".json")).read_bytes())
            self.assertEqual(dados.pop("versao"), meta["versao"])
            self.assertEqual(identificador(dados), meta["versao"])
            self.assertEqual(len(dados["classificacoes"]), meta["total_classes"])
            self.assertEqual(len(dados["cst"]), meta["total_cst"])
            self.assertEqual(sum(map(len, dados["itens"].values())), meta["total_vinculos_ncm"])

    def test_fonte_incompleta(self):
        with self.assertRaises(ValueError):
            isel.localizar(b"<html>Erro</html>")
        with self.assertRaises(ValueError):
            isel.extrair([], [], [])
        with self.assertRaises(ValueError):
            isel.vigencia(datetime(2027, 2, 2), datetime(2027, 1, 31))

    def test_link_mais_recente(self):
        def link(nome, dia):
            return f'<a href="exibirArquivo.aspx?conteudo=ab{dia}"><span>Tabela de {nome} do Imposto Seletivo - Publicada em {dia}/12/2026</span></a>'
        html = link("NCM","18") + link("Classificação Tributária","18") + link("NCM","09")
        self.assertEqual(isel.localizar(html.encode())["ncm"]["publicacao"], "2026-12-18")

    def test_duplicacao(self):
        linha = ["22021000", None, "Teste", "IV-1", 2.6, None, None, None,
                 1.45, None, 0, 0, 0, datetime(2027, 2, 2), None]
        with self.assertRaisesRegex(ValueError, "sobrepostas"):
            isel.extrair([linha, linha], [], [])

    def test_primeira_edicao(self):
        dados = json.loads((isel.PASTA / "8e1dccd93fe4f29b22f050fee7f38e113bc98cbc7ef228b06a4da8cb2f8f37eb.json").read_bytes())
        self.assertEqual(len(dados["itens"]), 117)
        self.assertEqual(dados["itens"]["24022000"][0]["uTrib"], "20UN")
        self.assertIsNone(dados["classificacoes"]["200013"]["regra_reducao"])
        self.assertTrue(dados["classificacoes"]["200013"]["alerta"])


if __name__ == "__main__":
    unittest.main()
