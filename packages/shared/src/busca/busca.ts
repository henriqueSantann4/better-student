/**
 * Busca em tudo: recebe uma lista de itens (matérias, tarefas, e-mails...) e
 * devolve os que combinam com o que foi digitado. Tudo acontece na memória.
 */

/** Os grupos, na ordem em que aparecem. */
export const GRUPOS_BUSCA = [
  "telas",
  "materias",
  "pendentes",
  "grade",
  "notas",
  "faltas",
  "materiais",
  "calendario",
  "mensagens",
  "conversas",
  "chat",
  "pessoas",
  "emails",
  "horas",
  "concluidas",
  "anteriores",
] as const;
export type GrupoBusca = (typeof GRUPOS_BUSCA)[number];

export interface ItemBusca<D = unknown> {
  id: string;
  grupo: GrupoBusca;
  titulo: string;
  /** A linha de baixo: matéria, data, remetente... */
  detalhe?: string;
  /** Também procurado, mas não aparece: o texto do e-mail, por exemplo. */
  texto?: string;
  /** Nome e apelidos da matéria: procurar por ela acha tudo o que é dela. */
  materia?: string;
  /** O que abrir ao clicar. */
  destino: D;
}

export interface ItemPreparado<D = unknown> {
  item: ItemBusca<D>;
  titulo: string[];
  materia: string[];
  detalhe: string[];
  texto: string;
}

const VAZIAS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "em", "na", "no", "para"]);
/** Um texto muito longo não deixa a busca lenta. */
const TEXTO_MAXIMO = 20_000;

/** Sem acento, sem maiúscula, e só as palavras. */
export function palavrasDe(texto: string): string[] {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** "Programação Orientada a Objetos" → "poo"; "Banco de Dados I" → "bd" e "bdi". */
export function iniciaisDaMateria(nome: string): string[] {
  const palavras = palavrasDe(nome).filter((p) => !VAZIAS.has(p));
  const numero = /^(\d+|i{1,3}|iv|vi{0,3})$/;
  const base = palavras.filter((p) => !numero.test(p)).map((p) => p[0]).join("");
  const fim = palavras.filter((p) => numero.test(p)).join("");
  return [...new Set([base, base + fim])].filter((x) => x.length >= 2);
}

export function prepararBusca<D>(itens: readonly ItemBusca<D>[]): ItemPreparado<D>[] {
  return itens.map((item) => ({
    item,
    titulo: palavrasDe(item.titulo),
    materia: palavrasDe(item.materia ?? ""),
    detalhe: palavrasDe(item.detalhe ?? ""),
    texto: ` ${palavrasDe((item.texto ?? "").slice(0, TEXTO_MAXIMO)).join(" ")}`,
  }));
}

/** No máximo um erro de digitação: uma letra trocada, faltando ou sobrando. */
function quaseIgual(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (i === a.length && i === b.length) return true;
  // Duas letras vizinhas invertidas também contam como um erro.
  if (a.length === b.length && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) return true;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

function pontosDaPalavra(p: ItemPreparado, palavra: string, comErro: boolean): number {
  if (comErro) {
    // Compara com o começo da palavra, para valer enquanto a pessoa ainda digita.
    const parecida = (w: string) => [w, w.slice(0, palavra.length)].some((x) => quaseIgual(palavra, x));
    if (palavra.length < 4) return pontosDaPalavra(p, palavra, false);
    return p.titulo.some(parecida) ? 5 : p.materia.some(parecida) ? 3 : p.detalhe.some(parecida) ? 2 : 0;
  }
  if (p.titulo.includes(palavra)) return 10;
  if (p.titulo.some((w) => w.startsWith(palavra))) return 8;
  if (p.materia.includes(palavra)) return 6;
  if (p.materia.some((w) => w.startsWith(palavra))) return 5;
  if (p.detalhe.some((w) => w.startsWith(palavra))) return 4;
  if (palavra.length >= 3 && p.titulo.some((w) => w.includes(palavra))) return 3;
  if (p.texto.includes(` ${palavra}`)) return 1;
  return 0;
}

export interface ResultadoBusca<D> {
  grupo: GrupoBusca;
  itens: ItemBusca<D>[];
}

/**
 * Todas as palavras digitadas precisam aparecer no item (no título, na
 * matéria, no detalhe ou no texto). Se nada for achado, tenta aceitar um erro
 * de digitação por palavra.
 */
export function buscar<D>(preparados: readonly ItemPreparado<D>[], consulta: string): ResultadoBusca<D>[] {
  const todas = palavrasDe(consulta);
  const uteis = todas.filter((p) => !VAZIAS.has(p));
  const palavras = uteis.length > 0 ? uteis : todas;
  if (palavras.length === 0) return [];

  const procurar = (comErro: boolean) =>
    preparados.flatMap((p) => {
      let total = 0;
      for (const palavra of palavras) {
        const pontos = pontosDaPalavra(p, palavra, comErro);
        if (pontos === 0) return [];
        total += pontos;
      }
      return [{ item: p.item, total }];
    });
  let achados = procurar(false);
  if (achados.length === 0) achados = procurar(true);

  return GRUPOS_BUSCA.flatMap((grupo) => {
    // `sort` mantém a ordem original entre os de mesma pontuação.
    const itens = achados.filter((a) => a.item.grupo === grupo).sort((a, b) => b.total - a.total).map((a) => a.item);
    return itens.length > 0 ? [{ grupo, itens }] : [];
  });
}
