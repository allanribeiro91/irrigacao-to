import { Q, database, propriedadesCollection, anexosCollection } from '@/db';
import type Propriedade from '@/db/models/Propriedade';
import { prefs } from '@/storage/prefs';
import { enfileirar } from './sync/queue';
import { apagarArquivo, ArquivoSelecionado } from './files';
import { tituloColeta } from '@/services/formTypes';
import { posicaoParaAcesso } from '@/services/location';

export type PayloadColeta = Record<string, unknown>;

export type DadosColeta = {
  payload?: PayloadColeta;
  etapaAtual?: number;
  formularioCodigo?: string;
  formularioVersao?: number;
  // legado (formulário fixo antigo)
  [k: string]: unknown;
};

function extrairGps(payload: PayloadColeta) {
  for (const v of Object.values(payload)) {
    if (v && typeof v === 'object' && 'latitude' in (v as any) && 'longitude' in (v as any)) {
      const g = v as { latitude?: number; longitude?: number; altitude?: number; precisao_m?: number; capturado_em?: string };
      return g;
    }
  }
  return null;
}

function aplicarPayload(p: Propriedade, payload: PayloadColeta, meta?: { formularioCodigo?: string; formularioVersao?: number; etapaAtual?: number }) {
  p.payloadJson = JSON.stringify(payload);
  const titulo = tituloColeta(payload, meta?.formularioCodigo || 'Coleta');
  p.tituloExibicao = titulo;
  p.nome = titulo;
  if (typeof payload.municipio === 'string') p.municipio = payload.municipio;
  if (typeof payload.uf === 'string') p.uf = payload.uf;
  if (typeof payload.proprietario_nome === 'string') p.proprietarioNome = payload.proprietario_nome;
  if (typeof payload.proprietario_doc === 'string') p.proprietarioDoc = payload.proprietario_doc;
  if (typeof payload.car === 'string') p.car = payload.car;
  if (typeof payload.observacoes === 'string') p.observacoes = payload.observacoes;

  const gps = extrairGps(payload);
  if (gps?.latitude != null && gps?.longitude != null) {
    p.latitude = gps.latitude;
    p.longitude = gps.longitude;
    p.altitude = gps.altitude;
    p.precisaoM = gps.precisao_m;
  }

  if (meta?.formularioCodigo) p.formularioCodigo = meta.formularioCodigo;
  if (meta?.formularioVersao != null) p.formularioVersao = meta.formularioVersao;
  if (meta?.etapaAtual != null) p.etapaAtual = meta.etapaAtual;
}

export async function criarRascunho(opts: {
  formularioCodigo: string;
  formularioVersao: number;
  payloadInicial?: PayloadColeta;
}): Promise<Propriedade> {
  const payload = opts.payloadInicial ?? {};
  return database.write(async () =>
    propriedadesCollection.create((p) => {
      p.nome = '';
      p.municipio = '';
      p.uf = '';
      p.proprietarioNome = '';
      p.proprietarioDoc = '';
      p.irrigacao = false;
      p.possuiReservaLegal = false;
      p.status = 'rascunho';
      p.estadoSync = 'pendente';
      p.etapaAtual = 0;
      p.coletorId = prefs.getColetorId();
      p.formularioCodigo = opts.formularioCodigo;
      p.formularioVersao = opts.formularioVersao;
      aplicarPayload(p, payload, {
        formularioCodigo: opts.formularioCodigo,
        formularioVersao: opts.formularioVersao,
        etapaAtual: 0,
      });
    }),
  );
}

export async function salvarRascunho(id: string, dados: DadosColeta) {
  const prop = await propriedadesCollection.find(id);
  const payload = (dados.payload ?? prop.payload) as PayloadColeta;
  await database.write(async () => {
    await prop.update((p) => {
      aplicarPayload(p, payload, {
        formularioCodigo: (dados.formularioCodigo as string) || p.formularioCodigo,
        formularioVersao: (dados.formularioVersao as number) ?? p.formularioVersao,
        etapaAtual: dados.etapaAtual,
      });
    });
  });
  return prop;
}

