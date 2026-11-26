import { useState } from "react";

import {
  CalendarDays,
  ChevronRight,
  ExternalLink,
  FileText,
  MapPin,
  X,
} from "lucide-react";

import { CustomOffcanvas } from "../../../components/CustomOffcanvas";

import "./index.css";

// =========================================================
// TYPES
// =========================================================

interface ReportData {
  id: number;
  title: string;
  description: string;
  type: string;
  territory: string;
  reference: string;
  version: string;
  sections: number;
  status: "prototype" | "published";
  url: string;
}

// =========================================================
// MOCK DATA
// =========================================================

const REPORTS: ReportData[] = [
  {
    id: 1,
    title: "Perfil Municipal — Lagoa da Confusão",
    description:
      "Diagnóstico territorial com indicadores socioeconômicos, " +
      "geográficos, climáticos, fundiários, agropecuários, " +
      "hídricos, de irrigação, infraestrutura e meio ambiente.",
    type: "Perfil municipal",
    territory: "Lagoa da Confusão — TO",
    reference: "25/11/2026",
    version: "0.3",
    sections: 9,
    status: "prototype",
    url: "/relatorios/perfil_municipal_lagoa_da_confusao.html",
  },
];

// =========================================================
// HELPERS
// =========================================================

function getReportStatusLabel(status: ReportData["status"]) {
  return status === "prototype" ? "Protótipo" : "Publicado";
}

// =========================================================
// CARD
// =========================================================

interface ReportCardProps {
  report: ReportData;
  onClick: (report: ReportData) => void;
}

function ReportCard({ report, onClick }: ReportCardProps) {
  return (
    <button
      type="button"
      className="reports-page__card"
      onClick={() => onClick(report)}
      aria-label={`Visualizar relatório ${report.title}`}
    >
      <span className="reports-page__card-icon">
        <FileText size={22} strokeWidth={1.7} />
      </span>

      <span className="reports-page__card-content">
        <span className="reports-page__card-top">
          <strong className="reports-page__card-title">{report.title}</strong>

          <span
            className={`reports-page__status reports-page__status--${report.status}`}
          >
            {getReportStatusLabel(report.status)}
          </span>
        </span>

        <span className="reports-page__card-description">
          {report.description}
        </span>

        <span className="reports-page__card-metadata">
          <span>
            <FileText size={13} />
            {report.type}
          </span>

          <span>
            <MapPin size={13} />
            {report.territory}
          </span>

          <span>
            <CalendarDays size={13} />
            {report.reference}
          </span>

          <span>v{report.version}</span>
        </span>
      </span>

      <ChevronRight
        size={19}
        className="reports-page__card-arrow"
        aria-hidden="true"
      />
    </button>
  );
}

// =========================================================
// REPORTS PAGE
// =========================================================

export function ReportsPage() {
  const [selectedReport, setSelectedReport] = useState<ReportData | null>(null);

  const [panelOpen, setPanelOpen] = useState(false);

  const overlayContainer =
    typeof document !== "undefined"
      ? document.querySelector<HTMLElement>(".l-workspace__content")
      : null;

  // =======================================================
  // ACTIONS
  // =======================================================

  function openReport(report: ReportData) {
    setSelectedReport(report);
    setPanelOpen(true);
  }

  function closeReport() {
    setPanelOpen(false);
    setSelectedReport(null);
  }

  // =======================================================
  // RENDER
  // =======================================================

  return (
    <section className="reports-page">
      <div className="reports-page__list">
        {REPORTS.map((report) => (
          <ReportCard key={report.id} report={report} onClick={openReport} />
        ))}
      </div>

      {REPORTS.length === 0 && (
        <div className="reports-page__empty">
          <FileText size={28} />
          <span>Nenhum relatório disponível.</span>
        </div>
      )}

      <CustomOffcanvas
        open={panelOpen}
        onClose={closeReport}
        container={overlayContainer}
        width="80vw"
        title={selectedReport?.title ?? "Relatório"}
        subtitle="Relatórios e estudos territoriais"
        headerActions={
          <div className="reports-page__header-actions">
            {selectedReport && (
              <a
                className="reports-page__header-button"
                href={selectedReport.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir relatório em nova aba"
                aria-label="Abrir relatório em nova aba"
              >
                <ExternalLink size={17} />
              </a>
            )}

            <button
              type="button"
              className="reports-page__header-button"
              onClick={closeReport}
              title="Fechar relatório"
              aria-label="Fechar relatório"
            >
              <X size={19} />
            </button>
          </div>
        }
      >
        {selectedReport && (
          <div className="reports-page__viewer">
            <div className="reports-page__viewer-metadata">
              <span>
                <MapPin size={14} />
                {selectedReport.territory}
              </span>

              <span>
                <FileText size={14} />
                {selectedReport.type}
              </span>

              <span>
                <CalendarDays size={14} />
                {selectedReport.reference}
              </span>

              <span>{selectedReport.sections} seções</span>

              <span>Versão {selectedReport.version}</span>

              <span
                className={`reports-page__status reports-page__status--${selectedReport.status}`}
              >
                {getReportStatusLabel(selectedReport.status)}
              </span>
            </div>

            <div className="reports-page__iframe-container">
              <iframe
                key={selectedReport.id}
                className="reports-page__iframe"
                src={selectedReport.url}
                title={selectedReport.title}
                sandbox="allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}
      </CustomOffcanvas>
    </section>
  );
}
