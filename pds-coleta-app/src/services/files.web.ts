import type { CategoriaAnexo } from '@/db/models/Anexo';

export const ANEXOS_DIR = 'web://anexos/';
export const THUMBS_DIR = 'web://thumbs/';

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

type EscolherOpts = {
  accept: string;
  multiple?: boolean;
  /** 'environment' | 'user' — abre a câmera no mobile */
  capture?: 'environment' | 'user';
};

function categorizar(ext: string, mime?: string): CategoriaAnexo {
  const e = ext.toLowerCase();
  const m = (mime ?? '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'heic', 'heif', 'webp', 'gif'].includes(e) || m.startsWith('image/')) return 'foto';
  if (['xlsx', 'xls', 'csv'].includes(e)) return 'planilha';
  return 'documento';
}

/**
 * File picker web robusto para mobile:
 * - anexa o input ao DOM (senão o Chrome/Safari mobile nunca dispara change)
 * - resolve no cancel (senão o loading fica eterno)
 * - suporte a capture=environment para "Tirar foto"
 */
function escolherArquivos(opts: EscolherOpts): Promise<File[]> {
  const { accept, multiple = false, capture } = opts;

  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve([]);
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    if (capture) input.setAttribute('capture', capture);
    input.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px;';
    document.body.appendChild(input);

    let settled = false;
    const finish = (files: File[]) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      // remove após um tick — alguns browsers precisam do input vivo até o change
      setTimeout(() => {
        try { input.remove(); } catch { /* ignore */ }
      }, 0);
      resolve(files);
    };

    const onChange = () => {
      finish(Array.from(input.files ?? []));
    };

    const onCancel = () => finish([]);

    // Mobile: ao voltar do seletor sem change, libera o loading
    const onWindowFocus = () => {
      setTimeout(() => {
        if (!settled) finish(Array.from(input.files ?? []));
      }, 600);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') onWindowFocus();
    };

    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel as EventListener);
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('visibilitychange', onVisibility);

    // Timeout de segurança (ex.: picker bloqueado)
    setTimeout(() => {
      if (!settled) finish(Array.from(input.files ?? []));
    }, 120_000);

    try {
      input.click();
    } catch {
      finish([]);
    }
  });
}

async function deArquivo(file: File): Promise<ArquivoSelecionado> {
  const uri = URL.createObjectURL(file);
  let ext = (file.name.split('.').pop() ?? '').toLowerCase();
  if (!ext || ext === file.name.toLowerCase()) {
    if (file.type.startsWith('image/')) ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
    else if (file.type.startsWith('video/')) ext = 'mp4';
    else if (file.type.startsWith('audio/')) ext = 'm4a';
    else ext = 'bin';
  }
  const categoria = categorizar(ext, file.type);
  const nome = file.name?.trim() || `arquivo_${Date.now()}.${ext}`;
  return {
    nomeArquivo: nome,
    uriLocal: uri,
    uriThumb: categoria === 'foto' ? uri : undefined,
    mime: file.type || (categoria === 'foto' ? 'image/jpeg' : 'application/octet-stream'),
    extensao: ext,
    tamanhoBytes: file.size,
    hash: await hashArquivoCurto(`${nome}:${file.size}:${file.lastModified}`),
    categoria,
  };
}

/** SHA-256 hex = 64 chars (limite da API em hash_arquivo). */
async function hashArquivoCurto(entrada: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(entrada));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch { /* insecure context / blocked */ }

  let h = 2166136261;
  for (let i = 0; i < entrada.length; i++) {
    h ^= entrada.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const base = Math.abs(h).toString(16).padStart(8, '0');
  return (base + base + base + base + base + base + base + base).slice(0, 64);
}

export async function selecionarDocumentos(): Promise<ArquivoSelecionado[]> {
  const files = await escolherArquivos({
    accept: '.pdf,.doc,.docx,.xls,.xlsx,.csv,image/*,application/pdf',
    multiple: true,
  });
  if (!files.length) return [];
  return Promise.all(files.map(deArquivo));
}

export async function capturarFoto(): Promise<ArquivoSelecionado | null> {
  // No celular abre a câmera; no desktop cai no seletor de arquivo
  const files = await escolherArquivos({
    accept: 'image/*',
    capture: 'environment',
  });
  if (!files[0]) return null;
  return deArquivo(files[0]);
}

export async function selecionarDaGaleria(): Promise<ArquivoSelecionado | null> {
  const files = await escolherArquivos({ accept: 'image/*' });
  if (!files[0]) return null;
  return deArquivo(files[0]);
}

export async function capturarVideo(): Promise<ArquivoSelecionado | null> {
  const files = await escolherArquivos({
    accept: 'video/*',
    capture: 'environment',
  });
  if (!files[0]) return null;
  return deArquivo(files[0]);
}

export async function selecionarAudio(): Promise<ArquivoSelecionado | null> {
  const files = await escolherArquivos({ accept: 'audio/*' });
  if (!files[0]) return null;
  return deArquivo(files[0]);
}

export async function apagarArquivo(uri?: string) {
  if (uri?.startsWith('blob:')) {
    try { URL.revokeObjectURL(uri); } catch { /* ignore */ }
  }
}

export async function calcularUsoDisco() {
  return { anexos: 0, thumbs: 0, total: 0, livre: 0 };
}