export async function finalizar(id: string, dados: DadosColeta) {
  const prop = await propriedadesCollection.find(id);
  const payload = (dados.payload ?? prop.payload) as PayloadColeta;
  // Formulário sem pergunta de GPS respondida: registra onde a coleta foi
  // concluída (posição do aparelho), para a coleta aparecer no mapa do portal.
  // Nunca segura a conclusão: sem permissão/sinal em 5 s, segue sem posição.
  const local = !extrairGps(payload) && prop.latitude == null
    ? await posicaoParaAcesso({ pedirPermissao: true, timeoutMs: 5000 })
    : null;
  await database.write(async () => {
    await prop.update((p) => {
      aplicarPayload(p, payload, {
        formularioCodigo: (dados.formularioCodigo as string) || p.formularioCodigo,
        formularioVersao: (dados.formularioVersao as number) ?? p.formularioVersao,
        etapaAtual: dados.etapaAtual,
      });
      if (local) {
        p.latitude = local.NU_LATITUDE;
        p.longitude = local.NU_LONGITUDE;
        p.precisaoM = local.NU_PRECISAO_M;
      }
      p.status = 'completo';
      p.estadoSync = 'pendente';
    });
  });
  await enfileirar({
    entidade: 'propriedade',
    registroId: prop.id,
    operacao: prop.serverId ? 'update' : 'create',
  });
  return prop;
}

export function observarPropriedades(opts: { busca?: string; filtroSync?: string; pagina: number; porPagina?: number }) {
  const porPagina = opts.porPagina ?? 25;
  const clauses: any[] = [Q.where('deleted_at', Q.eq(null))];

  if (opts.busca?.trim()) {
    const termo = Q.sanitizeLikeString(opts.busca.trim());
    clauses.push(
      Q.or(
        Q.where('nome', Q.like(`%${termo}%`)),
        Q.where('titulo_exibicao', Q.like(`%${termo}%`)),
        Q.where('municipio', Q.like(`%${termo}%`)),
        Q.where('proprietario_nome', Q.like(`%${termo}%`)),
        Q.where('formulario_codigo', Q.like(`%${termo}%`)),
      ),
    );
  }
  if (opts.filtroSync && opts.filtroSync !== 'todos') clauses.push(Q.where('sync_status', opts.filtroSync));

  clauses.push(Q.sortBy('updated_at', Q.desc), Q.take(porPagina * opts.pagina));
  return propriedadesCollection.query(...clauses);
}

export async function anexarArquivos(propriedadeId: string, arquivos: ArquivoSelecionado[]): Promise<string[]> {
  const ids: string[] = [];
  await database.write(async () => {
    for (const a of arquivos) {
      const criado = await anexosCollection.create((anexo) => {
        anexo.propriedadeId = propriedadeId;
        anexo.nomeArquivo = a.nomeArquivo;
        anexo.uriLocal = a.uriLocal;
        anexo.uriThumb = a.uriThumb;
        anexo.mime = a.mime;
        anexo.extensao = a.extensao;
        anexo.tamanhoBytes = a.tamanhoBytes;
        anexo.hash = a.hash;
        anexo.categoria = a.categoria;
        anexo.estadoSync = 'pendente';
      });
      ids.push(criado.id);
    }
  });
  return ids;
}

export async function removerAnexo(anexoId: string) {
  const anexo = await anexosCollection.find(anexoId);
  const { uriLocal, uriThumb, estadoSync } = anexo;
  await database.write(async () => {
    if (estadoSync !== 'sincronizado') await anexo.destroyPermanently();
    else await anexo.update((a) => { a.deletedAt = new Date(); });
  });
  if (estadoSync !== 'sincronizado') {
    await apagarArquivo(uriLocal);
    await apagarArquivo(uriThumb);
  }
}

export async function contarPorStatus() {
  const [pendentes, sincronizadas, erros, rascunhos] = await Promise.all([
    propriedadesCollection.query(Q.where('sync_status', 'pendente'), Q.where('status', 'completo')).fetchCount(),
    propriedadesCollection.query(Q.where('sync_status', 'sincronizado')).fetchCount(),
    propriedadesCollection.query(Q.where('sync_status', 'erro')).fetchCount(),
    propriedadesCollection.query(Q.where('status', 'rascunho')).fetchCount(),
  ]);
  return { pendentes, sincronizadas, erros, rascunhos };
}

/** @deprecated alias */
export type DadosPropriedade = DadosColeta;
