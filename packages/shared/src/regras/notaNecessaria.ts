/**
 * "Quanto preciso tirar": o simulador da média.
 *
 * O app procura tudo sozinho e não pergunta nada (decisão do Antonio):
 *  - a conta: a forma do SUAP (soma, média) ou a fórmula do texto do professor;
 *  - as notas: SUAP e, se ele ainda não tem, o Moodle casado;
 *  - quanto vale cada avaliação: o Moodle, o texto do professor, ou o que
 *    sobra para 10 quando só falta o valor de uma.
 * Nota fechada no SUAP não muda; a conta pode ser trocada. As outras o aluno
 * muda à vontade, nos dois sentidos: a nota muda a média (`mediaSimulada`) e
 * a média desejada diz as notas (`notasParaMedia`).
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import { normalizar } from "../importacao/boletimSuap.ts";
import type { AvaliacaoDetalhe, DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { maximasDoMoodle, tipoDe, type NotaCasada } from "../moodle/avaliacoes.ts";
import type { NotaMoodle } from "../moodle/moodle.ts";

// ---------- Fórmulas ----------

type No = { tipo: "num"; valor: number } | { tipo: "var"; nome: string } | { tipo: "op"; op: string; a: No; b: No };

function tokens(texto: string): string[] {
  return texto.match(/\d+(?:[.,]\d+)?|[A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ_0-9]*|[-+*/()]|\S/g) ?? [];
}

function analisar(lista: readonly string[], siglas: ReadonlySet<string>): No | null {
  let i = 0;
  const fator = (): No | null => {
    const t = lista[i];
    if (t === undefined) return null;
    if (t === "(") {
      i++;
      const dentro = soma();
      return dentro && lista[i++] === ")" ? dentro : null;
    }
    i++;
    if (/^\d/.test(t)) return { tipo: "num", valor: Number(t.replace(",", ".")) };
    return siglas.has(t) ? { tipo: "var", nome: t } : null;
  };
  const cadeia = (proximo: () => No | null, ops: string) => (): No | null => {
    let a = proximo();
    while (a && lista[i] !== undefined && ops.includes(lista[i]!)) {
      const op = lista[i++]!;
      const b = proximo();
      a = b && { tipo: "op", op, a, b };
    }
    return a;
  };
  const produto = cadeia(fator, "*/");
  const soma = cadeia(produto, "+-");
  const no = soma();
  return no && i === lista.length ? no : null;
}

function variaveis(no: No, em = new Set<string>()): Set<string> {
  if (no.tipo === "var") em.add(no.nome);
  if (no.tipo === "op") {
    variaveis(no.a, em);
    variaveis(no.b, em);
  }
  return em;
}

function calcular(no: No, notas: ReadonlyMap<string, number>): number {
  if (no.tipo === "num") return no.valor;
  if (no.tipo === "var") return notas.get(no.nome) ?? 0;
  const [a, b] = [calcular(no.a, notas), calcular(no.b, notas)];
  return no.op === "+" ? a + b : no.op === "-" ? a - b : no.op === "*" ? a * b : a / b;
}

/** Fórmula escrita pelo aluno: só as siglas da matéria, números e operações. */
export function formulaValida(texto: string, siglas: readonly string[]): boolean {
  const no = analisar(tokens(texto), new Set(siglas));
  return !!no && variaveis(no).size > 0;
}

/**
 * A fórmula no texto do professor ("((T1+P1)+(T2+P2))/2"). Só vale se usar
 * as siglas do SUAP e TODAS as obrigatórias: fórmula pela metade engana.
 */
export function formulaDoTexto(texto: string | null, siglas: readonly string[], obrigatorias: readonly string[]): string | null {
  const conjunto = new Set(siglas);
  for (const linha of (texto ?? "").split("\n")) {
    const t = tokens(linha);
    for (let tamanho = Math.min(t.length, 60); tamanho >= 3; tamanho--) {
      for (let i = 0; i + tamanho <= t.length; i++) {
        const pedaco = t.slice(i, i + tamanho);
        const no = analisar(pedaco, conjunto);
        if (!no) continue;
        const usadas = variaveis(no);
        if (usadas.size >= 2 && obrigatorias.every((s) => usadas.has(s))) return pedaco.join("");
      }
    }
  }
  return null;
}

