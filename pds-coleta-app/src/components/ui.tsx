import React from 'react';
import {
  View, Text, Pressable, TextInput, StyleSheet, ActivityIndicator,
  ViewStyle, ScrollView, Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, spacing, radius, touch, type, shadow, SWITCH_WEB, SEM_CONTORNO_WEB } from '@/theme';

type IconeNome = React.ComponentProps<typeof Ionicons>['name'];

/* ---------- Marca compacta (quadrado azul, como o ícone do portal) ---------- */
export function MarcaApp({ tamanho = 28 }: { tamanho?: number }) {
  return (
    <View
      style={[s.marca, { width: tamanho, height: tamanho, borderRadius: tamanho <= 32 ? radius.md : radius.lg }]}
      accessibilityLabel="PDS Coleta"
    >
      <Ionicons name="water" size={Math.round(tamanho * 0.55)} color="#FFFFFF" />
    </View>
  );
}

/* ---------- Barra superior das telas ---------- */
export function BarraApp({
  titulo,
  subtitulo,
  onVoltar,
  marca,
  acoes,
}: {
  titulo: string;
  subtitulo?: string;
  onVoltar?: () => void;
  /** Mostra o quadrado da marca à esquerda (telas raiz). */
  marca?: boolean;
  acoes?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.barra, { paddingTop: insets.top }]}>
      <View style={s.barraLinha}>
        {onVoltar ? (
          <IconeBotao icone="arrow-back" rotulo="Voltar" onPress={onVoltar} />
        ) : marca ? (
          <MarcaApp />
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.barraTitulo} numberOfLines={1}>{titulo}</Text>
          {subtitulo ? <Text style={s.barraSub} numberOfLines={1}>{subtitulo}</Text> : null}
        </View>
        {acoes ? <View style={s.barraAcoes}>{acoes}</View> : null}
      </View>
    </View>
  );
}

/* ---------- Botão só com ícone ---------- */
export function IconeBotao({
  icone, rotulo, onPress, cor = colors.texto, desabilitado,
}: {
  icone: IconeNome;
  rotulo: string;
  onPress: () => void;
  cor?: string;
  desabilitado?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desabilitado}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => [s.iconeBotao, pressed && { backgroundColor: colors.primariaSuave }, desabilitado && { opacity: 0.4 }]}
    >
      <Ionicons name={icone} size={20} color={cor} />
    </Pressable>
  );
}

/* ---------- Título de grupo (como as seções do portal) ---------- */
export function Grupo({ titulo, acao }: { titulo: string; acao?: React.ReactNode }) {
  return (
    <View style={s.grupo}>
      <Text style={type.overline}>{titulo}</Text>
      {acao}
    </View>
  );
}

/* ---------- Botão ---------- */
type BotaoProps = {
  titulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario' | 'destrutivo' | 'fantasma';
  carregando?: boolean;
  desabilitado?: boolean;
  icone?: React.ReactNode;
  style?: ViewStyle;
  compacto?: boolean;
};

