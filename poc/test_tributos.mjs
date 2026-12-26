import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buscar } from "../api/buscar.mjs";
import { tributos, catalogo, ibsCbs, svrs } from "../tributos.mjs";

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
  const {ipi} = tributos("00000000", "2026-12-26");
  assert.equal(ipi.aliquota_percentual, null);
  assert.equal(ipi.situacao, "sem_correspondencia");
});

const inicial = JSON.parse(readFileSync("tributos/ibs-cbs/d002a2761787324a1403be32390984efa346ed4b5c105d5c5c0a7ad3f6643a9b.json"));
test("vínculos de NF-e preservam exceções e não atribuem benefício a vedações", () => {
  const arroz = ibsCbs("10062010", "2026-12-26", inicial);
  assert.equal(arroz.classificacoes.length, 4);
  const vedado = arroz.classificacoes.find(c => c.cClassTrib === "200034");
  assert.equal(vedado.permissao, "VEDADO");
  assert.ok(!("reducao_ibs_percentual" in vedado));
  const insumos = arroz.classificacoes.find(c => c.cClassTrib === "200038");
  assert.equal(insumos.vinculos.length, 2);
  assert.ok(insumos.vinculos.some(v => v.excecao));
  assert.equal(ibsCbs("19053100", "2026-12-26", inicial).situacao, "sem_vinculo_explicito");
});

test("vigência intersecta vínculo, classe e CST, respeitando o documento", () => {
  const codigo = "09012100";
  const base = structuredClone(inicial);
  const registro = base.itens[codigo][0];
  const classe = base.classificacoes[registro.cClassTrib];
  const cst = base.cst[classe.cst];
  const listar = data => ibsCbs(codigo, data, base).classificacoes;
  assert.equal(listar("2025-12-31").length, 0);
  assert.equal(listar("2026-01-01")[0].reducao_cbs_percentual, 100);
  for (const campo of [registro, classe, cst]) {
    campo.fim = "2026-01-02";
    assert.equal(listar("2026-01-02").length, 1);
    assert.equal(listar("2026-01-03").length, 0);
    campo.fim = null;
  }
  classe.nfe = false;
  assert.equal(listar("2026-01-03").length, 0);
});

test("a edição pública da SVRS é a mesma na API, na ficha e no arquivo", async () => {
  const catalogo = JSON.parse(readFileSync("dist/v1/tributos/ibs-cbs.json"));
  assert.equal(catalogo.ultima, svrs.versao);
  const arquivo = JSON.parse(readFileSync("dist/v1/tributos/ibs-cbs/" + catalogo.ultima + ".json"));
  assert.deepEqual(arquivo, svrs);
  const codigo = JSON.parse(readFileSync("dist/v1/ncm.json")).itens.find(i => svrs.itens[i.codigo]).codigo;
  const ficha = JSON.parse(readFileSync("dist/v1/ncm/" + codigo + ".json"));
  const busca = await buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?q=" + codigo));
  assert.deepEqual((await busca.json()).itens[0].tributos.ibs_cbs, ficha.tributos.ibs_cbs);
  assert.equal(ficha.tributos.ibs_cbs.versao, catalogo.ultima);
});
