/**
 * Cliente da API do Portal de Dados (irrigacao-to), módulo Coleta em Campo.
 *
 * O servidor segue o contrato do portal: rotas em /api/v1/coleta/... e campos em
 * maiúsculas (DS_, NU_, CO_...). Este arquivo é a única camada que conhece esse
 * formato: as telas, o mapeador e o motor de sincronização continuam usando os
 * tipos internos abaixo (TokenOut, CatalogoOut, RegistroIn, LoteOut...).
 */
import { Platform } from 'react-native';
import { prefs, secure } from '@/storage/prefs';
import { API_BASE_URL, API_PREFIX, APP_VERSAO } from '@/config';
import { posicaoParaAcesso, type PosicaoAcesso } from '@/services/location';

export class ErroRede extends Error { readonly transitorio = true; }
export class ErroServidor extends Error {
  constructor(msg: string, readonly status: number, readonly body?: unknown) { super(msg); }
  get transitorio() { return this.status >= 500 || this.status === 429; }
}
export class ErroAuth extends Error {
  constructor(msg = 'Faça login para sincronizar') { super(msg); }
}

const TIMEOUT_MS = 30000;

// =========================================================
// TIPOS INTERNOS DO APLICATIVO
// =========================================================

export type TokenOut = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  usuario: { id: number; nome: string; email: string | null; documento: string | null; perfil: string };
  sessao: { id: number; device_id: string };
};

export type CatalogoOut = {
  gerado_em: string;
  hash_catalogo: string;
  total: number;
  formularios: Array<{
    codigo: string;
    nome: string;
    versao: number;
    hash: string;
    total_perguntas: number;
    categoria?: string | null;
  }>;
};

export type TipoMidiaApp = 'FOTO' | 'VIDEO' | 'AUDIO' | 'DOCUMENTO';

export type AnexoMetaIn = {
  client_uuid: string;
  tipo?: TipoMidiaApp;
  nome_original?: string;
  mime_type?: string;
  tamanho_bytes?: number;
  hash_arquivo?: string;
  coletado_em?: string;
};

export type RegistroIn = {
  client_uuid: string;
  formulario: string;
  formulario_versao?: number;
  payload: Record<string, unknown>;
  coletado_em: string;
  versao?: number;
  latitude?: number | null;
  longitude?: number | null;
  precisao_gps?: number | null;
  anexos?: AnexoMetaIn[];
};

export type StatusRegistro =
  | 'SINCRONIZADO' | 'ATUALIZADO' | 'IGNORADO_DUPLICADO' | 'CONFLITO_DESCARTADO' | 'ERRO';

export type ResultadoRegistro = {
  client_uuid: string;
  status: StatusRegistro;
  coleta_id?: number | null;
  versao_servidor?: number | null;
  mensagem?: string | null;
  detalhe?: Record<string, unknown> | null;
  formulario_desatualizado?: boolean;
  versao_vigente?: number | null;
  anexos_pendentes?: Array<{
    id: number;
    client_uuid: string;
    tipo: string;
    status_upload: string;
    upload_path?: string | null;
  }>;
};

export type LoteOut = {
  lote_id: string;
  recebidos: number;
  criados: number;
  atualizados: number;
  ignorados: number;
  conflitos: number;
  erros: number;
  sincronizado_em: string;
  formularios_para_atualizar?: Array<{ codigo: string; versao_enviada: number; versao_vigente?: number | null; registros: number }>;
  resultados: ResultadoRegistro[];
};

export type SchemaOut = {
  codigo: string;
  versao: number;
  hash: string;
  vigente: boolean;
  schema: Record<string, unknown>;
};

// =========================================================
// CONTRATO DO SERVIDOR (irrigacao-to)
// =========================================================

/** Domínios do portal (tb_dominio / app/core/enums.py). */
const STATUS_SINCRONIZACAO: Record<number, StatusRegistro> = {
  34: 'SINCRONIZADO',
  35: 'ATUALIZADO',
  36: 'IGNORADO_DUPLICADO',
  37: 'CONFLITO_DESCARTADO',
  38: 'ERRO',
};

const STATUS_ENVIO_ANEXO: Record<number, string> = {
  40: 'PENDENTE',
  41: 'ENVIANDO',
  42: 'CONCLUIDO',
  43: 'ERRO',
};

const CODIGO_TIPO_MIDIA: Record<TipoMidiaApp, number> = {
  FOTO: 45,
  VIDEO: 46,
  AUDIO: 47,
  DOCUMENTO: 48,
};

