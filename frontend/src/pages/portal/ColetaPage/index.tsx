import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Download,
  FileStack,
  LoaderCircle,
  Search,
  Smartphone,
  X,
} from "lucide-react";

import { CustomOffcanvas } from "../../../components/CustomOffcanvas";
import CustomInputDate from "../../../components/CustomInputDate";
import CustomSelect from "../../../components/CustomSelect";
import { getApiErrorMessage, isApiCancel } from "../../../api/client";
import { apiGet } from "../../../api/requests/get";
import API_PATHS from "../../../api/paths";
import { useUser } from "../../../providers/UserProvider/context";

import { CardColeta } from "./CardColeta";
import { CabecalhoFormularios, CardFormulario } from "./CardFormulario";
import { MonitoramentoApp } from "./MonitoramentoApp";
import { ViewColeta } from "./ViewColeta";
import { ViewFormulario } from "./ViewFormulario";
import type { ColetaData, ColetaFiltros, ColetaFormularioData } from "./type";
import { baixarBlob, salvarArquivo, separarNomeFormulario } from "./utils";
import { normalizarBusca } from "../../../utils/normalizarBusca";

import "./index.css";

type ColetaAba = "coletas" | "formularios" | "dispositivos";

type Selecao =
  | { tipo: "coleta"; item: ColetaData }
  | { tipo: "formulario"; item: ColetaFormularioData };

const PAGE_SIZE = 50;

const FILTROS_INICIAIS: ColetaFiltros = {
  formulario: "",
  dt_inicio: "",
  dt_fim: "",
};

// Datas do filtro em horário local, enviadas ao servidor com fuso.
function inicioDoDia(value: string): string | undefined {
  return value ? new Date(`${value}T00:00:00`).toISOString() : undefined;
}

function fimDoDia(value: string): string | undefined {
  return value ? new Date(`${value}T23:59:59.999`).toISOString() : undefined;
}

