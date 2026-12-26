import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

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
