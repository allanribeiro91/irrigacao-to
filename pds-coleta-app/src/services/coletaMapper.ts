import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { prefs } from '@/storage/prefs';
import type { AnexoMetaIn, RegistroIn } from '@/services/api';
import { obterSchemaVersao, schemaLocal } from '@/services/formCatalog';
import type { PerguntaSchema, SchemaFormulario } from '@/services/formTypes';

export function tipoMidia(a: Anexo): NonNullable<AnexoMetaIn['tipo']> {
  if (a.categoria === 'foto') return 'FOTO';
  if (a.mime?.startsWith('video/')) return 'VIDEO';
  if (a.mime?.startsWith('audio/')) return 'AUDIO';
  return 'DOCUMENTO';
}

/** DS_CHECKSUM do servidor aceita no máximo 64 caracteres. */
function hashArquivoApi(hash?: string | null, fallbackId?: string): string | undefined {
  const bruto = (hash && hash.trim()) || fallbackId || '';
  if (!bruto) return undefined;
  if (bruto.length <= 64) return bruto;
  let h = 2166136261;
  for (let i = 0; i < bruto.length; i++) {
    h ^= bruto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const base = Math.abs(h >>> 0).toString(16).padStart(8, '0');
  return (base.repeat(8)).slice(0, 64);
}

function extrairGps(payload: Record<string, unknown>, prop: Propriedade) {
  for (const v of Object.values(payload)) {
    if (v && typeof v === 'object' && 'latitude' in (v as any) && 'longitude' in (v as any)) {
      const g = v as { latitude?: number; longitude?: number; precisao_m?: number };
      return { latitude: g.latitude, longitude: g.longitude, precisao_gps: g.precisao_m };
    }
  }
  if (prop.latitude != null && prop.longitude != null) {
    return { latitude: prop.latitude, longitude: prop.longitude, precisao_gps: prop.precisaoM };
  }
  return { latitude: null, longitude: null, precisao_gps: null };
}

function mapaPerguntas(schema: SchemaFormulario) {
  const map = new Map<string, PerguntaSchema>();
  for (const secao of schema.schema.secoes ?? []) {
    for (const p of secao.perguntas ?? []) map.set(p.codigo, p);
  }
  return map;
}

function acharAnexo(
  valor: Record<string, unknown>,
  anexos: Anexo[],
): Anexo | undefined {
  const uuid = typeof valor.client_uuid === 'string' ? valor.client_uuid : undefined;
  const hash = typeof valor.hash === 'string' ? valor.hash : undefined;
  const nome = typeof valor.nome_arquivo === 'string' ? valor.nome_arquivo : undefined;
  const uri = typeof valor.uri_local === 'string' ? valor.uri_local : undefined;
  return anexos.find((a) =>
    (uuid && a.id === uuid)
    || (hash && a.hash === hash)
    || (uri && a.uriLocal === uri)
    || (nome && a.nomeArquivo === nome),
  );
}

/**
 * Payload da API: só códigos da versão + tipos esperados.
 * FOTO/AUDIO/VIDEO viram client_uuid do anexo (o arquivo sobe depois, em
 * /coleta/sincronizacao/coletas/{id}/anexos).
 */
export function sanitizarPayload(
  payload: Record<string, unknown>,
  schema: SchemaFormulario,
  anexos: Anexo[] = [],
): Record<string, unknown> {
  const perguntas = mapaPerguntas(schema);
  const out: Record<string, unknown> = {};

  for (const [codigo, bruto] of Object.entries(payload)) {
    const pergunta = perguntas.get(codigo);
    if (!pergunta) continue;

    const tipo = String(pergunta.tipo || 'TEXTO').toUpperCase();

    if (bruto == null || bruto === '') {
      if (tipo === 'SELECAO_MULTIPLA') out[codigo] = [];
      else if (tipo === 'BOOLEANO') out[codigo] = false;
      continue;
    }

    if (tipo === 'FOTO' || tipo === 'AUDIO' || tipo === 'VIDEO') {
      if (typeof bruto === 'string' && bruto.trim()) {
        out[codigo] = bruto.trim();
        continue;
      }
      if (typeof bruto === 'object') {
        const obj = bruto as Record<string, unknown>;
        const anexo = acharAnexo(obj, anexos);
        const id = anexo?.id
          || (typeof obj.client_uuid === 'string' ? obj.client_uuid : undefined)
          || (typeof obj.hash === 'string' ? hashArquivoApi(obj.hash) : undefined);
        if (id) out[codigo] = id;
      }
      continue;
    }

    if (tipo === 'GPS') {
      if (typeof bruto !== 'object') continue;
      const g = bruto as { latitude?: number; longitude?: number; precisao_m?: number; altitude?: number; capturado_em?: string };
      if (g.latitude == null || g.longitude == null) continue;
      out[codigo] = {
        latitude: Number(g.latitude),
        longitude: Number(g.longitude),
        ...(g.precisao_m != null && Number.isFinite(Number(g.precisao_m)) ? { precisao_m: Number(g.precisao_m) } : {}),
        ...(g.altitude != null && Number.isFinite(Number(g.altitude)) ? { altitude: Number(g.altitude) } : {}),
        ...(g.capturado_em ? { capturado_em: g.capturado_em } : {}),
      };
      continue;
    }

    if (tipo === 'NUMERO' || tipo === 'INTEIRO') {
      const n = typeof bruto === 'number' ? bruto : Number(String(bruto).replace(',', '.'));
      if (Number.isFinite(n)) out[codigo] = tipo === 'INTEIRO' ? Math.trunc(n) : n;
      continue;
    }

    if (tipo === 'BOOLEANO') {
      out[codigo] = Boolean(bruto);
      continue;
    }

    if (tipo === 'SELECAO_MULTIPLA') {
      out[codigo] = Array.isArray(bruto) ? bruto.map(String) : [String(bruto)];
      continue;
    }

    if (tipo === 'SELECAO_UNICA') {
      out[codigo] = String(bruto);
      continue;
    }

    if (tipo === 'MATRIZ') {
      const linhas = pergunta.linhas ?? [];
      const validos = new Set((pergunta.opcoes ?? []).map((o) => String(o.valor)));
      const src = (bruto && typeof bruto === 'object' && !Array.isArray(bruto))
        ? bruto as Record<string, unknown>
        : {};
      const matriz: Record<string, unknown> = {};
      for (const linha of linhas) {
        const cell = src[linha.codigo];
        if (pergunta.matriz_multipla) {
          const arr = (Array.isArray(cell) ? cell : cell != null ? [cell] : [])
            .map(String)
            .filter((x) => validos.has(x));
          if (arr.length) matriz[linha.codigo] = arr;
        } else if (cell != null && validos.has(String(cell))) {
          matriz[linha.codigo] = String(cell);
        }
      }
      if (Object.keys(matriz).length > 0) out[codigo] = matriz;
      continue;
    }

    if (typeof bruto === 'object') {
      // Objeto fora do contrato (ex.: lixo de UI) — não envia.
      continue;
    }

    out[codigo] = bruto;
  }

  return out;
}

/** Converte coleta local no registro do lote (/coleta/sincronizacao/lote). */
export async function propriedadeParaRegistro(
  prop: Propriedade,
  anexos: Anexo[] = [],
): Promise<RegistroIn> {
  const codigo = prop.formularioCodigo || prefs.formularioCodigo;
  const formVersao = Math.trunc(Number(
    prop.formularioVersao
    || (prefs.formularioVersao > 0 ? prefs.formularioVersao : 0)
    || schemaLocal(codigo)?.versao
    || 0,
  ));

  if (!codigo) {
    throw new Error('Coleta sem código de formulário.');
  }
  if (!formVersao) {
    throw new Error('Coleta sem versão de formulário. Baixe o catálogo e tente de novo.');
  }

  let schema = await obterSchemaVersao(codigo, formVersao);
  if (!schema) schema = schemaLocal(codigo);
  if (!schema) {
    throw new Error(`Schema ${codigo} v${formVersao} indisponível para validar o payload.`);
  }

  const payloadBruto = { ...prop.payload };
  const payload = sanitizarPayload(payloadBruto, schema, anexos);
  const gps = extrairGps(payloadBruto, prop);

  const versaoLocal = Math.max(
    1,
    Math.floor((prop.updatedAt?.getTime?.() ?? Date.now()) / 1000)
      - Math.floor((prop.createdAt?.getTime?.() ?? Date.now()) / 1000) + 1,
  );

  const anexosMeta: AnexoMetaIn[] = anexos
    .filter((a) => !a.deletedAt)
    .map((a) => ({
      client_uuid: a.id,
      tipo: tipoMidia(a),
      nome_original: a.nomeArquivo,
      mime_type: a.mime,
      tamanho_bytes: a.tamanhoBytes,
      hash_arquivo: hashArquivoApi(a.hash, a.id),
      coletado_em: a.createdAt?.toISOString?.() ?? new Date().toISOString(),
    }));

  return {
    client_uuid: prop.id,
    formulario: codigo,
    formulario_versao: formVersao,
    payload,
    coletado_em: (prop.createdAt ?? new Date()).toISOString(),
    versao: versaoLocal,
    latitude: gps.latitude ?? null,
    longitude: gps.longitude ?? null,
    precisao_gps: gps.precisao_gps ?? null,
    anexos: anexosMeta,
  };
}
