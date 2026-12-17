/** Texto para busca: sem acentos, minúsculo e sem espaços nas pontas. */
export function normalizarBusca(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
