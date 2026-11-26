BEGIN;

/* CONFIGURAÇÃO DO SCHEMA */
SET LOCAL SEARCH_PATH TO SCPORTALDADOS;

/* CONFIGURAÇÃO DE DATA */
SET LOCAL DATESTYLE = DMY;


/* ============================================================
   TIPO DE TRATAMENTO DO DADO
   ============================================================ */

INSERT INTO TB_DOMINIO (
    CO_SEQ_DOMINIO,
    CO_DOMINIO,
    NO_DOMINIO,
    DS_DOMINIO,
    DS_OBSERVACOES
)
VALUES
    (
        31,
        NULL,
        'Tipo de Tratamento do Dado',
        'Classificação das operações de tratamento realizadas sobre os conjuntos de dados catalogados.',
        'Domínio agrupador.'
    ),
    (
        32,
        31,
        'Conversão de Formato',
        'Transformação de um arquivo de dados para outro formato de representação, preservando seu conteúdo informacional na medida em que os formatos permitam.',
        'Inclui a conversão de arquivos geoespaciais para GeoJSON.'
    );


/* ============================================================
   SINCRONIZAÇÃO DA SEQUÊNCIA
   ============================================================ */

SELECT SETVAL(
    PG_GET_SERIAL_SEQUENCE(
        'scportaldados.tb_dominio',
        'co_seq_dominio'
    ),
    (SELECT MAX(CO_SEQ_DOMINIO) FROM TB_DOMINIO),
    TRUE
);

COMMIT;