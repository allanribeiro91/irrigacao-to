export interface CatalogDataPayload {
  // Identificação e classificação
  CO_IDENTIFICADOR: string;
  NO_CONJUNTO_DADO: string;
  DS_DESCRICAO: string;
  CO_TP_DADO: number;
  CO_TEMA: number;

  // Procedência e acesso
  NO_FONTE: string;
  DS_ORIGEM: string | null;
  DS_IDENTIFICADOR_ORIGEM: string | null;
  DS_URL_FONTE: string | null;
  DS_URL_ACESSO: string | null;
  DS_LICENCA: string | null;

  // Atualização e referência
  CO_PERIODICIDADE: number | null;
  DT_ULTIMA_BUSCA: string | null;
  DT_ATUALIZACAO_FONTE: string | null;
  DT_REFERENCIA_INICIO: string | null;
  DT_REFERENCIA_FIM: string | null;

  // Cobertura e interpretação
  DS_ABRANGENCIA_TERRITORIAL: string | null;
  DS_GRANULARIDADE: string | null;
  DS_LIMITACOES: string | null;

  // Informações complementares
  DT_TRATAMENTO: string | null;
  DS_METADADOS: Record<string, unknown>;
  DS_OBSERVACOES: string | null;
}

export interface CatalogData extends CatalogDataPayload {
  // Identificação
  CO_SEQ_CATALOGO: number;

  // Auditoria
  DT_REGISTRO: string;
  CO_USUARIO_REGISTRO: number;
  DT_ATUALIZACAO: string;
  CO_USUARIO_ATUALIZACAO: number;
  ST_REGISTRO_ATIVO: number;
}

export interface CatalogFilePayload {
  CO_IDENTIFICADOR: string;
  CO_TP_ARQUIVO: number;
  DS_DESCRICAO: string | null;
  NU_REGISTROS: number | null;
  NU_COLUNAS: number | null;
  DS_METADADOS: Record<string, unknown>;
  NU_ORDEM: number;
  DS_OBSERVACOES: string | null;
}

export interface CatalogFile extends CatalogFilePayload {
  CO_SEQ_CATALOGO_ARQUIVO: number;
  CO_CATALOGO: number;
  NO_ARQUIVO: string;
  NO_FORMATO: string;
  NO_BUCKET: string;
  DS_OBJECT_KEY: string;
  NU_TAMANHO_BYTES: number;
  DS_CONTENT_TYPE: string;
  DS_CHECKSUM: string;
  DT_UPLOAD: string | null;
  DT_REGISTRO: string;
  CO_USUARIO_REGISTRO: number;
  DT_ATUALIZACAO: string;
  CO_USUARIO_ATUALIZACAO: number;
  ST_REGISTRO_ATIVO: number;
}
