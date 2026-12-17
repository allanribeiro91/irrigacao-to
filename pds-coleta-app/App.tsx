import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
} from '@expo-google-fonts/ibm-plex-sans';
import { Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat';
import Navegacao from '@/navigation';
import { initStorage } from '@/storage/prefs';
import { useSyncStore } from '@/store/useSyncStore';
import { colors } from '@/theme';

export default function App() {
  const [pronto, setPronto] = useState(false);
  const iniciar = useSyncStore((s) => s.iniciar);
  const [fontsLoaded] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_500Medium,
    IBMPlexSans_600SemiBold,
    Montserrat_800ExtraBold,
  });

  useEffect(() => {
    let vivo = true;
    const timeout = setTimeout(() => { if (vivo) setPronto(true); }, 2500);

    (async () => {
      try {
        await initStorage();
        iniciar();
      } finally {
        if (vivo) setPronto(true);
        clearTimeout(timeout);
      }
    })();

    return () => { vivo = false; clearTimeout(timeout); };
  }, [iniciar]);

  if (!pronto || !fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.papel }}>
        <ActivityIndicator color={colors.folha} size="large" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.papel }}>
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <Navegacao />
        </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
