/**
 * Endereço do servidor do Portal de Dados (irrigacao-to), sem o prefixo da API.
 * Defina EXPO_PUBLIC_API_BASE_URL no build; no emulador Android use http://10.0.2.2:8000.
 */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:8000';

/** Prefixo das rotas do backend (app/api/router.py do servidor). */
export const API_PREFIX = '/api/v1';

/** Código do formulário publicado — deve existir em /coleta/formularios/catalogo. */
export const FORMULARIO_PADRAO = 'p1_2_validacao_base';

export const APP_VERSAO = '2.0.0';
