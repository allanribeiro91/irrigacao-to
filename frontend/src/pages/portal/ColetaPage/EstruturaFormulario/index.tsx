import { useEffect, useMemo, useState, type ComponentType } from "react";
import {
  AlignLeft,
  Calendar,
  CalendarClock,
  Camera,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleDot,
  ClipboardList,
  Clock,
  FileImage,
  GitBranch,
  Grid3x3,
  Hash,
  ListChecks,
  LoaderCircle,
  MapPin,
  Mic,
  Paperclip,
  Search,
  ToggleLeft,
  Type,
  Video,
  type LucideProps,
} from "lucide-react";

import API_PATHS from "../../../../api/paths";
import { DOMINIOS_JSON } from "../../../../config/dominios";

import { CabecalhoCartao } from "../CabecalhoCartao";
import type {
  ColetaAnexoData,
  EstruturaFormulario as Estrutura,
  PerguntaEstrutura,
  RespostasColeta,
} from "../type";
import {
  ROTULOS_TIPO_PERGUNTA,
  baixarBlob,
  descreverCondicoes,
  estaVazio,
  formatarResposta,
  perguntasVisiveis,
} from "../utils";
import { normalizarBusca } from "../../../../utils/normalizarBusca";

import "./index.css";

// =========================================================
// TYPES
// =========================================================

interface EstruturaFormularioProps {
  estrutura: Estrutura;
  // Sem respostas, exibe a estrutura do formulário (pré-visualização).
  respostas?: RespostasColeta;
  anexos?: ColetaAnexoData[];
}

const CONCLUIDO = DOMINIOS_JSON.STATUS_ENVIO_ANEXO.CONCLUIDO;
const FOTO = DOMINIOS_JSON.TIPO_MIDIA.FOTO;

// =========================================================
// MÍDIA
// =========================================================

