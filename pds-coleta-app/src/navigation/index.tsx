import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { colors, fonts } from '@/theme';
import { useSyncStore } from '@/store/useSyncStore';
import { secure } from '@/storage/prefs';
import LoginScreen from '@/screens/LoginScreen';
import DashboardScreen from '@/screens/DashboardScreen';
import CatalogoFormulariosScreen from '@/screens/CatalogoFormulariosScreen';
import PropriedadeFormScreen from '@/screens/PropriedadeFormScreen';
import PropriedadeDetalheScreen from '@/screens/PropriedadeDetalheScreen';
import AnexosScreen from '@/screens/AnexosScreen';
import FilaSyncScreen from '@/screens/FilaSyncScreen';
import ConfiguracoesScreen from '@/screens/ConfiguracoesScreen';

const RootStack = createNativeStackNavigator();
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const tema = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.fundo,
    card: colors.superficie,
    text: colors.texto,
    border: colors.bordaSutil,
    primary: colors.primaria,
  },
};

/** Cabeçalho das telas internas: branco, borda fina e título azul, como no portal. */
const headerPadrao = {
  headerStyle: { backgroundColor: colors.superficie },
  headerTitleStyle: {
    fontFamily: fonts.uiSemi,
    fontSize: 16,
    color: colors.primaria,
  },
  headerTintColor: colors.texto,
  headerShadowVisible: true,
  headerBackTitleVisible: false,
};

type TabIconName = React.ComponentProps<typeof Ionicons>['name'];

function TabIcon({
  rotulo,
  ativo,
  icon,
  iconAtivo,
}: {
  rotulo: string;
  ativo: boolean;
  icon: TabIconName;
  iconAtivo: TabIconName;
}) {
  return (
    <View style={tab.item}>
      <View style={[tab.indicador, ativo && tab.indicadorAtivo]} />
      <Ionicons
        name={ativo ? iconAtivo : icon}
        size={20}
        color={ativo ? colors.primaria : colors.textoMudo}
      />
      <Text style={[tab.rotulo, ativo && tab.rotuloAtivo]} numberOfLines={1}>
        {rotulo}
      </Text>
    </View>
  );
}

const tab = StyleSheet.create({
  item: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 72,
    gap: 2,
  },
  indicador: {
    position: 'absolute',
    top: 0,
    width: 28,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'transparent',
  },
  indicadorAtivo: {
    backgroundColor: colors.primaria,
  },
  rotulo: {
    fontFamily: fonts.uiMedium,
    fontSize: 11,
    color: colors.textoMudo,
  },
  rotuloAtivo: {
    fontFamily: fonts.uiSemi,
    color: colors.primaria,
  },
});

function ColetasStack() {
  return (
    // Todas as telas usam o cabeçalho próprio do app (BarraApp). O cabeçalho nativo do
    // iOS recente fica translúcido por cima do conteúdo e escondia o topo das telas.
    <Stack.Navigator screenOptions={{ ...headerPadrao, headerShown: false }} initialRouteName="Catalogo">
      <Stack.Screen name="Catalogo" component={CatalogoFormulariosScreen} />
      <Stack.Screen name="Lista" component={DashboardScreen} />
      <Stack.Screen name="Propriedade" component={PropriedadeDetalheScreen} />
      <Stack.Screen name="Formulario" component={PropriedadeFormScreen} options={{ gestureEnabled: false }} />
      <Stack.Screen name="Anexos" component={AnexosScreen} />
    </Stack.Navigator>
  );
}

const estiloBarraAbas = {
  height: Platform.OS === 'ios' ? 80 : 56,
  paddingTop: 0,
  paddingBottom: Platform.OS === 'ios' ? 24 : 0,
  backgroundColor: colors.superficie,
  borderTopWidth: 1,
  borderTopColor: colors.bordaSutil,
  elevation: 0,
  shadowOpacity: 0,
};

/** Telas que ocupam a tela inteira, sem a barra de abas (o formulário em andamento). */
const TELAS_SEM_ABAS = new Set(['Formulario']);

function AppTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: estiloBarraAbas,
        tabBarItemStyle: {
          justifyContent: 'center',
        },
      }}
    >
      <Tab.Screen
        name="Formularios"
        component={ColetasStack}
        options={({ route }) => ({
          tabBarStyle: TELAS_SEM_ABAS.has(getFocusedRouteNameFromRoute(route) ?? '')
            ? { display: 'none' as const }
            : estiloBarraAbas,
          tabBarIcon: ({ focused }) => (
            <TabIcon
              rotulo="Formulários"
              ativo={focused}
              icon="grid-outline"
              iconAtivo="grid"
            />
          ),
        })}
      />
      <Tab.Screen
        name="Fila"
        component={FilaSyncScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon
              rotulo="Fila"
              ativo={focused}
              icon="cloud-upload-outline"
              iconAtivo="cloud-upload"
            />
          ),
        }}
      />
      <Tab.Screen
        name="Ajustes"
        component={ConfiguracoesScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon
              rotulo="Ajustes"
              ativo={focused}
              icon="settings-outline"
              iconAtivo="settings"
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default function Navegacao() {
  const autenticado = useSyncStore((s) => s.autenticado);
  const setAutenticado = useSyncStore((s) => s.setAutenticado);
  const [checando, setChecando] = useState(true);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const token = await secure.getToken();
        if (vivo) setAutenticado(Boolean(token));
      } finally {
        if (vivo) setChecando(false);
      }
    })();
    return () => { vivo = false; };
  }, [setAutenticado]);

  if (checando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fundo }}>
        <ActivityIndicator color={colors.primaria} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={tema}>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {autenticado ? (
          <RootStack.Screen name="App" component={AppTabs} />
        ) : (
          <RootStack.Screen name="Login" component={LoginScreen} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