export function ColetaPage() {
  const { isAdmin } = useUser();

  // =========================================================
  // ABAS
  // =========================================================
  const [aba, setAba] = useState<ColetaAba>("coletas");
  const [versaoFormulario, setVersaoFormulario] = useState<number | null>(null);
  const [erroPdfFormulario, setErroPdfFormulario] = useState<string | null>(
    null,
  );

  // =========================================================
  // FORMULÁRIOS (somente administradores)
  // =========================================================
  const [formularios, setFormularios] = useState<ColetaFormularioData[]>([]);
  const [loadingFormularios, setLoadingFormularios] = useState(isAdmin);
  const [errorFormularios, setErrorFormularios] = useState<string | null>(null);

  // =========================================================
  // COLETAS
  // =========================================================
  const [coletas, setColetas] = useState<ColetaData[]>([]);
  const [filtros, setFiltros] = useState<ColetaFiltros>(FILTROS_INICIAIS);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // =========================================================
  // OFFCANVAS
  // =========================================================
  const [selecao, setSelecao] = useState<Selecao | null>(null);
  const [downloading, setDownloading] = useState(false);

  const overlayContainer =
    typeof document !== "undefined"
      ? document.querySelector<HTMLElement>(".l-workspace__content")
      : null;

  // =========================================================
  // PARÂMETROS DA CONSULTA
  // =========================================================
  const params = useMemo(
    () => ({
      formulario: filtros.formulario || undefined,
      dt_inicio: inicioDoDia(filtros.dt_inicio),
      dt_fim: fimDoDia(filtros.dt_fim),
    }),
    [filtros],
  );

  // =========================================================
  // GET ALL FORMULÁRIOS
  // =========================================================
  useEffect(() => {
    if (!isAdmin) return;

    const controller = new AbortController();

    async function loadFormularios() {
      try {
        const data = await apiGet<ColetaFormularioData[]>(
          API_PATHS.COLETA_FORMULARIO.LIST,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setFormularios(data);
        setErrorFormularios(null);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;

        setErrorFormularios(
          getApiErrorMessage(err, "Não foi possível carregar os formulários."),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingFormularios(false);
        }
      }
    }

    void loadFormularios();

    return () => {
      controller.abort();
    };
  }, [isAdmin]);

  // =========================================================
  // GET ALL COLETAS - RECARREGA AO MUDAR FILTROS
  // =========================================================
  useEffect(() => {
    const controller = new AbortController();

    async function loadColetas() {
      setLoading(true);

      try {
        const data = await apiGet<ColetaData[]>(API_PATHS.COLETA.LIST, {
          params: { ...params, offset: 0, limit: PAGE_SIZE },
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        setColetas(data);
        setHasMore(data.length === PAGE_SIZE);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;

        setError(
          getApiErrorMessage(err, "Não foi possível carregar as coletas."),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadColetas();

    return () => {
      controller.abort();
    };
  }, [params]);

  async function loadMore() {
    setLoadingMore(true);

    try {
      const data = await apiGet<ColetaData[]>(API_PATHS.COLETA.LIST, {
        params: { ...params, offset: coletas.length, limit: PAGE_SIZE },
      });

      setColetas((atuais) => [...atuais, ...data]);
      setHasMore(data.length === PAGE_SIZE);
    } catch (err) {
      setError(
        getApiErrorMessage(err, "Não foi possível carregar mais coletas."),
      );
    } finally {
      setLoadingMore(false);
    }
  }

  // =========================================================
  // NOMES E OPÇÕES DE FORMULÁRIO
  // =========================================================
  const nomesFormulario = useMemo(
    () =>
      new Map(formularios.map((item) => [item.DS_CODIGO, item.NO_FORMULARIO])),
    [formularios],
  );

  const opcoesFormulario = useMemo(() => {
    if (formularios.length) {
      return formularios.map((item) => ({
        value: item.DS_CODIGO,
        label: item.NO_FORMULARIO,
      }));
    }

    // Usuário comum: deriva das próprias coletas.
    const nomes = new Map(
      coletas.map((item) => [
        item.DS_CODIGO_FORMULARIO,
        item.NO_FORMULARIO ?? item.DS_CODIGO_FORMULARIO,
      ]),
    );

    return [...nomes]
      .sort(([, a], [, b]) => a.localeCompare(b, "pt-BR"))
      .map(([codigo, nome]) => ({ value: codigo, label: nome }));
  }, [formularios, coletas]);

  // =========================================================
  // FILTRO LOCAL
  // =========================================================
  const term = normalizarBusca(search);

  const coletasFiltradas = useMemo(() => {
    if (!term) return coletas;

    return coletas.filter((item) =>
      [
        `#${item.CO_SEQ_COLETA}`,
        item.DS_CODIGO_FORMULARIO,
        item.NO_FORMULARIO,
        item.NO_USUARIO,
        item.DS_DISPOSITIVO,
        item.DS_CLIENT_UUID,
      ].some((value) => normalizarBusca(value).includes(term)),
    );
  }, [coletas, term]);

  const formulariosFiltrados = useMemo(() => {
    if (!term) return formularios;

    return formularios.filter((item) =>
      [
        item.NO_FORMULARIO,
        item.DS_CODIGO,
        item.DS_DESCRICAO,
        item.DS_CATEGORIA,
      ].some((value) => normalizarBusca(value).includes(term)),
    );
  }, [formularios, term]);

  const temFiltros =
    filtros.formulario !== "" ||
    filtros.dt_inicio !== "" ||
    filtros.dt_fim !== "";

  function atualizarFiltro(campo: keyof ColetaFiltros, valor: string) {
    setFiltros((atuais) => ({ ...atuais, [campo]: valor }));
  }

  // =========================================================
  // PDF
  // =========================================================
  async function baixarPdf(coleta: ColetaData) {
    setDownloading(true);

    try {
      const blob = await baixarBlob(API_PATHS.COLETA.PDF(coleta.CO_SEQ_COLETA));

      salvarArquivo(
        blob,
        `coleta_${coleta.CO_SEQ_COLETA}_${coleta.DS_CODIGO_FORMULARIO}.pdf`,
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "Não foi possível gerar o PDF."));
    } finally {
      setDownloading(false);
    }
  }

  async function baixarPdfFormulario(
    formulario: ColetaFormularioData,
    numero: number,
  ) {
    setDownloading(true);
    setErroPdfFormulario(null);

    try {
      const blob = await baixarBlob(
        API_PATHS.COLETA_FORMULARIO.VERSAO_PDF(
          formulario.CO_SEQ_FORMULARIO,
          numero,
        ),
      );

      salvarArquivo(blob, `formulario_${formulario.DS_CODIGO}_v${numero}.pdf`);
    } catch (err) {
      setErroPdfFormulario(
        getApiErrorMessage(err, "Não foi possível gerar o PDF."),
      );
    } finally {
      setDownloading(false);
    }
  }

  const aoMudarVersao = useCallback((numero: number | null) => {
    setVersaoFormulario(numero);
    setErroPdfFormulario(null);
  }, []);

  // =========================================================
  // CONFIGURAÇÃO DO OFFCANVAS
  // =========================================================
  const panelTitle = (() => {
    if (!selecao) return "";
    if (selecao.tipo === "coleta")
      return `Coleta #${selecao.item.CO_SEQ_COLETA}`;

    // Sigla do questionário em destaque; o restante do nome como texto.
    const { sigla, titulo } = separarNomeFormulario(selecao.item.NO_FORMULARIO);

    return sigla ? (
      <span className="coleta-page__panel-title">
        <span className="coleta-page__sigla">{sigla}</span>
        {titulo}
      </span>
    ) : (
      titulo
    );
  })();

  const panelSubtitle =
    selecao?.tipo === "coleta"
      ? (selecao.item.NO_FORMULARIO ?? selecao.item.DS_CODIGO_FORMULARIO)
      : undefined;

  // =========================================================
  // RENDER
  // =========================================================
  return (
    <section className="coleta-page">
      {/* ABAS */}
      {isAdmin && (
        <div className="coleta-page__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={aba === "coletas"}
            className={`coleta-page__tab ${aba === "coletas" ? "coleta-page__tab--active" : ""}`}
            onClick={() => setAba("coletas")}
          >
            <ClipboardList size={16} />
            Coletas
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={aba === "formularios"}
            className={`coleta-page__tab ${aba === "formularios" ? "coleta-page__tab--active" : ""}`}
            onClick={() => setAba("formularios")}
          >
            <FileStack size={16} />
            Formulários
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={aba === "dispositivos"}
            className={`coleta-page__tab ${aba === "dispositivos" ? "coleta-page__tab--active" : ""}`}
            onClick={() => setAba("dispositivos")}
          >
            <Smartphone size={16} />
            Dispositivos
          </button>
        </div>
      )}

      {/* FILTROS */}
      {aba !== "dispositivos" && (
        <div className="coleta-page__toolbar">
          <label className="coleta-page__search">
            <Search size={14} aria-hidden="true" />

            <input
              type="search"
              aria-label={
                aba === "coletas"
                  ? "Pesquisar coletas"
                  : "Pesquisar formulários"
              }
              placeholder={
                aba === "coletas"
                  ? "Pesquisar por número, coletor ou dispositivo..."
                  : "Pesquisar formulários..."
              }
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          {aba === "coletas" && (
            <div className="coleta-page__filters">
              <CustomSelect
                name="filtro_formulario"
                title="Filtrar por formulário"
                placeholder="Todos os formulários"
                dataOptions={opcoesFormulario}
                value={filtros.formulario}
                onChange={(event) =>
                  atualizarFiltro("formulario", event.target.value)
                }
                className="coleta-page__filter coleta-page__filter--select"
                data-testid={false}
              />

              <CustomInputDate
                name="filtro_dt_inicio"
                title="Coletadas a partir de"
                value={filtros.dt_inicio}
                max={filtros.dt_fim || undefined}
                onChange={(event) =>
                  atualizarFiltro("dt_inicio", event.target.value)
                }
                className="coleta-page__filter"
                data-testid={false}
              />

              <CustomInputDate
                name="filtro_dt_fim"
                title="Coletadas até"
                value={filtros.dt_fim}
                min={filtros.dt_inicio || undefined}
                onChange={(event) =>
                  atualizarFiltro("dt_fim", event.target.value)
                }
                className="coleta-page__filter"
                data-testid={false}
              />

              {temFiltros && (
                <button
                  type="button"
                  className="coleta-page__clear-button"
                  onClick={() => setFiltros(FILTROS_INICIAIS)}
                  title="Limpar filtros"
                >
                  <X size={15} />
                  Limpar
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* LISTA DE COLETAS */}
      {aba === "coletas" && (
        <>
          {error && (
            <div className="coleta-page__error" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <div className="coleta-page__state">
              <LoaderCircle size={22} className="coleta-page__spin" />
              Carregando coletas...
            </div>
          ) : coletasFiltradas.length === 0 ? (
            <div className="coleta-page__state">
              <ClipboardList size={28} />
              Nenhuma coleta encontrada.
            </div>
          ) : (
            <>
              <div className="coleta-page__list">
                {coletasFiltradas.map((coleta) => (
                  <CardColeta
                    key={coleta.CO_SEQ_COLETA}
                    coleta={coleta}
                    nomeFormulario={
                      coleta.NO_FORMULARIO ??
                      nomesFormulario.get(coleta.DS_CODIGO_FORMULARIO)
                    }
                    onClick={(item) => setSelecao({ tipo: "coleta", item })}
                  />
                ))}
              </div>

              <div className="coleta-page__footer">
                <span>
                  {coletas.length}{" "}
                  {coletas.length === 1
                    ? "coleta carregada"
                    : "coletas carregadas"}
                </span>

                {hasMore && (
                  <button
                    type="button"
                    className="coleta-page__secondary-button"
                    onClick={loadMore}
                    disabled={loadingMore}
                  >
                    {loadingMore && (
                      <LoaderCircle size={15} className="coleta-page__spin" />
                    )}
                    Carregar mais
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* LISTA DE FORMULÁRIOS */}
      {aba === "formularios" && isAdmin && (
        <>
          {errorFormularios && (
            <div className="coleta-page__error" role="alert">
              {errorFormularios}
            </div>
          )}

          {loadingFormularios ? (
            <div className="coleta-page__state">
              <LoaderCircle size={22} className="coleta-page__spin" />
              Carregando formulários...
            </div>
          ) : formulariosFiltrados.length === 0 ? (
            <div className="coleta-page__state">
              <FileStack size={28} />
              Nenhum formulário encontrado.
            </div>
          ) : (
            <div className="coleta-page__tabela">
              <CabecalhoFormularios />
              {formulariosFiltrados.map((formulario) => (
                <CardFormulario
                  key={formulario.CO_SEQ_FORMULARIO}
                  formulario={formulario}
                  onClick={(item) => {
                    setVersaoFormulario(null);
                    setSelecao({ tipo: "formulario", item });
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* APARELHOS E ATIVIDADE DO APP DE COLETA */}
      {aba === "dispositivos" && isAdmin && <MonitoramentoApp />}

      {/* OFFCANVAS */}
      <CustomOffcanvas
        open={selecao !== null}
        onClose={() => setSelecao(null)}
        container={overlayContainer}
        width="60vw"
        title={panelTitle}
        subtitle={panelSubtitle}
        headerActions={
          selecao?.tipo === "coleta" ? (
            <button
              type="button"
              className="coleta-page__icon-button"
              onClick={() => void baixarPdf(selecao.item)}
              disabled={downloading}
              title="Baixar PDF da coleta"
              aria-label="Baixar PDF da coleta"
            >
              {downloading ? (
                <LoaderCircle size={17} className="coleta-page__spin" />
              ) : (
                <Download size={17} strokeWidth={1.8} />
              )}
            </button>
          ) : selecao?.tipo === "formulario" && versaoFormulario !== null ? (
            <button
              type="button"
              className="coleta-page__pdf-button"
              onClick={() =>
                void baixarPdfFormulario(selecao.item, versaoFormulario)
              }
              disabled={downloading}
              title={`Baixar PDF da versão ${versaoFormulario}`}
            >
              {downloading ? (
                <LoaderCircle size={14} className="coleta-page__spin" />
              ) : (
                <Download size={14} strokeWidth={1.8} />
              )}
              {downloading ? "Gerando..." : "Baixar PDF"}
            </button>
          ) : undefined
        }
      >
        {selecao?.tipo === "coleta" && (
          <ViewColeta
            key={`coleta-${selecao.item.CO_SEQ_COLETA}`}
            coletaId={selecao.item.CO_SEQ_COLETA}
          />
        )}

        {selecao?.tipo === "formulario" && (
          <ViewFormulario
            key={`formulario-${selecao.item.CO_SEQ_FORMULARIO}`}
            formulario={selecao.item}
            onVersaoChange={aoMudarVersao}
            erroPdf={erroPdfFormulario}
          />
        )}
      </CustomOffcanvas>
    </section>
  );
}
