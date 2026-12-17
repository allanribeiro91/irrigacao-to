import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, KeyboardAvoidingView, Platform,
  Alert, BackHandler, ActivityIndicator, StyleSheet, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Botao } from '@/components/ui';
import { ProgressoCampo } from '@/components/ProgressoCampo';
import { PerguntaField, validarPergunta, validarSecao } from '@/components/PerguntaField';
import { colors, fonts, radius, spacing, touch, type } from '@/theme';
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
          navigation.setOptions({
            title: `${(sch.nome || '').match(/^\s*([A-Z]\d+(?:\.\d+)*)/)?.[1] ?? 'Coleta'} · ${propriedadeIdParam ? 'Editar coleta' : 'Nova coleta'}`,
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

  if (!pronto) {
    return (
      <View style={s.loading}>
        <ActivityIndicator color={colors.primaria} />
      </View>
    );
  }

  if (falha || !schema || !passo) {
    return (
      <SafeAreaView style={s.falha} edges={['bottom']}>
        <Text style={type.title}>Formulário indisponível</Text>
        <Text style={[type.body, { marginTop: spacing.md }]}>{falha || 'Sem perguntas visíveis.'}</Text>
        <View style={{ marginTop: spacing.lg }}>
          <Botao titulo="Voltar" onPress={() => navigation.goBack()} />
        </View>
      </SafeAreaView>
    );
  }

  const opcional = !passo.pergunta.obrigatorio;

  return (
    <SafeAreaView style={s.root} edges={['bottom']}>
      <ProgressoCampo
        atual={etapa}
        total={passos.length}
        secao={passo.secaoTitulo}
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.perguntaHero}>
            <View style={s.chips}>
              <Text style={s.formNome} numberOfLines={1}>
                {schema.nome || schema.codigo}
              </Text>
              <View style={[s.chipReq, passo.pergunta.obrigatorio ? s.chipObrig : s.chipOpc]}>
                <Text style={s.chipReqTexto}>
                  {passo.pergunta.obrigatorio ? 'Obrigatório *' : 'Opcional'}
                </Text>
              </View>
            </View>

            <Text style={s.pergunta}>
              {passo.pergunta.rotulo}
            </Text>

            {passo.pergunta.ajuda || passo.pergunta.descricao ? (
              <Text style={s.ajuda}>
                {passo.pergunta.ajuda || passo.pergunta.descricao}
              </Text>
            ) : null}
          </View>

          <View style={s.campoPainel}>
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
        </ScrollView>

        <View style={s.rodape}>
          <Text style={s.autoSave}>
            {salvando ? 'Salvando no aparelho…' : salvoEm ? 'Rascunho salvo' : 'Salva automaticamente'}
          </Text>

          <View style={s.acoes}>
            {etapa > 0 ? (
              <Pressable
                onPress={() => { setErro(undefined); irPara(etapa - 1); }}
                style={({ pressed }) => [s.btnSec, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel="Voltar"
              >
                <Ionicons name="chevron-back" size={18} color={colors.texto} />
              </Pressable>
            ) : null}

            {opcional ? (
              <Pressable
                onPress={pular}
                style={({ pressed }) => [s.btnPular, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel="Pular"
              >
                <Text style={s.btnPularTexto}>Pular</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={avancar}
              style={({ pressed }) => [s.btnPrim, pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] }]}
              accessibilityRole="button"
              accessibilityLabel={ultima ? 'Salvar registro' : 'Continuar'}
            >
              <Text style={s.btnPrimTexto}>{ultima ? 'Salvar registro' : 'Continuar'}</Text>
              <Ionicons name={ultima ? 'checkmark' : 'chevron-forward'} size={16} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: colors.fundo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  falha: {
    flex: 1,
    backgroundColor: colors.fundo,
    padding: spacing.lg,
  },
  root: {
    flex: 1,
    backgroundColor: colors.fundo,
  },
  scroll: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  perguntaHero: {
    marginBottom: spacing.md,
  },
  chips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  formNome: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.textoMudo,
  },
  chipReq: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  chipObrig: {
    backgroundColor: colors.perigoSuave,
  },
  chipOpc: {
    backgroundColor: colors.fundoProfundo,
  },
  chipReqTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 11,
    color: colors.textoSec,
  },
  pergunta: {
    fontFamily: fonts.uiSemi,
    fontSize: 18,
    lineHeight: 24,
    color: colors.texto,
  },
  ajuda: {
    fontFamily: fonts.ui,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textoSec,
    marginTop: 6,
  },
  campoPainel: {
    paddingTop: spacing.xs,
  },
  rodape: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.bordaSutil,
    backgroundColor: colors.superficie,
    gap: 6,
  },
  autoSave: {
    fontFamily: fonts.ui,
    fontSize: 11,
    textAlign: 'center',
    color: colors.textoMudo,
  },
  acoes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  btnSec: {
    width: touch.comfortable,
    height: touch.comfortable,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPular: {
    height: touch.comfortable,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPularTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 14,
    color: colors.texto,
  },
  btnPrim: {
    flex: 1,
    height: touch.comfortable,
    borderRadius: radius.sm,
    backgroundColor: colors.primaria,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.lg,
  },
  btnPrimTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
