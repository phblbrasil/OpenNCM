import { readFileSync } from "node:fs";
import { filtrar, preparar, sugestoes } from "../site/filtros.mjs";
import { tributos } from "../tributos.mjs";

const { referencia, itens } = JSON.parse(readFileSync(new URL("../dados.json", import.meta.url), "utf8"));
const registros = itens.map(item => ({
  item, ...preparar(item.codigo, item.descricao_completa)
}));
const capitulos = new Set(itens.map(item => item.codigo.slice(0, 2)));
const nomes = new Map([
  ["autocomplete", "autocomplete"], ["search", "search"], ["q", "search"], ["chapter", "chapter"], ["capitulo", "chapter"],
  ["page", "page"], ["pagina", "page"], ["limit", "limit"], ["limite", "limit"]
]);

function erro(mensagem, status = 400) {
  return Response.json({ erro: mensagem }, { status, headers: { "Cache-Control": "no-store" } });
}

export function buscar(request) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  if (!["GET", "HEAD"].includes(request.method)) return erro("Use GET.", 405);
  const parametros = new Map();
  for (const [chave, valor] of new URL(request.url).searchParams) {
    const nome = nomes.get(chave);
    if (!nome || parametros.has(nome)) return erro("Parâmetro desconhecido ou repetido.");
    parametros.set(nome, valor.trim());
  }
  const completando = parametros.has("autocomplete");
  const termo = parametros.get(completando ? "autocomplete" : "search") ?? "";
  if (completando && (parametros.has("search") || parametros.has("page") || termo.length < 2)) {
    return erro("Use autocomplete com 2 a 100 caracteres, sem search nem page.");
  }
  const capitulo = parametros.get("chapter") ?? "";
  const pagina = parametros.get("page") ?? "1";
  const limite = parametros.get("limit") ?? (completando ? "5" : "20");
  if (termo.length > 100) return erro("Use até 100 caracteres na busca.");
  if (parametros.has("chapter") && !capitulos.has(capitulo)) return erro("Informe um capítulo válido com dois dígitos.");
  if (!/^[1-9]\d{0,5}$/.test(pagina)) return erro("page deve ser um inteiro entre 1 e 999999.");
  if (!/^(?:[1-9]\d?|100)$/.test(limite)) return erro("limit deve ser um inteiro entre 1 e 100.");

  if (completando && Number(limite) > 10) return erro("Use limit de 1 a 10 no autocomplete.");
  const resultados = filtrar(registros, termo, capitulo);
  const headers = { "Cache-Control": "public, max-age=60, s-maxage=600" };
  if (completando) {
    return Response.json({ referencia, sugestoes: sugestoes(resultados, Number(limite)) }, { headers });
  }
  const inicio = (Number(pagina) - 1) * Number(limite);
  return Response.json({
    referencia, total: resultados.length, pagina: Number(pagina), limite: Number(limite),
    paginas: Math.ceil(resultados.length / Number(limite)),
    itens: resultados.slice(inicio, inicio + Number(limite)).map(r => ({
      ...r.item, correspondencia: r.correspondencia, tributos: tributos(r.codigo, referencia)
    }))
  }, { headers });
}

export default { fetch: buscar };
