import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL, FORMULARIO_PADRAO } from '@/config';
import { store } from '@/db/store';

/**
 * Preferências e caches do app (antes no MMKV).
 * Ficam na tabela kv do banco local: leitura e escrita síncronas, como antes.
 * Tokens de acesso continuam no SecureStore (Keychain/Keystore) no celular.
 */
export const kv = {
  getString(k: string): string | undefined {
    return store.kvLer(k);
  },
  getBoolean(k: string): boolean | undefined {
    const v = store.kvLer(k);
    return v == null ? undefined : v === 'true';
  },
  getNumber(k: string): number | undefined {
    const v = store.kvLer(k);
    if (v == null) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  },
  set(k: string, v: string | number | boolean) {
    store.kvGravar(k, String(v));
  },
  delete(k: string) {
    store.kvApagar(k);
  },
  remove(k: string) {
    store.kvApagar(k);
  },
};

/** Mantido para o App.tsx: o banco já abre sozinho na primeira leitura. */
export async function initStorage() {}

function uuidCurto() {
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export const prefs = {
  getDeviceId(): string {
    let id = kv.getString('device.id');
    if (!id || id.length < 6) {
      id = uuidCurto();
      kv.set('device.id', id);
    }
    return id;
  },
  /** @deprecated use getDeviceId */
  getColetorId(): string { return this.getDeviceId(); },

  get economiaDados() { return kv.getBoolean('config.economiaDados') ?? false; },
  set economiaDados(v: boolean) { kv.set('config.economiaDados', v); },
  get syncAutomatico() { return kv.getBoolean('config.syncAutomatico') ?? true; },
  set syncAutomatico(v: boolean) { kv.set('config.syncAutomatico', v); },
  get ultimaSync() { return kv.getNumber('sync.ultima') ?? 0; },
  set ultimaSync(v: number) { kv.set('sync.ultima', v); },

  get apiBaseUrl() {
    const v = kv.getString('config.apiBaseUrl');
    return (v && v.trim()) || API_BASE_URL;
  },
  set apiBaseUrl(v: string) { kv.set('config.apiBaseUrl', v.replace(/\/$/, '')); },

  get formularioCodigo() { return kv.getString('config.formularioCodigo') ?? FORMULARIO_PADRAO; },
  set formularioCodigo(v: string) { kv.set('config.formularioCodigo', v); },
  get formularioVersao() { return kv.getNumber('config.formularioVersao') ?? 0; },
  set formularioVersao(v: number) { kv.set('config.formularioVersao', v); },
  get formularioHash() { return kv.getString('config.formularioHash') ?? ''; },
  set formularioHash(v: string) { kv.set('config.formularioHash', v); },

  get usuarioEmail() { return kv.getString('auth.email') ?? ''; },
  set usuarioEmail(v: string) { kv.set('auth.email', v); },
  get usuarioCpf() { return kv.getString('auth.cpf') ?? ''; },
  set usuarioCpf(v: string) { kv.set('auth.cpf', v); },
  get usuarioNome() { return kv.getString('auth.nome') ?? ''; },
  set usuarioNome(v: string) { kv.set('auth.nome', v); },
};

const WEB = Platform.OS === 'web';
const PREFIXO_WEB = 'agrocoleta:';

export const secure = {
  async getToken() {
    return WEB ? localStorage.getItem(PREFIXO_WEB + 'auth.access') : SecureStore.getItemAsync('auth.access');
  },
  async setToken(t: string) {
    if (WEB) localStorage.setItem(PREFIXO_WEB + 'auth.access', t);
    else await SecureStore.setItemAsync('auth.access', t);
  },
  async getRefreshToken() {
    return WEB ? localStorage.getItem(PREFIXO_WEB + 'auth.refresh') : SecureStore.getItemAsync('auth.refresh');
  },
  async setRefreshToken(t: string) {
    if (WEB) localStorage.setItem(PREFIXO_WEB + 'auth.refresh', t);
    else await SecureStore.setItemAsync('auth.refresh', t);
  },
  async clearTokens() {
    if (WEB) {
      localStorage.removeItem(PREFIXO_WEB + 'auth.access');
      localStorage.removeItem(PREFIXO_WEB + 'auth.refresh');
      return;
    }
    await SecureStore.deleteItemAsync('auth.access').catch(() => {});
    await SecureStore.deleteItemAsync('auth.refresh').catch(() => {});
  },
};
