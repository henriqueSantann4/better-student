/**
 * Casa as notas do Moodle com as avaliações do "Detalhar" do SUAP, para
 * mostrar a nota de uma prova que já saiu no Moodle mas o professor ainda não
 * lançou no SUAP. Sem IA: pistas com pontos.
 *
 *  - número: "1", "primeira", "1ª" combina com P1/A1; "segunda" com P2...
 *  - tipo: "avaliação", "avaliativa", "prova" = Prova; "trabalho", "lista",
 *    "seminário" = Trabalho;
 *  - data: a nota corrigida no Moodle pouco depois da data da avaliação no SUAP;
 *  - o que já bateu: quando o SUAP tem a nota e o Moodle tem praticamente a
 *    mesma (5 e 4,95), o par está confirmado. Ele ensina o jeito daquele
 *    professor (o nome da atividade, a nota máxima) e vale pontos para as
 *    avaliações que ainda faltam.
 *
 * Só aparece o que não está no SUAP: quando o professor lança a nota lá, a do
 * SUAP vale e o casamento some. O aluno pode confirmar, recusar ou escolher à
 * mão (`EscolhasMoodle`), e a escolha dele vence as pistas.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import type { DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { normalizar } from "../importacao/boletimSuap.ts";
import type { NotaMoodle } from "./moodle.ts";

/** Uma avaliação do "Detalhar", identificada por etapa e sigla ("1:P2"). */
export interface AvaliacaoSuap {
  chave: string;
  etapa: number | null;
  sigla: string;
  tipo: string | null;
  descricao: string | null;
  data: string | null;
  nota: number | null;
}

export type Confianca = "aluno" | "alta" | "media";

export interface NotaCasada {
  /** Avaliação do SUAP ("1:P2"). */
  chave: string;
  sigla: string;
  descricao: string | null;
  moodleId: number;
  moodleNome: string;
  nota: number;
  maxima: number | null;
  url: string | null;
  /** "aluno" = escolhida ou confirmada por ele; "media" = sugestão a confirmar. */
  confianca: Confianca;
}

/**
 * Escolhas do aluno numa disciplina, por id do item do Moodle: a chave da
 * avaliação do SUAP, ou `null` = "não é nenhuma avaliação do SUAP".
 */
export type EscolhasMoodle = Record<string, string | null>;

export function avaliacoesDoDetalhe(detalhe: DetalheNotasSuap | null | undefined): AvaliacaoSuap[] {
  return (detalhe?.etapas ?? []).flatMap((e) =>
    e.avaliacoes.map((a) => ({
      chave: `${e.numero ?? "F"}:${a.sigla}`,
      etapa: e.numero,
      sigla: a.sigla,
      tipo: a.tipo,
      descricao: a.descricao,
      data: a.data,
      nota: a.nota,
    })),
  );
}

const ORDINAIS: Record<string, number> = {
  PRIMEIRA: 1, PRIMEIRO: 1, SEGUNDA: 2, SEGUNDO: 2, TERCEIRA: 3, TERCEIRO: 3,
  QUARTA: 4, QUARTO: 4, QUINTA: 5, QUINTO: 5,
};

/** Palavras do nome, sem datas nem anos (que não são o número da avaliação). */
function palavras(texto: string): string[] {
  return normalizar(texto)
    .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .split(/[^A-Z0-9ªº]+/)
    .filter(Boolean);
}

/** O número da avaliação no texto: "SEGUNDA ATIVIDADE" → 2; "P2" → 2; "AVALIAÇÃO 1" → 1. */
export function numeroDe(texto: string | null | undefined): number | null {
  if (!texto) return null;
  for (const p of palavras(texto)) {
    if (ORDINAIS[p]) return ORDINAIS[p]!;
    const achado = /^(?:[A-Z]{1,2})?(\d)[ªº]?$/.exec(p);
    if (achado) return Number(achado[1]);
  }
  return null;
}

type Tipo = "prova" | "trabalho" | null;

/** Prova ou trabalho, pelo nome (ou pelo tipo do SUAP). */
export function tipoDe(texto: string | null | undefined): Tipo {
  if (!texto) return null;
  const t = normalizar(texto);
  if (/PROVA|AVALIA|EXAME|\bTESTE\b/.test(t)) return "prova";
  if (/TRABALHO|LISTA|SEMINARIO|PROJETO|RELATORIO/.test(t)) return "trabalho";
  return null;
}

