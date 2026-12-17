from enum import IntEnum


class TipoUsuario(IntEnum):
    USUARIO_COMUM = 2
    ADMINISTRADOR = 3
    MASTER = 4


class StatusAtivoInativoBloqueado(IntEnum):
    ATIVO = 6
    INATIVO = 7
    BLOQUEADO = 8


class TipoDado(IntEnum):
    TABULAR = 10
    GEOESPACIAL_VETORIAL = 11
    GEOESPACIAL_RASTER = 12
    DOCUMENTAL = 13


class TemaDado(IntEnum):
    RECURSOS_HIDRICOS = 15
    AGROPECUARIA_IRRIGACAO = 16
    FUNDIARIO = 17
    MEIO_AMBIENTE = 18
    INFRAESTRUTURA = 19
    SOCIOECONOMIA_DEMOGRAFIA = 20


class PeriodicidadeDado(IntEnum):
    DIARIA = 22
    SEMANAL = 23
    MENSAL = 24
    TRIMESTRAL = 25
    SEMESTRAL = 26
    ANUAL = 27
    DECENAL = 28
    EVENTUAL = 29
    NAO_INFORMADA = 30


class TipoTratamentoDado(IntEnum):
    CONVERSAO_FORMATO = 32


class StatusSincronizacaoColeta(IntEnum):
    SINCRONIZADO = 34
    ATUALIZADO = 35
    IGNORADO_DUPLICADO = 36
    CONFLITO_DESCARTADO = 37
    ERRO = 38


class StatusEnvioAnexo(IntEnum):
    PENDENTE = 40
    ENVIANDO = 41
    CONCLUIDO = 42
    ERRO = 43


class TipoMidia(IntEnum):
    FOTO = 45
    VIDEO = 46
    AUDIO = 47
    DOCUMENTO = 48


class StatusVersaoFormulario(IntEnum):
    PUBLICADA = 50
    SUBSTITUIDA = 51


class EventoAcessoAplicativo(IntEnum):
    LOGIN = 53
    CADASTRO = 54
    LOGOUT = 55
    SINCRONIZACAO = 56
    LOGIN_RECUSADO = 57
    SESSAO_REVOGADA = 58
