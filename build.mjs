import { resumo, proximidade, tituloProduto } from "./site/ficha.mjs";
import { cpSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { catalogo, edicao, tabelaIPI, tributos, catalogoSVRS, svrs, vigente } from "./tributos.mjs";
import { catalogoIS, tabelaIS, importacao, tabelaII, catalogoII, tabelaEx, catalogoEx, exTarifarios } from "./tributos.mjs";

const origem = "https://openncm.pedrobrasil.com.br";
const tabela = JSON.parse(readFileSync("dados.json", "utf8"));
const { referencia, itens } = tabela;
const data = referencia.split("-").reverse().join("/");
const modelos = {};
const base = readFileSync("site/index.html", "utf8")
  .replace(/<template id="([\w-]+)">([\s\S]*?)<\/template>/g, (_, nome, html) => {
    modelos[nome] = html;
    return "";
  })
  .replace('<span id="data"></span>', '<span id="data">Tabela de ' + data + '</span>');

const urls = [];
const capitulos = new Map();
const indice = [];
const formatar = codigo => codigo.replace(/(....)(..)(..)/, "$1.$2.$3");
const escapar = texto => texto.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const limitar = (texto, max) => texto.length > max ? texto.slice(0, max - 1).trimEnd() + "…" : texto;

// O diretório gerado deve perder também os códigos extintos entre builds.
cpSync("site", "dist", { recursive: true });
cpSync("tributos", "dist/v1/tributos", { recursive: true });
cpSync(new URL(import.meta.resolve("@vercel/analytics")), "dist/vercel-analytics.mjs");
for (const pasta of ["dist/v1/ncm", "dist/ncm", "dist/capitulo"]) {
  mkdirSync(pasta, { recursive: true });
  for (const arquivo of readdirSync(pasta)) {
    if (/^\d+(-\d+)?\.(json|html)$/.test(arquivo)) unlinkSync(pasta + "/" + arquivo);
  }
}

function pagina(rota, titulo, descricao, corpo, tipo, trilha = []) {
  const url = origem + rota;
  const nome = escapar(titulo);
  const resumo = escapar(limitar(descricao, 170));
  const entidades = [{ "@type": tipo, name: titulo, description: descricao, url, inLanguage: "pt-BR" }];
  if (trilha.length) {
    const links = [["OpenNCM", "/"], ...trilha];
    entidades.push({
      "@type": "BreadcrumbList",
      itemListElement: links.map(([name, path], i) => ({
        "@type": "ListItem", position: i + 1, name, item: origem + path
      }))
    });
    const navegacao = links.map(([texto, href]) => `<a href="${href}">${escapar(texto)}</a>`).join(" / ");
    corpo = `<div class="trilha" aria-label="Caminho de navegação">${navegacao}</div>` + corpo;
  }
  const schema = JSON.stringify({ "@context": "https://schema.org", "@graph": entidades }).replaceAll("<", "\\u003c");
  const verificacao = rota === "/" ? `
  <meta name="google-site-verification" content="w5qAxC0jDRf5Ss9fAHl1jeaIMz8tZqTd4fhmTfqBbnI">
  <meta name="msvalidate.01" content="DC43A1BE558FB57EA14F454B6F269BCC">` : "";
  const estiloFicha = rota.startsWith("/ncm/") || rota === "/comparar" ? '<link rel="stylesheet" href="/ficha.css">' : "";
  const tags = `<title>${nome}</title>${verificacao}
  <meta name="description" content="${resumo}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:site_name" content="OpenNCM">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${nome}">
  <meta property="og:description" content="${resumo}">
  <script type="application/ld+json">${schema}</script>`;
  const html = base.replace('<link rel="stylesheet" href="/estilo.css">', tag => tag + estiloFicha).replace("<!-- metadados -->", () => tags).replace("<!-- pagina -->", () => corpo);
  writeFileSync("dist" + (rota === "/" ? "/index" : rota) + ".html", html);
  urls.push(url);
}

const percentual = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });
function tratamento(ipi) {
  if (ipi.situacao === "sem_correspondencia") return "Sem correspondência";
  if (ipi.situacao === "nao_tributado") return "NT · Não tributado";
  return percentual.format(ipi.aliquota_percentual) + "%";
}

function painelIPI(ipi) {
  const linhas = ipi.excecoes.map(ex => `<li><b>Ex ${escapar(ex.ex)}</b>
    <span>${escapar(ex.descricao)}</span><strong>${tratamento(ex)}</strong></li>`).join("");
  return `<section id="ipi" class="painel ipi" aria-label="Imposto sobre Produtos Industrializados">
    <div class="ipi-topo"><div><div class="etiqueta"><i></i>IPI · Linha básica</div>
    <h2>${tratamento(ipi)}</h2></div><a href="/tipi">${escapar(ipi.edicao)} →</a></div>
    ${linhas ? `<h3>Exceções da TIPI (${ipi.excecoes.length})</h3><ul>${linhas}</ul>` : ""}
    <p>${escapar(ipi.ressalva)} <a href="${edicao.fonte}">Fonte oficial ↗</a></p>
  </section>`;
}

function linkLegal(url) {
  const artigo = url.split("#art")[1];
  return `<a href="${escapar(url)}">LC 214/2025 · art. ${escapar(artigo)} ↗</a>`;
}

function reducoes(c) {
  return `Redução de alíquota · IBS ${percentual.format(c.reducao_ibs_percentual)}% · CBS ${percentual.format(c.reducao_cbs_percentual)}%`;
}

function detalheVinculo(v) {
  const campos = [["Descrição", v.descricao], ["Condição", v.condicao], ["Exceção", v.excecao], ["Observação", v.observacao]];
  return `<div class="vinculo"><small>Registro SVRS ${v.id} · Desde ${v.inicio.split("-").reverse().join("/")}${v.fim ? " até " + v.fim.split("-").reverse().join("/") : ""}</small>
    ${campos.filter(([, valor]) => valor).map(([rotulo, valor]) =>
      `<p><b>${rotulo}</b> · ${escapar(valor)}</p>`).join("")}</div>`;
}

