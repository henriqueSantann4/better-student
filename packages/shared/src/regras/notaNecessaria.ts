/**
 * "Quanto preciso tirar": a nota que falta para chegar à média.
 *
 * O app procura tudo sozinho e não pergunta nada (decisão do Antonio):
 *  - a conta: a forma do SUAP (soma, média) ou a fórmula do texto do professor;
 *  - as notas: SUAP e, se ele ainda não tem, o Moodle casado;
 *  - quanto vale cada avaliação: o Moodle, o texto do professor, ou o que
 *    sobra para 10 quando só falta o valor de uma.
 * O que não achar fica em branco, e o aluno pode escrever à mão. Nada é
 * chutado: sem o valor máximo, o app não diz que é possível nem impossível.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import { normalizar } from "../importacao/boletimSuap.ts";
import type { AvaliacaoDetalhe, DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { maximasDoMoodle, tipoDe, type NotaCasada } from "../moodle/avaliacoes.ts";
import type { NotaMoodle } from "../moodle/moodle.ts";
import type { RegrasAcademicas } from "../tipos.ts";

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

/** O que o aluno escreveu numa matéria. */
export interface AjustesNecessaria {
  formula?: string;
  itens?: Record<string, { nota?: number; maxima?: number }>;
  escritos?: ItemEscrito[];
}

export interface ItemNecessaria {
  sigla: string;
  nome: string;
  /** Nota que já existe (SUAP, Moodle), ou a que o aluno espera. */
  nota: number | null;
  origem: "suap" | "moodle" | "aluno" | null;
  maxima: number | null;
  /** 0 no SUAP: pode ser nota zero ou nota ainda não lançada. */
  zero: boolean;
  /** Ainda sem nota oficial: o aluno pode escrever quanto espera. */
  pendente: boolean;
}

export interface Necessaria {
  estado: "sem_avaliacoes" | "sem_formula" | "calculado";
  itens: ItemNecessaria[];
  formula: string | null;
  fonte: "suap" | "texto" | "aluno" | null;
  /** Média com o que já tem nota (o resto contando 0). */
  ate: number | null;
  /** Melhor média possível; `null` = falta saber quanto vale alguma. */
  melhor: number | null;
  /** Quanto precisa em cada avaliação sem nota, as outras contando 0 (ou o que o aluno espera). */
  precisa: { sigla: string; nome: string; nota: number; maxima: number | null }[];
  /** Se o 0 do SUAP for "ainda não lançada", quanto precisaria nela. */
  seZero: { sigla: string; nome: string; nota: number; maxima: number | null }[];
  situacao: "aprovado" | "depende" | "ifa" | "reprovado" | null;
  /** A conta refeita não bate com a média do SUAP: desconfiar. */
  naoBate: boolean;
}

/** Para cima, em décimos: 0,6000001 continua 0,6; 0,61 vira 0,7. */
const paraCima = (n: number) => Math.ceil(n * 10 - 1e-6) / 10;
const EXTRA = /PONTO EXTRA/;

