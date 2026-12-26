import { readFileSync } from "node:fs";

const json = nome => JSON.parse(readFileSync(new URL("./tributos/" + nome + ".json", import.meta.url), "utf8"));
export const catalogo = json("ipi");
export const edicao = catalogo.versoes[0];
export const tabelaIPI = json("ipi/" + catalogo.ultima);
if (edicao.versao !== catalogo.ultima || tabelaIPI.versao !== catalogo.ultima ||
    edicao.sha256_fonte !== tabelaIPI.sha256_fonte || edicao.edicao !== tabelaIPI.edicao) {
  throw Error("Catálogo e edição da TIPI divergentes");
}

export const catalogoSVRS = json("ibs-cbs");
export const svrs = json("ibs-cbs/" + catalogoSVRS.ultima);
if (svrs.versao !== catalogoSVRS.ultima || svrs.versao !== catalogoSVRS.versoes[0].versao) {
  throw Error("Versão da SVRS divergente");
}

export function vigente(registro, data) {
  return registro.inicio <= data && (!registro.fim || data <= registro.fim);
}

export function ibsCbs(codigo, data, base = svrs) {
  const grupos = new Map();
  for (const { cClassTrib, permissao, ...vinculo } of base.itens[codigo] ?? []) {
    const classe = base.classificacoes[cClassTrib];
    const cst = base.cst[classe.cst];
    if (!classe.nfe || ![cst, classe, vinculo].every(r => vigente(r, data))) continue;
    const chave = cClassTrib + permissao;
    if (!grupos.has(chave)) {
      const { cst: id, nome, legislacao, inicio, fim, reducao_ibs_percentual, reducao_cbs_percentual } = classe;
      grupos.set(chave, {
        cst: id, nome_cst: cst.nome, cClassTrib, nome, permissao, legislacao, inicio, fim,
        ...(permissao === "PERMITIDO" ? { reducao_ibs_percentual, reducao_cbs_percentual } : {}),
        vinculos: []
      });
    }
    grupos.get(chave).vinculos.push(vinculo);
  }
  const classificacoes = [...grupos.values()];
  return {
    versao: base.versao, fonte: base.fonte, referencia: data, escopo: "anexos_ncm_nfe",
    situacao: !classificacoes.length ? "sem_vinculo_explicito" :
      classificacoes.some(c => c.permissao === "PERMITIDO") ? "condicional" : "somente_vedacoes",
    classificacoes,
    ressalva: "Os vínculos dependem da operação. Reduções não são alíquotas finais. A ausência de vínculo não determina tributação ou isenção."
  };
}

export function tributos(codigo, referencia) {
  if (!referencia) throw Error("Informe a data da tabela Classif");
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
  return { ipi, ibs_cbs: ibsCbs(codigo, referencia) };
}
