import type { PerguntaSchema, SchemaFormulario } from '@/services/formTypes';

/** A resposta foi preenchida (vale para texto, listas, matrizes, GPS e arquivos). */
export function respondida(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v as object).length > 0;
  return true;
}

function rotuloOpcao(pergunta: PerguntaSchema, valor: unknown): string {
  const op = pergunta.opcoes?.find((o) => String(o.valor) === String(valor));
  return op?.rotulo ?? String(valor);
}

function formatarData(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

/** Texto legível de uma resposta, com os rótulos das opções em vez dos códigos. */
export function formatarResposta(pergunta: PerguntaSchema | undefined, valor: unknown): string {
  if (!respondida(valor)) return '—';
  const tipo = String(pergunta?.tipo ?? '').toUpperCase();

  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';

  if (tipo === 'GPS' && typeof valor === 'object') {
    const g = valor as { latitude?: number; longitude?: number; precisao_m?: number };
    if (g.latitude == null || g.longitude == null) return '—';
    const precisao = g.precisao_m != null ? ` (±${Math.round(g.precisao_m)} m)` : '';
    return `${Number(g.latitude).toFixed(6)}, ${Number(g.longitude).toFixed(6)}${precisao}`;
  }

  if (tipo === 'FOTO' || tipo === 'AUDIO' || tipo === 'VIDEO') {
    if (typeof valor === 'object') {
      const a = valor as { nomeArquivo?: string; nome?: string };
      return a.nomeArquivo || a.nome || 'Arquivo anexado';
    }
    return 'Arquivo anexado';
  }

  if (tipo === 'MATRIZ' && typeof valor === 'object' && !Array.isArray(valor)) {
    const linhas = pergunta?.linhas ?? [];
    return Object.entries(valor as Record<string, unknown>)
      .filter(([, v]) => respondida(v))
      .map(([linha, v]) => {
        const rotuloLinha = linhas.find((l) => l.codigo === linha)?.rotulo ?? linha;
        const resposta = Array.isArray(v) ? v.map((x) => rotuloOpcao(pergunta!, x)).join(', ') : rotuloOpcao(pergunta!, v);
        return `${rotuloLinha}: ${resposta}`;
      })
      .join('\n') || '—';
  }

  if (Array.isArray(valor)) {
    return valor.map((x) => (pergunta ? rotuloOpcao(pergunta, x) : String(x))).join(', ');
  }

  if (tipo === 'SELECAO_UNICA' && pergunta) return rotuloOpcao(pergunta, valor);
  if (tipo === 'DATA' && typeof valor === 'string') return formatarData(valor);
  if (typeof valor === 'object') return JSON.stringify(valor);

  const texto = String(valor);
  return pergunta?.unidade ? `${texto} ${pergunta.unidade}` : texto;
}

/** Perguntas do formulário na ordem das seções, para listar respostas. */
export function perguntasEmOrdem(schema: SchemaFormulario) {
  const secoes = [...(schema.schema.secoes ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  return secoes.map((secao) => ({
    titulo: secao.titulo,
    perguntas: [...(secao.perguntas ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)),
  }));
}

/** Sigla do formulário ("P1.3") a partir do nome, e o nome sem a sigla. */
export function separarNomeFormulario(nome: string): { sigla?: string; titulo: string } {
  const m = /^\s*([A-Z]\d+(?:\.\d+)*)\s*[-–—:·]?\s*(.*)$/.exec(nome || '');
  if (!m) return { titulo: nome };
  return { sigla: m[1], titulo: m[2] || nome };
}
