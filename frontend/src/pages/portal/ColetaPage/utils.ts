import apiClient from "../../../api/client";
import { formatDate, formatDateTime } from "../../../utils/formatDate";

import type {
  CondicaoEstrutura,
  EstruturaFormulario,
  PerguntaEstrutura,
  RespostasColeta,
  TipoAcaoCondicao,
} from "./type";
import { DOMINIOS_JSON } from "../../../config/dominios";

export function formatCoordenadas(
  latitude: number | null,
  longitude: number | null,
  precisao?: number | null,
): string | null {
  if (latitude === null || longitude === null) return null;

  const texto = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;

  return precisao != null ? `${texto} (±${Math.round(precisao)} m)` : texto;
}

// =========================================================
// ESTRUTURA
// =========================================================

export function perguntasDaEstrutura(
  estrutura: EstruturaFormulario | null | undefined,
): PerguntaEstrutura[] {
  return (estrutura?.secoes ?? []).flatMap((secao) => secao.perguntas);
}

export function estaVazio(valor: unknown): boolean {
  if (valor === null || valor === undefined) return true;
  if (typeof valor === "string") return valor.trim() === "";
  if (Array.isArray(valor)) return valor.length === 0;
  if (typeof valor === "object") return Object.keys(valor).length === 0;
  return false;
}

// =========================================================
// CONDIÇÕES
// Mesma regra do servidor (validador.avaliar_condicoes):
// dentro de um grupo todas precisam bater; entre grupos, basta um.
// =========================================================

function escalares(valor: unknown): string[] {
  if (valor === null || valor === undefined) return [];
  if (typeof valor === "boolean") return [valor ? "true" : "false"];
  if (typeof valor === "string") return [valor];
  if (typeof valor === "number") return [String(valor)];
  if (Array.isArray(valor)) return valor.flatMap(escalares);

  if (typeof valor === "object") {
    const objeto = valor as Record<string, unknown>;

    return "valor" in objeto
      ? escalares(objeto.valor)
      : Object.values(objeto).flatMap(escalares);
  }

  return [String(valor)];
}

function numero(valor: unknown): number | null {
  if (typeof valor === "boolean") return null;

  const convertido = typeof valor === "number" ? valor : Number(valor);

  return valor !== null && valor !== "" && Number.isFinite(convertido)
    ? convertido
    : null;
}

function condicaoSatisfeita(
  condicao: CondicaoEstrutura,
  valor: unknown,
  respondida: boolean,
): boolean {
  const { operador } = condicao;
  const alvo = condicao.valor ?? "";

  if (operador === "PREENCHIDO") return respondida && !estaVazio(valor);
  if (operador === "NAO_PREENCHIDO") return !respondida || estaVazio(valor);
  if (!respondida || estaVazio(valor)) return false;

  const lista = escalares(valor);
  const contem =
    lista.includes(alvo) || lista.some((item) => item.includes(alvo));

  switch (operador) {
    case "IGUAL":
      return lista.includes(alvo);
    case "DIFERENTE":
      return !lista.includes(alvo);
    case "CONTEM":
      return contem;
    case "NAO_CONTEM":
      return !contem;
  }

  const esquerda = numero(valor);
  const direita = numero(alvo);

  if (esquerda === null || direita === null) return false;

  switch (operador) {
    case "MAIOR":
      return esquerda > direita;
    case "MAIOR_IGUAL":
      return esquerda >= direita;
    case "MENOR":
      return esquerda < direita;
    default:
      return esquerda <= direita;
  }
}

export function perguntasVisiveis(
  estrutura: EstruturaFormulario,
  respostas: RespostasColeta,
): Set<string> {
  const perguntas = perguntasDaEstrutura(estrutura);

  const regras = new Map<string, Map<number, CondicaoEstrutura[]>>();

  for (const condicao of estrutura.condicoes ?? []) {
    const chave = `${condicao.pergunta}|${condicao.acao}`;
    const grupos = regras.get(chave) ?? new Map<number, CondicaoEstrutura[]>();

    grupos.set(condicao.grupo, [
      ...(grupos.get(condicao.grupo) ?? []),
      condicao,
    ]);
    regras.set(chave, grupos);
  }

  let visiveis = new Set(perguntas.map((pergunta) => pergunta.codigo));

  const satisfaz = (codigo: string, acao: TipoAcaoCondicao) => {
    const grupos = regras.get(`${codigo}|${acao}`);

    if (!grupos) return false;

    return [...grupos.values()].some((condicoes) =>
      condicoes.every((condicao) =>
        condicaoSatisfeita(
          condicao,
          respostas[condicao.origem],
          visiveis.has(condicao.origem) && condicao.origem in respostas,
        ),
      ),
    );
  };

  // Uma pergunta oculta anula as próprias regras: propaga até estabilizar.
  for (let passada = 0; passada <= perguntas.length; passada += 1) {
    const proximo = new Set<string>();

    for (const { codigo } of perguntas) {
      const exigeExibicao = regras.has(`${codigo}|EXIBIR`);
      const visivel = exigeExibicao ? satisfaz(codigo, "EXIBIR") : true;

      if (visivel && !satisfaz(codigo, "OCULTAR")) {
        proximo.add(codigo);
      }
    }

    const estavel =
      proximo.size === visiveis.size &&
      [...proximo].every((codigo) => visiveis.has(codigo));

    visiveis = proximo;

    if (estavel) break;
  }

  return visiveis;
}