export function notaNecessaria(dados: {
  detalhe: DetalheNotasSuap | null;
  criterios: string | null;
  mediaSuap: number | null;
  casadas: readonly NotaCasada[];
  notasMoodle: readonly NotaMoodle[];
  regras: Pick<RegrasAcademicas, "mediaAprovacao" | "mediaMinimaIfa">;
  ajustes?: AjustesNecessaria;
}): Necessaria {
  const ajustes = dados.ajustes ?? {};
  const vazio: Necessaria = {
    estado: "sem_avaliacoes", itens: [], formula: null, fonte: null, ate: null, melhor: null,
    precisa: [], seZero: [], situacao: null, naoBate: false,
  };
  const numeradas = (dados.detalhe?.etapas ?? []).filter((e) => e.numero !== null);
  // Várias etapas: cada uma tem a sua nota, e o SUAP não diz como elas se juntam.
  const etapa = numeradas.length === 1 ? numeradas[0]! : null;
  const avaliacoes = etapa?.avaliacoes ?? [];
  // O SUAP cria uma "A1" sem nome antes de o professor cadastrar as avaliações.
  const soPadrao = avaliacoes.length === 0 || (avaliacoes.length === 1 && !avaliacoes[0]!.descricao && avaliacoes[0]!.nota === null);
  const escritos = ajustes.escritos ?? [];
  if (soPadrao && escritos.length === 0) return vazio;

  const extras = new Set<string>();
  let itens: ItemNecessaria[];
  if (soPadrao) {
    itens = escritos.map((e, i) => ({
      sigla: `N${i + 1}`, nome: e.nome, nota: e.nota, origem: e.nota !== null ? "aluno" : null,
      maxima: e.maxima, zero: false, pendente: e.nota === null,
    }));
  } else {
    const doMoodle = maximasDoMoodle(dados.detalhe, dados.notasMoodle);
    itens = avaliacoes.map((a): ItemNecessaria => {
      const extra = EXTRA.test(normalizar(`${a.tipo ?? ""}`));
      if (extra) extras.add(a.sigla);
      const ajuste = ajustes.itens?.[a.sigla];
      const casada = dados.casadas.find((c) => c.chave === `${etapa!.numero}:${a.sigla}` && c.confianca !== "media");
      const zero = a.nota === 0 && !extra;
      const oficial = a.nota ?? casada?.nota ?? null;
      const pendente = !extra && (oficial === null || zero);
      const nota = pendente && ajuste?.nota !== undefined ? ajuste.nota : oficial;
      return {
        sigla: a.sigla,
        nome: a.descricao ?? a.tipo ?? a.sigla,
        nota,
        origem: pendente && ajuste?.nota !== undefined ? "aluno" : a.nota !== null ? "suap" : casada ? "moodle" : null,
        maxima: ajuste?.maxima ?? casada?.maxima ?? doMoodle.get(a.sigla) ?? maximaDoTexto(dados.criterios, a, avaliacoes),
        zero,
        pendente,
      };
    });
  }

  const contam = itens.filter((i) => !extras.has(i.sigla));
  const siglas = itens.map((i) => i.sigla);
  // Sigla repetida no SUAP não dá para ligar a uma fórmula.
  const repetida = new Set(siglas).size !== siglas.length;
  const forma = soPadrao ? "SOMA" : normalizar(etapa!.forma);
  let formula: string | null = null;
  let fonte: Necessaria["fonte"] = null;
  if (!repetida) {
    if (ajustes.formula && formulaValida(ajustes.formula, siglas)) [formula, fonte] = [ajustes.formula, "aluno"];
    else if (soPadrao) [formula, fonte] = [siglas.join("+"), "aluno"];
    else if (forma.includes("SOMA")) [formula, fonte] = [siglas.join("+"), "suap"];
    else if (forma.includes("MEDIA ARITMETICA") && contam.length > 0)
      [formula, fonte] = [`(${contam.map((i) => i.sigla).join("+")})/${contam.length}`, "suap"];
    else {
      formula = formulaDoTexto(dados.criterios, siglas, contam.map((i) => i.sigla));
      fonte = formula ? "texto" : null;
    }
  }
  if (!formula) return { ...vazio, estado: "sem_formula", itens };

  const no = analisar(tokens(formula), new Set(siglas))!;
  // Numa soma, as avaliações fecham 10: se só falta o valor de uma, é o que sobra.
  if (forma.includes("SOMA")) {
    const sem = contam.filter((i) => i.maxima === null);
    const resto = 10 - contam.reduce((s, i) => s + (i.maxima ?? 0), 0);
    if (sem.length === 1 && contam.length > 1 && resto > 0) sem[0]!.maxima = Math.round(resto * 100) / 100;
  } else if (forma.includes("MEDIA ARITMETICA")) {
    for (const i of contam) i.maxima ??= 10;
  }

  const notas = new Map(itens.map((i) => [i.sigla, i.nota ?? 0]));
  const media = (mudar: [string, number][] = []) => calcular(no, new Map([...notas, ...mudar]));
  const meta = dados.regras.mediaAprovacao;
  const semNota = contam.filter((i) => i.nota === null);
  const zeros = contam.filter((i) => i.zero && i.origem === "suap");
  const ate = media();

  /** Quanto é preciso numa avaliação (a conta é uma reta em cada nota). */
  const precisaEm = (i: ItemNecessaria) => {
    const base = media([[i.sigla, 0]]);
    const inclinacao = media([[i.sigla, 1]]) - base;
    if (!Number.isFinite(inclinacao) || inclinacao <= 0) return null;
    return { sigla: i.sigla, nome: i.nome, nota: Math.max(0, paraCima((meta - base) / inclinacao)), maxima: i.maxima };
  };
  const existe = <T>(x: T | null): x is T => x !== null;
  const melhor = semNota.every((i) => i.maxima !== null) ? media(semNota.map((i) => [i.sigla, i.maxima!])) : null;
  // Com 0 que pode não ser definitivo, ainda não dá para dizer que fechou mal.
  const passou = ate >= meta - 1e-6;
  const situacao: Necessaria["situacao"] =
    passou ? "aprovado"
    : melhor === null || melhor >= meta - 1e-6 ? "depende"
    : melhor >= dados.regras.mediaMinimaIfa - 1e-6 ? "ifa"
    : "reprovado";

  const semPalpite = itens.every((i) => i.origem === "suap" || extras.has(i.sigla));
  return {
    estado: "calculado", itens, formula, fonte, ate, melhor,
    precisa: passou ? [] : semNota.map(precisaEm).filter(existe),
    seZero: passou ? [] : zeros.map(precisaEm).filter(existe),
    situacao,
    naoBate: semPalpite && dados.mediaSuap !== null && Math.abs(dados.mediaSuap - ate) > 0.15,
  };
}

type Guardados = Record<string, AjustesNecessaria>;

export async function lerAjustesNecessaria(banco: Banco, disciplinaId: string): Promise<AjustesNecessaria> {
  return (await configuracao.ler<Guardados>(banco, "notaNecessaria"))?.[disciplinaId] ?? {};
}

export async function gravarAjustesNecessaria(banco: Banco, disciplinaId: string, ajustes: AjustesNecessaria): Promise<void> {
  const todos = (await configuracao.ler<Guardados>(banco, "notaNecessaria")) ?? {};
  await configuracao.gravar(banco, "notaNecessaria", { ...todos, [disciplinaId]: ajustes });
}