function painelReforma(tributo) {
  const grupos = tributo.classificacoes.map(c => {
    const vedado = c.permissao === "VEDADO";
    return `<section class="classe">
      <div class="ipi-topo"><b>CST ${c.cst} · cClassTrib ${c.cClassTrib}</b>
      <span class="selo ${vedado ? "vedado" : ""}">${vedado ? "Vedado neste vínculo" : "Permitido sob condições"}</span></div>
      <h3>${escapar(c.nome)}</h3><p>${escapar(c.nome_cst)}</p>
      ${vedado ? "" : `<strong>${reducoes(c)}</strong>`}
      <details ${tributo.classificacoes.length === 1 ? "open" : ""}><summary>Condições e exceções (${c.vinculos.length})</summary>
      ${c.vinculos.map(detalheVinculo).join("")}</details>${linkLegal(c.legislacao)}
    </section>`;
  });
  return `<section id="ibs-cbs" class="painel ipi reforma">
    <div class="ipi-topo"><div class="etiqueta"><i></i>SVRS · NF-e · ${data}</div><a href="/ibs-cbs">Tabela e versões →</a></div>
    <h2>IBS e CBS</h2>
    ${grupos.length ? "" : "<strong>Sem vínculo explícito nos anexos consultados.</strong>"}
    <p>${escapar(tributo.ressalva)} <a href="${escapar(tributo.fonte)}">Fonte oficial ↗</a></p>${grupos.join("")}</section>`;
}

const dataBR = dia => dia.split("-").reverse().join("/");
const intervaloVigencia = r => dataBR(r.inicio) + (r.fim ? " a " + dataBR(r.fim) : " em diante");
const rotulosIS = { futura: "Vigência futura", vigente: "Na tabela vigente",
  encerrada: "Vigência encerrada", sem_linha: "Sem linha na NCMIS" };

function painelEx(resumo) {
  if (!resumo.url) return "";
  const {codigo, vigentes, futuros} = exTarifarios(resumo.codigo, referencia);
  const registros = [...vigentes, ...futuros];
  if (!registros.length) return "";
  return `<section id="ex-tarifarios">
    <div class="ipi-topo"><h3>Ex-tarifários · ${resumo.tipos.join(" e ")}</h3><a href="/ex-tarifarios">Base e versões →</a></div>
    <p>Arquivo de ${dataBR(resumo.arquivo_modificado_em)} · ${vigentes.length} no prazo · ${futuros.length} futuros</p>
    <p>Compare todas as especificações do bem com o texto do Ex. A redução depende desse enquadramento e das demais condições legais.</p>
    ${resumo.alertas ? '<p class="aviso-ex">Há registros que exigem conferência dos atos antes de aplicar qualquer redução.</p>' : ""}
    ${registros.length > 1 ? '<input type="search" id="filtrar-ex" placeholder="Número do Ex ou característica técnica" aria-label="Filtrar Ex desta NCM"><p id="quantidade-ex" role="status"></p>' : ""}
    <div class="lista-ex">${registros.map(r => `<details class="classe" data-ex="${r.ex}" ${registros.length === 1 ? "open" : ""}>
      <summary>${r.tipo} · Ex ${r.ex} · ${r.inicio > referencia ? "Futuro · " : ""}${r.alerta ? "Conferir atos" : "II condicional de 0%"}<span>${escapar(limitar(r.descricao, 110))}</span></summary>
      ${r.alerta ? '<p class="aviso-ex">' + escapar(r.alerta) + '</p>' : ""}
      ${(r.interrupcoes ?? []).map(i => "<p>" + escapar([dataBR(i.data), i.motivo, i.ato].filter(Boolean).join(" · ")) + "</p>").join("")}
      <p>${escapar(r.descricao)}</p><b>${intervaloVigencia(r)}</b>
      <small>${escapar(r.ato)}<br>Inclusão · ${escapar(r.inclusao)}</small></details>`).join("")}</div>
    <div class="exemplos-api"><a href="${resumo.url}">JSON da NCM</a><a href="/api?ex=${codigo}">Testar na API</a></div></section>`;
}

function painelII(ii) {
  const taxa = valor => valor == null ? "Sem registro" : percentual.format(valor) + "%";
  const linha = r => {
    const anexo = tabelaII.anexos[r.anexo];
    const cota = r.cota ? "Cota de " + percentual.format(Number(r.cota)) + " " + (r.unidade ?? "") : "";
    return `<div class="classe"><div class="ipi-topo"><b>${escapar(anexo.titulo)}${r.ex ? " · Ex " + r.ex : ""}</b>
      <strong>${taxa(r.aliquota_percentual)}</strong></div>
      <p>${escapar(r.descricao || "Confira o alcance no ato de inclusão.")}</p>
      <small>${intervaloVigencia(r)} · ${escapar(r.ato)}</small>
      ${[cota, r.observacao, r.enquadramento].filter(Boolean).map(t => "<p>" + escapar(t) + "</p>").join("")}</div>`;
  };
  const grupo = (regras, titulo) => regras.length ? `<details ${regras.length <= 3 ? "open" : ""}>
    <summary>${titulo} (${regras.length})</summary>${regras.map(linha).join("")}</details>` : "";
  const br = ii.anexo_ii;
  return `<section id="ii" class="painel ipi">
    <div class="ipi-topo"><div class="etiqueta"><i></i>Gecex · ${dataBR(ii.atualizacao)}</div><a href="/ii">TEC e versões →</a></div>
    <h2>Imposto de Importação</h2>
    <div class="ipi-topo"><b>TEC · Anexo I${ii.categoria ? " · " + ii.categoria : ""}</b><strong>${taxa(ii.tec_percentual)}</strong></div>
    ${br ? `<div class="ipi-topo"><b>Tarifa brasileira · Anexo II</b><strong>${taxa(br.aliquota_percentual)}</strong></div>
    <small>${escapar([br.fundamento, br.atos].filter(Boolean).join(" · "))}</small>` : ""}
    <p>${escapar(ii.ressalva)}</p>
    ${ii.tabelas_aeronauticas.length ? "<p>Setor aeronáutico · Confira o Anexo III, tabela " + ii.tabelas_aeronauticas.join(" e ") + ".</p>" : ""}
    ${grupo(ii.excecoes, "Exceções na referência de " + data)}
    ${grupo(ii.excecoes_futuras, "Exceções futuras")}
    <a href="/ii#anexos">Condições dos anexos e fonte oficial →</a>
    ${painelEx(ii.ex_tarifarios)}</section>`;
}

