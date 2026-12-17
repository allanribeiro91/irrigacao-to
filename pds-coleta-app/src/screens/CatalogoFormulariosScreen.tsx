import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Alert,
  RefreshControl,
  Pressable,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { BarraApp, Botao, Grupo, IconeBotao, Vazio } from '@/components/ui';
import { colors, fonts, spacing, radius, type } from '@/theme';
import { listarFormulariosLocais, sincronizarCatalogo } from '@/services/formCatalog';
import type { CatalogoItem } from '@/services/formTypes';
import { useSyncStore } from '@/store/useSyncStore';
import { prefs, secure } from '@/storage/prefs';
import { StatusBar } from 'expo-status-bar';

export default function CatalogoFormulariosScreen({ navigation }: any) {
  const [itens, setItens] = useState<CatalogoItem[]>([]);
  const [carregando, setCarregando] = useState(false);
  const { autenticado } = useSyncStore();

  const carregar = useCallback(async (remoto = false) => {
    setItens(listarFormulariosLocais());
    if (!remoto) return;
    const token = await secure.getToken();
    if (!token) return;
    setCarregando(true);
    try {
      await sincronizarCatalogo();
      setItens(listarFormulariosLocais());
    } catch (e: any) {
      Alert.alert('Catálogo', e?.message ?? 'Não foi possível atualizar os formulários. Tente de novo quando houver sinal.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { carregar(true); }, [carregar]));

  const qtd = itens.length;

  return (
    <View style={s.root}>
      <StatusBar style="dark" />
      <BarraApp
        marca
        titulo="Formulários"
        subtitulo={`Olá, ${(prefs.usuarioNome || 'coletor').split(' ')[0]} · ${qtd} offline`}
        acoes={
          <>
            <IconeBotao icone="refresh" rotulo="Atualizar catálogo" onPress={() => carregar(true)} desabilitado={carregando} />
            <IconeBotao icone="list-outline" rotulo="Minhas coletas" onPress={() => navigation.navigate('Lista')} />
          </>
        }
      />

      <FlatList
        data={itens}
        keyExtractor={(f) => f.codigo}
        contentContainerStyle={s.lista}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={carregando} onRefresh={() => carregar(true)} tintColor={colors.primaria} colors={[colors.primaria]} />
        }
        ListHeaderComponent={qtd ? <Grupo titulo="Escolha o formulário para uma nova coleta" /> : undefined}
        ListEmptyComponent={
          <Vazio
            icone="document-text-outline"
            titulo={autenticado ? 'Nenhum formulário publicado ainda' : 'Faça login para baixar'}
            descricao={autenticado
              ? 'Atualize quando houver sinal, ou peça ao admin para publicar um formulário.'
              : 'Em Ajustes, entre com sua conta de coletor e puxe o catálogo.'}
            acao={!autenticado
              ? <Botao compacto titulo="Ir para Ajustes" onPress={() => navigation.getParent()?.navigate('Ajustes')} />
              : <Botao compacto variante="secundario" titulo="Atualizar catálogo" onPress={() => carregar(true)} />}
          />
        }
        renderItem={({ item }) => {
          const { sigla, nome } = separarNome(item.nome);
          return (
            <Pressable
              onPress={() => navigation.navigate('Formulario', { formularioCodigo: item.codigo })}
              accessibilityRole="button"
              accessibilityLabel={`Nova coleta: ${item.nome}`}
              style={({ pressed }) => [s.item, pressed && s.itemPressionado]}
            >
              <View style={s.itemIcone}>
                <Ionicons name="document-text-outline" size={18} color={colors.primaria} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.itemNome} numberOfLines={2}>
                  {sigla ? <Text style={s.itemSigla}>{sigla} </Text> : null}
                  {nome}
                </Text>
                <Text style={s.itemMeta} numberOfLines={1}>
                  {item.categoria || 'Coleta'} · v{item.versao} · {item.total_perguntas}{' '}
                  {item.total_perguntas === 1 ? 'pergunta' : 'perguntas'}
                </Text>
              </View>
              <View style={s.itemAcao}>
                <Ionicons name="add" size={16} color={colors.primaria} />
                <Text style={s.itemAcaoTexto}>Nova</Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

/** "P1.2 Validação da base" → sigla "P1.2" e o restante, como no portal. */
function separarNome(nome: string): { sigla: string | null; nome: string } {
  const m = /^\s*([A-Z]\d+(?:\.\d+)*)\s*[-–—:·]?\s*(.+)$/.exec(nome || '');
  return m ? { sigla: m[1], nome: m[2] } : { sigla: null, nome };
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.fundo },
  lista: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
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
  itemIcone: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.primariaSuave,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemSigla: {
    fontFamily: fonts.uiSemi,
    color: colors.primaria,
  },
  itemNome: {
    fontFamily: fonts.uiSemi,
    fontSize: 14,
    lineHeight: 19,
    color: colors.texto,
  },
  itemMeta: {
    ...type.caption,
    color: colors.textoMudo,
    marginTop: 2,
  },
  itemAcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primariaBorda,
  },
  itemAcaoTexto: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    color: colors.primaria,
  },
});
