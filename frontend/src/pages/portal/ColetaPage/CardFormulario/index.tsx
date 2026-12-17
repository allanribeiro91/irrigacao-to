import { ChevronRight, FileStack } from "lucide-react";

import type { ColetaFormularioData } from "../type";
import { separarNomeFormulario } from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "./index.css";

interface CardFormularioProps {
  formulario: ColetaFormularioData;
  onClick: (formulario: ColetaFormularioData) => void;
}

// Cabeçalho das colunas da lista compacta.
export function CabecalhoFormularios() {
  return (
    <div className="card-formulario card-formulario--header" aria-hidden="true">
      <span>Formulário</span>
      <span className="card-formulario__num">Perguntas</span>
      <span className="card-formulario__num">Coletas</span>
      <span>Versão</span>
      <span>Atualizado em</span>
      <span />
    </div>
  );
}

export function CardFormulario({ formulario, onClick }: CardFormularioProps) {
  const { sigla, titulo } = separarNomeFormulario(formulario.NO_FORMULARIO);
  const publicada = formulario.NU_VERSAO_PUBLICADA !== null;

  return (
    <button
      type="button"
      className="card-formulario"
      onClick={() => onClick(formulario)}
      aria-label={`Visualizar ${formulario.NO_FORMULARIO}`}
    >
      {/* IDENTIFICAÇÃO */}
      <span className="card-formulario__ident">
        <span className="card-formulario__sigla" aria-hidden="true">
          {sigla ?? <FileStack size={14} strokeWidth={1.8} />}
        </span>

        <span className="card-formulario__text">
          <strong className="card-formulario__title">{titulo}</strong>
          {formulario.DS_DESCRICAO && (
            <span className="card-formulario__description">
              {formulario.DS_DESCRICAO}
            </span>
          )}
        </span>
      </span>

      {/* TOTAIS */}
      <span className="card-formulario__num">
        {formulario.NU_TOTAL_PERGUNTAS}
      </span>
      <span className="card-formulario__num">
        {formulario.NU_TOTAL_COLETAS}
      </span>

      {/* VERSÃO */}
      <span
        className={`card-formulario__status ${publicada ? "card-formulario__status--ok" : ""}`}
      >
        <span className="card-formulario__dot" />
        {publicada
          ? `v${formulario.NU_VERSAO_PUBLICADA} publicada`
          : "Sem versão"}
      </span>

      <span className="card-formulario__date">
        {formatDateTime(formulario.DT_ATUALIZACAO)}
      </span>

      <ChevronRight
        size={15}
        className="card-formulario__arrow"
        aria-hidden="true"
      />
    </button>
  );
}
