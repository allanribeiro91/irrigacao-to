-- Fragmento gerado automaticamente; executar via agregar_inserts.py.

-- Cadastrar metadados antes do upload pelo Portal de Dados.

INSERT INTO TB_CATALOGO (
    CO_IDENTIFICADOR,
    NO_CONJUNTO_DADO,
    DS_DESCRICAO,
    CO_TP_DADO,
    CO_TEMA,
    NO_FONTE,
    DS_ORIGEM,
    DS_IDENTIFICADOR_ORIGEM,
    CO_PERIODICIDADE,
    DT_REFERENCIA_INICIO,
    DT_REFERENCIA_FIM,
    DS_ABRANGENCIA_TERRITORIAL,
    DS_GRANULARIDADE,
    DS_LIMITACOES,
    DT_TRATAMENTO,
    DS_METADADOS,
    CO_USUARIO_REGISTRO,
    CO_USUARIO_ATUALIZACAO
) VALUES (
    'ibge_censo17',
    'Censo Agropecuário 2017',
    'Dados municipais do Censo Agropecuário 2017, consolidados a partir das tabelas SIDRA 6754, 6857, 6858 e 6859, preservando classificações, unidades e notas metodológicas.',
    10,
    16,
    'IBGE',
    'SIDRA / Censo Agropecuário 2017',
    '6754, 6857, 6858, 6859',
    28,
    '2017-01-01',
    '2017-12-31',
    '139 municípios (conforme recorte dos arquivos de origem)',
    'Município / ano / tabela / variável / pares de classificação',
    'Diagnóstico histórico, não representa a situação atual. Não somar indiscriminadamente totais, subtotais ou métodos de irrigação; um estabelecimento pode utilizar mais de um método. As tabelas podem representar o mesmo universo sob classificações distintas. Valores sigilosos, indisponíveis e faixas não são imputados.',
    '2026-12-17T02:26:57.791744+00:00',
    '{"notebook": "agropecuaria/ibge_censo17/ntb_censo17.ipynb", "tabelas_sidra": [6754, 6857, 6858, 6859], "quantidade_municipios": 139, "referencia_areas_irrigadas": {"inicio": "2016-10-01", "fim": "2017-09-30"}}'::jsonb,
    current_setting('portal.catalogo_usuario_id')::bigint,
    current_setting('portal.catalogo_usuario_id')::bigint
)
ON CONFLICT (CO_IDENTIFICADOR) DO UPDATE SET
    NO_CONJUNTO_DADO = EXCLUDED.NO_CONJUNTO_DADO,
    DS_DESCRICAO = EXCLUDED.DS_DESCRICAO,
    CO_TP_DADO = EXCLUDED.CO_TP_DADO,
    CO_TEMA = EXCLUDED.CO_TEMA,
    NO_FONTE = EXCLUDED.NO_FONTE,
    DS_ORIGEM = EXCLUDED.DS_ORIGEM,
    DS_IDENTIFICADOR_ORIGEM = EXCLUDED.DS_IDENTIFICADOR_ORIGEM,
    CO_PERIODICIDADE = EXCLUDED.CO_PERIODICIDADE,
    DT_REFERENCIA_INICIO = EXCLUDED.DT_REFERENCIA_INICIO,
    DT_REFERENCIA_FIM = EXCLUDED.DT_REFERENCIA_FIM,
    DS_ABRANGENCIA_TERRITORIAL = EXCLUDED.DS_ABRANGENCIA_TERRITORIAL,
    DS_GRANULARIDADE = EXCLUDED.DS_GRANULARIDADE,
    DS_LIMITACOES = EXCLUDED.DS_LIMITACOES,
    DT_TRATAMENTO = EXCLUDED.DT_TRATAMENTO,
    DS_METADADOS = EXCLUDED.DS_METADADOS,
    DT_ATUALIZACAO = CURRENT_TIMESTAMP,
    CO_USUARIO_ATUALIZACAO = EXCLUDED.CO_USUARIO_ATUALIZACAO;

