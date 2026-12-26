import { cpSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";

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
  const html = base.replace("<!-- metadados -->", () => tags).replace("<!-- pagina -->", () => corpo);
  writeFileSync("dist" + (rota === "/" ? "/index" : rota) + ".html", html);
  urls.push(url);
}

function ficha(item, partes) {
  const codigo = item.codigo;
  const numero = formatar(codigo);
  const cap = codigo.slice(0, 2);
  const titulo = partes.slice(-2).join(" › ").replace(": › ", " · ");
  const texto = `NCM ${numero} – ${titulo}. Capítulo ${cap}, com início de vigência em ${item.inicio} conforme ${item.ato}.`;
  const campos = [
    ["Descrição original", item.descricao], ["Início de vigência", item.inicio],
    ["Ato legal", item.ato], ["Capítulo", cap + " · " + partes[0]], ["Tabela de referência", data]
  ];
  const corpo = modelos.registro.replaceAll("{{codigo}}", codigo)
    .replace("<!-- resumo -->", () => `<h1>NCM ${numero}</h1><h2 id="descricao">${escapar(titulo)}</h2>
      <p>Na tabela brasileira de ${data}, o código ${codigo} pertence ao capítulo ${cap} e está vigente desde ${escapar(item.inicio)}, conforme ${escapar(item.ato)}.</p>`)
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
  ficha(item, partes);
  writeFileSync("dist/v1/ncm/" + item.codigo + ".json", JSON.stringify({ referencia, ...item }));
  indice.push([item.codigo, item.descricao_completa]);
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
    const corpo = `<article><h1>${rotulo}<em>.</em></h1><h2>${escapar(nome)}</h2>
      <p>${lista.length} códigos na tabela de ${data}. Página ${n} de ${total}.</p>
      <a class="voltar" href="/?cap=${cap}">Pesquisar neste capítulo →</a>
      ${links(lista.slice((n - 1) * 100, n * 100))}
      <div class="paginacao">
        ${n > 1 ? `<a class="botao" href="${endereco(n-1)}">← Anterior</a>` : ""}
        ${n < total ? `<a class="botao" href="${endereco(n+1)}">Próxima →</a>` : ""}
      </div></article>`;
    pagina(endereco(n), `NCM ${rotulo} – ${limitar(nome, 55)}${sufixo} | OpenNCM`,
      `${rotulo}${sufixo} da NCM brasileira. ${lista.length} códigos de ${nome}`, corpo, "CollectionPage", trilha);
  }
}

pagina("/capitulos", "Capítulos da NCM brasileira | OpenNCM", "Navegue por capítulo e consulte a descrição e o ato legal de cada NCM.",
  `<article><h1>Capítulos da NCM<em>.</em></h1>${diretorio}</article>`, "CollectionPage", [["Capítulos", "/capitulos"]]);
pagina("/", "Consulta de NCM por código ou descrição | OpenNCM",
  "Pesquise a tabela NCM brasileira por código, descrição e capítulo. Consulte a hierarquia, vigência e ato legal com dados do Classif da Receita Federal.",
  modelos.inicio.replace("<!-- amostra -->", () => links(itens.slice(0, 10)))
    .replace("Carregando…", itens.length.toLocaleString("pt-BR") + " códigos"), "WebSite");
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
