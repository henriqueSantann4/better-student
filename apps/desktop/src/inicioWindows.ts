/**
 * Abrir o app junto com o Windows. Só liga se o aluno escolher: na primeira
 * abertura o app pergunta uma vez (`PerguntaInicioWindows`), e a escolha pode
 * ser trocada em Configurações.
 *
 * O "ligado ou não" mora no próprio Windows (a lista de programas que
 * iniciam com ele, a mesma do Gerenciador de Tarefas), não no banco: se o
 * aluno desligar por lá, o app mostra certo. No banco fica só se a pergunta
 * já foi feita.
 */
import { isTauri } from "@tauri-apps/api/core";
import { configuracao, type Banco } from "@better-student/shared";

/** Só no app instalado (no navegador não existe "iniciar com o Windows"). */
export function inicioDisponivel(): boolean {
  return isTauri();
}

export async function inicioLigado(): Promise<boolean> {
  if (!inicioDisponivel()) return false;
  const { isEnabled } = await import("@tauri-apps/plugin-autostart");
  return isEnabled();
}

export async function ligarInicio(ligar: boolean): Promise<void> {
  if (!inicioDisponivel()) return;
  const { enable, disable } = await import("@tauri-apps/plugin-autostart");
  await (ligar ? enable() : disable());
}

/** A pergunta ainda não foi feita (e dá para fazer)? */
export async function precisaPerguntarInicio(banco: Banco): Promise<boolean> {
  if (!inicioDisponivel()) return false;
  return (await configuracao.ler<boolean>(banco, "inicioComWindowsPerguntado")) !== true;
}

/** Grava a resposta da pergunta e liga ou desliga. */
export async function responderInicio(banco: Banco, ligar: boolean): Promise<void> {
  await ligarInicio(ligar);
  await configuracao.gravar(banco, "inicioComWindowsPerguntado", true);
}
