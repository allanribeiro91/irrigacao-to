import { api, type CatalogoOut } from '@/services/api';
import { prefs, kv } from '@/storage/prefs';
import { normalizarSchema, type CatalogoItem, type SchemaFormulario } from '@/services/formTypes';

const CAT_KEY = 'catalogo.json';
const schemaKey = (codigo: string) => `schema:${codigo}`;

function lerJson<T>(key: string): T | null {
  try {
    const raw = kv.getString(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function gravarJson(key: string, value: unknown) {
  kv.set(key, JSON.stringify(value));
}

export function catalogoLocal(): CatalogoOut | null {
  return lerJson<CatalogoOut>(CAT_KEY);
}

export function schemaLocal(codigo: string): SchemaFormulario | null {
  return lerJson<SchemaFormulario>(schemaKey(codigo));
}

export function listarFormulariosLocais(): CatalogoItem[] {
  return catalogoLocal()?.formularios ?? [];
}

/** Baixa catálogo e schemas divergentes. Requer sessão autenticada. */
export async function sincronizarCatalogo(): Promise<CatalogoOut> {
  const remoto = await api.catalogo();
  const local = catalogoLocal();
  gravarJson(CAT_KEY, remoto);

  for (const item of remoto.formularios) {
    const cached = schemaLocal(item.codigo);
    // Sempre atualiza se versão/hash mudou; força regravação da estrutura compilada.
    if (cached && cached.hash === item.hash && cached.versao === item.versao && cached.schema?.secoes?.length) {
      continue;
    }
    const bruto = await api.schemaFormulario(item.codigo);
    const schema = normalizarSchema(bruto, { codigo: item.codigo, nome: item.nome, versao: item.versao, hash: item.hash });
    if (schema) {
      schema.nome = item.nome;
      gravarJson(schemaKey(item.codigo), schema);
      gravarJson(`schema:${item.codigo}:v${item.versao}`, schema);
    }
  }

  // Remove schemas de formulários que saíram do catálogo
  if (local) {
    const vivos = new Set(remoto.formularios.map((f) => f.codigo));
    for (const antigo of local.formularios) {
      if (!vivos.has(antigo.codigo)) {
        try {
          if (typeof (kv as any).delete === 'function') (kv as any).delete(schemaKey(antigo.codigo));
          else if (typeof (kv as any).remove === 'function') (kv as any).remove(schemaKey(antigo.codigo));
        } catch { /* ignore */ }
      }
    }
  }

  const preferido = remoto.formularios.find((f) => f.codigo === prefs.formularioCodigo) ?? remoto.formularios[0];
  if (preferido) {
    prefs.formularioCodigo = preferido.codigo;
    prefs.formularioVersao = preferido.versao;
    prefs.formularioHash = preferido.hash;
  }

  return remoto;
}

export async function obterSchema(codigo: string): Promise<SchemaFormulario | null> {
  const local = schemaLocal(codigo);
  if (local?.schema?.secoes?.length) return local;
  try {
    const bruto = await api.schemaFormulario(codigo);
    const item = listarFormulariosLocais().find((f) => f.codigo === codigo);
    const schema = normalizarSchema(bruto, {
      codigo,
      nome: item?.nome,
      versao: bruto.versao,
      hash: bruto.hash,
    });
    if (schema) {
      schema.nome = item?.nome ?? schema.nome;
      gravarJson(schemaKey(codigo), schema);
    }
    return schema;
  } catch {
    return local;
  }
}

/** Schema de uma versão específica (fila de envio / registro antigo). */
export async function obterSchemaVersao(codigo: string, versao: number): Promise<SchemaFormulario | null> {
  const key = `schema:${codigo}:v${versao}`;
  const cached = lerJson<SchemaFormulario>(key);
  if (cached?.schema?.secoes?.length) return cached;

  const vigente = schemaLocal(codigo);
  if (vigente && vigente.versao === versao && vigente.schema?.secoes?.length) return vigente;

  try {
    const bruto = await api.schemaFormularioVersao(codigo, versao);
    const schema = normalizarSchema(bruto, { codigo, versao, hash: bruto.hash });
    if (schema) gravarJson(key, schema);
    return schema;
  } catch {
    return vigente?.versao === versao ? vigente : null;
  }
}

export function valoresPadrao(schema: SchemaFormulario): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const secao of schema.schema.secoes) {
    for (const p of secao.perguntas ?? []) {
      // Não pré-marcar BOOLEANO (evita viés). Só aplica valor_padrao explícito do schema.
      if (p.valor_padrao != null && p.valor_padrao !== '') {
        if (p.tipo === 'BOOLEANO') {
          out[p.codigo] = p.valor_padrao === 'true' || p.valor_padrao === '1';
        } else {
          out[p.codigo] = p.valor_padrao;
        }
      } else if (p.tipo === 'SELECAO_MULTIPLA') out[p.codigo] = [];
      else if (p.tipo === 'MATRIZ') out[p.codigo] = {};
    }
  }
  return out;
}
