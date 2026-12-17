import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  MapPin,
  Paperclip,
  Smartphone,
  UserRound,
} from "lucide-react";

import {
  DOMINIOS_JSON,
  getDominioLabelByKey,
} from "../../../../config/dominios";

import type { ColetaData } from "../type";
import { formatCoordenadas } from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "./index.css";

interface CardColetaProps {
  coleta: ColetaData;
  nomeFormulario?: string;
  onClick: (coleta: ColetaData) => void;
}

const STATUS = DOMINIOS_JSON.STATUS_SINCRONIZACAO_COLETA;

function classeSituacao(status: number): string {
  if (status === STATUS.SINCRONIZADO || status === STATUS.ATUALIZADO) {
    return "card-coleta__tag--success";
  }

  if (status === STATUS.ERRO) return "card-coleta__tag--danger";

  return "card-coleta__tag--warning";
}

export function CardColeta({
  coleta,
  nomeFormulario,
  onClick,
}: CardColetaProps) {
  const coordenadas = formatCoordenadas(
    coleta.NU_LATITUDE,
    coleta.NU_LONGITUDE,
  );

  return (
    <button
      type="button"
      className="card-coleta"
      onClick={() => onClick(coleta)}
      aria-label={`Visualizar coleta ${coleta.CO_SEQ_COLETA}`}
    >
      <span className="card-coleta__icon">
        <ClipboardList size={21} strokeWidth={1.7} />
      </span>

      <span className="card-coleta__body">
        {/* IDENTIFICAÇÃO */}
        <span className="card-coleta__header">
          <strong className="card-coleta__title">
            Coleta #{coleta.CO_SEQ_COLETA} ·{" "}
            {nomeFormulario ?? coleta.DS_CODIGO_FORMULARIO}
          </strong>
        </span>

        <span className="card-coleta__description">
          {coleta.DS_CODIGO_FORMULARIO} · versão {coleta.NU_VERSAO_FORMULARIO}
        </span>

        {/* SITUAÇÃO E METADADOS */}
        <span className="card-coleta__footer">
          <span className="card-coleta__tags">
            <span
              className={`card-coleta__tag ${classeSituacao(coleta.CO_ST_SINCRONIZACAO)}`}
            >
              {getDominioLabelByKey(
                "STATUS_SINCRONIZACAO_COLETA",
                coleta.CO_ST_SINCRONIZACAO,
              )}
            </span>

            {coleta.NU_TOTAL_ANEXOS > 0 && (
              <span className="card-coleta__tag">
                <Paperclip size={12} />
                {coleta.NU_TOTAL_ANEXOS}{" "}
                {coleta.NU_TOTAL_ANEXOS === 1 ? "anexo" : "anexos"}
              </span>
            )}
          </span>

          <span className="card-coleta__metadata">
            <span className="card-coleta__metadata-item" title="Coletor">
              <UserRound size={13} />
              {coleta.NO_USUARIO ?? "Não informado"}
            </span>

            <span className="card-coleta__metadata-item" title="Dispositivo">
              <Smartphone size={13} />
              {coleta.DS_DISPOSITIVO}
            </span>

            {coordenadas && (
              <span className="card-coleta__metadata-item" title="Coordenadas">
                <MapPin size={13} />
                {coordenadas}
              </span>
            )}

            <span className="card-coleta__metadata-item" title="Data da coleta">
              <CalendarDays size={13} />
              {formatDateTime(coleta.DT_COLETA)}
            </span>
          </span>
        </span>
      </span>

      <ChevronRight
        size={18}
        className="card-coleta__arrow"
        aria-hidden="true"
      />
    </button>
  );
}
