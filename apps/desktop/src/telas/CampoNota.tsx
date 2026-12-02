import { useEffect, useState } from "react";
import { formatarNota } from "../formatos";

/** Nota de 0 a 10, com vírgula ou ponto. Grava ao sair do campo (ou com Enter). */
export function CampoNota({
  rotulo,
  valor,
  doSuap,
  aoMudar,
}: {
  rotulo: string;
  valor: number | null;
  doSuap: number | null;
  aoMudar: (nota: number | null) => void;
}) {
  const formatado = valor !== null ? formatarNota(valor) : "";
  const [texto, setTexto] = useState(formatado);
  useEffect(() => setTexto(formatado), [formatado]);

  const confirmar = () => {
    const limpo = texto.trim().replace(",", ".");
    if (limpo === "") return aoMudar(null);
    const nota = Number(limpo);
    if (Number.isFinite(nota) && nota >= 0 && nota <= 10) aoMudar(nota);
    else setTexto(formatado);
  };

  return (
    <input
      className="ira-campo-nota"
      type="text"
      inputMode="decimal"
      aria-label={rotulo}
      placeholder={doSuap !== null ? formatarNota(doSuap) : "–"}
      value={texto}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}
