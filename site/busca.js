import { ilustrar } from "./caixa.js";

const $ = seletor => document.querySelector(seletor);
const formato = new Intl.NumberFormat("pt-BR");
const normalizar = texto => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const formatar = codigo => codigo.replace(/(....)(..)(..)/, "$1.$2.$3");
const parametros = new URLSearchParams(location.search);
const caminho = location.pathname.replace(/\/$/, "");

function elemento(tag, texto, classe) {
  const el = document.createElement(tag);
  el.textContent = texto;
  if (classe) el.className = classe;
  return el;
}

function referencia(data) {
  $("#data").textContent = "Tabela de " + data.split("-").reverse().join("/");
}

function copiar(botao, valor) {
  const original = botao.textContent;
  let timer;
  botao.onclick = async () => {
    try {
      await navigator.clipboard.writeText(valor());
      botao.textContent = "Copiado";
    } catch {
      botao.textContent = "Falha ao copiar";
    }
    clearTimeout(timer);
    timer = setTimeout(() => botao.textContent = original, 1600);
  };
}

async function consulta() {
  $("#home").hidden = false;
  $("#consulta").ariaCurrent = "page";
  ilustrar($("canvas"));
  const campo = $("#busca input");
  const filtro = $("select");
  const lista = $("#lista");
  const tamanho = 10;
  let pagina = Number(parametros.get("pagina")) || 1;
  campo.value = parametros.get("q")?.slice(0, 100) || "";
  const resposta = await fetch("/indice.json");
  if (!resposta.ok) throw Error("Falha ao carregar a tabela. Recarregue a página.");
  const { indice, referencia: data } = await resposta.json();
  referencia(data);
  const capitulos = new Map();
  const registros = indice.map(([codigo, descricao]) => {
    const capitulo = codigo.slice(0, 2);
    const partes = descricao.split(" › ");
    capitulos.set(capitulo, partes[0]);
    return { codigo, capitulo, partes, busca: normalizar(descricao).replaceAll(".", "") };
  });
  for (const [id, nome] of capitulos) filtro.add(new Option(id + " – " + nome, id));
  if (capitulos.has(parametros.get("cap"))) filtro.value = parametros.get("cap");

  function renderizar(novaPagina = 1) {
    const termo = normalizar(campo.value.trim()).replaceAll(".", "");
    const palavras = termo.split(/\s+/);
    const cap = filtro.value;
    $(".filtro span").textContent = cap ? "Capítulo " + cap : "Todos os capítulos";
    let resultados = registros.filter(item => !cap || item.capitulo === cap);
    if (/^\d+$/.test(termo)) {
      resultados = resultados.filter(item => item.codigo.startsWith(termo));
    } else if (termo) {
      const exatos = resultados.filter(item => item.busca.includes(termo));
      resultados = exatos.length ? exatos : resultados.filter(item => palavras.every(p => item.busca.includes(p)));
    }
    const paginas = Math.ceil(resultados.length / tamanho);
    pagina = Math.max(1, Math.min(Math.trunc(novaPagina), paginas));
    const params = new URLSearchParams();
    if (campo.value) params.set("q", campo.value);
    if (cap) params.set("cap", cap);
    if (pagina > 1) params.set("pagina", pagina);
    history.replaceState(null, "", params.size ? "/?" + params : "/");
    $("#total").textContent = formato.format(resultados.length) + (resultados.length === 1 ? " código" : " códigos");
    lista.replaceChildren();
    const inicio = (pagina - 1) * tamanho;
    for (const { codigo, capitulo, partes } of resultados.slice(inicio, inicio + tamanho)) {
      const linha = elemento("div", "", "grade registro");
      const link = elemento("a", formatar(codigo));
      link.href = "/ncm/" + codigo;
      link.onclick = () => {
        sessionStorage.setItem("consulta", location.search);
      };
      const copiarCodigo = elemento("button", "", "copiar");
      copiarCodigo.title = "Copiar código " + codigo;
      copiarCodigo.setAttribute("aria-label", copiarCodigo.title);
      copiar(copiarCodigo, () => codigo);
      const celula = elemento("div", "", "linha");
      celula.append(link, copiarCodigo);
      const descricao = elemento("div", partes.at(-1), "texto");
      descricao.append(elemento("small", partes.slice(1, -1).join(" › ").replace(/:$/, "") || partes[0]));
      linha.append(celula, descricao, elemento("span", capitulo + " · " + partes[0], "capitulo"), elemento("i"));
      lista.append(linha);
    }
    if (!resultados.length) {
      const limpar = elemento("button", "Limpar filtros", "botao");
      limpar.onclick = () => {
        campo.value = filtro.value = "";
        renderizar();
      };
      lista.append(elemento("p", "Nenhum código encontrado. Tente outro termo ou capítulo."), limpar);
    }
    $(".paginacao").hidden = paginas < 2;
    $("#pagina").textContent = "Página " + pagina + " de " + formato.format(paginas);
    $("#anterior").disabled = pagina === 1;
    $("#proxima").disabled = pagina >= paginas;
  }
  function navegar(numero) {
    renderizar(numero);
    $("#resultados").scrollIntoView();
  }
  $("#anterior").onclick = () => navegar(pagina - 1);
  $("#proxima").onclick = () => navegar(pagina + 1);
  campo.oninput = filtro.onchange = () => renderizar();
  $("#busca").onsubmit = evento => {
    evento.preventDefault();
    navegar(1);
  };
  for (const botao of document.querySelectorAll(".exemplos button")) {
    botao.onclick = () => {
      campo.value = botao.textContent;
      filtro.value = "";
      renderizar();
      campo.focus();
    };
  }
  renderizar(pagina);
}

