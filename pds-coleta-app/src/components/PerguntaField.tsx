import React, { useState } from 'react';
import { View, Text, ActivityIndicator, Image, Pressable } from 'react-native';
import { Campo, Botao, Card, ListaOpcoes } from '@/components/ui';
import MapaCoordenadas from '@/components/MapaCoordenadas';
import { colors, spacing, radius, type } from '@/theme';
import { capturarCoordenada, formatarCoordenada } from '@/services/location';
import {
  capturarFoto,
  selecionarDaGaleria,
  capturarVideo,
  selecionarAudio,
  type ArquivoSelecionado,
} from '@/services/files';
import { anexarArquivos } from '@/services/propriedadeRepo';
import { CampoDataHora } from '@/components/CampoDataHora';
import type { CondicaoSchema, PerguntaSchema, SecaoSchema } from '@/services/formTypes';

export type MidiaResposta = {
  client_uuid?: string;
  nome_arquivo: string;
  uri_local: string;
  uri_thumb?: string;
  mime: string;
  hash: string;
  categoria: string;
  tamanho_bytes: number;
};

function visivel(pergunta: string, condicoes: CondicaoSchema[] | undefined, dados: Record<string, unknown>) {
  const regras = (condicoes ?? []).filter((c) => c.pergunta === pergunta && (c.acao === 'EXIBIR' || c.acao === 'OCULTAR' || !c.acao));
  if (regras.length === 0) return true;

  const porGrupo = new Map<number, CondicaoSchema[]>();
  for (const r of regras) {
    const g = r.grupo ?? 1;
    if (!porGrupo.has(g)) porGrupo.set(g, []);
    porGrupo.get(g)!.push(r);
  }

  const gruposOk = [...porGrupo.values()].some((grupo) =>
    grupo.every((r) => avaliar(r, dados)),
  );

  const acao = regras[0]?.acao ?? 'EXIBIR';
  if (acao === 'OCULTAR') return !gruposOk;
  return gruposOk;
}

function avaliar(r: CondicaoSchema, dados: Record<string, unknown>) {
  const atual = dados[r.origem];
  const alvo = r.valor;
  switch (r.operador) {
    case 'IGUAL': return String(atual ?? '') === String(alvo ?? '');
    case 'DIFERENTE': return String(atual ?? '') !== String(alvo ?? '');
    case 'PREENCHIDO': return !estaVazio(atual);
    case 'NAO_PREENCHIDO': return estaVazio(atual);
    case 'CONTEM': return String(atual ?? '').includes(String(alvo ?? ''));
    case 'MAIOR': return Number(atual) > Number(alvo);
    case 'MENOR': return Number(atual) < Number(alvo);
    case 'MAIOR_IGUAL': return Number(atual) >= Number(alvo);
    case 'MENOR_IGUAL': return Number(atual) <= Number(alvo);
    default: return true;
  }
}

function obrigatorioEfetivo(p: PerguntaSchema, condicoes: CondicaoSchema[] | undefined, dados: Record<string, unknown>) {
  if (p.obrigatorio) return true;
  return (condicoes ?? []).some((c) =>
    c.pergunta === p.codigo && c.acao === 'OBRIGAR' && avaliar(c, dados),
  );
}

function estaVazio(v: unknown): boolean {
  if (v == null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('uri_local' in o) return !o.uri_local;
    if ('latitude' in o) return o.latitude == null;
    return Object.keys(o).length === 0;
  }
  return false;
}

function matrizCompleta(p: PerguntaSchema, v: unknown): boolean {
  const linhas = p.linhas ?? [];
  if (linhas.length === 0) return !estaVazio(v);
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const obj = v as Record<string, unknown>;
  return linhas.every((l) => {
    const cell = obj[l.codigo];
    if (p.matriz_multipla) return Array.isArray(cell) && cell.length > 0;
    return cell != null && String(cell) !== '';
  });
}

function arquivoParaResposta(a: ArquivoSelecionado): MidiaResposta {
  return {
    nome_arquivo: a.nomeArquivo,
    uri_local: a.uriLocal,
    uri_thumb: a.uriThumb,
    mime: a.mime,
    hash: a.hash,
    categoria: a.categoria,
    tamanho_bytes: a.tamanhoBytes,
  };
}

