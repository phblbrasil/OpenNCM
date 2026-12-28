import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

import { incluir, validar } from "../site/pessoal.mjs";

const html = rota => readFileSync("dist/" + rota + ".html", "utf8");

test("guias fiscais mantêm acesso à consulta, fonte e arquivos do histórico", () => {
  for (const [rota, tipo] of [["tipi", "ipi"], ["is", "is"], ["ibs-cbs","ibs-cbs"],
    ["ii","ii"], ["ex-tarifarios","ex-tarifarios"]]) {
    const pagina = html(rota);
    const caminho = "/v1/tributos/" + tipo;
    const catalogo = JSON.parse(readFileSync("dist" + caminho + ".json"));
    assert.match(pagina, /class="topo-tipi"/);
    assert.match(pagina, /type="search"/);
    assert.match(pagina, /class="totais-tipi"/);
    assert.match(pagina, /class="historico-tipi"/);
    assert.ok(pagina.includes(caminho + ".json"));
    assert.ok(pagina.includes(catalogo.versoes[0].fonte.replaceAll("&", "&amp;")));
    for (const {versao} of catalogo.versoes) {
      const arquivo = caminho + "/" + versao + ".json";
      assert.ok(pagina.includes('href="' + arquivo + '"'));
      assert.ok(existsSync("dist" + arquivo));
    }
  }
});

test("páginas publicadas têm título único e identificadores sem duplicação", () => {
  for (const rota of ["index","api","capitulos","capitulo/84","comparar","fontes","ii",
    "ex-tarifarios","is","tipi","ibs-cbs","ncm/09012100"]) {
    const pagina = html(rota);
    assert.equal(pagina.match(/<h1\b/g)?.length, 1, rota);
    const ids = [...pagina.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size, rota);
    for (const [,alvo] of pagina.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(ids.includes(alvo), rota + " → " + alvo);
    }
    assert.doesNotMatch(pagina, /\{\{(?:data|codigo)\}\}|<!-- (?:opcoes|dados-inicio) -->/);
  }
});

test("painel de consultas disponível em todo o portal e estrela na ficha", () => {
  for (const rota of ["index", "tipi", "api", "comparar", "ncm/09012100"]) {
    assert.match(html(rota), /<dialog id="pessoal"/);
    assert.match(html(rota), /id="minhas"/);
  }
  assert.match(html("ncm/09012100"), /id="salvar-ncm"/);
});

test("recentes priorizam a última consulta, distinguem capítulos e preservam zeros", () => {
  const ficha = {codigo:"09012100", nome:"Café"};
  let itens = incluir([], ficha, 20);
  for (const cap of ["09", "21", "09"]) itens = incluir(itens, {q:"café", cap}, 20);
  itens = incluir(itens, ficha, 20);
  assert.deepEqual(itens, [ficha, {q:"café", cap:"09"}, {q:"café", cap:"21"}]);
  for (let i = 0; i < 25; i++) itens = incluir(itens, {q:String(i), cap:""}, 20);
  assert.equal(itens.length, 20);
  assert.equal(itens.at(-1).q, "5");
});

test("dados locais inválidos não viram links e termos não entram nos favoritos", () => {
  const busca = {q:"café", cap:"09"};
  const json = JSON.stringify([null, {codigo:"../outra", nome:"x"}, {q:2}, busca]);
  assert.deepEqual(validar(json, "favoritos"), []);
  assert.deepEqual(validar(json, "recentes"), [busca]);
});
