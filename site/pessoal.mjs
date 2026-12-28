const prefixo = "openncm:v1:";
const chave = item => item.codigo || [item.cap, item.q.toLowerCase()].join(":");

export function incluir(lista, item, limite = Infinity) {
  return [item, ...lista.filter(outro => chave(outro) !== chave(item))].slice(0, limite);
}

export function validar(json, tipo) {
  const dados = JSON.parse(json);
  if (!Array.isArray(dados)) return [];
  return dados.filter(item => {
    if (!item || typeof item !== "object") return false;
    if ("codigo" in item) return typeof item.codigo === "string" && /^\d{8}$/.test(item.codigo)
      && typeof item.nome === "string" && item.nome.length <= 240;
    return tipo === "recentes" && typeof item.q === "string" && item.q.length <= 100
      && typeof item.cap === "string" && /^(\d{2})?$/.test(item.cap) && (item.q || item.cap);
  });
}

export function iniciarPessoal() {
  const $ = id => document.getElementById(id);
  const painel = $("pessoal");
  const lista = $("itens-pessoais");
  const limpar = $("limpar-recentes");
  const botoes = new WeakMap();
  const memoria = { favoritos: [], recentes: [] };
  let atual = "favoritos";
  let temporario = false;

  function ler(tipo) {
    if (!temporario) {
      try { memoria[tipo] = validar(localStorage.getItem(prefixo + tipo) || "[]", tipo); }
      catch (erro) {
        if (erro instanceof SyntaxError) memoria[tipo] = [];
        else temporario = true;
      }
    }
    return memoria[tipo];
  }

  function gravar(tipo, itens) {
    memoria[tipo] = itens;
    if (!temporario) {
      try { localStorage.setItem(prefixo + tipo, JSON.stringify(itens)); }
      catch { temporario = true; }
    }
    atualizar(tipo);
  }

  function marcar(botao, salvo) {
    const { codigo } = botoes.get(botao);
    botao.setAttribute("aria-pressed", String(salvo));
    botao.title = salvo ? "Remover " + codigo + " dos favoritos" : "Adicionar " + codigo + " aos favoritos";
    botao.setAttribute("aria-label", botao.title);
    if (botao.id === "salvar-ncm") botao.textContent = salvo ? "Nos favoritos" : "Favoritar";
  }

  function atualizar(tipo) {
    const favoritos = ler("favoritos");
    $("minhas").classList.toggle("tem-favoritos", favoritos.length > 0);
    for (const botao of document.querySelectorAll(".estrela")) {
      marcar(botao, favoritos.some(item => item.codigo === botoes.get(botao).codigo));
    }
    if (painel.open && (!tipo || tipo === atual)) mostrar();
  }

  function estrela(codigo, nome, botao = document.createElement("button")) {
    const item = { codigo, nome: nome.slice(0, 240) };
    botoes.set(botao, item);
    botao.classList.add("estrela");
    marcar(botao, memoria.favoritos.some(f => f.codigo === codigo));
    botao.onclick = () => {
      const favoritos = ler("favoritos");
      const outros = favoritos.filter(f => f.codigo !== codigo);
      gravar("favoritos", outros.length < favoritos.length ? outros : [item, ...outros]);
      if (temporario) {
        if (!painel.open) $("minhas").click();
        else mostrar();
      }
    };
    return botao;
  }

  function mostrar() {
    const itens = ler(atual);
    const recentes = atual === "recentes";
    for (const tipo of ["favoritos", "recentes"]) {
      $(tipo).setAttribute("aria-pressed", String(tipo === atual));
    }
    limpar.hidden = !recentes || !itens.length;
    $("aviso-pessoal").textContent = temporario ? "Armazenamento indisponível. As alterações valem só nesta página." : "";
    lista.replaceChildren();
    if (!itens.length) {
      lista.textContent = recentes ? "As buscas confirmadas e as fichas abertas aparecerão aqui."
        : "Use a estrela nos resultados ou na ficha da NCM para salvar um favorito.";
    }
    for (const [indice, item] of itens.entries()) {
      const linha = document.createElement("div");
      const link = document.createElement("a");
      const descricao = document.createElement("span");
      const remover = document.createElement("button");
      linha.className = "linha";
      if (item.codigo) {
        link.href = "/ncm/" + item.codigo;
        link.textContent = item.codigo.replace(/(....)(..)(..)/, "$1.$2.$3");
        descricao.textContent = item.nome;
        if (recentes) linha.append(estrela(item.codigo, item.nome));
      } else {
        const params = new URLSearchParams();
        if (item.q) params.set("q", item.q);
        if (item.cap) params.set("cap", item.cap);
        link.href = "/?" + params;
        link.textContent = item.q || "Todos os produtos";
        descricao.textContent = item.cap ? "Busca · Capítulo " + item.cap : "Busca";
      }
      remover.textContent = "×";
      remover.title = "Remover " + link.textContent + (recentes ? " do histórico" : " dos favoritos");
      remover.setAttribute("aria-label", remover.title);
      remover.onclick = () => {
        gravar(atual, ler(atual).filter(outro => chave(outro) !== chave(item)));
        (lista.children[indice]?.lastElementChild || lista.lastElementChild?.lastElementChild || $(atual)).focus();
      };
      link.append(descricao);
      linha.prepend(link);
      linha.append(remover);
      lista.append(linha);
    }
  }

  $("minhas").onclick = () => {
    atual = ler("favoritos").length ? "favoritos" : "recentes";
    mostrar();
    painel.showModal();
  };
  $("fechar-pessoal").onclick = () => painel.close();
  for (const tipo of ["favoritos", "recentes"]) {
    $(tipo).onclick = () => { atual = tipo; mostrar(); };
  }
  limpar.onclick = () => {
    if (confirm("Limpar todas as consultas recentes neste navegador? Seus favoritos serão mantidos.")) {
      gravar("recentes", []);
      $("recentes").focus();
    }
  };
  window.addEventListener("storage", evento => {
    if (!evento.key || evento.key.startsWith(prefixo)) atualizar();
  });
  window.addEventListener("pageshow", () => atualizar());
  atualizar();

  function registrar(item) {
    gravar("recentes", incluir(ler("recentes"), item, 20));
  }
  return {
    estrela,
    abrirFicha(codigo, nome) {
      estrela(codigo, nome, $("salvar-ncm"));
      registrar({ codigo, nome: nome.slice(0, 240) });
    },
    buscar(termo, cap) {
      const q = termo.trim();
      if (q || cap) registrar({ q, cap });
    }
  };
}
