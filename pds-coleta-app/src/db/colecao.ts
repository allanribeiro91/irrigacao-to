import * as Crypto from 'expo-crypto';
import { store, type LinhaBruta } from './store';

/**
 * Camada de dados local do app, no lugar do WatermelonDB (que exige código nativo
 * próprio e não roda no Expo Go).
 *
 * Oferece o mesmo conjunto de operações que o app já usava:
 *   colecao.create / find / query(...)  ·  modelo.update / destroyPermanently
 *   consulta.fetch / fetchCount / observe / observeCount  ·  Q.where, Q.or, Q.sortBy…
 * Assim as telas e a sincronização continuam iguais. As linhas ficam em memória,
 * carregadas do SQLite na primeira consulta, e cada escrita é gravada na hora.
 */

// ============================================================
// Observáveis (o suficiente para .observe().subscribe(fn))
// ============================================================

export type Inscricao = { unsubscribe: () => void };

export type Observavel<T> = {
  subscribe: (fn: (valor: T) => void) => Inscricao;
};

// ============================================================
// Modelo base e definição de campos
// ============================================================

type TipoCampo = 'texto' | 'numero' | 'booleano' | 'data';

/** Liga as propriedades do modelo (camelCase) às colunas gravadas (snake_case). */
export function definirCampos(
  Classe: { prototype: object },
  campos: Record<string, [coluna: string, tipo: TipoCampo]>,
) {
  for (const [prop, [coluna, tipo]] of Object.entries(campos)) {
    Object.defineProperty(Classe.prototype, prop, {
      configurable: true,
      enumerable: true,
      get(this: Modelo) {
        const v = this._raw[coluna];
        if (v == null) return tipo === 'booleano' ? false : undefined;
        if (tipo === 'data') return new Date(Number(v));
        return v;
      },
      set(this: Modelo, valor: unknown) {
        if (valor == null) this._raw[coluna] = null;
        else if (tipo === 'data') this._raw[coluna] = valor instanceof Date ? valor.getTime() : Number(valor);
        else if (tipo === 'booleano') this._raw[coluna] = Boolean(valor);
        else if (tipo === 'numero') this._raw[coluna] = Number(valor);
        else this._raw[coluna] = String(valor);
      },
    });
  }
}

export abstract class Modelo {
  static table: string;

  _raw: LinhaBruta;
  /** Coleção dona do registro (preenchida ao carregar ou criar). */
  colecao!: Colecao<any>;

  constructor(raw: LinhaBruta) {
    this._raw = raw;
  }

  get id(): string {
    return this._raw.id;
  }

  /** Altera o registro e grava. Use os setters do próprio modelo dentro do builder. */
  async update(builder: (registro: this) => void): Promise<this> {
    builder(this);
    this._raw.updated_at = Date.now();
    this.colecao.persistir(this);
    return this;
  }

  /** Remove o registro do aparelho (sem lixeira). */
  async destroyPermanently(): Promise<void> {
    this.colecao.remover(this);
  }

  /** Emite o próprio registro a cada mudança na coleção, enquanto ele existir. */
  observe(): Observavel<this> {
    return {
      subscribe: (fn) => {
        fn(this);
        return this.colecao.ouvir(() => {
          if (this.colecao.existe(this.id)) fn(this);
        });
      },
    };
  }
}

// ============================================================
// Cláusulas de consulta (subconjunto do Q do WatermelonDB)
// ============================================================

type Condicao =
  | { op: 'eq'; valor: unknown }
  | { op: 'notEq'; valor: unknown }
  | { op: 'oneOf'; valor: unknown[] }
  | { op: 'like'; valor: string }
  | { op: 'lt'; valor: number }
  | { op: 'lte'; valor: number };

