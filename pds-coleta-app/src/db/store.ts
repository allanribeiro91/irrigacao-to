import * as SQLite from 'expo-sqlite';

/**
 * Armazenamento local do aparelho (SQLite, funciona no Expo Go e no app instalado).
 *
 * Duas tabelas simples:
 * - registros: as linhas de cada coleção (coletas, anexos, fila), em JSON por id;
 * - kv: preferências e caches (catálogo, estruturas dos formulários).
 *
 * O volume é pequeno (centenas de coletas por aparelho), então cada coleção é
 * carregada inteira na abertura e consultada em memória; toda escrita vai na hora
 * para o disco.
 */
const db = SQLite.openDatabaseSync('agrocoleta.db');

db.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS registros (
    tabela TEXT NOT NULL,
    id TEXT NOT NULL,
    dados TEXT NOT NULL,
    atualizado_em INTEGER NOT NULL,
    PRIMARY KEY (tabela, id)
  );
  CREATE TABLE IF NOT EXISTS kv (
    chave TEXT PRIMARY KEY NOT NULL,
    valor TEXT NOT NULL
  );
`);

export type LinhaBruta = Record<string, unknown> & { id: string };

export const store = {
  carregar(tabela: string): LinhaBruta[] {
    const linhas = db.getAllSync<{ dados: string }>(
      'SELECT dados FROM registros WHERE tabela = ?',
      tabela,
    );
    const saida: LinhaBruta[] = [];
    for (const l of linhas) {
      try { saida.push(JSON.parse(l.dados)); } catch { /* linha corrompida: ignora */ }
    }
    return saida;
  },
  gravar(tabela: string, linha: LinhaBruta) {
    db.runSync(
      'INSERT OR REPLACE INTO registros (tabela, id, dados, atualizado_em) VALUES (?, ?, ?, ?)',
      tabela, linha.id, JSON.stringify(linha), Date.now(),
    );
  },
  apagar(tabela: string, id: string) {
    db.runSync('DELETE FROM registros WHERE tabela = ? AND id = ?', tabela, id);
  },
  transacao(fn: () => void) {
    db.withTransactionSync(fn);
  },

  kvLer(chave: string): string | undefined {
    const linha = db.getFirstSync<{ valor: string }>('SELECT valor FROM kv WHERE chave = ?', chave);
    return linha?.valor;
  },
  kvGravar(chave: string, valor: string) {
    db.runSync('INSERT OR REPLACE INTO kv (chave, valor) VALUES (?, ?)', chave, valor);
  },
  kvApagar(chave: string) {
    db.runSync('DELETE FROM kv WHERE chave = ?', chave);
  },
};