const TIPO_MIDIA_POR_CODIGO = Object.fromEntries(
  Object.entries(CODIGO_TIPO_MIDIA).map(([tipo, codigo]) => [codigo, tipo]),
) as Record<number, TipoMidiaApp>;

type UsuarioApi = {
  co_seq_usuario: number;
  no_nome: string;
  ds_email: string | null;
  co_tp_usuario: number;
  no_tipo_usuario: string;
};

type SessaoApi = {
  CO_SEQ_SESSAO_DISPOSITIVO: number;
  DS_DISPOSITIVO: string;
};

type TokenApi = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  usuario: UsuarioApi;
  sessao: SessaoApi;
};

type CatalogoApi = {
  DT_GERACAO: string;
  DS_HASH_CATALOGO: string;
  NU_TOTAL: number;
  FORMULARIOS: Array<{
    DS_CODIGO: string;
    NO_FORMULARIO: string;
    DS_CATEGORIA: string | null;
    NU_VERSAO: number;
    DS_HASH: string;
    NU_TOTAL_PERGUNTAS: number;
  }>;
};

type EstruturaApi = {
  DS_CODIGO: string;
  NU_VERSAO: number;
  DS_HASH: string;
  ST_VIGENTE: boolean;
  DS_ESTRUTURA: Record<string, unknown>;
};

type ResultadoApi = {
  DS_CLIENT_UUID: string;
  CO_ST_SINCRONIZACAO: number;
  CO_SEQ_COLETA: number | null;
  NU_VERSAO_SERVIDOR: number | null;
  DS_MENSAGEM: string | null;
  DS_ERROS: Array<{ campo: string; mensagem: string }> | null;
  ST_FORMULARIO_DESATUALIZADO: boolean;
  NU_VERSAO_VIGENTE: number | null;
  ANEXOS_PENDENTES: Array<{
    CO_SEQ_COLETA_ANEXO: number;
    DS_CLIENT_UUID: string;
    CO_TP_MIDIA: number;
    CO_ST_ENVIO: number;
    DS_CAMINHO_UPLOAD: string;
  }>;
};

type LoteApi = {
  DS_LOTE: string;
  NU_RECEBIDOS: number;
  NU_CRIADOS: number;
  NU_ATUALIZADOS: number;
  NU_IGNORADOS: number;
  NU_CONFLITOS: number;
  NU_ERROS: number;
  DT_SINCRONIZACAO: string;
  FORMULARIOS_DESATUALIZADOS: Array<{
    DS_CODIGO_FORMULARIO: string;
    NU_VERSAO_ENVIADA: number;
    NU_VERSAO_VIGENTE: number | null;
    NU_REGISTROS: number;
  }>;
  RESULTADOS: ResultadoApi[];
};

type StatusApi = {
  DS_DISPOSITIVO: string;
  NU_TOTAL_CONFIRMADOS: number;
  NU_ANEXOS_PENDENTES: number;
  CONFIRMADOS: Array<{ DS_CLIENT_UUID: string; CO_SEQ_COLETA: number; NU_ANEXOS_PENDENTES: number }>;
};

type EnvioAnexoApi = {
  ST_SUCESSO: boolean;
  DS_MENSAGEM: string;
  ANEXO: { CO_SEQ_COLETA_ANEXO: number; CO_ST_ENVIO: number };
};

// =========================================================
// CONVERSÕES
// =========================================================

function paraToken(data: TokenApi, cpf?: string): TokenOut {
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    usuario: {
      id: data.usuario.co_seq_usuario,
      nome: data.usuario.no_nome,
      email: data.usuario.ds_email,
      // O servidor não devolve o CPF; mantém o informado no login.
      documento: cpf ?? (prefs.usuarioCpf || null),
      perfil: data.usuario.no_tipo_usuario,
    },
    sessao: {
      id: data.sessao.CO_SEQ_SESSAO_DISPOSITIVO,
      device_id: data.sessao.DS_DISPOSITIVO,
    },
  };
}

