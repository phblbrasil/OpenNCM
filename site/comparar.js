import { preparar, filtrar } from "./filtros.mjs";
import { comparar, contraste, numero, proximidade, tituloProduto } from "./ficha.mjs";

function criar(tag, texto = "", classe = "") {
  const no = document.createElement(tag);
  no.textContent = texto;
  no.className = classe;
  return no;
}
function link(texto, url, classe) {
  const a = criar("a", texto, classe);
  a.href = url;
  return a;
}

function montarTabela(itens) {
  const secao = document.querySelector("#comparativo");
  const filtro = secao.querySelector("#diferentes");
  const campos = comparar(...itens);
  const total = campos.filter(c => c.diferente).length;
  secao.querySelector("#contagem").textContent = total === 1 ? "1 campo diferente" : total + " campos diferentes";
  secao.querySelector("#referencia-par").textContent = "Referência de " + itens[0].referencia.split("-").reverse().join("/") +
    " · Os campos em destaque diferem entre os produtos.";
  const topo = criar("tr");
  for (const texto of ["Característica", ...itens.map(i => numero(i.codigo))]) {
    const th = criar("th", texto);
    th.scope = "col";
    topo.append(th);
  }
  secao.querySelector("thead").append(topo);
  for (const c of campos) {
    const linha = criar("tr", "", c.diferente ? "diferente" : "");
    const nome = criar("th", c.nome);
    nome.scope = "row";
    if (c.conferir) nome.append(criar("small", "Registros distintos"));
    linha.append(nome);
    c.valores.forEach(({valor, alvo}, coluna) => {
      const celula = criar("td");
      const a = link("", "/ncm/" + itens[coluna].codigo + "#" + alvo);
      if (c.diferente && ["Produto", "Hierarquia"].includes(c.nome)) {
        const [antes, trecho, depois] = contraste(valor, c.valores[1-coluna].valor);
        a.append(antes);
        if (trecho) a.append(antes ? " " : "", criar("mark", trecho));
        if (depois) a.append(" ", depois);
      } else {
        a.textContent = valor;
      }
      celula.append(a);
      if (c.conferir) a.append(criar("span", "Ver detalhes ↗"));
      linha.append(celula);
    });
    secao.querySelector("tbody").append(linha);
  }
  filtro.onchange = () => secao.classList.toggle("apenas", filtro.checked);
  filtro.onchange();
  secao.hidden = false;
}

let indice;
async function carregarIndice() {
  if (!indice) {
    const r = await fetch("/indice.json");
    if (!r.ok) throw Error("Não foi possível carregar o índice.");
    const dados = await r.json();
    indice = dados.indice.map(([codigo, descricao]) => preparar(codigo, descricao));
  }
  return indice;
}

