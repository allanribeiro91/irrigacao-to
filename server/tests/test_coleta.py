from datetime import UTC, datetime, timedelta
from io import BytesIO
from types import SimpleNamespace

import httpx
import jwt
import pytest
from PIL import Image
from pydantic import ValidationError

from app.core.config import settings
from app.core.enums import StatusEnvioAnexo, TipoMidia
from app.modules.coleta import pdf_mapa
from app.modules.coleta.autenticacao.token import (
    TIPO_ACCESS,
    TIPO_REFRESH,
    criar_access_token,
    criar_refresh_token,
    decodificar_token,
)
from app.modules.coleta.formulario.estrutura import calcular_hash, hash_catalogo
from app.modules.coleta.formulario.pdf import (
    _numeracao,
    _texto_condicoes,
    gerar_pdf_formulario,
)
from app.modules.coleta.formulario.validador import (
    RespostaInvalidaError,
    avaliar_condicoes,
    validar_resposta,
)
from app.modules.coleta.pdf import formatar_resposta, gerar_pdf_coleta
from app.modules.coleta.pdf_layout import sigla_formulario
from app.modules.coleta.schema import LoteColetaRequest, RegistroColetaRequest
from app.modules.coleta.service import ColetaService


def _pergunta(codigo: str, tipo: str, obrigatorio: bool = False, **extra) -> dict:
    return {
        "codigo": codigo,
        "rotulo": codigo.upper(),
        "tipo": tipo,
        "obrigatorio": obrigatorio,
        "ajuda": None,
        "regex": None,
        "minimo": None,
        "maximo": None,
        "unidade": None,
        "opcoes": [],
        "linhas": [],
        **extra,
    }


def _opcao(valor: str, rotulo: str) -> dict:
    return {"valor": valor, "rotulo": rotulo, "peso": None, "permite_texto": False}


ESTRUTURA = {
    "contrato": 1,
    "codigo": "formulario_teste",
    "nome": "Formulário de teste",
    "categoria": "Teste",
    "versao": 1,
    "tipos_usuario": [2, 3, 4],
    "secoes": [
        {
            "titulo": "Seção única",
            "descricao": None,
            "perguntas": [
                _pergunta(
                    "possui_poco",
                    "SELECAO_UNICA",
                    obrigatorio=True,
                    opcoes=[_opcao("sim", "Sim"), _opcao("nao", "Não")],
                ),
                _pergunta("profundidade", "NUMERO", minimo=0, maximo=500, unidade="m"),
                _pergunta("foto", "FOTO"),
            ],
        }
    ],
    "condicoes": [
        {
            "pergunta": "profundidade",
            "origem": "possui_poco",
            "operador": "IGUAL",
            "valor": "sim",
            "acao": "OBRIGAR",
            "grupo": 1,
        },
        {
            "pergunta": "profundidade",
            "origem": "possui_poco",
            "operador": "IGUAL",
            "valor": "sim",
            "acao": "EXIBIR",
            "grupo": 1,
        },
    ],
}


def _registro(**extra) -> dict:
    return {
        "DS_CLIENT_UUID": "8b1f8f3e-0000-4000-8000-000000000001",
        "DS_CODIGO_FORMULARIO": "formulario_teste",
        "NU_VERSAO_FORMULARIO": 1,
        "DS_RESPOSTAS": {"possui_poco": "nao"},
        "DT_COLETA": "2026-12-01T10:00:00",
        **extra,
    }


# ============================================================
# SCHEMAS
# ============================================================


def test_registro_normaliza_data_sem_fuso_para_utc() -> None:
    registro = RegistroColetaRequest(**_registro())

    assert registro.DT_COLETA.tzinfo == UTC
    assert registro.NU_VERSAO == 1


def test_registro_rejeita_coordenada_invalida() -> None:
    with pytest.raises(ValidationError):
        RegistroColetaRequest(**_registro(NU_LATITUDE=91))


def test_lote_rejeita_acima_do_maximo(monkeypatch) -> None:
    monkeypatch.setattr(settings, "coleta_max_registros_lote", 2)

    with pytest.raises(ValidationError):
        LoteColetaRequest(REGISTROS=[_registro() for _ in range(3)])


