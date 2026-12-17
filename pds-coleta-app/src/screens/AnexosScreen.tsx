import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, Image, Pressable, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Q } from '@/db';
import { Ionicons } from '@expo/vector-icons';
import { Botao, Card, Selo, Vazio, BarraApp } from '@/components/ui';
import { colors, spacing, radius, type } from '@/theme';
import { anexosCollection, propriedadesCollection } from '@/db';
import type Anexo from '@/db/models/Anexo';
import type Propriedade from '@/db/models/Propriedade';
import { selecionarDocumentos, capturarFoto } from '@/services/files';
import { anexarArquivos, removerAnexo } from '@/services/propriedadeRepo';
import { exportarRelatorio } from '@/services/pdfExport';

const ICONE: Record<string, string> = {
  pdf: 'PDF', doc: 'DOC', docx: 'DOC', xls: 'XLS', xlsx: 'XLS', csv: 'CSV',
};

export default function AnexosScreen({ route, navigation }: any) {
  const { propriedadeId } = route.params;
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [prop, setProp] = useState<Propriedade | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Observação reativa: qualquer escrita no banco (inclusive pelo sync)
  // reflete na tela sem refetch manual.
  useEffect(() => {
    const sub = anexosCollection
      .query(Q.where('propriedade_id', propriedadeId), Q.where('deleted_at', Q.eq(null)), Q.sortBy('created_at', Q.desc))
      .observe()
      .subscribe(setAnexos);
    propriedadesCollection.find(propriedadeId).then(setProp).catch(() => {});
    return () => sub.unsubscribe();
  }, [propriedadeId]);

  const adicionarDocumentos = useCallback(async () => {
    setOcupado(true);
    try {
      const arquivos = await selecionarDocumentos();
      if (arquivos.length) await anexarArquivos(propriedadeId, arquivos);
    } catch (e: any) {
      Alert.alert('Anexo', e.message ?? 'Não foi possível ler o arquivo. Tente selecionar de novo.');
    } finally { setOcupado(false); }
  }, [propriedadeId]);

  const adicionarFoto = useCallback(async () => {
    setOcupado(true);
    try {
      const foto = await capturarFoto();
      if (foto) await anexarArquivos(propriedadeId, [foto]);
    } catch (e: any) {
      Alert.alert('Câmera', e.message);
    } finally { setOcupado(false); }
  }, [propriedadeId]);

  const confirmarRemocao = (anexo: Anexo) => {
    Alert.alert(
      'Remover anexo',
      `${anexo.nomeArquivo} será apagado do aparelho.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Remover', style: 'destructive', onPress: () => removerAnexo(anexo.id) },
      ],
    );
  };

  const exportar = async () => {
    if (!prop) return;
    setOcupado(true);
    try { await exportarRelatorio(prop, anexos); }
    catch (e: any) { Alert.alert('Relatório', e.message ?? 'Falha ao gerar o PDF.'); }
    finally { setOcupado(false); }
  };

  const renderItem = ({ item }: { item: Anexo }) => (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: 6 }}>
      {item.uriThumb ? (
        <Image source={{ uri: item.uriThumb }} style={{ width: 44, height: 44, borderRadius: radius.sm }} />
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.primariaSuave, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[type.caption, { fontWeight: '700', color: colors.folhaEscura }]}>
            {ICONE[item.extensao] ?? item.extensao.toUpperCase().slice(0, 3)}
          </Text>
        </View>
      )}

      <View style={{ flex: 1 }}>
        <Text style={type.bodyStrong} numberOfLines={1}>{item.nomeArquivo}</Text>
        <Text style={[type.caption, { marginTop: 2, marginBottom: spacing.xs }]}>{item.tamanhoLegivel}</Text>
        <Selo status={item.estadoSync} />
      </View>

      <Pressable
        onPress={() => confirmarRemocao(item)}
        hitSlop={12}
        accessibilityLabel={`Remover ${item.nomeArquivo}`}
        style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="trash-outline" size={18} color={colors.perigo} />
      </Pressable>
    </Card>
  );

  const totalBytes = anexos.reduce((acc, a) => acc + a.tamanhoBytes, 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.fundo }} edges={['bottom']}>
      <BarraApp
        titulo="Anexos"
        subtitulo={route.params?.nomePropriedade}
        onVoltar={() => navigation.goBack()}
      />
      <FlatList
        data={anexos}
        keyExtractor={(a) => a.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1 }}
        initialNumToRender={8}
        windowSize={5}
        removeClippedSubviews
        ListHeaderComponent={
          anexos.length ? (
            <Text style={[type.overline, { marginBottom: spacing.sm }]}>
              {anexos.length} {anexos.length === 1 ? 'arquivo' : 'arquivos'} · {(totalBytes / 1024 / 1024).toFixed(1)} MB no aparelho
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Vazio
            icone="attach-outline"
            titulo="Nenhum anexo ainda"
            descricao="Anexe PDFs, contratos, planilhas e fotos da coleta. Tudo fica salvo no aparelho e sobe quando houver sinal."
          />
        }
      />

      <View style={{ padding: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.bordaSutil, backgroundColor: colors.superficie }}>
        {ocupado ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm }}>
            <ActivityIndicator size="small" color={colors.primaria} />
            <Text style={type.caption}>Copiando para o aparelho…</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Botao titulo="Tirar foto" variante="secundario" onPress={adicionarFoto} style={{ flex: 1 }} />
          <Botao titulo="Anexar arquivos" onPress={adicionarDocumentos} style={{ flex: 1 }} />
        </View>
        <Botao titulo="Exportar formulário em PDF" variante="fantasma" onPress={exportar} />
      </View>
    </SafeAreaView>
  );
}
