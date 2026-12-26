import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buscar } from "../api/buscar.mjs";
import { tributos, catalogo } from "../tributos.mjs";

test("o catálogo aponta para o arquivo correto e para a ficha publicada", async () => {
  const ler = nome => JSON.parse(readFileSync("dist/v1/" + nome + ".json", "utf8"));
  assert.deepEqual(ler("tributos/ipi"), catalogo);
  const arquivo = ler("tributos/ipi/" + catalogo.ultima);
  const codigo = ler("ncm").itens[0].codigo;
  const detalhe = ler("ncm/" + codigo);
  const busca = await buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?q=" + codigo));
  const pagina = await busca.json();
  assert.deepEqual(pagina.itens[0].tributos, detalhe.tributos);
  assert.equal(detalhe.tributos.ipi.versao, catalogo.ultima);
  assert.deepEqual(detalhe.tributos.ipi.excecoes, arquivo.itens[codigo]?.excecoes ?? []);
  assert.match(readFileSync("dist/ncm/" + codigo + ".html", "utf8"), /IPI · Linha básica/);
});

test("ausência de correspondência não vira alíquota zero ou NT", () => {
  const {ipi} = tributos("00000000");
  assert.equal(ipi.aliquota_percentual, null);
  assert.equal(ipi.situacao, "sem_correspondencia");
});