INSERT INTO TB_CATALOGO_ARQUIVO (
    CO_IDENTIFICADOR,
    CO_TP_ARQUIVO,
    NO_ARQUIVO,
    DS_DESCRICAO,
    NO_FORMATO,
    NO_BUCKET,
    DS_OBJECT_KEY,
    NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE,
    DS_CHECKSUM,
    DT_UPLOAD,
    NU_REGISTROS,
    NU_COLUNAS,
    NU_ORDEM,
    DS_OBSERVACOES,
    DS_METADADOS,
    CO_CATALOGO,
    CO_USUARIO_REGISTRO,
    CO_USUARIO_ATUALIZACAO
) VALUES (
    'censo17',
    34,
    'censo17.parquet',
    'Dados municipais consolidados do Censo Agropecuário 2017.',
    'parquet',
    NULL,
    NULL,
    197487,
    'application/vnd.apache.parquet',
    '001bbf5f2a4c5e3c5043e424b62208d3b7856bb25422f301e6b0edc892c17c1d',
    NULL,
    144384,
    19,
    1,
    NULL,
    '{"compressao": "snappy", "chave_logica": ["cod_ibge", "ano", "tabela", "variavel", "item_n1", "item_n2", "item_n3", "item_n4", "item_n5", "item_n6", "item_n7", "item_n8", "item_n9", "item_n10"], "colunas": [{"nome": "cod_ibge", "tipo": "large_string"}, {"nome": "municipio", "tipo": "large_string"}, {"nome": "ano", "tipo": "int32"}, {"nome": "tabela", "tipo": "int32"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "item_n2", "tipo": "large_string"}, {"nome": "item_n3", "tipo": "large_string"}, {"nome": "item_n4", "tipo": "large_string"}, {"nome": "item_n5", "tipo": "large_string"}, {"nome": "item_n6", "tipo": "large_string"}, {"nome": "item_n7", "tipo": "large_string"}, {"nome": "item_n8", "tipo": "large_string"}, {"nome": "item_n9", "tipo": "large_string"}, {"nome": "item_n10", "tipo": "large_string"}, {"nome": "unidade_medida", "tipo": "large_string"}, {"nome": "valor_original", "tipo": "large_string"}, {"nome": "valor", "tipo": "double"}, {"nome": "status_valor", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo17'),
    current_setting('portal.catalogo_usuario_id')::bigint,
    current_setting('portal.catalogo_usuario_id')::bigint
)
ON CONFLICT (CO_CATALOGO, CO_IDENTIFICADOR) DO UPDATE SET
    CO_TP_ARQUIVO = EXCLUDED.CO_TP_ARQUIVO,
    NO_ARQUIVO = EXCLUDED.NO_ARQUIVO,
    DS_DESCRICAO = EXCLUDED.DS_DESCRICAO,
    NO_FORMATO = EXCLUDED.NO_FORMATO,
    NU_TAMANHO_BYTES = EXCLUDED.NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE = EXCLUDED.DS_CONTENT_TYPE,
    DS_CHECKSUM = EXCLUDED.DS_CHECKSUM,
    NU_REGISTROS = EXCLUDED.NU_REGISTROS,
    NU_COLUNAS = EXCLUDED.NU_COLUNAS,
    NU_ORDEM = EXCLUDED.NU_ORDEM,
    DS_OBSERVACOES = EXCLUDED.DS_OBSERVACOES,
    DS_METADADOS = EXCLUDED.DS_METADADOS,
    NO_BUCKET = TB_CATALOGO_ARQUIVO.NO_BUCKET,
    DS_OBJECT_KEY = TB_CATALOGO_ARQUIVO.DS_OBJECT_KEY,
    DT_UPLOAD = TB_CATALOGO_ARQUIVO.DT_UPLOAD,
    DT_ATUALIZACAO = CURRENT_TIMESTAMP,
    CO_USUARIO_ATUALIZACAO = EXCLUDED.CO_USUARIO_ATUALIZACAO
WHERE TB_CATALOGO_ARQUIVO.DT_UPLOAD IS NULL OR (TB_CATALOGO_ARQUIVO.DS_CHECKSUM IS NOT DISTINCT FROM EXCLUDED.DS_CHECKSUM AND TB_CATALOGO_ARQUIVO.NU_TAMANHO_BYTES IS NOT DISTINCT FROM EXCLUDED.NU_TAMANHO_BYTES AND TB_CATALOGO_ARQUIVO.NO_ARQUIVO IS NOT DISTINCT FROM EXCLUDED.NO_ARQUIVO AND TB_CATALOGO_ARQUIVO.NO_FORMATO IS NOT DISTINCT FROM EXCLUDED.NO_FORMATO AND TB_CATALOGO_ARQUIVO.DS_CONTENT_TYPE IS NOT DISTINCT FROM EXCLUDED.DS_CONTENT_TYPE);

