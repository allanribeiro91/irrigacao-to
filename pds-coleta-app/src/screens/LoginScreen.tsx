import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Easing,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { prefs } from '@/storage/prefs';
import { api, ErroServidor, ErroRede } from '@/services/api';
import { useSyncStore } from '@/store/useSyncStore';
import { API_BASE_URL } from '@/config';
import { sincronizarCatalogo } from '@/services/formCatalog';
import { FaixaInstitucional } from '@/components/FaixaInstitucional';
import { colors, fonts, SEM_CONTORNO_WEB } from '@/theme';
import { digitosCpf, formatarCpf } from '@/services/cpf';
import {
  infoBiometria,
  biometriaAtiva,
  biometriaJaOferecida,
  marcarBiometriaOferecida,
  ativarBiometria,
  desativarBiometria,
  credenciaisPorBiometria,
  atualizarCredenciaisSeAtiva,
  cpfDaBiometria,
  type InfoBiometria,
} from '@/services/biometria';

type RefCampo = React.ComponentRef<typeof TextInput>;

const AZUL_PROFUNDO = '#09228F';
const AZUL = '#0F33D5';
const VERSAO = '2.0.0';

/* ------------------------------------------------------------------ */
/* Peças visuais                                                       */
/* ------------------------------------------------------------------ */

function IconeBiometria({ tipo, tamanho, cor }: { tipo: InfoBiometria['tipo']; tamanho: number; cor: string }) {
  if (tipo === 'face') return <MaterialCommunityIcons name="face-recognition" size={tamanho} color={cor} />;
  if (tipo === 'iris') return <Ionicons name="eye-outline" size={tamanho} color={cor} />;
  return <Ionicons name="finger-print" size={tamanho} color={cor} />;
}

