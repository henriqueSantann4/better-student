/**
 * Tema da interface (cores de fundo e texto) e cor de destaque (botões, aba
 * escolhida, links). As cores ficam no CSS (`estilos/temas.css`); aqui só a escolha.
 *
 * Fica no localStorage (deste computador), e não no banco, de propósito: o
 * tema precisa ser aplicado antes de o banco abrir, senão a tela pisca na cor
 * errada. E é uma preferência do aparelho, que não faz sentido sincronizar.
 */
export const TEMAS = ["sistema", "claro", "escuro", "bege", "azul", "verde", "preto", "contraste"] as const;
export type Tema = (typeof TEMAS)[number];

export const DESTAQUES = ["neutro", "azul", "verde", "roxo", "laranja", "rosa", "ciano"] as const;
export type Destaque = (typeof DESTAQUES)[number];

const CHAVE = "better-student:tema";
const CHAVE_DESTAQUE = "better-student:destaque";

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento (ex.: navegador privado): vale só até fechar.
  }
}

export function temaSalvo(): Tema {
  const valor = ler(CHAVE);
  return (TEMAS as readonly string[]).includes(valor ?? "") ? (valor as Tema) : "sistema";
}

export function destaqueSalvo(): Destaque {
  const valor = ler(CHAVE_DESTAQUE);
  return (DESTAQUES as readonly string[]).includes(valor ?? "") ? (valor as Destaque) : "neutro";
}

/** Aplica no <html> (o CSS lê `data-tema`) e salva. */
export function aplicarTema(tema: Tema, salvar = true): void {
  if (tema === "sistema") delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = tema;
  if (salvar) gravar(CHAVE, tema);
}

/** Aplica no <html> (o CSS lê `data-destaque`) e salva. */
export function aplicarDestaque(destaque: Destaque, salvar = true): void {
  if (destaque === "neutro") delete document.documentElement.dataset.destaque;
  else document.documentElement.dataset.destaque = destaque;
  if (salvar) gravar(CHAVE_DESTAQUE, destaque);
}
