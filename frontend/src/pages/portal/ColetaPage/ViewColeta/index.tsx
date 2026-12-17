import { useEffect, useState, type ReactNode } from "react";
import { ClipboardList, LoaderCircle, MapPin, RefreshCw } from "lucide-react";

import { apiGet } from "../../../../api/requests/get";
import API_PATHS from "../../../../api/paths";
import { getApiErrorMessage, isApiCancel } from "../../../../api/client";
import {
  DOMINIOS_JSON,
  getDominioLabelByKey,
} from "../../../../config/dominios";

import { EstruturaFormulario, MiniaturaAnexo } from "../EstruturaFormulario";
import type { ColetaDetalheData } from "../type";
import { formatCoordenadas } from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "./index.css";

// =========================================================
// TYPES
// =========================================================

interface ViewColetaProps {
  coletaId: number;
}

interface FieldProps {
  label: string;
  value?: string | number | null;
  fullWidth?: boolean;
}

// =========================================================
// CAMPOS E SEÇÕES
// =========================================================

export function MetadataField({ label, value, fullWidth = false }: FieldProps) {
  const texto =
    value === null || value === undefined ? "" : String(value).trim();

  return (
    <div
      className={[
        "view-coleta__field",
        fullWidth ? "view-coleta__field--full" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="view-coleta__label">{label}</span>

      <span
        className={[
          "view-coleta__value",
          texto ? "" : "view-coleta__value--empty",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {texto || "Não informado"}
      </span>
    </div>
  );
}

export function MetadataSection({
  title,
  icon,
  children,
  columns = 3,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  columns?: 2 | 3;
}) {
  return (
    <section className="view-coleta__section">
      <h3 className="view-coleta__section-title">
        {icon}
        <span>{title}</span>
      </h3>

      <div className={`view-coleta__grid view-coleta__grid--${columns}`}>
        {children}
      </div>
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

  const anexosPendentes = coleta.ANEXOS.filter(
    (anexo) => anexo.CO_ST_ENVIO !== DOMINIOS_JSON.STATUS_ENVIO_ANEXO.CONCLUIDO,
  ).length;

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <div className="view-coleta-wrapper">
      <div className="view-coleta">
        {/* IDENTIFICAÇÃO */}
        <MetadataSection
          title="Identificação"
          icon={<ClipboardList size={16} />}
          columns={3}
        >
          <MetadataField
            label="Formulário"
            value={coleta.NO_FORMULARIO ?? coleta.DS_CODIGO_FORMULARIO}
            fullWidth
          />

          <MetadataField
            label="Versão do formulário"
            value={`${coleta.DS_CODIGO_FORMULARIO} · v${coleta.NU_VERSAO_FORMULARIO}`}
          />

          <MetadataField label="Coletor" value={coleta.NO_USUARIO} />

          <MetadataField label="Dispositivo" value={coleta.DS_DISPOSITIVO} />

          <MetadataField
            label="Data da coleta"
            value={formatDateTime(coleta.DT_COLETA)}
          />

          <MetadataField
            label="Identificador no aparelho"
            value={coleta.DS_CLIENT_UUID}
            fullWidth
          />
        </MetadataSection>

        {/* LOCALIZAÇÃO */}
        <MetadataSection
          title="Localização"
          icon={<MapPin size={16} />}
          columns={3}
        >
          <MetadataField
            label="Coordenadas"
            value={formatCoordenadas(
              coleta.NU_LATITUDE,
              coleta.NU_LONGITUDE,
              coleta.NU_PRECISAO_GPS,
            )}
            fullWidth
          />
        </MetadataSection>

        {/* SINCRONIZAÇÃO */}
        <MetadataSection
          title="Sincronização"
          icon={<RefreshCw size={16} />}
          columns={3}
        >
          <MetadataField
            label="Situação"
            value={getDominioLabelByKey(
              "STATUS_SINCRONIZACAO_COLETA",
              coleta.CO_ST_SINCRONIZACAO,
            )}
          />

          <MetadataField
            label="Sincronizada em"
            value={
              coleta.DT_SINCRONIZACAO
                ? formatDateTime(coleta.DT_SINCRONIZACAO)
                : null
            }
          />

          <MetadataField label="Edições no aparelho" value={coleta.NU_VERSAO} />

          <MetadataField
            label="Anexos"
            value={
              coleta.ANEXOS.length === 0
                ? "Nenhum"
                : anexosPendentes > 0
                  ? `${coleta.ANEXOS.length} (${anexosPendentes} pendente${anexosPendentes > 1 ? "s" : ""})`
                  : String(coleta.ANEXOS.length)
            }
          />
        </MetadataSection>
      </div>

      {/* RESPOSTAS */}
      <h3 className="view-coleta__subtitle">Respostas</h3>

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
