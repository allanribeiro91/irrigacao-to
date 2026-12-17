// =========================================================
// ESTRUTURA DO FORMULÁRIO (DOCUMENTO COMPILADO)
// =========================================================

export type TipoPergunta =
  | "TEXTO"
  | "TEXTO_LONGO"
  | "NUMERO"
  | "INTEIRO"
  | "DATA"
  | "HORA"
  | "DATA_HORA"
  | "BOOLEANO"
  | "SELECAO_UNICA"
  | "SELECAO_MULTIPLA"
  | "MATRIZ"
  | "FOTO"
  | "AUDIO"
  | "VIDEO"
  | "GPS";

export type TipoOperadorCondicao =
  | "IGUAL"
  | "DIFERENTE"
  | "MAIOR"
  | "MAIOR_IGUAL"
  | "MENOR"
  | "MENOR_IGUAL"
  | "CONTEM"
  | "NAO_CONTEM"
  | "PREENCHIDO"
  | "NAO_PREENCHIDO";

export type TipoAcaoCondicao = "EXIBIR" | "OCULTAR" | "OBRIGAR";

export interface OpcaoPergunta {
  valor: string;
  rotulo: string;
  peso: number | null;
  permite_texto: boolean;
}

export interface LinhaMatriz {
  codigo: string;
  rotulo: string;
}

export interface PerguntaEstrutura {
  codigo: string;
  rotulo: string;
  tipo: TipoPergunta;
  obrigatorio: boolean;
  ajuda: string | null;
  regex: string | null;
  minimo: number | null;
  maximo: number | null;
  unidade: string | null;
  opcoes: OpcaoPergunta[];
  linhas: LinhaMatriz[];
}

export interface SecaoEstrutura {
  titulo: string;
  descricao: string | null;
  perguntas: PerguntaEstrutura[];
}

export interface CondicaoEstrutura {
  pergunta: string;
  origem: string;
  operador: TipoOperadorCondicao;
  valor: string | null;
  acao: TipoAcaoCondicao;
  grupo: number;
}

export interface EstruturaFormulario {
  contrato: number;
  codigo: string;
  nome: string;
  descricao: string | null;
  categoria: string | null;
  versao: number;
  tipos_usuario: number[];
  secoes: SecaoEstrutura[];
  condicoes: CondicaoEstrutura[];
}

export type RespostasColeta = Record<string, unknown>;

// =========================================================
// FORMULÁRIOS
// =========================================================

export interface ColetaFormularioData {
  CO_SEQ_FORMULARIO: number;
  DS_CODIGO: string;
  NO_FORMULARIO: string;
  DS_DESCRICAO: string | null;
  DS_CATEGORIA: string | null;
  DS_TIPOS_USUARIO: number[];
  NU_VERSAO_PUBLICADA: number | null;

  // Totais calculados
  NU_TOTAL_PERGUNTAS: number;
  NU_TOTAL_COLETAS: number;

  // Auditoria
  DT_REGISTRO: string;
  DT_ATUALIZACAO: string;
  ST_REGISTRO_ATIVO: number;
}

export interface ColetaFormularioVersaoData {
  CO_SEQ_FORMULARIO_VERSAO: number;
  CO_FORMULARIO: number;
  NU_VERSAO: number;
  CO_ST_VERSAO: number;
  DS_HASH: string;
  DS_NOTAS: string | null;
  DT_PUBLICACAO: string;
  DT_SUBSTITUICAO: string | null;
  DS_ESTRUTURA: EstruturaFormulario;
}

// =========================================================
// COLETAS
// =========================================================

export interface ColetaAnexoData {
  CO_SEQ_COLETA_ANEXO: number;
  DS_CLIENT_UUID: string;
  CO_COLETA: number;
  CO_TP_MIDIA: number;
  NO_ARQUIVO: string | null;
  NU_TAMANHO_BYTES: number | null;
  DS_CONTENT_TYPE: string | null;
  DS_CHECKSUM: string | null;
  DT_UPLOAD: string | null;
  CO_ST_ENVIO: number;
  NU_TENTATIVAS: number;
  DS_ERRO: string | null;
  DT_COLETA: string | null;
  DT_REGISTRO: string;
}

