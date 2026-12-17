import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, Alert, Platform, StyleSheet, Pressable, TextInput, Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { colors, fonts, radius, spacing, touch, SWITCH_WEB, SEM_CONTORNO_WEB } from '@/theme';
import { BarraApp } from '@/components/ui';
import { FaixaInstitucional } from '@/components/FaixaInstitucional';
import { prefs } from '@/storage/prefs';
import { calcularUsoDisco, THUMBS_DIR } from '@/services/files';
import { limparConcluidos } from '@/services/sync/queue';
import { limparDadosLocais } from '@/services/limparDados';
import { api } from '@/services/api';
import { useSyncStore } from '@/store/useSyncStore';
import { API_BASE_URL } from '@/config';
import * as FileSystem from 'expo-file-system/legacy';

const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;

function inicialNome(nome: string) {
  const t = nome.trim();
  if (!t) return 'C';
  return t.charAt(0).toUpperCase();
}

function Secao({ icone, titulo }: { icone: React.ComponentProps<typeof Ionicons>['name']; titulo: string }) {
  return (
    <View style={s.secao}>
      <View style={s.secaoIcone}>
        <Ionicons name={icone} size={13} color={colors.textoMudo} />
      </View>
      <Text style={s.secaoTitulo}>{titulo}</Text>
    </View>
  );
}

function LinhaAcao({
  icone,
  titulo,
  perigo,
  onPress,
}: {
  icone: React.ComponentProps<typeof Ionicons>['name'];
  titulo: string;
  perigo?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.linhaAcao, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={titulo}
    >
      <View style={[s.linhaIcone, perigo && s.linhaIconePerigo]}>
        <Ionicons name={icone} size={18} color={perigo ? colors.terra : colors.aguaProfunda} />
      </View>
      <Text style={[s.linhaTitulo, perigo && { color: colors.terra }]}>{titulo}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textoMudo} />
    </Pressable>
  );
}

