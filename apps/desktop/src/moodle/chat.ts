/**
 * Chat do Moodle: as chamadas à API. Nada vai para o banco do app.
 *
 * No modo navegador não há Moodle: conversas inventadas, só para ver a tela.
 */
import {
  conferirResposta,
  lerConversas,
  lerEnvio,
  lerInfoSite,
  lerMensagensChat,
  lerPessoasAchadas,
  textoParaEnviar,
  type ConversaChat,
  type MensagemChat,
  type PessoaAchada,
  type PessoaChat,
} from "@better-student/shared";
import { buscarFoto, chamar, moodleDisponivel } from "./api";

export const chatDeExemplo = import.meta.env.DEV && !moodleDisponivel();

/** Quantas mensagens vêm de cada vez. */
export const MENSAGENS_POR_VEZ = 30;
/** O limite de uma mensagem no Moodle. */
export const TAMANHO_MAXIMO = 4096;

/** Um serviço de chat ligado a um site, com a conta de quem está usando. */
export interface Chat {
  euId: number;
  conversas(): Promise<ConversaChat[]>;
  /** `pular` = quantas das mais novas já estão na tela. */
  mensagens(conversaId: number, pular?: number): Promise<{ mensagens: MensagemChat[]; pessoas: PessoaChat[] }>;
  marcarLida(conversaId: number): Promise<void>;
  enviar(conversaId: number, texto: string): Promise<void>;
  /** Primeira mensagem para alguém: devolve a conversa criada. */
  comecar(pessoaId: number, texto: string): Promise<number>;
  procurar(nome: string): Promise<PessoaAchada[]>;
  /** A foto pronta para mostrar; `null` = sem foto. */
  foto(endereco: string): Promise<string | null>;
}

export async function abrirChat(site: string): Promise<Chat> {
  if (chatDeExemplo) return chatInventado();
  const euId = lerInfoSite(await chamar(site, "core_webservice_get_site_info")).idUsuario;
  return {
    euId,
    async conversas() {
      return lerConversas(await chamar(site, "core_message_get_conversations", { userid: euId, limitfrom: 0, limitnum: 50, mergeself: true }), euId);
    },
    async mensagens(conversaId, pular = 0) {
      return lerMensagensChat(
        await chamar(site, "core_message_get_conversation_messages", {
          currentuserid: euId,
          convid: conversaId,
          limitfrom: pular,
          limitnum: MENSAGENS_POR_VEZ,
          newest: true,
        }),
      );
    },
    async marcarLida(conversaId) {
      await chamar(site, "core_message_mark_all_conversation_messages_as_read", { userid: euId, conversationid: conversaId });
    },
    async enviar(conversaId, texto) {
      conferirResposta(
        await chamar(site, "core_message_send_messages_to_conversation", {
          conversationid: conversaId,
          messages: [{ text: textoParaEnviar(texto) }],
        }),
      );
    },
    async comecar(pessoaId, texto) {
      const envio = lerEnvio(await chamar(site, "core_message_send_instant_messages", { messages: [{ touserid: pessoaId, text: textoParaEnviar(texto) }] }));
      if ("erro" in envio) throw new Error(envio.erro);
      return envio.conversaId;
    },
    async procurar(nome) {
      return lerPessoasAchadas(await chamar(site, "core_message_message_search_users", { userid: euId, search: nome, limitfrom: 0, limitnum: 20 }));
    },
    foto: (endereco) => buscarFoto(site, endereco),
  };
}

function chatInventado(): Chat {
  const agora = Date.now();
  let proximo = 100;
  const pessoas: PessoaChat[] = [
    { id: 2, nome: "Colega Exemplo", online: true, foto: "exemplo" },
    { id: 3, nome: "Prof. Marcos Exemplo", online: false, foto: null },
    { id: 4, nome: "Outra Pessoa Exemplo", online: null, foto: null },
  ];
  const textos = ["Oi, você fez a lista?", "Fiz quase toda.", "A questão 3 é aquela do https://exemplo.edu.br/lista"];
  const trocas = new Map<number, MensagemChat[]>([
    [10, Array.from({ length: 45 }, (_, i) => ({ id: i + 1, de: i % 2 ? 1 : 2, texto: textos[i % 3]!, html: null, data: new Date(agora - (46 - i) * 3_600_000).toISOString() }))],
    [11, [{ id: 60, de: 3, texto: "Aviso\nVer detalhes", html: '<h1>Aviso</h1><p style="color:#000">Letra preta</p><a href="https://exemplo.edu.br/detalhes" style="background:#ff6b6b;color:#fff;padding:10px 20px;text-decoration:none;font-weight:bold">Ver detalhes</a>', data: new Date(agora - 40 * 3_600_000).toISOString() }]],
  ]);
  const com = new Map([[10, pessoas[0]!], [11, pessoas[1]!]]);
  const naoLidas = new Map([[11, 1]]);
  const por = (id: number, de: number, texto: string) =>
    trocas.set(id, [...(trocas.get(id) ?? []), { id: proximo++, de, texto, html: null, data: new Date().toISOString() }]);
  return {
    euId: 1,
    conversas: async () =>
      [...trocas.entries()]
        .map(([id, lista]): ConversaChat => ({ id, tipo: "pessoa", nome: com.get(id)!.nome, pessoas: [com.get(id)!], naoLidas: naoLidas.get(id) ?? 0, ultima: lista.at(-1) ?? null }))
        .sort((a, b) => b.ultima!.data.localeCompare(a.ultima!.data)),
    mensagens: async (id, pular = 0) => {
      const lista = trocas.get(id) ?? [];
      const fim = lista.length - pular;
      return { mensagens: lista.slice(Math.max(0, fim - MENSAGENS_POR_VEZ), Math.max(0, fim)), pessoas: [com.get(id)!] };
    },
    marcarLida: async (id) => void naoLidas.delete(id),
    enviar: async (id, texto) => void por(id, 1, texto.trim()),
    comecar: async (pessoaId, texto) => {
      const id = 10 + pessoaId;
      com.set(id, pessoas.find((p) => p.id === pessoaId)!);
      por(id, 1, texto.trim());
      return id;
    },
    foto: async () =>
      "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='36'%3E%3Crect width='36' height='36' fill='%232b8a3e'/%3E%3C/svg%3E",
    procurar: async (nome) =>
      pessoas
        .filter((p) => p.nome.toLowerCase().includes(nome.toLowerCase()))
        .map((p) => ({ ...p, conversaId: [...com.entries()].find(([, x]) => x.id === p.id)?.[0] ?? null })),
  };
}
