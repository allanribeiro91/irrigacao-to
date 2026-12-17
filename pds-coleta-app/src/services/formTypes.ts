import type { CatalogoOut } from '@/services/api';

export type TipoPergunta =
  | 'TEXTO' | 'TEXTO_LONGO' | 'NUMERO' | 'INTEIRO'
  | 'DATA' | 'HORA' | 'DATA_HORA' | 'BOOLEANO'
  | 'SELECAO_UNICA' | 'SELECAO_MULTIPLA' | 'MATRIZ'
  | 'FOTO' | 'AUDIO' | 'VIDEO' | 'GPS';

export type OpcaoSchema = {
  id?: number;
  ordem?: number;
  valor: string;
  rotulo: string;
  permite_texto?: boolean;
};

export type PerguntaSchema = {
  id?: number;
  ordem?: number;
  codigo: string;
  rotulo: string;
  descricao?: string | null;
  ajuda?: string | null;
  tipo: TipoPergunta | string;
  obrigatorio?: boolean;
  minimo?: number | null;
  maximo?: number | null;
  mascara?: string | null;
  regex?: string | null;
  placeholder?: string | null;
  unidade?: string | null;
  valor_padrao?: string | null;
  matriz_multipla?: boolean;
  opcoes?: OpcaoSchema[];
  linhas?: Array<{ codigo: string; rotulo: string; ordem?: number }>;
};

export type SecaoSchema = {
  id?: number;
  ordem?: number;
  titulo: string;
  descricao?: string | null;
  perguntas?: PerguntaSchema[];
};

export type CondicaoSchema = {
  pergunta: string;
  origem: string;
  operador: string;
  valor?: string | null;
  grupo?: number;
  acao?: 'EXIBIR' | 'OCULTAR' | 'OBRIGAR' | string;
};

export type SchemaCompilado = {
  secoes: SecaoSchema[];
  condicoes?: CondicaoSchema[];
};

export type SchemaFormulario = {
  codigo: string;
  versao: number;
  hash: string;
  vigente?: boolean;
  status?: string;
  nome?: string;
  schema: SchemaCompilado;
};

export type CatalogoItem = CatalogoOut['formularios'][number];

/** Normaliza o JSON da API (pode vir com secoes na raiz ou em schema.secoes). */
export function normalizarSchema(raw: any, meta?: Partial<SchemaFormulario>): SchemaFormulario | null {
  if (!raw) return null;
  const codigo = String(raw.codigo ?? meta?.codigo ?? '');
  const versao = Number(raw.versao ?? meta?.versao ?? 0);
  const hash = String(raw.hash ?? meta?.hash ?? '');
  const bloco = raw.schema ?? raw;
  const secoes: SecaoSchema[] = Array.isArray(bloco?.secoes)
    ? bloco.secoes
    : Array.isArray(raw.secoes)
      ? raw.secoes
      : [];
  if (!codigo || secoes.length === 0) return null;
  return {
    codigo,
    versao,
    hash,
    vigente: raw.vigente ?? true,
    status: raw.status,
    nome: meta?.nome,
    schema: {
      secoes: secoes.map((s, i) => ({
        ...s,
        ordem: s.ordem ?? i + 1,
        perguntas: (s.perguntas ?? []).map((p, j) => ({ ...p, ordem: p.ordem ?? j + 1 })),
      })),
      condicoes: Array.isArray(bloco?.condicoes) ? bloco.condicoes : (raw.condicoes ?? []),
    },
  };
}

export function tituloColeta(payload: Record<string, unknown>, fallback = 'Coleta'): string {
  for (const k of ['nome', 'nome_propriedade', 'titulo', 'identificacao', 'produtor', 'proprietario_nome']) {
    const v = payload[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  const primeiro = Object.values(payload).find((v) => typeof v === 'string' && String(v).trim().length > 2);
  return typeof primeiro === 'string' ? primeiro.trim() : fallback;
}
