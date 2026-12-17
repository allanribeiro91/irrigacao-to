import * as Location from 'expo-location';

export type Coordenada = {
  latitude: number;
  longitude: number;
  altitude?: number;
  precisaoM?: number;
  capturadoEm: Date;
};

export async function pedirPermissao() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}

// Em campo o primeiro fix costuma ser ruim. Amostramos até a precisão
// ficar aceitável ou estourar o tempo — o pesquisador não pode esperar indefinidamente.
export async function capturarCoordenada(opts?: {
  precisaoAlvoM?: number;
  timeoutMs?: number;
  onProgresso?: (c: Coordenada) => void;
}): Promise<Coordenada> {
  const alvo = opts?.precisaoAlvoM ?? 10;
  const timeout = opts?.timeoutMs ?? 20000;

  if (!(await pedirPermissao())) throw new Error('Permissão de localização negada. Libere nas configurações do aparelho.');

  const servicoAtivo = await Location.hasServicesEnabledAsync();
  if (!servicoAtivo) throw new Error('GPS desligado. Ative a localização do aparelho e tente de novo.');

  return new Promise((resolve, reject) => {
    let melhor: Coordenada | null = null;
    let sub: Location.LocationSubscription | null = null;

    const encerrar = () => { sub?.remove(); clearTimeout(timer); };
    const timer = setTimeout(() => {
      encerrar();
      melhor ? resolve(melhor) : reject(new Error('Sem sinal de GPS. Vá para uma área aberta e tente de novo.'));
    }, timeout);

    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
      (pos) => {
        const c: Coordenada = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          altitude: pos.coords.altitude ?? undefined,
          precisaoM: pos.coords.accuracy ?? undefined,
          capturadoEm: new Date(pos.timestamp),
        };
        if (!melhor || (c.precisaoM ?? 999) < (melhor.precisaoM ?? 999)) melhor = c;
        opts?.onProgresso?.(c);
        if ((c.precisaoM ?? 999) <= alvo) { encerrar(); resolve(c); }
      },
    ).then((s) => { sub = s; }).catch((e) => { encerrar(); reject(e); });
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
 * Posição rápida para registrar onde o aparelho entrou ou sincronizou.
 * Nunca lança erro e nunca segura o login: sem permissão, sem GPS ou
 * sem sinal dentro do prazo, devolve null e o envio segue sem localização.
 */
export async function posicaoParaAcesso(opts?: {
  pedirPermissao?: boolean;
  timeoutMs?: number;
}): Promise<PosicaoAcesso | null> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== 'granted' && opts?.pedirPermissao) {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== 'granted') return null;

    const prazo = new Promise<null>((resolve) => setTimeout(() => resolve(null), opts?.timeoutMs ?? 6000));
    const atual = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null);

    let pos: Location.LocationObject | null = await Promise.race([atual, prazo]);
    if (!pos) {
      // Sem fix a tempo: usa a última posição conhecida, se for recente.
      pos = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 }).catch(() => null);
    }
    if (!pos) return null;

    return {
      NU_LATITUDE: pos.coords.latitude,
      NU_LONGITUDE: pos.coords.longitude,
      NU_PRECISAO_M: pos.coords.accuracy ?? undefined,
      DT_CAPTURA: new Date(pos.timestamp).toISOString(),
    };
  } catch {
    return null;
  }
}