function seletor(posicao, item, outro) {
  const painel = criar("section", "", "painel selecao");
  painel.append(criar("div", posicao === 0 ? "Produto A" : "Produto B", "etiqueta"));
  const pesquisa = criar("div", "", "escolher");
  const campo = criar("input");
  campo.type = "search";
  campo.maxLength = 100;
  campo.placeholder = "Código ou nome do produto";
  campo.setAttribute("aria-label", posicao === 0 ? "Buscar produto A" : "Buscar produto B");
  const lista = criar("div", "", "opcoes-par");
  const aviso = criar("p", "", "nota-ficha");
  aviso.setAttribute("role", "status");
  pesquisa.append(campo, aviso, lista);
  let registros;
  function atualizar() {
    if (!registros) return;
    lista.replaceChildren();
    const termo = campo.value.trim();
    const codigo = termo.replace(/[.\s]/g, "");
    if (outro && codigo === outro.codigo) {
      aviso.textContent = "Essa NCM já foi selecionada. Escolha outro código.";
      return;
    }
    if (!termo && !outro) {
      aviso.textContent = "Pesquise por NCM, nome comercial ou descrição.";
      return;
    }
    const encontrados = filtrar(registros, termo || outro.codigo.slice(0,4))
      .filter(r => r.codigo !== outro?.codigo && r.codigo !== item?.codigo);
    if (!termo) {
      const partes = outro.descricao_completa.split(" › ");
      const peso = r => proximidade(outro.codigo, partes, r.codigo, r.partes);
      encontrados.sort((a,b) => peso(a)-peso(b));
    }
    const limite = termo ? 12 : 3;
    aviso.textContent = !encontrados.length ? (termo ? "Nenhuma outra NCM encontrada." : "Busque um produto para comparar.") :
      !termo ? "Na mesma posição da NCM" :
      encontrados.length > limite ? "Primeiros 12 resultados. Refine sua busca." : "Selecione um resultado";
    for (const r of encontrados.slice(0,limite)) {
      const params = new URLSearchParams();
      params.set(posicao === 0 ? "a" : "b", r.codigo);
      if (outro) params.set(posicao === 0 ? "b" : "a", outro.codigo);
      const a = link("", "/comparar?" + params);
      a.append(criar("b", numero(r.codigo)), criar("span", tituloProduto(r.partes)));
      lista.append(a);
    }
    lista.scrollTop = 0;
  }
  async function iniciar() {
    aviso.textContent = "Carregando códigos…";
    try {
      registros = await carregarIndice();
      atualizar();
    } catch {
      aviso.textContent = "Falha ao carregar os códigos. Recarregue a página.";
    }
  }
  campo.oninput = atualizar;
  campo.onkeydown = e => {
    if (e.key === "ArrowDown") lista.firstElementChild?.focus();
    if (e.key === "Enter" && lista.childElementCount === 1) lista.firstElementChild.click();
  };
  if (item) {
    const trocar = criar("button", "Trocar", "trocar");
    const ficha = criar("div", "", "produto-par");
    ficha.append(link(numero(item.codigo), "/ncm/" + item.codigo),
      criar("p", tituloProduto(item.descricao_completa.split(" › "))));
    painel.append(trocar, ficha);
    pesquisa.hidden = true;
    trocar.onclick = () => {
      pesquisa.hidden = !pesquisa.hidden;
      ficha.hidden = !pesquisa.hidden;
      trocar.textContent = pesquisa.hidden ? "Trocar" : "Cancelar";
      if (!pesquisa.hidden) {
        if (!registros) iniciar();
        campo.focus();
      }
    };
  } else if (outro) iniciar();
  else {
    aviso.textContent = "Pesquise por NCM, nome comercial ou descrição.";
    campo.addEventListener("focus", iniciar, { once:true });
  }
  painel.append(pesquisa);
  return painel;
}

export async function iniciarComparacao(params, copiar) {
  const aviso = document.querySelector("#mensagem");
  const codigos = ["a", "b"].map(id => params.get(id)?.replaceAll(".", ""));
  if (codigos[0] && codigos[0] === codigos[1]) {
    codigos[1] = null;
    aviso.textContent = "Para comparar, escolha duas NCMs diferentes.";
  }
  const itens = await Promise.all(codigos.map(async codigo => {
    if (!codigo) return null;
    try {
      if (!/^\d{8}$/.test(codigo)) throw Error();
      const resposta = await fetch("/v1/ncm/" + codigo + ".json");
      if (!resposta.ok) throw Error();
      const item = await resposta.json();
      if (item.codigo !== codigo) throw Error();
      return item;
    } catch {
      aviso.textContent = "Uma ficha está indisponível. Confira o código e selecione novamente.";
      return null;
    }
  }));
  document.querySelector("#pares").hidden = itens.every(Boolean);
  const escolhas = document.querySelector("#escolhas");
  for (const i of [0,1]) escolhas.append(seletor(i,itens[i],itens[1-i]));
  if (itens.every(Boolean)) {
    document.querySelector("#instrucoes-par").hidden = true;
    const compartilhar = document.querySelector("#compartilhar");
    compartilhar.hidden = false;
    copiar(compartilhar, () => location.href);
    montarTabela(itens);
  }
}
