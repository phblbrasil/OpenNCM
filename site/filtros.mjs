export function normalizar(texto) {
  return texto.normalize("NFKD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function filtrar(registros, consulta, capitulo) {
  const termo = normalizar(consulta);
  const grupo = capitulo ? registros.filter(item => item.codigo.startsWith(capitulo)) : registros;
  if (!termo) return grupo;
  if (/^\d+$/.test(termo)) return grupo.filter(item => item.codigo.startsWith(termo));

  // Uma expressão exata evita misturar "café torrado" com "café não torrado".
  const exatos = grupo.filter(item => item.busca.includes(termo));
  if (exatos.length) return exatos;
  const palavras = termo.split(" ");
  return grupo.filter(item => palavras.every(p => item.busca.includes(p)));
}