function paraRegistroApi(r: RegistroIn) {
  return {
    DS_CLIENT_UUID: r.client_uuid,
    DS_CODIGO_FORMULARIO: r.formulario,
    NU_VERSAO_FORMULARIO: r.formulario_versao,
    DS_RESPOSTAS: r.payload,
    DT_COLETA: r.coletado_em,
    NU_VERSAO: r.versao ?? 1,
    NU_LATITUDE: r.latitude ?? null,
    NU_LONGITUDE: r.longitude ?? null,
    NU_PRECISAO_GPS: r.precisao_gps ?? null,
    ANEXOS: (r.anexos ?? []).map((a) => ({
      DS_CLIENT_UUID: a.client_uuid,
      CO_TP_MIDIA: CODIGO_TIPO_MIDIA[a.tipo ?? 'FOTO'],
      NO_ARQUIVO: a.nome_original,
      DS_CONTENT_TYPE: a.mime_type,
      NU_TAMANHO_BYTES: a.tamanho_bytes,
      DS_CHECKSUM: a.hash_arquivo,
      DT_COLETA: a.coletado_em,
    })),
  };
}

function paraResultado(r: ResultadoApi): ResultadoRegistro {
  return {
    client_uuid: r.DS_CLIENT_UUID,
    status: STATUS_SINCRONIZACAO[r.CO_ST_SINCRONIZACAO] ?? 'ERRO',
    coleta_id: r.CO_SEQ_COLETA,
    versao_servidor: r.NU_VERSAO_SERVIDOR,
    mensagem: r.DS_MENSAGEM,
    detalhe: r.DS_ERROS?.length ? { campos: r.DS_ERROS } : null,
    formulario_desatualizado: r.ST_FORMULARIO_DESATUALIZADO,
    versao_vigente: r.NU_VERSAO_VIGENTE,
    anexos_pendentes: (r.ANEXOS_PENDENTES ?? []).map((a) => ({
      id: a.CO_SEQ_COLETA_ANEXO,
      client_uuid: a.DS_CLIENT_UUID,
      tipo: TIPO_MIDIA_POR_CODIGO[a.CO_TP_MIDIA] ?? 'DOCUMENTO',
      status_upload: STATUS_ENVIO_ANEXO[a.CO_ST_ENVIO] ?? 'PENDENTE',
      upload_path: a.DS_CAMINHO_UPLOAD,
    })),
  };
}

function paraLote(l: LoteApi): LoteOut {
  return {
    lote_id: l.DS_LOTE,
    recebidos: l.NU_RECEBIDOS,
    criados: l.NU_CRIADOS,
    atualizados: l.NU_ATUALIZADOS,
    ignorados: l.NU_IGNORADOS,
    conflitos: l.NU_CONFLITOS,
    erros: l.NU_ERROS,
    sincronizado_em: l.DT_SINCRONIZACAO,
    formularios_para_atualizar: (l.FORMULARIOS_DESATUALIZADOS ?? []).map((f) => ({
      codigo: f.DS_CODIGO_FORMULARIO,
      versao_enviada: f.NU_VERSAO_ENVIADA,
      versao_vigente: f.NU_VERSAO_VIGENTE,
      registros: f.NU_REGISTROS,
    })),
    resultados: l.RESULTADOS.map(paraResultado),
  };
}

function paraSchema(e: EstruturaApi): SchemaOut {
  return {
    codigo: e.DS_CODIGO,
    versao: e.NU_VERSAO,
    hash: e.DS_HASH,
    vigente: e.ST_VIGENTE,
    schema: e.DS_ESTRUTURA,
  };
}

/** Mensagem legível de um erro do FastAPI (`detail` texto ou lista de validação). */
function mensagemDeErro(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return String(body || fallback).slice(0, 400);
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const itens = detail
      .map((d) => {
        if (!d || typeof d !== 'object') return String(d);
        const { loc, msg } = d as { loc?: unknown[]; msg?: string };
        const campo = Array.isArray(loc) ? loc.filter((p) => p !== 'body').join('.') : '';
        return campo ? `${campo}: ${msg}` : String(msg);
      })
      .filter(Boolean);
    if (itens.length) return itens.join('; ');
  }
  return fallback;
}

// =========================================================
// TRANSPORTE
// =========================================================

/** Endereço base, descartando a API antiga (Heroku) salva por versões anteriores do app. */
function urlBase(): string {
  const salva = (prefs.apiBaseUrl || '').trim().replace(/\/+$/, '');
  // Em desenvolvimento (Expo Go) vale sempre o .env: o IP do computador muda de uma
  // rede para outra e um endereço salvo no celular ficaria apontando para o lugar errado.
  const usarPadrao = __DEV__ || !salva || /herokuapp\.com/i.test(salva);
  const base = usarPadrao ? API_BASE_URL : salva;
  return base.endsWith(API_PREFIX) ? base : `${base}${API_PREFIX}`;
}

