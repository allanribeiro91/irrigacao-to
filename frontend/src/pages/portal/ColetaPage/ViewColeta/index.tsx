import { useEffect, useState, type ReactNode } from "react";
import { Download, FileText, LoaderCircle } from "lucide-react";

import { apiGet } from "../../../../api/requests/get";
import API_PATHS from "../../../../api/paths";
import { getApiErrorMessage, isApiCancel } from "../../../../api/client";
import {
  DOMINIOS_JSON,
  getDominioLabelByKey,
} from "../../../../config/dominios";

import { CabecalhoCartao } from "../CabecalhoCartao";
import { EstruturaFormulario, MiniaturaAnexo } from "../EstruturaFormulario";
import { MapaPontos, type PontoMapa } from "../MonitoramentoApp/MapaPontos";
import type { ColetaDetalheData } from "../type";
import {
  baixarBlob,
  classeSituacao,
  formatCoordenadas,
  salvarArquivo,
} from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "../CardColeta/index.css";
import "./index.css";

// =========================================================
// TYPES
// =========================================================

interface ViewColetaProps {
  coletaId: number;
}

// =========================================================
// MAPA DA COLETA
// =========================================================

const COR_COLETA = "#0f33d5";
const COR_RESPOSTA = "#d83b01";

interface PontoColeta extends PontoMapa {
  detalhe: string;
}

function lerPonto(valor: unknown): { lat: number; lon: number; precisao?: number } | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as Record<string, unknown>;
  const lat = Number(v.latitude);
  const lon = Number(v.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const precisao = Number(v.precisao_m);
  return { lat, lon, precisao: Number.isFinite(precisao) ? precisao : undefined };
}

/** Ponto da coleta + cada resposta do tipo GPS, sem repetir o mesmo lugar. */
function pontosDaColeta(coleta: ColetaDetalheData): PontoColeta[] {
  const pontos: PontoColeta[] = [];
  const mesmoLugar = (lat: number, lon: number) =>
    pontos.some(
      (p) => Math.abs(p.latitude - lat) < 1e-6 && Math.abs(p.longitude - lon) < 1e-6,
    );

  for (const secao of coleta.DS_ESTRUTURA?.secoes ?? []) {
    for (const pergunta of secao.perguntas) {
      if (pergunta.tipo !== "GPS") continue;
      const ponto = lerPonto(coleta.DS_RESPOSTAS?.[pergunta.codigo]);
      if (!ponto || mesmoLugar(ponto.lat, ponto.lon)) continue;
      pontos.push({
        id: pontos.length + 1,
        latitude: ponto.lat,
        longitude: ponto.lon,
        ativo: true,
        cor: COR_RESPOSTA,
        rotulo: pergunta.rotulo,
        detalhe: formatCoordenadas(ponto.lat, ponto.lon, ponto.precisao) ?? "",
      });
    }
  }

  if (
    coleta.NU_LATITUDE !== null &&
    coleta.NU_LONGITUDE !== null &&
    !mesmoLugar(coleta.NU_LATITUDE, coleta.NU_LONGITUDE)
  ) {
    pontos.unshift({
      id: 0,
      latitude: coleta.NU_LATITUDE,
      longitude: coleta.NU_LONGITUDE,
      ativo: true,
      cor: COR_COLETA,
      rotulo: "Local da coleta",
      detalhe:
        formatCoordenadas(coleta.NU_LATITUDE, coleta.NU_LONGITUDE, coleta.NU_PRECISAO_GPS) ?? "",
    });
  }

  // Ponto único usa a cor da coleta; as cores só distinguem quando há vários.
  if (pontos.length === 1) pontos[0].cor = COR_COLETA;

  return pontos;
}

function LinkCoordenadas({ ponto }: { ponto: PontoColeta }) {
  return (
    <a
      className="view-coleta__coordenadas"
      href={`https://www.google.com/maps?q=${ponto.latitude},${ponto.longitude}`}
      target="_blank"
      rel="noreferrer"
      title="Abrir no Google Maps"
    >
      {ponto.detalhe}
    </a>
  );
}

/** Só quando há mais de um ponto: diz o que é cada cor do mapa. */
function LegendaPontos({ pontos }: { pontos: PontoColeta[] }) {
  return (
    <ul className="view-coleta__mapa-legenda">
      {pontos.map((ponto) => (
        <li key={ponto.id}>
          <span
            className="view-coleta__mapa-marca"
            style={{ background: ponto.cor }}
            aria-hidden="true"
          />
          <span className="view-coleta__mapa-rotulo">{ponto.rotulo}</span>
          <LinkCoordenadas ponto={ponto} />
        </li>
      ))}
    </ul>
  );
}

// =========================================================
// RESUMO DA COLETA
// =========================================================

