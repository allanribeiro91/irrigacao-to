import { ChevronRight, Paperclip } from "lucide-react";

import type { ColetaData } from "../type";
import { separarNomeFormulario } from "../utils";
import { formatDateTime } from "../../../../utils/formatDate";

import "./index.css";

interface CardColetaProps {
  coleta: ColetaData;
  nomeFormulario?: string;
  onClick: (coleta: ColetaData) => void;
}

// Cabeçalho das colunas da lista compacta.
export function CabecalhoColetas() {
  return (
    <div className="card-coleta card-coleta--header" aria-hidden="true">
      <span>Nº</span>
      <span>Formulário</span>
      <span>Coletor</span>
      <span>Data da coleta</span>
      <span>Anexos</span>
      <span />
    </div>
  );
}

/**
 * Uma linha por coleta. A situação não aparece: só chega aqui o que já foi
 * sincronizado. Ela, o aparelho e o local ficam no detalhe.
 */
export function CardColeta({
  coleta,
  nomeFormulario,
  onClick,
}: CardColetaProps) {
  const nome = nomeFormulario ?? coleta.DS_CODIGO_FORMULARIO;
  const { sigla, titulo } = separarNomeFormulario(nome);
  const coletor = coleta.NO_USUARIO ?? "Não informado";

  return (
    <button
      type="button"
      className="card-coleta"
      onClick={() => onClick(coleta)}
      aria-label={`Visualizar coleta ${coleta.CO_SEQ_COLETA}, ${nome}, ${coletor}`}
    >
      <span className="card-coleta__numero">{coleta.CO_SEQ_COLETA}</span>

      <span className="card-coleta__formulario" title={nome}>
        {sigla && <span className="card-coleta__sigla">{sigla}</span>}
        <span className="card-coleta__texto">{titulo}</span>
      </span>

      <span
        className="card-coleta__texto"
        title={`${coletor} · aparelho ${coleta.DS_DISPOSITIVO}`}
      >
        {coletor}
      </span>

      <span className="card-coleta__data">
        {formatDateTime(coleta.DT_COLETA)}
      </span>

      <span className="card-coleta__anexos">
        {coleta.NU_TOTAL_ANEXOS > 0 ? (
          <>
            <Paperclip size={12} aria-hidden="true" />
            {coleta.NU_TOTAL_ANEXOS}
          </>
        ) : (
          "—"
        )}
      </span>

      <ChevronRight
        size={15}
        className="card-coleta__seta"
        aria-hidden="true"
      />
    </button>
  );
}
