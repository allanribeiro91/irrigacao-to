export interface CatalogDataPayload {
  // Identificação e classificação
  NO_CONJUNTO_DADO: string;
  DS_DESCRICAO: string;
  CO_TP_DADO: number;
  CO_TEMA: number | null;

  // Procedência e acesso
  NO_FONTE: string;
  DS_ORIGEM: string | null;
  DS_IDENTIFICADOR_ORIGEM: string | null;
  DS_URL_FONTE: string | null;
  DS_URL_ACESSO: string | null;
  NO_FORMATO: string | null;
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
  DS_OBSERVACOES: string | null;
}

export interface CatalogData extends CatalogDataPayload {
  // Identificação
  CO_SEQ_CATALOGO_DADO: number;

  // Armazenamento do arquivo
  NO_ARQUIVO: string | null;
  DS_OBJECT_KEY: string | null;
  NU_TAMANHO_BYTES: number | null;
  DS_CONTENT_TYPE: string | null;
  DS_CHECKSUM: string | null;
  DT_UPLOAD: string | null;

  // Auditoria
  DT_REGISTRO: string;
  CO_USUARIO_REGISTRO: number;
  DT_ATUALIZACAO: string;
  CO_USUARIO_ATUALIZACAO: number;
  ST_REGISTRO_ATIVO: number;
}
