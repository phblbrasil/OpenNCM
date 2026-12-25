import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const tabela = JSON.parse(readFileSync("dados.json", "utf8"));
const { referencia, itens } = tabela;
cpSync("site", "dist", { recursive: true });
mkdirSync("dist/v1/ncm", { recursive: true });
const indice = [];
for (const item of itens) {
  if (!/^[0-9]{8}$/.test(item.codigo)) throw Error("Código inválido");
  writeFileSync("dist/v1/ncm/" + item.codigo + ".json", JSON.stringify({ referencia, ...item }));
  indice.push([item.codigo, item.descricao_completa]);
}
writeFileSync("dist/indice.json", JSON.stringify({ referencia, indice }));
writeFileSync("dist/v1/ncm.json", JSON.stringify(tabela));
