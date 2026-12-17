import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fonts, spacing } from '@/theme';

/** Faixa institucional — splash, Sobre e relatórios. Nunca na navegação. */
export function FaixaInstitucional({ clara = false }: { clara?: boolean }) {
  const fg = clara ? '#E8EEF5' : colors.grafite;
  const fgSuave = clara ? 'rgba(232,238,245,0.75)' : colors.textoMudo;
  return (
    <View style={s.wrap} accessibilityRole="text">
      <Text style={[s.marcas, { color: fg }]}>APROEST  ·  UFT  ·  PAJE</Text>
      <Text style={[s.apoio, { color: fgSuave }]}>
        Realização e apoio · Parceria pela Inovação e Sustentabilidade
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
  },
  marcas: {
    fontFamily: fonts.uiSemi,
    fontSize: 11,
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  apoio: {
    fontFamily: fonts.ui,
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
});
