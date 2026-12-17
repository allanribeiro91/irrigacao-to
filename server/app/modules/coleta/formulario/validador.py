"""Validação das respostas de uma coleta contra a estrutura congelada da versão.

O aplicativo confere antes de enviar para não desperdiçar viagem; o servidor confere de
novo porque validação de cliente não é segurança. As regras condicionais entram na conta:
uma pergunta oculta pela resposta anterior não é cobrada como obrigatória.
"""

import re
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, time

from .estrutura import (
    TIPOS_ESCOLHA,
    TIPOS_MIDIA,
    TIPOS_NUMERICOS,
    TIPOS_TEMPORAIS,
    TIPOS_TEXTO,
    TipoAcaoCondicao,
    TipoOperadorCondicao,
    TipoPergunta,
    perguntas_da_estrutura,
)


class RespostaInvalidaError(Exception):
    """Respostas reprovadas, com a lista de campos e o motivo de cada um."""

    def __init__(self, mensagem: str, campos: list[dict]):
        super().__init__(mensagem)
        self.mensagem = mensagem
        self.campos = campos


def _erro(campo: str, mensagem: str) -> dict:
    return {"campo": campo, "mensagem": mensagem}


# ============================================================ motor de condicoes
@dataclass(frozen=True)
class EstadoPergunta:
    visivel: bool
    obrigatorio: bool


def _numero(valor) -> float | None:
    if isinstance(valor, bool) or valor is None:
        return None
    if isinstance(valor, int | float):
        return float(valor)
    try:
        return float(str(valor).replace(",", "."))
    except (TypeError, ValueError):
        return None


def _escalares(valor) -> list[str]:
    """Achata qualquer resposta em uma lista de textos comparaveis."""
    if valor is None:
        return []
    if isinstance(valor, bool):
        return ["true" if valor else "false"]
    if isinstance(valor, str):
        return [valor]
    if isinstance(valor, int | float):
        return [repr(valor) if isinstance(valor, float) else str(valor)]
    if isinstance(valor, list):
        return [item for elemento in valor for item in _escalares(elemento)]
    if isinstance(valor, dict):
        if "valor" in valor:
            return _escalares(valor["valor"])
        return [item for elemento in valor.values() for item in _escalares(elemento)]
    return [str(valor)]


def _vazio(valor) -> bool:
    if valor is None:
        return True
    if isinstance(valor, str):
        return not valor.strip()
    if isinstance(valor, list | dict):
        return len(valor) == 0
    return False


def _condicao_satisfeita(condicao: dict, valor, respondida: bool) -> bool:
    operador = condicao["operador"]
    alvo = condicao.get("valor")

    if operador == TipoOperadorCondicao.PREENCHIDO:
        return respondida and not _vazio(valor)
    if operador == TipoOperadorCondicao.NAO_PREENCHIDO:
        return not respondida or _vazio(valor)
    if not respondida or _vazio(valor):
        return False

    escalares = _escalares(valor)

    if operador == TipoOperadorCondicao.IGUAL:
        return alvo in escalares
    if operador == TipoOperadorCondicao.DIFERENTE:
        return alvo not in escalares
    if operador == TipoOperadorCondicao.CONTEM:
        return any(alvo in item for item in escalares) or alvo in escalares
    if operador == TipoOperadorCondicao.NAO_CONTEM:
        return not (any(alvo in item for item in escalares) or alvo in escalares)

    esquerda, direita = _numero(valor), _numero(alvo)
    if esquerda is None or direita is None:
        return False
    if operador == TipoOperadorCondicao.MAIOR:
        return esquerda > direita
    if operador == TipoOperadorCondicao.MAIOR_IGUAL:
        return esquerda >= direita
    if operador == TipoOperadorCondicao.MENOR:
        return esquerda < direita
    return esquerda <= direita


