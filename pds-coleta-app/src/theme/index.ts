import { Platform, TextStyle } from 'react-native';

/**
 * Tema do app alinhado ao Portal de Dados (frontend/src/styles/theme.css):
 * azul institucional, superfícies brancas com borda fina, cantos de 4–8 px
 * e tipografia compacta. Os nomes antigos (aguaProfunda, folha, papel…)
 * continuam existindo para não mexer na lógica das telas; agora apontam
 * para os tons do portal.
 */
const portal = {
  azul50: '#EDF0FF',
  azul100: '#DCE3FF',
  azul200: '#B9C5FF',
  azul500: '#0F33D5',
  azul600: '#0C2AB5',
  azul700: '#09228F',

  fundo: '#F8FCFE',
  fundoProfundo: '#F0F4FC',
  superficie: '#FFFFFF',

  bordaSutil: '#E2E8F0',
  borda: '#CBD5E1',

  texto: '#243047',
  textoSec: '#526078',
  textoMudo: '#748198',
  textoDesab: '#A0AABB',

  sucesso: '#107C10',
  sucessoSuave: '#EAF5EA',
  aviso: '#8A5A00',
  avisoCor: '#C27C0E',
  avisoSuave: '#FFF4CE',
  perigo: '#C62828',
  perigoSuave: '#FFF0F0',
} as const;

export const colors = {
  // Nomes semânticos (use estes em código novo)
  primaria: portal.azul500,
  primariaHover: portal.azul600,
  primariaAtiva: portal.azul700,
  primariaSuave: portal.azul50,
  primariaBorda: portal.azul200,
  fundo: portal.fundo,
  fundoProfundo: portal.fundoProfundo,
  borda: portal.borda,
  bordaSutil: portal.bordaSutil,
  texto: portal.texto,
  textoSec: portal.textoSec,
  textoMudo: portal.textoMudo,
  textoDesab: portal.textoDesab,
  sucesso: portal.sucesso,
  sucessoSuave: portal.sucessoSuave,
  aviso: portal.aviso,
  avisoSuave: portal.avisoSuave,
  perigo: portal.perigo,
  perigoSuave: portal.perigoSuave,

  // Nomes herdados, remapeados para o portal
  aguaProfunda: portal.azul500,
  rio: portal.azul500,
  varzea: portal.azul200,
  folha: portal.azul500,
  broto: portal.azul500,
  pivo: portal.sucesso,
  sol: portal.avisoCor,
  terra: portal.perigo,
  papel: portal.fundo,
  grafite: portal.textoSec,
  superficie: portal.superficie,
  linha: portal.bordaSutil,
  tinta: portal.texto,
  tintaSuave: portal.textoSec,
  palha: portal.fundo,
  areia: portal.azul50,
  verde: portal.sucesso,
  verdeClaro: portal.azul50,
  menta: portal.azul50,
  folhaEscura: portal.texto,
  mata: portal.texto,
  solo: portal.texto,
  soloClaro: portal.textoMudo,
  noite: {
    fundo: '#0E1B2E',
    superficie: '#16283F',
    texto: '#E8EEF5',
  },
} as const;

/** Lavoura vista de cima: login, abertura e ícone. */
export const cena = {
  fundo: '#0A1C6E',
  talhaoA: '#0C2280',
  talhaoB: '#0E2890',
  talhaoC: '#0B2A78',
  margem: '#0B3A7A',
  rio: '#4C86F5',
  pivo: '#1536B0',
  pivoPrincipal: '#1A40D6',
  azulMedio: '#2350E0',
  azulClaro: '#3565F0',
  verdeEscuro: '#1F7A4C',
  verde: '#6FCF3C',
  trilha: 'rgba(255,255,255,0.22)',
  braco: '#FFFFFF',
} as const;

export const fonts = {
  ui: 'IBMPlexSans_400Regular',
  uiMedium: 'IBMPlexSans_500Medium',
  uiSemi: 'IBMPlexSans_600SemiBold',
  marca: 'IBMPlexSans_600SemiBold',
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { xs: 4, sm: 4, md: 6, lg: 8, modal: 8, pill: 999 } as const;

/** Alturas de toque: compactas, sem ficar abaixo do mínimo confortável no polegar. */
export const touch = { min: 40, comfortable: 44, fab: 48 } as const;

export const type: Record<string, TextStyle> = {
  display: { fontFamily: fonts.uiSemi, fontSize: 20, lineHeight: 26, color: portal.texto },
  title: { fontFamily: fonts.uiSemi, fontSize: 17, lineHeight: 22, color: portal.texto },
  section: { fontFamily: fonts.uiSemi, fontSize: 14, lineHeight: 20, color: portal.texto },
  body: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: portal.texto },
  bodyStrong: { fontFamily: fonts.uiSemi, fontSize: 14, lineHeight: 20, color: portal.texto },
  caption: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: portal.textoSec },
  small: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 15, color: portal.textoSec },
  /** Rótulo de grupo, como os cabeçalhos de seção do portal. */
  overline: {
    fontFamily: fonts.uiSemi,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: portal.textoMudo,
  },
  button: { fontFamily: fonts.uiSemi, fontSize: 14, lineHeight: 18 },
  numeric: {
    fontFamily: fonts.uiMedium,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    color: portal.texto,
  },
  mono: {
    fontFamily: Platform.select({ android: 'monospace', default: 'Menlo' }),
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: portal.textoSec,
  },
};

export const shadow = {
  card: Platform.select({
    web: { boxShadow: '0 1px 3px rgba(15, 51, 213, 0.04)' } as any,
    default: {
      elevation: 1,
      shadowColor: '#0F33D5',
      shadowOpacity: 0.05,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
    },
  }),
};

/** No navegador o Switch usa uma cor própria para o botão ligado; aqui fica branco, como no portal. */
export const SWITCH_WEB = Platform.OS === 'web' ? ({ activeThumbColor: '#FFFFFF' } as object) : {};

/** Tira o contorno de foco do navegador; o foco já aparece na borda inferior azul. */
export const SEM_CONTORNO_WEB = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as object;
