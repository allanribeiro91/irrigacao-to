/**
 * Versão para o navegador (expo start --web): mesmo contrato do store nativo,
 * guardado no localStorage. Serve para testar o app no computador.
 */
export type LinhaBruta = Record<string, unknown> & { id: string };

const PREFIXO_TABELA = 'agrocoleta:db:';
const PREFIXO_KV = 'agrocoleta:';

function lerTabela(tabela: string): Record<string, LinhaBruta> {
  try { return JSON.parse(localStorage.getItem(PREFIXO_TABELA + tabela) || '{}'); } catch { return {}; }
}

function salvarTabela(tabela: string, linhas: Record<string, LinhaBruta>) {
  localStorage.setItem(PREFIXO_TABELA + tabela, JSON.stringify(linhas));
}

export const store = {
  carregar(tabela: string): LinhaBruta[] {
    return Object.values(lerTabela(tabela));
  },
  gravar(tabela: string, linha: LinhaBruta) {
    const t = lerTabela(tabela);
    t[linha.id] = linha;
    salvarTabela(tabela, t);
  },
  apagar(tabela: string, id: string) {
    const t = lerTabela(tabela);
    delete t[id];
    salvarTabela(tabela, t);
  },
  transacao(fn: () => void) {
    fn();
  },

  kvLer(chave: string): string | undefined {
    const v = localStorage.getItem(PREFIXO_KV + chave);
    return v == null ? undefined : v;
  },
  kvGravar(chave: string, valor: string) {
    localStorage.setItem(PREFIXO_KV + chave, valor);
  },
  kvApagar(chave: string) {
    localStorage.removeItem(PREFIXO_KV + chave);
  },
};
