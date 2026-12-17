import type Propriedade from '@/db/models/Propriedade';

export type Resolucao = 'local' | 'servidor' | 'merge';

// Last-write-wins por timestamp, com duas correções práticas:
// 1) relógio de celular em campo erra — tolerância de 2s evita "ping-pong";
// 2) o coletor local nunca perde anexo já capturado, mesmo perdendo o LWW.
const TOLERANCIA_MS = 2000;

export function resolverConflito(local: Propriedade, servidor: { updated_at: number }): Resolucao {
  const tLocal = local.updatedAt.getTime();
  const tServidor = servidor.updated_at;

  if (tLocal > tServidor + TOLERANCIA_MS) return 'local';
  if (tServidor > tLocal + TOLERANCIA_MS) return 'servidor';
  return 'merge';
}

// No merge, campos preenchidos localmente prevalecem sobre vazios do servidor.
// Dado coletado em campo é caro; nunca sobrescrever com null remoto.
export function mesclar<T extends Record<string, any>>(local: T, servidor: T): T {
  const out: Record<string, any> = { ...servidor };
  for (const [k, v] of Object.entries(local)) {
    const vazioNoServidor = servidor[k] == null || servidor[k] === '';
    if (vazioNoServidor && v != null && v !== '') out[k] = v;
  }
  return out as T;
}
