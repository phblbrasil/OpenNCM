import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { svrs, ibsCbs, vigente } from "../tributos.mjs";

const [anterior, inicio, fim] = process.argv.slice(2);
if (anterior && !/^[a-f0-9]{64}$/.test(anterior)) throw Error("Versão inválida");
const base = anterior ? JSON.parse(readFileSync("tributos/ibs-cbs/" + anterior + ".json")) : null;
const { itens } = JSON.parse(readFileSync("dados.json"));
const urls = [];
if (!base || base.versao !== svrs.versao ||
    [...Object.values(svrs.cst), ...Object.values(svrs.classificacoes)].some(r => vigente(r, inicio) !== vigente(r, fim))) {
  urls.push("/ibs-cbs");
}
for (const { codigo } of itens) {
  if (!base || !isDeepStrictEqual(ibsCbs(codigo, inicio, base).classificacoes,
                                  ibsCbs(codigo, fim).classificacoes)) {
    urls.push("/ncm/" + codigo);
  }
}
process.stdout.write(JSON.stringify(urls));