export function PerguntaField({
  pergunta,
  valor,
  onChange,
  erro,
  dados,
  propriedadeId,
  compacto,
  onRespostaRapida,
}: {
  pergunta: PerguntaSchema;
  valor: unknown;
  onChange: (v: unknown) => void;
  erro?: string;
  dados: Record<string, unknown>;
  propriedadeId?: string | null;
  /** Modo uma pergunta por tela: título já está fora do campo. */
  compacto?: boolean;
  /** Disparado após escolha em seleção única / booleano (para auto-avançar). */
  onRespostaRapida?: () => void;
}) {
  const tipo = String(pergunta.tipo || 'TEXTO').toUpperCase();
  const label = compacto ? '' : pergunta.rotulo;
  const ajuda = pergunta.ajuda || pergunta.descricao || undefined;
  const placeholder = pergunta.placeholder || undefined;

  if (tipo === 'TEXTO_LONGO' || tipo === 'TEXTO') {
    const minHint = pergunta.minimo != null ? `Mínimo ${pergunta.minimo} caracteres.` : undefined;
    return (
      <Campo
        label={compacto ? '' : (label || pergunta.rotulo)}
        valor={String(valor ?? '')}
        onChange={onChange}
        multilinha={tipo === 'TEXTO_LONGO'}
        ajuda={[compacto ? undefined : ajuda, minHint].filter(Boolean).join(' ') || undefined}
        erro={erro}
        placeholder={placeholder}
        maxLength={pergunta.maximo ?? undefined}
        minimo={pergunta.minimo ?? undefined}
      />
    );
  }

  if (tipo === 'NUMERO' || tipo === 'INTEIRO') {
    const min = pergunta.minimo ?? undefined;
    const max = pergunta.maximo ?? undefined;
    const faixaCurta = tipo === 'INTEIRO'
      && min != null && max != null
      && max - min <= 12
      && max - min >= 0;

    if (faixaCurta) {
      const opcoes = [];
      for (let n = Math.ceil(min!); n <= Math.floor(max!); n++) {
        opcoes.push({ valor: String(n), rotulo: String(n) });
      }
      return (
        <ListaOpcoes
          label={compacto ? undefined : ((label || pergunta.rotulo) + (pergunta.unidade ? ` (${pergunta.unidade})` : ''))}
          opcoes={opcoes}
          valor={valor != null ? String(valor) : undefined}
          onChange={(v) => {
            const n = parseInt(Array.isArray(v) ? v[0] : v, 10);
            onChange(Number.isFinite(n) ? n : undefined);
            onRespostaRapida?.();
          }}
          ajuda={compacto ? undefined : ajuda}
          erro={erro}
        />
      );
    }

    return (
      <Campo
        label={compacto ? '' : ((label || pergunta.rotulo) + (pergunta.unidade ? ` (${pergunta.unidade})` : ''))}
        valor={valor == null ? '' : String(valor)}
        onChange={(t) => {
          if (t === '') return onChange(undefined);
          const n = tipo === 'INTEIRO' ? parseInt(t, 10) : Number(String(t).replace(',', '.'));
          onChange(Number.isFinite(n) ? n : undefined);
        }}
        teclado={tipo === 'INTEIRO' ? 'numeric' : 'decimal-pad'}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
        placeholder={placeholder}
      />
    );
  }

  if (tipo === 'BOOLEANO') {
    return (
      <ListaOpcoes
        label={label || undefined}
        opcoes={[
          { valor: 'true', rotulo: 'Sim' },
          { valor: 'false', rotulo: 'Não' },
        ]}
        valor={valor === true ? 'true' : valor === false ? 'false' : undefined}
        onChange={(v) => {
          onChange(v === 'true');
          onRespostaRapida?.();
        }}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
      />
    );
  }

  if (tipo === 'SELECAO_UNICA') {
    const lista = pergunta.opcoes ?? [];
    return (
      <ListaOpcoes
        label={label || undefined}
        opcoes={lista.map((o) => ({ valor: String(o.valor), rotulo: o.rotulo }))}
        valor={valor != null ? String(valor) : undefined}
        onChange={(v) => {
          onChange(Array.isArray(v) ? v[0] : v);
          onRespostaRapida?.();
        }}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
      />
    );
  }

  if (tipo === 'SELECAO_MULTIPLA') {
    const lista = pergunta.opcoes ?? [];
    const selecionados = Array.isArray(valor) ? valor.map(String) : [];
    return (
      <ListaOpcoes
        label={label || undefined}
        opcoes={lista.map((o) => ({ valor: String(o.valor), rotulo: o.rotulo }))}
        valor={selecionados}
        multiplo
        onChange={(v) => onChange(Array.isArray(v) ? v : [v])}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
      />
    );
  }

  if (tipo === 'GPS') {
    return (
      <CampoGps
        label={label}
        valor={valor}
        onChange={(v) => {
          onChange(v);
          onRespostaRapida?.();
        }}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
      />
    );
  }

  if (tipo === 'MATRIZ') {
    return (
      <CampoMatriz
        label={label}
        pergunta={pergunta}
        valor={valor}
        onChange={onChange}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
      />
    );
  }

  if (tipo === 'FOTO' || tipo === 'AUDIO' || tipo === 'VIDEO') {
    return (
      <CampoMidia
        tipo={tipo}
        label={label || pergunta.rotulo}
        valor={valor}
        onChange={(v) => {
          onChange(v);
          if (v) onRespostaRapida?.();
        }}
        ajuda={compacto ? undefined : ajuda}
        erro={erro}
        propriedadeId={propriedadeId}
      />
    );
  }

  if (tipo === 'DATA' || tipo === 'HORA' || tipo === 'DATA_HORA') {
    return (
      <CampoDataHora
        modo={tipo}
        valor={valor}
        onChange={(v) => onChange(v)}
        erro={erro}
        onEscolhaRapida={onRespostaRapida}
      />
    );
  }

  return (
    <Campo
      label={label || pergunta.rotulo}
      valor={String(valor ?? '')}
      onChange={onChange}
      ajuda={ajuda}
      erro={erro}
      placeholder={placeholder}
      maxLength={pergunta.maximo ?? undefined}
    />
  );
}

