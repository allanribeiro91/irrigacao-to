import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Platform,
  StyleSheet,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { prefs } from '@/storage/prefs';
import { api, ErroServidor, ErroRede } from '@/services/api';
import { useSyncStore } from '@/store/useSyncStore';
import { API_BASE_URL } from '@/config';
import { sincronizarCatalogo } from '@/services/formCatalog';
import { CampoIrrigado } from '@/components/CampoIrrigado';
import { IconePortal } from '@/components/IconePortal';
import { cena, colors, fonts, radius, SEM_CONTORNO_WEB } from '@/theme';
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

const VERSAO = '2.0.0';
/** Ícone da placa: mesma altura das duas linhas de texto (15 + 13). */
const ALTURA_MARCA = 28;

/* ------------------------------------------------------------------ */
/* Peças visuais                                                       */
/* ------------------------------------------------------------------ */

function IconeBiometria({ tipo, tamanho, cor }: { tipo: InfoBiometria['tipo']; tamanho: number; cor: string }) {
  if (tipo === 'face') return <MaterialCommunityIcons name="face-recognition" size={tamanho} color={cor} />;
  if (tipo === 'iris') return <Ionicons name="eye-outline" size={tamanho} color={cor} />;
  return <Ionicons name="finger-print" size={tamanho} color={cor} />;
}

/** Altura da lavoura no topo; encolhe com o teclado aberto para os campos caberem. */
function useAlturaTopo(altura: number, margemTopo: number) {
  const [teclado, setTeclado] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const mudar = (aberto: boolean) => () => {
      if (ios) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setTeclado(aberto);
    };
    const abre = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', mudar(true));
    const fecha = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', mudar(false));
    return () => { abre.remove(); fecha.remove(); };
  }, []);

  const cheia = Math.min(340, Math.max(200, Math.round(altura * 0.38)));
  return { teclado, alturaTopo: teclado ? margemTopo + 84 : cheia + margemTopo };
}

function Campo({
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
  inputRef,
  erro,
}: {
  label: string;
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

  return (
    <View style={s.campo}>
      <Text style={s.campoLabel}>{label}</Text>
      <View style={[s.campoCaixa, foco && s.campoCaixaFoco, erro && s.campoCaixaErro]}>
        <TextInput
          ref={inputRef}
          value={valor}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textoMudo}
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
            style={s.campoAcao}
            accessibilityRole="button"
            accessibilityLabel={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
          >
            <Ionicons name={mostrar ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textoSec} />
          </Pressable>
        ) : null}
        {/* Realce por cima da borda: o campo não muda de altura ao focar */}
        {foco || erro ? (
          <View style={[s.campoRealce, erro && { backgroundColor: colors.perigo }]} />
        ) : null}
      </View>
    </View>
  );
}

function Botao({
  titulo,
  onPress,
  carregando,
  secundario,
  icone,
}: {
  titulo: string;
  onPress: () => void;
  carregando?: boolean;
  secundario?: boolean;
  icone?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={carregando}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ busy: !!carregando, disabled: !!carregando }}
      style={({ pressed }) => [
        s.botao,
        secundario ? s.botaoSecundario : s.botaoPrimario,
        pressed && { backgroundColor: secundario ? colors.fundoProfundo : colors.primariaAtiva },
      ]}
    >
      {carregando ? <ActivityIndicator size="small" color="#FFFFFF" /> : icone}
      <Text style={[s.botaoTexto, secundario && { color: colors.texto }]}>
        {carregando ? 'Entrando...' : titulo}
      </Text>
    </Pressable>
  );
}

