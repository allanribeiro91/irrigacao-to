// Datas no formato brasileiro; vazio ou inválido vira "Não informado".

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Não informado";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Não informado"
    : date.toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Não informado";

  const date = new Date(`${value.slice(0, 10)}T12:00:00`);

  return Number.isNaN(date.getTime())
    ? "Não informado"
    : date.toLocaleDateString("pt-BR");
}