export interface ColetaData {
  CO_SEQ_COLETA: number;
  DS_CLIENT_UUID: string;
  CO_USUARIO: number;
  NO_USUARIO: string | null;
  NO_FORMULARIO: string | null;
  DS_DISPOSITIVO: string;
  CO_FORMULARIO_VERSAO: number;
  DS_CODIGO_FORMULARIO: string;
  NU_VERSAO_FORMULARIO: number;
  DT_COLETA: string;
  NU_LATITUDE: number | null;
  NU_LONGITUDE: number | null;
  NU_PRECISAO_GPS: number | null;
  NU_VERSAO: number;
  CO_ST_SINCRONIZACAO: number;
  DT_SINCRONIZACAO: string | null;
  NU_TOTAL_ANEXOS: number;

  // Auditoria
  DT_REGISTRO: string;
  DT_ATUALIZACAO: string;
  ST_REGISTRO_ATIVO: number;
}

export interface ColetaDetalheData extends ColetaData {
  DS_RESPOSTAS: RespostasColeta;
  DS_ESTRUTURA: EstruturaFormulario;
  ANEXOS: ColetaAnexoData[];
}

// =========================================================
// FILTROS
// =========================================================

export interface ColetaFiltros {
  formulario: string;
  dt_inicio: string;
  dt_fim: string;
}

// =========================================================
// MONITORAMENTO DO APLICATIVO
// =========================================================
export type SituacaoDispositivo = "CONECTADO" | "ENCERRADO" | "EXPIRADO";

export interface DispositivoMonitoradoData {
  CO_SEQ_SESSAO_DISPOSITIVO: number;
  CO_USUARIO: number;
  NO_USUARIO: string;
  DS_EMAIL: string;
  NO_TIPO_USUARIO: string;
  DS_DISPOSITIVO: string;
  NO_DISPOSITIVO: string | null;
  DS_PLATAFORMA: string | null;
  DS_VERSAO_APLICATIVO: string | null;
  SITUACAO: SituacaoDispositivo;
  DT_REGISTRO: string;
  DT_ULTIMO_ACESSO: string | null;
  DT_ULTIMA_SINCRONIZACAO: string | null;
  DT_EXPIRACAO: string;
  DT_REVOGACAO: string | null;
  NU_COLETAS: number;
  NU_LATITUDE: number | null;
  NU_LONGITUDE: number | null;
  NU_PRECISAO_M: number | null;
  DT_LOCALIZACAO: string | null;
  FORMULARIOS: FormularioNoAparelhoData[];
}

export interface FormularioNoAparelhoData {
  DS_CODIGO: string;
  NO_FORMULARIO: string | null;
  NU_VERSAO: number;
  NU_VERSAO_VIGENTE: number | null;
  ST_ATUALIZADO: boolean;
  DT_DOWNLOAD: string | null;
}

export interface AcessoAppData {
  CO_SEQ_COLETA_ACESSO: number;
  CO_USUARIO: number;
  NO_USUARIO: string;
  CO_SESSAO_DISPOSITIVO: number | null;
  CO_TP_EVENTO: number;
  NO_EVENTO: string;
  DS_DISPOSITIVO: string | null;
  NO_DISPOSITIVO: string | null;
  DS_PLATAFORMA: string | null;
  DS_VERSAO_APLICATIVO: string | null;
  DS_IP: string | null;
  DS_DETALHE: string | null;
  DS_LOTE: string | null;
  NU_RECEBIDOS: number | null;
  NU_GRAVADOS: number | null;
  NU_IGNORADOS: number | null;
  NU_ERROS: number | null;
  NU_LATITUDE: number | null;
  NU_LONGITUDE: number | null;
  NU_PRECISAO_M: number | null;
  DT_LOCALIZACAO: string | null;
  DT_REGISTRO: string;
}
