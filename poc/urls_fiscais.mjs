import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { svrs, ibsCbs, vigente, tabelaIS, seletivo, tabelaII, importacao, tabelaEx, exTarifarios } from "../tributos.mjs";

const [tipo, anterior, inicio, fim] = process.argv.slice(2);
if (!["is", "ibs-cbs", "ii", "ex-tarifarios"].includes(tipo)) throw Error("Tributo inválido");
const atual = tipo === "ex-tarifarios" ? tabelaEx : tipo === "ii" ? tabelaII : tipo === "is" ? tabelaIS : svrs;
if (anterior && !/^[a-f0-9]{64}$/.test(anterior)) throw Error("Versão inválida");
const base = anterior ? JSON.parse(readFileSync("tributos/" + tipo + "/" + anterior + ".json")) : null;
const { itens } = JSON.parse(readFileSync("dados.json"));
const urls = [];
if (!base || base.versao !== atual.versao ||
    atual.cst && [...Object.values(atual.cst), ...Object.values(atual.classificacoes)].some(r => vigente(r, inicio) !== vigente(r, fim))) {
  urls.push("/" + tipo);
}
function conteudo(codigo, data, tabela) {
  if (tipo === "ex-tarifarios") {
    const { vigentes, futuros } = exTarifarios(codigo, data, tabela);
    return { vigentes, futuros };
  }
  if (tipo === "ii") {
    const { referencia, versao, atualizacao, ...dados } = importacao(codigo, data, tabela);
    return dados;
  }
  if (tipo === "ibs-cbs") return ibsCbs(codigo, data, tabela).classificacoes;
  const { situacao, linhas, linhas_futuras, classificacoes_nfe, previa_nfe } = seletivo(codigo, data, tabela);
  return { situacao, linhas, linhas_futuras, classificacoes_nfe, previa_nfe };
}
for (const { codigo } of itens) {
  if (!base || !isDeepStrictEqual(conteudo(codigo, inicio, base), conteudo(codigo, fim, atual))) {
    urls.push("/ncm/" + codigo);
  }
}
if (["ii", "ex-tarifarios"].includes(tipo) && urls.length && !urls.includes("/" + tipo)) urls.push("/" + tipo);
process.stdout.write(JSON.stringify(urls));
