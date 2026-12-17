import { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
  Smartphone,
} from "lucide-react";

import { CustomOffcanvas } from "../../../../components/CustomOffcanvas";
import CustomSelect from "../../../../components/CustomSelect";
import { getApiErrorMessage, isApiCancel } from "../../../../api/client";
import { apiGet } from "../../../../api/requests/get";
import API_PATHS from "../../../../api/paths";

import type {
  AcessoAppData,
  DispositivoMonitoradoData,
  FormularioNoAparelhoData,
  SituacaoDispositivo,
} from "../type";
import {
  ROTULOS_SITUACAO_DISPOSITIVO,
  linkMapa,
  nomePlataforma,
  precisaoGps,
  resumoLote,
  separarNomeFormulario,
  tomDoEvento,
} from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";
import { tempoRelativo } from "../../../../utils/tempoRelativo";

import { MapaPontos, type PontoMapa } from "./MapaPontos";
import "./index.css";

const LIMITE = 100;
const ATUALIZACAO_MAPA_MS = 30_000;

const OPCOES_SITUACAO = [
  { value: "CONECTADO", label: "Conectados" },
  { value: "ENCERRADO", label: "Desconectados" },
  { value: "EXPIRADO", label: "Sessão expirada" },
];

// =========================================================
// FORMULÁRIOS NO APARELHO
// =========================================================
function ChipFormulario({
  formulario,
}: {
  formulario: FormularioNoAparelhoData;
}) {
  const { sigla } = separarNomeFormulario(formulario.NO_FORMULARIO ?? "");
  const rotulo = sigla || formulario.DS_CODIGO;
  const titulo = formulario.ST_ATUALIZADO
    ? `${formulario.NO_FORMULARIO ?? formulario.DS_CODIGO}: versão ${formulario.NU_VERSAO} (atual)`
    : `${formulario.NO_FORMULARIO ?? formulario.DS_CODIGO}: versão ${formulario.NU_VERSAO} no aparelho, vigente é a ${formulario.NU_VERSAO_VIGENTE}`;

  return (
    <span
      className={`monitoramento-app__form ${
        formulario.ST_ATUALIZADO ? "" : "monitoramento-app__form--desatualizado"
      }`}
      title={titulo}
    >
      {rotulo} v{formulario.NU_VERSAO}
    </span>
  );
}

