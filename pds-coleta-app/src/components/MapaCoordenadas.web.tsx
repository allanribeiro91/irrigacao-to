import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { colors, spacing, type } from '@/theme';

type Props = {
  latitude: number;
  longitude: number;
  onPress?: (coords: { latitude: number; longitude: number }) => void;
};

/** Placeholder web: maps nativo não roda no browser neste setup. */
export default function MapaCoordenadas({ latitude, longitude, onPress }: Props) {
  return (
    <Pressable
      onPress={() => onPress?.({ latitude: latitude + 0.001, longitude: longitude + 0.001 })}
      style={{
        height: 220,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.areia,
        paddingHorizontal: spacing.lg,
      }}
    >
      <View>
        <Text style={[type.bodyStrong, { textAlign: 'center' }]}>Mapa (modo web)</Text>
        <Text style={[type.caption, { textAlign: 'center', marginTop: spacing.sm }]}>
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </Text>
        <Text style={[type.caption, { textAlign: 'center', marginTop: spacing.xs }]}>
          Toque para ajustar levemente as coordenadas
        </Text>
      </View>
    </Pressable>
  );
}
