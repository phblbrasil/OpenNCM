import json
import unittest
from pathlib import Path
from unittest.mock import patch

import indexnow as ix


def tabela(n):
    return [dict(codigo=f"01{i:06}", descricao_completa=f"Animais › Item {i}") for i in range(n)]


class IndexNow(unittest.TestCase):
    def test_ipi(self):
        antes = {"01012100": 0, "01012900": 5}
        depois = {"01012100": 0, "01012900": 7}
        self.assertEqual(ix.mudancas_ipi(antes, depois, depois),
                         {ix.ORIGEM + "/tipi", ix.ORIGEM + "/ncm/01012900"})

    def test_paginas(self):
        antes, depois = tabela(101), tabela(101)
        depois[-1]["descricao_completa"] = "Animais › Novo"
        self.assertEqual(ix.mudancas(antes, depois),
                         [ix.ORIGEM + "/capitulo/01-2", ix.ORIGEM + "/ncm/01000100"])
        depois = tabela(100)
        for a, b in [(antes, depois), (depois, antes)]:
            self.assertEqual(ix.mudancas(a, b), [ix.ORIGEM + p for p in
                             ["/", "/capitulo/01", "/capitulo/01-2", "/ncm/01000100"]])

    @patch("indexnow.urlopen")
    def test_sem_mudanca(self, abrir):
        self.assertFalse(ix.enviar(ix.mudancas(tabela(2), tabela(2))))
        abrir.assert_not_called()

    @patch("indexnow.urlopen")
    def test_envio(self, abrir):
        self.assertEqual(Path("site" + ix.ARQUIVO).read_text().strip(), ix.CHAVE)
        resposta = abrir.return_value.__enter__.return_value
        urls = [ix.ORIGEM + "/ncm/01012100"]
        resposta.read.return_value = b"invalida"
        resposta.geturl.return_value = ix.ORIGEM + ix.ARQUIVO
        with self.assertRaises(ValueError):
            ix.enviar(urls)
        self.assertEqual(abrir.call_count, 1)
        resposta.read.return_value = ix.CHAVE.encode()
        for status in [200, 202, 429]:
            resposta.status = status
            resposta.geturl.side_effect = [ix.ORIGEM + ix.ARQUIVO, "https://api.indexnow.org/indexnow"]
            if status == 429:
                with self.assertRaises(RuntimeError):
                    ix.enviar(urls)
            else:
                self.assertTrue(ix.enviar(urls))
            pedido = abrir.call_args.args[0]
            self.assertEqual(json.loads(pedido.data)["urlList"], urls)


if __name__ == "__main__":
    unittest.main()