async function request<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number; auth?: boolean; _retried?: boolean } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? TIMEOUT_MS);
  const precisaAuth = init.auth !== false;
  const token = precisaAuth ? await secure.getToken() : null;

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const isMultipart = typeof FormData !== 'undefined' && init.body instanceof FormData;
    if (init.body && !isMultipart && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`${urlBase()}${path}`, {
      ...init,
      signal: controller.signal,
      headers,
    });

    if (res.status === 401 && precisaAuth && !init._retried) {
      const ok = await tentarRefresh();
      if (ok) return request<T>(path, { ...init, _retried: true });
      throw new ErroAuth();
    }

    // 202: anexo aceito, mas o armazenamento falhou — a coleta está salva e o arquivo
    // deve ser reenviado. Ainda é uma resposta válida.
    if (!res.ok && res.status !== 202) {
      const texto = await res.text().catch(() => res.statusText);
      let body: unknown = texto;
      try { body = JSON.parse(texto); } catch { /* texto puro */ }
      throw new ErroServidor(mensagemDeErro(body, res.statusText), res.status, body);
    }

    if (res.status === 204) return null as T;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null as T;
    return (await res.json()) as T;
  } catch (e: any) {
    if (e instanceof ErroServidor || e instanceof ErroAuth) throw e;
    if (__DEV__) console.warn(`[api] falha em ${urlBase()}${path}: ${e?.name ?? ''} ${e?.message ?? e}`);
    throw new ErroRede(e?.name === 'AbortError' ? 'Tempo esgotado' : 'Sem conexão');
  } finally {
    clearTimeout(timer);
  }
}

async function tentarRefresh(): Promise<boolean> {
  const refresh = await secure.getRefreshToken();
  if (!refresh) return false;
  try {
    const data = await request<TokenApi>('/coleta/auth/refresh', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ refresh_token: refresh }),
    });
    await guardarTokens(paraToken(data));
    return true;
  } catch {
    await secure.clearTokens();
    return false;
  }
}

async function guardarTokens(data: TokenOut) {
  await secure.setToken(data.access_token);
  await secure.setRefreshToken(data.refresh_token);
  prefs.usuarioEmail = data.usuario.email ?? '';
  prefs.usuarioCpf = data.usuario.documento ?? '';
  prefs.usuarioNome = data.usuario.nome;
}

function dispositivo(localizacao?: PosicaoAcesso | null) {
  return {
    LOCALIZACAO: localizacao ?? null,
    DS_DISPOSITIVO: prefs.getDeviceId(),
    NO_DISPOSITIVO: Platform.OS === 'web' ? 'Navegador (dev)' : `PDS Coleta (${Platform.OS})`,
    DS_PLATAFORMA: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'outro',
    DS_VERSAO_APLICATIVO: APP_VERSAO,
  };
}

// =========================================================
// ROTAS
// =========================================================