function linhaIS(r) {
  const valor = r.pIS == null ? escapar(r.regra_aliquota) : percentual.format(r.pIS) + "%";
  const unidade = r.adRemIS == null ? "" :
    " · " + r.adRemIS.toLocaleString("pt-BR", {style:"currency", currency:"BRL"}) + " por " + escapar(r.uTrib);
  return `<div class="classe"><div class="ipi-topo"><b>${r.ex ? "Ex " + r.ex : "Linha básica"}</b>
    <strong>${valor}${unidade}</strong></div><p>${escapar(r.descricao)}</p>
    <small>${r.inicio > referencia ? "Prevista para " : "Vigência de "}${intervaloVigencia(r)} · Fator na importação ${percentual.format(r.fator_importacao)}</small></div>`;
}

function painelIS(is) {
  const classes = is.previa_nfe?.classificacoes ?? is.classificacoes_nfe;
  const lista = classes.map(c => `<p><a href="/is#is-${c.cClassTribIS}">${c.CSTIS} · ${c.cClassTribIS}</a> — ${escapar(c.nome)}</p>`).join("");
  return `<section id="is" class="painel ipi seletivo">
    <div class="ipi-topo"><div class="etiqueta"><i></i>IS · ${rotulosIS[is.situacao]}</div><a href="/is">Tabela e versões →</a></div>
    <h2>Imposto Seletivo</h2>
    <p>${escapar(is.ressalva)}</p>
    ${[...is.linhas, ...is.linhas_futuras].map(linhaIS).join("")}
    ${lista ? `<details><summary>${is.previa_nfe ? "Prévia para " + dataBR(is.previa_nfe.data) : "NF-e"} · ${classes.length} classificações possíveis</summary>
    <p>Selecione conforme a operação. As classes incluem hipóteses de não incidência e suspensão.</p>${lista}</details>` : ""}
    </section>`;
}


const iconesFicha = {
  ipi:"M3 21V9l6 4V9l6 4 1-10h4l1 18H3ZM7 17h1m3 0h1m3 0h1",
  ii:"M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z",
  "ibs-cbs":"M3 7l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5",
  is:"M12 2 2 20h20L12 2Zm0 7v4m0 3v.3"
};
function cartoes(impostos) {
  return resumo(impostos).map(({id,nome,valor,nota}) => `<a class="tributo" href="#${id}">
    <span><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${iconesFicha[id]}"/></svg>${nome}<img src="/icons/arrow-right.svg" alt=""></span>
    <strong>${escapar(valor)}</strong><span>${escapar(nota)}</span></a>`).join("");
}

const posicoes = new Map();
for (const item of itens) {
  const posicao = item.codigo.slice(0,4);
  if (!posicoes.has(posicao)) posicoes.set(posicao, []);
  posicoes.get(posicao).push({codigo:item.codigo, partes:item.descricao_completa.split(" › ")});
}
function relacionados(codigo, niveis) {
  return posicoes.get(codigo.slice(0,4)).filter(i => i.codigo !== codigo)
    .map(i => ({ ...i, peso:proximidade(codigo, niveis, i.codigo, i.partes) }))
    .sort((a,b) => a.peso-b.peso).slice(0,3).map(i => {
    const partes = i.partes;
    return `<div class="vizinho"><a href="/ncm/${i.codigo}"><b>${formatar(i.codigo)}</b>
      <span>${escapar(tituloProduto(partes))}</span></a>
      <a class="par" aria-label="Comparar com ${formatar(i.codigo)}" href="/comparar?a=${codigo}&amp;b=${i.codigo}">Comparar</a></div>`;
  }).join("") || '<p>Não há outros códigos nesta posição.</p>';
}
function ficha(item, partes, impostos) {
  const codigo = item.codigo;
  const numero = formatar(codigo);
  const cap = codigo.slice(0, 2);
  const titulo = tituloProduto(partes);
  const texto = `NCM ${numero} – ${titulo}. Capítulo ${cap}, com início de vigência em ${item.inicio} conforme ${item.ato}.`;
  const campos = [
    ["Descrição original", item.descricao], ["Início de vigência", item.inicio],
    ["Ato legal", item.ato], ["Capítulo", cap + " · " + partes[0]], ["Tabela de referência", data]
  ];
  const corpo = modelos.registro.replaceAll("{{codigo}}", codigo).replace("{{data}}", data)
    .replace("<!-- resumo -->", () => `<div class="codigo-ficha"><h1>NCM ${numero}</h1><span class="vigente">Vigente</span></div>
      <h2 id="descricao">${escapar(titulo)}</h2>
      <p class="meta-ficha">Desde ${escapar(item.inicio)} · ${escapar(item.ato)} · <a href="#dados">Dados oficiais ↓</a></p>`)
    .replace("<!-- cartoes -->", () => cartoes(impostos))
    .replace("<!-- proximos -->", () => relacionados(codigo, partes))
    .replace("<!-- tributos -->", () => painelIPI(impostos.ipi) + painelII(impostos.ii) + painelReforma(impostos.ibs_cbs) + painelIS(impostos.is))
    .replace("<!-- hierarquia -->", () => partes.map(p => `<li>${escapar(p)}</li>`).join(""))
    .replace("<!-- dados -->", () => campos.map(([nome, valor]) => `<dt>${nome}</dt><dd>${escapar(valor)}</dd>`).join(""));
  const rota = "/ncm/" + codigo;
  pagina(rota, `NCM ${numero} – ${limitar(titulo, 65)} | OpenNCM`, texto, corpo, "WebPage",
    [["Capítulos", "/capitulos"], ["Capítulo " + cap, "/capitulo/" + cap], [numero, rota]]);
}

