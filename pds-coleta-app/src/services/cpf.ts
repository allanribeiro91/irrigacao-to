export function digitosCpf(valor: string): string {
  return valor.replace(/\D/g, '').slice(0, 11);
}

export function formatarCpf(valor: string): string {
  const digitos = digitosCpf(valor);
  return digitos
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}
