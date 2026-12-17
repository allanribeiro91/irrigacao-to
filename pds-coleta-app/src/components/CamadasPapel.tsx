import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';

/** Camadas de papel recortado — volume por sobreposição, não por gradiente. */
export function CamadasPapel({
  height = 64,
  fundo = colors.papel,
}: {
  height?: number;
  fundo?: string;
}) {
  return (
    <View style={{ height, backgroundColor: colors.aguaProfunda }} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 390 64" preserveAspectRatio="none">
        <Path d="M0 10C58 28 108 2 164 16C220 30 268 6 322 18C348 24 370 12 390 18V64H0V10Z" fill="rgba(12,28,56,0.28)" />
        <Path d="M0 14C52 30 98 4 148 18C198 32 246 8 298 20C332 26 362 14 390 22V64H0V14Z" fill={colors.rio} />
        <Path d="M0 24C58 40 112 12 164 24C216 36 268 14 322 26C348 30 370 20 390 26V64H0V24Z" fill="rgba(20,54,110,0.2)" />
        <Path d="M0 26C58 40 112 14 164 26C216 38 268 16 322 28C348 32 370 22 390 28V64H0V26Z" fill={colors.pivo} />
        <Path d="M0 34C62 46 118 22 176 34C234 46 286 24 336 34C356 38 374 30 390 34V64H0V34Z" fill="rgba(20,54,110,0.16)" />
        <Path d="M0 36C62 48 118 24 176 36C234 48 286 26 336 36C356 40 374 32 390 36V64H0V36Z" fill={colors.varzea} />
        <Path d="M0 46C70 56 128 36 186 46C244 56 300 38 348 46C366 49 378 44 390 46V64H0V46Z" fill={fundo} />
      </Svg>
    </View>
  );
}

/** Onda curta no topo de um cartão — mesma lógica das camadas, em miniatura. */
export function BordaPapel() {
  return (
    <View style={s.borda} accessibilityElementsHidden>
      <Svg width="100%" height={14} viewBox="0 0 390 14" preserveAspectRatio="none">
        <Path d="M0 0H390V6C328 12 262 2 196 7C130 12 64 3 0 8V0Z" fill={colors.rio} />
        <Path d="M0 4H390V9C320 14 250 5 184 10C118 14 56 6 0 11V4Z" fill={colors.pivo} />
        <Path d="M0 8H390V14H0V8Z" fill={colors.varzea} />
      </Svg>
    </View>
  );
}

export function HeroCampo({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[s.hero, style]}>
      <View style={s.conteudo}>{children}</View>
      <CamadasPapel />
    </View>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: colors.aguaProfunda,
  },
  conteudo: {
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 6,
  },
  borda: {
    height: 14,
    overflow: 'hidden',
  },
});