def avaliar_condicoes(estrutura: dict, payload: dict) -> dict[str, EstadoPergunta]:
    """Resolve visibilidade e obrigatoriedade de cada pergunta para um payload.

    Mesma logica que o aplicativo aplica na tela, reproduzida no servidor para que a
    checagem de obrigatoriedade nao dependa de o cliente ter sido honesto.
    """
    perguntas = {p["codigo"]: p for p in perguntas_da_estrutura(estrutura)}
    regras: dict[tuple[str, str], dict[int, list[dict]]] = defaultdict(lambda: defaultdict(list))
    for condicao in estrutura.get("condicoes", []):
        regras[(condicao["pergunta"], condicao["acao"])][condicao["grupo"]].append(condicao)

    estado = {
        codigo: EstadoPergunta(True, bool(p["obrigatorio"])) for codigo, p in perguntas.items()
    }

    def satisfaz(codigo: str, acao: TipoAcaoCondicao) -> bool:
        grupos = regras.get((codigo, acao.value))
        if not grupos:
            return False
        # Dentro do grupo tudo precisa bater; entre grupos, basta um.
        for condicoes in grupos.values():
            if all(
                _condicao_satisfeita(
                    condicao,
                    payload.get(condicao["origem"]),
                    estado.get(condicao["origem"], EstadoPergunta(True, False)).visivel
                    and condicao["origem"] in payload,
                )
                for condicao in condicoes
            ):
                return True
        return False

    # Uma pergunta oculta apaga suas proprias regras, entao o estado se propaga em cascata.
    # O ciclo e proibido na montagem, logo o ponto fixo e alcancado em no maximo N passadas.
    for _ in range(len(perguntas) + 1):
        proximo: dict[str, EstadoPergunta] = {}
        for codigo, pergunta in perguntas.items():
            exigem_exibicao = bool(regras.get((codigo, TipoAcaoCondicao.EXIBIR.value)))
            visivel = satisfaz(codigo, TipoAcaoCondicao.EXIBIR) if exigem_exibicao else True
            if visivel and satisfaz(codigo, TipoAcaoCondicao.OCULTAR):
                visivel = False
            obrigatorio = bool(pergunta["obrigatorio"]) or satisfaz(
                codigo, TipoAcaoCondicao.OBRIGAR
            )
            proximo[codigo] = EstadoPergunta(visivel, obrigatorio and visivel)
        if proximo == estado:
            break
        estado = proximo

    return estado


# ====================================================================== coleta
def _validar_texto(pergunta: dict, valor, erros: list[dict]) -> None:
    campo = pergunta["codigo"]
    if not isinstance(valor, str):
        erros.append(_erro(campo, "Esperado um texto."))
        return
    minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
    if minimo is not None and len(valor) < minimo:
        erros.append(_erro(campo, f"Precisa ter ao menos {int(minimo)} caracteres."))
    if maximo is not None and len(valor) > maximo:
        erros.append(_erro(campo, f"Precisa ter no maximo {int(maximo)} caracteres."))
    padrao = pergunta.get("regex")
    if padrao and not re.fullmatch(padrao, valor):
        erros.append(_erro(campo, "O texto nao esta no formato esperado."))


def _validar_numero(pergunta: dict, valor, erros: list[dict]) -> None:
    campo = pergunta["codigo"]
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        erros.append(_erro(campo, "Esperado um numero."))
        return
    if pergunta["tipo"] == TipoPergunta.INTEIRO and not float(valor).is_integer():
        erros.append(_erro(campo, "Esperado um numero inteiro."))
    minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
    if minimo is not None and valor < minimo:
        erros.append(_erro(campo, f"Precisa ser maior ou igual a {minimo:g}."))
    if maximo is not None and valor > maximo:
        erros.append(_erro(campo, f"Precisa ser menor ou igual a {maximo:g}."))


def _validar_temporal(pergunta: dict, valor, erros: list[dict]) -> None:
    campo, tipo = pergunta["codigo"], pergunta["tipo"]
    if not isinstance(valor, str):
        erros.append(_erro(campo, "Esperado um texto com a data/hora em formato ISO."))
        return
    try:
        if tipo == TipoPergunta.DATA:
            date.fromisoformat(valor)
        elif tipo == TipoPergunta.HORA:
            time.fromisoformat(valor)
        else:
            datetime.fromisoformat(valor.replace("Z", "+00:00"))
    except ValueError:
        esperado = {
            TipoPergunta.DATA: "AAAA-MM-DD",
            TipoPergunta.HORA: "HH:MM",
        }.get(tipo, "AAAA-MM-DDTHH:MM:SS")
        erros.append(_erro(campo, f"Formato invalido; esperado {esperado}."))


