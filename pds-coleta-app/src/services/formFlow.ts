import type { CondicaoSchema, PerguntaSchema, SchemaFormulario, SecaoSchema } from '@/services/formTypes';

export type PassoForm = {
  secaoIdx: number;
  secaoTitulo: string;
  secaoDescricao?: string | null;
  pergunta: PerguntaSchema;
};

function avaliar(r: CondicaoSchema, dados: Record<string, unknown>) {
  const atual = dados[r.origem];
  const alvo = r.valor;
  const vazio = atual == null || atual === '' || (Array.isArray(atual) && atual.length === 0)
    || (typeof atual === 'object' && atual !== null && Object.keys(atual as object).length === 0);
  switch (r.operador) {
    case 'IGUAL': return String(atual ?? '') === String(alvo ?? '');
    case 'DIFERENTE': return String(atual ?? '') !== String(alvo ?? '');
    case 'PREENCHIDO': return !vazio;
    case 'NAO_PREENCHIDO': return vazio;
    case 'CONTEM': return String(atual ?? '').includes(String(alvo ?? ''));
    case 'MAIOR': return Number(atual) > Number(alvo);
    case 'MENOR': return Number(atual) < Number(alvo);
    case 'MAIOR_IGUAL': return Number(atual) >= Number(alvo);
    case 'MENOR_IGUAL': return Number(atual) <= Number(alvo);
    default: return true;
  }
}

export function perguntaVisivel(
  codigo: string,
  condicoes: CondicaoSchema[] | undefined,
  dados: Record<string, unknown>,
) {
  const regras = (condicoes ?? []).filter((c) =>
    c.pergunta === codigo && (c.acao === 'EXIBIR' || c.acao === 'OCULTAR' || !c.acao),
  );
  if (regras.length === 0) return true;

  const porGrupo = new Map<number, CondicaoSchema[]>();
  for (const r of regras) {
    const g = r.grupo ?? 1;
    if (!porGrupo.has(g)) porGrupo.set(g, []);
    porGrupo.get(g)!.push(r);
  }
  const gruposOk = [...porGrupo.values()].some((grupo) => grupo.every((r) => avaliar(r, dados)));
  const acao = regras[0]?.acao ?? 'EXIBIR';
  if (acao === 'OCULTAR') return !gruposOk;
  return gruposOk;
}

/** Fila ágil: uma pergunta visível por passo (progressive disclosure). */
export function montarPassos(
  schema: SchemaFormulario,
  dados: Record<string, unknown>,
): PassoForm[] {
  const condicoes = schema.schema.condicoes;
  const passos: PassoForm[] = [];
  const secoes = [...(schema.schema.secoes ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

  secoes.forEach((secao, secaoIdx) => {
    const perguntas = [...(secao.perguntas ?? [])]
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
      .filter((p) => perguntaVisivel(p.codigo, condicoes, dados));
    for (const pergunta of perguntas) {
      passos.push({
        secaoIdx,
        secaoTitulo: secao.titulo,
        secaoDescricao: secao.descricao,
        pergunta,
      });
    }
  });
  return passos;
}

/** Tipos de resposta rápida: após escolher, avança sozinho (sem viesar opções). */
export function autoAvancaAposResposta(tipo: string) {
  const t = String(tipo || '').toUpperCase();
  return t === 'SELECAO_UNICA'
    || t === 'BOOLEANO'
    || t === 'DATA'
    || t === 'HORA'
    || t === 'DATA_HORA'
    || t === 'INTEIRO'
    || t === 'GPS'
    || t === 'FOTO';
}

export function secaoDePasso(schema: SchemaFormulario, secaoIdx: number): SecaoSchema | undefined {
  return schema.schema.secoes?.[secaoIdx];
}

export function idxInicialPasso(
  schema: SchemaFormulario,
  dados: Record<string, unknown>,
  etapaSalva: number,
): number {
  const passos = montarPassos(schema, dados);
  if (passos.length === 0) return 0;
  // Legado: etapa era índice de seção
  if (etapaSalva < (schema.schema.secoes?.length ?? 0)) {
    const i = passos.findIndex((p) => p.secaoIdx === etapaSalva);
    if (i >= 0) return i;
  }
  return Math.max(0, Math.min(etapaSalva, passos.length - 1));
}
