import { sinonimos } from "./sinonimos.mjs";

export function normalizar(texto) {
  return texto.normalize("NFKD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}

// Mantém a normalização dos filtros de CST, Ex e códigos separada da busca textual.
const palavras = texto => normalizar(texto).replace(/[^a-z0-9]+/g, " ").trim();
const vocabulario = sinonimos.flatMap(([nomes, codigos]) => {
  const prefixos = codigos.split(" ");
  return nomes.split("|").map(nome => ({nome, termo: palavras(nome), prefixos}));
});

export function preparar(codigo, descricao) {
  const partes = descricao.split(" › ");
  const rotulo = partes.at(-1).replace(/^[-\s]+/, "");
  const niveis = partes.map(p => " " + palavras(p) + " ");
  return { codigo, partes, rotulo, niveis, texto: niveis.join("").replace(/ +/g, " ") };
}

// Só corrige uma edição em termos comerciais inequívocos, sem alterar códigos.
function proximo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return proximo(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function comerciais(grupo, entradas, corrigido = false) {
  const achados = new Map();
  for (const {nome, prefixos} of entradas) {
    for (const prefixo of prefixos) {
      for (const r of grupo) {
        if (!r.codigo.startsWith(prefixo) || achados.has(r.codigo)) continue;
        achados.set(r.codigo, { ...r, correspondencia: {
          tipo: corrigido ? "correcao" : "comercial", termo: nome
        } });
      }
    }
  }
  return [...achados.values()];
}

function oficial(grupo, termo) {
  const tokens = termo.split(" ").filter(t => !["de", "do", "da", "dos", "das", "e", "para", "em"].includes(t));
  if (!tokens.length) return [];
  const frase = " " + termo + " ";
  const partes = tokens.map((t, i) => " " + t + (i === tokens.length - 1 && t.length >= 3 ? "" : " "));
  const achados = [];
  let temFrase = false;
  for (const r of grupo) {
    if (!partes.every(t => r.texto.includes(t))) continue;
    let peso = 0;
    let exata = false;
    for (let i = r.niveis.length - 1; i >= 0; i--) {
      const nivel = r.niveis[i];
      const distancia = r.niveis.length - 1 - i;
      const bonus = i === 0 ? 0 : Math.max(1, 10 - distancia * 3);
      if (nivel.includes(frase) || (!termo.includes(" ") && nivel.includes(" " + termo + "s "))) {
        exata = true;
        peso = Math.max(peso, (nivel === frase || nivel === " " + termo + "s " ? 60 : nivel.startsWith(" " + termo) ? 45 : 35) + bonus);
      } else if (nivel.includes(" " + termo)) {
        peso = Math.max(peso, 20 + bonus);
      } else if (partes.every(t => nivel.includes(t))) {
        peso = Math.max(peso, 5 + bonus);
      }
    }
    temFrase ||= exata;
    achados.push({ r, peso, exata });
  }
  // Uma frase como "café torrado" não deve incluir "café não torrado".
  return achados.filter(a => !temFrase || a.exata)
    .sort((a, b) => b.peso - a.peso || a.r.codigo.localeCompare(b.r.codigo))
    .map(({r}) => r);
}

export function filtrar(registros, consulta, capitulo) {
  const grupo = capitulo ? registros.filter(r => r.codigo.startsWith(capitulo)) : registros;
  if (!consulta.trim()) return grupo;
  const codigo = consulta.replace(/[.\s]/g, "");
  if (/^\d+$/.test(codigo)) return grupo.filter(r => r.codigo.startsWith(codigo));
  const termo = palavras(consulta);
  if (!termo) return [];
  const exatos = vocabulario.filter(v => v.termo === termo);
  if (exatos.length) return comerciais(grupo, exatos);
  // Um complemento técnico restringe os candidatos do nome comercial.
  const composto = vocabulario.filter(v => termo.startsWith(v.termo + " "))
    .sort((a, b) => b.termo.length - a.termo.length)[0];
  if (composto) {
    const base = comerciais(grupo, [composto]);
    const filtrados = oficial(base, termo.slice(composto.termo.length + 1));
    if (filtrados.length) return filtrados;
  }
  const inicio = termo.length >= 2 ? vocabulario.filter(v => v.termo.startsWith(termo)) : [];
  const sugeridos = comerciais(grupo, inicio);
  const oficiais = oficial(grupo, termo);
  if (sugeridos.length && !oficiais.some(r => r.niveis.some(n => n.startsWith(" " + termo + " ") || n === " " + termo + " "))) {
    const vistos = new Set(sugeridos.map(r => r.codigo));
    return [...sugeridos, ...oficiais.filter(r => !vistos.has(r.codigo))];
  }
  if (oficiais.length || termo.length < 5 || /\d/.test(termo)) return oficiais;
  const candidatos = vocabulario.filter(v => proximo(termo, v.termo));
  return new Set(candidatos.map(v => v.prefixos)).size === 1 ? comerciais(grupo, candidatos, true) : [];
}

export function sugestoes(resultados, limite = 5) {
  // Evita preencher a lista curta com coincidências de prefixos distantes.
  // A tabela completa continua disponível ao enviar a consulta.
  const grupo = resultados[0]?.correspondencia
    ? resultados.filter(r => r.correspondencia)
    : resultados;
  return grupo.slice(0, limite).map(({codigo, rotulo, partes, correspondencia}) => ({
    codigo, descricao: rotulo, contexto: partes.at(-2) ?? partes[0], correspondencia
  }));
}