export default function ConfiguracoesScreen() {
  const [uso, setUso] = useState({ anexos: 0, thumbs: 0, total: 0, livre: 0 });
  const [economia, setEconomia] = useState(prefs.economiaDados);
  const [auto, setAuto] = useState(prefs.syncAutomatico);
  const [url, setUrl] = useState(prefs.apiBaseUrl);
  const [formCodigo, setFormCodigo] = useState(prefs.formularioCodigo);
  const [carregando, setCarregando] = useState(false);
  const [logadoComo, setLogadoComo] = useState(prefs.usuarioNome || prefs.usuarioCpf);
  const { setAutenticado } = useSyncStore();

  const nomeExibicao = logadoComo || 'Coletor';
  const cpf = prefs.usuarioCpf;

  const recarregar = () => calcularUsoDisco().then(setUso);
  useEffect(() => {
    recarregar();
    setLogadoComo(prefs.usuarioNome || prefs.usuarioCpf);
  }, []);

  const limparCache = () => {
    Alert.alert(
      'Limpar miniaturas',
      'As miniaturas são recriadas quando necessário. Os arquivos originais e os dados coletados não são afetados.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Limpar',
          onPress: async () => {
            if (Platform.OS !== 'web') {
              await FileSystem.deleteAsync(THUMBS_DIR, { idempotent: true });
            }
            await limparConcluidos();
            recarregar();
          },
        },
      ],
    );
  };

  const limparTudoLocal = () => {
    Alert.alert(
      'Apagar dados locais',
      'Remove coletas, anexos, fila de envio (incluindo falhas) e caches. A conta permanece conectada.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar tudo',
          style: 'destructive',
          onPress: async () => {
            setCarregando(true);
            try {
              const r = await limparDadosLocais();
              recarregar();
              Alert.alert(
                'Dados apagados',
                `${r.propriedades} coletas · ${r.anexos} anexos · ${r.fila} itens da fila.`,
              );
            } catch (e: any) {
              Alert.alert('Limpeza', e?.message ?? 'Não foi possível limpar.');
            } finally {
              setCarregando(false);
            }
          },
        },
      ],
    );
  };

  const sair = async () => {
    setCarregando(true);
    try {
      await api.logout();
      setAutenticado(false);
      setLogadoComo('');
    } finally {
      setCarregando(false);
    }
  };

  const testarApi = async () => {
    setCarregando(true);
    try {
      prefs.apiBaseUrl = url.trim() || API_BASE_URL;
      const h = await api.ping();
      Alert.alert('API', `OK · ${h.status ?? 'online'} · ${prefs.apiBaseUrl}`);
    } catch (e: any) {
      Alert.alert('API', e?.message ?? 'Sem resposta');
    } finally {
      setCarregando(false);
    }
  };

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <BarraApp marca titulo="Ajustes" subtitulo="Conta, envio e armazenamento no aparelho" />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Perfil */}
        <View style={s.perfilCard}>
          <View style={s.avatar}>
            <Text style={s.avatarTexto}>{inicialNome(nomeExibicao)}</Text>
          </View>
          <View style={s.perfilTexto}>
            <Text style={s.perfilNome} numberOfLines={1}>{nomeExibicao}</Text>
            {cpf ? (
              <Text style={s.perfilEmail} numberOfLines={1}>
                {cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}
              </Text>
            ) : (
              <Text style={s.perfilEmail}>Coletor no campo</Text>
            )}
          </View>
          <Pressable
            onPress={sair}
            disabled={carregando}
            style={({ pressed }) => [s.sairBtn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel="Sair da conta"
          >
            <Ionicons name="log-out-outline" size={16} color={colors.perigo} />
            <Text style={s.sairTexto}>Sair</Text>
          </Pressable>
        </View>

        {/* Envio */}
        <Secao icone="cloud-upload-outline" titulo="Envio" />
        <View style={s.card}>
          <View style={s.toggleLinha}>
            <View style={s.toggleTexto}>
              <Text style={s.toggleTitulo}>Enviar automaticamente</Text>
              <Text style={s.toggleDesc}>Sincroniza assim que houver internet</Text>
            </View>
            <Switch
              value={auto}
              onValueChange={(v) => { setAuto(v); prefs.syncAutomatico = v; }}
              trackColor={{ false: colors.borda, true: colors.primaria }}
              thumbColor="#FFFFFF"
              {...SWITCH_WEB}
            />
          </View>
          <View style={s.divisor} />
          <View style={s.toggleLinha}>
            <View style={s.toggleTexto}>
              <Text style={s.toggleTitulo}>Economizar dados móveis</Text>
              <Text style={s.toggleDesc}>No 4G, fotos e docs esperam o Wi‑Fi</Text>
            </View>
            <Switch
              value={economia}
              onValueChange={(v) => { setEconomia(v); prefs.economiaDados = v; }}
              trackColor={{ false: colors.borda, true: colors.primaria }}
              thumbColor="#FFFFFF"
              {...SWITCH_WEB}
            />
          </View>
        </View>

        {/* Armazenamento */}
        <Secao icone="folder-outline" titulo="Armazenamento" />
        <View style={s.card}>
          <View style={s.stats}>
            <View style={s.stat}>
              <Text style={s.statValor}>{mb(uso.anexos)}</Text>
              <Text style={s.statLabel}>Anexos</Text>
            </View>
            <View style={s.statDiv} />
            <View style={s.stat}>
              <Text style={s.statValor}>{mb(uso.thumbs)}</Text>
              <Text style={s.statLabel}>Miniaturas</Text>
            </View>
            <View style={s.statDiv} />
            <View style={s.stat}>
              <Text style={s.statValor}>{mb(uso.livre)}</Text>
              <Text style={s.statLabel}>Livre</Text>
            </View>
          </View>

          <View style={s.divisor} />
          <LinhaAcao icone="images-outline" titulo="Limpar miniaturas" onPress={limparCache} />
          <View style={s.divisor} />
          <LinhaAcao
            icone="trash-outline"
            titulo={carregando ? 'Apagando…' : 'Apagar coletas e fila'}
            perigo
            onPress={limparTudoLocal}
          />
        </View>

        {/* Servidor */}
        <Secao icone="server-outline" titulo="Servidor" />
        <View style={s.card}>
          <Text style={s.campoLabel}>Endereço da API</Text>
          <TextInput
            value={url}
            onChangeText={(v) => { setUrl(v); prefs.apiBaseUrl = v; }}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={API_BASE_URL}
            placeholderTextColor={colors.textoDesab}
            style={s.input}
          />
          <Text style={s.ajuda}>Dispositivo · {prefs.getDeviceId()}</Text>

          <Text style={[s.campoLabel, { marginTop: spacing.md }]}>Código do formulário</Text>
          <TextInput
            value={formCodigo}
            onChangeText={(v) => { setFormCodigo(v); prefs.formularioCodigo = v.trim(); }}
            autoCapitalize="none"
            autoCorrect={false}
            style={s.input}
          />
          <Text style={s.ajuda}>
            Versão cacheada · {prefs.formularioVersao || '—'}
          </Text>

          <Pressable
            onPress={testarApi}
            disabled={carregando}
            style={({ pressed }) => [s.testarBtn, pressed && { opacity: 0.9 }]}
          >
            <Ionicons name="pulse-outline" size={16} color={colors.primaria} />
            <Text style={s.testarTexto}>
              {carregando ? 'Testando…' : 'Testar conexão'}
            </Text>
          </Pressable>
        </View>

        <Text style={s.versaoApp}>PDS Coleta · funciona offline</Text>
        <FaixaInstitucional />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.fundo,
  },
  scroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  perfilCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.superficie,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    padding: spacing.md,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primariaSuave,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 15,
    color: colors.primaria,
  },
  perfilTexto: {
    flex: 1,
    minWidth: 0,
  },
  perfilNome: {
    fontFamily: fonts.uiSemi,
    fontSize: 14,
    color: colors.texto,
  },
  perfilEmail: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.textoMudo,
    marginTop: 1,
  },
  sairBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
  },
  sairTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.perigo,
  },
  secao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  secaoIcone: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  secaoTitulo: {
    fontFamily: fonts.uiSemi,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.textoMudo,
  },
  card: {
    backgroundColor: colors.superficie,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    overflow: 'hidden',
  },
  toggleLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minHeight: 52,
  },
  toggleTexto: {
    flex: 1,
    minWidth: 0,
  },
  toggleTitulo: {
    fontFamily: fonts.uiMedium,
    fontSize: 14,
    color: colors.texto,
  },
  toggleDesc: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.textoMudo,
    marginTop: 1,
    lineHeight: 16,
  },
  divisor: {
    height: 1,
    backgroundColor: colors.bordaSutil,
  },
  stats: {
    flexDirection: 'row',
    paddingVertical: spacing.md,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
  },
  statValor: {
    fontFamily: fonts.uiSemi,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: colors.texto,
  },
  statLabel: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.textoMudo,
    marginTop: 2,
  },
  statDiv: {
    width: 1,
    backgroundColor: colors.bordaSutil,
    marginVertical: 2,
  },
  linhaAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: touch.comfortable + 4,
  },
  linhaIcone: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.primariaSuave,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linhaIconePerigo: {
    backgroundColor: colors.perigoSuave,
  },
  linhaTitulo: {
    flex: 1,
    fontFamily: fonts.uiMedium,
    fontSize: 14,
    color: colors.texto,
  },
  campoLabel: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.textoSec,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    marginBottom: 6,
  },
  input: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderBottomColor: colors.borda,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.texto,
    minHeight: touch.min,
    ...SEM_CONTORNO_WEB,
  },
  ajuda: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.textoMudo,
    marginHorizontal: spacing.md,
    marginTop: 4,
  },
  testarBtn: {
    margin: spacing.md,
    minHeight: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primariaBorda,
    backgroundColor: colors.superficie,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  testarTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 13,
    color: colors.primaria,
  },
  versaoApp: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.textoMudo,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});