export function MiniaturaAnexo({ anexo }: { anexo: ColetaAnexoData }) {
  const [url, setUrl] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  const podeExibir =
    anexo.CO_ST_ENVIO === CONCLUIDO && anexo.CO_TP_MIDIA === FOTO;

  useEffect(() => {
    if (!podeExibir) return;

    let ativo = true;
    let objectUrl: string | null = null;

    baixarBlob(API_PATHS.COLETA.ANEXO_ARQUIVO(anexo.CO_SEQ_COLETA_ANEXO))
      .then((blob) => {
        if (!ativo) return;

        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (ativo) setFalhou(true);
      });

    return () => {
      ativo = false;

      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [anexo.CO_SEQ_COLETA_ANEXO, podeExibir]);

  const nome = anexo.NO_ARQUIVO ?? anexo.DS_CLIENT_UUID;

  if (anexo.CO_ST_ENVIO !== CONCLUIDO) {
    return (
      <span className="estrutura-formulario__midia estrutura-formulario__midia--pendente">
        <Paperclip size={14} />
        {nome} · arquivo ainda não recebido
      </span>
    );
  }

  if (!podeExibir || falhou) {
    return (
      <span className="estrutura-formulario__midia">
        <Paperclip size={14} />
        {nome}
      </span>
    );
  }

  return url ? (
    <a
      className="estrutura-formulario__foto"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={nome}
    >
      <img src={url} alt={nome} />
    </a>
  ) : (
    <span className="estrutura-formulario__foto estrutura-formulario__foto--loading">
      <LoaderCircle size={18} className="estrutura-formulario__spin" />
    </span>
  );
}

// =========================================================
// RESPOSTA
// =========================================================

function Resposta({
  pergunta,
  valor,
  anexos,
}: {
  pergunta: PerguntaEstrutura;
  valor: unknown;
  anexos: Map<string, ColetaAnexoData>;
}) {
  if (estaVazio(valor)) {
    return (
      <span className="estrutura-formulario__resposta estrutura-formulario__resposta--vazia">
        Não respondida
      </span>
    );
  }

  if (pergunta.tipo === "MATRIZ" && typeof valor === "object" && valor) {
    const colunas = new Map(pergunta.opcoes.map((o) => [o.valor, o.rotulo]));
    const linhas = valor as Record<string, unknown>;

    return (
      <table className="estrutura-formulario__matriz">
        <tbody>
          {pergunta.linhas.map((linha) => {
            const marcada = linhas[linha.codigo];
            const lista = Array.isArray(marcada) ? marcada : [marcada];

            return (
              <tr key={linha.codigo}>
                <th scope="row">{linha.rotulo}</th>
                <td>
                  {lista
                    .filter((item) => item !== null && item !== undefined)
                    .map((item) => colunas.get(String(item)) ?? String(item))
                    .join("; ") || "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  if (["FOTO", "AUDIO", "VIDEO"].includes(pergunta.tipo)) {
    const uuids = (Array.isArray(valor) ? valor : [valor]).map(String);

    return (
      <span className="estrutura-formulario__midias">
        {uuids.map((uuid) => {
          const anexo = anexos.get(uuid);

          return anexo ? (
            <MiniaturaAnexo key={uuid} anexo={anexo} />
          ) : (
            <span
              key={uuid}
              className="estrutura-formulario__midia estrutura-formulario__midia--pendente"
            >
              <FileImage size={14} />
              Anexo não recebido
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <span className="estrutura-formulario__resposta">
      {formatarResposta(pergunta, valor)}
    </span>
  );
}

// =========================================================
// ÍCONES POR TIPO DE PERGUNTA
// =========================================================

const ICONES_TIPO: Record<string, ComponentType<LucideProps>> = {
  TEXTO: Type,
  TEXTO_LONGO: AlignLeft,
  NUMERO: Hash,
  INTEIRO: Hash,
  DATA: Calendar,
  HORA: Clock,
  DATA_HORA: CalendarClock,
  BOOLEANO: ToggleLeft,
  SELECAO_UNICA: CircleDot,
  SELECAO_MULTIPLA: ListChecks,
  MATRIZ: Grid3x3,
  FOTO: Camera,
  AUDIO: Mic,
  VIDEO: Video,
  GPS: MapPin,
};

function IconeTipo({ tipo }: { tipo: string }) {
  const Icone = ICONES_TIPO[tipo] ?? Type;

  return (
    <span
      className="estrutura-formulario__tipo-icone"
      title={ROTULOS_TIPO_PERGUNTA[tipo] ?? tipo}
      aria-hidden="true"
    >
      <Icone size={14} strokeWidth={1.7} />
    </span>
  );
}

// =========================================================
// DEFINIÇÃO DA PERGUNTA (PRÉ-VISUALIZAÇÃO)
// =========================================================

function DefinicaoPergunta({
  pergunta,
  regras,
}: {
  pergunta: PerguntaEstrutura;
  regras: string[];
}) {
  const limites = [
    pergunta.minimo != null ? `mín. ${pergunta.minimo}` : null,
    pergunta.maximo != null ? `máx. ${pergunta.maximo}` : null,
    pergunta.unidade,
  ].filter(Boolean);

  const multipla = pergunta.tipo === "SELECAO_MULTIPLA";

  return (
    <>
      <span className="estrutura-formulario__tags">
        <span className="estrutura-formulario__tag">
          {ROTULOS_TIPO_PERGUNTA[pergunta.tipo] ?? pergunta.tipo}
        </span>

        {regras.length > 0 && (
          <span className="estrutura-formulario__tag estrutura-formulario__tag--condicional">
            <GitBranch size={11} />
            Condicional
          </span>
        )}

        {limites.length > 0 && (
          <span className="estrutura-formulario__tag">
            {limites.join(" · ")}
          </span>
        )}

        <span className="estrutura-formulario__codigo">{pergunta.codigo}</span>
      </span>

      {pergunta.ajuda && (
        <span className="estrutura-formulario__ajuda">{pergunta.ajuda}</span>
      )}

      {/* OPÇÕES */}
      {pergunta.tipo !== "MATRIZ" && pergunta.opcoes.length > 0 && (
        <ul
          className={`estrutura-formulario__opcoes ${multipla ? "estrutura-formulario__opcoes--multipla" : ""}`}
        >
          {pergunta.opcoes.map((opcao) => (
            <li key={opcao.valor}>
              <span
                className="estrutura-formulario__marca"
                aria-hidden="true"
              />
              {opcao.rotulo}
              {opcao.permite_texto && (
                <em className="estrutura-formulario__texto-livre">+ texto</em>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* GRADE */}
      {pergunta.tipo === "MATRIZ" && pergunta.linhas.length > 0 && (
        <div className="estrutura-formulario__grade">
          <table>
            <thead>
              <tr>
                <th scope="col">Item</th>
                {pergunta.opcoes.map((opcao) => (
                  <th key={opcao.valor} scope="col">
                    {opcao.rotulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pergunta.linhas.map((linha) => (
                <tr key={linha.codigo}>
                  <th scope="row">{linha.rotulo}</th>
                  {pergunta.opcoes.map((opcao) => (
                    <td key={opcao.valor}>
                      <span
                        className="estrutura-formulario__marca"
                        aria-hidden="true"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* REGRAS DE EXIBIÇÃO */}
      {regras.map((regra) => (
        <span key={regra} className="estrutura-formulario__regra">
          <GitBranch size={11} />
          {regra}
        </span>
      ))}
    </>
  );
}

// =========================================================
// CONTAGEM DE RESPOSTAS
// =========================================================

function Contagem({
  respondidas,
  total,
}: {
  respondidas: number;
  total: number;
}) {
  return (
    <span
      className={`estrutura-formulario__secao-contagem ${respondidas < total ? "estrutura-formulario__secao-contagem--parcial" : ""}`}
      title={`${respondidas} de ${total} respondidas`}
    >
      {respondidas} de {total}
    </span>
  );
}

// =========================================================
// ESTRUTURA DO FORMULÁRIO
// =========================================================

export function EstruturaFormulario({
  estrutura,
  respostas,
  anexos = [],
}: EstruturaFormularioProps) {
  const modoRespostas = respostas !== undefined;

  // As seções começam recolhidas: primeiro a visão geral, depois o detalhe.
  const [fechadas, setFechadas] = useState<Set<number>>(
    () => new Set(estrutura.secoes.map((_, indice) => indice)),
  );
  const [busca, setBusca] = useState("");

  const visiveis = useMemo(
    () => (modoRespostas ? perguntasVisiveis(estrutura, respostas) : null),
    [estrutura, respostas, modoRespostas],
  );

  const regras = useMemo(() => {
    const mapa = new Map<string, string[]>();

    if (modoRespostas) return mapa;

    for (const secao of estrutura.secoes) {
      for (const pergunta of secao.perguntas) {
        const frases = descreverCondicoes(pergunta.codigo, estrutura).filter(
          (frase) => !frase.startsWith("Obrigatória"),
        );

        if (frases.length) mapa.set(pergunta.codigo, frases);
      }
    }

    return mapa;
  }, [estrutura, modoRespostas]);

  const anexosPorUuid = useMemo(
    () => new Map(anexos.map((anexo) => [anexo.DS_CLIENT_UUID, anexo])),
    [anexos],
  );

  const termo = normalizarBusca(busca.trim());

  // Nas respostas a busca olha o que foi respondido, não as opções disponíveis.
  function textoResposta(pergunta: PerguntaEstrutura, valor: unknown): string[] {
    if (estaVazio(valor)) return [];

    if (pergunta.tipo === "MATRIZ" && valor && typeof valor === "object") {
      const marcadas = Object.values(valor).flat().map(String);

      return [
        ...pergunta.linhas.map((linha) => linha.rotulo),
        ...pergunta.opcoes
          .filter((opcao) => marcadas.includes(opcao.valor))
          .map((opcao) => opcao.rotulo),
      ];
    }

    return [formatarResposta(pergunta, valor)];
  }

  function textoBusca(pergunta: PerguntaEstrutura): string {
    const detalhes = respostas
      ? textoResposta(pergunta, respostas[pergunta.codigo])
      : [pergunta.ajuda ?? "", ...pergunta.opcoes.map((opcao) => opcao.rotulo)];

    return normalizarBusca(
      [pergunta.rotulo, pergunta.codigo, ...detalhes].join(" "),
    );
  }

  const secoes = estrutura.secoes.map((secao, indice) => {
    let perguntas = visiveis
      ? secao.perguntas.filter((pergunta) => visiveis.has(pergunta.codigo))
      : secao.perguntas;

    const total = perguntas.length;
    const respondidas = respostas
      ? perguntas.filter((pergunta) => !estaVazio(respostas[pergunta.codigo]))
          .length
      : 0;

    if (termo) {
      perguntas = perguntas.filter((pergunta) =>
        textoBusca(pergunta).includes(termo),
      );
    }

    return { secao, indice, perguntas, total, respondidas };
  });

  const encontradas = secoes.reduce(
    (total, item) => total + item.perguntas.length,
    0,
  );
  const totalPerguntas = secoes.reduce((soma, item) => soma + item.total, 0);
  const totalRespondidas = secoes.reduce(
    (soma, item) => soma + item.respondidas,
    0,
  );
  const todasFechadas = fechadas.size === estrutura.secoes.length;

  function alternar(indice: number) {
    setFechadas((atuais) => {
      const novas = new Set(atuais);

      if (novas.has(indice)) novas.delete(indice);
      else novas.add(indice);

      return novas;
    });
  }

  function alternarTodas() {
    setFechadas(
      todasFechadas
        ? new Set()
        : new Set(estrutura.secoes.map((_, indice) => indice)),
    );
  }

  return (
    <div
      className={`estrutura-formulario ${modoRespostas ? "estrutura-formulario--respostas" : ""}`}
    >
      {/* CABEÇALHO DAS RESPOSTAS: total na mesma coluna das contagens das seções */}
      {modoRespostas && (
        <CabecalhoCartao icone={ClipboardList} titulo="Respostas do formulário">
          <Contagem respondidas={totalRespondidas} total={totalPerguntas} />
        </CabecalhoCartao>
      )}

      {/* FERRAMENTAS */}
      <div className="estrutura-formulario__toolbar">
        {!modoRespostas && (
          <h3 className="estrutura-formulario__titulo">Perguntas</h3>
        )}

        <label className="estrutura-formulario__busca">
          <Search size={13} />
          <input
            type="search"
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
            placeholder={
              modoRespostas ? "Buscar pergunta ou resposta" : "Buscar pergunta"
            }
            aria-label={
              modoRespostas ? "Buscar perguntas e respostas" : "Buscar perguntas"
            }
          />
        </label>

        <button
          type="button"
          className="estrutura-formulario__alternar"
          onClick={alternarTodas}
        >
          {todasFechadas ? (
            <ChevronsUpDown size={13} />
          ) : (
            <ChevronsDownUp size={13} />
          )}
          {todasFechadas ? "Expandir tudo" : "Recolher tudo"}
        </button>
      </div>

      {termo && encontradas === 0 && (
        <div className="estrutura-formulario__vazio">
          Nenhuma pergunta encontrada para “{busca.trim()}”.
        </div>
      )}

      {secoes.map(({ secao, indice, perguntas, total, respondidas }) => {
        if (perguntas.length === 0) return null;

        // Durante a busca, as seções com resultado ficam abertas.
        const aberta = Boolean(termo) || !fechadas.has(indice);
        const idCorpo = `estrutura-secao-${indice}`;

        return (
          <section
            key={`${indice}-${secao.titulo}`}
            className={`estrutura-formulario__secao ${aberta ? "" : "estrutura-formulario__secao--fechada"}`}
          >
            <button
              type="button"
              className="estrutura-formulario__secao-header"
              onClick={() => alternar(indice)}
              aria-expanded={aberta}
              aria-controls={idCorpo}
            >
              <ChevronDown
                size={14}
                className="estrutura-formulario__secao-seta"
              />

              <span className="estrutura-formulario__secao-texto">
                <span className="estrutura-formulario__secao-titulo">
                  {secao.titulo}
                </span>
                {secao.descricao && (aberta || !modoRespostas) && (
                  <span className="estrutura-formulario__secao-descricao">
                    {secao.descricao}
                  </span>
                )}
              </span>

              {modoRespostas ? (
                <Contagem respondidas={respondidas} total={total} />
              ) : (
                <span
                  className="estrutura-formulario__secao-contagem"
                  title={`${perguntas.length} ${perguntas.length === 1 ? "pergunta" : "perguntas"}`}
                >
                  {perguntas.length}
                </span>
              )}
            </button>

            {aberta && (
              <ol id={idCorpo} className="estrutura-formulario__perguntas">
                {perguntas.map((pergunta) => (
                  <li
                    key={pergunta.codigo}
                    className="estrutura-formulario__pergunta"
                  >
                    {!modoRespostas && <IconeTipo tipo={pergunta.tipo} />}

                    <div className="estrutura-formulario__pergunta-corpo">
                      <span className="estrutura-formulario__rotulo">
                        {pergunta.rotulo}
                        {!modoRespostas && pergunta.obrigatorio && (
                          <span
                            className="estrutura-formulario__obrigatoria"
                            title="Resposta obrigatória"
                          >
                            *
                          </span>
                        )}
                      </span>

                      {modoRespostas ? (
                        <Resposta
                          pergunta={pergunta}
                          valor={respostas[pergunta.codigo]}
                          anexos={anexosPorUuid}
                        />
                      ) : (
                        <DefinicaoPergunta
                          pergunta={pergunta}
                          regras={regras.get(pergunta.codigo) ?? []}
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