/** MATRIZ da API: objeto { [linha.codigo]: opcao.valor | opcao.valor[] }. */
function CampoMatriz({
  label, pergunta, valor, onChange, ajuda, erro,
}: {
  label: string;
  pergunta: PerguntaSchema;
  valor: unknown;
  onChange: (v: unknown) => void;
  ajuda?: string;
  erro?: string;
}) {
  const linhas = [...(pergunta.linhas ?? [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const opcoes = (pergunta.opcoes ?? []).map((o) => ({ valor: String(o.valor), rotulo: o.rotulo }));
  const multi = Boolean(pergunta.matriz_multipla);
  const atual = (valor && typeof valor === 'object' && !Array.isArray(valor))
    ? { ...(valor as Record<string, unknown>) }
    : {};

  const setLinha = (codigoLinha: string, escolha: string | string[]) => {
    onChange({ ...atual, [codigoLinha]: escolha });
  };

  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? <Text style={[type.bodyStrong, { marginBottom: spacing.xs }]}>{label}</Text> : null}
      {ajuda ? <Text style={[type.caption, { marginBottom: spacing.sm }]}>{ajuda}</Text> : null}

      {linhas.map((linha) => {
        const vLinha = atual[linha.codigo];
        return (
          <View key={linha.codigo} style={{ marginBottom: spacing.md }}>
            <ListaOpcoes
              label={linha.rotulo}
              opcoes={opcoes}
              multiplo={multi}
              valor={
                multi
                  ? (Array.isArray(vLinha) ? vLinha.map(String) : [])
                  : vLinha != null ? String(vLinha) : undefined
              }
              onChange={(v) => setLinha(linha.codigo, v)}
            />
          </View>
        );
      })}

      {erro ? <Text style={[type.caption, { color: colors.terra }]}>{erro}</Text> : null}
    </View>
  );
}

function CampoMidia({
  tipo, label, valor, onChange, ajuda, erro, propriedadeId,
}: {
  tipo: 'FOTO' | 'AUDIO' | 'VIDEO' | string;
  label: string;
  valor: unknown;
  onChange: (v: unknown) => void;
  ajuda?: string;
  erro?: string;
  propriedadeId?: string | null;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [falhaMidia, setFalhaMidia] = useState<string | null>(null);
  const midia = (valor && typeof valor === 'object' && 'uri_local' in (valor as object))
    ? valor as MidiaResposta
    : null;

  const registrar = async (arquivo: ArquivoSelecionado | null) => {
    if (!arquivo) return;
    let clientUuid: string | undefined;
    if (propriedadeId) {
      try {
        const ids = await anexarArquivos(propriedadeId, [arquivo]);
        clientUuid = ids[0];
      } catch { /* payload ainda guarda o arquivo local */ }
    }
    onChange({ ...arquivoParaResposta(arquivo), client_uuid: clientUuid });
  };

  const acao = async (fn: () => Promise<ArquivoSelecionado | null>, tituloErro: string) => {
    if (ocupado) return;
    setOcupado(true);
    setFalhaMidia(null);
    try {
      const arquivo = await fn();
      if (arquivo) await registrar(arquivo);
    } catch (e: any) {
      setFalhaMidia(`${tituloErro}: ${e?.message ?? 'não foi possível anexar.'}`);
    } finally {
      setOcupado(false);
    }
  };

  const limpar = () => onChange(undefined);

  const dica =
    ajuda
    || (tipo === 'FOTO' ? 'Tire uma foto ou escolha da galeria.'
      : tipo === 'VIDEO' ? 'Grave ou selecione um vídeo curto.'
        : 'Selecione um arquivo de áudio.');

  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={[type.bodyStrong, { marginBottom: spacing.xs }]}>{label}</Text>
      <Text style={[type.caption, { marginBottom: spacing.sm }]}>{dica}</Text>

      <Card style={{ padding: spacing.md, marginBottom: spacing.sm }}>
        {midia ? (
          <View style={{ gap: spacing.sm }}>
            {midia.uri_thumb || (tipo === 'FOTO' && midia.uri_local) ? (
              <Image
                source={{ uri: midia.uri_thumb || midia.uri_local }}
                style={{ width: '100%', height: 180, borderRadius: radius.sm, backgroundColor: colors.areia }}
                resizeMode="cover"
              />
            ) : (
              <View style={{
                height: 88,
                borderRadius: radius.sm,
                backgroundColor: colors.areia,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: spacing.md,
              }}>
                <Text style={[type.bodyStrong, { textAlign: 'center' }]}>{midia.nome_arquivo}</Text>
                <Text style={type.caption}>
                  {tipo === 'VIDEO' ? 'Vídeo anexado' : tipo === 'AUDIO' ? 'Áudio anexado' : 'Arquivo anexado'}
                </Text>
              </View>
            )}
            <Text style={type.caption} numberOfLines={1}>{midia.nome_arquivo}</Text>
            <Pressable onPress={limpar} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
              <Text style={[type.caption, { color: colors.terra, fontFamily: 'IBMPlexSans_600SemiBold' }]}>Remover</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{
            minHeight: 96,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: erro ? colors.terra : colors.linha,
            borderRadius: radius.md,
            backgroundColor: colors.papel,
            padding: spacing.md,
          }}>
            <Text style={[type.caption, { textAlign: 'center' }]}>
              {tipo === 'FOTO' ? 'Nenhuma foto ainda' : tipo === 'VIDEO' ? 'Nenhum vídeo ainda' : 'Nenhum áudio ainda'}
            </Text>
          </View>
        )}
      </Card>

      {ocupado ? <ActivityIndicator color={colors.folha} style={{ marginBottom: spacing.sm }} /> : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {tipo === 'FOTO' ? (
          <>
            <Botao titulo="Tirar foto" onPress={() => acao(capturarFoto, 'Câmera')} style={{ flex: 1, minWidth: 140 }} carregando={ocupado} />
            <Botao titulo="Galeria" variante="secundario" onPress={() => acao(selecionarDaGaleria, 'Galeria')} style={{ flex: 1, minWidth: 140 }} carregando={ocupado} />
          </>
        ) : null}
        {tipo === 'VIDEO' ? (
          <Botao titulo="Capturar vídeo" onPress={() => acao(capturarVideo, 'Vídeo')} style={{ flex: 1 }} carregando={ocupado} />
        ) : null}
        {tipo === 'AUDIO' ? (
          <Botao titulo="Selecionar áudio" onPress={() => acao(selecionarAudio, 'Áudio')} style={{ flex: 1 }} carregando={ocupado} />
        ) : null}
      </View>

      {falhaMidia ? <Text style={[type.caption, { color: colors.terra, marginTop: spacing.xs }]}>{falhaMidia}</Text> : null}
      {erro ? <Text style={[type.caption, { color: colors.terra, marginTop: spacing.xs }]}>{erro}</Text> : null}
    </View>
  );
}

function lerCoordenada(texto: string): number | null {
  const n = Number(texto.trim().replace(',', '.'));
  return texto.trim() && Number.isFinite(n) ? n : null;
}

function CampoGps({
  label, valor, onChange, ajuda, erro,
}: {
  label: string;
  valor: unknown;
  onChange: (v: unknown) => void;
  ajuda?: string;
  erro?: string;
}) {
  const [capturando, setCapturando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [latTexto, setLatTexto] = useState('');
  const [lonTexto, setLonTexto] = useState('');
  const [erroManual, setErroManual] = useState<string | null>(null);
  const ponto = (valor && typeof valor === 'object')
    ? valor as { latitude?: number; longitude?: number; precisao_m?: number; origem?: string }
    : null;
  const lat = ponto?.latitude;
  const lon = ponto?.longitude;

  const capturar = async () => {
    setCapturando(true);
    setFalha(null);
    try {
      const c = await capturarCoordenada({ precisaoAlvoM: 15 });
      onChange({
        latitude: c.latitude,
        longitude: c.longitude,
        altitude: c.altitude,
        precisao_m: c.precisaoM,
        capturado_em: c.capturadoEm.toISOString(),
      });
      setManual(false);
    } catch (e: any) {
      setFalha(`${e?.message ?? 'Não foi possível obter a posição.'} Tente em área aberta ou digite as coordenadas.`);
    } finally {
      setCapturando(false);
    }
  };

  const salvarManual = () => {
    const la = lerCoordenada(latTexto);
    const lo = lerCoordenada(lonTexto);
    if (la == null || la < -90 || la > 90) return setErroManual('Latitude inválida. Use graus decimais, ex.: -10.1849');
    if (lo == null || lo < -180 || lo > 180) return setErroManual('Longitude inválida. Use graus decimais, ex.: -48.3336');
    setErroManual(null);
    setFalha(null);
    onChange({ latitude: la, longitude: lo, capturado_em: new Date().toISOString(), origem: 'manual' });
    setManual(false);
  };

  return (
    <View style={{ marginBottom: spacing.lg }}>
      {label ? <Text style={[type.bodyStrong, { marginBottom: spacing.xs }]}>{label}</Text> : null}
      {ajuda ? <Text style={[type.caption, { marginBottom: spacing.sm }]}>{ajuda}</Text> : null}
      <Card style={{ padding: 0, overflow: 'hidden', marginBottom: spacing.sm }}>
        {lat != null && lon != null ? (
          <MapaCoordenadas
            latitude={lat}
            longitude={lon}
            onPress={(c) => onChange({ ...(ponto || {}), ...c, precisao_m: undefined })}
          />
        ) : (
          <View style={{ height: 140, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.fundoProfundo }}>
            {capturando ? <ActivityIndicator color={colors.primaria} /> : null}
            <Text style={[type.caption, { textAlign: 'center', paddingHorizontal: spacing.md }]}>
              {capturando ? 'Buscando sinal GPS…' : 'Nenhuma coordenada registrada'}
            </Text>
          </View>
        )}
      </Card>

      {lat != null && lon != null ? (
        <Text style={[type.caption, { marginBottom: spacing.sm }]}>
          {formatarCoordenada(lat, lon)}
          {ponto?.origem === 'manual' ? ' · digitada' : ` · precisão ${ponto?.precisao_m?.toFixed?.(0) ?? '—'} m`}
        </Text>
      ) : null}

      <Botao
        titulo={lat != null ? 'Capturar de novo' : 'Capturar GPS'}
        onPress={capturar}
        carregando={capturando}
        variante={lat != null ? 'secundario' : 'primario'}
      />

      {falha ? <Text style={[type.caption, { color: colors.terra, marginTop: spacing.sm }]}>{falha}</Text> : null}

      {manual ? (
        <View style={{ marginTop: spacing.md }}>
          <Campo label="Latitude" valor={latTexto} onChange={setLatTexto} placeholder="-10.184900" teclado="numeric" />
          <Campo label="Longitude" valor={lonTexto} onChange={setLonTexto} placeholder="-48.333600" teclado="numeric" />
          {erroManual ? <Text style={[type.caption, { color: colors.terra, marginBottom: spacing.sm }]}>{erroManual}</Text> : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Botao titulo="Cancelar" variante="secundario" onPress={() => { setManual(false); setErroManual(null); }} style={{ flex: 1 }} />
            <Botao titulo="Usar coordenadas" onPress={salvarManual} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Pressable
          onPress={() => {
            setLatTexto(lat != null ? String(lat) : '');
            setLonTexto(lon != null ? String(lon) : '');
            setManual(true);
          }}
          hitSlop={8}
          style={{ alignSelf: 'center', paddingVertical: spacing.sm, marginTop: spacing.xs }}
          accessibilityRole="button"
        >
          <Text style={[type.caption, { color: colors.primaria, fontFamily: 'IBMPlexSans_600SemiBold' }]}>
            Sem sinal? Digitar coordenadas
          </Text>
        </Pressable>
      )}

      {erro ? <Text style={[type.caption, { color: colors.terra, marginTop: spacing.xs }]}>{erro}</Text> : null}
    </View>
  );
}

export function EtapaSecao({
  secao,
  condicoes,
  dados,
  setValor,
  erros,
  propriedadeId,
}: {
  secao: SecaoSchema;
  condicoes?: CondicaoSchema[];
  dados: Record<string, unknown>;
  setValor: (codigo: string, valor: unknown) => void;
  erros: Record<string, string>;
  propriedadeId?: string | null;
}) {
  const perguntas = (secao.perguntas ?? [])
    .slice()
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
    .filter((p) => visivel(p.codigo, condicoes, dados));

  return (
    <View>
      {secao.descricao ? (
        <Text style={[type.caption, { marginBottom: spacing.lg }]}>{secao.descricao}</Text>
      ) : null}
      {perguntas.map((p) => (
        <PerguntaField
          key={p.codigo}
          pergunta={p}
          valor={dados[p.codigo]}
          dados={dados}
          propriedadeId={propriedadeId}
          erro={erros[p.codigo]}
          onChange={(v) => setValor(p.codigo, v)}
        />
      ))}
      {perguntas.length === 0 ? (
        <Text style={type.caption}>Nenhuma pergunta visível nesta seção.</Text>
      ) : null}
    </View>
  );
}

/** Valida uma única pergunta (fluxo ágil pergunta-a-pergunta). */
export function validarPergunta(
  p: PerguntaSchema,
  condicoes: CondicaoSchema[] | undefined,
  dados: Record<string, unknown>,
): string | null {
  const fake: SecaoSchema = { titulo: '', perguntas: [p] };
  const erros = validarSecao(fake, condicoes, dados);
  return erros[p.codigo] ?? null;
}

export function validarSecao(
  secao: SecaoSchema,
  condicoes: CondicaoSchema[] | undefined,
  dados: Record<string, unknown>,
): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const p of secao.perguntas ?? []) {
    if (!visivel(p.codigo, condicoes, dados)) continue;
    const v = dados[p.codigo];
    const tipo = String(p.tipo || 'TEXTO').toUpperCase();
    const obrig = obrigatorioEfetivo(p, condicoes, dados);

    if (tipo === 'MATRIZ') {
      if (obrig && !matrizCompleta(p, v)) {
        erros[p.codigo] = 'Marque uma opção em cada item da matriz.';
      }
      continue;
    }

    if (obrig && estaVazio(v)) erros[p.codigo] = 'Campo obrigatório.';

    if (typeof v === 'number') {
      if (p.minimo != null && v < p.minimo) erros[p.codigo] = `Mínimo: ${p.minimo}`;
      if (p.maximo != null && v > p.maximo) erros[p.codigo] = `Máximo: ${p.maximo}`;
    }

    if (typeof v === 'string') {
      const len = v.trim().length;
      if (p.minimo != null && len < p.minimo) {
        erros[p.codigo] = `Precisa ter ao menos ${p.minimo} caracteres.`;
      }
      if (p.maximo != null && v.length > p.maximo) {
        erros[p.codigo] = `Máximo de ${p.maximo} caracteres.`;
      }
      if (p.regex) {
        try {
          if (!new RegExp(p.regex).test(v)) erros[p.codigo] = 'Formato inválido.';
        } catch { /* regex inválida no schema */ }
      }
    }
  }
  return erros;
}
