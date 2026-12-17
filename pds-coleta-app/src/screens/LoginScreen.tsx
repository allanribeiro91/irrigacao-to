import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Animated,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { prefs } from '@/storage/prefs';
import { api } from '@/services/api';
import { useSyncStore } from '@/store/useSyncStore';
import { API_BASE_URL } from '@/config';
import { sincronizarCatalogo } from '@/services/formCatalog';
import { Ionicons } from '@expo/vector-icons';
import { MarcaApp } from '@/components/ui';
import { FaixaInstitucional } from '@/components/FaixaInstitucional';
import { colors, fonts, radius, spacing, touch, shadow, SEM_CONTORNO_WEB } from '@/theme';
import { digitosCpf, formatarCpf } from '@/services/cpf';

function CampoAuth({
  label,
  valor,
  onChange,
  placeholder,
  secreto,
  teclado = 'default',
  autoFocus,
  returnKeyType,
  onSubmitEditing,
  textContentType,
  autoComplete,
}: {
  label: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  secreto?: boolean;
  teclado?: 'default' | 'email-address' | 'numeric';
  autoFocus?: boolean;
  returnKeyType?: 'next' | 'done' | 'go';
  onSubmitEditing?: () => void;
  textContentType?: 'emailAddress' | 'password' | 'username';
  autoComplete?: 'email' | 'password' | 'username';
}) {
  const [foco, setFoco] = useState(false);
  const [mostrar, setMostrar] = useState(false);

  return (
    <View style={s.campoWrap}>
      <Text style={s.campoLabel}>{label}</Text>
      <View style={[s.campoShell, foco && s.campoFoco]}>
        <TextInput
          value={valor}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textoDesab}
          secureTextEntry={secreto && !mostrar}
          keyboardType={teclado}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={autoFocus}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          textContentType={textContentType}
          autoComplete={autoComplete}
          onFocus={() => setFoco(true)}
          onBlur={() => setFoco(false)}
          style={s.campoInput}
        />
        {secreto ? (
          <Pressable
            onPress={() => setMostrar((v) => !v)}
            hitSlop={10}
            style={s.olhoBtn}
            accessibilityRole="button"
            accessibilityLabel={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <Text style={s.olhoTexto}>{mostrar ? 'Ocultar' : 'Ver'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export default function LoginScreen() {
  const [cpf, setCpf] = useState(formatarCpf(prefs.usuarioCpf));
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const { setAutenticado, sincronizarAgora } = useSyncStore();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [fade]);

  const entrar = async () => {
    if (carregando) return;
    if (digitosCpf(cpf).length !== 11 || !senha) {
      return Alert.alert('Login', 'Informe CPF e senha para entrar.');
    }
    setCarregando(true);
    try {
      if (!prefs.apiBaseUrl) prefs.apiBaseUrl = API_BASE_URL;
      await api.login(digitosCpf(cpf), senha);
      setSenha('');
      setAutenticado(true);
      try { await sincronizarCatalogo(); } catch { /* offline ok */ }
      try { await sincronizarAgora(); } catch { /* fila vazia ok */ }
    } catch (e: any) {
      Alert.alert('Não foi possível entrar', e?.message ?? 'Verifique a senha ou tente de novo quando houver sinal.');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <ScrollView
            contentContainerStyle={s.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={[s.conteudo, { opacity: fade }]}>
              <View style={s.marcaLinha}>
                <MarcaApp tamanho={36} />
                <View>
                  <Text style={s.marcaNome}>PDS Coleta</Text>
                  <Text style={s.marcaSub}>App de coleta de dados em campo</Text>
                </View>
              </View>

              <View style={s.painel}>
                <Text style={s.painelTitulo}>Entrar</Text>
                <Text style={s.painelSub}>Entre com seu CPF e senha.</Text>
                <CampoAuth
                  label="CPF"
                  valor={cpf}
                  onChange={(valor) => setCpf(formatarCpf(valor))}
                  teclado="numeric"
                  placeholder="000.000.000-00"
                  autoFocus
                  textContentType="username"
                  autoComplete="username"
                  returnKeyType="next"
                />
                <CampoAuth
                  label="Senha"
                  valor={senha}
                  onChange={setSenha}
                  secreto
                  placeholder="Sua senha"
                  textContentType="password"
                  autoComplete="password"
                  returnKeyType="go"
                  onSubmitEditing={entrar}
                />
                <Pressable
                  onPress={entrar}
                  disabled={carregando}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.cta, { opacity: carregando ? 0.7 : pressed ? 0.88 : 1 }]}
                >
                  {carregando ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={s.ctaTexto}>Entrar</Text>}
                </Pressable>
              </View>

              <View style={s.aviso}>
                <Ionicons name="location-outline" size={14} color={colors.textoMudo} />
                <Text style={s.avisoLocalizacao}>
                  Ao entrar e ao sincronizar, o app registra a localização do aparelho para
                  acompanhamento da coleta pela coordenação do projeto.
                </Text>
              </View>
            </Animated.View>
            <FaixaInstitucional />
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.fundo },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    justifyContent: 'space-between',
  },
  conteudo: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  marcaLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.xl,
  },
  marcaNome: {
    fontFamily: fonts.uiSemi,
    fontSize: 18,
    lineHeight: 22,
    color: colors.primaria,
  },
  marcaSub: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.textoMudo,
  },
  painel: {
    backgroundColor: colors.superficie,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    padding: spacing.lg,
    ...shadow.card,
  },
  painelTitulo: {
    fontFamily: fonts.uiSemi,
    fontSize: 17,
    color: colors.texto,
  },
  painelSub: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.textoMudo,
    marginTop: 2,
    marginBottom: spacing.lg,
  },
  campoWrap: { marginBottom: spacing.md },
  campoLabel: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.textoSec,
    marginBottom: 6,
  },
  campoShell: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderBottomColor: colors.borda,
    borderRadius: radius.sm,
    minHeight: touch.comfortable,
    paddingHorizontal: spacing.md,
  },
  campoInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.texto,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    ...SEM_CONTORNO_WEB,
  },
  campoFoco: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primaria,
  },
  olhoBtn: {
    minHeight: 36,
    paddingLeft: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  olhoTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.primaria,
  },
  cta: {
    marginTop: spacing.sm,
    minHeight: touch.comfortable,
    borderRadius: radius.sm,
    backgroundColor: colors.primaria,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 14,
    color: '#FFFFFF',
  },
  aviso: {
    flexDirection: 'row',
    gap: 6,
    marginTop: spacing.md,
    paddingHorizontal: 2,
  },
  avisoLocalizacao: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 11,
    lineHeight: 16,
    color: colors.textoMudo,
  },
});