// =========================================================
// FORMATAÇÃO DAS RESPOSTAS
// =========================================================

function rotuloOpcao(pergunta: PerguntaEstrutura, item: unknown): string {
  const opcoes = new Map(
    pergunta.opcoes.map((opcao) => [opcao.valor, opcao.rotulo]),
  );

  if (item && typeof item === "object" && "valor" in item) {
    const { valor, texto } = item as { valor: string; texto?: string };
    const rotulo = opcoes.get(valor) ?? String(valor);

    return texto ? `${rotulo}: ${texto}` : rotulo;
  }

  return opcoes.get(String(item)) ?? String(item);
}

function formatNumero(valor: number): string {
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: 6 });
}

export function formatarResposta(
  pergunta: PerguntaEstrutura,
  valor: unknown,
): string {
  switch (pergunta.tipo) {
    case "BOOLEANO":
      return valor ? "Sim" : "Não";

    case "NUMERO":
    case "INTEIRO": {
      if (typeof valor !== "number") return String(valor);

      const texto = formatNumero(valor);

      return pergunta.unidade ? `${texto} ${pergunta.unidade}` : texto;
    }

    case "DATA":
      return typeof valor === "string" ? formatDate(valor) : String(valor);

    case "DATA_HORA":
      return typeof valor === "string" ? formatDateTime(valor) : String(valor);

    case "SELECAO_UNICA":
    case "SELECAO_MULTIPLA":
      return (Array.isArray(valor) ? valor : [valor])
        .map((item) => rotuloOpcao(pergunta, item))
        .join("; ");

    case "GPS": {
      // O aplicativo grava a precisão em metros como `precisao_m`.
      const gps = valor as {
        latitude?: number;
        longitude?: number;
        precisao_m?: number;
        precisao?: number;
      };

      return (
        formatCoordenadas(
          gps.latitude ?? null,
          gps.longitude ?? null,
          gps.precisao_m ?? gps.precisao,
        ) ?? "Não informado"
      );
    }

    default:
      if (Array.isArray(valor)) return valor.map(String).join(", ");
      if (valor && typeof valor === "object") {
        return Object.values(valor).map(String).join(", ");
      }

      return String(valor);
  }
}

export const ROTULOS_TIPO_PERGUNTA: Record<string, string> = {
  TEXTO: "Texto curto",
  TEXTO_LONGO: "Texto longo",
  NUMERO: "Número",
  INTEIRO: "Número inteiro",
  DATA: "Data",
  HORA: "Hora",
  DATA_HORA: "Data e hora",
  BOOLEANO: "Sim/Não",
  SELECAO_UNICA: "Seleção única",
  SELECAO_MULTIPLA: "Seleção múltipla",
  MATRIZ: "Grade",
  FOTO: "Foto",
  AUDIO: "Áudio",
  VIDEO: "Vídeo",
  GPS: "Localização GPS",
};

// =========================================================
// ARQUIVOS (rotas autenticadas: baixadas como blob)
// =========================================================

export async function baixarBlob(path: string): Promise<Blob> {
  const response = await apiClient.get<Blob>(path, {
    responseType: "blob",
    timeout: 120000,
  });

  return response.data;
}