def _valor_escolhido(item) -> tuple[str | None, str | None]:
    """Aceita "abc" ou {"valor": "abc", "texto": "..."} para a opcao do tipo 'Outro'."""
    if isinstance(item, str):
        return item, None
    if isinstance(item, dict) and isinstance(item.get("valor"), str):
        texto = item.get("texto")
        return item["valor"], texto if isinstance(texto, str) else None
    return None, None


def _validar_escolha(pergunta: dict, valor, erros: list[dict]) -> None:
    campo = pergunta["codigo"]
    opcoes = {o["valor"]: o for o in pergunta.get("opcoes", [])}
    multipla = pergunta["tipo"] == TipoPergunta.SELECAO_MULTIPLA

    itens = valor if multipla else [valor]
    if multipla and not isinstance(valor, list):
        erros.append(_erro(campo, "Esperada uma lista de opcoes."))
        return

    escolhidos: list[str] = []
    for item in itens:
        chave, texto = _valor_escolhido(item)
        if chave is None:
            erros.append(_erro(campo, "Opcao em formato invalido."))
            continue
        if chave not in opcoes:
            erros.append(_erro(campo, f"'{chave}' nao e uma opcao valida desta pergunta."))
            continue
        if opcoes[chave]["permite_texto"] and not (texto or "").strip():
            erros.append(_erro(campo, f"A opcao '{opcoes[chave]['rotulo']}' exige um texto."))
        escolhidos.append(chave)

    if multipla:
        if len(set(escolhidos)) != len(escolhidos):
            erros.append(_erro(campo, "Ha opcoes repetidas na selecao."))
        minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
        if minimo is not None and len(escolhidos) < minimo:
            erros.append(_erro(campo, f"Selecione ao menos {int(minimo)} opcoes."))
        if maximo is not None and len(escolhidos) > maximo:
            erros.append(_erro(campo, f"Selecione no maximo {int(maximo)} opcoes."))


def _validar_matriz(pergunta: dict, valor, erros: list[dict], obrigatoria: bool) -> None:
    campo = pergunta["codigo"]
    if not isinstance(valor, dict):
        erros.append(_erro(campo, "Esperado um objeto com uma entrada por linha da matriz."))
        return

    linhas = {linha["codigo"]: linha for linha in pergunta.get("linhas", [])}
    colunas = {o["valor"] for o in pergunta.get("opcoes", [])}
    multipla = pergunta.get("matriz_multipla")

    for chave in valor:
        if chave not in linhas:
            erros.append(_erro(campo, f"'{chave}' nao e uma linha desta matriz."))

    for codigo_linha, linha in linhas.items():
        resposta = valor.get(codigo_linha)
        if _vazio(resposta):
            if obrigatoria:
                erros.append(_erro(campo, f"Responda a linha '{linha['rotulo']}'."))
            continue
        marcadas = resposta if isinstance(resposta, list) else [resposta]
        if not multipla and isinstance(resposta, list) and len(resposta) > 1:
            erros.append(_erro(campo, f"A linha '{linha['rotulo']}' aceita apenas uma coluna."))
        for marcada in marcadas:
            if not isinstance(marcada, str) or marcada not in colunas:
                erros.append(
                    _erro(
                        campo, f"'{marcada}' nao e uma coluna valida na linha '{linha['rotulo']}'."
                    )
                )


