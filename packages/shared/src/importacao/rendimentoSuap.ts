/**
 * Leitor do I.R.A. (Índice de Rendimento Acadêmico) do SUAP.
 *
 * O app não calcula o I.R.A.: a fórmula é da instituição (pode pesar a
 * carga horária de cada disciplina, por exemplo), e o SUAP já mostra o
 * número pronto. Ele vem da aba "Dados Acadêmicos" do
 * aluno, aberta com "Exibir percentual de frequência e I.R.A. nos períodos"
 * (`?exibir_frequencia=1`): o geral do curso, na ficha do aluno, e o de cada
 * período, na tabela "Matrículas em Períodos". A janela do SUAP manda só a
 * tabela e a linha do I.R.A. geral (o resto da aba tem dados pessoais).
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import { lerNumero, normalizar } from "./boletimSuap.ts";
import { expandirColspan, linhasDe, rotulosDoCabecalho, textoDe, trecho } from "./html.ts";

export interface RendimentoPeriodo {
  /** { ano: 2026, periodo: 1 } */
  ano: number;
  periodo: number;
  /** I.R.A. do período; `null` se o SUAP ainda não mostra (ex.: período em andamento). */
  ira: number | null;
  /** Frequência no período (0 a 1), se o SUAP mostrar. */
  frequencia: number | null;
  /** "Matriculado", "Período Fechado"... */
  situacao: string | null;
}

export interface RendimentoSuap {
  /** I.R.A. geral do curso. */
  geral: number | null;
  periodos: RendimentoPeriodo[];
}

/** Rótulo sem pontos nem espaços: "I.R.A." → "IRA". */
const compacto = (rotulo: string) => normalizar(rotulo).replace(/[^A-Z%]/g, "");

export function lerRendimentoSuap(html: string): RendimentoSuap {
  // I.R.A. geral: a célula seguinte ao rótulo "I.R.A." fora da tabela de períodos.
  const geralCelula = /<t[dh]\b[^>]*>\s*I\.?\s*R\.?\s*A\.?\s*<\/t[dh]>\s*<td\b[^>]*>([\s\S]*?)<\/td>/i.exec(html);
  const geral = geralCelula ? lerNumero(textoDe(geralCelula[1]!)) : null;

  const periodos: RendimentoPeriodo[] = [];
  for (const [, tabela] of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rotulos = rotulosDoCabecalho(linhasDe(trecho(tabela!, "thead") ?? "")).map(compacto);
    const iPeriodo = rotulos.findIndex((r) => r.startsWith("ANOPERIODO"));
    if (iPeriodo < 0) continue;
    const iIra = rotulos.findIndex((r) => r.includes("IRA") || r.includes("RENDIMENTO"));
    const iFrequencia = rotulos.findIndex((r) => r.includes("FREQ"));
    const iSituacao = rotulos.findIndex((r) => r.includes("SITUACAO"));
    for (const linha of linhasDe(trecho(tabela!, "tbody") ?? "")) {
      const celulas = expandirColspan(linha);
      const achado = /(\d{4})\s*[./]\s*(\d)/.exec(celulas[iPeriodo] ?? "");
      if (!achado) continue;
      const valor = (i: number) => (i >= 0 ? (celulas[i] ?? null) : null);
      periodos.push({
        ano: Number(achado[1]),
        periodo: Number(achado[2]),
        ira: lerNumero(valor(iIra) ?? undefined),
        frequencia: lerNumero(valor(iFrequencia) ?? undefined),
        situacao: valor(iSituacao)?.trim() || null,
      });
    }
  }
  return { geral, periodos };
}

const CHAVE = "rendimentoSuap";

/** Guarda o que veio do SUAP (substitui o anterior). Página sem nada não apaga o que já se sabia. */
export async function gravarRendimentoSuap(banco: Banco, rendimento: RendimentoSuap): Promise<void> {
  if (rendimento.geral === null && rendimento.periodos.length === 0) return;
  await configuracao.gravar(banco, CHAVE, rendimento);
}

export async function lerRendimentoGuardado(banco: Banco): Promise<RendimentoSuap | null> {
  return configuracao.ler<RendimentoSuap>(banco, CHAVE);
}

/** O I.R.A. de um período ("2026.1"), se o SUAP já mostra. */
export function iraDoPeriodo(rendimento: RendimentoSuap | null, nomeSemestre: string): number | null {
  const achado = /(\d{4})\s*[./-]\s*(\d)/.exec(nomeSemestre);
  if (!rendimento || !achado) return null;
  return rendimento.periodos.find((p) => p.ano === Number(achado[1]) && p.periodo === Number(achado[2]))?.ira ?? null;
}
