/**
 * A nota de agora. O boletim do SUAP demora a refazer a nota da etapa depois
 * que o professor lança uma avaliação, mas o "Detalhar" já traz a avaliação.
 * Quando a conta da etapa é das que o app sabe refazer (soma ou média), vale a
 * conta com o que já foi lançado, marcada como adiantada.
 */
import { explicarEtapa } from "../importacao/detalheNotasSuap.ts";
import { normalizar } from "../importacao/boletimSuap.ts";
import type { Disciplina } from "../tipos.ts";

export interface NotaAtual {
  valor: number;
  /** Conta do app: o boletim do SUAP ainda mostra outra nota (`doSuap`). */
  adiantada: boolean;
  doSuap: number | null;
}

/**
 * Substitutiva e ponto extra mudam a conta de um jeito que o SUAP não mostra
 * (troca a pior nota? soma até 10?): com eles lançados, fica a nota do boletim.
 */
const MUDA_A_CONTA = /PONTO EXTRA|SUBSTITU|RECUPERA/;

/** A nota da etapa: a do boletim, ou a conta do "Detalhar" quando ele está à frente. */
export function notaDaEtapa(disciplina: Disciplina, numero: number): NotaAtual | null {
  const doSuap = disciplina.suap?.etapas.find((e) => e.numero === numero)?.nota ?? null;
  const etapa = disciplina.suap?.detalhe?.etapas.find((e) => e.numero === numero);
  const conta = etapa ? explicarEtapa(etapa) : null;
  const confiavel =
    conta !== null &&
    conta.resultado !== null &&
    conta.conta !== "desconhecida" &&
    !etapa!.avaliacoes.some((a) => (a.nota ?? 0) > 0 && MUDA_A_CONTA.test(normalizar(`${a.tipo ?? ""} ${a.descricao}`)));
  // Sem nota no boletim, a etapa ainda não fechou: a tela mostra as avaliações lançadas.
  if (confiavel && doSuap !== null) {
    const valor = Math.min(10, conta.resultado!);
    // Diferença de arredondamento não é atraso do boletim.
    if (Math.abs(valor - doSuap) > 0.05) return { valor, adiantada: true, doSuap };
  }
  return doSuap === null ? null : { valor: doSuap, adiantada: false, doSuap };
}

/**
 * A média: a final do SUAP; sem ela, a do boletim. Com uma etapa só, a média
 * é a própria etapa, então acompanha a conta adiantada.
 */
export function mediaAtual(disciplina: Disciplina): NotaAtual | null {
  const suap = disciplina.suap;
  if (!suap) return null;
  if (suap.mfd !== null) return { valor: suap.mfd, adiantada: false, doSuap: suap.mfd };
  if (suap.etapas.length <= 1) {
    const etapa = notaDaEtapa(disciplina, suap.etapas[0]?.numero ?? 1);
    if (etapa?.adiantada && (suap.media === null || suap.media === etapa.doSuap)) return { ...etapa, doSuap: suap.media };
  }
  return suap.media === null ? null : { valor: suap.media, adiantada: false, doSuap: suap.media };
}