function links(lista) {
  return lista.map(item => {
    const texto = item.descricao_completa.split(" › ").slice(-2).join(" › ");
    return `<a class="item-ncm" href="/ncm/${item.codigo}"><strong>${formatar(item.codigo)}</strong> ${escapar(texto)}</a>`;
  }).join("\n");
}

for (const item of itens) {
  if (!/^[0-9]{8}$/.test(item.codigo)) throw Error("Código inválido");
  const cap = item.codigo.slice(0, 2);
  const partes = item.descricao_completa.split(" › ");
  if (!capitulos.has(cap)) capitulos.set(cap, { nome: partes[0], lista: [] });
  capitulos.get(cap).lista.push(item);
  const impostos = tributos(item.codigo, referencia);
  ficha(item, partes, impostos);
  writeFileSync("dist/v1/ncm/" + item.codigo + ".json", JSON.stringify({ referencia, ...item, tributos: impostos }));
  indice.push([item.codigo, item.descricao_completa]);
}

const quantidade = n => n.toLocaleString("pt-BR");
function quadro(titulo, totais, acoes, rotulo = "Última edição publicada") {
  return `<section class="painel edicao-tipi">
    <div class="etiqueta">${escapar(rotulo)}</div>
    <h2>${escapar(titulo)}</h2>
    <div class="totais-tipi">${totais.map(([n, legenda]) =>
      `<span><b>${quantidade(n)}</b> ${escapar(legenda)}</span>`).join("")}</div>
    <div class="links-quadro">${acoes}</div>
  </section>`;
}

function topo(grupo, titulo, conteudo, lateral) {
  return `<div class="topo-tipi"><section>
    <div class="etiqueta"><i></i>${escapar(grupo)}</div>
    <h1>${escapar(titulo)}<em>.</em></h1>${conteudo}
  </section>${lateral}</div>`;
}

function historico(tipo, catalogo, exemplo, descricao) {
  const caminho = "/v1/tributos/" + tipo;
  return `<section class="historico-tipi">
    <div class="ipi-topo"><h2>Histórico de edições</h2><div class="linha">
      <a class="botao" href="${caminho}.json">Catálogo JSON</a>
      <a class="botao" href="/api?${exemplo}">Testar na API <img alt="" src="/icons/code-xml.svg"></a>
    </div></div>
    <p>As datas indicam a publicação no OpenNCM.${tipo === "ipi" ? " Cada arquivo reúne os dados da edição por código NCM de oito dígitos." : ""}</p>
    ${catalogo.versoes.map(v => `<a class="versao-tipi" href="${caminho}/${v.versao}.json">
      <time datetime="${v.publicada_em}">${dataBR(v.publicada_em)}</time>
      <span>${escapar(descricao(v))}</span><code>${v.versao.slice(0,8)}</code>
      <b>Baixar JSON <img alt="" src="/icons/download.svg"></b></a>`).join("")}
  </section>`;
}

let diretorio = "";
let opcoes = "";
for (const [cap, { nome, lista }] of capitulos) {
  const rota = "/capitulo/" + cap;
  const rotulo = "Capítulo " + cap;
  diretorio += `<a class="item-ncm" href="${rota}"><strong>${rotulo}</strong> ${escapar(nome)}</a>`;
  opcoes += `<option value="${cap}">${cap} · ${escapar(nome)}</option>`;
  const total = Math.ceil(lista.length / 100);
  const endereco = n => n === 1 ? rota : rota + "-" + n;
  for (let n = 1; n <= total; n++) {
    const sufixo = n === 1 ? "" : " · Página " + n;
    const trilha = [["Capítulos", "/capitulos"], [rotulo, rota]];
    if (n > 1) trilha.push(["Página " + n, endereco(n)]);
    const corpo = `<article class="guia capitulo-guia">
      ${topo("Nomenclatura Comum do Mercosul", rotulo, `<p>${escapar(nome)}</p>
        <div class="exemplos-api"><a href="/?cap=${cap}">Pesquisar neste capítulo →</a><a href="/capitulos">Todos os capítulos</a></div>`,
        quadro("Referência de " + data, [[lista.length,"códigos"],[n,"página de " + total]],
          `<a href="/fontes">Fontes e versões →</a>`, "Classif · Receita Federal"))}
      <div class="grade-codigos">
      ${links(lista.slice((n - 1) * 100, n * 100))}
      </div><div class="paginacao">
        ${n > 1 ? `<a class="botao" href="${endereco(n-1)}">← Anterior</a>` : ""}
        ${n < total ? `<a class="botao" href="${endereco(n+1)}">Próxima →</a>` : ""}
      </div></article>`;
    pagina(endereco(n), `NCM ${rotulo} – ${limitar(nome, 55)}${sufixo} | OpenNCM`,
      `${rotulo}${sufixo} da NCM brasileira. ${lista.length} códigos de ${nome}`, corpo, "CollectionPage", trilha);
  }
}

