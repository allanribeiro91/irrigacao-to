import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, KeyboardAvoidingView, Platform,
  Alert, BackHandler, ActivityIndicator, StyleSheet, Pressable, Modal, SectionList,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Botao, BarraApp, IconeBotao } from '@/components/ui';
import { ProgressoCampo } from '@/components/ProgressoCampo';
import { PerguntaField, validarPergunta, validarSecao } from '@/components/PerguntaField';
import { colors, fonts, radius, spacing, touch, type } from '@/theme';
import { respondida, separarNomeFormulario } from '@/services/respostaTexto';
import { useFormStore } from '@/store/useFormStore';
import { criarRascunho, finalizar } from '@/services/propriedadeRepo';
import { propriedadesCollection } from '@/db';
import { obterSchema, valoresPadrao } from '@/services/formCatalog';
import {
  autoAvancaAposResposta,
  idxInicialPasso,
  montarPassos,
} from '@/services/formFlow';
import type { SchemaFormulario } from '@/services/formTypes';
import { prefs } from '@/storage/prefs';

export default function PropriedadeFormScreen({ navigation, route }: any) {
  const propriedadeIdParam: string | undefined = route.params?.propriedadeId;
  const codigoParam: string | undefined = route.params?.formularioCodigo;
  const {
    propriedadeId, etapa, payload, salvando, salvoEm,
    abrir, setValor, irPara, fechar, formularioCodigo, formularioVersao,
  } = useFormStore();

  const [schema, setSchema] = useState<SchemaFormulario | null>(null);
  const [erro, setErro] = useState<string | undefined>();
  const [pronto, setPronto] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [indiceAberto, setIndiceAberto] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        if (propriedadeIdParam) {
          const p = await propriedadesCollection.find(propriedadeIdParam);
          const codigo = p.formularioCodigo || codigoParam || prefs.formularioCodigo;
          const sch = await obterSchema(codigo);
          if (!vivo) return;
          if (!sch) {
            setFalha(`Schema do formulário "${codigo}" não encontrado. Sincronize o catálogo em Ajustes (login).`);
            setPronto(true);
            return;
          }
          setSchema(sch);
          const dados = Object.keys(p.payload).length ? p.payload : valoresPadrao(sch);
          abrir({
            id: p.id,
            payload: dados,
            etapa: idxInicialPasso(sch, dados, p.etapaAtual ?? 0),
            formularioCodigo: sch.codigo,
            formularioVersao: p.formularioVersao || sch.versao,
          });
        } else {
          const codigo = codigoParam || prefs.formularioCodigo;
          const sch = await obterSchema(codigo);
          if (!vivo) return;
          if (!sch) {
            setFalha(`Nenhum schema local para "${codigo}". Faça login em Ajustes para baixar o catálogo.`);
            setPronto(true);
            return;
          }
          setSchema(sch);
          const inicial = valoresPadrao(sch);
          const novo = await criarRascunho({
            formularioCodigo: sch.codigo,
            formularioVersao: sch.versao,
            payloadInicial: inicial,
          });
          if (!vivo) return;
          abrir({
            id: novo.id,
            payload: inicial,
            etapa: 0,
            formularioCodigo: sch.codigo,
            formularioVersao: sch.versao,
          });
        }
      } catch (e: any) {
        if (vivo) setFalha(e?.message ?? 'Falha ao abrir formulário');
      } finally {
        if (vivo) setPronto(true);
      }
    })();
    return () => {
      vivo = false;
      fechar();
      if (autoTimer.current) clearTimeout(autoTimer.current);
    };
  }, [propriedadeIdParam, codigoParam]);

  const passos = useMemo(
    () => (schema ? montarPassos(schema, payload) : []),
    [schema, payload],
  );

  useEffect(() => {
    if (!passos.length) return;
    if (etapa >= passos.length) irPara(passos.length - 1);
  }, [passos.length, etapa]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (etapa > 0) { irPara(etapa - 1); setErro(undefined); return true; }
      return false;
    });
    return () => sub.remove();
  }, [etapa]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [etapa]);

  const passo = passos[Math.min(etapa, Math.max(0, passos.length - 1))];
  const ultima = etapa >= passos.length - 1;

  const atualizar = (codigo: string, valor: unknown) => {
    setValor(codigo, valor);
    setErro(undefined);
  };

  const concluir = async () => {
    if (!schema) return;
    for (let i = 0; i < (schema.schema.secoes?.length ?? 0); i++) {
      const secao = schema.schema.secoes[i];
      const falhas = validarSecao(secao, schema.schema.condicoes, payload);
      if (Object.keys(falhas).length > 0) {
        const idx = passos.findIndex((p) => falhas[p.pergunta.codigo]);
        if (idx >= 0) {
          irPara(idx);
          setErro(falhas[passos[idx].pergunta.codigo]);
        }
        return Alert.alert('Faltam dados', 'Revise as respostas destacadas.');
      }
    }

    await finalizar(propriedadeId!, {
      payload,
      etapaAtual: etapa,
      formularioCodigo: formularioCodigo || schema.codigo,
      formularioVersao: formularioVersao || schema.versao,
    });
    const titulo = (payload.nome || payload.nome_propriedade || schema.nome || 'Coleta') as string;
    navigation.replace('Anexos', { propriedadeId, nomePropriedade: String(titulo) });
  };

  const avancar = async () => {
    if (!schema || !passo) return;
    const msg = validarPergunta(passo.pergunta, schema.schema.condicoes, payload);
    if (msg) {
      setErro(msg);
      return;
    }
    if (!ultima) {
      setErro(undefined);
      return irPara(etapa + 1);
    }
    await concluir();
  };

  const pular = () => {
    if (!passo || passo.pergunta.obrigatorio) return;
    setErro(undefined);
    if (!ultima) irPara(etapa + 1);
    else concluir();
  };

  const respostaRapida = () => {
    if (!passo || !autoAvancaAposResposta(passo.pergunta.tipo)) return;
    if (autoTimer.current) clearTimeout(autoTimer.current);
    autoTimer.current = setTimeout(() => {
      const atual = useFormStore.getState().payload;
      const msg = schema
        ? validarPergunta(passo.pergunta, schema.schema.condicoes, atual)
        : 'Campo obrigatório.';
      if (msg) { setErro(msg); return; }
      const idx = useFormStore.getState().etapa;
      const fila = schema ? montarPassos(schema, atual) : [];
      if (idx >= fila.length - 1) concluir();
      else {
        setErro(undefined);
        irPara(idx + 1);
      }
    }, 280);
  };

  // Índice: perguntas visíveis agrupadas por seção, com o número do passo.
  const grupos = useMemoIndice(passos);

  const { sigla, titulo: nomeForm } = separarNomeFormulario(schema?.nome || schema?.codigo || '');
  const tituloBarra = `${sigla ?? 'Coleta'} · ${propriedadeIdParam ? 'Editar coleta' : 'Nova coleta'}`;
  const sair = () => navigation.goBack();

  if (!pronto) {
    return (
      <View style={s.root}>
        <BarraApp titulo={tituloBarra} onVoltar={sair} />
        <View style={s.loading}>
          <ActivityIndicator color={colors.primaria} />
          <Text style={s.loadingTexto}>Abrindo formulário…</Text>
        </View>
      </View>
    );
  }

  if (falha || !schema || !passo) {
    return (
      <View style={s.root}>
        <BarraApp titulo={tituloBarra} onVoltar={sair} />
        <View style={s.falha}>
          <Text style={type.title}>Formulário indisponível</Text>
          <Text style={[type.body, { marginTop: spacing.md }]}>{falha || 'Sem perguntas visíveis.'}</Text>
          <View style={{ marginTop: spacing.lg }}>
            <Botao titulo="Voltar" onPress={sair} />
          </View>
        </View>
      </View>
    );
  }

  const opcional = !passo.pergunta.obrigatorio;
  const secoesOrdenadas = [...(schema.schema.secoes ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const totalSecoes = secoesOrdenadas.length;
  const respondidas = passos.filter((p) => respondida(payload[p.pergunta.codigo])).length;

  return (
    <View style={s.root}>
      <BarraApp
        titulo={tituloBarra}
        subtitulo={nomeForm}
        onVoltar={sair}
        acoes={<IconeBotao icone="list" rotulo="Ver todas as perguntas" onPress={() => setIndiceAberto(true)} />}
      />

      <ProgressoCampo
        atual={etapa}
        total={passos.length}
        secao={passo.secaoTitulo}
        secaoNumero={passo.secaoIdx + 1}
        totalSecoes={totalSecoes}
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.cartao}>
            <View style={s.cartaoTopo}>
              <Text style={s.numero}>Pergunta {etapa + 1}</Text>
              <View style={[s.chip, opcional ? s.chipOpc : s.chipObrig]}>
                <Text style={[s.chipTexto, !opcional && { color: colors.perigo }]}>
                  {opcional ? 'Opcional' : 'Obrigatória'}
                </Text>
              </View>
            </View>

            <Text style={s.pergunta} accessibilityRole="header">
              {passo.pergunta.rotulo}
              {passo.pergunta.unidade && !passo.pergunta.rotulo.includes(`(${passo.pergunta.unidade})`)
                ? <Text style={s.unidade}>{`  (${passo.pergunta.unidade})`}</Text>
                : null}
            </Text>

            {passo.pergunta.ajuda || passo.pergunta.descricao ? (
              <View style={s.ajudaCaixa}>
                <Ionicons name="information-circle-outline" size={16} color={colors.textoSec} />
                <Text style={s.ajuda}>{passo.pergunta.ajuda || passo.pergunta.descricao}</Text>
              </View>
            ) : null}

            <View style={s.campo}>
              <PerguntaField
                key={passo.pergunta.codigo}
                pergunta={passo.pergunta}
                valor={payload[passo.pergunta.codigo]}
                dados={payload}
                propriedadeId={propriedadeId}
                erro={erro}
                compacto
                onRespostaRapida={respostaRapida}
                onChange={(v) => atualizar(passo.pergunta.codigo, v)}
              />
            </View>
          </View>
        </ScrollView>

        <View style={[s.rodape, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
          <View style={s.rodapeInfo}>
            <Ionicons
              name={salvando ? 'sync-outline' : 'checkmark-circle-outline'}
              size={14}
              color={salvando ? colors.textoMudo : colors.sucesso}
            />
            <Text style={s.autoSave}>
              {salvando ? 'Salvando no aparelho…' : 'Rascunho salvo no aparelho'}
            </Text>
            <Text style={s.respondidas}>{respondidas} de {passos.length} respondidas</Text>
          </View>

          <View style={s.acoes}>
            <Pressable
              onPress={() => { setErro(undefined); irPara(etapa - 1); }}
              disabled={etapa === 0}
              style={({ pressed }) => [s.btnSec, etapa === 0 && { opacity: 0.4 }, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel="Pergunta anterior"
            >
              <Ionicons name="chevron-back" size={20} color={colors.texto} />
            </Pressable>

            {opcional ? (
              <Pressable
                onPress={pular}
                style={({ pressed }) => [s.btnPular, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Pular pergunta"
              >
                <Text style={s.btnPularTexto}>Pular</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={avancar}
              style={({ pressed }) => [s.btnPrim, ultima && s.btnConcluir, pressed && { opacity: 0.9 }]}
              accessibilityRole="button"
              accessibilityLabel={ultima ? 'Concluir coleta' : 'Próxima pergunta'}
            >
              <Text style={s.btnPrimTexto}>{ultima ? 'Concluir coleta' : 'Próxima'}</Text>
              <Ionicons name={ultima ? 'checkmark' : 'chevron-forward'} size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Modal visible={indiceAberto} animationType="slide" onRequestClose={() => setIndiceAberto(false)}>
        <View style={s.root}>
          <BarraApp
            titulo="Perguntas"
            subtitulo={`${respondidas} de ${passos.length} respondidas`}
            acoes={<IconeBotao icone="close" rotulo="Fechar" onPress={() => setIndiceAberto(false)} />}
          />
          <SectionList
            sections={grupos}
            keyExtractor={(item) => item.passo.pergunta.codigo}
            stickySectionHeadersEnabled
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg }}
            renderSectionHeader={({ section }) => (
              <View style={s.indiceSecao}>
                <Text style={s.indiceSecaoTexto} numberOfLines={2}>{section.title}</Text>
              </View>
            )}
            renderItem={({ item }) => {
              const feita = respondida(payload[item.passo.pergunta.codigo]);
              const atual = item.indice === etapa;
              return (
                <Pressable
                  onPress={() => { setErro(undefined); irPara(item.indice); setIndiceAberto(false); }}
                  style={({ pressed }) => [s.indiceLinha, atual && s.indiceLinhaAtual, pressed && { backgroundColor: colors.fundoProfundo }]}
                  accessibilityRole="button"
                >
                  <Text style={[s.indiceNumero, atual && { color: colors.primaria }]}>{item.indice + 1}</Text>
                  <Text style={[s.indiceTexto, atual && { color: colors.primaria, fontFamily: fonts.uiSemi }]} numberOfLines={2}>
                    {item.passo.pergunta.rotulo}
                  </Text>
                  {feita ? (
                    <Ionicons name="checkmark-circle" size={18} color={colors.sucesso} />
                  ) : item.passo.pergunta.obrigatorio ? (
                    <View style={s.pendente} />
                  ) : (
                    <View style={{ width: 18 }} />
                  )}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

function useMemoIndice(passos: ReturnType<typeof montarPassos>) {
  return useMemo(() => {
    const grupos: Array<{ title: string; data: Array<{ passo: (typeof passos)[number]; indice: number }> }> = [];
    passos.forEach((passo, indice) => {
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.title === passo.secaoTitulo) ultimo.data.push({ passo, indice });
      else grupos.push({ title: passo.secaoTitulo, data: [{ passo, indice }] });
    });
    return grupos;
  }, [passos]);
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.fundo },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  loadingTexto: { fontFamily: fonts.ui, fontSize: 13, color: colors.textoMudo },
  falha: { flex: 1, padding: spacing.lg },

  scroll: { padding: spacing.lg, paddingBottom: spacing.xl, flexGrow: 1 },
  cartao: {
    backgroundColor: colors.superficie,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    padding: spacing.lg,
    shadowColor: '#0B1B4D',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  cartaoTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  numero: { fontFamily: fonts.uiSemi, fontSize: 11, letterSpacing: 0.6, color: colors.textoMudo, textTransform: 'uppercase' },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  chipObrig: { backgroundColor: colors.perigoSuave },
  chipOpc: { backgroundColor: colors.fundoProfundo },
  chipTexto: { fontFamily: fonts.uiSemi, fontSize: 11, color: colors.textoSec },
  pergunta: { fontFamily: fonts.uiSemi, fontSize: 19, lineHeight: 26, color: colors.texto },
  unidade: { fontFamily: fonts.ui, fontSize: 15, color: colors.textoMudo },
  ajudaCaixa: {
    flexDirection: 'row',
    gap: 8,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 8,
    backgroundColor: colors.fundoProfundo,
  },
  ajuda: { flex: 1, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19, color: colors.textoSec },
  campo: { marginTop: spacing.lg },

  rodape: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.bordaSutil,
    backgroundColor: colors.superficie,
    gap: spacing.sm,
  },
  rodapeInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  autoSave: { flex: 1, fontFamily: fonts.ui, fontSize: 11, color: colors.textoMudo },
  respondidas: { fontFamily: fonts.uiMedium, fontSize: 11, color: colors.textoSec },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  btnSec: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPular: {
    height: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPularTexto: { fontFamily: fonts.uiSemi, fontSize: 14, color: colors.texto },
  btnPrim: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.primaria,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnConcluir: { backgroundColor: colors.sucesso },
  btnPrimTexto: { fontFamily: fonts.uiSemi, fontSize: 15, color: '#FFFFFF' },

  indiceSecao: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.fundoProfundo,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
  indiceSecaoTexto: { fontFamily: fonts.uiSemi, fontSize: 11, letterSpacing: 0.5, color: colors.textoSec, textTransform: 'uppercase' },
  indiceLinha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    backgroundColor: colors.superficie,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.bordaSutil,
  },
  indiceLinhaAtual: { backgroundColor: colors.primariaSuave },
  indiceNumero: { width: 26, fontFamily: fonts.uiSemi, fontSize: 12, color: colors.textoMudo, textAlign: 'right' },
  indiceTexto: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 19, color: colors.texto },
  pendente: { width: 10, height: 10, marginHorizontal: 4, borderRadius: 5, borderWidth: 1.5, borderColor: colors.borda },
});
