/**
 * Notificações do Windows: o que o aluno quer receber e quais lembretes de
 * prazo agendar.
 *
 * Duas formas de aviso:
 * - na hora, quando uma atualização (SUAP, Moodle, e-mail) traz novidade;
 * - lembretes de prazo AGENDADOS no próprio Windows, que chegam mesmo com o
 *   app fechado (o app não roda em segundo plano).
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import type { TipoNovidade } from "../banco/novidades.ts";
import type { Tarefa } from "../tipos.ts";
import { momentosDosLembretes, type LembretesPorTipo } from "./lembretes.ts";

export interface PreferenciasNotificacao {
  /** Chave geral: desligada, nada aparece no Windows (as notificações do app continuam). */
  windows: boolean;
  /** Nota nova no SUAP ou no Moodle. */
  notas: boolean;
  /** Prova ou trabalho marcado, remarcado ou desmarcado no SUAP. */
  provas: boolean;
  /** Atividade ou arquivo novo no Moodle, ou material de aula novo no SUAP. */
  moodle: boolean;
  /** E-mail novo da aba Principal. */
  email: boolean;
  /** Mensagem nova no SUAP. Desligada, não avisa nem no Windows nem no Início. */
  mensagens: boolean;
  /** Mensagem nova no chat do Moodle. Desligada, não avisa em lugar nenhum. */
  chat: boolean;
  /** Lembretes de prazo (agendados no Windows, seguindo as regras por tipo). */
  lembretes: boolean;
}

export const PREFERENCIAS_PADRAO: Readonly<PreferenciasNotificacao> = {
  windows: true,
  notas: true,
  provas: true,
  moodle: true,
  email: true,
  mensagens: true,
  chat: true,
  lembretes: true,
};

export async function lerPreferenciasNotificacao(banco: Banco): Promise<PreferenciasNotificacao> {
  const salvas = (await configuracao.ler<Partial<PreferenciasNotificacao>>(banco, "notificacoes")) ?? {};
  // Antes da 1.3.2, as mensagens do SUAP seguiam a opção dos e-mails.
  return { ...PREFERENCIAS_PADRAO, mensagens: salvas.email ?? true, ...salvas };
}

export async function gravarPreferenciasNotificacao(banco: Banco, preferencias: PreferenciasNotificacao): Promise<void> {
  await configuracao.gravar(banco, "notificacoes", preferencias);
}

/** De qual grupo das preferências é cada tipo de novidade. */
const GRUPO: Record<TipoNovidade, keyof Omit<PreferenciasNotificacao, "windows" | "lembretes">> = {
  nota: "notas",
  prova_suap: "provas",
  prova_remarcada: "provas",
  prova_removida: "provas",
  atividade_moodle: "moodle",
  arquivo_moodle: "moodle",
  material_suap: "moodle",
  atividade_complementar: "notas",
  email: "email",
  mensagem_suap: "mensagens",
  mensagem_chat: "chat",
};

/** Se uma novidade deve virar notificação do Windows. */
export function novidadeNotifica(tipo: TipoNovidade, preferencias: PreferenciasNotificacao): boolean {
  return preferencias.windows && preferencias[GRUPO[tipo]];
}

export interface LembreteDoPrazo {
  tarefa: Tarefa;
  /** Quando o Windows mostra o lembrete. */
  quando: Date;
}

/** Limite de lembretes agendados de uma vez (os mais próximos). */
export const MAXIMO_LEMBRETES = 100;

/**
 * Os lembretes a agendar agora: de cada tarefa pendente com prazo, os
 * momentos da regra (a da própria tarefa ou a do tipo) que ainda não
 * passaram. Em ordem, os mais próximos primeiro, até o limite.
 */
export function lembretesParaAgendar(
  tarefas: readonly Tarefa[],
  regras: LembretesPorTipo,
  agora: Date,
  limite = MAXIMO_LEMBRETES,
): LembreteDoPrazo[] {
  const lista: LembreteDoPrazo[] = [];
  for (const tarefa of tarefas) {
    if (tarefa.excluidoEm || tarefa.concluidaEm || !tarefa.prazo) continue;
    const prazo = new Date(tarefa.prazo);
    if (prazo <= agora) continue;
    const regra = tarefa.lembretes ?? regras[tarefa.tipo];
    if (!regra) continue;
    for (const quando of momentosDosLembretes(prazo, regra)) {
      if (quando > agora) lista.push({ tarefa, quando });
    }
  }
  return lista.sort((a, b) => a.quando.getTime() - b.quando.getTime()).slice(0, limite);
}