const pastaEx = "dist/v1/tributos/ex-tarifarios/";
for (const arquivo of readdirSync(pastaEx)) {
  if (/^\d{8}\.json$/.test(arquivo)) unlinkSync(pastaEx + arquivo);
}
for (const codigo of Object.keys(tabelaEx.itens)) {
  writeFileSync(pastaEx + codigo + ".json", JSON.stringify(exTarifarios(codigo, referencia)));
}
const gruposEx = itens.filter(i => tabelaEx.itens[i.codigo]).map(i => {
  const {tipos, total_vigentes, total_futuros} = exTarifarios(i.codigo, referencia);
  if (!tipos.length) return "";
  return `<a class="item-ncm" data-tipo="${tipos.join(" ")}" href="/ncm/${i.codigo}#ex-tarifarios">
    <strong>${formatar(i.codigo)}</strong><span>${escapar(i.descricao_completa.split(" › ").slice(-2).join(" › "))}
    <b>${tipos.join(" e ")} · ${total_vigentes} no prazo${total_futuros ? " · " + total_futuros + " futuros" : ""}</b></span></a>`;
}).filter(Boolean);
pagina("/ex-tarifarios", "Ex-tarifários de BK e BIT por NCM | OpenNCM",
  "Consulte Ex-tarifários de bens de capital, informática e telecomunicações por NCM, descrição, ato e vigência.",
  `<article class="guia">
  ${topo("Imposto de Importação · MDIC", "Ex-tarifários", `
  <p>Consulte bens de capital (BK) e bens de informática e telecomunicações (BIT). Escolha a NCM para pesquisar o número do Ex ou uma característica técnica.</p>
  <div class="filtro-rtc"><input type="search" id="buscar-ex" aria-label="Buscar NCM" placeholder="Código ou descrição da NCM">
    <select id="tipo-ex" aria-label="Tipo de bem"><option value="">BK e BIT</option><option>BK</option><option>BIT</option></select></div>
  <div class="exemplos-api"><a href="/ncm/73081000#ex-tarifarios">Exemplo de BK</a><a href="/ncm/74101112#ex-tarifarios">Exemplo de BIT</a><a href="/ii">Consultar TEC →</a></div>`,
  quadro("Arquivo de " + dataBR(tabelaEx.arquivo_modificado_em), [[catalogoEx.versoes[0].total_bk,"registros BK"],[catalogoEx.versoes[0].total_bit,"registros BIT"]],
    `<a href="${escapar(tabelaEx.fonte)}">Painel da SDIC ↗</a><a href="#reducao">Condições ↓</a>`))}
  <section class="painel ipi"><div class="ipi-topo"><h2>Produtos por NCM</h2><span class="etiqueta">Referência de ${data}</span></div>
  <p role="status" id="total-ex">${gruposEx.length} códigos</p><div class="lista-ex" id="grupos-ex">${gruposEx.join("")}</div></section>
  <h2 id="reducao">Como conferir a redução</h2><div class="notas-guia">
  <p>As <a href="${tabelaEx.legislacao}">Resoluções Gecex 780 e 781 de 2025</a> preveem II de 0% para bens que atendam às condições. Verifique a descrição integral, a data da operação e os atos posteriores. O painel pode ter defasagem em relação ao Diário Oficial.</p>
  <p>A lista usa a aba de vigentes da base completa do <a href="${tabelaEx.fonte}">painel da SDIC ↗</a>. A data do arquivo vem dos metadados da planilha. <a href="/ii">Consultar a TEC e os demais anexos →</a></p>
  </div>
  ${historico("ex-tarifarios", catalogoEx, "ex=73081000", v => quantidade(v.total_bk) + " BK · " + quantidade(v.total_bit) + " BIT")}</article>`,
  "CollectionPage", [["Imposto de Importação", "/ii"], ["Ex-tarifários", "/ex-tarifarios"]]);

const anexosII = Object.entries(tabelaII.anexos);
const buscaII = itens.flatMap(({codigo, descricao_completa}) => {
  if (!tabelaII.itens[codigo]) return [];
  const ii = importacao(codigo, referencia);
  const anexos = new Set(ii.excecoes.map(r => r.anexo));
  if (ii.tabelas_aeronauticas.length) anexos.add("III");
  if (ii.anexo_ii) anexos.add("II");
  return [[codigo, descricao_completa, ii.tec_percentual, ii.anexo_ii?.aliquota_percentual, [...anexos]]];
});
writeFileSync("dist/tec.json", JSON.stringify(buscaII));
pagina("/ii", "Imposto de Importação por NCM · TEC e exceções | OpenNCM",
  "Pesquise a Tarifa Externa Comum, tarifas brasileiras, cotas e exceções do Imposto de Importação por NCM.",
  `<article class="guia">
  ${topo("Comércio exterior · MDIC", "Imposto de Importação", `
  <p>Compare a Tarifa Externa Comum (TEC) com a tarifa brasileira do Anexo II. Abra a ficha da NCM para conferir exceções, cotas e prazos.</p>
  <div class="filtro-rtc"><input id="buscar-ii" type="search" placeholder="NCM ou descrição" aria-label="Buscar NCM ou descrição">
  <select id="anexo-ii" aria-label="Filtrar por anexo"><option value="">Todos os anexos</option>
  ${anexosII.slice(1).map(([a,n]) => `<option value="${a}">${escapar(n.titulo)}</option>`).join("")}</select></div>
  <div class="exemplos-api"><a href="/ncm/11090000#ii">Glúten de trigo</a><a href="/ncm/87034000#ii">Veículos híbridos</a><a href="/ex-tarifarios">Ex-tarifários de BK e BIT →</a></div>`,
  quadro("TEC de " + dataBR(tabelaII.atualizacao), [[catalogoII.versoes[0].total_ncm,"códigos"],[catalogoII.versoes[0].total_excecoes,"exceções"]],
    `<a href="${escapar(tabelaII.fonte)}">Tarifas do MDIC ↗</a><a href="${escapar(tabelaII.arquivo)}">Planilha oficial ↓</a>`))}
  <section class="painel ipi"><div class="ipi-topo"><h2>Tarifas por NCM</h2><a href="#anexos">Anexos e condições ↓</a></div>
  <div class="etiqueta">Referência de ${data}</div>
  <p role="status" id="total-ii"></p><div id="produtos-ii"></div><button id="mais-ii" class="botao" hidden>Mostrar mais</button>
  </section>
  <h2 id="anexos">Alcance e condições</h2><div class="notas-guia">
  <p>Consolidado da <a href="https://www.gov.br/mdic/pt-br/assuntos/camex/resolucoes/gecex/resolucoes-compiladas/resolucao-gecex-no-272-de-19-de-novembro-de-2021-compilada">Resolução Gecex 272/2021</a>. O filtro considera as datas de cada exceção. O Anexo III indica possíveis vínculos pelo prefixo da NCM.</p>
  <p>Confira as condições da operação, acordos de origem, saldo das cotas e regimes específicos, inclusive <a href="/ex-tarifarios">Ex-tarifários de BK e BIT</a>. O portal não calcula o imposto devido.</p>
  </div><div class="anexos-guia">${anexosII.map(([,n]) => `<details class="classe"><summary>${escapar(n.titulo)}</summary><p>${escapar(n.atualizacao)}</p>${n.condicoes ? "<p>" + escapar(n.condicoes) + "</p>" : ""}</details>`).join("")}
  </div>
  ${historico("ii", catalogoII, "codigo=87034000", v => "TEC de " + dataBR(v.atualizacao) + " · " + quantidade(v.total_ncm) + " códigos · " + quantidade(v.total_excecoes) + " exceções")}</article>`,
  "CollectionPage", [["Imposto de Importação", "/ii"]]);