def test_lote_exige_ao_menos_um_registro() -> None:
    with pytest.raises(ValidationError):
        LoteColetaRequest(REGISTROS=[])


# ============================================================
# TOKENS DO APARELHO
# ============================================================


def test_access_token_do_aparelho_carrega_sessao_e_tipo() -> None:
    usuario = SimpleNamespace(co_seq_usuario=7, co_tp_usuario=2)

    token, expira_em = criar_access_token(usuario, sessao_id=3, dispositivo="aparelho-01")
    payload = decodificar_token(token, TIPO_ACCESS)

    assert payload["sub"] == "7"
    assert payload["sid"] == 3
    assert payload["did"] == "aparelho-01"
    assert payload["aud"] == settings.jwt_coleta_audience
    assert expira_em == settings.jwt_coleta_access_token_expire_minutes * 60


def test_refresh_token_nao_vale_como_access_token() -> None:
    token, _, _ = criar_refresh_token(7, sessao_id=3, dispositivo="aparelho-01")

    assert decodificar_token(token, TIPO_REFRESH)["sid"] == 3
    with pytest.raises(jwt.InvalidTokenError):
        decodificar_token(token, TIPO_ACCESS)


def test_token_do_portal_nao_vale_no_aparelho() -> None:
    from app.modules.autenticacao.token import criar_access_token as criar_token_portal

    usuario = SimpleNamespace(
        co_seq_usuario=7,
        co_cpf="00011122233",
        no_nome="Usuário",
        ds_email="usuario@example.com",
        co_tp_usuario=2,
        tipo_usuario=SimpleNamespace(no_dominio="Usuário Comum"),
    )
    token, _ = criar_token_portal(usuario)

    with pytest.raises(jwt.InvalidTokenError):
        decodificar_token(token, TIPO_ACCESS)


# ============================================================
# ESTRUTURA E HASH
# ============================================================


def test_hash_da_estrutura_independe_da_ordem_das_chaves() -> None:
    invertida = dict(reversed(list(ESTRUTURA.items())))

    assert calcular_hash(invertida) == calcular_hash(ESTRUTURA)
    assert len(calcular_hash(ESTRUTURA)) == 64


def test_hash_do_catalogo_independe_da_ordem_dos_itens() -> None:
    itens = [("b", 1, "h2"), ("a", 2, "h1")]

    assert hash_catalogo(itens) == hash_catalogo(list(reversed(itens)))
    assert hash_catalogo(itens) != hash_catalogo([("a", 2, "h1")])


# ============================================================
# VALIDAÇÃO DAS RESPOSTAS
# ============================================================


def test_condicao_exibe_e_obriga_pergunta_dependente() -> None:
    estados = avaliar_condicoes(ESTRUTURA, {"possui_poco": "sim"})

    assert estados["profundidade"].visivel
    assert estados["profundidade"].obrigatorio


def test_pergunta_oculta_nao_e_exigida() -> None:
    validar_resposta(ESTRUTURA, {"possui_poco": "nao"})


def test_pergunta_obrigada_por_condicao_e_exigida() -> None:
    with pytest.raises(RespostaInvalidaError) as erro:
        validar_resposta(ESTRUTURA, {"possui_poco": "sim"})

    assert [c["campo"] for c in erro.value.campos] == ["profundidade"]


def test_valida_limites_numericos() -> None:
    with pytest.raises(RespostaInvalidaError):
        validar_resposta(ESTRUTURA, {"possui_poco": "sim", "profundidade": 900})


def test_rejeita_opcao_inexistente_e_campo_desconhecido() -> None:
    with pytest.raises(RespostaInvalidaError):
        validar_resposta(ESTRUTURA, {"possui_poco": "talvez"})
    with pytest.raises(RespostaInvalidaError):
        validar_resposta(ESTRUTURA, {"possui_poco": "nao", "inventada": 1})


