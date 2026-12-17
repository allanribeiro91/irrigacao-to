import { Q, database, filaCollection, FilaSync } from '@/db';

export const PRIORIDADE = { propriedade: 1, anexo: 2 } as const;
const MAX_TENTATIVAS = 5;

// Backoff exponencial com teto de 30min: em campo o sinal vai e volta,
// não faz sentido martelar a API a cada segundo.
export function calcularBackoff(tentativas: number) {
  const base = Math.min(2 ** tentativas * 5000, 30 * 60 * 1000);
  const jitter = Math.random() * 0.3 * base; // evita todos os aparelhos sincronizarem juntos
  return Date.now() + base + jitter;
}

export async function enfileirar(params: {
  entidade: 'propriedade' | 'anexo';
  registroId: string;
  operacao: 'create' | 'update' | 'delete' | 'upload';
  payload?: unknown;
}) {
  const existentes = await filaCollection
    .query(
      Q.where('registro_id', params.registroId),
      Q.where('status', Q.oneOf(['pendente', 'erro'])),
    )
    .fetch();

  // Deduplica: várias edições offline do mesmo registro viram um único job.
  await database.write(async () => {
    if (existentes.length > 0) {
      const [primeiro, ...resto] = existentes;
      await primeiro.update((f) => {
        f.operacao = primeiro.operacao === 'create' ? 'create' : params.operacao;
        f.payload = params.payload ? JSON.stringify(params.payload) : undefined;
        f.status = 'pendente';
        f.tentativas = 0;
        f.proximaTentativaEm = Date.now();
        f.ultimoErro = undefined;
      });
      await Promise.all(resto.map((r) => r.destroyPermanently()));
      return;
    }

    await filaCollection.create((f) => {
      f.entidade = params.entidade;
      f.registroId = params.registroId;
      f.operacao = params.operacao;
      f.payload = params.payload ? JSON.stringify(params.payload) : undefined;
      f.status = 'pendente';
      f.tentativas = 0;
      f.proximaTentativaEm = Date.now();
      f.prioridade = PRIORIDADE[params.entidade];
    });
  });
}

export function observarPendentes() {
  return filaCollection.query(Q.where('status', Q.oneOf(['pendente', 'erro', 'processando'])));
}

export async function proximosJobs(limite = 10): Promise<FilaSync[]> {
  return filaCollection
    .query(
      Q.where('status', Q.oneOf(['pendente', 'erro'])),
      Q.where('proxima_tentativa_em', Q.lte(Date.now())),
      Q.where('tentativas', Q.lt(MAX_TENTATIVAS)),
      Q.sortBy('prioridade', Q.asc),
      Q.sortBy('created_at', Q.asc),
      Q.take(limite),
    )
    .fetch();
}

export async function marcarProcessando(job: FilaSync) {
  await database.write(async () => {
    await job.update((f) => { f.status = 'processando'; });
  });
}

export async function marcarConcluido(job: FilaSync) {
  await database.write(async () => { await job.destroyPermanently(); });
}

export async function marcarErro(job: FilaSync, erro: string, transitorio: boolean) {
  await database.write(async () => {
    await job.update((f) => {
      f.tentativas += 1;
      f.status = 'erro';
      f.ultimoErro = erro.slice(0, 500);
      f.proximaTentativaEm = transitorio ? calcularBackoff(f.tentativas) : Number.MAX_SAFE_INTEGER;
    });
  });
}

export async function reenfileirarTodos() {
  const comErro = await filaCollection.query(Q.where('status', Q.oneOf(['erro', 'processando']))).fetch();
  await database.write(async () => {
    await Promise.all(
      comErro.map((j) =>
        j.update((f) => {
          f.status = 'pendente';
          f.tentativas = 0;
          f.proximaTentativaEm = Date.now();
          f.ultimoErro = undefined;
        }),
      ),
    );
  });
  return comErro.length;
}

export async function limparConcluidos() {
  const antigos = await filaCollection.query(Q.where('status', 'concluido')).fetch();
  await database.write(async () => {
    await Promise.all(antigos.map((j) => j.destroyPermanently()));
  });
}

/** Remove todos os itens da fila (pendente, erro, processando). */
export async function limparFilaInteira() {
  const todos = await filaCollection
    .query(Q.where('status', Q.oneOf(['pendente', 'erro', 'processando', 'concluido'])))
    .fetch();
  await database.write(async () => {
    await Promise.all(todos.map((j) => j.destroyPermanently()));
  });
  return todos.length;
}
