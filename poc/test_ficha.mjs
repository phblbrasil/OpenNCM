import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resumo, comparar, contraste, proximidade } from "../site/ficha.mjs";

const ler = codigo => JSON.parse(readFileSync("dist/v1/ncm/" + codigo + ".json"));
const cafe = ler("09012100");
const descafeinado = ler("09012200");

test("ficha publica os quatro cartões com destinos e links para comparar", () => {
  const html = readFileSync("dist/ncm/09012100.html","utf8");
  for (const id of ["ipi","ii","ibs-cbs","is"]) {
    assert.ok(html.includes('class="tributo" href="#' + id + '"'));
    assert.ok(html.includes('id="' + id + '"'));
  }
  assert.ok(html.includes('href="/comparar?a=09012100"'));
  assert.match(html, /class="par" [^>]*href="\/comparar\?a=09012100&amp;b=09012200"/);
  assert.ok(readFileSync("dist/sitemap.xml","utf8").includes("/comparar</loc>"));
});

test("diferenças de descrição e de regras com o mesmo número de registros", () => {
  const produto = comparar(cafe, descafeinado)[0];
  assert.equal(produto.diferente, true);
  assert.deepEqual(contraste(...produto.valores.map(r => r.valor)), ["","Não","descafeinado"]);
  const copia = structuredClone(cafe);
  assert.ok(comparar(cafe,copia).every(c => !c.diferente));
  copia.tributos.ii.excecoes = [{anexo:"IV", aliquota_percentual:0, cota:"1"}];
  const outro = structuredClone(copia);
  outro.tributos.ii.excecoes[0].cota = "2";
  assert.ok(comparar(copia,outro).some(c => c.nome === "Exceções do II" && c.conferir && c.diferente));
  outro.referencia = "1999-01-01";
  assert.throws(() => comparar(copia,outro), /datas diferentes/);
});

test("resumo distingue IPI zero, NT e ausência, TEC e Anexo II, IS futuro", () => {
  const t = structuredClone(cafe.tributos);
  t.ipi.situacao = "aliquota";
  t.ipi.aliquota_percentual = 0;
  assert.equal(resumo(t)[0].valor,"0%");
  t.ipi.situacao = "nao_tributado";
  t.ipi.aliquota_percentual = null;
  assert.equal(resumo(t)[0].valor,"NT");
  t.ipi.situacao = "sem_correspondencia";
  assert.equal(resumo(t)[0].valor,"Sem registro");
  t.ii.tec_percentual = 20;
  t.ii.anexo_ii = {aliquota_percentual:0};
  assert.equal(resumo(t)[1].valor,"20%");
  assert.match(resumo(t)[1].nota,/Anexo II 0%/);
  t.is = {situacao:"futura",linhas:[],linhas_futuras:[{inicio:"2027-02-02"}]};
  assert.equal(resumo(t)[3].nota,"A partir de 02/02/2027");
});

test("a hierarquia distingue os dois cafés torrados de um não torrado", () => {
  const peso = i => proximidade(cafe.codigo, cafe.descricao_completa.split(" › "), i.codigo, i.descricao_completa.split(" › "));
  assert.ok(peso(descafeinado) < peso(ler("09011200")));
});
