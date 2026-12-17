import { useEffect, useMemo, useState } from "react";
import { Fingerprint, LoaderCircle, Users } from "lucide-react";

import { apiGet } from "../../../../api/requests/get";
import API_PATHS from "../../../../api/paths";
import { getApiErrorMessage, isApiCancel } from "../../../../api/client";
import { getDominioLabelByKey } from "../../../../config/dominios";

import { EstruturaFormulario } from "../EstruturaFormulario";
import type { ColetaFormularioData, ColetaFormularioVersaoData } from "../type";
import { perguntasDaEstrutura } from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "../ViewColeta/index.css";
import "./index.css";

interface ViewFormularioProps {
  formulario: ColetaFormularioData;
  // Versão em exibição, para o botão de PDF no cabeçalho do painel.
  onVersaoChange?: (numero: number | null) => void;
  erroPdf?: string | null;
}

export function ViewFormulario({
  formulario,
  onVersaoChange,
  erroPdf = null,
}: ViewFormularioProps) {
  const [versoes, setVersoes] = useState<ColetaFormularioVersaoData[]>([]);
  const [numero, setNumero] = useState<number | null>(
    formulario.NU_VERSAO_PUBLICADA,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // =======================================================
  // GET VERSÕES
  // =======================================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadVersoes() {
      try {
        const data = await apiGet<ColetaFormularioVersaoData[]>(
          API_PATHS.COLETA_FORMULARIO.VERSOES(formulario.CO_SEQ_FORMULARIO),
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setVersoes(data);
        setNumero((atual) => atual ?? data.at(-1)?.NU_VERSAO ?? null);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;

        setError(
          getApiErrorMessage(err, "Não foi possível carregar o formulário."),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadVersoes();

    return () => {
      controller.abort();
    };
  }, [formulario.CO_SEQ_FORMULARIO]);

  const versao = useMemo(
    () => versoes.find((item) => item.NU_VERSAO === numero) ?? null,
    [versoes, numero],
  );

  useEffect(() => {
    onVersaoChange?.(versao?.NU_VERSAO ?? null);
  }, [versao, onVersaoChange]);

  // Totais da versão selecionada.
  const totais = useMemo(() => {
    if (!versao) return null;

    const estrutura = versao.DS_ESTRUTURA;
    const perguntas = perguntasDaEstrutura(estrutura);
    const condicionais = new Set(
      (estrutura.condicoes ?? [])
        .filter((condicao) => condicao.acao !== "OBRIGAR")
        .map((condicao) => condicao.pergunta),
    );

    return {
      perguntas: perguntas.length,
      secoes: estrutura.secoes.length,
      obrigatorias: perguntas.filter((pergunta) => pergunta.obrigatorio).length,
      condicionais: condicionais.size,
    };
  }, [versao]);

  // =======================================================
  // ESTADOS
  // =======================================================

  if (loading) {
    return (
      <div className="view-coleta__loading" role="status">
        <LoaderCircle size={22} className="view-coleta__spin" />
        <span>Carregando formulário...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="view-coleta__error" role="alert">
        {error}
      </div>
    );
  }

  // =======================================================
  // RENDER
  // =======================================================

  const perfis = formulario.DS_TIPOS_USUARIO.map((tipo) =>
    getDominioLabelByKey("TIPO_USUARIO", tipo),
  );

  return (
    <div className="view-formulario">
      {/* APRESENTAÇÃO */}
      <section className="view-formulario__hero">
        <div className="view-formulario__hero-main">
          <div className="view-formulario__hero-text">
            {formulario.DS_CATEGORIA && (
              <span className="view-formulario__eyebrow">
                {formulario.DS_CATEGORIA}
              </span>
            )}

            {formulario.DS_DESCRICAO && (
              <p className="view-formulario__description">
                {formulario.DS_DESCRICAO}
              </p>
            )}

            <div className="view-formulario__chips">
              <span className="view-formulario__chip view-formulario__chip--code">
                <Fingerprint size={11} />
                {formulario.DS_CODIGO}
              </span>

              <span
                className="view-formulario__chip"
                title="Perfis que podem coletar"
              >
                <Users size={11} />
                {perfis.join(" · ")}
              </span>
            </div>
          </div>
        </div>
      </section>

      {erroPdf && (
        <div className="view-coleta__error" role="alert">
          {erroPdf}
        </div>
      )}

      {/* NÚMEROS */}
      {totais && (
        <div className="view-formulario__stats">
          <Stat valor={totais.perguntas} rotulo="Perguntas" destaque />
          <Stat valor={totais.secoes} rotulo="Seções" />
          <Stat valor={totais.obrigatorias} rotulo="Obrigatórias" />
          <Stat valor={totais.condicionais} rotulo="Condicionais" />
          <Stat
            valor={formulario.NU_TOTAL_COLETAS}
            rotulo="Coletas recebidas"
          />
        </div>
      )}

      {/* VERSÕES */}
      <section className="view-formulario__versoes">
        <div
          className="view-formulario__versoes-tabs"
          role="tablist"
          aria-label="Versões"
        >
          {versoes.map((item) => {
            const ativa = item.NU_VERSAO === numero;

            return (
              <button
                key={item.NU_VERSAO}
                type="button"
                role="tab"
                aria-selected={ativa}
                className={`view-formulario__versao ${ativa ? "view-formulario__versao--active" : ""}`}
                onClick={() => setNumero(item.NU_VERSAO)}
              >
                <strong>v{item.NU_VERSAO}</strong>
                <span>
                  {getDominioLabelByKey(
                    "STATUS_VERSAO_FORMULARIO",
                    item.CO_ST_VERSAO,
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {versao && (
          <dl className="view-formulario__versao-meta">
            <div>
              <dt>Publicada em</dt>
              <dd>{formatDateTime(versao.DT_PUBLICACAO)}</dd>
            </div>

            <div>
              <dt>Hash</dt>
              <dd className="view-formulario__mono" title={versao.DS_HASH}>
                {versao.DS_HASH.slice(0, 12)}
              </dd>
            </div>

            {versao.DS_NOTAS && (
              <div>
                <dt>Notas</dt>
                <dd>{versao.DS_NOTAS}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {/* ESTRUTURA */}
      {versao ? (
        <EstruturaFormulario
          key={versao.NU_VERSAO}
          estrutura={versao.DS_ESTRUTURA}
        />
      ) : (
        <div className="view-coleta__empty">Nenhuma versão disponível.</div>
      )}
    </div>
  );
}

function Stat({
  valor,
  rotulo,
  destaque = false,
}: {
  valor: number;
  rotulo: string;
  destaque?: boolean;
}) {
  return (
    <div
      className={`view-formulario__stat ${destaque ? "view-formulario__stat--destaque" : ""}`}
    >
      <strong>{valor}</strong>
      <span>{rotulo}</span>
    </div>
  );
}
