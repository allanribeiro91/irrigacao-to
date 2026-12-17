import * as FileSystem from 'expo-file-system/legacy';
import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import type { CategoriaAnexo } from '@/db/models/Anexo';

export const ANEXOS_DIR = `${FileSystem.documentDirectory}anexos/`;
export const THUMBS_DIR = `${FileSystem.documentDirectory}thumbs/`;

export type ArquivoSelecionado = {
  nomeArquivo: string;
  uriLocal: string;
  uriThumb?: string;
  mime: string;
  extensao: string;
  tamanhoBytes: number;
  hash: string;
  categoria: CategoriaAnexo;
};

const PLANILHAS = ['xlsx', 'xls', 'csv'];
const IMAGENS = ['jpg', 'jpeg', 'png', 'heic'];

async function garantirDirs() {
  for (const dir of [ANEXOS_DIR, THUMBS_DIR]) {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
}

function categorizar(ext: string): CategoriaAnexo {
  const e = ext.toLowerCase();
  if (IMAGENS.includes(e)) return 'foto';
  if (PLANILHAS.includes(e)) return 'planilha';
  return 'documento';
}

async function hashArquivo(uri: string, tamanho: number, nome: string) {
  // SHA-256 hex tem exatamente 64 chars — limite de hash_arquivo na API.
  const digest = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${nome}:${tamanho}:${uri}`,
  );
  return digest.slice(0, 64);
}

// Copia do cache/URI de origem para o sandbox do app. Não usar a URI original:
// content:// do Android expira e o arquivo some antes do sync.
async function persistir(uriOrigem: string, nome: string): Promise<{ uri: string; tamanho: number }> {
  await garantirDirs();
  const destino = `${ANEXOS_DIR}${Date.now()}_${nome.replace(/[^\w.\-]/g, '_')}`;
  await FileSystem.copyAsync({ from: uriOrigem, to: destino });
  const info = await FileSystem.getInfoAsync(destino);
  return { uri: destino, tamanho: info.exists ? (info.size ?? 0) : 0 };
}

async function gerarThumb(uri: string): Promise<string | undefined> {
  try {
    await garantirDirs();
    const r = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 320 } }], {
      compress: 0.6,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    const destino = `${THUMBS_DIR}${Date.now()}.jpg`;
    await FileSystem.moveAsync({ from: r.uri, to: destino });
    return destino;
  } catch { return undefined; }
}

export async function selecionarDocumentos(): Promise<ArquivoSelecionado[]> {
  const escolha = await DocumentPicker.getDocumentAsync({
    multiple: true,
    copyToCacheDirectory: true,
    type: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png',
    ],
  });
  if (escolha.canceled) return [];

  {
    const arquivos: ArquivoSelecionado[] = [];
    for (const r of escolha.assets) {
      const nome = r.name ?? `arquivo_${Date.now()}`;
      const ext = (nome.split('.').pop() ?? '').toLowerCase();
      const { uri, tamanho } = await persistir(r.uri, nome);
      const categoria = categorizar(ext);
      arquivos.push({
        nomeArquivo: nome,
        uriLocal: uri,
        uriThumb: categoria === 'foto' ? await gerarThumb(uri) : undefined,
        mime: r.mimeType ?? 'application/octet-stream',
        extensao: ext,
        tamanhoBytes: r.size ?? tamanho,
        hash: await hashArquivo(uri, tamanho, nome),
        categoria,
      });
    }
    return arquivos;
  }
}

async function deAssetImagem(asset: ImagePicker.ImagePickerAsset, prefixo: string): Promise<ArquivoSelecionado> {
  const nome = asset.fileName ?? `${prefixo}_${Date.now()}.jpg`;
  const { uri, tamanho } = await persistir(asset.uri, nome);
  const ext = (nome.split('.').pop() ?? 'jpg').toLowerCase();
  return {
    nomeArquivo: nome,
    uriLocal: uri,
    uriThumb: await gerarThumb(uri),
    mime: asset.mimeType ?? 'image/jpeg',
    extensao: ext,
    tamanhoBytes: asset.fileSize ?? tamanho,
    hash: await hashArquivo(uri, tamanho, nome),
    categoria: 'foto',
  };
}

export async function capturarFoto(): Promise<ArquivoSelecionado | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Permissão de câmera negada. Libere nas configurações do aparelho.');

  const r = await ImagePicker.launchCameraAsync({ quality: 0.7, exif: true });
  if (r.canceled || !r.assets?.[0]) return null;
  return deAssetImagem(r.assets[0], 'foto');
}

export async function selecionarDaGaleria(): Promise<ArquivoSelecionado | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Permissão da galeria negada. Libere nas configurações do aparelho.');

  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 0.8,
  });
  if (r.canceled || !r.assets?.[0]) return null;
  return deAssetImagem(r.assets[0], 'galeria');
}

export async function capturarVideo(): Promise<ArquivoSelecionado | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Permissão de câmera negada. Libere nas configurações do aparelho.');

  const r = await ImagePicker.launchCameraAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    videoMaxDuration: 120,
  });
  if (r.canceled || !r.assets?.[0]) return null;

  const asset = r.assets[0];
  const nome = asset.fileName ?? `video_${Date.now()}.mp4`;
  const { uri, tamanho } = await persistir(asset.uri, nome);
  return {
    nomeArquivo: nome,
    uriLocal: uri,
    mime: asset.mimeType ?? 'video/mp4',
    extensao: (nome.split('.').pop() ?? 'mp4').toLowerCase(),
    tamanhoBytes: asset.fileSize ?? tamanho,
    hash: await hashArquivo(uri, tamanho, nome),
    categoria: 'documento',
  };
}

export async function selecionarAudio(): Promise<ArquivoSelecionado | null> {
  const escolha = await DocumentPicker.getDocumentAsync({
    multiple: false,
    copyToCacheDirectory: true,
    type: 'audio/*',
  });
  if (escolha.canceled) return null;
  {
    const r = escolha.assets[0];
    if (!r) return null;
    const nome = r.name ?? `audio_${Date.now()}.m4a`;
    const ext = (nome.split('.').pop() ?? 'm4a').toLowerCase();
    const { uri, tamanho } = await persistir(r.uri, nome);
    return {
      nomeArquivo: nome,
      uriLocal: uri,
      mime: r.mimeType ?? 'audio/mpeg',
      extensao: ext,
      tamanhoBytes: r.size ?? tamanho,
      hash: await hashArquivo(uri, tamanho, nome),
      categoria: 'documento',
    };
  }
}

export async function apagarArquivo(uri?: string) {
  if (!uri) return;
  try { await FileSystem.deleteAsync(uri, { idempotent: true }); } catch {}
}

export async function calcularUsoDisco() {
  const somar = async (dir: string) => {
    const info = await FileSystem.getInfoAsync(dir);
    if (!info.exists) return 0;
    const nomes = await FileSystem.readDirectoryAsync(dir);
    let total = 0;
    for (const n of nomes) {
      const i = await FileSystem.getInfoAsync(`${dir}${n}`);
      total += i.exists ? (i.size ?? 0) : 0;
    }
    return total;
  };
  const [anexos, thumbs] = await Promise.all([somar(ANEXOS_DIR), somar(THUMBS_DIR)]);
  const livre = await FileSystem.getFreeDiskStorageAsync();
  return { anexos, thumbs, total: anexos + thumbs, livre };
}
