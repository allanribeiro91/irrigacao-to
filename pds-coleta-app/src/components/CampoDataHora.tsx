import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { format, parse, isValid, subDays, addDays, setHours, setMinutes, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { colors, spacing, radius, touch, type } from '@/theme';

type Modo = 'DATA' | 'HORA' | 'DATA_HORA';

function parseValor(modo: Modo, valor: unknown): Date | null {
  if (valor == null || valor === '') return null;
  const s = String(valor).trim();
  if (modo === 'DATA') {
    const d = parse(s, 'yyyy-MM-dd', new Date());
    return isValid(d) ? d : null;
  }
  if (modo === 'HORA') {
    const d = parse(s, 'HH:mm', new Date());
    return isValid(d) ? d : null;
  }
  // DATA_HORA: ISO ou "yyyy-MM-dd'T'HH:mm" / "yyyy-MM-dd HH:mm"
  const iso = new Date(s);
  if (isValid(iso)) return iso;
  const d1 = parse(s, "yyyy-MM-dd'T'HH:mm", new Date());
  if (isValid(d1)) return d1;
  const d2 = parse(s, 'yyyy-MM-dd HH:mm', new Date());
  return isValid(d2) ? d2 : null;
}

function formatar(modo: Modo, d: Date): string {
  if (modo === 'DATA') return format(d, 'yyyy-MM-dd');
  if (modo === 'HORA') return format(d, 'HH:mm');
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

function rotuloHumano(modo: Modo, d: Date): string {
  if (modo === 'DATA') return format(d, "dd MMM yyyy", { locale: ptBR });
  if (modo === 'HORA') return format(d, 'HH:mm');
  return format(d, "dd MMM yyyy · HH:mm", { locale: ptBR });
}

export function CampoDataHora({
  modo,
  valor,
  onChange,
  erro,
  onEscolhaRapida,
}: {
  modo: Modo;
  valor: unknown;
  onChange: (v: string) => void;
  erro?: string;
  onEscolhaRapida?: () => void;
}) {
  const atual = parseValor(modo, valor);
  const [aberto, setAberto] = useState(Platform.OS === 'ios');
  const [pickerMode, setPickerMode] = useState<'date' | 'time'>(
    modo === 'HORA' ? 'time' : 'date',
  );

  const atalhos = useMemo(() => {
    const agora = new Date();
    if (modo === 'DATA') {
      return [
        { id: 'hoje', rotulo: 'Hoje', data: startOfDay(agora) },
        { id: 'ontem', rotulo: 'Ontem', data: startOfDay(subDays(agora, 1)) },
        { id: 'amanha', rotulo: 'Amanhã', data: startOfDay(addDays(agora, 1)) },
      ];
    }
    if (modo === 'HORA') {
      const base = startOfDay(agora);
      return [
        { id: 'agora', rotulo: 'Agora', data: agora },
        { id: 'h8', rotulo: '08:00', data: setMinutes(setHours(base, 8), 0) },
        { id: 'h12', rotulo: '12:00', data: setMinutes(setHours(base, 12), 0) },
        { id: 'h14', rotulo: '14:00', data: setMinutes(setHours(base, 14), 0) },
        { id: 'h17', rotulo: '17:00', data: setMinutes(setHours(base, 17), 0) },
      ];
    }
    return [
      { id: 'agora', rotulo: 'Agora', data: agora },
      { id: 'hoje_manha', rotulo: 'Hoje 08:00', data: setMinutes(setHours(startOfDay(agora), 8), 0) },
      { id: 'hoje_tarde', rotulo: 'Hoje 14:00', data: setMinutes(setHours(startOfDay(agora), 14), 0) },
    ];
  }, [modo]);

  const aplicar = (d: Date, rapido = false) => {
    onChange(formatar(modo, d));
    if (rapido) onEscolhaRapida?.();
  };

  const onPicker = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setAberto(false);
    if (event.type === 'dismissed' || !date) return;

    if (modo === 'DATA_HORA' && pickerMode === 'date' && Platform.OS === 'android') {
      // Android: data depois hora
      const base = date;
      setPickerMode('time');
      setAberto(true);
      onChange(formatar('DATA_HORA', base));
      return;
    }

    if (modo === 'DATA_HORA' && atual && pickerMode === 'time') {
      const merged = new Date(atual);
      merged.setHours(date.getHours(), date.getMinutes(), 0, 0);
      aplicar(merged, true);
      setPickerMode('date');
      return;
    }

    aplicar(date, true);
  };

  const abrirPicker = () => {
    setPickerMode(modo === 'HORA' ? 'time' : 'date');
    setAberto(true);
  };

  // Web: inputs nativos (clique rápido)
  if (Platform.OS === 'web') {
    return (
      <View style={{ marginBottom: spacing.md }}>
        <View style={s.atalhos}>
          {atalhos.map((a) => {
            const ativo = atual && formatar(modo, atual) === formatar(modo, a.data);
            return (
              <Pressable
                key={a.id}
                onPress={() => aplicar(a.data, true)}
                style={[s.chip, ativo && s.chipAtivo]}
              >
                <Text style={[s.chipTexto, ativo && s.chipTextoAtivo]}>{a.rotulo}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.webRow}>
          {(modo === 'DATA' || modo === 'DATA_HORA') ? (
            React.createElement('input', {
              type: 'date',
              value: atual ? format(atual, 'yyyy-MM-dd') : '',
              onChange: (e: any) => {
                const v = e.target.value;
                if (!v) return onChange('');
                if (modo === 'DATA') {
                  onChange(v);
                  onEscolhaRapida?.();
                } else {
                  const h = atual ? format(atual, 'HH:mm') : '12:00';
                  onChange(`${v}T${h}`);
                }
              },
              style: s.webInput,
            })
          ) : null}
          {(modo === 'HORA' || modo === 'DATA_HORA') ? (
            React.createElement('input', {
              type: 'time',
              value: atual ? format(atual, 'HH:mm') : '',
              onChange: (e: any) => {
                const v = e.target.value;
                if (!v) return onChange('');
                if (modo === 'HORA') {
                  onChange(v);
                  onEscolhaRapida?.();
                } else {
                  const d = atual ? format(atual, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd');
                  onChange(`${d}T${v}`);
                  onEscolhaRapida?.();
                }
              },
              style: s.webInput,
            })
          ) : null}
        </View>
        {erro ? <Text style={s.erro}>{erro}</Text> : null}
      </View>
    );
  }

  return (
    <View style={{ marginBottom: spacing.md }}>
      <View style={s.atalhos}>
        {atalhos.map((a) => {
          const ativo = atual && formatar(modo, a.data) === formatar(modo, atual);
          return (
            <Pressable
              key={a.id}
              onPress={() => aplicar(a.data, true)}
              style={[s.chip, ativo && s.chipAtivo]}
            >
              <Text style={[s.chipTexto, ativo && s.chipTextoAtivo]}>{a.rotulo}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable onPress={abrirPicker} style={s.caixa}>
        <Text style={[type.caption, { marginBottom: 4 }]}>
          {modo === 'DATA' ? 'Data' : modo === 'HORA' ? 'Horário' : 'Data e horário'}
        </Text>
        <Text style={[type.bodyStrong, { color: atual ? colors.tinta : colors.tintaSuave }]}>
          {atual ? rotuloHumano(modo, atual) : 'Toque para escolher'}
        </Text>
      </Pressable>

      {aberto ? (
        <DateTimePicker
          value={atual ?? new Date()}
          mode={pickerMode}
          is24Hour
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPicker}
          locale="pt-BR"
        />
      ) : null}

      {Platform.OS === 'ios' && modo === 'DATA_HORA' ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
          <Pressable
            onPress={() => { setPickerMode('date'); setAberto(true); }}
            style={[s.chip, pickerMode === 'date' && s.chipAtivo, { flex: 1 }]}
          >
            <Text style={[s.chipTexto, pickerMode === 'date' && s.chipTextoAtivo]}>Ajustar data</Text>
          </Pressable>
          <Pressable
            onPress={() => { setPickerMode('time'); setAberto(true); }}
            style={[s.chip, pickerMode === 'time' && s.chipAtivo, { flex: 1 }]}
          >
            <Text style={[s.chipTexto, pickerMode === 'time' && s.chipTextoAtivo]}>Ajustar hora</Text>
          </Pressable>
        </View>
      ) : null}

      {erro ? <Text style={s.erro}>{erro}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  atalhos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipAtivo: {
    borderColor: colors.primaria,
    backgroundColor: colors.primariaSuave,
  },
  chipTexto: {
    fontFamily: 'IBMPlexSans_600SemiBold',
    fontSize: 14,
    color: colors.texto,
  },
  chipTextoAtivo: {
    fontFamily: 'IBMPlexSans_600SemiBold',
  },
  caixa: {
    minHeight: touch.comfortable,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: colors.superficie,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    justifyContent: 'center',
  },
  webRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  webInput: {
    flex: 1,
    minWidth: 140,
    minHeight: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borda,
    backgroundColor: '#fff',
    paddingLeft: 12,
    paddingRight: 12,
    fontSize: 14,
    fontFamily: 'IBMPlexSans_400Regular',
    color: colors.texto,
  },
  erro: {
    fontFamily: 'IBMPlexSans_400Regular',
    fontSize: 12,
    color: colors.perigo,
    marginTop: spacing.xs,
  },
});
