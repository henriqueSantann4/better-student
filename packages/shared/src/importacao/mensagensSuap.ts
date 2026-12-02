/**
 * Leitor da "Caixa de Mensagens" do SUAP
 * (/-/comunicacao/comunicador/mensagens-recebidas/).
 *
 * Cada página traz as abas como blocos `tab-container`: o "Todas" tem as
 * mensagens, e o "Não Lidas" diz quais ainda não foram lidas. Só a lista é
 * lida aqui; o texto fica na página de cada mensagem.
 */
import type { DataHoraIso } from "../tipos.ts";
import { dataPorExtenso, textoDe } from "./html.ts";

export interface MensagemSuap {
  id: string;
  /** Nome de quem mandou, sem a matrícula. */
  remetente: string;
  assunto: string;
  data: DataHoraIso | null;
  lida: boolean;
}

export interface CaixaSuap {
  mensagens: MensagemSuap[];
  /** Todas as páginas vieram: o que não está aqui saiu da caixa. */
  inteira: boolean;
}

/** Pedaço da página que é de uma aba ("Todas"), até a aba seguinte. */
function aba(html: string, titulo: string): string | null {
  const pedaco = html.split(/(?=<div\b[^>]*\btab-container\b)/i).find((p) => {
    const abre = /^<div\b[^>]*>/i.exec(p)?.[0] ?? "";
    return textoDe(/data-title\s*=\s*"([^"]*)"/i.exec(abre)?.[1] ?? "") === titulo;
  });
  return pedaco ?? null;
}

function linhas(html: string): Omit<MensagemSuap, "lida">[] {
  const lista: Omit<MensagemSuap, "lida">[] = [];
  for (const [, tr] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const id = /\/comunicador\/mensagem\/(\d+)\//.exec(tr!)?.[1];
    if (!id) continue;
    const celulas = [...tr!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => textoDe(c[1]!));
    // As três últimas colunas: Nome, Assunto e Data de Criação.
    const [nome = "", assunto = "", quando = ""] = celulas.slice(-3);
    const dia = dataPorExtenso(quando);
    const hora = /(\d{1,2}):(\d{2})/.exec(quando);
    lista.push({
      id,
      remetente: nome.replace(/\s*\([^()]*\d[^()]*\)\s*$/, ""),
      assunto,
      data: dia ? `${dia}T${(hora?.[1] ?? "00").padStart(2, "0")}:${hora?.[2] ?? "00"}` : null,
    });
  }
  return lista;
}

/** Total que o SUAP mostra na aba ("Todas 82"). */
function contador(html: string): number | null {
  const n = /data-counter\s*=\s*"(\d+)"/i.exec(html)?.[1];
  return n === undefined ? null : Number(n);
}

/** Junta as páginas da caixa. `null` = não é a página de mensagens. */
export function lerMensagensSuap(paginas: readonly string[]): CaixaSuap | null {
  const todas = new Map<string, Omit<MensagemSuap, "lida">>();
  const naoLidas = new Set<string>();
  let total: number | null = null;
  for (const pagina of paginas) {
    const bloco = aba(pagina, "Todas");
    if (bloco === null) continue;
    total = contador(bloco) ?? total;
    for (const m of linhas(bloco)) todas.set(m.id, m);
    for (const m of linhas(aba(pagina, "Não Lidas") ?? "")) {
      naoLidas.add(m.id);
      todas.set(m.id, m);
    }
  }
  if (total === null) return null;
  return {
    mensagens: [...todas.values()]
      .map((m) => ({ ...m, lida: !naoLidas.has(m.id) }))
      .sort((a, b) => (b.data ?? "").localeCompare(a.data ?? "")),
    inteira: todas.size >= total,
  };
}

/**
 * O texto de uma mensagem aberta (/-/comunicacao/comunicador/mensagem/<id>/):
 * o conteúdo das caixas que a janela do SUAP manda ("Mensagem" e anexos), sem
 * o título, que o app já mostra. `null` = não veio texto.
 */
export function lerTextoMensagemSuap(caixas: string): string | null {
  const limpo = caixas
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<h3\b[^>]*>\s*Mensagem\s*<\/h3>/i, "")
    // O primeiro h4 repete o assunto.
    .replace(/<h4\b[^>]*>[\s\S]*?<\/h4>/i, "")
    .trim();
  return textoDe(limpo) || /<img\b/i.test(limpo) ? limpo : null;
}
