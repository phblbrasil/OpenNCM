const campo = document.querySelector("input");
const lista = document.querySelector("#lista");
const mais = document.querySelector("#mais");
const api = document.querySelector("#api");
const formato = new Intl.NumberFormat("pt-BR");
const normalizar = texto => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let registros = [];
let resultados = [];
let exibidos = 0;

function pagina() {
  for (const { codigo, descricao } of resultados.slice(exibidos, exibidos + 15)) {
    const linha = document.createElement("details");
    const titulo = document.createElement("summary");
    const numero = document.createElement("strong");
    numero.textContent = codigo.replace(/(....)(..)(..)/, "$1.$2.$3");
    const caminho = descricao.split(" › ");
    titulo.append(numero, caminho.slice(-2).join(" › "));
    const texto = document.createElement("p");
    texto.textContent = descricao;
    const link = document.createElement("a");
    link.href = "/v1/ncm/" + codigo;
    link.textContent = "Ver registro JSON ↗";
    linha.append(titulo, texto, link);
    lista.append(linha);
    exibidos++;
  }
  mais.hidden = exibidos >= resultados.length;
}

function buscar() {
  const consulta = normalizar(campo.value.trim()).replaceAll(".", "");
  const termos = consulta.split(/\s+/);
  if (/^\d+$/.test(consulta)) {
    resultados = registros.filter(item => item.codigo.startsWith(consulta));
  } else {
    resultados = registros.filter(item => termos.every(t => item.busca.includes(t)));
    const exatos = resultados.filter(item => item.busca.includes(consulta));
    if (exatos.length) resultados = exatos;
  }
  document.querySelector("#total").textContent = resultados.length
    ? formato.format(resultados.length) + (resultados.length === 1 ? " resultado" : " resultados")
    : "Nenhum resultado. Tente outro termo ou parte do código.";
  lista.replaceChildren();
  exibidos = 0;
  pagina();
}

campo.oninput = buscar;
mais.onclick = pagina;
function abrirApi() {
  if (location.hash === "#api") api.open = true;
}
window.onhashchange = abrirApi;
abrirApi();
document.querySelector('nav a[href="#api"]').onclick = () => { api.open = true; };

async function iniciar() {
  const resposta = await fetch("/indice.json");
  if (!resposta.ok) throw Error("Índice indisponível");
  const { referencia, indice } = await resposta.json();
  registros = indice.map(([codigo, descricao]) => ({
    codigo, descricao, busca: codigo + " " + normalizar(descricao)
  }));
  document.querySelector("#data").textContent = "Tabela de " + referencia.split("-").reverse().join("/") + " · Receita Federal";
  campo.disabled = false;
  for (const botao of document.querySelectorAll("#exemplos button")) {
    botao.onclick = () => {
      campo.value = botao.textContent;
      buscar();
      campo.focus();
    };
  }
  buscar();
}
iniciar().catch(() => {
  document.querySelector("#data").textContent = "Falha ao carregar a tabela. Atualize a página.";
});
