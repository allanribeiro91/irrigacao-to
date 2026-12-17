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
    'ibge_censo2022',
    'Censo Demográfico 2022',
    'Observações municipais sobre população residente em terras indígenas, formação superior, ocupação e rendimento do trabalho, consolidadas das tabelas SIDRA 9719, 10064 e 10286.',
    10,
    20,
    'IBGE',
    'SIDRA / Censo Demográfico 2022',
    '9719, 10064, 10286',
    28,
    '2022-01-01',
    '2022-12-31',
    '139 municípios (conforme recorte dos arquivos de origem)',
    'Município / ano / tabela / variável / pares de classificação',
    'Os dados preliminares da amostra das tabelas 10064 e 10286 não equivalem a contagens definitivas do universo. Somente códigos municipais de sete dígitos são admitidos; registros territoriais não municipais da tabela 9719 são excluídos e contabilizados nos metadados das fontes. Totais e categorias hierárquicas são preservados; evitar dupla contagem. Unidades originais e símbolos SIDRA são preservados. Na tabela de rendimento, zero absoluto pode representar inexistência de pessoas ocupadas, não rendimento observado igual a zero. Não são calculados indicadores derivados.',
    '2026-12-17T02:47:36.728944+00:00',
    '{"notebook": "populacao/ibge_censo2022/ntb_censo2022.ipynb", "tabelas_sidra": [9719, 10064, 10286], "quantidade_municipios": 139, "registros_territoriais_excluidos": 573, "arquivos_origem": ["tabela10064.csv", "tabela10286 (1).csv", "tabela10286.csv", "tabela9719.csv"]}'::jsonb,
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
    'censo2022',
    34,
    'censo2022.parquet',
    'Dados municipais consolidados do Censo Demográfico 2022.',
    'parquet',
    NULL,
    NULL,
    107093,
    'application/vnd.apache.parquet',
    '054ca33c5599a3d891e2245a83af462e5b96c24388006edc1837780ba34653d4',
    NULL,
    25437,
    15,
    1,
    NULL,
    '{"compressao": "snappy", "chave_logica": ["cod_ibge", "ano", "tabela", "variavel", "item_n1", "item_n2", "item_n3", "item_n4", "item_n5", "item_n6"], "colunas": [{"nome": "cod_ibge", "tipo": "large_string"}, {"nome": "municipio", "tipo": "large_string"}, {"nome": "ano", "tipo": "int32"}, {"nome": "tabela", "tipo": "int32"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "item_n2", "tipo": "large_string"}, {"nome": "item_n3", "tipo": "large_string"}, {"nome": "item_n4", "tipo": "large_string"}, {"nome": "item_n5", "tipo": "large_string"}, {"nome": "item_n6", "tipo": "large_string"}, {"nome": "unidade_medida", "tipo": "large_string"}, {"nome": "valor_original", "tipo": "large_string"}, {"nome": "valor", "tipo": "double"}, {"nome": "status_valor", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo2022'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo2022'
          AND a.CO_IDENTIFICADOR = 'censo2022'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '054ca33c5599a3d891e2245a83af462e5b96c24388006edc1837780ba34653d4' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 107093 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo2022.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo2022', 'censo2022';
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
    'censo2022_dicionario',
    35,
    'censo2022_dicionario.parquet',
    'Dicionário de dados do Censo Demográfico 2022.',
    'parquet',
    NULL,
    NULL,
    6338,
    'application/vnd.apache.parquet',
    '7464c72ef8f951b6a41b16889413639bac12628c960e5cbb8d003e970275318e',
    NULL,
    15,
    9,
    2,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "campo", "tipo": "large_string"}, {"nome": "descricao", "tipo": "large_string"}, {"nome": "origem", "tipo": "large_string"}, {"nome": "regra_tratamento", "tipo": "large_string"}, {"nome": "tipo_dado", "tipo": "large_string"}, {"nome": "chave_primaria", "tipo": "bool"}, {"nome": "aceita_nulo", "tipo": "bool"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo2022'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo2022'
          AND a.CO_IDENTIFICADOR = 'censo2022_dicionario'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '7464c72ef8f951b6a41b16889413639bac12628c960e5cbb8d003e970275318e' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 6338 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo2022_dicionario.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo2022', 'censo2022_dicionario';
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
    'censo2022_fontes',
    36,
    'censo2022_fontes.parquet',
    'Metadados e notas das fontes do Censo Demográfico 2022.',
    'parquet',
    NULL,
    NULL,
    21313,
    'application/vnd.apache.parquet',
    'dfb9d3625515ce95628550954d40bcc5276f629ad4ff71587dc73407909dba2c',
    NULL,
    4,
    10,
    3,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "arquivo", "tipo": "large_string"}, {"nome": "tabela", "tipo": "int64"}, {"nome": "titulo", "tipo": "large_string"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "unidade_nominal", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "classificacoes", "tipo": "large_string"}, {"nome": "registros", "tipo": "int64"}, {"nome": "registros_territoriais_excluidos", "tipo": "int64"}, {"nome": "notas", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_censo2022'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_censo2022'
          AND a.CO_IDENTIFICADOR = 'censo2022_fontes'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM 'dfb9d3625515ce95628550954d40bcc5276f629ad4ff71587dc73407909dba2c' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 21313 OR a.NO_ARQUIVO IS DISTINCT FROM 'censo2022_fontes.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_censo2022', 'censo2022_fontes';
    END IF;
END;
$catalogo$;