async function detalhe(codigo) {
  $("#detalhe").hidden = false;
  const anterior = sessionStorage.getItem("consulta");
  if (anterior?.startsWith("?")) $(".voltar").href = "/" + anterior;
  const ausente = "Código ausente nesta tabela. Volte à consulta para pesquisar.";
  if (!/^\d{8}$/.test(codigo)) throw Error(ausente);
  const url = "/v1/ncm/" + codigo;
  const resposta = await fetch(url);
  if (resposta.status === 404) throw Error(ausente);
  if (!resposta.ok) throw Error("Consulta indisponível. Tente novamente em um minuto.");
  const item = await resposta.json();
  referencia(item.referencia);
  const partes = item.descricao_completa.split(" › ");
  document.title = "NCM " + formatar(codigo) + " · " + partes.at(-1);
  $("#detalhe h1").textContent = "NCM " + formatar(codigo);
  $("#descricao").textContent = partes.slice(-2).join(" › ").replace(": › ", " · ");
  copiar($("#copiar"), () => codigo);
  $("#json").href = url;
  $("#testar").href = "/api?codigo=" + codigo;
  for (const parte of partes) $("ol").append(elemento("li", parte));
  for (const [nome, valor] of Object.entries({
    "Descrição original": item.descricao,
    "Início de vigência": item.inicio,
    "Ato legal": item.ato,
    "Capítulo": codigo.slice(0, 2) + " · " + partes[0]
  })) $("dl").append(elemento("dt", nome), elemento("dd", valor));
  $("#detalhe").classList.add("pronto");
}

function documentacao() {
  $("#api").hidden = false;
  $("#docs").ariaCurrent = "page";
  document.title = "API pública · OpenNCM";
  const campo = $("#codigo");
  const form = $("#requisicao");
  const saida = $("#resposta");
  const status = $("#http");
  const executar = $("#requisicao button");
  let tabela = false;
  let requisicao;
  campo.value = parametros.get("codigo")?.slice(0, 10) || "09012100";
  function atualizar() {
    requisicao?.abort();
    const codigo = campo.value.replaceAll(".", "").trim();
    const valido = tabela || /^\d{8}$/.test(codigo);
    const url = location.origin + (tabela ? "/v1/ncm.json" : "/v1/ncm/" + codigo);
    campo.hidden = $("label").hidden = tabela;
    $("#instrucao").textContent = tabela ? "Retorna todos os códigos. A prévia mostra os dois primeiros." : "Informe os oito dígitos, com ou sem pontos.";
    executar.disabled = $("#curl").disabled = !valido;
    $("#comando").textContent = valido ? 'curl "' + url + '"' : "Preencha os oito dígitos.";
    $("#abrir").href = valido ? url : "";
    $("#abrir").hidden = !valido;
    saida.textContent = "Execute a consulta para visualizar a resposta.";
    status.textContent = "";
    for (const botao of document.querySelectorAll(".rota")) {
      botao.setAttribute("aria-pressed", (botao.dataset.rota === "tabela") === tabela);
    }
  }
  campo.oninput = atualizar;
  for (const botao of document.querySelectorAll(".rota")) {
    botao.onclick = () => {
      tabela = botao.dataset.rota === "tabela";
      atualizar();
    };
  }
  copiar($("#curl"), () => $("#comando").textContent);
  form.onsubmit = async evento => {
    evento.preventDefault();
    if (executar.disabled) return;
    const controle = new AbortController();
    requisicao = controle;
    executar.disabled = true;
    status.textContent = "Consultando…";
    try {
      const resposta = await fetch($("#abrir").href, { signal: controle.signal });
      status.textContent = "HTTP " + resposta.status;
      if (!resposta.ok) {
        saida.textContent = resposta.status === 429 ? "Aguarde um minuto." : "Consulta indisponível. Confira o código.";
        return;
      }
      const dados = await resposta.json();
      if (tabela) dados.itens = dados.itens.slice(0, 2);
      saida.textContent = JSON.stringify(dados, null, 2);
    } catch {
      if (!controle.signal.aborted) status.textContent = "Falha na consulta";
    } finally {
      if (!controle.signal.aborted) executar.disabled = false;
    }
  };
  atualizar();
}

try {
  if (caminho === "/api" || location.hash === "#api") documentacao();
  else if (caminho.startsWith("/ncm/")) await detalhe(caminho.slice(5));
  else await consulta();
} catch (erro) {
  $("#erro").hidden = false;
  $("#erro").textContent = erro.message;
}
