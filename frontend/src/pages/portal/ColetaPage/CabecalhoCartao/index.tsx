import type { ComponentType, ReactNode } from "react";
import type { LucideProps } from "lucide-react";

import "./index.css";

interface CabecalhoCartaoProps {
  icone: ComponentType<LucideProps>;
  titulo: string;
  /** Etiqueta ou contagem, alinhada à direita. */
  children?: ReactNode;
}

/** Cabeçalho comum aos cartões do detalhe da coleta. */
export function CabecalhoCartao({
  icone: Icone,
  titulo,
  children,
}: CabecalhoCartaoProps) {
  return (
    <header className="cabecalho-cartao">
      <Icone size={16} strokeWidth={1.8} aria-hidden="true" />

      <h3>{titulo}</h3>

      {children}
    </header>
  );
}
