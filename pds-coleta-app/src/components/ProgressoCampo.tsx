import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { colors, fonts, spacing } from '@/theme';

type Props = {
  atual: number;
  total: number;
  secao?: string;
  secaoNumero?: number;
  totalSecoes?: number;
};

/** Progresso do formulário: linha fina azul e contador, no estilo do portal. */
export function ProgressoCampo({ atual, total, secao, secaoNumero, totalSecoes }: Props) {
  const feito = Math.min(atual + 1, total);
  const pct = total > 0 ? Math.min(1, Math.max(0, feito / total)) : 0;
  const anim = useRef(new Animated.Value(pct)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, anim]);

  const largura = anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={s.root}>
      <View style={s.linha}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {secaoNumero && totalSecoes ? (
            <Text style={s.etapa}>Seção {secaoNumero} de {totalSecoes}</Text>
          ) : null}
          <Text style={s.secao} numberOfLines={2}>{secao || 'Formulário'}</Text>
        </View>
        <Text style={s.contador}>
          {feito}/{total} · {Math.round(pct * 100)}%
        </Text>
      </View>
      <View style={s.trilho}>
        <Animated.View style={[s.preenchido, { width: largura }]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.superficie,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: 6,
  },
  etapa: {
    fontFamily: fonts.uiSemi,
    fontSize: 10,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.primaria,
    marginBottom: 1,
  },
  secao: {
    fontFamily: fonts.uiSemi,
    fontSize: 13,
    lineHeight: 17,
    color: colors.texto,
  },
  contador: {
    fontFamily: fonts.uiMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    color: colors.textoMudo,
  },
  trilho: {
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.bordaSutil,
    overflow: 'hidden',
  },
  preenchido: {
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.primaria,
  },
});
