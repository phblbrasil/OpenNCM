import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buscar } from "../api/buscar.mjs";
import { tributos, catalogo, ibsCbs, svrs, seletivo, importacao, exTarifarios } from "../tributos.mjs";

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

const baseIS = JSON.parse(readFileSync("tributos/is/8e1dccd93fe4f29b22f050fee7f38e113bc98cbc7ef228b06a4da8cb2f8f37eb.json"));

test("IS separa prévia, vigência, encerramento e códigos sem linha", () => {
  const antes = seletivo("22021000", "2027-02-01", baseIS);
  assert.equal(antes.situacao, "futura");
  assert.equal(antes.linhas.length, 0);
  assert.equal(antes.classificacoes_nfe.length, 0);
  assert.equal(antes.previa_nfe.data, "2027-02-02");
  const inicio = seletivo("22021000", "2027-02-02", baseIS);
  assert.deepEqual(inicio.linhas.map(r => r.ex), [null, "01"]);
  assert.equal(inicio.linhas[0].pIS, 2.6);
  assert.equal(inicio.previa_nfe, null);
  assert.deepEqual(inicio.classificacoes_nfe, antes.previa_nfe.classificacoes);
  assert.ok(inicio.classificacoes_nfe.every(c => c.cClassTribIS !== "000006"));
  assert.equal(seletivo("27011100", "2027-12-31", baseIS).linhas[0].pIS, 0);
  assert.equal(seletivo("27011100", "2028-01-01", baseIS).situacao, "encerrada");
  assert.equal(seletivo("09012100", "2027-02-02", baseIS).situacao, "sem_linha");
});

test("IS preserva fórmula, unidade e hipóteses conforme prefixo", () => {
  const auto = seletivo("87032100", "2027-02-02", baseIS);
  assert.equal(auto.linhas[0].pIS, null);
  assert.ok(auto.linhas[0].regra_aliquota);
  assert.ok(auto.classificacoes_nfe.some(c => c.cClassTribIS === "200001"));
  const tabaco = seletivo("24022000", "2027-02-02", baseIS);
  assert.ok(!tabaco.classificacoes_nfe.some(c => c.cClassTribIS === "200001"));
  assert.equal(tabaco.linhas[0].adRemIS, 3.5);
  assert.equal(tabaco.linhas[1].adRemIS, null);
});

test("IS no catálogo, busca e ficha", async () => {
  const indice = JSON.parse(readFileSync("dist/v1/tributos/is.json"));
  const tabela = JSON.parse(readFileSync("dist/v1/tributos/is/" + indice.ultima + ".json"));
  assert.equal(tabela.versao, indice.ultima);
  const codigo = JSON.parse(readFileSync("dados.json")).itens.find(i => tabela.itens[i.codigo]).codigo;
  const detalhe = JSON.parse(readFileSync("dist/v1/ncm/" + codigo + ".json"));
  const busca = await buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?q=" + codigo));
  assert.deepEqual((await busca.json()).itens[0].tributos.is, detalhe.tributos.is);
  assert.equal(detalhe.tributos.is.versao, indice.ultima);
});

const tec = JSON.parse(readFileSync("tributos/ii/2d623dd405f0792d6522f0f12313c55a4478b67dfa2a7913c6ec7bdd7f819479.json"));

test("II separa TEC, tarifa brasileira, Ex e vigências", () => {
  const auto = importacao("87034000", "2026-12-31", tec);
  assert.equal(auto.tec_percentual, 20);
  assert.equal(auto.anexo_ii.aliquota_percentual, 35);
  assert.deepEqual(auto.excecoes.map(r => [r.ex, r.aliquota_percentual]), [["012",14],["019",0]]);
  assert.equal(auto.excecoes[1].unidade, "US$ (FOB)");
  assert.equal(importacao("87034000", "2027-01-01", tec).excecoes.length, 0);
  assert.equal(importacao("11090000", "2026-01-20", tec).excecoes_futuras.length, 1);
  assert.equal(importacao("11090000", "2026-01-21", tec).excecoes[0].cota, "28000");
});

test("II distingue ausência, alíquota zero e ressalva do Anexo III", () => {
  assert.equal(importacao("00000000", "2026-12-26", tec).tec_percentual, null);
  assert.equal(importacao("01012100", "2026-12-26", tec).tec_percentual, 0);
  assert.deepEqual(tec.itens["85171431"].tabelas_aeronauticas, [2]);
});

test("II no catálogo, ficha e busca", async () => {
  const ler = nome => JSON.parse(readFileSync("dist/v1/" + nome + ".json"));
  const indice = ler("tributos/ii");
  const tabela = ler("tributos/ii/" + indice.ultima);
  const ficha = ler("ncm/11090000");
  const busca = await buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?q=11090000"));
  const { ex_tarifarios, ...tarifa } = ficha.tributos.ii;
  assert.deepEqual(tarifa, importacao("11090000", ficha.referencia, tabela));
  assert.deepEqual((await busca.json()).itens[0].tributos.ii, ficha.tributos.ii);
});

test("Ex de BK e BIT preservam vigências e conflitos", () => {
  const base = JSON.parse(readFileSync("tributos/ex-tarifarios/7cf4b2f2ad1bad5a5107a7a8a0adceaecc4c1026ee37aadadac2110ed485a391.json"));
  const ver = data => exTarifarios("73081000", data, base);
  assert.equal(ver("2026-04-06").futuros.length, 1);
  assert.equal(ver("2026-04-07").vigentes[0].tipo, "BK");
  assert.equal(ver("2028-03-31").total_vigentes, 1);
  assert.equal(ver("2028-04-01").total_vigentes, 0);
  assert.equal(exTarifarios("74101112", "2026-12-26", base).tipos[0], "BIT");
  assert.equal(exTarifarios("84079000", "2026-12-26", base).alertas, 2);
  assert.equal(exTarifarios("00000000", "2026-12-26", base).url, null);
});

test("Ex-tarifários têm ficha compacta, detalhes e catálogo consistentes", async () => {
  const codigo = "84798999";
  const ficha = JSON.parse(readFileSync("dist/v1/ncm/" + codigo + ".json"));
  const busca = await buscar(new Request("https://openncm.pedrobrasil.com.br/v1/ncm?q=" + codigo));
  const resumo = ficha.tributos.ii.ex_tarifarios;
  assert.deepEqual((await busca.json()).itens[0].tributos.ii.ex_tarifarios, resumo);
  assert.ok(!("vigentes" in resumo));
  if (resumo.url) {
    const registro = JSON.parse(readFileSync("dist" + resumo.url));
    assert.equal(registro.versao, JSON.parse(readFileSync("dist/v1/tributos/ex-tarifarios.json")).ultima);
    assert.equal(registro.vigentes.length, resumo.total_vigentes);
  }
});
