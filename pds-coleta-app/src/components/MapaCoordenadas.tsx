import React from 'react';
import MapView, { Marker } from 'react-native-maps';
import { colors } from '@/theme';

type Props = {
  latitude: number;
  longitude: number;
  onPress?: (coords: { latitude: number; longitude: number }) => void;
};

export default function MapaCoordenadas({ latitude, longitude, onPress }: Props) {
  return (
    <MapView
      style={{ height: 220 }}
      initialRegion={{
        latitude,
        longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      }}
      onPress={(e) => onPress?.(e.nativeEvent.coordinate)}
    >
      <Marker coordinate={{ latitude, longitude }} pinColor={colors.folha} />
    </MapView>
  );
}