// ---------- Valor de cada avaliação ----------

const VAZIAS = new Set(["NOTA", "NOTAS", "DE", "DA", "DO", "DAS", "DOS", "E", "EM", "A", "O", "NO", "NA", "COM"]);
const palavrasDe = (texto: string) => normalizar(texto).split(/[^A-Z0-9]+/).filter((p) => p && !VAZIAS.has(p));

/** "2,5 pontos cada", "(1.0 ponto)": quanto vale a avaliação, pelo texto do professor. */
function maximaDoTexto(texto: string | null, a: AvaliacaoDetalhe, todas: readonly AvaliacaoDetalhe[]): number | null {
  if (!texto) return null;
  const tipo = tipoDe(a.tipo);
  const doTipo = todas.filter((x) => tipoDe(x.tipo) === tipo);
  let inicio = 0;
  for (const m of texto.matchAll(/(\d+(?:[.,]\d+)?)\s*pontos?\b(\s+cada)?/gi)) {
    // A frase deste valor: do ponto final (ou do valor anterior) até ele.
    const antes = texto.slice(inicio, m.index);
    inicio = m.index + m[0].length;
    const frase = antes.split(/\.\s|\n|;|\+/).at(-1)!;
    const valor = Number(m[1]!.replace(",", "."));
    if (!(valor > 0 && valor <= 10)) continue;
    // "0-7 pontos": a faixa começa com outro número; o valor é o da direita.
    const nomes = palavrasDe(a.descricao ?? "");
    const naFrase = new Set(palavrasDe(frase));
    if (new RegExp(`(^|[^A-Za-z0-9])${a.sigla}([^A-Za-z0-9]|$)`).test(frase)) return valor;
    if (nomes.length >= 2 && nomes.filter((p) => naFrase.has(p)).length >= 2) return valor;
    // Pelo tipo só quando não há dúvida: "cada", ou uma única avaliação do tipo.
    if (tipo && tipoDe(frase) === tipo && (m[2] || doTipo.length === 1)) return valor;
  }
  return null;
}

// ---------- O cálculo ----------

/** Linha que o aluno escreveu, para matéria sem avaliações no SUAP. */
export interface ItemEscrito {
  id: string;
  nome: string;
  nota: number | null;
  maxima: number | null;
}

/** O que o aluno mudou no simulador de uma matéria. */
export interface AjustesNecessaria {
  formula?: string;
  itens?: Record<string, { nota?: number; maxima?: number }>;
  escritos?: ItemEscrito[];
}

export interface ItemSimulacao {
  sigla: string;
  nome: string;
  /** Nota que já existe no SUAP ou no Moodle; `null` = ainda não saiu. */
  nota: number | null;
  /** De onde veio a nota. "aluno" = linha escrita à mão. */
  origem: "suap" | "moodle" | "aluno" | null;
  maxima: number | null;
  /** Fechada no SUAP: o aluno não muda. */
  fechada: boolean;
  /** 0 no SUAP: pode ser nota zero ou nota ainda não lançada (por isso dá para mudar). */
  zero: boolean;
  /** Ponto extra: entra na conta, mas a nota desejada não conta com ele. */
  extra: boolean;
}

export interface Simulacao {
  itens: ItemSimulacao[];
  /** A conta em uso; `null` = não achada (o aluno pode escrever). */
  formula: string | null;
  fonte: "suap" | "texto" | "aluno" | null;
  /** A conta que o app achou, para voltar a ela. */
  formulaDoApp: string | null;
  /** Matéria sem avaliações no SUAP: as linhas são as que o aluno escreve. */
  aMao: boolean;
  /** Com as notas do SUAP, a conta não dá a média do SUAP: desconfiar. */
  naoBate: boolean;
}

const EXTRA = /PONTO EXTRA/;

