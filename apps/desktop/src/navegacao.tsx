import { createContext, useContext } from "react";
import type { Tarefa } from "@better-student/shared";
import { abrirNoNavegador } from "./moodle/api";

/**
 * Leva a outra tela do app; `alvo` diz o que abrir nela (ex.: a matéria em
 * Atividades) e `destaque`, qual item pulsar ao chegar (ver `destacar`).
 */
export type IrPara = (destino: "moodle" | "agenda" | "formatura" | "configuracoes", alvo?: string, destaque?: string[]) => void;

/**
 * O `irPara` do menu, para telas que não o recebem por parâmetro (a Agenda e
 * os itens dentro dela). Por contexto, para não passar de componente em componente.
 */
export const ContextoIrPara = createContext<IrPara>(() => undefined);

export function useIrPara(): IrPara {
  return useContext(ContextoIrPara);
}

/**
 * "Abrir" de uma tarefa: a que veio do Moodle abre a página da atividade no
 * navegador; as outras (do SUAP ou anotadas) abrem a aba Atividades na
 * matéria da tarefa, onde estão as atividades do Moodle dela.
 */
export function abrirTarefa(tarefa: Tarefa, ir: IrPara): void {
  if (tarefa.url) void abrirNoNavegador(tarefa.url);
  else ir("moodle", tarefa.disciplinaId ?? undefined, [`tarefa:${tarefa.id}`]);
}

/** Duração da pulsação (duas pulsações de 0,75 s, ver `.pulsar` no CSS). */
const PULSACAO_MS = 1500;

/**
 * Ao chegar numa tela por um clique (no Início, por exemplo), faz o item
 * clicado pulsar por 1,5 s, para o aluno achar na hora onde ele está. Os
 * itens se marcam com `data-destaque="<chave>"`; vale a primeira chave da
 * lista que existir na tela (as outras são o plano B, ex.: a pasta da matéria
 * quando o arquivo não está à vista). Espera a tela desenhar (até 2 s), rola
 * até o item e pulsa a linha inteira.
 */
export function destacar(chaves: readonly string[]): void {
  if (chaves.length === 0) return;
  const comeco = Date.now();
  const tentar = () => {
    for (const chave of chaves) {
      const marcado = document.querySelector<HTMLElement>(`[data-destaque="${CSS.escape(chave)}"]`);
      if (!marcado) continue;
      const alvo = marcado.closest<HTMLElement>("li, tr, article") ?? marcado;
      alvo.scrollIntoView({ block: "center", behavior: "smooth" });
      // Tirar e pôr de novo a classe reinicia a animação (se o aluno clicar duas vezes).
      alvo.classList.remove("pulsar");
      void alvo.offsetWidth;
      alvo.classList.add("pulsar");
      window.setTimeout(() => alvo.classList.remove("pulsar"), PULSACAO_MS + 100);
      return;
    }
    if (Date.now() - comeco < 2000) window.setTimeout(tentar, 100);
  };
  window.setTimeout(tentar, 50);
}