DO $catalogo$
BEGIN
    IF EXISTS (
        SELECT 1 FROM TB_CATALOGO_ARQUIVO a
        JOIN TB_CATALOGO c ON c.CO_SEQ_CATALOGO = a.CO_CATALOGO
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo17'
          AND a.CO_IDENTIFICADOR = 'censo17'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '001bbf5f2a4c5e3c5043e424b62208d3b7856bb25422f301e6b0edc892c17c1d' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 197487 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo17.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo17', 'censo17';
    END IF;
END;
$catalogo$;

INSERT INTO TB_CATALOGO_ARQUIVO (
    CO_IDENTIFICADOR,
    CO_TP_ARQUIVO,
    NO_ARQUIVO,
    DS_DESCRICAO,
    NO_FORMATO,
    NO_BUCKET,
    DS_OBJECT_KEY,
    NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE,
    DS_CHECKSUM,
    DT_UPLOAD,
    NU_REGISTROS,
    NU_COLUNAS,
    NU_ORDEM,
    DS_OBSERVACOES,
    DS_METADADOS,
    CO_CATALOGO,
    CO_USUARIO_REGISTRO,
    CO_USUARIO_ATUALIZACAO
) VALUES (
    'censo17_dicionario',
    35,
    'censo17_dicionario.parquet',
    'Dicionário de dados do Censo Agropecuário 2017.',
    'parquet',
    NULL,
    NULL,
    6407,
    'application/vnd.apache.parquet',
    '800d39e74cb0d649476eae2f1691f7492898be4ecaa4e177ee8fcd03f5373225',
    NULL,
    19,
    9,
    2,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "campo", "tipo": "large_string"}, {"nome": "descricao", "tipo": "large_string"}, {"nome": "origem", "tipo": "large_string"}, {"nome": "regra_tratamento", "tipo": "large_string"}, {"nome": "tipo_dado", "tipo": "large_string"}, {"nome": "chave_primaria", "tipo": "bool"}, {"nome": "aceita_nulo", "tipo": "bool"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo17'),
    current_setting('portal.catalogo_usuario_id')::bigint,
    current_setting('portal.catalogo_usuario_id')::bigint
)
ON CONFLICT (CO_CATALOGO, CO_IDENTIFICADOR) DO UPDATE SET
    CO_TP_ARQUIVO = EXCLUDED.CO_TP_ARQUIVO,
    NO_ARQUIVO = EXCLUDED.NO_ARQUIVO,
    DS_DESCRICAO = EXCLUDED.DS_DESCRICAO,
    NO_FORMATO = EXCLUDED.NO_FORMATO,
    NU_TAMANHO_BYTES = EXCLUDED.NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE = EXCLUDED.DS_CONTENT_TYPE,
    DS_CHECKSUM = EXCLUDED.DS_CHECKSUM,
    NU_REGISTROS = EXCLUDED.NU_REGISTROS,
    NU_COLUNAS = EXCLUDED.NU_COLUNAS,
    NU_ORDEM = EXCLUDED.NU_ORDEM,
    DS_OBSERVACOES = EXCLUDED.DS_OBSERVACOES,
    DS_METADADOS = EXCLUDED.DS_METADADOS,
    NO_BUCKET = TB_CATALOGO_ARQUIVO.NO_BUCKET,
    DS_OBJECT_KEY = TB_CATALOGO_ARQUIVO.DS_OBJECT_KEY,
    DT_UPLOAD = TB_CATALOGO_ARQUIVO.DT_UPLOAD,
    DT_ATUALIZACAO = CURRENT_TIMESTAMP,
    CO_USUARIO_ATUALIZACAO = EXCLUDED.CO_USUARIO_ATUALIZACAO
WHERE TB_CATALOGO_ARQUIVO.DT_UPLOAD IS NULL OR (TB_CATALOGO_ARQUIVO.DS_CHECKSUM IS NOT DISTINCT FROM EXCLUDED.DS_CHECKSUM AND TB_CATALOGO_ARQUIVO.NU_TAMANHO_BYTES IS NOT DISTINCT FROM EXCLUDED.NU_TAMANHO_BYTES AND TB_CATALOGO_ARQUIVO.NO_ARQUIVO IS NOT DISTINCT FROM EXCLUDED.NO_ARQUIVO AND TB_CATALOGO_ARQUIVO.NO_FORMATO IS NOT DISTINCT FROM EXCLUDED.NO_FORMATO AND TB_CATALOGO_ARQUIVO.DS_CONTENT_TYPE IS NOT DISTINCT FROM EXCLUDED.DS_CONTENT_TYPE);

DO $catalogo$
BEGIN
    IF EXISTS (
        SELECT 1 FROM TB_CATALOGO_ARQUIVO a
        JOIN TB_CATALOGO c ON c.CO_SEQ_CATALOGO = a.CO_CATALOGO
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo17'
          AND a.CO_IDENTIFICADOR = 'censo17_dicionario'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '800d39e74cb0d649476eae2f1691f7492898be4ecaa4e177ee8fcd03f5373225' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 6407 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo17_dicionario.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo17', 'censo17_dicionario';
    END IF;
END;
$catalogo$;

INSERT INTO TB_CATALOGO_ARQUIVO (
    CO_IDENTIFICADOR,
    CO_TP_ARQUIVO,
    NO_ARQUIVO,
    DS_DESCRICAO,
    NO_FORMATO,
    NO_BUCKET,
    DS_OBJECT_KEY,
    NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE,
    DS_CHECKSUM,
    DT_UPLOAD,
    NU_REGISTROS,
    NU_COLUNAS,
    NU_ORDEM,
    DS_OBSERVACOES,
    DS_METADADOS,
    CO_CATALOGO,
    CO_USUARIO_REGISTRO,
    CO_USUARIO_ATUALIZACAO
) VALUES (
    'censo17_fontes',
    36,
    'censo17_fontes.parquet',
    'Metadados e notas das fontes do Censo Agropecuário 2017.',
    'parquet',
    NULL,
    NULL,
    16298,
    'application/vnd.apache.parquet',
    '314974da96628a7303d07e0f4af2d0d1d1694b500031e95c72172f8b73215590',
    NULL,
    7,
    10,
    3,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "arquivo", "tipo": "large_string"}, {"nome": "tabela", "tipo": "int64"}, {"nome": "titulo", "tipo": "large_string"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "unidade_nominal", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "classificacoes", "tipo": "large_string"}, {"nome": "registros", "tipo": "int64"}, {"nome": "registros_territoriais_excluidos", "tipo": "int64"}, {"nome": "notas", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo17'),
    current_setting('portal.catalogo_usuario_id')::bigint,
    current_setting('portal.catalogo_usuario_id')::bigint
)
ON CONFLICT (CO_CATALOGO, CO_IDENTIFICADOR) DO UPDATE SET
    CO_TP_ARQUIVO = EXCLUDED.CO_TP_ARQUIVO,
    NO_ARQUIVO = EXCLUDED.NO_ARQUIVO,
    DS_DESCRICAO = EXCLUDED.DS_DESCRICAO,
    NO_FORMATO = EXCLUDED.NO_FORMATO,
    NU_TAMANHO_BYTES = EXCLUDED.NU_TAMANHO_BYTES,
    DS_CONTENT_TYPE = EXCLUDED.DS_CONTENT_TYPE,
    DS_CHECKSUM = EXCLUDED.DS_CHECKSUM,
    NU_REGISTROS = EXCLUDED.NU_REGISTROS,
    NU_COLUNAS = EXCLUDED.NU_COLUNAS,
    NU_ORDEM = EXCLUDED.NU_ORDEM,
    DS_OBSERVACOES = EXCLUDED.DS_OBSERVACOES,
    DS_METADADOS = EXCLUDED.DS_METADADOS,
    NO_BUCKET = TB_CATALOGO_ARQUIVO.NO_BUCKET,
    DS_OBJECT_KEY = TB_CATALOGO_ARQUIVO.DS_OBJECT_KEY,
    DT_UPLOAD = TB_CATALOGO_ARQUIVO.DT_UPLOAD,
    DT_ATUALIZACAO = CURRENT_TIMESTAMP,
    CO_USUARIO_ATUALIZACAO = EXCLUDED.CO_USUARIO_ATUALIZACAO
WHERE TB_CATALOGO_ARQUIVO.DT_UPLOAD IS NULL OR (TB_CATALOGO_ARQUIVO.DS_CHECKSUM IS NOT DISTINCT FROM EXCLUDED.DS_CHECKSUM AND TB_CATALOGO_ARQUIVO.NU_TAMANHO_BYTES IS NOT DISTINCT FROM EXCLUDED.NU_TAMANHO_BYTES AND TB_CATALOGO_ARQUIVO.NO_ARQUIVO IS NOT DISTINCT FROM EXCLUDED.NO_ARQUIVO AND TB_CATALOGO_ARQUIVO.NO_FORMATO IS NOT DISTINCT FROM EXCLUDED.NO_FORMATO AND TB_CATALOGO_ARQUIVO.DS_CONTENT_TYPE IS NOT DISTINCT FROM EXCLUDED.DS_CONTENT_TYPE);

DO $catalogo$
BEGIN
    IF EXISTS (
        SELECT 1 FROM TB_CATALOGO_ARQUIVO a
        JOIN TB_CATALOGO c ON c.CO_SEQ_CATALOGO = a.CO_CATALOGO
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo17'
          AND a.CO_IDENTIFICADOR = 'censo17_fontes'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '314974da96628a7303d07e0f4af2d0d1d1694b500031e95c72172f8b73215590' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 16298 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo17_fontes.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo17', 'censo17_fontes';
    END IF;
END;
$catalogo$;
