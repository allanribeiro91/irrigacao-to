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
    'ibge_ppm',
    'Pesquisa da Pecuária Municipal (PPM)',
    'Dados municipais de pecuária, produção de origem animal e aquicultura, consolidados a partir das tabelas SIDRA 74, 94, 95, 3939 e 3940.',
    10,
    16,
    'IBGE',
    'SIDRA / Pesquisa da Pecuária Municipal',
    '74, 94, 95, 3939, 3940',
    27,
    '1995-01-01',
    '2025-12-31',
    '139 municípios (conforme recorte dos arquivos de origem)',
    'Município / ano / tabela / variável / classificação / produto ou rebanho',
    'Não somar totais e subtotais com seus componentes. Percentuais mantidos na escala 0–100. Valores indisponíveis, não aplicáveis, sigilosos e faixas não são imputados. As categorias Peixes e Peixes (Quilogramas) são preservadas separadamente; não se infere unidade física para Peixes. Outros produtos da aquicultura sem medida física não representam produção física zero. A cobertura temporal pode variar entre tabelas e variáveis.',
    '2026-12-17T02:29:43.031889+00:00',
    '{"notebook": "agropecuaria/ibge_ppm/ntb_ppm.ipynb", "tabelas_sidra": [74, 94, 95, 3939, 3940], "quantidade_municipios": 139}'::jsonb,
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
    'ppm',
    34,
    'ppm.parquet',
    'Dados municipais consolidados da PPM.',
    'parquet',
    NULL,
    NULL,
    592065,
    'application/vnd.apache.parquet',
    'a2b3426865d140533e2a6b30b34f97a225e0638adeb873fd9e9b129ed332fd53',
    NULL,
    171845,
    11,
    1,
    NULL,
    '{"compressao": "snappy", "chave_logica": ["cod_ibge", "ano", "tabela", "variavel", "item_n1", "item_n2"], "colunas": [{"nome": "cod_ibge", "tipo": "large_string"}, {"nome": "municipio", "tipo": "large_string"}, {"nome": "ano", "tipo": "int32"}, {"nome": "tabela", "tipo": "int32"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "item_n2", "tipo": "large_string"}, {"nome": "unidade_medida", "tipo": "large_string"}, {"nome": "valor_original", "tipo": "large_string"}, {"nome": "valor", "tipo": "double"}, {"nome": "status_valor", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_ppm'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_ppm'
          AND a.CO_IDENTIFICADOR = 'ppm'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM 'a2b3426865d140533e2a6b30b34f97a225e0638adeb873fd9e9b129ed332fd53' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 592065 OR a.NO_ARQUIVO IS DISTINCT FROM 'ppm.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_ppm', 'ppm';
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
    'ppm_dicionario',
    35,
    'ppm_dicionario.parquet',
    'Dicionário de dados da PPM.',
    'parquet',
    NULL,
    NULL,
    6899,
    'application/vnd.apache.parquet',
    'd6fc0275c030f99870de048130293023dfcd746182fac56ba3139cf980078d53',
    NULL,
    11,
    9,
    2,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "campo", "tipo": "large_string"}, {"nome": "descricao", "tipo": "large_string"}, {"nome": "origem", "tipo": "large_string"}, {"nome": "regra_tratamento", "tipo": "large_string"}, {"nome": "tipo_dado", "tipo": "large_string"}, {"nome": "chave_primaria", "tipo": "bool"}, {"nome": "aceita_nulo", "tipo": "bool"}, {"nome": "instituicao", "tipo": "large_string"}, {"nome": "base", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_ppm'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_ppm'
          AND a.CO_IDENTIFICADOR = 'ppm_dicionario'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM 'd6fc0275c030f99870de048130293023dfcd746182fac56ba3139cf980078d53' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 6899 OR a.NO_ARQUIVO IS DISTINCT FROM 'ppm_dicionario.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_ppm', 'ppm_dicionario';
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
    'ppm_fontes',
    36,
    'ppm_fontes.parquet',
    'Metadados e notas das fontes da PPM.',
    'parquet',
    NULL,
    NULL,
    12964,
    'application/vnd.apache.parquet',
    '0a1469a5f9e2a13fd47bc20640d9653cd9e074cf769e7de01b453023b0012446',
    NULL,
    7,
    8,
    3,
    NULL,
    '{"compressao": "snappy", "colunas": [{"nome": "arquivo", "tipo": "large_string"}, {"nome": "tabela", "tipo": "int64"}, {"nome": "titulo", "tipo": "large_string"}, {"nome": "variavel", "tipo": "large_string"}, {"nome": "unidade_nominal", "tipo": "large_string"}, {"nome": "item_n1", "tipo": "large_string"}, {"nome": "registros", "tipo": "int64"}, {"nome": "notas", "tipo": "large_string"}]}'::jsonb,
    (SELECT CO_SEQ_CATALOGO FROM TB_CATALOGO WHERE CO_IDENTIFICADOR = 'ibge_ppm'),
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
        WHERE c.CO_IDENTIFICADOR = 'ibge_ppm'
          AND a.CO_IDENTIFICADOR = 'ppm_fontes'
          AND a.DT_UPLOAD IS NOT NULL
          AND (a.DS_CHECKSUM IS DISTINCT FROM '0a1469a5f9e2a13fd47bc20640d9653cd9e074cf769e7de01b453023b0012446' OR a.NU_TAMANHO_BYTES IS DISTINCT FROM 12964 OR a.NO_ARQUIVO IS DISTINCT FROM 'ppm_fontes.parquet' OR a.NO_FORMATO IS DISTINCT FROM 'parquet' OR a.DS_CONTENT_TYPE IS DISTINCT FROM 'application/vnd.apache.parquet')
    ) THEN
        RAISE EXCEPTION 'Arquivo publicado divergente: %/%', 'ibge_ppm', 'ppm_fontes';
    END IF;
END;
$catalogo$;