function Campo({
  label,
  icone,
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
  inputRef,
  erro,
}: {
  label: string;
  icone: keyof typeof Ionicons.glyphMap;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  secreto?: boolean;
  teclado?: 'default' | 'numeric';
  autoFocus?: boolean;
  returnKeyType?: 'next' | 'go';
  onSubmitEditing?: () => void;
  textContentType?: 'username' | 'password';
  autoComplete?: 'username' | 'password';
  inputRef?: React.RefObject<RefCampo | null>;
  erro?: boolean;
}) {
  const [foco, setFoco] = useState(false);
  const [mostrar, setMostrar] = useState(false);
  const corIcone = erro ? colors.perigo : foco ? AZUL : colors.textoMudo;

  return (
    <View style={s.campo}>
      <Text style={s.campoLabel}>{label}</Text>
      <View style={[s.campoCaixa, foco && s.campoCaixaFoco, erro && s.campoCaixaErro]}>
        <Ionicons name={icone} size={18} color={corIcone} />
        <TextInput
          ref={inputRef}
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
          accessibilityLabel={label}
        />
        {secreto ? (
          <Pressable
            onPress={() => setMostrar((v) => !v)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <Ionicons name={mostrar ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textoMudo} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function BotaoPrimario({ titulo, onPress, carregando }: { titulo: string; onPress: () => void; carregando?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={carregando}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      style={({ pressed }) => [s.primario, pressed && !carregando && s.primarioPressionado, carregando && { opacity: 0.8 }]}
    >
      {carregando ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <>
          <Text style={s.primarioTexto}>{titulo}</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </>
      )}
    </Pressable>
  );
}

function AvisoErro({ texto }: { texto: string }) {
  return (
    <View style={s.erro} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={16} color={colors.perigo} />
      <Text style={s.erroTexto}>{texto}</Text>
    </View>
  );
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}

function cpfMascarado(cpf: string) {
  const d = digitosCpf(cpf);
  if (d.length !== 11) return '';
  return `•••.${d.slice(3, 6)}.${d.slice(6, 9)}-••`;
}

function perguntar(titulo: string, mensagem: string, sim: string, nao: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(titulo, mensagem, [
      { text: nao, style: 'cancel', onPress: () => resolve(false) },
      { text: sim, onPress: () => resolve(true) },
    ], { cancelable: false });
  });
}

function mensagemDeFalha(e: unknown): string {
  if (e instanceof ErroRede) return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
  if (e instanceof ErroServidor && (e.status === 401 || e.status === 403)) return 'CPF ou senha incorretos.';
  if (e instanceof ErroServidor && e.status === 422) return 'Confira o CPF e a senha informados.';
  const msg = (e as Error)?.message;
  return msg || 'Não foi possível entrar. Tente de novo em instantes.';
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export default function LoginScreen() {
  const { setAutenticado, sincronizarAgora } = useSyncStore();

  const [bio, setBio] = useState<InfoBiometria | null>(null);
  // "retorno": conta lembrada com biometria; "senha": formulário completo.
  const [modo, setModo] = useState<'retorno' | 'senha'>('senha');
  const [cpf, setCpf] = useState(formatarCpf(prefs.usuarioCpf));
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const senhaRef = useRef<RefCampo>(null);
  const tentouAutomatico = useRef(false);

  const entrada = useRef(new Animated.Value(0)).current;

  const nomeLembrado = prefs.usuarioNome;
  const primeiroNome = nomeLembrado.split(' ')[0] || '';

  useEffect(() => {
    Animated.timing(entrada, {
      toValue: 1,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [entrada]);

  useEffect(() => {
    let vivo = true;
    infoBiometria().then((info) => {
      if (!vivo) return;
      setBio(info);
      if (info.disponivel && biometriaAtiva() && cpfDaBiometria()) setModo('retorno');
    });
    return () => { vivo = false; };
  }, []);

  /** Depois de autenticar: catálogo e fila, depois troca para o app. */
  const concluirEntrada = useCallback(async () => {
    setAutenticado(true);
    try { await sincronizarCatalogo(); } catch { /* offline ok */ }
    try { await sincronizarAgora(); } catch { /* fila vazia ok */ }
  }, [setAutenticado, sincronizarAgora]);

  const entrarComSenha = async () => {
    if (carregando) return;
    const doc = digitosCpf(cpf);
    if (doc.length !== 11) return setErro('Informe um CPF com 11 dígitos.');
    if (!senha) {
      setErro('Informe sua senha.');
      senhaRef.current?.focus();
      return;
    }
    setErro('');
    setCarregando(true);
    try {
      if (!prefs.apiBaseUrl) prefs.apiBaseUrl = API_BASE_URL;
      await api.login(doc, senha);
      await atualizarCredenciaisSeAtiva(doc, senha);

      // Oferece a biometria uma vez, logo depois do primeiro login com senha.
      if (bio?.disponivel && !biometriaAtiva() && !biometriaJaOferecida()) {
        const quer = await perguntar(
          `Entrar com ${bio.nome}?`,
          `Nas próximas vezes, entre no PDS Coleta só com ${bio.nome}, sem digitar a senha. Você pode desligar em Ajustes.`,
          `Usar ${bio.nome}`,
          'Agora não',
        );
        if (quer) await ativarBiometria(doc, senha, bio.nome);
        else marcarBiometriaOferecida();
      }

      setSenha('');
      await concluirEntrada();
    } catch (e) {
      setErro(mensagemDeFalha(e));
    } finally {
      setCarregando(false);
    }
  };

  const entrarComBiometria = useCallback(async () => {
    if (carregando || !bio?.disponivel) return;
    setErro('');
    const cred = await credenciaisPorBiometria(bio.nome);
    if (!cred) return; // cancelou: continua na tela
    setCarregando(true);
    try {
      if (!prefs.apiBaseUrl) prefs.apiBaseUrl = API_BASE_URL;
      await api.login(cred.cpf, cred.senha);
      await concluirEntrada();
    } catch (e) {
      if (e instanceof ErroServidor && (e.status === 401 || e.status === 403)) {
        // A senha mudou desde que a biometria foi ligada.
        await desativarBiometria();
        setCpf(formatarCpf(cred.cpf));
        setModo('senha');
        setErro(`Sua senha mudou. Entre com a nova senha para reativar o ${bio.nome}.`);
      } else {
        setErro(mensagemDeFalha(e));
      }
    } finally {
      setCarregando(false);
    }
  }, [bio, carregando, concluirEntrada]);

  // Conta lembrada: abre o Face ID sozinho ao entrar na tela (uma vez).
  useEffect(() => {
    if (modo === 'retorno' && bio?.disponivel && !tentouAutomatico.current) {
      tentouAutomatico.current = true;
      const t = setTimeout(entrarComBiometria, 350);
      return () => clearTimeout(t);
    }
  }, [modo, bio, entrarComBiometria]);

  const usarOutraConta = () => {
    setModo('senha');
    setCpf('');
    setSenha('');
    setErro('');
  };

  const subir = entrada.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <LinearGradient
        colors={[AZUL_PROFUNDO, AZUL]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={s.hero}
      >
        {/* Ondas finas de fundo (água / irrigação) */}
        <View style={[s.anel, { width: 340, height: 340, top: -150, right: -120 }]} />
        <View style={[s.anel, { width: 240, height: 240, top: -100, right: -70 }]} />
        <View style={[s.anel, { width: 150, height: 150, top: -55, right: -25 }]} />
      </LinearGradient>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <ScrollView
            contentContainerStyle={s.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={[s.conteudo, { opacity: entrada, transform: [{ translateY: subir }] }]}>
              {/* Marca */}
              <View style={s.marca}>
                <View style={s.marcaSelo}>
                  <Ionicons name="water" size={22} color={AZUL} />
                </View>
                <Text style={s.marcaNome}>PDS Coleta</Text>
                <Text style={s.marcaSub}>App de coleta de dados em campo</Text>
              </View>

              {/* Cartão */}
              <View style={s.cartao}>
                {modo === 'retorno' && bio ? (
                  <>
                    <View style={s.contaLinha}>
                      <View style={s.avatar}>
                        <Text style={s.avatarTexto}>{iniciais(nomeLembrado || 'PDS')}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.saudacao}>Olá{primeiroNome ? `, ${primeiroNome}` : ''}</Text>
                        <Text style={s.contaCpf}>{cpfMascarado(cpfDaBiometria())}</Text>
                      </View>
                    </View>

                    {erro ? <AvisoErro texto={erro} /> : null}

                    <Pressable
                      onPress={entrarComBiometria}
                      disabled={carregando}
                      accessibilityRole="button"
                      accessibilityLabel={`Entrar com ${bio.nome}`}
                      style={({ pressed }) => [s.bioGrande, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
                    >
                      {carregando ? (
                        <ActivityIndicator color={AZUL} />
                      ) : (
                        <>
                          <View style={s.bioIconeCirculo}>
                            <IconeBiometria tipo={bio.tipo} tamanho={30} cor={AZUL} />
                          </View>
                          <Text style={s.bioGrandeTexto}>Entrar com {bio.nome}</Text>
                          <Text style={s.bioGrandeSub}>Toque para confirmar sua identidade</Text>
                        </>
                      )}
                    </Pressable>

                    <View style={s.linksLinha}>
                      <Pressable
                        onPress={() => {
                          setCpf(formatarCpf(cpfDaBiometria()));
                          setModo('senha');
                          setErro('');
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                      >
                        <Text style={s.link}>Usar senha</Text>
                      </Pressable>
                      <View style={s.linkSeparador} />
                      <Pressable onPress={usarOutraConta} hitSlop={8} accessibilityRole="button">
                        <Text style={s.link}>Entrar com outra conta</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={s.titulo}>{primeiroNome && cpf ? `Bem-vindo de volta, ${primeiroNome}` : 'Entrar'}</Text>
                    <Text style={s.subtitulo}>Use seu CPF e sua senha de acesso.</Text>

                    {erro ? <AvisoErro texto={erro} /> : null}

                    <Campo
                      label="CPF"
                      icone="person-outline"
                      valor={cpf}
                      onChange={(v) => { setCpf(formatarCpf(v)); if (erro) setErro(''); }}
                      teclado="numeric"
                      placeholder="000.000.000-00"
                      autoFocus={!cpf}
                      textContentType="username"
                      autoComplete="username"
                      returnKeyType="next"
                      onSubmitEditing={() => senhaRef.current?.focus()}
                      erro={!!erro && digitosCpf(cpf).length !== 11}
                    />
                    <Campo
                      label="Senha"
                      icone="lock-closed-outline"
                      valor={senha}
                      onChange={(v) => { setSenha(v); if (erro) setErro(''); }}
                      secreto
                      placeholder="Sua senha"
                      autoFocus={!!cpf}
                      textContentType="password"
                      autoComplete="password"
                      returnKeyType="go"
                      onSubmitEditing={entrarComSenha}
                      inputRef={senhaRef}
                    />

                    <BotaoPrimario titulo="Entrar" onPress={entrarComSenha} carregando={carregando} />

                    {bio?.disponivel && biometriaAtiva() && cpfDaBiometria() ? (
                      <Pressable
                        onPress={() => { setModo('retorno'); setErro(''); }}
                        style={({ pressed }) => [s.bioSecundario, pressed && { backgroundColor: colors.primariaSuave }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Entrar com ${bio.nome}`}
                      >
                        <IconeBiometria tipo={bio.tipo} tamanho={20} cor={AZUL} />
                        <Text style={s.bioSecundarioTexto}>Entrar com {bio.nome}</Text>
                      </Pressable>
                    ) : null}
                  </>
                )}
              </View>

              {/* Localização */}
              <View style={s.notas}>
                <View style={s.nota}>
                  <Ionicons name="location-outline" size={14} color={colors.textoMudo} />
                  <Text style={s.notaTexto}>
                    Ao entrar e ao sincronizar, o app registra a localização do aparelho para
                    acompanhamento da coleta pela coordenação do projeto.
                  </Text>
                </View>
              </View>
            </Animated.View>

            <View>
              <FaixaInstitucional />
              <Text style={s.versao}>Versão {VERSAO}</Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.fundo },
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 300,
    overflow: 'hidden',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  anel: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 12,
    justifyContent: 'space-between',
  },
  conteudo: { width: '100%', maxWidth: 420, alignSelf: 'center' },

  marca: { alignItems: 'center', marginBottom: 24 },
  marcaSelo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000814',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  marcaNome: { fontFamily: fonts.uiSemi, fontSize: 22, lineHeight: 28, color: '#FFFFFF', letterSpacing: 0.2 },
  marcaSub: { fontFamily: fonts.ui, fontSize: 13, color: 'rgba(255,255,255,0.78)', marginTop: 2 },

  cartao: {
    backgroundColor: colors.superficie,
    borderRadius: 16,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15,23,42,0.06)',
    shadowColor: '#0B1B4D',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  titulo: { fontFamily: fonts.uiSemi, fontSize: 20, lineHeight: 26, color: colors.texto },
  subtitulo: { fontFamily: fonts.ui, fontSize: 13, color: colors.textoMudo, marginTop: 4, marginBottom: 18 },

  campo: { marginBottom: 14 },
  campoLabel: { fontFamily: fonts.uiMedium, fontSize: 12, color: colors.textoSec, marginBottom: 6 },
  campoCaixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    backgroundColor: '#FBFCFE',
  },
  campoCaixaFoco: {
    borderColor: AZUL,
    backgroundColor: '#FFFFFF',
    shadowColor: AZUL,
    shadowOpacity: 0.14,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  campoCaixaErro: { borderColor: colors.perigo },
  campoInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 16,
    color: colors.texto,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    ...SEM_CONTORNO_WEB,
  },

  primario: {
    marginTop: 6,
    minHeight: 50,
    borderRadius: 10,
    backgroundColor: AZUL,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: AZUL,
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  primarioPressionado: { backgroundColor: colors.primariaAtiva, transform: [{ scale: 0.99 }] },
  primarioTexto: { fontFamily: fonts.uiSemi, fontSize: 15, color: '#FFFFFF', letterSpacing: 0.2 },

  bioSecundario: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primariaBorda,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bioSecundarioTexto: { fontFamily: fonts.uiSemi, fontSize: 14, color: AZUL },

  contaLinha: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primariaSuave,
    borderWidth: 1,
    borderColor: colors.primariaBorda,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: { fontFamily: fonts.uiSemi, fontSize: 15, color: AZUL },
  saudacao: { fontFamily: fonts.uiSemi, fontSize: 18, lineHeight: 24, color: colors.texto },
  contaCpf: { fontFamily: fonts.ui, fontSize: 13, color: colors.textoMudo, marginTop: 1, letterSpacing: 0.4 },

  bioGrande: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
    borderRadius: 14,
    backgroundColor: '#F6F8FF',
    borderWidth: 1,
    borderColor: colors.primariaBorda,
    minHeight: 150,
  },
  bioIconeCirculo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.primariaBorda,
  },
  bioGrandeTexto: { fontFamily: fonts.uiSemi, fontSize: 16, color: AZUL },
  bioGrandeSub: { fontFamily: fonts.ui, fontSize: 12, color: colors.textoMudo, marginTop: 3 },

  linksLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    marginTop: 16,
  },
  link: { fontFamily: fonts.uiSemi, fontSize: 13, color: AZUL },
  linkSeparador: { width: 1, height: 14, backgroundColor: colors.borda },

  erro: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.perigoSuave,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F5C2C2',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  erroTexto: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 18, color: colors.perigo },

  notas: { marginTop: 18, gap: 8, paddingHorizontal: 4 },
  nota: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  notaTexto: { flex: 1, fontFamily: fonts.ui, fontSize: 11, lineHeight: 16, color: colors.textoMudo },

  versao: { fontFamily: fonts.ui, fontSize: 10, color: colors.textoDesab, textAlign: 'center', marginTop: 2 },
});
