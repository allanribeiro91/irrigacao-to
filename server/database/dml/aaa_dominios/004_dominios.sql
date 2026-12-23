BEGIN;

/* CONFIGURAÇÃO DO SCHEMA */
SET LOCAL SEARCH_PATH TO SCPORTALDADOS;

/* CONFIGURAÇÃO DE DATA */
SET LOCAL DATESTYLE = DMY;


/* ============================================================
   TIPO DE ARQUIVO DO CATÁLOGO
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
        33,
        NULL,
        'Tipo de Arquivo do Catálogo',
        'Classificação dos arquivos associados aos conjuntos de dados catalogados.',
        'Domínio agrupador.'
    ),
    (
        34,
        33,
        'Dados',
        'Arquivo que contém os dados tratados e disponibilizados para consumo.',
        'Pode existir mais de um arquivo de dados por conjunto catalogado.'
    ),
    (
        35,
        33,
        'Dicionário de Dados',
        'Arquivo que documenta os campos, tipos, significados e regras de tratamento do conjunto de dados.',
        'Sem observações.'
    ),
    (
        36,
        33,
        'Metadados das Fontes',
        'Arquivo que documenta as fontes originais utilizadas na construção do conjunto de dados.',
        'Sem observações.'
    ),
    (
        37,
        33,
        'Metodologia',
        'Arquivo que descreve os procedimentos metodológicos utilizados na produção ou tratamento dos dados.',
        'Sem observações.'
    ),
    (
        38,
        33,
        'Documentação Complementar',
        'Arquivo com informações adicionais relacionadas ao conjunto de dados.',
        'Sem observações.'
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