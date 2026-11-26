import type { Disciplina, Falta, RegrasAcademicas } from "../tipos.ts";
import { pisoSeguro } from "./comparacao.ts";

export interface ResumoFaltas {
  /** Aulas faltadas até agora: a maior entre a contagem do app e a do SUAP. */
  faltas: number;
  /** Soma das faltas registradas no app. */
  registradas: number;
  /** Faltas oficiais do SUAP (última importação), se houver. */
  oficiais: number | null;
  /** De onde veio o número usado em `faltas`. */
  fonte: "app" | "suap";
  /** Máximo de aulas que pode faltar sem reprovar: ⌊totalAulas × (1 − frequênciaMínima)⌋. */
  limite: number;
  /** Aulas que ainda pode faltar (0 se já passou do limite). */
  restantes: number;
  /** Frequência considerando o semestre inteiro: (totalAulas − faltas) ÷ totalAulas. */
  frequencia: number;
  /** Faltou mais que o limite: reprovação automática, independentemente da nota. */
  reprovadoPorFalta: boolean;
}

/**
 * Resumo das faltas de uma disciplina. As faltas contam por aula, não por dia:
 * cada registro de falta soma a sua `quantidadeAulas`.
 *
 * O limite é arredondado para baixo porque falta é um número inteiro de aulas:
 * com 70 aulas e 75% de frequência, 17 faltas dão 24,3% (ok), mas 18 dão
 * 25,7% (reprova). Então o limite é 17, e não 17,5.
 *
 * Com faltas oficiais do SUAP, vale a MAIOR das duas contagens. O professor
 * costuma lançar com atraso (o app sabe antes), mas também pode registrar
 * faltas que o aluno esqueceu de anotar. Avisar cedo é mais seguro.
 */
export function resumirFaltas(
  disciplina: Pick<Disciplina, "totalAulas" | "frequenciaMinima">,
  faltas: readonly Falta[],
  regras: Pick<RegrasAcademicas, "frequenciaMinima">,
  faltasOficiais: number | null = null,
): ResumoFaltas {
  const frequenciaMinima = disciplina.frequenciaMinima ?? regras.frequenciaMinima;
  const total = disciplina.totalAulas;

  const registradas = faltas
    .filter((f) => f.excluidoEm === null)
    .reduce((soma, f) => soma + f.quantidadeAulas, 0);
  const fonte = faltasOficiais !== null && faltasOficiais > registradas ? "suap" : "app";
  const faltadas = fonte === "suap" ? faltasOficiais! : registradas;

  const limite = pisoSeguro(total * (1 - frequenciaMinima));

  return {
    faltas: faltadas,
    registradas,
    oficiais: faltasOficiais,
    fonte,
    limite,
    restantes: Math.max(0, limite - faltadas),
    frequencia: total > 0 ? Math.max(0, (total - faltadas) / total) : 1,
    reprovadoPorFalta: faltadas > limite,
  };
}

/**
 * Quantos encontros inteiros ainda dá para perder, dado quantas aulas cada
 * encontro vale. Ex.: 25 aulas restantes e encontros de 4 aulas → 6 encontros.
 */
export function encontrosRestantes(aulasRestantes: number, aulasPorEncontro: number): number {
  if (aulasPorEncontro <= 0) return 0;
  return Math.floor(aulasRestantes / aulasPorEncontro);
}

export type NivelFaltas = "ok" | "atencao" | "reprovado";

/**
 * Nível de alerta das faltas, para a interface:
 * - "reprovado": passou do limite;
 * - "atencao": já usou 75% do limite, ou só dá para faltar mais 2 dias de
 *   aula ou menos (cada dia vale `aulasPorEncontro` aulas);
 * - "ok": o resto.
 */
export function nivelFaltas(resumo: ResumoFaltas, aulasPorEncontro = 0): NivelFaltas {
  if (resumo.reprovadoPorFalta) return "reprovado";
  if (resumo.faltas >= resumo.limite * 0.75) return "atencao";
  if (aulasPorEncontro > 0 && encontrosRestantes(resumo.restantes, aulasPorEncontro) <= 2) return "atencao";
  return "ok";
}

/** Como contar as faltas em DIAS de aula (e não em aulas soltas). */
export interface DiasDeAula {
  /** Quantas aulas vale um dia. `null` = não dá para saber (sem SUAP nem grade). */
  aulasPorDia: number | null;
  /** De onde veio: das Aulas Ministradas do SUAP (o certo) ou da Grade horária. */
  fonte: "suap" | "grade" | null;
  /** Dias de aula que já aconteceram (só com o SUAP). */
  diasDados: number | null;
  /** Em quantos desses dias o aluno teve falta (só com o SUAP). */
  diasFaltados: number | null;
  /** Dias de aula que ainda vão acontecer até completar a carga (só com o SUAP). */
  diasQueFaltam: number | null;
}

/** O valor que mais aparece; empate fica com o maior (a conta mais cautelosa). */
function maisComum(valores: readonly number[]): number | null {
  const contagem = new Map<number, number>();
  for (const v of valores) contagem.set(v, (contagem.get(v) ?? 0) + 1);
  let melhor: number | null = null;
  for (const [valor, vezes] of contagem) {
    const atual = melhor === null ? 0 : contagem.get(melhor)!;
    if (melhor === null || vezes > atual || (vezes === atual && valor > melhor)) melhor = valor;
  }
  return melhor;
}

/**
 * Dias de aula de uma disciplina, sem adivinhar:
 * - com as Aulas Ministradas do SUAP, cada linha é um dia: quantas aulas um
 *   dia vale é o mais comum entre eles; dias faltados e dias que ainda faltam
 *   (o que sobra da carga horária, dividido pelas aulas de um dia) saem dali;
 * - sem elas, usa a Grade horária (o maior encontro da disciplina);
 * - sem nenhum dos dois, `aulasPorDia` fica `null` e a tela pede para atualizar do SUAP.
 */
export function diasDeAula(disciplina: Pick<Disciplina, "totalAulas" | "suap">, aulasDaGrade: readonly number[]): DiasDeAula {
  const aulas = disciplina.suap?.aulas ?? [];
  const porDia = maisComum(aulas.map((a) => a.aulas));
  if (aulas.length > 0 && porDia) {
    const dadas = aulas.filter((a) => !a.prevista);
    const aulasDadas = dadas.reduce((s, a) => s + a.aulas, 0);
    return {
      aulasPorDia: porDia,
      fonte: "suap",
      diasDados: dadas.length,
      diasFaltados: dadas.filter((a) => a.faltas > 0 && !a.abonada).length,
      diasQueFaltam: Math.ceil(Math.max(0, disciplina.totalAulas - aulasDadas) / porDia),
    };
  }
  const daGrade = Math.max(0, ...aulasDaGrade);
  return {
    aulasPorDia: daGrade > 0 ? daGrade : null,
    fonte: daGrade > 0 ? "grade" : null,
    diasDados: null,
    diasFaltados: null,
    diasQueFaltam: null,
  };
}