export function Botao({ titulo, onPress, variante = 'primario', carregando, desabilitado, icone, style, compacto }: BotaoProps) {
  const paleta = {
    primario: { bg: colors.primaria, fg: '#FFFFFF', borda: colors.primaria },
    secundario: { bg: colors.superficie, fg: colors.primaria, borda: colors.primariaBorda },
    destrutivo: { bg: colors.perigo, fg: '#FFFFFF', borda: colors.perigo },
    fantasma: { bg: 'transparent', fg: colors.textoSec, borda: 'transparent' },
  }[variante];

  const inativo = desabilitado || carregando;

  return (
    <Pressable
      onPress={onPress}
      disabled={inativo}
      accessibilityRole="button"
      accessibilityLabel={titulo}
      style={({ pressed }) => [
        s.botao,
        compacto && s.botaoCompacto,
        { backgroundColor: paleta.bg, borderColor: paleta.borda, opacity: inativo ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {carregando ? <ActivityIndicator size="small" color={paleta.fg} /> : icone}
      <Text style={[type.button, compacto && { fontSize: 13 }, { color: paleta.fg }]}>{titulo}</Text>
    </Pressable>
  );
}

/* ---------- Card ---------- */
export function Card({ children, onPress, style }: { children: React.ReactNode; onPress?: () => void; style?: ViewStyle }) {
  const Container: any = onPress ? Pressable : View;
  return (
    <Container
      onPress={onPress}
      style={({ pressed }: any) => [s.card, shadow.card, onPress && pressed ? { backgroundColor: colors.primariaSuave } : null, style]}
    >
      {children}
    </Container>
  );
}

/* ---------- Campo de texto ---------- */
type CampoProps = {
  label: string;
  valor?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  ajuda?: string;
  erro?: string;
  teclado?: 'default' | 'numeric' | 'phone-pad' | 'decimal-pad' | 'email-address';
  multilinha?: boolean;
  maxLength?: number;
  secreto?: boolean;
};

export function Campo({ label, valor, onChange, placeholder, ajuda, erro, teclado = 'default', multilinha, maxLength, secreto, minimo }: CampoProps & { minimo?: number }) {
  const [foco, setFoco] = React.useState(false);
  const len = (valor ?? '').trim().length;
  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? <Text style={s.rotulo}>{label}</Text> : null}
      <TextInput
        value={valor ?? ''}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textoDesab}
        keyboardType={teclado}
        multiline={multilinha}
        maxLength={maxLength}
        secureTextEntry={secreto}
        autoCapitalize={secreto || teclado === 'email-address' ? 'none' : 'sentences'}
        onFocus={() => setFoco(true)}
        onBlur={() => setFoco(false)}
        style={[
          s.input,
          multilinha && { height: 112, paddingTop: 8, textAlignVertical: 'top' },
          foco && s.inputFoco,
          erro ? s.inputErro : null,
        ]}
      />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
        <Text style={[type.caption, { flex: 1, color: erro ? colors.perigo : colors.textoMudo }]}>
          {erro || ajuda || ' '}
        </Text>
        {minimo != null || maxLength != null ? (
          <Text style={[type.caption, { color: colors.textoMudo }]}>
            {len}{minimo != null ? ` / mín. ${minimo}` : ''}{maxLength != null ? ` · máx. ${maxLength}` : ''}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/* ---------- Seletor em chips ---------- */
export function Seletor<T extends string>({
  label, opcoes, valor, onChange, multiplo, ajuda,
}: {
  label: string;
  opcoes: readonly T[];
  valor: T | T[] | undefined;
  onChange: (v: any) => void;
  multiplo?: boolean;
  ajuda?: string;
}) {
  const selecionados = multiplo ? ((valor as T[]) ?? []) : valor ? [valor as T] : [];
  const alternar = (op: T) => {
    if (!multiplo) return onChange(op);
    onChange(selecionados.includes(op) ? selecionados.filter((x) => x !== op) : [...selecionados, op]);
  };

  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={s.rotulo}>{label}</Text>
      <View style={s.chips}>
        {opcoes.map((op) => {
          const ativo = selecionados.includes(op);
          return (
            <Pressable
              key={op}
              onPress={() => alternar(op)}
              accessibilityRole={multiplo ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: ativo }}
              style={[s.chip, ativo && s.chipAtivo]}
            >
              <Text style={[type.body, { fontFamily: ativo ? fonts.uiSemi : fonts.ui, color: ativo ? colors.primaria : colors.texto }]}>{op}</Text>
            </Pressable>
          );
        })}
      </View>
      {ajuda ? <Text style={[type.caption, { marginTop: spacing.xs }]}>{ajuda}</Text> : null}
    </View>
  );
}

/* ---------- Interruptor ---------- */
export function Chave({ label, descricao, valor, onChange }: { label: string; descricao?: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!valor)} style={s.chave}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={type.bodyStrong}>{label}</Text>
        {descricao ? <Text style={[type.caption, { marginTop: 2 }]}>{descricao}</Text> : null}
      </View>
      <Switch
        value={valor}
        onValueChange={onChange}
        trackColor={{ true: colors.primaria, false: colors.borda }}
        thumbColor="#FFFFFF"
              {...SWITCH_WEB}
      />
    </Pressable>
  );
}