export function prepararSimulacao(dados: {
  detalhe: DetalheNotasSuap | null;
  criterios: string | null;
  mediaSuap: number | null;
  casadas: readonly NotaCasada[];
  notasMoodle: readonly NotaMoodle[];
  ajustes?: AjustesNecessaria;
}): Simulacao {
  const ajustes = dados.ajustes ?? {};
  const numeradas = (dados.detalhe?.etapas ?? []).filter((e) => e.numero !== null);
  // Várias etapas: cada uma tem a sua nota, e o SUAP não diz como elas se juntam.
  const etapa = numeradas.length === 1 ? numeradas[0]! : null;
  const avaliacoes = etapa?.avaliacoes ?? [];
  // O SUAP cria uma "A1" sem nome antes de o professor cadastrar as avaliações.
  const aMao = avaliacoes.length === 0 || (avaliacoes.length === 1 && !avaliacoes[0]!.descricao && avaliacoes[0]!.nota === null);

  let itens: ItemSimulacao[];
  if (aMao) {
    itens = (ajustes.escritos ?? []).map((e, i) => ({
      sigla: `N${i + 1}`, nome: e.nome, nota: e.nota, origem: "aluno", maxima: e.maxima, fechada: false, zero: false, extra: false,
    }));
  } else {
    const doMoodle = maximasDoMoodle(dados.detalhe, dados.notasMoodle);
    itens = avaliacoes.map((a): ItemSimulacao => {
      const casada = dados.casadas.find((c) => c.chave === `${etapa!.numero}:${a.sigla}` && c.confianca !== "media");
      const zero = a.nota === 0;
      return {
        sigla: a.sigla,
        nome: a.descricao ?? a.tipo ?? a.sigla,
        nota: a.nota ?? casada?.nota ?? null,
        origem: a.nota !== null ? "suap" : casada ? "moodle" : null,
        maxima: ajustes.itens?.[a.sigla]?.maxima ?? casada?.maxima ?? doMoodle.get(a.sigla) ?? maximaDoTexto(dados.criterios, a, avaliacoes),
        fechada: a.nota !== null && !zero,
        zero,
        extra: EXTRA.test(normalizar(a.tipo ?? "")),
      };
    });
  }

  const contam = itens.filter((i) => !i.extra);
  const siglas = itens.map((i) => i.sigla);
  // Sigla repetida no SUAP não dá para ligar a uma fórmula.
  const repetida = new Set(siglas).size !== siglas.length;
  const forma = aMao ? "SOMA" : normalizar(etapa!.forma);
  let formulaDoApp: string | null = null;
  let fonte: Simulacao["fonte"] = null;
  if (!repetida && itens.length > 0) {
    if (forma.includes("SOMA")) [formulaDoApp, fonte] = [siglas.join(" + "), aMao ? "aluno" : "suap"];
    else if (forma.includes("MEDIA ARITMETICA") && contam.length > 0)
      [formulaDoApp, fonte] = [`(${contam.map((i) => i.sigla).join(" + ")}) / ${contam.length}`, "suap"];
    else {
      formulaDoApp = formulaDoTexto(dados.criterios, siglas, contam.map((i) => i.sigla));
      fonte = formulaDoApp ? "texto" : null;
    }
  }
  let formula = formulaDoApp;
  if (ajustes.formula && !repetida && formulaValida(ajustes.formula, siglas)) [formula, fonte] = [ajustes.formula, "aluno"];

  // Numa soma, as avaliações fecham 10: se só falta o valor de uma, é o que sobra.
  if (!aMao && formula === formulaDoApp) {
    if (forma.includes("SOMA")) {
      const sem = contam.filter((i) => i.maxima === null);
      const resto = 10 - contam.reduce((s, i) => s + (i.maxima ?? 0), 0);
      if (sem.length === 1 && contam.length > 1 && resto > 0) sem[0]!.maxima = Math.round(resto * 100) / 100;
    } else if (forma.includes("MEDIA ARITMETICA")) {
      for (const i of contam) i.maxima ??= 10;
    }
  }

  const soSuap = itens.length > 0 && itens.every((i) => i.origem === "suap");
  const media = formula ? mediaSimulada(formula, itens, {}) : null;
  return {
    itens, formula, fonte, formulaDoApp, aMao,
    naoBate: soSuap && media !== null && dados.mediaSuap !== null && Math.abs(dados.mediaSuap - media) > 0.15,
  };
}

