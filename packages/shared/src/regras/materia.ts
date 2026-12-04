/**
 * A página da matéria junta o que já está nas outras telas. Aqui fica só o
 * que precisa de regra: quais mensagens do SUAP são daquela matéria.
 */
import type { Disciplina } from "../tipos.ts";

const simples = (texto: string) =>
  ` ${texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Os professores da matéria: o SUAP pode trazer mais de um ("Fulano, Beltrano"). */
export function professoresDe(disciplina: Pick<Disciplina, "professor">): string[] {
  return (disciplina.professor ?? "")
    .split(/\s*[,;/]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Mensagem do SUAP que é da matéria: mandada por um dos professores dela, ou
 * com o nome, a sigla ou o código da matéria no assunto (palavra inteira).
 */
export function mensagemDaMateria(
  mensagem: { remetente: string; assunto: string },
  disciplina: Pick<Disciplina, "nome" | "sigla" | "professor" | "suap">,
): boolean {
  const remetente = simples(mensagem.remetente);
  if (professoresDe(disciplina).some((p) => simples(p) === remetente)) return true;
  const assunto = simples(mensagem.assunto);
  return [disciplina.nome, disciplina.sigla, disciplina.suap?.codigo].some((x) => {
    const nome = x ? simples(x) : "";
    return nome.trim().length >= 3 && assunto.includes(nome);
  });
}
