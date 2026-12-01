/**
 * Atualização automática enquanto o app está aberto: de quanto em quanto
 * tempo o app busca o SUAP, o Moodle e o e-mail sozinho, e se busca ao voltar
 * para a janela. Com o app fechado nada roda (princípio do app: sem segundo
 * plano).
 *
 * O SUAP tem intervalo próprio, maior: cada busca abre a janela escondida e
 * pede várias páginas (boletim, "Detalhar", faltas, materiais...). Moodle e
 * e-mail são poucas chamadas.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";

export type FonteAtualizacao = "suap" | "moodle" | "email";

export interface PreferenciasAtualizacao {
  /** Liga ou desliga a atualização sozinha (a busca ao abrir o app continua). */
  ativa: boolean;
  /** Minutos entre as buscas do Moodle e do e-mail. */
  minutosMoodleEmail: number;
  /** Minutos entre as buscas do SUAP. */
  minutosSuap: number;
  /** Ao voltar para a janela, busca o que já passou do intervalo. */
  aoVoltar: boolean;
}

export const ATUALIZACAO_PADRAO: PreferenciasAtualizacao = {
  ativa: true,
  minutosMoodleEmail: 15,
  minutosSuap: 30,
  aoVoltar: true,
};

/** Menos que isso só sobrecarregaria o SUAP e o Moodle sem trazer nada novo. */
export const MINUTOS_MINIMO = 5;
export const MINUTOS_MAXIMO = 24 * 60;

function minutos(valor: unknown, padrao: number): number {
  const n = typeof valor === "number" && Number.isFinite(valor) ? Math.round(valor) : padrao;
  return Math.min(MINUTOS_MAXIMO, Math.max(MINUTOS_MINIMO, n));
}

/** Completa o que faltar com o padrão e põe os minutos dentro dos limites. */
export function normalizarAtualizacao(salvas: Partial<PreferenciasAtualizacao> | null | undefined): PreferenciasAtualizacao {
  const p = salvas ?? {};
  return {
    ativa: typeof p.ativa === "boolean" ? p.ativa : ATUALIZACAO_PADRAO.ativa,
    minutosMoodleEmail: minutos(p.minutosMoodleEmail, ATUALIZACAO_PADRAO.minutosMoodleEmail),
    minutosSuap: minutos(p.minutosSuap, ATUALIZACAO_PADRAO.minutosSuap),
    aoVoltar: typeof p.aoVoltar === "boolean" ? p.aoVoltar : ATUALIZACAO_PADRAO.aoVoltar,
  };
}

export function intervaloDa(fonte: FonteAtualizacao, prefs: PreferenciasAtualizacao): number {
  return fonte === "suap" ? prefs.minutosSuap : prefs.minutosMoodleEmail;
}

/**
 * Fontes cuja última busca já passou do intervalo. Fonte nunca buscada
 * (`null`) não entra: a primeira busca é a de quando o app abre.
 */
export function fontesVencidas(
  ultimas: Record<FonteAtualizacao, number | null>,
  prefs: PreferenciasAtualizacao,
  agora: number,
): FonteAtualizacao[] {
  if (!prefs.ativa) return [];
  return (["suap", "moodle", "email"] as const).filter((fonte) => {
    const ultima = ultimas[fonte];
    return ultima !== null && agora - ultima >= intervaloDa(fonte, prefs) * 60_000;
  });
}

export async function lerPreferenciasAtualizacao(banco: Banco): Promise<PreferenciasAtualizacao> {
  return normalizarAtualizacao(await configuracao.ler<Partial<PreferenciasAtualizacao>>(banco, "atualizacaoAutomatica"));
}

export async function gravarPreferenciasAtualizacao(banco: Banco, prefs: PreferenciasAtualizacao): Promise<void> {
  await configuracao.gravar(banco, "atualizacaoAutomatica", normalizarAtualizacao(prefs));
}
