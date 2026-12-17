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
    'ibge_pib_municipal',
    'Produto Interno Bruto dos Municípios (PIB Municipal)',
    'Série nacional do PIB municipal, PIB per capita, valor adicionado bruto por atividade, impostos líquidos de subsídios e atividades de maior VAB, conforme disponibilidade da fonte.',
    10,
    20,
    'IBGE',
    'PIB dos Municípios / bases de dados em XLSX',
    27,
    '2002-01-01',
    '2023-12-31',
    'Brasil — 5570 municípios distintos no período, conforme as bases de origem',
    'Município / ano',
    'Valores a preços correntes, sem deflacionamento ou imputação. Valores monetários em mil reais, exceto PIB per capita em reais por habitante. Somente PIB e PIB per capita foram publicados para 2022–2023 nas bases utilizadas. As atividades de maior VAB não constam na base 2002–2009. Ausências são preservadas como nulos; não são completados municípios inexistentes em anos anteriores.',
    '2026-12-17T02:33:49.855512+00:00',
    '{"notebook": "economia/ibge_pib_municipal/ntb_pib_municipal.ipynb", "arquivos_origem": ["PIB dos Municípios - base de dados 2002-2009.xlsx", "PIB dos Municípios - base de dados 2010-2023.xlsx"], "quantidade_municipios": 5570, "chave_logica": ["cod_ibge", "ano"], "precos": "correntes"}'::jsonb,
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
    'pib_municipal',
    34,
    'pib_municipal.parquet',
    'Série consolidada do PIB dos municípios.',
    'parquet',
    NULL,
    NULL,
    7825330,
    'application/vnd.apache.parquet',
    '2733a357588980589680ffb668ff6b114d31a7b4b1680a447ac10447a04480c6',
    NULL,
    122466,
    14,
    1,
    NULL,
    '{"compressao": "snappy", "chave_logica": ["cod_ibge", "ano"], "colunas": [{"nome": "cod_ibge", "tipo": "large_string"}, {"nome": "municipio", "tipo": "large_string"}, {"nome": "ano", "tipo": "int32"}, {"nome": "vab_agropecuaria_mil_rs", "tipo": "double"}, {"nome": "vab_industria_mil_rs", "tipo": "double"}, {"nome": "vab_servicos_mil_rs", "tipo": "double"}, {"nome": "vab_administracao_publica_mil_rs", "tipo": "double"}, {"nome": "vab_total_mil_rs", "tipo": "double"}, {"nome": "impostos_liquidos_mil_rs", "tipo": "double"}, {"nome": "pib_mil_rs", "tipo": "double"}, {"nome": "pib_per_capita_rs", "tipo": "double"}, {"nome": "atividade_maior_vab", "tipo": "large_string"}, {"nome": "atividade_segundo_maior_vab", "tipo": "large_string"}, {"nome": "atividade_terceiro_maior_vab", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_pib_municipal'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_pib_municipal'
          AND a.CO_IDENTIFICADOR = 'pib_municipal'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '2733a357588980589680ffb668ff6b114d31a7b4b1680a447ac10447a04480c6' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 7825330 OR a.NO_ARQUIVO IS DISTINCT FROM 'pib_municipal.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_pib_municipal', 'pib_municipal';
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
    'pib_municipal_dicionario',
    35,
    'pib_municipal_dicionario.parquet',
    'Dicionário de dados do PIB dos municípios.',
    'parquet',
    NULL,
    NULL,
    7121,
    'application/vnd.apache.parquet',
    '92dedaaca93dcd2c569f0085210b0be87dc18b139256c8f291e11f5799e3cf40',
    NULL,
    14,
    9,
    2,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "campo", "tipo": "large_string"}, {"nome": "descricao", "tipo": "large_string"}, {"nome": "origem", "tipo": "large_string"}, {"nome": "regra_tratamento", "tipo": "large_string"}, {"nome": "tipo_dado", "tipo": "large_string"}, {"nome": "chave_primaria", "tipo": "bool"}, {"nome": "aceita_nulo", "tipo": "bool"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_pib_municipal'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_pib_municipal'
          AND a.CO_IDENTIFICADOR = 'pib_municipal_dicionario'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '92dedaaca93dcd2c569f0085210b0be87dc18b139256c8f291e11f5799e3cf40' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 7121 OR a.NO_ARQUIVO IS DISTINCT FROM 'pib_municipal_dicionario.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_pib_municipal', 'pib_municipal_dicionario';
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
    'pib_municipal_fontes',
    36,
    'pib_municipal_fontes.parquet',
    'Metadados e notas oficiais das fontes.',
    'parquet',
    NULL,
    NULL,
    11914,
    'application/vnd.apache.parquet',
    '5f580e85d65033858ddfc2c403cb6a4c537ec8a134a003b63ec6e1af0b3bd734',
    NULL,
    2,
    8,
    3,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "arquivo", "tipo": "large_string"}, {"nome": "aba", "tipo": "large_string"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}, {"nome": "ano_inicio", "tipo": "int64"}, {"nome": "ano_fim", "tipo": "int64"}, {"nome": "registros", "tipo": "int64"}, {"nome": "notas", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_pib_municipal'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_pib_municipal'
          AND a.CO_IDENTIFICADOR = 'pib_municipal_fontes'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '5f580e85d65033858ddfc2c403cb6a4c537ec8a134a003b63ec6e1af0b3bd734' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 11914 OR a.NO_ARQUIVO IS DISTINCT FROM 'pib_municipal_fontes.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_pib_municipal', 'pib_municipal_fontes';
    END IF;
END;
$catalogo$;
