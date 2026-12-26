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

export const catalogoIS = json("is");
export const tabelaIS = json("is/" + catalogoIS.ultima);
if (tabelaIS.versao !== catalogoIS.ultima || tabelaIS.versao !== catalogoIS.versoes[0].versao) {
  throw Error("Versão do Imposto Seletivo divergente");
}

export function seletivo(codigo, referencia, base = tabelaIS) {
  const registros = base.itens[codigo] ?? [];
  const linhas = registros.filter(r => vigente(r, referencia));
  const futuras = registros.filter(r => r.inicio > referencia);
  const previa = futuras.map(r => r.inicio).sort()[0];
  // A prévia usa a próxima data em comum, sem antecipar a vigência na consulta.
  const data = linhas.length ? referencia : previa;
  const classes = [];
  if (data) {
    for (const [id, c] of Object.entries(base.classificacoes)) {
      const cst = base.cst[c.cst];
      if (!c.nfe || !vigente(c, data) || !vigente(cst, data)) continue;
      if (c.ncm_aplicavel !== "todos" && !c.ncm_aplicavel.split(/;\s*/).some(p => codigo.startsWith(p))) continue;
      classes.push({ cClassTribIS: id, CSTIS: c.cst, nome_cst: cst.nome, nome: c.nome,
        tipo_aliquota: c.tipo_aliquota, pRedIS: c.pRedIS, regra_reducao: c.regra_reducao,
        alerta: c.alerta, inicio: c.inicio, fim: c.fim });
    }
  }
  return {
    versao: base.versao, fonte: base.fonte, referencia,
    situacao: linhas.length ? "vigente" : previa ? "futura" : registros.length ? "encerrada" : "sem_linha",
    linhas, linhas_futuras: futuras, classificacoes_nfe: linhas.length ? classes : [],
    previa_nfe: !linhas.length && previa ? { data: previa, classificacoes: classes } : null,
    ressalva: "O vínculo na NCMIS não determina incidência ou dispensa. Confira o Ex da TIPI, as características do produto e a operação."
  };
}

export const catalogoII = json("ii");
export const tabelaII = json("ii/" + catalogoII.ultima);
if (tabelaII.versao !== catalogoII.ultima || tabelaII.versao !== catalogoII.versoes[0].versao) {
  throw Error("Versão da TEC divergente");
}

export function importacao(codigo, referencia, base = tabelaII) {
  const item = base.itens[codigo];
  const regras = item?.excecoes ?? [];
  return {
    versao: base.versao, fonte: base.fonte, atualizacao: base.atualizacao, referencia,
    situacao: item ? "na_tec" : "sem_correspondencia",
    tec_percentual: item?.tec_percentual ?? null, categoria: item?.categoria ?? null,
    anexo_ii: item?.anexo_ii ?? null, tabelas_aeronauticas: item?.tabelas_aeronauticas ?? [],
    excecoes: regras.filter(r => vigente(r, referencia)),
    excecoes_futuras: regras.filter(r => r.inicio > referencia),
    ressalva: "Confira a descrição do Ex, a origem, os acordos, o regime e o saldo de cota. A tarifa final depende da operação."
  };
}

export const catalogoEx = json("ex-tarifarios");
export const tabelaEx = json("ex-tarifarios/" + catalogoEx.ultima);
if (tabelaEx.versao !== catalogoEx.ultima || tabelaEx.versao !== catalogoEx.versoes[0].versao) {
  throw Error("Versão dos Ex-tarifários divergente");
}

export function exTarifarios(codigo, referencia, base = tabelaEx) {
  const registros = base.itens[codigo] ?? [];
  const vigentes = registros.filter(r => vigente(r, referencia));
  const futuros = registros.filter(r => r.inicio > referencia);
  return {
    codigo, referencia, versao: base.versao, fonte: base.fonte,
    arquivo_modificado_em: base.arquivo_modificado_em,
    total_vigentes: vigentes.length, total_futuros: futuros.length,
    tipos: [...new Set([...vigentes, ...futuros].map(r => r.tipo))],
    alertas: vigentes.filter(r => r.alerta).length,
    url: registros.length ? "/v1/tributos/ex-tarifarios/" + codigo + ".json" : null,
    vigentes, futuros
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
  // Não multiplique centenas de descrições técnicas por item na busca paginada.
  const { vigentes, futuros, ...ex_tarifarios } = exTarifarios(codigo, referencia);
  return { ipi, ii: { ...importacao(codigo, referencia), ex_tarifarios }, ibs_cbs: ibsCbs(codigo, referencia), is: seletivo(codigo, referencia) };
}
