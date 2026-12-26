import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buscar } from "../api/buscar.mjs";
import { preparar, filtrar, sugestoes } from "../site/filtros.mjs";
import { sinonimos } from "../site/sinonimos.mjs";

const { indice, referencia } = JSON.parse(readFileSync("dist/indice.json"));
const registros = indice.map(([codigo, descricao]) => preparar(codigo, descricao));
const codigos = (q, cap) => filtrar(registros, q, cap).map(r => r.codigo);
const consultar = params => buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?" + new URLSearchParams(params)));

test("dicionário aponta apenas para famílias com códigos na tabela publicada", () => {
  for (const [nomes, lista] of sinonimos) {
    for (const prefixo of lista.split(" ")) {
      assert.ok(registros.some(r => r.codigo.startsWith(prefixo)), nomes + " " + prefixo);
    }
  }
});

test("nomes comerciais eliminam falsos positivos no portal e na API", async () => {
  for (const [q, prefixo] of [
    ["tablet","847130"], ["celular","85171"], ["notebook","847130"],
    ["geladeira","8418"], ["fone bluetooth","851830"], ["ar condicionado","8415"],
    ["impressora 3D","8485"], ["CARRO ELÉTRICO","870380"]
  ]) {
    const lista = codigos(q);
    assert.ok(lista.length && lista.every(c => c.startsWith(prefixo)), q);
    const dados = await consultar({search:q}).json();
    assert.equal(dados.referencia, referencia);
    assert.deepEqual(dados.itens.map(i => i.codigo), lista);
    assert.equal(dados.itens[0].correspondencia.tipo, "comercial");
  }
  assert.equal(codigos("celular")[0], "85171300");
  assert.equal(codigos("tênis")[0], "64041100");
  assert.equal(codigos("parafuso")[0].slice(0, 4), "7318");
});

test("sinônimos, hífens, qualificadores e termos com negação", () => {
  assert.deepEqual(codigos("laptop"), codigos("computador portátil"));
  assert.deepEqual(codigos("geladeira"), codigos("refrigeradores"));
  assert.deepEqual(codigos("geladeira de compressão"), ["84182100"]);
  assert.deepEqual(codigos("AR-CONDICIONADO"), codigos("ar condicionado"));
  assert.deepEqual(codigos("Café torrado"), ["09012100","09012200"]);
  assert.ok(codigos("cafe nao torrado").every(c => c.startsWith("09011")));
  assert.notEqual(codigos("café")[0], "85167100");
});

test("a correção é explícita e não altera buscas numéricas", async () => {
  assert.deepEqual(codigos("geladiera"), codigos("geladeira"));
  const resultado = await consultar({q:"notebok",limit:1}).json();
  assert.equal(resultado.itens[0].correspondencia.tipo, "correcao");
  assert.deepEqual(codigos("8517.13.00"), ["85171300"]);
  assert.deepEqual(codigos("85171301"), []);
  assert.deepEqual(codigos("..."), []);
  assert.deepEqual(codigos("notebook","09"), []);
  assert.deepEqual(codigos(""), indice.map(i => i[0]));
});

test("autocomplete é leve, respeita capítulo e usa a mesma ordem do portal", async () => {
  for (const [q, cap] of [["gela","84"],["celu","85"],["tabl","84"],["84.71","84"],["cafe","09"],["celular","09"]]) {
    const resposta = await consultar({autocomplete:q,chapter:cap,limit:4}).json();
    assert.deepEqual(resposta.sugestoes, JSON.parse(JSON.stringify(sugestoes(filtrar(registros,q,cap),4))));
    assert.ok(resposta.sugestoes.every(s => !s.tributos && s.codigo.startsWith(cap)));
  }
  const {sugestoes: lista} = await consultar({autocomplete:"gela"}).json();
  assert.equal(lista.length,3);
  assert.equal(lista[0].codigo,"84181000");
});

test("autocomplete recusa combinações ambíguas e limita o volume", () => {
  for (const p of [{autocomplete:"a"},{autocomplete:"a".repeat(101)},{autocomplete:"ab",page:1},
    {autocomplete:"ab",limit:11},{autocomplete:"ab",q:"x"},{autocomplete:"ab",chapter:"1"}]) {
    assert.equal(consultar(p).status,400);
  }
});

test("páginas consecutivas preservam a relevância e a descrição oficial", async () => {
  for (const page of [1,2]) {
    const r = await consultar({search:"notebook",limit:2,page}).json();
    assert.deepEqual(r.itens.map(i => i.codigo),codigos("notebook").slice(2*page-2,2*page));
    for (const item of r.itens) assert.equal(item.descricao_completa,indice.find(i => i[0]===item.codigo)[1]);
  }
});
