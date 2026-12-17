import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, Alert, Modal, Pressable, TextInput,
  StyleSheet, ActivityIndicator, Platform, KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BarraApp, Botao, Card, Grupo, Vazio, FaixaConexao } from '@/components/ui';
import { StatusBar } from 'expo-status-bar';
import { colors, fonts, radius, spacing, touch, type, SEM_CONTORNO_WEB } from '@/theme';
import { observarPendentes, limparFilaInteira } from '@/services/sync/queue';
import { useSyncStore } from '@/store/useSyncStore';
import { prefs } from '@/storage/prefs';
import { api } from '@/services/api';
import type FilaSync from '@/db/models/FilaSync';

const rotuloOperacao = (f: FilaSync) => {
  const ent = f.entidade === 'propriedade' ? 'Propriedade' : 'Anexo';
  const op = { create: 'cadastro', update: 'atualização', delete: 'exclusão', upload: 'envio de arquivo' }[f.operacao];
  return `${ent} · ${op}`;
};

export default function FilaSyncScreen() {
  const [jobs, setJobs] = useState<FilaSync[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [limpando, setLimpando] = useState(false);
  const { online, rodando, ultimaSync, processados, falhas, sincronizarAgora, tentarNovamente } = useSyncStore();

  useEffect(() => {
    const sub = observarPendentes().observe().subscribe(setJobs);
    return () => sub.unsubscribe();
  }, []);

  const comErro = jobs.filter((j) => j.status === 'erro');
  const cpf = prefs.usuarioCpf;

  const retry = async () => {
    if (!online) return Alert.alert('Sem conexão', 'Conecte-se a uma rede para reenviar os itens da fila.');
    const n = await tentarNovamente();
    Alert.alert('Reenvio', `${n} ${n === 1 ? 'item recolocado' : 'itens recolocados'} na fila.`);
  };

  const abrirLimpar = () => {
    if (jobs.length === 0) return;
    setSenha('');
    setMostrarSenha(false);
    setModalAberto(true);
  };

  const confirmarLimpeza = async () => {
    if (!senha.trim()) {
      return Alert.alert('Senha', 'Informe a senha da sua conta para limpar a fila.');
    }
    if (!cpf) {
      return Alert.alert('Conta', 'Não há CPF da sessão. Faça login novamente.');
    }

    setLimpando(true);
    try {
      if (!online) {
        throw new Error('Precisa de internet para confirmar a senha com o servidor.');
      }
      await api.login(cpf, senha);
      const n = await limparFilaInteira();
      setModalAberto(false);
      setSenha('');
      Alert.alert('Fila limpa', `${n} ${n === 1 ? 'item removido' : 'itens removidos'} da fila local.`);
    } catch (e: any) {
      const msg = e?.message ?? 'Não foi possível confirmar.';
      const senhaErrada = /senha|credencial|401|unauthorized|inválid/i.test(msg);
      Alert.alert(
        senhaErrada ? 'Senha incorreta' : 'Não foi possível limpar',
        senhaErrada ? 'Verifique a senha e tente de novo.' : msg,
      );
    } finally {
      setLimpando(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.fundo }}>
      <StatusBar style="dark" />
      <BarraApp
        marca
        titulo="Fila de envio"
        subtitulo={
          (ultimaSync ? `Último envio: ${new Date(ultimaSync).toLocaleString('pt-BR')}` : 'Nenhum envio ainda')
          + (processados || falhas ? ` · ${processados} enviados, ${falhas} com falha` : '')
        }
      />
      <FaixaConexao online={online} rodando={rodando} pendentes={jobs.length} />

      <FlatList
        data={jobs}
        keyExtractor={(j) => j.id}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 }}
        ListHeaderComponent={jobs.length ? <Grupo titulo={`${jobs.length} ${jobs.length === 1 ? 'item pendente' : 'itens pendentes'}`} /> : undefined}
        renderItem={({ item }) => (
          <Card style={{ marginBottom: 6, borderLeftWidth: 3, borderLeftColor: item.status === 'erro' ? colors.perigo : colors.sol }}>
            <Text style={type.bodyStrong}>{rotuloOperacao(item)}</Text>
            <Text style={[type.mono, { marginTop: 2 }]}>{item.registroId.slice(0, 8).toUpperCase()}</Text>
            {item.status === 'erro' ? (
              <Text style={[type.caption, { color: colors.terra, marginTop: spacing.xs }]}>
                {item.ultimoErro} · tentativa {item.tentativas} de 5
              </Text>
            ) : (
              <Text style={[type.caption, { marginTop: spacing.xs }]}>
                Aguardando conexão desde {item.createdAt.toLocaleString('pt-BR')}
              </Text>
            )}
          </Card>
        )}
        ListEmptyComponent={
          <Vazio icone="checkmark-done-outline" titulo="Fila vazia" descricao="Todos os registros já foram enviados. Nada pendente neste aparelho." />
        }
      />

      <View style={{ padding: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.bordaSutil, backgroundColor: colors.superficie }}>
        {comErro.length ? (
          <Botao titulo={`Tentar de novo (${comErro.length})`} variante="secundario" onPress={retry} />
        ) : null}
        <Botao
          titulo={rodando ? 'Enviando…' : 'Enviar agora'}
          onPress={sincronizarAgora}
          carregando={rodando}
          desabilitado={!online || jobs.length === 0}
        />
        {jobs.length > 0 ? (
          <Botao
            titulo="Limpar fila"
            variante="fantasma"
            onPress={abrirLimpar}
            desabilitado={rodando || limpando}
          />
        ) : null}
      </View>

      <Modal
        visible={modalAberto}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!limpando) setModalAberto(false); }}
      >
        <KeyboardAvoidingView
          style={s.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !limpando && setModalAberto(false)} />
          <View style={s.modalCard}>
            <View style={s.modalIcone}>
              <Ionicons name="lock-closed" size={18} color={colors.perigo} />
            </View>
            <Text style={s.modalTitulo}>Limpar fila</Text>
            <Text style={s.modalDesc}>
              Isso remove {jobs.length} {jobs.length === 1 ? 'item pendente' : 'itens pendentes'} deste aparelho.
              Confirme com a senha da conta{cpf ? ` (${cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')})` : ''}.
            </Text>

            <Text style={s.campoLabel}>Senha</Text>
            <View style={s.campoShell}>
              <TextInput
                value={senha}
                onChangeText={setSenha}
                secureTextEntry={!mostrarSenha}
                placeholder="Digite sua senha"
                placeholderTextColor={colors.textoDesab}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="password"
                editable={!limpando}
                onSubmitEditing={confirmarLimpeza}
                style={s.campoInput}
              />
              <Pressable onPress={() => setMostrarSenha((v) => !v)} hitSlop={8}>
                <Text style={s.olho}>{mostrarSenha ? 'Ocultar' : 'Ver'}</Text>
              </Pressable>
            </View>

            <View style={s.modalAcoes}>
              <Pressable
                onPress={() => setModalAberto(false)}
                disabled={limpando}
                style={({ pressed }) => [s.btnCancelar, pressed && { opacity: 0.85 }]}
              >
                <Text style={s.btnCancelarTexto}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={confirmarLimpeza}
                disabled={limpando}
                style={({ pressed }) => [s.btnConfirmar, pressed && { opacity: 0.9 }]}
              >
                {limpando ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={s.btnConfirmarTexto}>Confirmar limpeza</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(36,48,71,0.45)',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    backgroundColor: colors.superficie,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  modalIcone: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.perigoSuave,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  modalTitulo: {
    fontFamily: fonts.uiSemi,
    fontSize: 17,
    color: colors.texto,
  },
  modalDesc: {
    fontFamily: fonts.ui,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textoSec,
    marginTop: 6,
    marginBottom: spacing.lg,
  },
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
    marginBottom: spacing.lg,
  },
  campoInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.texto,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    ...SEM_CONTORNO_WEB,
  },
  olho: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.primaria,
  },
  modalAcoes: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  btnCancelar: {
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCancelarTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 13,
    color: colors.texto,
  },
  btnConfirmar: {
    minHeight: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    backgroundColor: colors.perigo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnConfirmarTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 13,
    color: '#ffffff',
  },
});
