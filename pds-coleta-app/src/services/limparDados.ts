import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { database, propriedadesCollection, anexosCollection, filaCollection } from '@/db';
import { kv, prefs, secure } from '@/storage/prefs';
import { ANEXOS_DIR, THUMBS_DIR } from '@/services/files';
import { desativarBiometria } from '@/services/biometria';

function limparChavesKv() {
  const chaves = [
    'catalogo.json',
    'sync.ultima',
    'config.formularioVersao',
    'config.formularioHash',
  ];
  for (const k of chaves) kv.delete(k);

  // Schemas e rascunhos em cache (web: localStorage; nativo: MMKV via kv)
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    const remover: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith('agrocoleta:')) continue;
      const interno = key.slice('agrocoleta:'.length);
      if (
        interno.startsWith('schema:') ||
        interno.startsWith('rascunho:') ||
        interno === 'catalogo.json' ||
        interno === 'sync.ultima'
      ) {
        remover.push(key);
      }
    }
    remover.forEach((k) => localStorage.removeItem(k));
  }
}

async function limparArquivos() {
  if (Platform.OS === 'web') return;
  await FileSystem.deleteAsync(ANEXOS_DIR, { idempotent: true });
  await FileSystem.deleteAsync(THUMBS_DIR, { idempotent: true });
}

/** Apaga coletas, anexos, fila (incl. erros) e caches locais. Mantém login e URL da API. */
export async function limparDadosLocais(): Promise<{
  propriedades: number;
  anexos: number;
  fila: number;
}> {
  const [props, anexos, fila] = await Promise.all([
    propriedadesCollection.query().fetch(),
    anexosCollection.query().fetch(),
    filaCollection.query().fetch(),
  ]);

  await database.write(async () => {
    await Promise.all([
      ...fila.map((r) => r.destroyPermanently()),
      ...anexos.map((r) => r.destroyPermanently()),
      ...props.map((r) => r.destroyPermanently()),
    ]);
  });

  limparChavesKv();
  prefs.ultimaSync = 0;
  await limparArquivos();

  return {
    propriedades: props.length,
    anexos: anexos.length,
    fila: fila.length,
  };
}

/** Limpeza total: dados + tokens (volta ao login). */
export async function limparTudoIncluindoSessao() {
  const r = await limparDadosLocais();
  await secure.clearTokens();
  await desativarBiometria();
  prefs.usuarioEmail = '';
  prefs.usuarioCpf = '';
  prefs.usuarioNome = '';
  return r;
}
