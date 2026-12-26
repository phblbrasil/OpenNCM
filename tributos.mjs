import { readFileSync } from "node:fs";

const json = nome => JSON.parse(readFileSync(new URL("./tributos/" + nome + ".json", import.meta.url), "utf8"));
export const catalogo = json("ipi");
export const edicao = catalogo.versoes[0];
export const tabelaIPI = json("ipi/" + catalogo.ultima);
if (edicao.versao !== catalogo.ultima || tabelaIPI.versao !== catalogo.ultima ||
    edicao.sha256_fonte !== tabelaIPI.sha256_fonte || edicao.edicao !== tabelaIPI.edicao) {
  throw Error("Catálogo e edição da TIPI divergentes");
}

export function tributos(codigo) {
  const linha = tabelaIPI.itens[codigo];
  const ipi = {
    versao: edicao.versao, edicao: edicao.edicao, fonte: edicao.fonte,
    escopo: "linha_basica_e_excecoes",
    ...(linha ?? { situacao: "sem_correspondencia", aliquota_percentual: null, excecoes: [] })
  };
  ipi.ressalva = "Confira a vigência, as notas complementares da TIPI e as condições da operação.";
  if (/^84(18|50|51)/.test(codigo)) {
    ipi.ressalva += " Verifique também os critérios de eficiência energética do capítulo 84.";
  }
  return { ipi };
}
