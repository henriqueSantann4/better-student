/**
 * I.R.A. parcial: uma estimativa do Índice de Rendimento Acadêmico do
 * semestre que ainda não fechou.
 *
 * A conta é a mesma do SUAP: média das notas finais ponderada pela carga
 * horária (conferida em 01/12/2026 com um semestre fechado: a média com peso
 * pelo número de aulas deu exatamente o I.R.A. do SUAP; a média simples, não).
 * O número de aulas serve de peso porque é proporcional à carga horária.
 *
 * O SUAP pode estar atrasado (ex.: o professor deu pontos extras que ainda
 * não lançou), então o aluno escolhe quais matérias entram e pode corrigir a
 * nota de cada uma. Nada disso muda as notas do SUAP guardadas no app.
 */
import type { Banco } from "../banco/banco.ts";
import { mediaAtual } from "./notaAtual.ts";
import { configuracao } from "../banco/configuracao.ts";
import type { Disciplina } from "../tipos.ts";

/** O que o aluno mudou numa matéria. Campo ausente = vale o que o SUAP tem. */
export interface AjusteIra {
  incluida?: boolean;
  nota?: number | null;
}

/** Ajustes de um semestre, por id da disciplina. */
export type AjustesIra = Record<string, AjusteIra>;

export interface ItemIra {
  disciplinaId: string;
  nome: string;
  /** Peso na conta: o total de aulas da disciplina. */
  peso: number;
  /** Nota do SUAP (média final, ou a média até agora). */
  notaSuap: number | null;
  /** Nota usada na conta: a corrigida pelo aluno, ou a do SUAP. */
  nota: number | null;
  /** Se entra na conta. Por padrão, entra quem já tem nota. */
  incluida: boolean;
  /** O aluno mudou algo nesta matéria. */
  ajustada: boolean;
}

/** Nota que conta para o I.R.A.: a média final; sem ela, a média até agora (com o boletim em dia, ver notaAtual). */
export function notaParaIra(disciplina: Disciplina): number | null {
  return mediaAtual(disciplina)?.valor ?? null;
}

export function itensDoIra(disciplinas: readonly Disciplina[], ajustes: AjustesIra = {}): ItemIra[] {
  return disciplinas.map((d) => {
    const ajuste = ajustes[d.id] ?? {};
    const notaSuap = notaParaIra(d);
    const nota = ajuste.nota !== undefined ? ajuste.nota : notaSuap;
    return {
      disciplinaId: d.id,
      nome: d.nome,
      peso: d.totalAulas,
      notaSuap,
      nota,
      // Sem nota não dá para entrar, mesmo marcada.
      incluida: nota !== null && (ajuste.incluida ?? notaSuap !== null),
      ajustada: ajuste.incluida !== undefined || ajuste.nota !== undefined,
    };
  });
}

/** Média ponderada das matérias incluídas; `null` se nenhuma entra. */
export function iraPonderado(itens: readonly Pick<ItemIra, "nota" | "peso" | "incluida">[]): number | null {
  let soma = 0;
  let pesos = 0;
  for (const item of itens) {
    if (!item.incluida || item.nota === null || item.peso <= 0) continue;
    soma += item.nota * item.peso;
    pesos += item.peso;
  }
  // Duas casas, como o SUAP mostra.
  return pesos > 0 ? Math.round((soma / pesos) * 100) / 100 : null;
}

type AjustesGuardados = Record<string, AjustesIra>;

export async function lerAjustesIra(banco: Banco, semestreId: string): Promise<AjustesIra> {
  return (await configuracao.ler<AjustesGuardados>(banco, "iraParcial"))?.[semestreId] ?? {};
}

export async function gravarAjustesIra(banco: Banco, semestreId: string, ajustes: AjustesIra): Promise<void> {
  const todos = (await configuracao.ler<AjustesGuardados>(banco, "iraParcial")) ?? {};
  await configuracao.gravar(banco, "iraParcial", { ...todos, [semestreId]: ajustes });
}