def _validar_midia(pergunta: dict, valor, erros: list[dict], anexos: set[str] | None) -> None:
    campo = pergunta["codigo"]
    itens = valor if isinstance(valor, list) else [valor]

    uuids: list[str] = []
    for item in itens:
        if not isinstance(item, str) or not item.strip():
            erros.append(_erro(campo, "Esperado o client_uuid do anexo declarado no lote."))
            continue
        uuids.append(item)

    if anexos is not None:
        for uuid in uuids:
            if uuid not in anexos:
                erros.append(
                    _erro(
                        campo, f"O anexo '{uuid}' nao foi declarado na lista de anexos do registro."
                    )
                )

    minimo, maximo = pergunta.get("minimo"), pergunta.get("maximo")
    if minimo is not None and len(uuids) < minimo:
        erros.append(_erro(campo, f"Envie ao menos {int(minimo)} arquivo(s)."))
    if maximo is not None and len(uuids) > maximo:
        erros.append(_erro(campo, f"Envie no maximo {int(maximo)} arquivo(s)."))


def _validar_gps(pergunta: dict, valor, erros: list[dict]) -> None:
    campo = pergunta["codigo"]
    if not isinstance(valor, dict):
        erros.append(_erro(campo, "Esperado um objeto com latitude e longitude."))
        return
    for chave, limite in (("latitude", 90.0), ("longitude", 180.0)):
        coordenada = valor.get(chave)
        if isinstance(coordenada, bool) or not isinstance(coordenada, int | float):
            erros.append(_erro(campo, f"'{chave}' ausente ou nao numerica."))
        elif abs(coordenada) > limite:
            erros.append(_erro(campo, f"'{chave}' fora do intervalo permitido."))


def _validar_valor(pergunta: dict, valor, erros: list[dict], *, anexos, obrigatoria: bool) -> None:
    tipo = pergunta["tipo"]
    if tipo in TIPOS_TEXTO:
        _validar_texto(pergunta, valor, erros)
    elif tipo in TIPOS_NUMERICOS:
        _validar_numero(pergunta, valor, erros)
    elif tipo in TIPOS_TEMPORAIS:
        _validar_temporal(pergunta, valor, erros)
    elif tipo == TipoPergunta.BOOLEANO:
        if not isinstance(valor, bool):
            erros.append(_erro(pergunta["codigo"], "Esperado verdadeiro ou falso."))
    elif tipo in TIPOS_ESCOLHA:
        _validar_escolha(pergunta, valor, erros)
    elif tipo == TipoPergunta.MATRIZ:
        _validar_matriz(pergunta, valor, erros, obrigatoria)
    elif tipo in TIPOS_MIDIA:
        _validar_midia(pergunta, valor, erros, anexos)
    elif tipo == TipoPergunta.GPS:
        _validar_gps(pergunta, valor, erros)


def validar_resposta(estrutura: dict, payload: dict, *, anexos: set[str] | None = None) -> None:
    """Confere o payload de uma coleta contra o estrutura congelada da versao.

    `anexos` sao os client_uuid declarados no mesmo registro: perguntas de midia apontam
    para eles, entao a referencia e conferida aqui e nao fica pendurada no vazio.
    """
    if not isinstance(payload, dict):
        raise RespostaInvalidaError("As respostas da coleta precisam ser um objeto.", [])

    perguntas = {p["codigo"]: p for p in perguntas_da_estrutura(estrutura)}
    erros: list[dict] = []

    for chave in payload:
        if chave not in perguntas:
            erros.append(_erro(chave, "Campo nao existe nesta versao do formulario."))

    estado = avaliar_condicoes(estrutura, payload)

    for codigo, pergunta in perguntas.items():
        situacao = estado[codigo]
        # Resposta de pergunta oculta e preservada sem reclamacao: a visibilidade depende do
        # que o coletor viu na tela, e derrubar o registro por isso seria perder dado de campo.
        if not situacao.visivel:
            continue
        valor = payload.get(codigo)
        if _vazio(valor):
            if situacao.obrigatorio:
                erros.append(_erro(codigo, f"'{pergunta['rotulo']}' e obrigatorio."))
            continue
        _validar_valor(pergunta, valor, erros, anexos=anexos, obrigatoria=situacao.obrigatorio)

    if erros:
        raise RespostaInvalidaError("As respostas não conferem com a versão do formulário.", erros)
