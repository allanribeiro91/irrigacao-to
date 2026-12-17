import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';

/** Curva de onda — elo visual com as camadas de papel da arte impressa. */
export function WaveDivider({
  color = colors.rio,
  height = 28,
  invert = false,
  style,
}: {
  color?: string;
  height?: number;
  invert?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Svg
      width="100%"
      height={height}
      viewBox="0 0 390 32"
      preserveAspectRatio="none"
      style={[{ transform: invert ? [{ scaleY: -1 }] : undefined }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M0 10C48 24 96 2 146 12C196 22 244 6 292 14C324 18 356 10 390 16V32H0V10Z"
        fill={color}
        opacity={0.18}
      />
      <Path
        d="M0 16C52 28 104 8 156 18C208 28 258 10 310 18C338 22 364 14 390 20V32H0V16Z"
        fill={color}
        opacity={0.34}
      />
    </Svg>
  );
}
