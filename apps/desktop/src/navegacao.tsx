import { createContext, useContext } from "react";
import type { Tarefa } from "@better-student/shared";
import { abrirNoNavegador } from "./moodle/api";

/** Leva a outra tela do app; `alvo` diz o que abrir nela (ex.: a matéria em Atividades). */
export type IrPara = (destino: "moodle" | "agenda", alvo?: string) => void;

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
  else ir("moodle", tarefa.disciplinaId ?? undefined);
}
