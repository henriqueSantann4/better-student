/**
 * Ponte com as notificações do Windows (núcleo Rust: src-tauri/src/notificacoes.rs).
 *
 * - `avisarNovidades`: o que uma atualização trouxe de novo (nota, prova
 *   marcada, arquivo, e-mail) aparece na hora, se o aluno quiser aquele tipo.
 * - `reprogramarLembretes`: entrega ao Windows os lembretes de prazo. O
 *   Windows guarda e mostra na hora certa, mesmo com o app fechado. É chamado
 *   ao abrir o app, depois de cada atualização e quando a Agenda muda.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  disciplinas as repoDisciplinas,
  lembretesParaAgendar,
  lerLembretesPadrao,
  lerPreferenciasNotificacao,
  novidadeNotifica,
  semestres,
  tarefas as repoTarefas,
  type Banco,
  type NovaNovidade,
} from "@better-student/shared";
import i18n from "./i18n";
import { formatarPrazo } from "./formatos";
import { textoDaNovidade } from "./avisos";

export const notificacoesDisponiveis = isTauri;

export function notificar(titulo: string, texto: string): Promise<void> {
  return invoke("notificar", { titulo, texto });
}

/** Mais que isso numa atualização vira uma notificação só, com o resumo. */
const MAXIMO_SEPARADAS = 3;

export async function avisarNovidades(banco: Banco, lista: readonly NovaNovidade[]): Promise<void> {
  if (!isTauri() || lista.length === 0) return;
  const preferencias = await lerPreferenciasNotificacao(banco);
  const avisar = lista.filter((n) => novidadeNotifica(n.tipo, preferencias));
  if (avisar.length === 0) return;
  const t = i18n.t.bind(i18n);

  const nomes = await nomesDasDisciplinas(banco);
  if (avisar.length <= MAXIMO_SEPARADAS) {
    for (const n of avisar) {
      const novidade = { id: "", criadoEm: "", vistaEm: null, detalhe: null, disciplinaId: null, ...n };
      const titulo = t(`notificacoes.titulos.${n.tipo}`);
      const disciplina = n.disciplinaId ? nomes.get(n.disciplinaId) : null;
      await notificar(titulo, [textoDaNovidade(t, novidade), disciplina].filter(Boolean).join(" · ")).catch(() => undefined);
    }
    return;
  }
  // Muitas de uma vez (ex.: o professor lançou as notas da turma): um resumo.
  const notas = avisar.filter((n) => n.tipo === "nota").length;
  await notificar(
    t("notificacoes.resumo.titulo", { count: avisar.length }),
    notas > 0 ? t("notificacoes.resumo.comNotas", { count: notas }) : t("notificacoes.resumo.texto"),
  ).catch(() => undefined);
}

async function nomesDasDisciplinas(banco: Banco): Promise<Map<string, string>> {
  const semestre = await semestres.atual(banco);
  const lista = semestre ? await repoDisciplinas.listar(banco, semestre.id) : [];
  return new Map(lista.map((d) => [d.id, d.nome]));
}

/**
 * Troca os lembretes agendados no Windows pelos de agora (as tarefas e as
 * regras de Configurações). Devolve quantos ficaram agendados.
 */
export async function reprogramarLembretes(banco: Banco): Promise<number> {
  if (!isTauri()) return 0;
  const preferencias = await lerPreferenciasNotificacao(banco);
  const ligados = preferencias.windows && preferencias.lembretes;
  const [tarefas, regras, nomes] = await Promise.all([repoTarefas.listar(banco), lerLembretesPadrao(banco), nomesDasDisciplinas(banco)]);
  const t = i18n.t.bind(i18n);
  const lembretes = ligados
    ? lembretesParaAgendar(tarefas, regras, new Date()).map(({ tarefa, quando }) => ({
        titulo: t("notificacoes.lembrete.titulo", { tipo: t(`agenda.tipos.${tarefa.tipo}`), titulo: tarefa.titulo }),
        texto: [
          tarefa.disciplinaId ? nomes.get(tarefa.disciplinaId) : null,
          t("notificacoes.lembrete.prazo", { quando: formatarPrazo(tarefa.prazo!, quando) }),
        ]
          .filter(Boolean)
          .join(" · "),
        quando: quando.getTime(),
      }))
    : [];
  // Lista vazia também vale: cancela os que estavam agendados.
  return invoke<number>("lembretes_agendar", { lembretes });
}
