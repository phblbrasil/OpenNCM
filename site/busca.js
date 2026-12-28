import { filtrar, normalizar, preparar, sugestoes } from "./filtros.mjs";
import { ilustrar } from "./caixa.js";
import { iniciarPessoal } from "./pessoal.mjs";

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

const pessoal = iniciarPessoal();

function lembrarRetorno() {
  try { sessionStorage.setItem("consulta", location.search); } catch { /* Navegador sem armazenamento */ }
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
    ({ ...preparar(codigo, descricao), descricao, tec, br, anexos }));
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

function destacar(el, termo) {
  const termos = normalizar(termo).split(/[^a-z0-9]+/).filter(t => t.length > 2);
  if (!termos.length) return;
  const texto = el.textContent;
  let pos = 0;
  el.replaceChildren();
  for (const m of texto.matchAll(/[\p{L}\p{M}\d]+/gu)) {
    if (!termos.some(t => normalizar(m[0]).startsWith(t))) continue;
    el.append(texto.slice(pos, m.index), elemento("mark", m[0]));
    pos = m.index + m[0].length;
  }
  el.append(texto.slice(pos));
}

function completarBusca(campo) {
  const painel = $("#sugestoes");
  let ativo = -1;
  function fechar() {
    ativo = -1;
    painel.hidden = true;
    campo.setAttribute("aria-expanded", "false");
    campo.removeAttribute("aria-activedescendant");
  }
  function escolher(codigo) {
    fechar();
    lembrarRetorno();
    location.assign("/ncm/" + codigo);
  }
  function abrir(resultados) {
    fechar();
    painel.replaceChildren();
    if (campo.value.trim().length < 2 || !resultados.length) return;
    for (const s of sugestoes(resultados)) {
      const opcao = elemento("div", "", "sugestao");
      opcao.id = "opcao-" + s.codigo;
      opcao.dataset.codigo = s.codigo;
      opcao.setAttribute("role", "option");
      opcao.setAttribute("aria-selected", "false");
      const rotulo = s.correspondencia?.termo;
      const nome = elemento("b", rotulo || s.descricao);
      destacar(nome, campo.value);
      const resumo = elemento("span", "", "resumo-opcao");
      const detalhe = rotulo ? s.descricao + " · " + s.contexto : s.contexto;
      resumo.append(nome, elemento("small", detalhe));
      opcao.append(elemento("strong", formatar(s.codigo)), resumo);
      opcao.onmousedown = evento => evento.preventDefault();
      opcao.onclick = () => escolher(s.codigo);
      painel.append(opcao);
    }
    painel.hidden = false;
    campo.setAttribute("aria-expanded", "true");
  }
  campo.onblur = fechar;
  campo.onkeydown = evento => {
    if (evento.isComposing) return;
    if (evento.key === "Escape" && !painel.hidden) {
      evento.preventDefault();
      fechar();
    } else if (["ArrowDown", "ArrowUp"].includes(evento.key) && painel.childElementCount) {
      evento.preventDefault();
      painel.hidden = false;
      campo.setAttribute("aria-expanded", "true");
      const opcoes = painel.children;
      const passo = evento.key === "ArrowDown" ? 1 : -1;
      ativo = ativo < 0 ? (passo === 1 ? 0 : opcoes.length - 1) : (ativo + passo + opcoes.length) % opcoes.length;
      for (const el of opcoes) el.setAttribute("aria-selected", String(el === opcoes[ativo]));
      campo.setAttribute("aria-activedescendant", opcoes[ativo].id);
      opcoes[ativo].scrollIntoView({block:"nearest"});
    } else if (evento.key === "Enter" && ativo >= 0) {
      evento.preventDefault();
      escolher(painel.children[ativo].dataset.codigo);
    }
  };
  return { abrir, fechar };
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
    const registro = preparar(codigo, descricao);
    capitulos.set(capitulo, registro.partes[0]);
    return { ...registro, capitulo };
  });
  for (const [id, nome] of capitulos) filtro.add(new Option(id + " – " + nome, id));
  if (capitulos.has(parametros.get("cap"))) filtro.value = parametros.get("cap");

  const completar = completarBusca(campo);
  function renderizar(novaPagina = 1, digita = false) {
    const cap = filtro.value;
    $(".filtro span").textContent = cap ? "Capítulo " + cap : "Todos os capítulos";
    const resultados = filtrar(registros, campo.value, cap);
    const aviso = $("#aviso-busca");
    const match = resultados[0]?.correspondencia;
    aviso.hidden = !match;
    if (match) {
      const origem = match.tipo === "correcao" ? "Sugestão de grafia" : "Nome comercial";
      aviso.textContent = origem + " · " + match.termo + ". Confira a descrição oficial e as especificações do produto.";
    }
    completar.fechar();
    $("#sugestoes").replaceChildren();
    if (digita) completar.abrir(resultados);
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
    for (const { codigo, capitulo, partes, correspondencia } of resultados.slice(inicio, inicio + tamanho)) {
      const linha = elemento("div", "", "grade registro");
      const link = elemento("a", formatar(codigo));
      link.href = "/ncm/" + codigo;
      link.onclick = lembrarRetorno;
      const copiarCodigo = elemento("button", "", "copiar");
      copiarCodigo.title = "Copiar código " + codigo;
      copiarCodigo.setAttribute("aria-label", copiarCodigo.title);
      copiar(copiarCodigo, () => codigo);
      const celula = elemento("div", "", "linha");
      celula.append(link, copiarCodigo);
      const descricao = elemento("div", "", "texto");
      const nome = elemento("span", partes.at(-1));
      const contexto = elemento("small", partes.slice(1, -1).join(" › ").replace(/:$/, "") || partes[0]);
      if (correspondencia) {
        const apelido = elemento("b", correspondencia.termo, "apelido");
        destacar(apelido, campo.value);
        descricao.append(apelido);
      }
      destacar(nome, campo.value);
      destacar(contexto, campo.value);
      descricao.append(nome, contexto);
      linha.append(celula, descricao, elemento("span", capitulo + " · " + partes[0], "capitulo"), pessoal.estrela(codigo, partes.slice(-2).join(" › ")));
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
  campo.oninput = evento => { if (!evento.isComposing) renderizar(1, true); };
  campo.onfocus = () => {
    if (campo.value.trim().length >= 2) renderizar(pagina, true);
  };
  filtro.onchange = () => renderizar();
  $("#busca").onsubmit = evento => {
    evento.preventDefault();
    pessoal.buscar(campo.value, filtro.value);
    navegar(1);
  };
  for (const botao of document.querySelectorAll(".exemplos button")) {
    botao.onclick = () => {
      campo.value = botao.textContent;
      filtro.value = "";
      renderizar();
      pessoal.buscar(campo.value, "");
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
  pessoal.abrirFicha(codigo, $("#descricao").textContent);
  let anterior;
  try { anterior = sessionStorage.getItem("consulta"); } catch { return; }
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
  termo.value = (parametros.get("autocomplete") ?? parametros.get("search"))?.slice(0, 100) || "";
  cap.value = parametros.get("chapter") || "";
  page.value = parametros.get("page") || "1";
  limit.value = parametros.get("limit") || (parametros.has("autocomplete") ? "5" : "20");
  let rota = parametros.has("autocomplete") ? "autocomplete" : parametros.has("ex") ? "ex" : ["search", "chapter", "page", "limit"].some(p => parametros.has(p)) ? "busca" : "codigo";
  let requisicao;
  campo.value = (parametros.get("ex") ?? parametros.get("codigo"))?.slice(0, 10) || "09012100";
  function atualizar() {
    requisicao?.abort();
    const codigo = campo.value.replaceAll(".", "").trim();
    const completar = rota === "autocomplete";
    const busca = rota === "busca" || completar;
    termo.required = completar;
    termo.minLength = completar ? 2 : 0;
    page.disabled = page.parentElement.hidden = completar;
    limit.max = completar ? 10 : 100;
    $("#individual").hidden = $("#individual").disabled = rota !== "codigo" && rota !== "ex";
    $("#filtros").hidden = $("#filtros").disabled = !busca;
    const url = new URL("/v1/ncm", location.origin);
    if (busca) {
      if (termo.value.trim()) url.searchParams.set(completar ? "autocomplete" : "search", termo.value.trim());
      if (cap.value) url.searchParams.set("chapter", cap.value);
      if (!completar) url.searchParams.set("page", page.value);
      url.searchParams.set("limit", limit.value);
      $("#instrucao").textContent = completar ? "Digite pelo menos duas letras ou dígitos. A resposta traz até dez sugestões sem tributos." : "Combine os filtros ou deixe a busca em branco para listar os códigos.";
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
    const valido = form.checkValidity() && (!completar || termo.value.trim().length >= 2) && (!["codigo", "ex"].includes(rota) || /^\d{8}$/.test(codigo));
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
      if (rota === "autocomplete") {
        if (Number(limit.value) > 10) limit.value = 5;
        if (!termo.value) termo.value = "gela";
      }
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

// A CSP impede submissões nativas. A pesquisa sempre abre a página local de consulta.
for (const form of document.querySelectorAll(".tipi-busca")) {
  form.addEventListener("submit", evento => {
    evento.preventDefault();
    const campo = form.elements.namedItem("q");
    const q = campo.value.trim();
    if (q) {
      pessoal.buscar(q.slice(0, 100), "");
      location.assign("/?" + new URLSearchParams({q}));
    }
    else campo.focus();
  });
}

try {
  // Em telas pequenas, o cartão de edição fica entre a consulta e a lista.
  const buscaGuia = $(".topo-tipi #buscar-ii, .topo-tipi #buscar-ex, .topo-tipi #buscar-is");
  if (buscaGuia) {
    const total = document.getElementById(buscaGuia.id.replace("buscar-", "total-"));
    const atalho = elemento("a", "", "ir-resultados");
    atalho.href = "#" + total.id;
    const atualizarAtalho = () => {
      const filtro = $("#anexo-ii, #tipo-ex");
      atalho.hidden = !buscaGuia.value.trim() && !filtro?.value;
      atalho.textContent = total.textContent + " · Ver resultados ↓";
    };
    atualizarAtalho();
    new MutationObserver(atualizarAtalho).observe(total, {childList:true});
    buscaGuia.closest("section").querySelector(".exemplos-api").before(atalho);
    buscaGuia.addEventListener("keydown", evento => {
      if (evento.key === "Enter" && !evento.isComposing && !atalho.hidden) {
        buscaGuia.blur();
        total.scrollIntoView({block:"start"});
      }
    });
  }
  if (caminho === "/capitulos") {
    const campo = $("#localizar-capitulo");
    const links = Array.from(document.querySelectorAll(".grade-codigos a"), el => ({
      el, texto: normalizar(el.textContent), codigo: el.pathname.slice(-2)
    }));
    campo.oninput = () => {
      const q = normalizar(campo.value);
      const termos = q.split(" ");
      let total = 0;
      for (const { el, texto, codigo } of links) {
        el.hidden = /^\d+$/.test(q) ? !codigo.startsWith(q) && codigo !== q.padStart(2, "0") :
          !termos.every(t => texto.includes(t));
        if (!el.hidden) total++;
      }
      $("#total-capitulos").textContent = total + (total === 1 ? " capítulo" : " capítulos");
    };
    campo.oninput();
  } else if (caminho === "/comparar") {
    const { iniciarComparacao } = await import("./comparar.js");
    await iniciarComparacao(parametros, copiar);
  } else if (caminho === "/api") documentacao();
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
