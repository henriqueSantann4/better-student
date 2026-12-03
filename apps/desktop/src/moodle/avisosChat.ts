/**
 * Avisos de mensagem nova no chat do Moodle. Guarda só o número da última
 * mensagem avisada de cada conversa; o texto das mensagens não é guardado.
 */
import { configuracao, lerPreferenciasNotificacao, novasDoChat, novidades, type Banco, type ChatVisto, type NovaNovidade } from "@better-student/shared";
import { avisarNovidades } from "../notificacoes";
import { abrirChat, type Chat } from "./chat";

let aberto: { site: string; chat: Chat } | null = null;

/** Confere o chat uma vez. Devolve se algo mudou nos avisos do app. */
export async function conferirChat(banco: Banco, site: string): Promise<boolean> {
  const antes = await configuracao.ler<ChatVisto>(banco, "chatVisto");
  if (!(await lerPreferenciasNotificacao(banco)).chat) {
    // Desligado: nem pergunta ao Moodle. Ao religar, começa do zero, sem avisar do que passou.
    if (antes) await configuracao.gravar(banco, "chatVisto", null);
    return false;
  }
  if (aberto?.site !== site) aberto = { site, chat: await abrirChat(site) };
  const { chat } = aberto;
  const conversas = await chat.conversas();
  const { novas, visto } = novasDoChat(conversas, chat.euId, antes);
  if (JSON.stringify(visto) !== JSON.stringify(antes)) await configuracao.gravar(banco, "chatVisto", visto);
  const lidas = await novidades.marcarChatLido(banco, conversas.filter((c) => c.naoLidas === 0).map((c) => c.nome));
  const lista = novas.map((c): NovaNovidade => ({ tipo: "mensagem_chat", titulo: c.nome, detalhe: String(c.naoLidas) }));
  await novidades.registrar(banco, lista);
  void avisarNovidades(banco, lista);
  return lidas || lista.length > 0;
}

/** Outra conta pode ter entrado: abre o chat de novo na próxima conferência. */
export function esquecerChat(): void {
  aberto = null;
}
