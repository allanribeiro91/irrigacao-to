import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Botao, Card, Selo } from '@/components/ui';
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

  if (!prop) return <View style={{ flex: 1, backgroundColor: colors.fundo }} />;

  const entradas = Object.entries(prop.payload);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.fundo }} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <Text style={type.title}>{prop.tituloLista}</Text>
        <Text style={[type.caption, { marginTop: spacing.xs }]}>
          {prop.formularioCodigo ? `${prop.formularioCodigo} · v${prop.formularioVersao || '—'}` : 'Coleta'}
        </Text>
        <View style={{ marginTop: spacing.sm, marginBottom: spacing.md }}>
          <Selo status={prop.status === 'rascunho' ? 'rascunho' : prop.estadoSync} />
        </View>

        <Card style={{ paddingVertical: 0 }}>
          {entradas.length > 0 ? (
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
          <Botao titulo="Gerar relatório em PDF" variante="fantasma"
            onPress={() => exportarRelatorio(prop, anexos).catch((e) => Alert.alert('Relatório', e.message))} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
