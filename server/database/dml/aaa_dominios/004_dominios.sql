BEGIN;

/* CONFIGURAÇÃO DO SCHEMA */
SET LOCAL SEARCH_PATH TO SCPORTALDADOS;

/* CONFIGURAÇÃO DE DATA */
SET LOCAL DATESTYLE = DMY;


/* ============================================================
   DOMÍNIOS DA COLETA EM CAMPO
   ============================================================ */

INSERT INTO TB_DOMINIO (CO_SEQ_DOMINIO, CO_DOMINIO, NO_DOMINIO, DS_DOMINIO, DS_OBSERVACOES)
VALUES
    /* ========================================================
       STATUS DE SINCRONIZAÇÃO DA COLETA
       ======================================================== */
    (33, NULL, 'Status de Sincronização da Coleta', 'Resultado do recebimento de um registro enviado pelo aplicativo de coleta.', 'Domínio agrupador.'),
    (34, 33, 'Sincronizado', 'Registro recebido pela primeira vez e gravado.', 'Sem observações.'),
    (35, 33, 'Atualizado', 'Registro já existente substituído por uma versão mais nova enviada pelo aparelho.', 'Sem observações.'),
    (36, 33, 'Ignorado por duplicidade', 'Reenvio da mesma versão de um registro já gravado; nada foi alterado.', 'Sem observações.'),
    (37, 33, 'Conflito descartado', 'Versão enviada mais antiga que a gravada no servidor; o servidor manteve a sua.', 'Sem observações.'),
    (38, 33, 'Erro', 'Registro recusado individualmente; os demais registros do lote seguem normalmente.', 'Usado apenas na resposta da sincronização; não é gravado em TB_COLETA.'),

    /* ========================================================
       STATUS DE ENVIO DO ANEXO
       ======================================================== */
    (39, NULL, 'Status de Envio do Anexo', 'Situação do envio do arquivo de mídia de uma coleta.', 'Domínio agrupador.'),
    (40, 39, 'Pendente', 'Anexo declarado na sincronização cujo arquivo ainda não foi enviado.', 'Sem observações.'),
    (41, 39, 'Enviando', 'Arquivo em envio para o armazenamento de objetos.', 'Sem observações.'),
    (42, 39, 'Concluído', 'Arquivo armazenado com sucesso.', 'Sem observações.'),
    (43, 39, 'Erro', 'Falha no armazenamento; o aplicativo deve reenviar o arquivo.', 'Sem observações.'),

    /* ========================================================
       TIPO DE MÍDIA
       ======================================================== */
    (44, NULL, 'Tipo de Mídia', 'Natureza do arquivo anexado a uma coleta.', 'Domínio agrupador.'),
    (45, 44, 'Foto', 'Imagem capturada ou selecionada no aparelho.', 'Sem observações.'),
    (46, 44, 'Vídeo', 'Vídeo capturado ou selecionado no aparelho.', 'Sem observações.'),
    (47, 44, 'Áudio', 'Gravação de áudio.', 'Sem observações.'),
    (48, 44, 'Documento', 'Documento anexado.', 'Sem observações.'),

    /* ========================================================
       STATUS DA VERSÃO DO FORMULÁRIO
       ======================================================== */
    (49, NULL, 'Status da Versão do Formulário', 'Situação de uma versão de formulário de coleta.', 'Domínio agrupador.'),
    (50, 49, 'Publicada', 'Versão vigente, baixada pelo aplicativo.', 'Sem observações.'),
    (51, 49, 'Substituída', 'Versão anterior à vigente. Coletas feitas com ela continuam aceitas.', 'Sem observações.'),

    /* ========================================================
       EVENTO DE ACESSO DO APLICATIVO
       ======================================================== */
    (52, NULL, 'Evento de Acesso do Aplicativo', 'Tipo de evento registrado no histórico de acessos do aplicativo de coleta.', 'Domínio agrupador.'),
    (53, 52, 'Login', 'Entrada no aplicativo com CPF e senha.', 'Sem observações.'),
    (54, 52, 'Cadastro', 'Conta criada pelo aplicativo, já vinculada ao aparelho.', 'Sem observações.'),
    (55, 52, 'Logout', 'Saída do aplicativo, em um aparelho ou em todos.', 'Sem observações.'),
    (56, 52, 'Sincronização', 'Envio de um lote de coletas pelo aparelho.', 'Sem observações.'),
    (57, 52, 'Login recusado', 'Tentativa de entrada recusada por senha inválida ou usuário sem acesso.', 'Registrado apenas para CPF cadastrado.'),
    (58, 52, 'Sessão revogada', 'Sessão encerrada pelo servidor por reuso de token ou usuário sem acesso.', 'Sem observações.');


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