/* ---------- Selo de status ---------- */
export function Selo({ status }: { status: 'pendente' | 'sincronizado' | 'erro' | 'rascunho' }) {
  const mapa = {
    pendente: { texto: 'Na fila', cor: colors.aviso, fundo: colors.avisoSuave, icone: 'cloud-upload-outline' as const },
    sincronizado: { texto: 'Enviado', cor: colors.sucesso, fundo: colors.sucessoSuave, icone: 'checkmark-circle' as const },
    erro: { texto: 'Falha de envio', cor: colors.perigo, fundo: colors.perigoSuave, icone: 'alert-circle' as const },
    rascunho: { texto: 'Rascunho', cor: colors.textoSec, fundo: colors.fundoProfundo, icone: 'document-text-outline' as const },
  }[status];

  return (
    <View style={[s.selo, { backgroundColor: mapa.fundo }]}>
      <Ionicons name={mapa.icone} size={12} color={mapa.cor} />
      <Text style={[type.small, { color: mapa.cor, fontFamily: fonts.uiSemi }]}>{mapa.texto}</Text>
    </View>
  );
}

/* ---------- Indicador de etapas (seções) ---------- */
export function BarraEtapas({ etapas, atual, onIr }: { etapas: string[]; atual: number; onIr?: (i: number) => void }) {
  return (
    <View style={s.barraEtapas}>
      <View style={{ flexDirection: 'row', gap: 3, marginBottom: spacing.sm }}>
        {etapas.map((_, i) => (
          <View key={i} style={[s.trilho, { backgroundColor: i <= atual ? colors.primaria : colors.bordaSutil }]} />
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
        {etapas.map((nome, i) => (
          <Pressable key={`${i}-${nome}`} onPress={() => onIr?.(i)} disabled={i > atual}>
            <Text style={[type.caption, { fontFamily: i === atual ? fonts.uiSemi : fonts.ui, color: i === atual ? colors.primaria : colors.textoSec }]}>
              {i + 1}. {nome}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/* ---------- Lista de opções (rádio / caixa) ---------- */
export function ListaOpcoes({
  label,
  opcoes,
  valor,
  onChange,
  multiplo,
  ajuda,
  erro,
}: {
  label?: string;
  opcoes: Array<{ valor: string; rotulo: string }>;
  valor: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
  multiplo?: boolean;
  ajuda?: string;
  erro?: string;
}) {
  const selecionados = multiplo
    ? ((Array.isArray(valor) ? valor : []) as string[])
    : valor != null && valor !== '' ? [String(valor)] : [];

  const alternar = (v: string) => {
    if (!multiplo) return onChange(v);
    onChange(
      selecionados.includes(v)
        ? selecionados.filter((x) => x !== v)
        : [...selecionados, v],
    );
  };

  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? <Text style={s.rotulo}>{label}</Text> : null}
      <View style={s.listaGrupo}>
        {opcoes.map((op, i) => {
          const ativo = selecionados.includes(op.valor);
          return (
            <Pressable
              key={op.valor}
              onPress={() => alternar(op.valor)}
              accessibilityRole={multiplo ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: ativo }}
              style={({ pressed }) => [
                s.listaItem,
                i > 0 && s.listaItemDivisor,
                ativo && s.listaItemAtivo,
                pressed && { backgroundColor: colors.primariaSuave },
              ]}
            >
              <View style={[s.listaMarcador, multiplo && s.listaMarcadorQuadrado, ativo && s.listaMarcadorAtivo, ativo && multiplo && { backgroundColor: colors.primaria }]}>
                {ativo ? (
                  multiplo
                    ? <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                    : <View style={s.listaMarcadorDot} />
                ) : null}
              </View>
              <Text style={[type.body, { flex: 1, fontFamily: ativo ? fonts.uiSemi : fonts.ui }]}>
                {op.rotulo}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {erro ? <Text style={[type.caption, { color: colors.perigo, marginTop: spacing.xs }]}>{erro}</Text>
        : ajuda ? <Text style={[type.caption, { marginTop: spacing.xs }]}>{ajuda}</Text> : null}
    </View>
  );
}

/* ---------- Progresso compacto ---------- */
export function BarraProgresso({ atual, total, rotulo }: { atual: number; total: number; rotulo?: string }) {
  const pct = total > 0 ? Math.min(1, Math.max(0, atual / total)) : 0;
  return (
    <View style={s.barraEtapas}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs }}>
        <Text style={[type.caption, { fontFamily: fonts.uiSemi, color: colors.texto }]}>
          {rotulo || `Pergunta ${Math.min(atual + 1, total)} de ${total}`}
        </Text>
        <Text style={type.caption}>{Math.round(pct * 100)}%</Text>
      </View>
      <View style={s.trilhoFundo}>
        <View style={[s.trilhoFill, { width: `${pct * 100}%` as any }]} />
      </View>
    </View>
  );
}

/* ---------- Estado vazio ---------- */
export function Vazio({ titulo, descricao, acao, icone = 'file-tray-outline' }: { titulo: string; descricao: string; acao?: React.ReactNode; icone?: IconeNome }) {
  return (
    <View style={s.vazio}>
      <Ionicons name={icone} size={28} color={colors.textoMudo} />
      <Text style={[type.section, { textAlign: 'center', marginTop: spacing.sm }]}>{titulo}</Text>
      <Text style={[type.caption, { color: colors.textoMudo, textAlign: 'center', marginTop: spacing.xs, marginBottom: spacing.lg, maxWidth: 300 }]}>
        {descricao}
      </Text>
      {acao}
    </View>
  );
}

/* ---------- Faixa de conexão ---------- */
export function FaixaConexao({ online, rodando, pendentes }: { online: boolean; rodando: boolean; pendentes: number }) {
  const enviando = rodando && pendentes > 0;
  if (online && pendentes === 0 && !rodando) return null;

  const icone = !online ? 'cloud-offline-outline' as const : 'cloud-upload-outline' as const;
  const fg = !online ? colors.aviso : colors.primaria;
  const bg = !online ? colors.avisoSuave : colors.primariaSuave;
  const texto = !online
    ? `Sem sinal · ${pendentes} ${pendentes === 1 ? 'pendente' : 'pendentes'}`
    : enviando ? `Enviando ${pendentes} ${pendentes === 1 ? 'registro' : 'registros'}…`
    : `${pendentes} ${pendentes === 1 ? 'registro na fila' : 'registros na fila'}`;

  return (
    <View style={[s.faixa, { backgroundColor: bg }]}>
      {enviando ? <ActivityIndicator size="small" color={fg} /> : <Ionicons name={icone} size={14} color={fg} />}
      <Text style={[type.caption, { color: fg, fontFamily: fonts.uiSemi }]}>{texto}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  marca: {
    backgroundColor: colors.primaria,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barra: {
    backgroundColor: colors.superficie,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
  barraLinha: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  barraTitulo: {
    fontFamily: fonts.uiSemi,
    fontSize: 16,
    lineHeight: 21,
    color: colors.primaria,
  },
  barraSub: {
    fontFamily: fonts.ui,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textoMudo,
  },
  barraAcoes: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconeBotao: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grupo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  rotulo: {
    fontFamily: fonts.uiSemi,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textoSec,
    marginBottom: 6,
  },
  botao: {
    minHeight: touch.comfortable,
    borderRadius: radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  botaoCompacto: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
    gap: 6,
  },
  card: {
    backgroundColor: colors.superficie,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    padding: spacing.md,
  },
  input: {
    minHeight: touch.min,
    backgroundColor: colors.superficie,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderBottomColor: colors.borda,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    fontFamily: fonts.ui,
    color: colors.texto,
    ...SEM_CONTORNO_WEB,
  },
  inputFoco: {
    borderBottomWidth: 2,
    borderBottomColor: colors.primaria,
  },
  inputErro: {
    borderColor: colors.perigo,
    borderBottomColor: colors.perigo,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
  },
  chipAtivo: {
    borderColor: colors.primaria,
    backgroundColor: colors.primariaSuave,
  },
  chave: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    backgroundColor: colors.superficie,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    paddingHorizontal: spacing.md,
  },
  selo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.xs,
    alignSelf: 'flex-start',
  },
  barraEtapas: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.superficie,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
  trilho: { flex: 1, height: 3, borderRadius: 2 },
  trilhoFundo: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.bordaSutil,
    overflow: 'hidden',
  },
  trilhoFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primaria,
  },
  listaGrupo: {
    borderWidth: 1,
    borderColor: colors.bordaSutil,
    borderRadius: radius.md,
    backgroundColor: colors.superficie,
    overflow: 'hidden',
  },
  listaItem: {
    minHeight: touch.comfortable,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  listaItemDivisor: {
    borderTopWidth: 1,
    borderTopColor: colors.bordaSutil,
  },
  listaItemAtivo: {
    backgroundColor: colors.primariaSuave,
  },
  listaMarcador: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.borda,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.superficie,
  },
  listaMarcadorQuadrado: {
    borderRadius: 3,
  },
  listaMarcadorAtivo: {
    borderColor: colors.primaria,
  },
  listaMarcadorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaria,
  },
  vazio: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.bordaSutil,
  },
});
