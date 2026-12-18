import type { ReactNode } from "react";

// Ícones do menu lateral: traços simples em SVG, no estilo do shadcn/ui (linha
// de 2 px, pontas arredondadas, cor do texto). Ficam no código, sem biblioteca:
// são poucos e assim não pesam nada a mais.
const TRACOS: Record<string, ReactNode> = {
  inicio: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  moodle: (
    <>
      <path d="m3 6 2 2 3-3" />
      <path d="m3 14 2 2 3-3" />
      <path d="M12 7h9" />
      <path d="M12 15h9" />
    </>
  ),
  // Maleta: o estágio.
  estagio: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
    </>
  ),
  materias: (
    <>
      <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
      <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
    </>
  ),
  materiais: <path d="M3 6a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  mensagens: (
    <>
      <path d="M3 13h5l1.5 3h5l1.5-3h5" />
      <path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z" />,
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  // Faltas: a pessoa saindo pela porta, como na placa de saída (pedido do Antonio).
  faltas: (
    <>
      <path d="M3 21V3h8v18" />
      <path d="M2 21h10" />
      <circle cx="17" cy="4.5" r="1.5" />
      <path d="M16.5 8 15 13l3 3v5" />
      <path d="m15 13-2.5 3.5" />
      <path d="M13 10l3.5-2 3 2.5" />
    </>
  ),
  notas: (
    <>
      <path d="M2 9 12 4l10 5-10 5z" />
      <path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" />
      <path d="M22 9v5" />
    </>
  ),
  agenda: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
      <path d="M8 14h2M14 14h2M8 17.5h2" />
    </>
  ),
  grade: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  suap: (
    <>
      <path d="M6 3h12M6 21h12" />
      <path d="M7 3v3a5 5 0 0 0 10 0V3" />
      <path d="M7 21v-3a5 5 0 0 1 10 0v3" />
    </>
  ),
  // Rematrícula: uma lista de matérias com a primeira marcada.
  rematricula: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="m7 8 1.5 1.5L11 7" />
      <path d="M14 8h3M7 13h10M7 17h10" />
    </>
  ),
  // Caminho até a formatura: uma bandeira no fim do caminho.
  formatura: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  configuracoes: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
};

export function IconeMenu({ nome }: { nome: string }) {
  const tracos = TRACOS[nome];
  if (!tracos) return null;
  return (
    <svg
      className="menu-icone"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {tracos}
    </svg>
  );
}

/**
 * Símbolo de atenção (triângulo com "!"), desenhado em SVG para não depender
 * de emoji. `dica` aparece ao passar o cursor e é lida por leitores de tela.
 */
export function IconeAtencao({ dica, className = "" }: { dica: string; className?: string }) {
  return (
    <span className={`icone-atencao ${className}`} title={dica} role="img" aria-label={dica}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10.3 3.9 1.8 18.5A2 2 0 0 0 3.5 21.5h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" className="icone-atencao-fundo" />
        <path d="M12 9v4.5" className="icone-atencao-sinal" />
        <path d="M12 17.2h.01" className="icone-atencao-sinal" />
      </svg>
    </span>
  );
}

/** Símbolo de download: seta para baixo entrando numa bandeja. Vai ao lado do texto do botão. */
export function IconeBaixar() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12M7 10l5 5 5-5" />
      <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