export function salvarArquivo(blob: Blob, nome: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =========================================================
// APRESENTAÇÃO DO FORMULÁRIO
// =========================================================

// "P2.1 — Diagnóstico..." → sigla "P2.1" e título "Diagnóstico...".
export function separarNomeFormulario(nome: string): {
  sigla: string | null;
  titulo: string;
} {
  const partes = /^(\S{1,8})\s+[—–-]\s+(.+)$/.exec(nome.trim());

  return partes
    ? { sigla: partes[1], titulo: partes[2] }
    : { sigla: null, titulo: nome };
}

const ROTULOS_OPERADOR: Record<string, string> = {
  IGUAL: "for",
  DIFERENTE: "for diferente de",
  MAIOR: "for maior que",
  MAIOR_IGUAL: "for maior ou igual a",
  MENOR: "for menor que",
  MENOR_IGUAL: "for menor ou igual a",
  CONTEM: "contiver",
  NAO_CONTEM: "não contiver",
  PREENCHIDO: "estiver preenchida",
  NAO_PREENCHIDO: "não estiver preenchida",
};

const ROTULOS_ACAO: Record<TipoAcaoCondicao, string> = {
  EXIBIR: "Exibida somente quando",
  OCULTAR: "Oculta quando",
  OBRIGAR: "Obrigatória quando",
};

// Mesmo texto do PDF do formulário: E dentro do grupo, OU entre grupos.
export function descreverCondicoes(
  codigo: string,
  estrutura: EstruturaFormulario,
): string[] {
  const perguntas = new Map(
    perguntasDaEstrutura(estrutura).map((pergunta) => [
      pergunta.codigo,
      pergunta,
    ]),
  );
  const condicoes = (estrutura.condicoes ?? []).filter(
    (condicao) => condicao.pergunta === codigo,
  );

  return (["EXIBIR", "OCULTAR", "OBRIGAR"] as TipoAcaoCondicao[]).flatMap(
    (acao) => {
      const grupos = new Map<number, CondicaoEstrutura[]>();

      for (const condicao of condicoes.filter((item) => item.acao === acao)) {
        grupos.set(condicao.grupo, [
          ...(grupos.get(condicao.grupo) ?? []),
          condicao,
        ]);
      }

      if (grupos.size === 0) return [];

      const partes = [...grupos.entries()]
        .sort(([a], [b]) => a - b)
        .map(([, itens]) =>
          itens
            .map((item) => {
              const origem = perguntas.get(item.origem);
              const nome = origem?.rotulo ?? item.origem;
              const operador = ROTULOS_OPERADOR[item.operador] ?? item.operador;

              if (
                item.operador === "PREENCHIDO" ||
                item.operador === "NAO_PREENCHIDO"
              ) {
                return `“${nome}” ${operador}`;
              }

              const valor =
                origem?.opcoes.find((opcao) => opcao.valor === item.valor)
                  ?.rotulo ?? item.valor;

              return `“${nome}” ${operador} “${valor}”`;
            })
            .join(" e "),
        );

      return [`${ROTULOS_ACAO[acao]} ${partes.join(" ou ")}.`];
    },
  );
}

// =========================================================
// MONITORAMENTO DO APLICATIVO
// =========================================================

const EVENTOS_ACESSO = [
  { valor: 53, rotulo: "Login", tom: "azul" },
  { valor: 54, rotulo: "Cadastro", tom: "azul" },
  { valor: 55, rotulo: "Logout", tom: "neutro" },
  { valor: 56, rotulo: "Sincronização", tom: "verde" },
  { valor: 57, rotulo: "Login recusado", tom: "vermelho" },
  { valor: 58, rotulo: "Sessão revogada", tom: "amarelo" },
] as const;

export function tomDoEvento(codigo: number): string {
  return (
    EVENTOS_ACESSO.find((evento) => evento.valor === codigo)?.tom ?? "neutro"
  );
}

export const ROTULOS_SITUACAO_DISPOSITIVO: Record<string, string> = {
  CONECTADO: "Conectado",
  ENCERRADO: "Desconectado",
  EXPIRADO: "Sessão expirada",
};

export function nomePlataforma(valor: string | null | undefined): string {
  if (!valor) return "Plataforma não informada";
  const chave = valor.toLowerCase();
  if (chave === "android") return "Android";
  if (chave === "ios") return "iOS";
  return valor;
}

/** Resumo de um lote: "3 recebidas · 3 gravadas · 0 com erro". */
export function resumoLote(acesso: {
  NU_RECEBIDOS: number | null;
  NU_GRAVADOS: number | null;
  NU_IGNORADOS: number | null;
  NU_ERROS: number | null;
}): string {
  const partes = [
    `${acesso.NU_RECEBIDOS ?? 0} ${acesso.NU_RECEBIDOS === 1 ? "recebida" : "recebidas"}`,
    `${acesso.NU_GRAVADOS ?? 0} ${acesso.NU_GRAVADOS === 1 ? "gravada" : "gravadas"}`,
  ];
  if (acesso.NU_IGNORADOS)
    partes.push(`${acesso.NU_IGNORADOS} já existente(s)`);
  if (acesso.NU_ERROS) partes.push(`${acesso.NU_ERROS} com erro`);
  return partes.join(" · ");
}

/** Link para abrir a posição no OpenStreetMap. */
export function linkMapa(latitude: number, longitude: number): string {
  return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`;
}

/** "±12 m"; vazio quando o aparelho não informa a precisão. */
export function precisaoGps(metros: number | null | undefined): string {
  if (metros === null || metros === undefined) return "";
  return metros >= 1000
    ? `±${(metros / 1000).toFixed(1)} km`
    : `±${Math.round(metros)} m`;
}

const STATUS = DOMINIOS_JSON.STATUS_SINCRONIZACAO_COLETA;

/** Cor da etiqueta de situação da coleta (classes em ViewColeta/index.css). */
export function classeSituacao(status: number): string {
  if (status === STATUS.SINCRONIZADO || status === STATUS.ATUALIZADO) {
    return "situacao-coleta--ok";
  }

  if (status === STATUS.ERRO) return "situacao-coleta--erro";

  return "situacao-coleta--atencao";
}