/** Tipo da avaliação do SUAP: o campo tipo; sem ele, a letra da sigla (P = prova, T = trabalho). */
function tipoSuap(a: AvaliacaoSuap): Tipo {
  return tipoDe(a.tipo) ?? (/^P\d/i.test(a.sigla) ? "prova" : /^T\d/i.test(a.sigla) ? "trabalho" : null);
}

/** Palavras do nome que não são número: "ATIVIDADE AVALIATIVA 1" e "SEGUNDA ATIVIDADE AVALIATIVA" têm o mesmo jeito. */
function jeito(nome: string): string {
  return palavras(nome)
    .filter((p) => !ORDINAIS[p] && !/^\d[ªº]?$/.test(p) && p !== "DE" && p !== "DA" && p !== "DO")
    .sort()
    .join(" ");
}

/** Mesma nota, aceitando o arredondamento do SUAP (4,95 vira 5). */
function mesmaNota(moodle: number, suap: number): boolean {
  return Math.abs(moodle - suap) <= 0.051;
}

function dias(de: string, ate: string): number {
  return (new Date(ate).getTime() - new Date(de.slice(0, 10) + "T00:00:00").getTime()) / 86_400_000;
}

interface Par {
  avaliacao: AvaliacaoSuap;
  moodle: NotaMoodle;
}

/** Pares em que o SUAP e o Moodle já têm a mesma nota: confirmam o jeito do professor. */
function paresConfirmados(avaliacoes: readonly AvaliacaoSuap[], notas: readonly NotaMoodle[]): Par[] {
  const pares: Par[] = [];
  const usados = new Set<number>();
  for (const a of avaliacoes) {
    if (a.nota === null) continue;
    const candidatos = notas.filter(
      (n) => n.nota !== null && !usados.has(n.id) && mesmaNota(n.nota, a.nota!) &&
        (numeroDe(n.nome) === null || numeroDe(n.nome) === numeroDe(a.sigla)) &&
        (tipoDe(n.nome) === null || tipoDe(n.nome) === tipoSuap(a)),
    );
    // Só vale se não houver dúvida (uma nota igual por acaso não ensina nada).
    if (candidatos.length === 1) {
      pares.push({ avaliacao: a, moodle: candidatos[0]! });
      usados.add(candidatos[0]!.id);
    }
  }
  return pares;
}

/**
 * Quanto vale cada avaliação, pelos pares confirmados: a própria nota máxima
 * do par ou, para as outras do mesmo tipo, a dele (se todos forem iguais).
 */
export function maximasDoMoodle(detalhe: DetalheNotasSuap | null | undefined, notas: readonly NotaMoodle[]): Map<string, number> {
  const avaliacoes = avaliacoesDoDetalhe(detalhe).filter((a) => a.etapa !== null);
  const pares = paresConfirmados(avaliacoes, notas.filter((n) => n.nota !== null)).filter((p) => p.moodle.maxima !== null);
  const valores = new Map<string, number>();
  for (const a of avaliacoes) {
    const proprio = pares.find((p) => p.avaliacao.chave === a.chave);
    const doTipo = new Set(pares.filter((p) => tipoSuap(p.avaliacao) !== null && tipoSuap(p.avaliacao) === tipoSuap(a)).map((p) => p.moodle.maxima!));
    if (proprio) valores.set(a.sigla, proprio.moodle.maxima!);
    else if (doTipo.size === 1) valores.set(a.sigla, [...doTipo][0]!);
  }
  return valores;
}

/** Pontos de uma nota do Moodle para uma avaliação sem nota no SUAP; `null` = não pode ser. */
export function pontos(a: AvaliacaoSuap, n: NotaMoodle, confirmados: readonly Par[] = []): number | null {
  let total = 0;
  const numA = numeroDe(a.sigla) ?? numeroDe(a.descricao);
  const numN = numeroDe(n.nome);
  if (numA !== null && numN !== null) {
    if (numA !== numN) return null;
    total += 3;
  }
  const tA = tipoSuap(a);
  const tN = tipoDe(n.nome);
  if (tA && tN) total += tA === tN ? 2 : -3;
  if (a.data && n.corrigidaEm) {
    const d = dias(a.data, n.corrigidaEm);
    if (d >= -3 && d <= 30) total += 1;
  }
  const doMesmoTipo = confirmados.filter((p) => tipoSuap(p.avaliacao) === tA);
  if (doMesmoTipo.some((p) => jeito(p.moodle.nome) === jeito(n.nome) && jeito(n.nome) !== "")) total += 3;
  if (n.maxima !== null && doMesmoTipo.some((p) => p.moodle.maxima === n.maxima)) total += 1;
  return total;
}