function textoAnexos(anexos: ColetaDetalheData["ANEXOS"]): string {
  if (anexos.length === 0) return "Nenhum";

  const pendentes = anexos.filter(
    (anexo) => anexo.CO_ST_ENVIO !== DOMINIOS_JSON.STATUS_ENVIO_ANEXO.CONCLUIDO,
  ).length;

  return pendentes > 0
    ? `${anexos.length} (${pendentes} pendente${pendentes > 1 ? "s" : ""})`
    : String(anexos.length);
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="view-coleta__dado">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Título e, abaixo, situação, mapa e tabela lado a lado (como no PDF). */
function ResumoColeta({ coleta }: { coleta: ColetaDetalheData }) {
  const [baixando, setBaixando] = useState(false);
  const [erroPdf, setErroPdf] = useState<string | null>(null);

  const pontos = pontosDaColeta(coleta);
  const temMapa = pontos.length > 0;

  async function baixarPdf() {
    setBaixando(true);
    setErroPdf(null);

    try {
      salvarArquivo(
        await baixarBlob(API_PATHS.COLETA.PDF(coleta.CO_SEQ_COLETA)),
        `coleta_${coleta.CO_SEQ_COLETA}_${coleta.DS_CODIGO_FORMULARIO}.pdf`,
      );
    } catch (err) {
      setErroPdf(getApiErrorMessage(err, "Não foi possível gerar o PDF."));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <section className="view-coleta__resumo">
      <CabecalhoCartao
        icone={FileText}
        titulo={coleta.NO_FORMULARIO ?? coleta.DS_CODIGO_FORMULARIO}
      />

      {erroPdf && (
        <div className="view-coleta__error view-coleta__erro-pdf" role="alert">
          {erroPdf}
        </div>
      )}

      <div
        className={`view-coleta__resumo-corpo ${temMapa ? "view-coleta__resumo-corpo--mapa" : ""}`}
      >
        {temMapa && (
          <div className="view-coleta__resumo-mapa">
            <MapaPontos
              pontos={pontos}
              altura="100%"
              zoomPonto={13}
              className="view-coleta__mapa"
              compacto
            />
          </div>
        )}

        <div className="view-coleta__resumo-dados">
          {/* SITUAÇÃO E PDF */}
          <div
            className={`view-coleta__situacao ${classeSituacao(coleta.CO_ST_SINCRONIZACAO)}`}
          >
            <span className="view-coleta__situacao-texto">
              <strong>
                {getDominioLabelByKey(
                  "STATUS_SINCRONIZACAO_COLETA",
                  coleta.CO_ST_SINCRONIZACAO,
                )}
              </strong>

              {coleta.DT_SINCRONIZACAO && (
                <span>em {formatDateTime(coleta.DT_SINCRONIZACAO)}</span>
              )}
            </span>

            <button
              type="button"
              className="view-coleta__baixar"
              onClick={() => void baixarPdf()}
              disabled={baixando}
            >
              {baixando ? (
                <LoaderCircle size={14} className="view-coleta__spin" />
              ) : (
                <Download size={14} strokeWidth={2} />
              )}
              {baixando ? "Gerando..." : "Baixar PDF"}
            </button>
          </div>

          <dl className="view-coleta__dados">
            <Dado rotulo="Coletor">{coleta.NO_USUARIO ?? "Não informado"}</Dado>
            <Dado rotulo="Data da coleta">{formatDateTime(coleta.DT_COLETA)}</Dado>

            <Dado rotulo="Coordenadas">
              {temMapa ? <LinkCoordenadas ponto={pontos[0]} /> : "Não informadas"}
            </Dado>
            <Dado rotulo="Dispositivo">{coleta.DS_DISPOSITIVO}</Dado>

            <Dado rotulo="Código e versão do formulário">
              {coleta.DS_CODIGO_FORMULARIO} · v{coleta.NU_VERSAO_FORMULARIO}
            </Dado>
            <Dado rotulo="Anexos">{textoAnexos(coleta.ANEXOS)}</Dado>

            <Dado rotulo="Identificador no aparelho">
              {coleta.DS_CLIENT_UUID}
            </Dado>
            <Dado rotulo="Edições no aparelho">{coleta.NU_VERSAO}</Dado>
          </dl>
        </div>
      </div>

      {pontos.length > 1 && <LegendaPontos pontos={pontos} />}
    </section>
  );
}

// =========================================================
// VIEW COLETA
// =========================================================

export function ViewColeta({ coletaId }: ViewColetaProps) {
  const [coleta, setColeta] = useState<ColetaDetalheData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // =======================================================
  // GET BY ID
  // =======================================================

  useEffect(() => {
    const controller = new AbortController();

    async function loadColeta() {
      try {
        const data = await apiGet<ColetaDetalheData>(
          API_PATHS.COLETA.GET_BY_ID(coletaId),
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        setColeta(data);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted || isApiCancel(err)) return;

        setError(
          getApiErrorMessage(err, "Não foi possível carregar a coleta."),
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadColeta();

    return () => {
      controller.abort();
    };
  }, [coletaId]);

  // =======================================================
  // ESTADOS
  // =======================================================

  if (loading) {
    return (
      <div className="view-coleta__loading" role="status">
        <LoaderCircle size={22} className="view-coleta__spin" />
        <span>Carregando coleta...</span>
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

  if (!coleta) {
    return <div className="view-coleta__empty">Coleta não encontrada.</div>;
  }

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <div className="view-coleta-wrapper">
      <ResumoColeta coleta={coleta} />

      {/* RESPOSTAS */}
      <EstruturaFormulario
        estrutura={coleta.DS_ESTRUTURA}
        respostas={coleta.DS_RESPOSTAS}
        anexos={coleta.ANEXOS}
      />

      {/* ANEXOS */}
      {coleta.ANEXOS.length > 0 && (
        <>
          <h3 className="view-coleta__subtitle">
            Anexos ({coleta.ANEXOS.length})
          </h3>

          <div className="view-coleta view-coleta__anexos">
            {coleta.ANEXOS.map((anexo) => (
              <MiniaturaAnexo key={anexo.CO_SEQ_COLETA_ANEXO} anexo={anexo} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
