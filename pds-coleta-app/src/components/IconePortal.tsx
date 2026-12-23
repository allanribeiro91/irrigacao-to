import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';

/** Ícone do Portal de Dados (Layers3, do lucide), no mesmo quadro do login do portal. */
export function IconePortal({ tamanho = 36 }: { tamanho?: number }) {
  const icone = Math.round(tamanho * 0.6);
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: Math.round(tamanho * 0.27),
        borderWidth: 1,
        borderColor: colors.primariaBorda,
        backgroundColor: colors.primariaSuave,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={icone}
        height={icone}
        viewBox="0 0 24 24"
        fill="none"
        stroke={colors.primaria}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" />
        <Path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" />
        <Path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />
      </Svg>
    </View>
  );
}
