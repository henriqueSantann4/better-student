import { isTauri } from "@tauri-apps/api/core";
import { mensagensSuap, type Banco, type MensagemSuap } from "@better-student/shared";
import { abrirNoNavegador } from "./moodle/api";
import { lerServidorSuap } from "./suap";

/** No modo navegador não há SUAP: mensagens inventadas, só para ver a tela. */
export const mensagensDeExemplo = import.meta.env.DEV && !isTauri();

export async function lerMensagens(banco: Banco): Promise<MensagemSuap[]> {
  const guardadas = await mensagensSuap.listar(banco);
  if (guardadas.length > 0 || !mensagensDeExemplo) return guardadas;
  await mensagensSuap.gravar(banco, {
    inteira: true,
    mensagens: Array.from({ length: 45 }, (_, i) => ({
      id: String(9000 - i),
      remetente: ["Profa. Helena Exemplo", "Biblioteca Exemplo", "Prof. Marcos Exemplo"][i % 3]!,
      assunto: ["Aula remota na quinta", "Minicurso de normas para trabalhos", "Entrega do relatório dos grupos"][i % 3]!,
      data: new Date(Date.now() - i * 40 * 3_600_000).toISOString().slice(0, 16),
      lida: i > 3,
    })),
  });
  return mensagensSuap.listar(banco);
}

/** Abre a mensagem na página do SUAP, no navegador. */
export async function abrirMensagemNoSuap(banco: Banco, id: string): Promise<void> {
  const servidor = await lerServidorSuap(banco);
  if (servidor) await abrirNoNavegador(new URL(`/-/comunicacao/comunicador/mensagem/${encodeURIComponent(id)}/`, servidor).toString());
}
