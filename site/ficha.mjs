const formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
const taxa = n => n == null ? "Sem registro" : formato.format(n) + "%";
const data = d => d.split("-").reverse().join("/");
export const numero = c => c.replace(/(....)(..)(..)/, "$1.$2.$3");
const contar = (n, um, varios) => n + " " + (n === 1 ? um : varios);
const excecoes = n => contar(n, "exceção", "exceções");

export const tituloProduto = partes => partes.slice(-2).join(" › ").replace(/:\s*› /g, " · ");

// Ordena pelos níveis oficiais compartilhados. A distância numérica apenas desempata.
export function proximidade(codigo, partes, outro, niveis) {
  let comuns = 0;
  while (comuns < partes.length - 1 && comuns < niveis.length - 1 &&
    partes[comuns] === niveis[comuns]) comuns++;
  return -comuns * 100000 - (codigo.slice(0,6) === outro.slice(0,6) ? 10000 : 0)
    + Math.abs(Number(codigo) - Number(outro));
}

export function resumo({ipi, ii, ibs_cbs: rtc, is}) {
  const classes = rtc.classificacoes.length;
  const ex = ii.ex_tarifarios.total_vigentes;
  const proxima = is.linhas_futuras.map(r => r.inicio).sort()[0];
  return [
    {id:"ipi", nome:"IPI", valor:ipi.situacao === "nao_tributado" ? "NT" : taxa(ipi.aliquota_percentual),
      nota:[ipi.situacao === "nao_tributado" ? "Não tributado" : "Linha básica da TIPI",
        ipi.excecoes.length ? excecoes(ipi.excecoes.length) : ""].filter(Boolean).join(" · ")},
    {id:"ii", nome:"Importação", valor:taxa(ii.tec_percentual),
      nota:["TEC", ii.anexo_ii && "Anexo II " + taxa(ii.anexo_ii.aliquota_percentual),
        ii.excecoes.length ? excecoes(ii.excecoes.length) : "", ex ? ex + " Ex" : ""].filter(Boolean).join(" · ")},
    {id:"ibs-cbs", nome:"IBS e CBS", valor:classes ? contar(classes,"classe","classes") : "Sem vínculo",
      nota:classes ? rtc.situacao === "somente_vedacoes" ? "Somente vedações" : "Consultar condições" : "Anexos da NF-e"},
    {id:"is", nome:"Imposto Seletivo", valor:({futura:"Futuro",vigente:"Vigente",encerrada:"Encerrado",sem_linha:"Sem registro"})[is.situacao],
      nota:is.situacao === "futura" ? "A partir de " + data(proxima) :
        is.linhas.length ? contar(is.linhas.length,"linha na NCMIS","linhas na NCMIS") : "Tabela NCMIS"}
  ];
}

export function campos(item) {
  const {ipi,ii,ibs_cbs:rtc,is} = item.tributos;
  const [i,imp,,seletivo] = resumo(item.tributos);
  const partes = item.descricao_completa.split(" › ");
  const ex = ii.ex_tarifarios;
  const c = (nome, valor, alvo, regras) => ({nome, valor, alvo, regras});
  const detalhe = linhas => linhas.length <= 3 ? linhas.map(r => {
    const rotulo = [r.anexo ? "Anexo " + r.anexo : "", r.ex ? "Ex " + r.ex : ""].filter(Boolean).join(" · ");
    return rotulo + " · " + (r.situacao === "nao_tributado" ? "NT" : taxa(r.aliquota_percentual));
  }) : [];
  const classes = rtc.classificacoes.map(r => r.cClassTrib + (r.permissao === "VEDADO" ? " · Vedado" :
    " · Redução condicional IBS " + taxa(r.reducao_ibs_percentual) + " / CBS " + taxa(r.reducao_cbs_percentual)));
  return [
    c("Produto", partes.at(-1), "dados"),
    c("Hierarquia", partes.slice(0,-1).join(" › "), "dados"),
    c("Vigente desde", item.inicio, "dados"),
    c("Ato legal", item.ato, "dados"),
    c("IPI · Linha básica", i.valor === "NT" ? "NT · Não tributado" : i.valor, "ipi"),
    c("Exceções da TIPI", [excecoes(ipi.excecoes.length), ...detalhe(ipi.excecoes)].join("\n"), "ipi", ipi.excecoes),
    c("Importação · TEC", [imp.valor,ii.categoria].filter(Boolean).join(" · "), "ii"),
    c("Tarifa brasileira · Anexo II", taxa(ii.anexo_ii?.aliquota_percentual), "ii", ii.anexo_ii),
    c("Exceções do II", [excecoes(ii.excecoes.length) + (ii.excecoes_futuras.length ? " · Futuras " + ii.excecoes_futuras.length : ""), ...detalhe(ii.excecoes)].join("\n"), "ii", [ii.excecoes,ii.excecoes_futuras]),
    c("Setor aeronáutico", ii.tabelas_aeronauticas.join(", ") || "Sem vínculo", "ii"),
    c("Ex-tarifários BK e BIT", [ex.tipos.join(" / "), ex.total_vigentes + " no prazo",
      ex.total_futuros ? ex.total_futuros + " futuros" : "", ex.alertas ? ex.alertas + " com alerta" : ""].filter(Boolean).join(" · "),
      ex.total_vigentes || ex.total_futuros ? "ex-tarifarios" : "ii", ex.total_vigentes || ex.total_futuros ? ex.url : null),
    c("IBS e CBS · cClassTrib", classes.join("\n") || "Sem vínculo explícito", "ibs-cbs", rtc.classificacoes),
    c("Imposto Seletivo", seletivo.valor + " · " + seletivo.nota, "is", [is.linhas,is.linhas_futuras,is.classificacoes_nfe,is.previa_nfe])
  ];
}

export function comparar(a,b) {
  if (a.referencia !== b.referencia) throw Error("As fichas têm datas diferentes. Atualize a página.");
  const outro = campos(b);
  return campos(a).map((esq, i) => {
    const dir = outro[i];
    const regrasDistintas = JSON.stringify(esq.regras) !== JSON.stringify(dir.regras);
    return { nome:esq.nome, valores:[esq,dir], diferente:esq.valor !== dir.valor || regrasDistintas,
      conferir:esq.valor === dir.valor && regrasDistintas };
  });
}

// Destaca o trecho entre as palavras comuns das duas descrições, preservando a ordem.
export function contraste(texto, outro) {
  const a = texto.split(" "), b = outro.split(" ");
  let p = 0, s = 0;
  const iguais = (x,y) => x?.toLowerCase() === y?.toLowerCase();
  while (p < a.length && iguais(a[p], b[p])) p++;
  while (s < Math.min(a.length,b.length) - p && iguais(a.at(-1-s), b.at(-1-s))) s++;
  return [a.slice(0,p), a.slice(p,a.length-s), a.slice(a.length-s)].map(t => t.join(" "));
}