def test_midia_precisa_estar_declarada_nos_anexos() -> None:
    respostas = {"possui_poco": "nao", "foto": ["anexo-0001"]}

    with pytest.raises(RespostaInvalidaError):
        validar_resposta(ESTRUTURA, respostas, anexos=set())
    validar_resposta(ESTRUTURA, respostas, anexos={"anexo-0001"})


# ============================================================
# CONFLITO DE SINCRONIZAÇÃO
# ============================================================


@pytest.mark.parametrize(
    ("versao", "deslocamento", "esperado"),
    [
        (2, timedelta(0), 1),
        (1, timedelta(hours=1), 1),
        (1, timedelta(0), 0),
        (1, -timedelta(hours=1), -1),
    ],
)
def test_comparacao_por_versao_e_data_da_coleta(versao, deslocamento, esperado) -> None:
    quando = datetime(2026, 12, 1, 10, tzinfo=UTC)
    coleta = SimpleNamespace(NU_VERSAO=1, DT_COLETA=quando)
    registro = RegistroColetaRequest(
        **_registro(NU_VERSAO=versao, DT_COLETA=(quando + deslocamento).isoformat())
    )

    assert ColetaService._comparar(registro, coleta) == esperado


# ============================================================
# PDF
# ============================================================


def test_formata_respostas_de_escolha_numero_e_booleano() -> None:
    escolha = ESTRUTURA["secoes"][0]["perguntas"][0]
    numero = ESTRUTURA["secoes"][0]["perguntas"][1]

    assert formatar_resposta(escolha, "nao") == "Não"
    assert formatar_resposta(numero, 12.5) == "12,5 m"
    assert formatar_resposta({"tipo": "BOOLEANO"}, False) == "Não"


def test_formata_coordenada_com_precisao() -> None:
    gps = {"tipo": "GPS"}

    assert (
        formatar_resposta(gps, {"latitude": -13.4577471, "longitude": -44.58, "precisao_m": 6.9})
        == "-13.457747, -44.580000 (±7 m)"
    )
    assert formatar_resposta(gps, {"latitude": -13.5, "longitude": -44.5}) == (
        "-13.500000, -44.500000"
    )


def test_sigla_do_formulario() -> None:
    assert sigla_formulario("P1.2 — Validação da Base") == "P1.2"
    assert sigla_formulario("Formulário de teste") is None


def test_numeracao_repetida_mantem_o_enunciado() -> None:
    citadas = _numeracao(
        {
            "a": {"rotulo": "B5. Há correção?"},
            "b": {"rotulo": "2.3. Data"},
            "c": {"rotulo": "2.3. Horário"},
            "d": {"rotulo": "Município"},
        }
    )

    assert [p["rotulo"] for p in citadas.values()] == [
        "B5",
        "2.3. Data",
        "2.3. Horário",
        "Município",
    ]


def test_gera_pdf_da_coleta_sem_acessar_armazenamento() -> None:
    anexo = SimpleNamespace(
        DS_CLIENT_UUID="anexo-0001",
        NO_ARQUIVO="foto.jpg",
        CO_TP_MIDIA=TipoMidia.FOTO,
        CO_ST_ENVIO=StatusEnvioAnexo.PENDENTE,
        ST_REGISTRO_ATIVO=6,
    )
    coleta = SimpleNamespace(
        CO_SEQ_COLETA=1,
        DS_CLIENT_UUID="8b1f8f3e-0000-4000-8000-000000000001",
        DS_CODIGO_FORMULARIO="formulario_teste",
        NU_VERSAO_FORMULARIO=1,
        DS_DISPOSITIVO="aparelho-01",
        DS_RESPOSTAS={"possui_poco": "sim", "profundidade": 40, "foto": ["anexo-0001"]},
        DT_COLETA=datetime(2026, 12, 1, 10, tzinfo=UTC),
        DT_SINCRONIZACAO=None,
        NU_LATITUDE=-10.5,
        NU_LONGITUDE=-49.6,
        NU_PRECISAO_GPS=4.0,
        usuario=SimpleNamespace(no_nome="Coletor"),
        anexos=[anexo],
        formulario_versao=SimpleNamespace(
            DS_ESTRUTURA=ESTRUTURA,
            DS_HASH=calcular_hash(ESTRUTURA),
            formulario=SimpleNamespace(NO_FORMULARIO="Formulário de teste"),
        ),
    )
    chamadas: list = []

    conteudo = gerar_pdf_coleta(coleta, lambda a: chamadas.append(a))

    assert conteudo.startswith(b"%PDF")
    assert chamadas == []

    # O mapa recebe o local da coleta; sem imagem (offline), o PDF sai do mesmo jeito.
    pontos: list = []
    sem_mapa = gerar_pdf_coleta(coleta, lambda a: None, lambda *p: pontos.append(p))
    assert sem_mapa.startswith(b"%PDF")
    assert pontos == [(-10.5, -49.6)]

    imagem = BytesIO()
    Image.new("RGB", (400, 400), "green").save(imagem, "PNG")
    com_mapa = gerar_pdf_coleta(coleta, lambda a: None, lambda *p: imagem.getvalue())
    assert com_mapa.count(b"/Subtype /Image") == sem_mapa.count(b"/Subtype /Image") + 1


