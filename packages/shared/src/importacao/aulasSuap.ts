/**
 * Leitor das "Aulas Ministradas" da Turma Virtual do SUAP
 * (/edu/sala_virtual/<diário>/?tab=aulas).
 *
 * Cada linha é um DIA de aula: data, etapa, quantas aulas valeu e quantas o
 * aluno faltou. As linhas "sem destaque" (classe `disabled`) são aulas que o
 * professor já planejou mas ainda não aconteceram. É daqui que o app conta
 * as faltas em dias, sem deduzir nada.
 */
import type { DataIso } from "../tipos.ts";
import { lerNumero, normalizar } from "./boletimSuap.ts";
import { linhasDe, trecho } from "./html.ts";

export interface AulaSuap {
  data: DataIso;
  etapa: number | null;
  /** Quantas aulas esse dia vale. */
  aulas: number;
  /** Quantas o aluno faltou nesse dia. */
  faltas: number;
  /** Faltas abonadas (atestado etc.): não contam para o limite. */
  abonada: boolean;
  /** Ainda vai acontecer (planejada pelo professor). */
  prevista: boolean;
}

function dataIso(texto: string | undefined): DataIso | null {
  const achado = /(\d{2})\/(\d{2})\/(\d{4})/.exec(texto ?? "");
  return achado ? `${achado[3]}-${achado[2]}-${achado[1]}` : null;
}

/** As aulas da tabela, da mais antiga para a mais nova. `[]` se a tabela não existe. */
export function lerAulasMinistradas(html: string): AulaSuap[] {
  const tabela = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(html)?.[1];
  if (!tabela) return [];
  const rotulos = (linhasDe(trecho(tabela, "thead") ?? "")[0] ?? []).map((c) => normalizar(c.texto));
  const coluna = (...nomes: string[]) => rotulos.findIndex((r) => nomes.some((n) => r.startsWith(n)));
  const iData = coluna("DATA");
  const iEtapa = coluna("ETAPA");
  const iAulas = coluna("N AULAS", "NO AULAS", "Nº AULAS", "N° AULAS");
  const iFaltas = coluna("N FALTAS", "NO FALTAS", "Nº FALTAS", "N° FALTAS");
  const iAbonadas = coluna("FALTAS ABONADAS");
  if (iData < 0 || iAulas < 0 || iFaltas < 0) return [];

  // As linhas futuras têm class="disabled": guarda essa marca antes de ler as células.
  const corpo = trecho(tabela, "tbody") ?? "";
  const previstas = [...corpo.matchAll(/<tr\b([^>]*)>/gi)].map((m) => /\bdisabled\b/i.test(m[1] ?? ""));
  const aulas: AulaSuap[] = [];
  linhasDe(corpo).forEach((linha, i) => {
    const c = linha.map((x) => x.texto);
    const data = dataIso(c[iData]);
    const quantidade = lerNumero(c[iAulas]);
    if (!data || !quantidade) return;
    aulas.push({
      data,
      etapa: iEtapa >= 0 ? lerNumero(c[iEtapa]) : null,
      aulas: quantidade,
      faltas: lerNumero(c[iFaltas]) ?? 0,
      abonada: iAbonadas >= 0 && /^sim/i.test((c[iAbonadas] ?? "").trim()),
      prevista: previstas[i] ?? false,
    });
  });
  return aulas.sort((a, b) => a.data.localeCompare(b.data));
}