type Clausula =
  | { tipo: 'where'; coluna: string; cond: Condicao }
  | { tipo: 'or'; clausulas: Clausula[] }
  | { tipo: 'sortBy'; coluna: string; direcao: 'asc' | 'desc' }
  | { tipo: 'take'; n: number };

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** LIKE do SQL: % = qualquer trecho, _ = um caractere; sem diferenciar maiúsculas e acentos. */
function likeParaRegex(padrao: string): RegExp {
  const corpo = semAcento(padrao)
    .split('')
    .map((c) => (c === '%' ? '.*' : c === '_' ? '.' : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${corpo}$`, 's');
}

export const Q = {
  asc: 'asc' as const,
  desc: 'desc' as const,
  eq: (valor: unknown): Condicao => ({ op: 'eq', valor }),
  notEq: (valor: unknown): Condicao => ({ op: 'notEq', valor }),
  oneOf: (valor: unknown[]): Condicao => ({ op: 'oneOf', valor }),
  like: (valor: string): Condicao => ({ op: 'like', valor }),
  lt: (valor: number): Condicao => ({ op: 'lt', valor }),
  lte: (valor: number): Condicao => ({ op: 'lte', valor }),
  where(coluna: string, valorOuCond: unknown): Clausula {
    const cond =
      valorOuCond && typeof valorOuCond === 'object' && 'op' in (valorOuCond as object)
        ? (valorOuCond as Condicao)
        : ({ op: 'eq', valor: valorOuCond } as Condicao);
    return { tipo: 'where', coluna, cond };
  },
  or: (...clausulas: Clausula[]): Clausula => ({ tipo: 'or', clausulas }),
  sortBy: (coluna: string, direcao: 'asc' | 'desc' = 'asc'): Clausula => ({ tipo: 'sortBy', coluna, direcao }),
  take: (n: number): Clausula => ({ tipo: 'take', n }),
  /** Escapa % e _ digitados pelo usuário. */
  sanitizeLikeString: (texto: string) => texto.replace(/[%_]/g, ''),
};

function atende(raw: LinhaBruta, c: Clausula): boolean {
  if (c.tipo === 'or') return c.clausulas.some((x) => atende(raw, x));
  if (c.tipo !== 'where') return true;
  const v = raw[c.coluna] ?? null;
  const { cond } = c;
  switch (cond.op) {
    case 'eq': return v === (cond.valor ?? null);
    case 'notEq': return v !== (cond.valor ?? null);
    case 'oneOf': return cond.valor.includes(v);
    case 'like': return v != null && likeParaRegex(cond.valor).test(semAcento(String(v)));
    case 'lt': return v != null && Number(v) < cond.valor;
    case 'lte': return v != null && Number(v) <= cond.valor;
  }
}

// ============================================================
// Consulta
// ============================================================

export class Consulta<M extends Modelo> {
  constructor(private colecao: Colecao<M>, private clausulas: Clausula[]) {}

  private executar(): M[] {
    const filtros = this.clausulas.filter((c) => c.tipo === 'where' || c.tipo === 'or');
    const ordens = this.clausulas.filter((c): c is Extract<Clausula, { tipo: 'sortBy' }> => c.tipo === 'sortBy');
    const limite = this.clausulas.find((c): c is Extract<Clausula, { tipo: 'take' }> => c.tipo === 'take');

    let saida = this.colecao.todos().filter((m) => filtros.every((c) => atende(m._raw, c)));
    if (ordens.length) {
      saida = saida.sort((a, b) => {
        for (const o of ordens) {
          const va = (a._raw[o.coluna] ?? null) as any;
          const vb = (b._raw[o.coluna] ?? null) as any;
          if (va === vb) continue;
          const r = va == null ? -1 : vb == null ? 1 : va < vb ? -1 : 1;
          return o.direcao === 'desc' ? -r : r;
        }
        return 0;
      });
    }
    return limite ? saida.slice(0, limite.n) : saida;
  }

  async fetch(): Promise<M[]> {
    return this.executar();
  }

  async fetchCount(): Promise<number> {
    return this.executar().length;
  }

  observe(): Observavel<M[]> {
    return {
      subscribe: (fn) => {
        fn(this.executar());
        return this.colecao.ouvir(() => fn(this.executar()));
      },
    };
  }

  observeCount(): Observavel<number> {
    return {
      subscribe: (fn) => {
        let anterior = this.executar().length;
        fn(anterior);
        return this.colecao.ouvir(() => {
          const atual = this.executar().length;
          if (atual !== anterior) fn((anterior = atual));
        });
      },
    };
  }
}

// ============================================================
// Coleção
// ============================================================

type ClasseModelo<M extends Modelo> = { new (raw: LinhaBruta): M; table: string };

export class Colecao<M extends Modelo> {
  private linhas?: Map<string, M>;
  private ouvintes = new Set<() => void>();
  private aviso?: ReturnType<typeof setTimeout>;

  constructor(private Classe: ClasseModelo<M>) {}

  get table() {
    return this.Classe.table;
  }

  private mapa(): Map<string, M> {
    if (!this.linhas) {
      this.linhas = new Map();
      for (const raw of store.carregar(this.table)) {
        const m = new this.Classe(raw);
        m.colecao = this;
        this.linhas.set(m.id, m);
      }
    }
    return this.linhas;
  }

  todos(): M[] {
    return Array.from(this.mapa().values());
  }

  existe(id: string) {
    return this.mapa().has(id);
  }

  /** Avisa os observadores uma vez por ciclo, mesmo com várias escritas seguidas. */
  private notificar() {
    if (this.aviso) return;
    this.aviso = setTimeout(() => {
      this.aviso = undefined;
      this.ouvintes.forEach((fn) => fn());
    }, 0);
  }

  ouvir(fn: () => void): Inscricao {
    this.ouvintes.add(fn);
    return { unsubscribe: () => this.ouvintes.delete(fn) };
  }

  persistir(m: M) {
    store.gravar(this.table, m._raw);
    this.mapa().set(m.id, m);
    this.notificar();
  }

  remover(m: M) {
    store.apagar(this.table, m.id);
    this.mapa().delete(m.id);
    this.notificar();
  }

  async create(builder: (registro: M) => void): Promise<M> {
    const agora = Date.now();
    const m = new this.Classe({ id: Crypto.randomUUID(), created_at: agora, updated_at: agora, deleted_at: null });
    m.colecao = this;
    builder(m);
    this.persistir(m);
    return m;
  }

  async find(id: string): Promise<M> {
    const m = this.mapa().get(id);
    if (!m) throw new Error(`Registro ${id} não encontrado em ${this.table}`);
    return m;
  }

  query(...clausulas: Clausula[]): Consulta<M> {
    return new Consulta(this, clausulas);
  }
}

// ============================================================
// Banco
// ============================================================

export const database = {
  /**
   * Mantido para compatibilidade com o código existente. Cada gravação já é
   * síncrona e atômica (uma linha por vez no SQLite), então não há fila: rodar
   * direto evita travar quando uma escrita chama outra.
   */
  write<T>(fn: () => Promise<T>): Promise<T> {
    return fn();
  },
};