// =========================================================
// PAINEL DO APARELHO
// =========================================================
function ViewDispositivo({
  dispositivo,
}: {
  dispositivo: DispositivoMonitoradoData;
}) {
  const [atividade, setAtividade] = useState<AcessoAppData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      try {
        const data = await apiGet<AcessoAppData[]>(
          API_PATHS.COLETA_MONITORAMENTO.ACESSOS,
          {
            params: {
              sessao_id: dispositivo.CO_SEQ_SESSAO_DISPOSITIVO,
              limit: 100,
            },
            signal: controller.signal,
          },
        );
        if (!controller.signal.aborted) setAtividade(data);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;
        setError(
          getApiErrorMessage(err, "Não foi possível carregar a atividade."),
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void carregar();
    return () => controller.abort();
  }, [dispositivo.CO_SEQ_SESSAO_DISPOSITIVO]);

  const dados: [string, string][] = [
    ["Coletor", dispositivo.NO_USUARIO],
    ["E-mail", dispositivo.DS_EMAIL],
    ["Perfil", dispositivo.NO_TIPO_USUARIO],
    [
      "Aparelho",
      `${nomePlataforma(dispositivo.DS_PLATAFORMA)}${
        dispositivo.DS_VERSAO_APLICATIVO
          ? ` · app v${dispositivo.DS_VERSAO_APLICATIVO}`
          : ""
      }`,
    ],
    ["Primeiro acesso", formatDateTime(dispositivo.DT_REGISTRO)],
    ["Último acesso", formatDateTime(dispositivo.DT_ULTIMO_ACESSO)],
    [
      "Última sincronização",
      formatDateTime(dispositivo.DT_ULTIMA_SINCRONIZACAO),
    ],
    dispositivo.DT_REVOGACAO
      ? ["Desconectado em", formatDateTime(dispositivo.DT_REVOGACAO)]
      : ["Sessão válida até", formatDateTime(dispositivo.DT_EXPIRACAO)],
    ["Coletas enviadas", String(dispositivo.NU_COLETAS)],
  ];

  // Posições registradas neste aparelho (login, cadastro e sincronizações).
  const pontos = useMemo<PontoMapa[]>(
    () =>
      atividade
        .filter(
          (acesso) =>
            acesso.NU_LATITUDE !== null && acesso.NU_LONGITUDE !== null,
        )
        .map((acesso, indice) => ({
          id: acesso.CO_SEQ_COLETA_ACESSO,
          latitude: acesso.NU_LATITUDE as number,
          longitude: acesso.NU_LONGITUDE as number,
          ativo: indice === 0,
          rotulo: `${acesso.NO_EVENTO} · ${formatDateTime(acesso.DT_REGISTRO)}`,
        })),
    [atividade],
  );

  return (
    <div className="monitoramento-app__view">
      <dl className="monitoramento-app__dados">
        {dados.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd title={valor}>{valor}</dd>
          </div>
        ))}
      </dl>

      <section>
        <h3 className="monitoramento-app__subtitulo">Localização</h3>
        {dispositivo.NU_LATITUDE === null ||
        dispositivo.NU_LONGITUDE === null ? (
          <p className="monitoramento-app__vazio">
            Este aparelho ainda não enviou localização.
          </p>
        ) : (
          <>
            <p className="monitoramento-app__posicao">
              <MapPin size={13} />
              Última posição {tempoRelativo(dispositivo.DT_LOCALIZACAO)}{" "}
              <span className="monitoramento-app__muted">
                {dispositivo.NU_LATITUDE.toFixed(6)},{" "}
                {dispositivo.NU_LONGITUDE.toFixed(6)}{" "}
                {precisaoGps(dispositivo.NU_PRECISAO_M)}
              </span>
              <a
                href={linkMapa(
                  dispositivo.NU_LATITUDE,
                  dispositivo.NU_LONGITUDE,
                )}
                target="_blank"
                rel="noreferrer"
              >
                Abrir no mapa
              </a>
            </p>
            {pontos.length > 0 && <MapaPontos pontos={pontos} altura={220} />}
          </>
        )}
      </section>

      <section>
        <h3 className="monitoramento-app__subtitulo">
          Formulários no aparelho
        </h3>
        {dispositivo.FORMULARIOS.length === 0 ? (
          <p className="monitoramento-app__vazio">
            Nenhum formulário baixado ainda.
          </p>
        ) : (
          <ul className="monitoramento-app__lista">
            {dispositivo.FORMULARIOS.map((formulario) => (
              <li key={formulario.DS_CODIGO}>
                <span className="monitoramento-app__lista-nome">
                  {formulario.NO_FORMULARIO ?? formulario.DS_CODIGO}
                </span>
                <span
                  className={
                    formulario.ST_ATUALIZADO
                      ? "monitoramento-app__ok"
                      : "monitoramento-app__alerta"
                  }
                >
                  v{formulario.NU_VERSAO}
                  {formulario.ST_ATUALIZADO
                    ? " · atual"
                    : ` · vigente v${formulario.NU_VERSAO_VIGENTE}`}
                </span>
                <span className="monitoramento-app__muted">
                  baixado {tempoRelativo(formulario.DT_DOWNLOAD)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="monitoramento-app__subtitulo">Atividade</h3>

        {error && (
          <div className="coleta-page__error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <p className="monitoramento-app__vazio">
            <LoaderCircle size={14} className="coleta-page__spin" />{" "}
            Carregando...
          </p>
        ) : atividade.length === 0 ? (
          <p className="monitoramento-app__vazio">
            Nenhuma atividade registrada.
          </p>
        ) : (
          <ul className="monitoramento-app__lista">
            {atividade.map((acesso) => {
              const detalhe =
                acesso.CO_TP_EVENTO === 56
                  ? resumoLote(acesso)
                  : acesso.DS_DETALHE;

              return (
                <li key={acesso.CO_SEQ_COLETA_ACESSO}>
                  <span className="monitoramento-app__muted monitoramento-app__data">
                    {formatDateTime(acesso.DT_REGISTRO)}
                  </span>
                  <span
                    className={`monitoramento-app__evento monitoramento-app__evento--${tomDoEvento(acesso.CO_TP_EVENTO)}`}
                  >
                    {acesso.NO_EVENTO}
                  </span>
                  <span
                    className="monitoramento-app__lista-nome"
                    title={detalhe ?? undefined}
                  >
                    {detalhe ?? ""}
                  </span>
                  <span className="monitoramento-app__muted monitoramento-app__acoes">
                    {acesso.NU_LATITUDE !== null &&
                      acesso.NU_LONGITUDE !== null && (
                        <a
                          href={linkMapa(
                            acesso.NU_LATITUDE,
                            acesso.NU_LONGITUDE,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          title={`${acesso.NU_LATITUDE.toFixed(6)}, ${acesso.NU_LONGITUDE.toFixed(6)} ${precisaoGps(acesso.NU_PRECISAO_M)}`}
                          aria-label="Abrir posição no mapa"
                        >
                          <MapPin size={13} />
                        </a>
                      )}
                    {acesso.DS_VERSAO_APLICATIVO
                      ? `app v${acesso.DS_VERSAO_APLICATIVO}`
                      : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

// =========================================================
// ABA DISPOSITIVOS
// =========================================================
export function MonitoramentoApp() {
  const [aparelhos, setAparelhos] = useState<DispositivoMonitoradoData[]>([]);
  const [busca, setBusca] = useState("");
  const [buscaAplicada, setBuscaAplicada] = useState("");
  const [situacao, setSituacao] = useState<SituacaoDispositivo | "">("");
  const [recarga, setRecarga] = useState(0);
  const [mapaAberto, setMapaAberto] = useState(false);

  // Com o mapa aberto, a lista e as posições se atualizam sozinhas.
  useEffect(() => {
    if (!mapaAberto) return;
    const timer = window.setInterval(
      () => setRecarga((valor) => valor + 1),
      ATUALIZACAO_MAPA_MS,
    );
    return () => window.clearInterval(timer);
  }, [mapaAberto]);
  const [loading, setLoading] = useState(true);
  const [temMais, setTemMais] = useState(false);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selecionado, setSelecionado] =
    useState<DispositivoMonitoradoData | null>(null);

  const overlayContainer =
    typeof document !== "undefined"
      ? document.querySelector<HTMLElement>(".l-workspace__content")
      : null;

  // Busca aplicada após uma pausa na digitação.
  useEffect(() => {
    const timer = window.setTimeout(() => setBuscaAplicada(busca.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [busca]);

  const params = useMemo(
    () => ({
      busca: buscaAplicada || undefined,
      situacao: situacao || undefined,
    }),
    [buscaAplicada, situacao],
  );

  useEffect(() => {
    const controller = new AbortController();

    async function carregar() {
      setLoading(true);

      try {
        const data = await apiGet<DispositivoMonitoradoData[]>(
          API_PATHS.COLETA_MONITORAMENTO.DISPOSITIVOS,
          {
            params: { ...params, offset: 0, limit: LIMITE },
            signal: controller.signal,
          },
        );
        if (controller.signal.aborted) return;

        setAparelhos(data);
        setTemMais(data.length === LIMITE);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;
        setError(
          getApiErrorMessage(err, "Não foi possível carregar os aparelhos."),
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void carregar();
    return () => controller.abort();
  }, [params, recarga]);

  async function carregarMais() {
    setCarregandoMais(true);

    try {
      const data = await apiGet<DispositivoMonitoradoData[]>(
        API_PATHS.COLETA_MONITORAMENTO.DISPOSITIVOS,
        { params: { ...params, offset: aparelhos.length, limit: LIMITE } },
      );
      setAparelhos((atuais) => [...atuais, ...data]);
      setTemMais(data.length === LIMITE);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Não foi possível carregar mais aparelhos."),
      );
    } finally {
      setCarregandoMais(false);
    }
  }

  const conectados = aparelhos.filter(
    (item) => item.SITUACAO === "CONECTADO",
  ).length;

  const pontos = useMemo<PontoMapa[]>(
    () =>
      aparelhos
        .filter(
          (item) => item.NU_LATITUDE !== null && item.NU_LONGITUDE !== null,
        )
        .map((item) => ({
          id: item.CO_SEQ_SESSAO_DISPOSITIVO,
          latitude: item.NU_LATITUDE as number,
          longitude: item.NU_LONGITUDE as number,
          ativo: item.SITUACAO === "CONECTADO",
          rotulo: `${item.NO_USUARIO} · ${item.NO_DISPOSITIVO ?? "Aparelho"} · ${tempoRelativo(item.DT_LOCALIZACAO)}`,
          onClick: () => setSelecionado(item),
        })),
    [aparelhos],
  );

  return (
    <div className="monitoramento-app">
      <div className="monitoramento-app__barra">
        <label className="monitoramento-app__busca">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            placeholder="Buscar coletor, e-mail, aparelho ou versão do app"
            aria-label="Buscar aparelhos"
            value={busca}
            onChange={(event) => setBusca(event.target.value)}
          />
        </label>

        <CustomSelect
          name="filtro_situacao"
          title="Filtrar por situação"
          placeholder="Todas as situações"
          dataOptions={OPCOES_SITUACAO}
          value={situacao}
          onChange={(event) =>
            setSituacao(event.target.value as SituacaoDispositivo | "")
          }
          className="coleta-page__filter coleta-page__filter--select"
          data-testid={false}
        />

        <button
          type="button"
          className={`monitoramento-app__botao-mapa ${
            mapaAberto ? "monitoramento-app__botao-mapa--ativo" : ""
          }`}
          onClick={() => setMapaAberto((aberto) => !aberto)}
          aria-pressed={mapaAberto}
          title={
            mapaAberto
              ? "Fechar mapa"
              : "Ver no mapa onde os aparelhos estão (atualiza a cada 30 s)"
          }
        >
          <MapPin size={14} />
          Mapa
          {mapaAberto && (
            <span className="monitoramento-app__ao-vivo">ao vivo</span>
          )}
        </button>

        <button
          type="button"
          className="monitoramento-app__atualizar"
          onClick={() => setRecarga((valor) => valor + 1)}
          title="Atualizar"
          aria-label="Atualizar"
        >
          <RefreshCw
            size={14}
            className={loading ? "coleta-page__spin" : undefined}
          />
        </button>
      </div>

      {error && (
        <div className="coleta-page__error" role="alert">
          {error}
        </div>
      )}

      {mapaAberto &&
        (pontos.length > 0 ? (
          <MapaPontos pontos={pontos} />
        ) : (
          <div className="monitoramento-app__mapa-vazio">
            <MapPin size={16} />
            Nenhum aparelho enviou localização ainda.
          </div>
        ))}

      {loading && aparelhos.length === 0 ? (
        <div className="coleta-page__state">
          <LoaderCircle size={22} className="coleta-page__spin" />
          Carregando aparelhos...
        </div>
      ) : aparelhos.length === 0 ? (
        <div className="coleta-page__state">
          <Smartphone size={28} />
          Nenhum aparelho encontrado.
        </div>
      ) : (
        <>
          <div className="coleta-page__tabela">
            <div className="monitoramento-app__linha monitoramento-app__linha--header">
              <span>Coletor</span>
              <span>Aparelho</span>
              <span>Formulários no aparelho</span>
              <span>Local</span>
              <span>Último acesso</span>
              <span>Sincronização</span>
              <span className="monitoramento-app__numero">Coletas</span>
              <span />
            </div>

            {aparelhos.map((item) => (
              <button
                key={item.CO_SEQ_SESSAO_DISPOSITIVO}
                type="button"
                className="monitoramento-app__linha monitoramento-app__linha--clicavel"
                onClick={() => setSelecionado(item)}
              >
                <span className="monitoramento-app__duas-linhas">
                  <strong>{item.NO_USUARIO}</strong>
                  <small>{item.DS_EMAIL}</small>
                </span>

                <span className="monitoramento-app__duas-linhas">
                  <strong
                    className={`monitoramento-app__situacao monitoramento-app__situacao--${item.SITUACAO.toLowerCase()}`}
                    title={ROTULOS_SITUACAO_DISPOSITIVO[item.SITUACAO]}
                  >
                    {item.NO_DISPOSITIVO ?? "Aparelho sem nome"}
                  </strong>
                  <small>
                    {nomePlataforma(item.DS_PLATAFORMA)}
                    {item.DS_VERSAO_APLICATIVO
                      ? ` · app v${item.DS_VERSAO_APLICATIVO}`
                      : ""}
                  </small>
                </span>

                <span className="monitoramento-app__forms">
                  {item.FORMULARIOS.length === 0 ? (
                    <span className="monitoramento-app__muted">Nenhum</span>
                  ) : (
                    item.FORMULARIOS.map((formulario) => (
                      <ChipFormulario
                        key={formulario.DS_CODIGO}
                        formulario={formulario}
                      />
                    ))
                  )}
                </span>

                {item.NU_LATITUDE !== null && item.NU_LONGITUDE !== null ? (
                  <span
                    className="monitoramento-app__duas-linhas"
                    title={`${item.NU_LATITUDE.toFixed(6)}, ${item.NU_LONGITUDE.toFixed(6)}`}
                  >
                    <strong className="monitoramento-app__local">
                      <MapPin size={12} />
                      {tempoRelativo(item.DT_LOCALIZACAO)}
                    </strong>
                    <small>{precisaoGps(item.NU_PRECISAO_M) || "GPS"}</small>
                  </span>
                ) : (
                  <span className="monitoramento-app__muted">Sem GPS</span>
                )}

                <span title={formatDateTime(item.DT_ULTIMO_ACESSO)}>
                  {tempoRelativo(item.DT_ULTIMO_ACESSO)}
                </span>

                <span title={formatDateTime(item.DT_ULTIMA_SINCRONIZACAO)}>
                  {tempoRelativo(item.DT_ULTIMA_SINCRONIZACAO)}
                </span>

                <span className="monitoramento-app__numero">
                  {item.NU_COLETAS}
                </span>

                <ChevronRight
                  size={15}
                  className="monitoramento-app__chevron"
                />
              </button>
            ))}
          </div>

          <div className="coleta-page__footer">
            <span>
              {aparelhos.length}{" "}
              {aparelhos.length === 1 ? "aparelho" : "aparelhos"} · {conectados}{" "}
              {conectados === 1 ? "conectado" : "conectados"}
            </span>

            {temMais && (
              <button
                type="button"
                className="coleta-page__secondary-button"
                onClick={() => void carregarMais()}
                disabled={carregandoMais}
              >
                {carregandoMais && (
                  <LoaderCircle size={15} className="coleta-page__spin" />
                )}
                Carregar mais
              </button>
            )}
          </div>
        </>
      )}

      <CustomOffcanvas
        open={selecionado !== null}
        onClose={() => setSelecionado(null)}
        container={overlayContainer}
        width="52vw"
        title={selecionado?.NO_DISPOSITIVO ?? "Aparelho"}
        subtitle={
          selecionado
            ? `${selecionado.NO_USUARIO} · ${ROTULOS_SITUACAO_DISPOSITIVO[selecionado.SITUACAO]}`
            : undefined
        }
      >
        {selecionado && (
          <ViewDispositivo
            key={selecionado.CO_SEQ_SESSAO_DISPOSITIVO}
            dispositivo={selecionado}
          />
        )}
      </CustomOffcanvas>
    </div>
  );
}