/** Notas do simulador, por sigla. Ausente = a do item; `null` = em branco (conta 0). */
export type NotasSimuladas = Record<string, number | null>;

export function notaDoItem(i: ItemSimulacao, notas: NotasSimuladas): number | null {
  if (i.fechada) return i.nota;
  return notas[i.sigla] !== undefined ? notas[i.sigla]! : i.nota;
}

/** A média com estas notas; `null` = a fórmula não vale. */
export function mediaSimulada(formula: string, itens: readonly ItemSimulacao[], notas: NotasSimuladas): number | null {
  const no = analisar(tokens(formula), new Set(itens.map((i) => i.sigla)));
  if (!no) return null;
  const media = calcular(no, new Map(itens.map((i) => [i.sigla, notaDoItem(i, notas) ?? 0])));
  return Number.isFinite(media) ? media : null;
}

/**
 * O caminho de volta: as notas que dão a média desejada. Mexe só nas livres
 * (nem fechadas, nem mantidas pelo aluno, nem ponto extra), todas na mesma
 * proporção do que valem. `alcanca: false` = nem com o máximo nelas; as notas
 * vêm no máximo, para mostrar até onde dá.
 *
 * Busca binária em vez de resolver a equação: funciona com qualquer fórmula
 * em que nota maior não abaixa a média.
 */
export function notasParaMedia(
  formula: string,
  itens: readonly ItemSimulacao[],
  notas: NotasSimuladas,
  mantidas: ReadonlySet<string>,
  desejada: number,
): { notas: NotasSimuladas; alcanca: boolean } | null {
  const livres = itens.filter((i) => !i.fechada && !i.extra && !mantidas.has(i.sigla));
  if (livres.length === 0) return null;
  const conhecidas = livres.flatMap((i) => (i.maxima !== null ? [i.maxima] : []));
  // Sem saber quanto vale, entra com o valor médio das outras, até 10.
  const padrao = conhecidas.length > 0 ? conhecidas.reduce((a, b) => a + b, 0) / conhecidas.length : 10;
  const peso = (i: ItemSimulacao) => (i.maxima && i.maxima > 0 ? i.maxima : padrao || 10);
  const teto = (i: ItemSimulacao) => i.maxima ?? 10;
  const com = (t: number, ajuste: (n: number) => number = (n) => n): NotasSimuladas => ({
    ...notas,
    ...Object.fromEntries(livres.map((i) => [i.sigla, ajuste(Math.min(t * peso(i), teto(i)))])),
  });
  const media = (n: NotasSimuladas) => mediaSimulada(formula, itens, n);

  let [baixo, alto] = [0, Math.max(...livres.map((i) => teto(i) / peso(i)))];
  const maxima = media(com(alto));
  if (maxima === null) return null;
  if (maxima < desejada - 1e-9) return { notas: com(alto), alcanca: false };
  for (let k = 0; k < 60; k++) {
    const meio = (baixo + alto) / 2;
    if (media(com(meio))! >= desejada - 1e-12) alto = meio;
    else baixo = meio;
  }
  // Duas casas para baixo, e sobe de centésimo em centésimo até chegar: nunca fica devendo.
  const prontas = com(alto, (n) => Math.floor(n * 100 + 1e-6) / 100);
  for (let k = 0; media(prontas)! < desejada - 1e-9 && k < 2000; k++) {
    const i = livres[k % livres.length]!;
    prontas[i.sigla] = Math.min(teto(i), Math.round((prontas[i.sigla]! + 0.01) * 100) / 100);
  }
  return { notas: prontas, alcanca: true };
}

type Guardados = Record<string, AjustesNecessaria>;

export async function lerAjustesNecessaria(banco: Banco, disciplinaId: string): Promise<AjustesNecessaria> {
  return (await configuracao.ler<Guardados>(banco, "notaNecessaria"))?.[disciplinaId] ?? {};
}

export async function gravarAjustesNecessaria(banco: Banco, disciplinaId: string, ajustes: AjustesNecessaria): Promise<void> {
  const todos = (await configuracao.ler<Guardados>(banco, "notaNecessaria")) ?? {};
  await configuracao.gravar(banco, "notaNecessaria", { ...todos, [disciplinaId]: ajustes });
}