const codigosIS = itens.filter(i => tabelaIS.itens[i.codigo]);
const classesIS = Object.entries(tabelaIS.classificacoes).sort(([a], [b]) => a.localeCompare(b)).map(([codigo, c]) => {
  const cst = tabelaIS.cst[c.cst];
  const aviso = c.alerta ? `<p><b>${escapar(c.alerta)}</b></p>` : "";
  const reducao = c.pRedIS == null ? c.regra_reducao : percentual.format(c.pRedIS) + "%";
  return `<details id="is-${codigo}" class="classe" data-nfe="${c.nfe}">
    <summary><b>CSTIS ${c.cst} · cClassTribIS ${codigo}</b>
    <span class="selo">${c.nfe ? "NF-e" : "Outros documentos"}</span><span>${escapar(c.nome)}</span></summary>
    <p>${escapar(cst.nome)} · ${escapar(c.descricao)}</p>
    <strong>NCM na tabela · ${escapar(c.ncm_aplicavel)}</strong>
    <p>${intervaloVigencia(c)} · ${escapar(c.tipo_aliquota)}${c.pIS != null ? " · " + percentual.format(c.pIS) + "%" : ""}</p>
    ${reducao ? `<p>Redução · ${escapar(reducao)}</p>` : ""}${aviso}
    <small>${escapar([c.lc_214 && "LC 214/2025, " + c.lc_214, c.lei_15588 && "Lei 15.588/2026, " + c.lei_15588, c.outras_normas].filter(Boolean).join(" · "))}</small></details>`;
}).join("");
const fontesIS = tabelaIS.fontes;
pagina("/is", "Imposto Seletivo por NCM · CSTIS e cClassTribIS | OpenNCM",
  "Consulte as alíquotas e regras da NCMIS, as exceções da TIPI e as classificações do Imposto Seletivo.",
  `<article class="guia">
  ${topo("Reforma tributária · Portal Nacional da NF-e", "Imposto Seletivo", `
  <p>Consulte as linhas por NCM e Ex da TIPI. O capítulo IV da <a href="${fontesIS.lei15588.url}">Lei 15.588/2026</a> produz efeitos a partir de <strong>02/02/2027</strong>. Confira também o art. 409 e o Anexo XVII da <a href="${fontesIS.lc214.url}">LC 214/2025</a>.</p>
  <input id="buscar-is" type="search" placeholder="Código ou descrição do produto" aria-label="Buscar produto na NCMIS">
  <div class="exemplos-api"><a href="/ncm/22021000">Bebidas</a><a href="/ncm/87032100">Veículos</a><a href="/ncm/24022000">Cigarros</a><a href="/ncm/27011100">Minerais</a></div>
  `, quadro("NCMIS de " + dataBR(fontesIS.ncm.publicacao), [[codigosIS.length,"códigos"],[catalogoIS.versoes[0].total_vinculos_ncm,"linhas com NCM"]],
    `<a href="${escapar(tabelaIS.fonte)}">Portal da NF-e ↗</a><a href="#classes">Classificações ↓</a>`))}
  <section class="painel ipi"><div class="ipi-topo"><h2>Produtos na tabela do IS</h2><span class="etiqueta">Referência de ${data}</span></div>
  <p>O tratamento depende da operação. Confira embalagens de bebidas alcoólicas e produtos fumígenos, exclusões de caminhões e requisitos técnicos dos veículos. O portal não calcula o imposto devido.</p>
  <p role="status" id="total-is">${codigosIS.length} códigos</p>
  <div class="lista-rtc" id="produtos-is">${links(codigosIS)}</div></section>
  <section class="painel ipi" id="classes"><div class="etiqueta">${Object.keys(tabelaIS.cst).length} CSTIS · ${Object.keys(tabelaIS.classificacoes).length} cClassTribIS</div>
  <h2>Classificações do IS</h2>
  <p>“Todos” abrange os produtos com linha vigente na NCMIS. Os demais códigos de mercadoria são prefixos. Confira as datas de cada classe.</p>
  <div class="filtro-rtc"><input id="pesquisar-classe" type="search" placeholder="CSTIS, cClassTribIS ou descrição" aria-label="Filtrar classificações">
  <label><input type="checkbox" id="somente-nfe"> Apenas classes de NF-e</label></div>
  <p id="total-classes" role="status"></p><div class="lista-rtc">${classesIS}</div></section>
  ${historico("is", catalogoIS, "codigo=22021000", v => v.total_vinculos_ncm + " linhas · " + v.total_classes + " classes")}</article>`,
  "CollectionPage", [["Imposto Seletivo", "/is"]]);


