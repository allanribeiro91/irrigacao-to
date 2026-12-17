export type Coordenada = {
  latitude: number;
  longitude: number;
  altitude?: number;
  precisaoM?: number;
  capturadoEm: Date;
};

export async function pedirPermissao() {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

export async function capturarCoordenada(opts?: {
  precisaoAlvoM?: number;
  timeoutMs?: number;
  onProgresso?: (c: Coordenada) => void;
}): Promise<Coordenada> {
  if (!(await pedirPermissao())) {
    throw new Error('Geolocalização não disponível neste navegador.');
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c: Coordenada = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          altitude: pos.coords.altitude ?? undefined,
          precisaoM: pos.coords.accuracy ?? undefined,
          capturadoEm: new Date(pos.timestamp),
        };
        opts?.onProgresso?.(c);
        resolve(c);
      },
      () => reject(new Error('Não foi possível obter a localização. Libere a permissão no navegador.')),
      { enableHighAccuracy: true, timeout: opts?.timeoutMs ?? 20000, maximumAge: 0 },
    );
  });
}

export function formatarCoordenada(lat: number, lon: number) {
  return `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
}

/** Posição enviada junto do login e da sincronização (formato da API). */
export type PosicaoAcesso = {
  NU_LATITUDE: number;
  NU_LONGITUDE: number;
  NU_PRECISAO_M?: number;
  DT_CAPTURA: string;
};

/**
 * Versão web de posicaoParaAcesso (mesma assinatura de location.ts).
 * Nunca lança erro: sem permissão, sem suporte ou sem resposta no prazo,
 * devolve null e o envio segue sem localização. Na sincronização só usa
 * o GPS se o navegador já tiver liberado, para não abrir o pedido de novo.
 */
export async function posicaoParaAcesso(opts?: {
  pedirPermissao?: boolean;
  timeoutMs?: number;
}): Promise<PosicaoAcesso | null> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return null;

  if (!opts?.pedirPermissao) {
    try {
      const estado = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
      if (estado && estado.state !== 'granted') return null;
    } catch {
      // Navegador sem Permissions API: segue e tenta a posição.
    }
  }

  return new Promise((resolve) => {
    const prazo = opts?.timeoutMs ?? 6000;
    const timer = setTimeout(() => resolve(null), prazo + 500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({
          NU_LATITUDE: pos.coords.latitude,
          NU_LONGITUDE: pos.coords.longitude,
          NU_PRECISAO_M: pos.coords.accuracy ?? undefined,
          DT_CAPTURA: new Date(pos.timestamp).toISOString(),
        });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: prazo, maximumAge: 10 * 60 * 1000 },
    );
  });
}