const ALTA = 7;
const MEDIA = 4;

/**
 * As notas do Moodle que são de avaliações ainda sem nota no SUAP.
 * Cada avaliação e cada nota do Moodle entram em um casamento só.
 */
export function casarNotasMoodle(
  detalhe: DetalheNotasSuap | null | undefined,
  notas: readonly NotaMoodle[],
  escolhas: EscolhasMoodle = {},
): NotaCasada[] {
  const avaliacoes = avaliacoesDoDetalhe(detalhe);
  const comNota = notas.filter((n) => n.nota !== null);
  const pendentes = new Map(avaliacoes.filter((a) => a.nota === null).map((a) => [a.chave, a]));
  const resultado: NotaCasada[] = [];
  const usadas = new Set<number>();
  const casar = (a: AvaliacaoSuap, n: NotaMoodle, confianca: Confianca) => {
    resultado.push({
      chave: a.chave, sigla: a.sigla, descricao: a.descricao, moodleId: n.id, moodleNome: n.nome,
      nota: n.nota!, maxima: n.maxima, url: n.url, confianca,
    });
    usadas.add(n.id);
    pendentes.delete(a.chave);
  };

  // 1. O que o aluno escolheu vence tudo.
  for (const n of comNota) {
    const escolha = escolhas[String(n.id)];
    if (escolha === undefined) continue;
    usadas.add(n.id);
    const a = escolha ? pendentes.get(escolha) : undefined;
    if (a) casar(a, n, "aluno");
  }

  // 2. Pistas: os pares com mais pontos primeiro.
  const confirmados = paresConfirmados(avaliacoes, comNota);
  for (const p of confirmados) usadas.add(p.moodle.id);
  const opcoes: { a: AvaliacaoSuap; n: NotaMoodle; pontos: number }[] = [];
  for (const a of pendentes.values()) {
    for (const n of comNota) {
      if (usadas.has(n.id)) continue;
      const p = pontos(a, n, confirmados);
      if (p !== null && p >= MEDIA) opcoes.push({ a, n, pontos: p });
    }
  }
  opcoes.sort((x, y) => y.pontos - x.pontos);
  for (const o of opcoes) {
    if (usadas.has(o.n.id) || !pendentes.has(o.a.chave)) continue;
    // Empate com outra opção para a mesma avaliação: não dá para ter certeza.
    const rival = opcoes.some(
      (r) => r !== o && r.a.chave === o.a.chave && !usadas.has(r.n.id) && r.pontos >= o.pontos - 1,
    );
    casar(o.a, o.n, o.pontos >= ALTA && !rival ? "alta" : "media");
  }
  return resultado;
}

type EscolhasGuardadas = Record<string, EscolhasMoodle>;

/** Escolhas do aluno, por id da disciplina. */
export async function lerEscolhasMoodle(banco: Banco): Promise<EscolhasGuardadas> {
  return (await configuracao.ler<EscolhasGuardadas>(banco, "escolhasNotasMoodle")) ?? {};
}

/** Grava a escolha de uma nota do Moodle (`undefined` = volta às pistas do app). */
export async function escolherNotaMoodle(
  banco: Banco,
  disciplinaId: string,
  moodleId: number,
  chave: string | null | undefined,
): Promise<EscolhasGuardadas> {
  const todas = await lerEscolhasMoodle(banco);
  const daDisciplina = { ...todas[disciplinaId] };
  if (chave === undefined) delete daDisciplina[String(moodleId)];
  else daDisciplina[String(moodleId)] = chave;
  const novas = { ...todas, [disciplinaId]: daDisciplina };
  await configuracao.gravar(banco, "escolhasNotasMoodle", novas);
  return novas;
}