const classesSVRS = Object.entries(svrs.classificacoes).sort(([a],[b]) => a.localeCompare(b));
const tabelaClasses = classesSVRS.map(([codigo, c]) => {
  const cst = svrs.cst[c.cst];
  const ativa = vigente(c, referencia) && vigente(cst, referencia);
  const contexto = !ativa ? "Fora da vigência" : c.nfe ? "NF-e" : "Outros documentos";
  return `<details class="classe" data-nfe="${ativa && c.nfe}">
    <summary><b>CST ${c.cst} · cClassTrib ${codigo}</b><span class="selo">${contexto}</span><span>${escapar(c.nome)}</span></summary>
    <p>${escapar(cst.nome)} · ${escapar(c.descricao)}</p><strong>${reducoes(c)}</strong>
    <p>Início na tabela ${c.inicio.split("-").reverse().join("/")}${c.fim ? " · Fim " + c.fim.split("-").reverse().join("/") : ""}</p>
    ${linkLegal(c.legislacao)}</details>`;
}).join("");
pagina("/ibs-cbs", "IBS e CBS por NCM · Tabela CST e cClassTrib | OpenNCM",
  "Pesquise os códigos CST e cClassTrib da SVRS, os percentuais de redução de IBS e CBS e os vínculos por NCM para NF-e.",
  `<article class="guia">
  ${topo("Reforma tributária · SVRS", "IBS e CBS", `
   <p>Consulte o Código de Situação Tributária (CST) e o Código de Classificação Tributária (cClassTrib). Para conferir as condições e vedações de uma mercadoria, abra a ficha da NCM.</p>
   <form class="tipi-busca" action="/" role="search"><input type="search" name="q" required maxlength="100" placeholder="Código NCM ou produto" aria-label="Buscar NCM"><button class="primario">Buscar NCM</button></form>
   <div class="exemplos-api"><a href="/ncm/09012100">Café · redução</a><a href="/ncm/10062010">Arroz · múltiplas condições</a><a href="/ncm/19053100">Biscoitos · sem vínculo</a></div>
  `, quadro("SVRS · " + dataBR(catalogoSVRS.versoes[0].publicada_em), [[Object.keys(svrs.cst).length,"CST"],[classesSVRS.length,"cClassTrib"]],
    `<a href="${escapar(svrs.fonte)}">Tabela da SVRS ↗</a><a href="#classes">Classificações ↓</a>`, "Publicação no OpenNCM"))}
   <section class="painel ipi" id="classes"><div class="etiqueta">${quantidade(catalogoSVRS.versoes[0].total_vinculos_ncm)} vínculos com NCM</div>
   <h2>Classificações tributárias</h2><p>Referência de vigência em ${data}. A redução informada para uma classe não é a alíquota final da operação.</p>
   <div class="filtro-rtc"><input id="pesquisar-classe" type="search" placeholder="CST, cClassTrib ou descrição" aria-label="Filtrar classificações">
   <label><input type="checkbox" id="somente-nfe"> Apenas NF-e vigentes</label></div><p role="status" id="total-classes"></p>
   <div class="lista-rtc">${tabelaClasses}</div></section>
   ${historico("ibs-cbs", catalogoSVRS, "codigo=10062010", v => v.total_cst + " CST · " + v.total_classes + " cClassTrib")}</article>`,
   "CollectionPage", [["IBS e CBS", "/ibs-cbs"]]);

const linhasIPI = Object.values(tabelaIPI.itens);

pagina("/tipi", "Tabela do IPI por NCM e exceções da TIPI | OpenNCM",
  "Consulte a linha básica do IPI, as exceções por produto e as edições da TIPI publicadas pelo OpenNCM.",
  `<article class="guia" id="tipi">
    ${topo("Tributos federais", "IPI por NCM", `
        <p>Consulte na TIPI a alíquota básica do Imposto sobre Produtos Industrializados e as exceções aplicáveis ao produto.</p>
        <form class="tipi-busca" action="/" role="search"><input type="search" name="q" required maxlength="100" placeholder="Código ou descrição do produto" aria-label="Buscar NCM"><button class="primario">Buscar NCM</button></form>
        <div class="exemplos-api"><a href="/ncm/22011000#ipi">Água mineral · Ex</a><a href="/ncm/09012100#ipi">Café · 0%</a><a href="/ncm/10062010#ipi">Arroz · NT</a></div>
      `, quadro(edicao.edicao, [[linhasIPI.length, "códigos"], [linhasIPI.reduce((n, i) => n + i.excecoes.length, 0), "exceções"]],
        `<a href="${escapar(edicao.fonte)}">Receita Federal ↗</a>`))}
    <div class="legenda-tipi">
      <div><b>0%</b><span>Alíquota zero</span></div>
      <div><b>NT</b><span>Produto não tributado</span></div>
      <div><b>Ex</b><span>Exceção conforme a descrição do produto</span></div>
    </div>
    <p>Confira a vigência no ato oficial, as notas complementares e as condições da operação. A consulta não calcula o imposto devido.</p>
    ${historico("ipi", catalogo, "codigo=22011000", v => v.edicao)}
  </article>`,
  "CollectionPage", [["TIPI", "/tipi"]]);
