import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TextInput, Pressable, RefreshControl, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { BarraApp, Botao, IconeBotao, Selo, Vazio, FaixaConexao } from '@/components/ui';
import { colors, fonts, spacing, radius, touch, type, SEM_CONTORNO_WEB } from '@/theme';
import { observarPropriedades, contarPorStatus } from '@/services/propriedadeRepo';
import { observarPendentes } from '@/services/sync/queue';
import { useSyncStore } from '@/store/useSyncStore';
import type Propriedade from '@/db/models/Propriedade';

const FILTROS = [
  { id: 'todos', rotulo: 'Todas' },
  { id: 'pendente', rotulo: 'Pendentes' },
  { id: 'erro', rotulo: 'Com erro' },
  { id: 'sincronizado', rotulo: 'Enviadas' },
] as const;

export default function DashboardScreen({ navigation }: any) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<string>('todos');
  const [pagina, setPagina] = useState(1);
  const [itens, setItens] = useState<Propriedade[]>([]);
  const [pendentes, setPendentes] = useState(0);
  const [resumo, setResumo] = useState({ pendentes: 0, sincronizadas: 0, erros: 0, rascunhos: 0 });
  const { online, rodando, sincronizarAgora } = useSyncStore();
  const [atualizando, setAtualizando] = useState(false);

  // Busca e filtro rodam em SQLite local: funcionam sem rede e sem lag
  // mesmo com centenas de registros.
  useEffect(() => {
    const sub = observarPropriedades({ busca, filtroSync: filtro, pagina }).observe().subscribe(setItens);
    return () => sub.unsubscribe();
  }, [busca, filtro, pagina]);

  useEffect(() => {
    const sub = observarPendentes().observeCount().subscribe(setPendentes);
    return () => sub.unsubscribe();
  }, []);

  useEffect(() => { contarPorStatus().then(setResumo); }, [itens.length, pendentes]);

  const renderItem = ({ item }: { item: Propriedade }) => (
    <Pressable
      onPress={() => navigation.navigate('Propriedade', { propriedadeId: item.id })}
      style={({ pressed }) => [st.item, pressed && st.itemPressionado]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.bodyStrong} numberOfLines={1}>
          {item.tituloLista}
        </Text>
        <Text style={st.itemMeta} numberOfLines={1}>
          {item.formularioCodigo ? `${item.formularioCodigo} · ` : ''}
          {item.municipio || item.proprietarioNome || '—'}
          {item.uf ? `/${item.uf}` : ''}
          {' · '}
          {item.areaTotalHa ? `${item.areaTotalHa} ha` : 'Área não informada'}
          {' · '}
          {item.temGps ? 'GPS' : 'Sem GPS'}
        </Text>
      </View>
      <Selo status={item.status === 'rascunho' ? 'rascunho' : item.estadoSync} />
      <Ionicons name="chevron-forward" size={16} color={colors.textoMudo} />
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.fundo }}>
      <StatusBar style="dark" />
      <BarraApp
        titulo="Minhas coletas"
        subtitulo={`${resumo.sincronizadas} enviadas · ${resumo.pendentes} na fila · ${resumo.rascunhos} em rascunho`}
        onVoltar={() => navigation.goBack()}
        acoes={<IconeBotao icone="add" rotulo="Nova coleta" cor={colors.primaria} onPress={() => navigation.navigate('Catalogo')} />}
      />
      <FaixaConexao online={online} rodando={rodando} pendentes={pendentes} />

      <View style={st.filtros}>
        <View style={st.busca}>
          <Ionicons name="search" size={15} color={colors.textoMudo} />
          <TextInput
            value={busca}
            onChangeText={(v) => { setBusca(v); setPagina(1); }}
            placeholder="Buscar por nome, município ou proprietário"
            placeholderTextColor={colors.textoDesab}
            style={st.buscaInput}
          />
          {busca ? (
            <Pressable onPress={() => { setBusca(''); setPagina(1); }} hitSlop={8} accessibilityLabel="Limpar busca">
              <Ionicons name="close" size={15} color={colors.textoMudo} />
            </Pressable>
          ) : null}
        </View>

        <View style={st.abas}>
          {FILTROS.map((f) => {
            const ativo = filtro === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => { setFiltro(f.id); setPagina(1); }}
                accessibilityRole="tab"
                accessibilityState={{ selected: ativo }}
                style={[st.aba, ativo && st.abaAtiva]}
              >
                <Text style={[st.abaTexto, ativo && st.abaTextoAtivo]}>{f.rotulo}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        data={itens}
        keyExtractor={(p) => p.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 }}
        onEndReachedThreshold={0.4}
        onEndReached={() => setPagina((p) => p + 1)}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        windowSize={7}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={async () => {
              setAtualizando(true);
              try { await sincronizarAgora(); } finally { setAtualizando(false); }
            }}
            tintColor={colors.primaria}
            colors={[colors.primaria]}
          />
        }
        ListEmptyComponent={
          <Vazio
            icone={busca ? 'search-outline' : 'clipboard-outline'}
            titulo={busca ? 'Nada encontrado' : 'Nenhuma coleta ainda'}
            descricao={busca
              ? 'Nenhum registro com esse termo. Ajuste a busca ou o filtro.'
              : 'Comece pelo primeiro ponto. Funciona sem internet — o envio acontece sozinho quando houver sinal.'}
            acao={!busca ? <Botao compacto titulo="Nova coleta" onPress={() => navigation.navigate('Catalogo')} /> : undefined}
          />
        }
      />
    </View>
  );
}

const st = StyleSheet.create({
  filtros: {
    backgroundColor: colors.superficie,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
  busca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: touch.min,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderBottomColor: colors.borda,
    borderRadius: radius.sm,
    backgroundColor: colors.superficie,
  },
  buscaInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.texto,
    paddingVertical: 0,
    ...SEM_CONTORNO_WEB,
  },
  abas: {
    flexDirection: 'row',
    marginTop: spacing.sm,
  },
  aba: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  abaAtiva: {
    borderBottomColor: colors.primaria,
  },
  abaTexto: {
    fontFamily: fonts.uiMedium,
    fontSize: 13,
    color: colors.textoSec,
  },
  abaTextoAtivo: {
    fontFamily: fonts.uiSemi,
    color: colors.primaria,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginBottom: 6,
  },
  itemPressionado: {
    backgroundColor: colors.primariaSuave,
    borderColor: colors.primariaBorda,
  },
  itemMeta: {
    ...type.caption,
    color: colors.textoMudo,
    marginTop: 2,
  },
});
