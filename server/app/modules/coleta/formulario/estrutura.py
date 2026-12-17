"""Leitura e impressão digital da estrutura compilada de um formulário.

A estrutura (DS_ESTRUTURA) é o documento que o aplicativo guarda offline. O hash
identifica a estrutura, não a linha do banco: por isso a serialização é determinística
(chaves ordenadas, sem espaços). O mesmo cálculo gera o DS_HASH da carga em DML.
"""

import hashlib
import json
from enum import StrEnum
from typing import Any


class TipoPergunta(StrEnum):
    TEXTO = "TEXTO"
    TEXTO_LONGO = "TEXTO_LONGO"
    NUMERO = "NUMERO"
    INTEIRO = "INTEIRO"
    DATA = "DATA"
    HORA = "HORA"
    DATA_HORA = "DATA_HORA"
    BOOLEANO = "BOOLEANO"
    SELECAO_UNICA = "SELECAO_UNICA"
    SELECAO_MULTIPLA = "SELECAO_MULTIPLA"
    MATRIZ = "MATRIZ"
    FOTO = "FOTO"
    AUDIO = "AUDIO"
    VIDEO = "VIDEO"
    GPS = "GPS"


class TipoOperadorCondicao(StrEnum):
    IGUAL = "IGUAL"
    DIFERENTE = "DIFERENTE"
    MAIOR = "MAIOR"
    MAIOR_IGUAL = "MAIOR_IGUAL"
    MENOR = "MENOR"
    MENOR_IGUAL = "MENOR_IGUAL"
    CONTEM = "CONTEM"
    NAO_CONTEM = "NAO_CONTEM"
    PREENCHIDO = "PREENCHIDO"
    NAO_PREENCHIDO = "NAO_PREENCHIDO"


class TipoAcaoCondicao(StrEnum):
    EXIBIR = "EXIBIR"
    OCULTAR = "OCULTAR"
    OBRIGAR = "OBRIGAR"


TIPOS_TEXTO = {TipoPergunta.TEXTO, TipoPergunta.TEXTO_LONGO}
TIPOS_NUMERICOS = {TipoPergunta.NUMERO, TipoPergunta.INTEIRO}
TIPOS_TEMPORAIS = {TipoPergunta.DATA, TipoPergunta.HORA, TipoPergunta.DATA_HORA}
TIPOS_ESCOLHA = {TipoPergunta.SELECAO_UNICA, TipoPergunta.SELECAO_MULTIPLA}
TIPOS_MIDIA = {TipoPergunta.FOTO, TipoPergunta.AUDIO, TipoPergunta.VIDEO}


def json_canonico(dados: dict[str, Any]) -> str:
    return json.dumps(dados, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def calcular_hash(estrutura: dict[str, Any]) -> str:
    return hashlib.sha256(json_canonico(estrutura).encode("utf-8")).hexdigest()


def hash_catalogo(itens: list[tuple[str, int, str]]) -> str:
    """Impressão digital do manifesto inteiro: (código, versão, hash) de cada formulário."""
    corpo = ";".join(f"{codigo}:{versao}:{h}" for codigo, versao, h in sorted(itens))
    return hashlib.sha256(corpo.encode("utf-8")).hexdigest()


def perguntas_da_estrutura(estrutura: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not estrutura:
        return []
    return [
        pergunta for secao in estrutura.get("secoes", []) for pergunta in secao.get("perguntas", [])
    ]


def total_perguntas(estrutura: dict[str, Any] | None) -> int:
    return len(perguntas_da_estrutura(estrutura))
