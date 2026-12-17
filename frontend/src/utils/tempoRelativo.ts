import { formatDate } from "./formatDate";

/** "agora", "há 5 min", "há 3 h", "há 2 dias"; depois de uma semana, a data. */
export function tempoRelativo(value: string | null | undefined): string {
  if (!value) return "Nunca";

  const data = new Date(value);
  const segundos = Math.round((Date.now() - data.getTime()) / 1000);

  if (Number.isNaN(segundos)) return "Não informado";
  if (segundos < 60) return "agora";
  if (segundos < 3600) return `há ${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `há ${Math.floor(segundos / 3600)} h`;
  if (segundos < 7 * 86400) {
    const dias = Math.floor(segundos / 86400);
    return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
  }
  return formatDate(value);
}