function AvisoErro({ texto }: { texto: string }) {
  return (
    <View style={s.erro} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle-outline" size={18} color={colors.perigo} />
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
  const margens = useSafeAreaInsets();
  const janela = useWindowDimensions();
  const { teclado, alturaTopo } = useAlturaTopo(janela.height, margens.top);

  const [bio, setBio] = useState<InfoBiometria | null>(null);
  // "retorno": conta lembrada com biometria; "senha": formulário completo.
  const [modo, setModo] = useState<'retorno' | 'senha'>('senha');
  const [cpf, setCpf] = useState(formatarCpf(prefs.usuarioCpf));
  const [senha, setSenha] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const senhaRef = useRef<RefCampo>(null);
  const tentouAutomatico = useRef(false);

  const nomeLembrado = prefs.usuarioNome;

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

  return (
    <View style={s.root}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Lavoura e nome do app */}
          <View style={{ height: alturaTopo }}>
            <CampoIrrigado largura={janela.width} altura={alturaTopo} trabalhando={carregando} />
            <LinearGradient
              colors={['rgba(10,28,110,0.55)', 'rgba(10,28,110,0)', 'rgba(10,28,110,0.92)']}
              locations={[0, 0.4, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={[s.topo, { paddingTop: margens.top + 14 }]}>
              {teclado ? null : (
                <BlurView intensity={30} tint="dark" style={s.placa}>
                  <View style={s.placaFundo} />
                  <IconePortal tamanho={ALTURA_MARCA} />
                  <View>
                    <Text style={s.placaTitulo}>Polo de Agricultura Irrigada</Text>
                    <Text style={s.placaSub}>Sudoeste do Tocantins</Text>
                  </View>
                </BlurView>
              )}
              <Text style={[s.nomeApp, teclado && s.nomeAppCompacto]} accessibilityRole="header">
                PDS Coleta
              </Text>
            </View>
          </View>

          <View style={[s.folha, { paddingBottom: margens.bottom + 12 }]}>
            <View style={s.coluna}>
              <View style={s.cabecalho}>
                <Text style={s.titulo}>{modo === 'retorno' ? 'Que bom ter você de volta' : 'Entre para coletar'}</Text>
                <Text style={s.subtitulo}>
                  {modo === 'retorno'
                    ? 'Confirme sua identidade para continuar.'
                    : 'Use o CPF e a senha do Portal de Dados.'}
                </Text>
              </View>

              {erro ? <AvisoErro texto={erro} /> : null}

              {modo === 'retorno' && bio ? (
                <>
                  <View style={s.conta}>
                    <View style={s.avatar}>
                      <Text style={s.avatarTexto}>{iniciais(nomeLembrado || 'PDS')}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.contaNome} numberOfLines={1}>{nomeLembrado || 'Conta neste aparelho'}</Text>
                      <Text style={s.contaCpf}>CPF {cpfMascarado(cpfDaBiometria())}</Text>
                    </View>
                  </View>

                  <Botao
                    titulo={`Entrar com ${bio.nome}`}
                    onPress={entrarComBiometria}
                    carregando={carregando}
                    icone={<IconeBiometria tipo={bio.tipo} tamanho={20} cor="#FFFFFF" />}
                  />
                  {!carregando ? (
                    <>
                      <Botao
                        titulo="Usar senha"
                        secundario
                        onPress={() => {
                          setCpf(formatarCpf(cpfDaBiometria()));
                          setModo('senha');
                          setErro('');
                        }}
                      />
                      <Pressable onPress={usarOutraConta} style={s.link} accessibilityRole="button">
                        <Text style={s.linkTexto}>Entrar com outra conta</Text>
                      </Pressable>
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  <Campo
                    label="CPF"
                    valor={cpf}
                    onChange={(v) => { setCpf(formatarCpf(v)); if (erro) setErro(''); }}
                    teclado="numeric"
                    placeholder="000.000.000-00"
                    textContentType="username"
                    autoComplete="username"
                    returnKeyType="next"
                    onSubmitEditing={() => senhaRef.current?.focus()}
                    erro={!!erro && digitosCpf(cpf).length !== 11}
                  />
                  <Campo
                    label="Senha"
                    valor={senha}
                    onChange={(v) => { setSenha(v); if (erro) setErro(''); }}
                    secreto
                    placeholder="Digite sua senha"
                    autoFocus={!!cpf}
                    textContentType="password"
                    autoComplete="password"
                    returnKeyType="go"
                    onSubmitEditing={entrarComSenha}
                    inputRef={senhaRef}
                    erro={!!erro && digitosCpf(cpf).length === 11 && !senha}
                  />

                  <Botao titulo="Entrar" onPress={entrarComSenha} carregando={carregando} />

                  {bio?.disponivel && biometriaAtiva() && cpfDaBiometria() && !carregando ? (
                    <Botao
                      titulo={`Entrar com ${bio.nome}`}
                      secundario
                      onPress={() => { setModo('retorno'); setErro(''); }}
                      icone={<IconeBiometria tipo={bio.tipo} tamanho={20} cor={colors.texto} />}
                    />
                  ) : null}

                  <Text style={s.ajuda}>
                    Esqueceu a senha ou ainda não tem acesso? Fale com a coordenação do projeto.
                  </Text>
                </>
              )}
            </View>

            <View style={s.rodape}>
              <View style={s.nota}>
                <Ionicons name="location-outline" size={16} color={colors.textoSec} style={{ marginTop: 1 }} />
                <Text style={s.notaTexto}>
                  Ao entrar e ao sincronizar, o app registra a localização do aparelho para a
                  coordenação do projeto.
                </Text>
              </View>
              <View style={s.rodapeLinha}>
                <Text style={s.rodapeTexto}>APROEST · UFT · PAJE</Text>
                <Text style={s.rodapeTexto}>Versão {VERSAO}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: cena.fundo },
  topo: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 38 },
  /** Placa de vidro: desfoca a lavoura e escurece o bastante para o texto. */
  placa: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
  },
  placaFundo: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,22,92,0.66)' },
  placaTitulo: { fontFamily: fonts.uiSemi, fontSize: 12, lineHeight: 15, color: '#FFFFFF' },
  placaSub: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 13, color: 'rgba(255,255,255,0.86)' },
  nomeApp: {
    fontFamily: fonts.uiSemi,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.8,
    color: '#FFFFFF',
  },
  nomeAppCompacto: { fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },

  /** Folha branca que sobe por cima da lavoura. */
  folha: {
    flexGrow: 1,
    justifyContent: 'space-between',
    marginTop: -22,
    paddingHorizontal: 24,
    paddingTop: 24,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.superficie,
  },
  coluna: { width: '100%', maxWidth: 440, alignSelf: 'center' },

  cabecalho: { marginBottom: 20 },
  titulo: { fontFamily: fonts.uiSemi, fontSize: 21, lineHeight: 28, letterSpacing: -0.2, color: colors.texto },
  subtitulo: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.textoSec, marginTop: 2 },

  campo: { marginBottom: 14 },
  campoLabel: { fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 20, color: colors.texto, marginBottom: 6 },
  campoCaixa: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    borderBottomColor: colors.textoMudo,
    backgroundColor: colors.superficie,
    overflow: 'hidden',
  },
  campoCaixaFoco: { borderBottomColor: colors.primaria },
  campoCaixaErro: { borderColor: colors.perigo, borderBottomColor: colors.perigo },
  campoRealce: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: colors.primaria,
  },
  campoInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontFamily: fonts.ui,
    fontSize: 16,
    color: colors.texto,
    ...SEM_CONTORNO_WEB,
  },
  campoAcao: { width: 48, height: '100%', alignItems: 'center', justifyContent: 'center' },

  botao: {
    height: 48,
    marginBottom: 12,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  botaoPrimario: { marginTop: 6, backgroundColor: colors.primaria },
  botaoSecundario: { borderWidth: 1, borderColor: colors.borda, backgroundColor: colors.superficie },
  botaoTexto: { fontFamily: fonts.uiSemi, fontSize: 16, color: '#FFFFFF' },

  link: { height: 44, alignItems: 'center', justifyContent: 'center' },
  linkTexto: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.primaria },
  ajuda: { marginTop: 4, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19, color: colors.textoSec },

  conta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    backgroundColor: colors.fundo,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaria,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: { fontFamily: fonts.uiSemi, fontSize: 14, color: '#FFFFFF' },
  contaNome: { fontFamily: fonts.uiSemi, fontSize: 15, lineHeight: 21, color: colors.texto },
  contaCpf: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: colors.textoSec },

  erro: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.perigoSuave,
  },
  erroTexto: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 19, color: colors.perigo },

  rodape: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    marginTop: 24,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.bordaSutil,
    gap: 12,
  },
  nota: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  notaTexto: { flex: 1, fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: colors.textoSec },
  rodapeLinha: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rodapeTexto: { fontFamily: fonts.uiMedium, fontSize: 12, lineHeight: 16, color: colors.textoSec },
});