const publicacoes = [
  ["IPI · TIPI", "tipi", "ipi", edicao, edicao.edicao],
  ["Imposto de Importação · TEC", "ii", "ii", catalogoII.versoes[0], "Planilha de " + dataBR(tabelaII.atualizacao)],
  ["Ex-tarifários de BK e BIT", "ex-tarifarios", "ex-tarifarios", catalogoEx.versoes[0], "Arquivo de " + dataBR(tabelaEx.arquivo_modificado_em)],
  ["IBS e CBS · SVRS", "ibs-cbs", "ibs-cbs", catalogoSVRS.versoes[0], "CST e cClassTrib"],
  ["Imposto Seletivo", "is", "is", catalogoIS.versoes[0], "NCMIS de " + dataBR(fontesIS.ncm.publicacao)]
];
pagina("/fontes", "Fontes oficiais e versões das tabelas fiscais | OpenNCM",
  "Confira a data de referência da NCM, as fontes dos tributos e as edições publicadas no OpenNCM.",
  `<article class="guia fontes">
    ${topo("Dados abertos", "Fontes e versões", `<p>A data de publicação indica quando incorporamos uma edição. Confira a vigência no ato oficial. As rotinas diárias preservam a última edição publicada durante a revisão de alterações fiscais.</p>
      <div class="exemplos-api"><a href="https://github.com/phblbrasil/OpenNCM/actions">Ver execuções diárias ↗</a><a href="#relatar">Reportar divergência ↓</a></div>`,
      quadro("Referência de " + data, [[itens.length,"códigos"],[capitulos.size,"capítulos"]],
        `<a href="${escapar(tabela.fonte)}">Classif ↗</a><a href="/v1/ncm.json">Tabela JSON ↓</a>`, "NCM · Receita Federal"))}
    <div class="grade-fontes">
      <section class="painel"><h2>NCM · Busca comercial</h2><p>Os nomes comerciais e as sugestões de grafia auxiliam a busca. A descrição oficial e a hierarquia vêm do Classif.</p>
      <div class="exemplos-api"><a href="/">Consultar NCM</a><a href="https://github.com/phblbrasil/OpenNCM/blob/main/site/sinonimos.mjs">Dicionário comercial ↗</a></div></section>
      ${publicacoes.map(([titulo,rota,arquivo,v,nota]) => `<section class="painel">
        <h2><a href="/${rota}">${titulo}</a></h2><p>${escapar(nota)} · Publicada no OpenNCM em ${dataBR(v.publicada_em)}</p>
        <div class="exemplos-api"><a href="${escapar(v.fonte)}">Fonte oficial ↗</a><a href="/v1/tributos/${arquivo}.json">Versões</a><a href="/v1/tributos/${arquivo}/${v.versao}.json">Edição ${v.versao.slice(0,8)} ↓</a></div></section>`).join("")}
    </div>
    <section class="ipi-topo" id="relatar"><div><h2>Encontrou uma divergência?</h2><p>Informe o termo, a NCM e o link da fonte. O relato é público. Evite dados de clientes e documentos fiscais.</p></div>
    <a class="botao" href="https://github.com/phblbrasil/OpenNCM/issues/new">Reportar no GitHub ↗</a></section>
  </article>`, "CollectionPage", [["Fontes e versões", "/fontes"]]);

pagina("/capitulos", "Capítulos da NCM brasileira | OpenNCM", "Navegue por capítulo e consulte a descrição e o ato legal de cada NCM.",
  `<article class="guia">
    ${topo("Classificação de mercadorias", "Capítulos da NCM", `<p>Escolha um capítulo para ver os produtos e seus códigos de oito dígitos.</p>
      <input id="localizar-capitulo" type="search" placeholder="Número ou descrição do capítulo" aria-label="Filtrar capítulos">`,
      quadro("Referência de " + data, [[capitulos.size,"capítulos"],[itens.length,"códigos"]], '<a href="/">Buscar produto →</a><a href="/fontes">Fontes e versões →</a>', "Classif · Receita Federal"))}
    <p role="status" id="total-capitulos"></p><div class="grade-codigos">${diretorio}</div></article>`, "CollectionPage", [["Capítulos", "/capitulos"]]);
pagina("/", "Consulta de NCM por código ou descrição | OpenNCM",
  "Pesquise a tabela NCM brasileira por nome comercial, código, descrição e capítulo. Consulte a hierarquia, vigência e ato legal com dados do Classif da Receita Federal.",
  modelos.inicio.replace("<!-- dados-inicio -->", () => quadro("Tabela de " + data, [[itens.length,"códigos"],[capitulos.size,"capítulos"]], '<a href="/capitulos">Ver capítulos →</a><a href="/fontes">Fontes e versões →</a>', "Classif · Receita Federal")).replace("<!-- amostra -->", () => links(itens.slice(0, 10)))
    .replace("Carregando…", itens.length.toLocaleString("pt-BR") + " códigos"), "WebSite");
pagina("/comparar", "Comparar NCMs lado a lado | OpenNCM",
  "Compare dois códigos NCM, descrições oficiais, vigências, tributos e exceções por produto.", modelos.comparacao,
  "WebPage", [["Comparar NCMs", "/comparar"]]);
pagina("/api", "API NCM gratuita – Documentação e exemplos | OpenNCM",
  "Teste a API gratuita de NCM em JSON. Busque por descrição ou código, filtre por capítulo e pagine os resultados com exemplos em cURL.",
  modelos["docs-api"].replace("<!-- opcoes -->", () => opcoes), "TechArticle");
writeFileSync("dist/indice.json", JSON.stringify({ referencia, indice }));
writeFileSync("dist/v1/ncm.json", JSON.stringify(tabela));
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${origem}/sitemap.xml\n`);
writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(url => `<url><loc>${url}</loc></url>`).join("\n")}
</urlset>`);
console.log(urls.length, "páginas geradas");
