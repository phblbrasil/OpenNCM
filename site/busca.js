import { filtrar, normalizar } from "./filtros.mjs";
import { ilustrar } from "./caixa.js";

const $ = seletor => document.querySelector(seletor);
const formato = new Intl.NumberFormat("pt-BR");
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

async function tarifas() {
  $('nav a[href="/ii"]').ariaCurrent = "page";
  const resposta = await fetch("/tec.json");
  if (!resposta.ok) throw Error("Não foi possível carregar a TEC.");
  const itens = (await resposta.json()).map(([codigo, descricao, tec, br, anexos]) =>
    ({ codigo, descricao, tec, br, anexos, busca: normalizar(descricao) }));
  const busca = $("#buscar-ii"), filtro = $("#anexo-ii"), lista = $("#produtos-ii");
  const mais = $("#mais-ii");
  function mostrar(limite = 10) {
    const grupo = filtro.value ? itens.filter(i => i.anexos.includes(filtro.value)) : itens;
    const resultados = filtrar(grupo, busca.value, "");
    $("#total-ii").textContent = formato.format(resultados.length) + (resultados.length === 1 ? " código" : " códigos");
    lista.replaceChildren();
    for (const {codigo, descricao, tec, br} of resultados.slice(0, limite)) {
      const link = elemento("a", "", "item-ncm");
      link.href = "/ncm/" + codigo + "#ii";
      const linha = elemento("span", descricao.split(" › ").slice(-2).join(" › ").replace(/^(.{145}).{4,}$/u, "$1…"));
      const tarifas = "TEC " + formato.format(tec) + "%" + (br == null ? "" : " · Anexo II " + formato.format(br) + "%");
      linha.append(elemento("b", tarifas));
      link.append(elemento("strong", formatar(codigo)), linha);
      lista.append(link);
    }
    mais.hidden = resultados.length <= limite;
    mais.onclick = () => mostrar(limite + 20);
  }
  busca.oninput = filtro.onchange = () => mostrar();
  mostrar();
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
    return { codigo, capitulo, partes, busca: normalizar(descricao) };
  });
  for (const [id, nome] of capitulos) filtro.add(new Option(id + " – " + nome, id));
  if (capitulos.has(parametros.get("cap"))) filtro.value = parametros.get("cap");

  function renderizar(novaPagina = 1) {
    const cap = filtro.value;
    $(".filtro span").textContent = cap ? "Capítulo " + cap : "Todos os capítulos";
    const resultados = filtrar(registros, campo.value, cap);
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

function filtrarEx() {
  const campo = $("#filtrar-ex") || $("#buscar-ex");
  if (!campo) return;
  const tipo = $("#tipo-ex");
  const saida = tipo ? $("#total-ex") : $("#quantidade-ex");
  const linhas = Array.from(document.querySelectorAll(".lista-ex > [data-ex], .lista-ex > [data-tipo]"),
    el => ({el, texto: normalizar(el.textContent)}));
  function aplicar() {
    const termo = normalizar(campo.value);
    const numero = !tipo && termo.match(/^(?:ex\s*)?(\d{1,3})$/);
    const palavras = termo.split(" ");
    let total = 0;
    for (const {el, texto} of linhas) {
      const aceito = !tipo?.value || el.dataset.tipo.split(" ").includes(tipo.value);
      const coincide = numero ? el.dataset.ex === numero[1].padStart(3, "0") :
        palavras.every(p => texto.includes(p));
      el.hidden = !(aceito && coincide);
      if (!el.hidden) total++;
    }
    saida.textContent = formato.format(total) + (tipo ? (total === 1 ? " código" : " códigos") :
      (total === 1 ? " registro" : " registros"));
    $(".lista-ex").scrollTop = 0;
  }
  campo.oninput = aplicar;
  if (tipo) tipo.onchange = aplicar;
  aplicar();
}

function detalhe(codigo) {
  filtrarEx();
  copiar($("#copiar"), () => codigo);
  const anterior = sessionStorage.getItem("consulta");
  if (anterior?.startsWith("?")) $(".voltar").href = "/" + anterior;
}

function documentacao() {
  $("#api").hidden = false;
  $("#docs").ariaCurrent = "page";

  const campo = $("#codigo");
  const form = $("#requisicao");
  const saida = $("#resposta");
  const status = $("#http");
  const executar = $("#requisicao button");
  const termo = $("#termo");
  const cap = $("#cap");
  const page = $("#page");
  const limit = $("#limit");
  termo.value = parametros.get("search")?.slice(0, 100) || "";
  cap.value = parametros.get("chapter") || "";
  page.value = parametros.get("page") || "1";
  limit.value = parametros.get("limit") || "20";
  let rota = parametros.has("ex") ? "ex" : ["search", "chapter", "page", "limit"].some(p => parametros.has(p)) ? "busca" : "codigo";
  let requisicao;
  campo.value = (parametros.get("ex") ?? parametros.get("codigo"))?.slice(0, 10) || "09012100";
  function atualizar() {
    requisicao?.abort();
    const codigo = campo.value.replaceAll(".", "").trim();
    const busca = rota === "busca";
    $("#individual").hidden = $("#individual").disabled = rota !== "codigo" && rota !== "ex";
    $("#filtros").hidden = $("#filtros").disabled = !busca;
    const url = new URL("/v1/ncm", location.origin);
    if (busca) {
      if (termo.value.trim()) url.searchParams.set("search", termo.value.trim());
      if (cap.value) url.searchParams.set("chapter", cap.value);
      url.searchParams.set("page", page.value);
      url.searchParams.set("limit", limit.value);
      $("#instrucao").textContent = "Combine os filtros ou deixe a busca em branco para listar os códigos.";
    } else if (rota === "codigo") {
      url.pathname += "/" + codigo;
      $("#instrucao").textContent = "Informe os oito dígitos, com ou sem pontos.";
    } else if (rota === "ex") {
      url.pathname = "/v1/tributos/ex-tarifarios/" + codigo + ".json";
      $("#instrucao").textContent = "Informe uma NCM com Ex, como 73081000. Códigos ausentes retornam 404.";
    } else if (["ipi", "ibs-cbs", "is", "ii", "ex-tarifarios"].includes(rota)) {
      url.pathname = "/v1/tributos/" + rota + ".json";
      $("#instrucao").textContent = "Lista as edições publicadas, da mais recente para a mais antiga.";
    } else {
      url.pathname += ".json";
      $("#instrucao").textContent = "Retorna todos os códigos. A prévia mostra os dois primeiros.";
    }
    const valido = form.checkValidity() && (!["codigo", "ex"].includes(rota) || /^\d{8}$/.test(codigo));
    executar.disabled = $("#curl").disabled = !valido;
    $("#comando").textContent = valido ? 'curl "' + url + '"' : "Confira os campos da consulta.";
    $("#abrir").href = valido ? url : "";
    $("#abrir").hidden = !valido;
    saida.textContent = "Execute a consulta para visualizar a resposta.";
    status.textContent = "";
    for (const botao of document.querySelectorAll(".rota")) {
      botao.setAttribute("aria-pressed", botao.dataset.rota === rota);
    }
  }
  form.oninput = evento => {
    if ([termo, cap, limit].includes(evento.target)) page.value = "1";
    atualizar();
  };
  for (const botao of document.querySelectorAll(".rota")) {
    botao.onclick = () => {
      rota = botao.dataset.rota;
      if (rota === "ex" && campo.value === "09012100") campo.value = "73081000";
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
    if (matchMedia("(max-width: 920px)").matches) $(".terminal").scrollIntoView({ block: "start" });
    try {
      const resposta = await fetch($("#abrir").href, { signal: controle.signal });
      status.textContent = "HTTP " + resposta.status;
      if (!resposta.ok) {
        saida.textContent = resposta.status === 429 ? "Aguarde um minuto." : "Consulta indisponível. Confira o código.";
        return;
      }
      const dados = await resposta.json();
      if (rota === "tabela") dados.itens = dados.itens.slice(0, 2);
      saida.textContent = JSON.stringify(dados, null, 2);
    } catch {
      if (!controle.signal.aborted) status.textContent = "Falha na consulta";
    } finally {
      if (!controle.signal.aborted) executar.disabled = false;
    }
  };
  atualizar();
}

function classificacoes() {
  document.querySelector('nav a[href="' + caminho + '"]').ariaCurrent = "page";
  const campo = $("#pesquisar-classe");
  const nfe = $("#somente-nfe");
  const linhas = Array.from(document.querySelectorAll("#classes details"), el => ({
    el, texto: normalizar(el.textContent)
  }));
  function filtrarClasses() {
    const palavras = normalizar(campo.value).split(" ");
    let total = 0;
    for (const { el, texto } of linhas) {
      el.hidden = (nfe.checked && el.dataset.nfe !== "true") || !palavras.every(p => texto.includes(p));
      if (!el.hidden) total++;
    }
    $("#total-classes").textContent = total === 1 ? "1 classificação" : total + " classificações";
  }
  campo.oninput = nfe.onchange = filtrarClasses;
  filtrarClasses();
  if (caminho === "/is") {
    const busca = $("#buscar-is");
    const produtos = document.querySelectorAll("#produtos-is a");
    busca.oninput = () => {
      const termos = normalizar(busca.value).split(" ");
      let total = 0;
      for (const produto of produtos) {
        const texto = normalizar(produto.textContent);
        produto.hidden = !termos.every(t => texto.includes(t));
        if (!produto.hidden) total++;
      }
      $("#total-is").textContent = total + (total === 1 ? " código" : " códigos");
    };
    if (/^#is-[0-9]{6}$/.test(location.hash)) {
      const alvo = document.getElementById(location.hash.slice(1));
      if (alvo) {
        alvo.open = true;
        alvo.scrollIntoView({ block: "center" });
      }
    }
  }
}

try {
  if (caminho === "/api") documentacao();
  else if (caminho === "/ibs-cbs" || caminho === "/is") classificacoes();
  else if (caminho === "/ex-tarifarios") filtrarEx();
  else if (caminho === "/ii") await tarifas();
  else if (caminho === "/tipi") $('nav a[href="/tipi"]').ariaCurrent = "page";
  else if (location.hash === "#api") location.replace("/api");
  else if (caminho.startsWith("/ncm/")) await detalhe(caminho.slice(5));
  else if ($("#home")) await consulta();
} catch (erro) {
  $("#erro").hidden = false;
  $("#erro").textContent = erro.message;
}