export const api = {
  ping: () => request<{ status: string }>('/health', { method: 'GET', auth: false, timeoutMs: 8000 }),

  async login(cpf: string, senha: string) {
    const data = await request<TokenApi>('/coleta/auth/login', {
      method: 'POST',
      auth: false,
      timeoutMs: 15000,
      body: JSON.stringify({
        co_cpf: cpf,
        ds_senha: senha,
        dispositivo: dispositivo(await posicaoParaAcesso({ pedirPermissao: true })),
      }),
    });
    const token = paraToken(data, cpf);
    await guardarTokens(token);
    return token;
  },

  /** Mesmo cadastro público do portal: e-mail obrigatório e senha de 6 a 30 caracteres. */
  async register(params: { nome: string; cpf: string; senha: string; email: string; telefone?: string }) {
    const data = await request<TokenApi>('/coleta/auth/cadastro', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({
        co_cpf: params.cpf,
        no_nome: params.nome,
        ds_email: params.email,
        ds_celular: params.telefone || null,
        ds_senha: params.senha,
        dispositivo: dispositivo(await posicaoParaAcesso({ pedirPermissao: true })),
      }),
    });
    const token = paraToken(data, params.cpf);
    await guardarTokens(token);
    return token;
  },

  async logout() {
    try {
      await request('/coleta/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ todos_dispositivos: false }),
      });
    } catch { /* sessão já encerrada ou offline */ }
    await secure.clearTokens();
  },

  async me() {
    const data = await request<{ usuario: UsuarioApi; sessao: SessaoApi }>('/coleta/auth/me');
    const { usuario, sessao } = paraToken({ ...data, access_token: '', refresh_token: '', expires_in: 0 });
    return { usuario, sessao };
  },

  async catalogo(): Promise<CatalogoOut> {
    const data = await request<CatalogoApi>('/coleta/formularios/catalogo');
    return {
      gerado_em: data.DT_GERACAO,
      hash_catalogo: data.DS_HASH_CATALOGO,
      total: data.NU_TOTAL,
      formularios: data.FORMULARIOS.map((f) => ({
        codigo: f.DS_CODIGO,
        nome: f.NO_FORMULARIO,
        versao: f.NU_VERSAO,
        hash: f.DS_HASH,
        total_perguntas: f.NU_TOTAL_PERGUNTAS,
        categoria: f.DS_CATEGORIA,
      })),
    };
  },

  async schemaFormulario(codigo: string): Promise<SchemaOut> {
    return paraSchema(
      await request<EstruturaApi>(`/coleta/formularios/catalogo/${encodeURIComponent(codigo)}`),
    );
  },

  async schemaFormularioVersao(codigo: string, versao: number): Promise<SchemaOut> {
    return paraSchema(
      await request<EstruturaApi>(
        `/coleta/formularios/catalogo/${encodeURIComponent(codigo)}/versoes/${versao}`,
      ),
    );
  },

  async uploadLote(registros: RegistroIn[], loteId?: string): Promise<LoteOut> {
    const data = await request<LoteApi>('/coleta/sincronizacao/lote', {
      method: 'POST',
      body: JSON.stringify({
        DS_LOTE: loteId ?? `lote_${Date.now()}`,
        LOCALIZACAO: await posicaoParaAcesso(),
        REGISTROS: registros.map(paraRegistroApi),
      }),
      timeoutMs: 60000,
    });
    return paraLote(data);
  },

  async statusSync() {
    const data = await request<StatusApi>('/coleta/sincronizacao/status');
    return {
      device_id: data.DS_DISPOSITIVO,
      total_confirmados: data.NU_TOTAL_CONFIRMADOS,
      midias_pendentes: data.NU_ANEXOS_PENDENTES,
      confirmados: data.CONFIRMADOS.map((c) => ({
        client_uuid: c.DS_CLIENT_UUID,
        coleta_id: c.CO_SEQ_COLETA,
        anexos_pendentes: c.NU_ANEXOS_PENDENTES,
      })),
    };
  },

  /** Envio do arquivo: multipart com `arquivo`, DS_CLIENT_UUID e CO_TP_MIDIA. */
  async enviarMidia(
    coletaId: number | string,
    arquivo: { uri: string; nome: string; mime: string },
    meta: { client_uuid: string; tipo?: TipoMidiaApp },
  ) {
    const form = new FormData();

    // Web precisa de Blob/File real. O formato { uri, name, type } do RN vira string no
    // navegador e a API responde: Expected UploadFile, received: <class 'str'>.
    if (Platform.OS === 'web') {
      const res = await fetch(arquivo.uri);
      if (!res.ok) throw new ErroRede('Não foi possível ler o arquivo local para envio.');
      const blob = await res.blob();
      const tipo = arquivo.mime || blob.type || 'application/octet-stream';
      try {
        form.append('arquivo', new File([blob], arquivo.nome, { type: tipo }));
      } catch {
        // Safari antigo sem o construtor File
        form.append('arquivo', blob, arquivo.nome);
      }
    } else {
      form.append('arquivo', {
        uri: arquivo.uri,
        name: arquivo.nome,
        type: arquivo.mime || 'application/octet-stream',
      } as any);
    }

    form.append('DS_CLIENT_UUID', meta.client_uuid);
    form.append('CO_TP_MIDIA', String(CODIGO_TIPO_MIDIA[meta.tipo ?? 'FOTO']));

    const data = await request<EnvioAnexoApi>(
      `/coleta/sincronizacao/coletas/${coletaId}/anexos`,
      { method: 'POST', body: form, timeoutMs: 120000 },
    );

    return {
      sucesso: data.ST_SUCESSO,
      mensagem: data.DS_MENSAGEM,
      anexo: {
        id: data.ANEXO.CO_SEQ_COLETA_ANEXO,
        status_upload: STATUS_ENVIO_ANEXO[data.ANEXO.CO_ST_ENVIO] ?? 'PENDENTE',
      },
    };
  },

  excluirColeta: (coletaId: string | number) =>
    request(`/coleta/sincronizacao/coletas/${coletaId}`, { method: 'DELETE' }),
};