def test_mapa_indisponivel_nao_gera_erro(monkeypatch) -> None:
    def sem_rede(*args, **kwargs):
        raise httpx.ConnectError("sem rede")

    monkeypatch.setattr(httpx.Client, "get", sem_rede)

    assert pdf_mapa.baixar_mapa(-10.123456, -49.654321) is None
    assert pdf_mapa.baixar_mapa(95, 10) is None


def test_descreve_condicoes_de_exibicao_com_rotulo_da_opcao() -> None:
    perguntas = {p["codigo"]: p for p in ESTRUTURA["secoes"][0]["perguntas"]}

    frases = _texto_condicoes("profundidade", ESTRUTURA["condicoes"], perguntas)

    assert frases == [
        "Exibida somente quando “POSSUI_POCO” for “Sim”.",
        "Obrigatória quando “POSSUI_POCO” for “Sim”.",
    ]


def test_gera_pdf_do_formulario_em_branco() -> None:
    versao = SimpleNamespace(
        NU_VERSAO=1,
        DS_ESTRUTURA=ESTRUTURA,
        DS_HASH=calcular_hash(ESTRUTURA),
        DS_NOTAS="Primeira versão",
        DT_PUBLICACAO=datetime(2026, 12, 1, 10, tzinfo=UTC),
        formulario=SimpleNamespace(
            DS_CODIGO="formulario_teste",
            NO_FORMULARIO="Formulário de teste",
            DS_CATEGORIA="Teste",
            DS_DESCRICAO=None,
        ),
    )

    conteudo = gerar_pdf_formulario(versao)

    assert conteudo.startswith(b"%PDF")


def test_localizacao_do_aparelho_valida_limites_e_arredonda():
    from app.modules.coleta.autenticacao.schema import LocalizacaoRequest
    from app.modules.coleta.autenticacao.service import _posicao

    assert _posicao(None) == {}

    posicao = _posicao(
        LocalizacaoRequest(
            NU_LATITUDE=-10.1849123456, NU_LONGITUDE=-48.3336789, NU_PRECISAO_M=12.34
        )
    )
    assert posicao["NU_LATITUDE"] == -10.184912
    assert posicao["NU_LONGITUDE"] == -48.333679
    assert posicao["NU_PRECISAO_M"] == 12.3
    assert posicao["DT_LOCALIZACAO"] is not None

    with pytest.raises(ValidationError):
        LocalizacaoRequest(NU_LATITUDE=95, NU_LONGITUDE=0)
    with pytest.raises(ValidationError):
        LocalizacaoRequest(NU_LATITUDE=0, NU_LONGITUDE=-181)


def test_busca_de_aparelhos_ignora_acentos_e_maiusculas():
    from app.modules.coleta.monitoramento.service import _sem_acento

    assert _sem_acento("  João Ávila  ") == "joao avila"
    assert _sem_acento("CONCEIÇÃO") == "conceicao"
