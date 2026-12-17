import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { obterSchema } from '@/services/formCatalog';
import type { SchemaFormulario } from '@/services/formTypes';
import { formatarResposta, perguntasEmOrdem, respondida, separarNomeFormulario } from '@/services/respostaTexto';
import { Botao, Card, Selo, BarraApp, IconeBotao } from '@/components/ui';
import { colors, fonts, spacing, type } from '@/theme';
import { propriedadesCollection } from '@/db';
import type Propriedade from '@/db/models/Propriedade';
import type Anexo from '@/db/models/Anexo';
import { exportarRelatorio } from '@/services/pdfExport';
import { formatarCoordenada } from '@/services/location';

const Linha = ({ label, valor }: { label: string; valor?: string | number | null }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.bordaSutil }}>
    <Text style={[type.caption, { flex: 1, color: colors.textoMudo }]}>{label}</Text>
    <Text style={[type.body, { flex: 1.4, textAlign: 'right', fontFamily: fonts.uiMedium }]}>{valor ?? '—'}</Text>
  </View>
);

/** Pergunta em cima, resposta embaixo: cabe enunciados longos sem cortar. */
const Resposta = ({ pergunta, resposta, ultima }: { pergunta: string; resposta: string; ultima?: boolean }) => (
  <View style={{ paddingVertical: 10, borderBottomWidth: ultima ? 0 : 1, borderBottomColor: colors.bordaSutil }}>
    <Text style={{ fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: colors.textoMudo }}>{pergunta}</Text>
    <Text style={{ fontFamily: fonts.uiMedium, fontSize: 14, lineHeight: 20, color: resposta === '—' ? colors.textoDesab : colors.texto, marginTop: 3 }}>{resposta}</Text>
  </View>
);

function formatarValor(v: unknown): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (Array.isArray(v)) return v.join(', ') || '—';
  if (typeof v === 'object' && v !== null && 'latitude' in (v as any)) {
    const g = v as { latitude: number; longitude: number };
    return formatarCoordenada(g.latitude, g.longitude);
  }
  return String(v);
}

export default function PropriedadeDetalheScreen({ route, navigation }: any) {
  const { propriedadeId } = route.params;
  const [prop, setProp] = useState<Propriedade | null>(null);
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [schema, setSchema] = useState<SchemaFormulario | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  useEffect(() => {
    if (!prop?.formularioCodigo) return;
    let vivo = true;
    obterSchema(prop.formularioCodigo).then((sch) => { if (vivo) setSchema(sch ?? null); }).catch(() => {});
    return () => { vivo = false; };
  }, [prop?.formularioCodigo]);

  useEffect(() => {
    let subProp: { unsubscribe: () => void } | undefined;
    let subAnexos: { unsubscribe: () => void } | undefined;
    propriedadesCollection.find(propriedadeId).then((p) => {
      subProp = p.observe().subscribe(setProp);
      subAnexos = p.anexosAtivos.observe().subscribe(setAnexos);
    });
    return () => {
      subProp?.unsubscribe();
      subAnexos?.unsubscribe();
    };
  }, [propriedadeId]);

  const voltar = () => navigation.goBack();
  const gerarPdf = async () => {
    if (!prop || gerandoPdf) return;
    setGerandoPdf(true);
    try { await exportarRelatorio(prop, anexos); }
    catch (e: any) { Alert.alert('Relatório em PDF', e?.message ?? 'Não foi possível gerar o PDF.'); }
    finally { setGerandoPdf(false); }
  };
  if (!prop) return <View style={{ flex: 1, backgroundColor: colors.fundo }}><BarraApp titulo="Coleta" onVoltar={voltar} /></View>;

  const entradas = Object.entries(prop.payload);
  const nomeForm = schema ? separarNomeFormulario(schema.nome || schema.codigo) : null;
  const secoes = schema
    ? perguntasEmOrdem(schema)
        .map((sec) => ({ ...sec, perguntas: sec.perguntas.filter((p) => respondida(prop.payload[p.codigo])) }))
        .filter((sec) => sec.perguntas.length > 0)
    : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.fundo }} edges={['bottom']}>
      <BarraApp
        titulo={nomeForm?.sigla ? `${nomeForm.sigla} · Coleta` : 'Coleta'}
        subtitulo={nomeForm?.titulo}
        onVoltar={voltar}
        acoes={<IconeBotao icone="document-text-outline" rotulo="Exportar PDF" onPress={gerarPdf} desabilitado={gerandoPdf} />}
      />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <Text style={type.title}>{prop.tituloLista}</Text>
        <Text style={[type.caption, { marginTop: spacing.xs }]}>
          {prop.formularioCodigo ? `${prop.formularioCodigo} · v${prop.formularioVersao || '—'}` : 'Coleta'}
        </Text>
        <View style={{ marginTop: spacing.sm, marginBottom: spacing.md }}>
          <Selo status={prop.status === 'rascunho' ? 'rascunho' : prop.estadoSync} />
        </View>

        {secoes.length > 0 ? (
          secoes.map((sec) => (
            <View key={sec.titulo} style={{ marginBottom: spacing.md }}>
              <Text style={[type.overline, { marginBottom: spacing.xs }]}>{sec.titulo}</Text>
              <Card style={{ paddingVertical: 0 }}>
                {sec.perguntas.map((p, i) => (
                  <Resposta
                    key={p.codigo}
                    pergunta={p.rotulo}
                    resposta={formatarResposta(p, prop.payload[p.codigo])}
                    ultima={i === sec.perguntas.length - 1}
                  />
                ))}
              </Card>
            </View>
          ))
        ) : null}

        <Card style={{ paddingVertical: 0 }}>
          {secoes.length > 0 ? null : entradas.length > 0 ? (
            entradas.map(([k, v]) => <Linha key={k} label={k} valor={formatarValor(v)} />)
          ) : (
            <>
              <Linha label="Proprietário" valor={prop.proprietarioNome} />
              <Linha label="Município" valor={prop.municipio ? `${prop.municipio}/${prop.uf}` : null} />
              <Linha label="Coordenadas" valor={prop.temGps ? formatarCoordenada(prop.latitude!, prop.longitude!) : null} />
            </>
          )}
          <Linha label="Anexos" valor={anexos.length} />
        </Card>

        <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
          <Botao titulo="Editar coleta" onPress={() => navigation.navigate('Formulario', {
            propriedadeId,
            formularioCodigo: prop.formularioCodigo,
          })} />
          <Botao titulo={`Anexos (${anexos.length})`} variante="secundario"
            onPress={() => navigation.navigate('Anexos', { propriedadeId, nomePropriedade: prop.tituloLista })} />
          <Botao titulo="Exportar formulário em PDF" variante="secundario" onPress={gerarPdf} carregando={gerandoPdf} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
