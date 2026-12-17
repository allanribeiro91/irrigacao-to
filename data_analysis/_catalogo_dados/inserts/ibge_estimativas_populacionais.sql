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
    DS_URL_FONTE,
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
    'ibge_estimativas_populacionais',
    'Estimativas Populacionais',
    'Estimativas anuais da população residente municipal, em pessoas, provenientes da tabela SIDRA 6579.',
    10,
    20,
    'IBGE',
    'SIDRA / Estimativas Populacionais',
    '6579',
    'https://sidra.ibge.gov.br/tabela/6579',
    27,
    '2001-01-01',
    '2026-12-31',
    '139 municípios (conforme recorte do arquivo de origem)',
    'Município / ano',
    'A série contém estimativas, não resultados censitários. Anos ausentes não são preenchidos: 2007, 2010, 2022, 2023. Os símbolos SIDRA e valores originais são preservados; valores indisponíveis, não aplicáveis e sigilosos não são imputados.',
    '2026-12-17T02:50:01.902424+00:00',
    '{"notebook": "populacao/ibge_estimativas_populacionais/ntb_estimativas_populacionais.ipynb", "tabelas_sidra": [6579], "quantidade_municipios": 139, "anos_disponiveis": [2001, 2002, 2003, 2004, 2005, 2006, 2008, 2009, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2024, 2025, 2026], "anos_ausentes": [2007, 2010, 2022, 2023], "unidade_medida": "Pessoas", "arquivo_origem": "tabela6579.csv"}'::jsonb,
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
    DS_URL_FONTE = EXCLUDED.DS_URL_FONTE,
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
    'estimativas_populacionais',
    34,
    'estimativas_populacionais.parquet',
    'Estimativas municipais da população residente.',
    'parquet',
    NULL,
    NULL,
    41044,
    'application/vnd.apache.parquet',
    'bf67fb7b4660d149f8a31583ff463dc0b6af7109db58c15d50389a45c2a42d42',
    NULL,
    3058,
    6,
    1,
    NULL,
    '{"compressao": "snappy", "chave_logica": ["cod_ibge", "ano"], "colunas": [{"nome": "cod_ibge", "tipo": "large_string"}, {"nome": "municipio", "tipo": "large_string"}, {"nome": "ano", "tipo": "int32"}, {"nome": "populacao_estimada", "tipo": "int64"}, {"nome": "valor_original", "tipo": "large_string"}, {"nome": "status_valor", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'
          AND a.CO_IDENTIFICADOR = 'estimativas_populacionais'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM 'bf67fb7b4660d149f8a31583ff463dc0b6af7109db58c15d50389a45c2a42d42' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 41044 OR a.NO_ARQUIVO IS DISTINCT FROM 'estimativas_populacionais.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_estimativas_populacionais', 'estimativas_populacionais';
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
    'estimativas_populacionais_dicionario',
    35,
    'estimativas_populacionais_dicionario.parquet',
    'Dicionário de dados das estimativas populacionais.',
    'parquet',
    NULL,
    NULL,
    6167,
    'application/vnd.apache.parquet',
    'e81cd8e09e710c54b8bd047f935bef94c1f65f14d5f277fca0d78d3481692cd6',
    NULL,
    6,
    9,
    2,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "campo", "tipo": "large_string"}, {"nome": "descricao", "tipo": "large_string"}, {"nome": "origem", "tipo": "large_string"}, {"nome": "regra_tratamento", "tipo": "large_string"}, {"nome": "tipo_dado", "tipo": "large_string"}, {"nome": "chave_primaria", "tipo": "bool"}, {"nome": "aceita_nulo", "tipo": "bool"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'
          AND a.CO_IDENTIFICADOR = 'estimativas_populacionais_dicionario'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM 'e81cd8e09e710c54b8bd047f935bef94c1f65f14d5f277fca0d78d3481692cd6' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 6167 OR a.NO_ARQUIVO IS DISTINCT FROM 'estimativas_populacionais_dicionario.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_estimativas_populacionais', 'estimativas_populacionais_dicionario';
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
    'estimativas_populacionais_fontes',
    36,
    'estimativas_populacionais_fontes.parquet',
    'Metadados e notas da fonte das estimativas populacionais.',
    'parquet',
    NULL,
    NULL,
    13843,
    'application/vnd.apache.parquet',
    '17a92133462cb94e69efbfef7c993cba5ea34cb04075f881648f953a47636901',
    NULL,
    1,
    8,
    3,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "arquivo", "tipo": "large_string"}, {"nome": "tabela", "tipo": "int64"}, {"nome": "titulo", "tipo": "large_string"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "unidade_nominal", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "registros", "tipo": "int64"}, {"nome": "notas", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_estimativas_populacionais'
          AND a.CO_IDENTIFICADOR = 'estimativas_populacionais_fontes'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '17a92133462cb94e69efbfef7c993cba5ea34cb04075f881648f953a47636901' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 13843 OR a.NO_ARQUIVO IS DISTINCT FROM 'estimativas_populacionais_fontes.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_estimativas_populacionais', 'estimativas_populacionais_fontes';
    END IF;
END;
$catalogo$;
