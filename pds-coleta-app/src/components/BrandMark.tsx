import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';
import { colors, fonts } from '@/theme';

type VarianteIcone = 'colorida' | 'mono' | 'negativa' | 'uma-cor';

const GOTA =
  'M24 4.2C24 4.2 11.2 20.4 11.2 30.2C11.2 37.4 16.8 43.2 24 43.2C31.2 43.2 36.8 37.4 36.8 30.2C36.8 20.4 24 4.2 24 4.2Z';

/** Gota-pin: água marcada no mapa. Sem tile — a silhueta é a marca. */
export function BrandIcon({
  size = 48,
  variante = 'colorida',
}: {
  size?: number;
  variante?: VarianteIcone;
}) {
  const paleta = {
    colorida: {
      gota: colors.rio,
      onda: colors.aguaProfunda,
      folhaA: colors.pivo,
      folhaB: colors.broto,
    },
    mono: {
      gota: colors.aguaProfunda,
      onda: colors.aguaProfunda,
      folhaA: colors.aguaProfunda,
      folhaB: colors.aguaProfunda,
    },
    negativa: {
      gota: colors.papel,
      onda: colors.varzea,
      folhaA: colors.pivo,
      folhaB: colors.broto,
    },
    'uma-cor': {
      gota: colors.aguaProfunda,
      onda: colors.aguaProfunda,
      folhaA: colors.aguaProfunda,
      folhaB: colors.aguaProfunda,
    },
  }[variante];

  const clip = `gota-${variante}-${size}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="PDS Coleta">
      <Defs>
        <ClipPath id={clip}>
          <Path d={GOTA} />
        </ClipPath>
      </Defs>
      <Path d={GOTA} fill={paleta.gota} />
      <G clipPath={`url(#${clip})`}>
        <Path
          d="M8 31C13.5 28.2 18.2 34.4 24 31.2C29.8 28 34.4 33.8 40 30.6V46H8V31Z"
          fill={paleta.onda}
        />
      </G>
      {size >= 28 ? (
        <>
          <Path
            d="M34.2 11.2C37.6 8.4 42.4 9.8 43.5 13.6C44.4 16.6 42.2 19.4 39.2 20C35.8 15.6 34.2 11.2 34.2 11.2Z"
            fill={paleta.folhaA}
          />
          <Path
            d="M32.4 14.2C35.2 12 39.2 13.1 40.1 16.2C40.8 18.4 39 20.4 36.8 21C33.8 17.6 32.4 14.2 32.4 14.2Z"
            fill={paleta.folhaB}
          />
        </>
      ) : null}
    </Svg>
  );
}

type LogoProps = {
  variante?: 'clara' | 'escura';
  tamanho?: 'sm' | 'md' | 'lg';
  comTagline?: boolean;
  lockup?: boolean;
  style?: ViewStyle;
};

export function BrandLogo({
  variante = 'clara',
  tamanho = 'md',
  comTagline = true,
  lockup = false,
  style,
}: LogoProps) {
  const escura = variante === 'escura';
  const iconSize = tamanho === 'sm' ? 36 : tamanho === 'lg' ? 52 : 44;
  const nomeSize = tamanho === 'sm' ? 20 : tamanho === 'lg' ? 26 : 22;

  return (
    <View style={[s.row, style]} accessibilityRole="header" accessibilityLabel="Projeto PDS Coleta">
      <BrandIcon size={iconSize} variante={escura ? 'negativa' : 'colorida'} />
      <View style={s.texto}>
        {lockup ? (
          <Text
            style={[
              s.projeto,
              { color: escura ? 'rgba(246,248,250,0.72)' : colors.rio },
            ]}
          >
            PROJETO
          </Text>
        ) : null}
        <Text
          style={[
            s.nome,
            {
              fontSize: nomeSize,
              lineHeight: nomeSize * 1.08,
              color: escura ? colors.papel : colors.aguaProfunda,
            },
          ]}
        >
          PDS CAMPO
        </Text>
        {comTagline ? (
          <Text
            style={[
              s.tag,
              { color: escura ? 'rgba(246,248,250,0.72)' : colors.grafite },
            ]}
          >
            Polo de Agricultura Irrigada
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  texto: {
    flexShrink: 1,
    justifyContent: 'center',
  },
  projeto: {
    fontFamily: fonts.uiMedium,
    fontSize: 11,
    letterSpacing: 3.2,
    marginBottom: 2,
  },
  nome: {
    fontFamily: fonts.marca,
    letterSpacing: 0.4,
  },
  tag: {
    fontFamily: fonts.ui,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 3,
  },
});
