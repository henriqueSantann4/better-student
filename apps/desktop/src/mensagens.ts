import { isTauri } from "@tauri-apps/api/core";
import { lerTextoMensagemSuap, mensagensSuap, type Banco, type MensagemSuap } from "@better-student/shared";
import { abrirNoNavegador } from "./moodle/api";
import { buscarMensagemSuap, lerServidorSuap } from "./suap";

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

/** O SUAP pediu para entrar de novo. */
export class PrecisaEntrar extends Error {}

/** O texto da mensagem: o guardado ou, na primeira vez, o do SUAP. */
export async function lerTexto(banco: Banco, id: string): Promise<string> {
  const guardado = await mensagensSuap.texto(banco, id);
  if (guardado !== null) {
    await mensagensSuap.marcarLida(banco, id);
    return guardado;
  }
  const servidor = await lerServidorSuap(banco);
  const resposta = mensagensDeExemplo
    ? { texto: '<div><p>Olá, turma!<br><br>Esta é uma mensagem de <b>exemplo</b>. Veja o <a href="https://exemplo.edu.br">link</a>.</p></div>' }
    : servidor
      ? await buscarMensagemSuap(servidor, id)
      : { falha: "sem_suap" };
  if ("falha" in resposta) throw resposta.falha === "login" ? new PrecisaEntrar() : new Error(resposta.falha);
  const texto = lerTextoMensagemSuap(resposta.texto);
  if (texto === null) throw new Error("sem_mensagem");
  await mensagensSuap.gravarTexto(banco, id, texto);
  return texto;
}

/** Abre a mensagem na página do SUAP, no navegador. */
export async function abrirMensagemNoSuap(banco: Banco, id: string): Promise<void> {
  const servidor = await lerServidorSuap(banco);
  if (servidor) await abrirNoNavegador(new URL(`/-/comunicacao/comunicador/mensagem/${encodeURIComponent(id)}/`, servidor).toString());
}
