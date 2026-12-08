import type { ComponenteHistorico, ItemMatriz } from "../importacao/formaturaSuap.ts";

/**
 * Caminho até a formatura: junta o histórico (o que já foi cursado e como) e a
 * matriz (os pré-requisitos) e diz, para cada matéria, onde ela está.
 *
 * - cumprida: aprovada (ou dispensada, aproveitada...);
 * - cursando: no semestre atual;
 * - liberada: falta, e todos os pré-requisitos já foram cumpridos;
 * - bloqueada: falta, e algum pré-requisito ainda não foi cumprido;
 * - pendente: falta, mas sem a matriz não se sabe dos pré-requisitos.
 */
export type EstadoMateria = "cumprida" | "cursando" | "liberada" | "bloqueada" | "pendente";

export interface MateriaCaminho {
  codigo: string;
  sigla: string | null;
  nome: string;
  periodo: number | null;
  cargaHoraria: number | null;
  /** Optativa, eletiva ou extracurricular: não conta para a formatura. */
  optativo: boolean;
  estado: EstadoMateria;
  /** Nota da vez em que foi cumprida (ou da última vez cursada). */
  nota: number | null;
  /** "2026/1" da vez que vale. */
  anoPeriodo: string | null;
  /** Quantas vezes não passou (reprovações, trancamentos...). */
  tentativasSemSucesso: number;
  /** Pré-requisitos ainda não cumpridos (os que estão sendo cursados vêm marcados). */
  faltam: { codigo: string; nome: string; cursando: boolean }[];
}

export interface CaminhoFormatura {
  /** Por período do curso, em ordem; `null` = optativas (sem período). */
  periodos: { periodo: number | null; materias: MateriaCaminho[] }[];
  obrigatorias: { total: number; cumpridas: number; cursando: number };
  /** Período do curso em que o aluno está (o das matérias que cursa agora). */
  periodoAtual: number | null;
  /**
   * Semestres DEPOIS do atual até a última matéria obrigatória, seguindo a
   * matriz e sem reprovar. `0` = termina as matérias neste semestre;
   * `null` = sem dados para estimar.
   */
  semestresFaltando: number | null;
  /** Se a matriz (pré-requisitos) veio do SUAP. */
  temMatriz: boolean;
}

const CUMPRIDA = /aprovad|dispensad|aproveitament|certificad|cumprid|equival/i;
const CURSANDO = /cursando|matriculad/i;

function estadoDoHistorico(c: ComponenteHistorico): "cumprida" | "cursando" | "falhou" | "falta" {
  if (!c.situacao) return "falta";
  if (CUMPRIDA.test(c.situacao) && !/n[aã]o.?cumprid|reprovad/i.test(c.situacao)) return "cumprida";
  if (CURSANDO.test(c.situacao)) return "cursando";
  return "falhou";
}

export function montarCaminho(historico: readonly ComponenteHistorico[], matriz: readonly ItemMatriz[] | null): CaminhoFormatura {
  const temMatriz = !!matriz && matriz.length > 0;
  // Todas as linhas do histórico de cada matéria (reprovou e cursou de novo = duas linhas).
  const doHistorico = new Map<string, ComponenteHistorico[]>();
  for (const c of historico) doHistorico.set(c.codigo, [...(doHistorico.get(c.codigo) ?? []), c]);

  // A lista de matérias: as da matriz e as do histórico que não estão nela (eletivas, extras...).
  const base = new Map<string, { item: ItemMatriz | null; linhas: ComponenteHistorico[] }>();
  for (const item of matriz ?? []) base.set(item.codigo, { item, linhas: doHistorico.get(item.codigo) ?? [] });
  for (const [codigo, linhas] of doHistorico) if (!base.has(codigo)) base.set(codigo, { item: null, linhas });

  // Primeiro o estado pelo histórico; depois os pré-requisitos, que dependem dele.
  const situacao = new Map<string, "cumprida" | "cursando" | "falta">();
  const nomes = new Map<string, string>();
  for (const [codigo, { item, linhas }] of base) {
    const estados = linhas.map(estadoDoHistorico);
    situacao.set(codigo, estados.includes("cumprida") ? "cumprida" : estados.includes("cursando") ? "cursando" : "falta");
    nomes.set(codigo, item?.nome || linhas[0]?.nome || codigo);
  }

  const materias: MateriaCaminho[] = [];
  for (const [codigo, { item, linhas }] of base) {
    const sit = situacao.get(codigo)!;
    const vale =
      linhas.find((l) => estadoDoHistorico(l) === "cumprida") ??
      linhas.find((l) => estadoDoHistorico(l) === "cursando") ??
      linhas[linhas.length - 1];
    const faltam = (item?.prerequisitos ?? [])
      .filter((p) => situacao.get(p) !== "cumprida")
      .map((p) => ({ codigo: p, nome: nomes.get(p) ?? p, cursando: situacao.get(p) === "cursando" }));
    const estado: EstadoMateria =
      sit !== "falta" ? sit : !temMatriz ? "pendente" : faltam.length > 0 ? "bloqueada" : "liberada";
    const optativo = item ? item.optativo : linhas.some((l) => l.grupo !== "obrigatorio");
    materias.push({
      codigo,
      sigla: item?.sigla ?? vale?.sigla ?? null,
      nome: nomes.get(codigo)!,
      periodo: optativo ? null : (item?.periodo ?? vale?.periodo ?? null),
      cargaHoraria: item?.cargaHoraria ?? vale?.cargaHoraria ?? null,
      optativo,
      estado,
      nota: vale?.nota ?? null,
      anoPeriodo: vale?.anoPeriodo ?? null,
      tentativasSemSucesso: linhas.filter((l) => estadoDoHistorico(l) === "falhou").length,
      faltam,
    });
  }

  const obrigatorias = materias.filter((m) => !m.optativo);
  const numeros = [...new Set(materias.map((m) => m.periodo))].sort((a, b) => (a ?? 99) - (b ?? 99));
  const periodos = numeros.map((periodo) => ({
    periodo,
    materias: materias.filter((m) => m.periodo === periodo).sort((a, b) => a.nome.localeCompare(b.nome)),
  }));

  return {
    periodos,
    obrigatorias: {
      total: obrigatorias.length,
      cumpridas: obrigatorias.filter((m) => m.estado === "cumprida").length,
      cursando: obrigatorias.filter((m) => m.estado === "cursando").length,
    },
    periodoAtual: periodoAtual(obrigatorias),
    semestresFaltando: semestresFaltando(obrigatorias, matriz),
    temMatriz,
  };
}

function periodoAtual(obrigatorias: MateriaCaminho[]): number | null {
  const doEstado = (estado: EstadoMateria) =>
    obrigatorias.filter((m) => m.estado === estado && m.periodo !== null).map((m) => m.periodo!);
  const cursando = doEstado("cursando");
  if (cursando.length > 0) return Math.max(...cursando);
  const cumpridas = doEstado("cumprida");
  return cumpridas.length > 0 ? Math.max(...cumpridas) : null;
}

/**
 * Quantos semestres depois do atual até a última obrigatória: o maior entre
 * seguir a matriz (o período mais alto que falta, contado do atual) e a
 * cadeia mais longa de pré-requisitos que ainda faltam (cada elo, um semestre).
 */
function semestresFaltando(obrigatorias: MateriaCaminho[], matriz: readonly ItemMatriz[] | null): number | null {
  const faltam = obrigatorias.filter((m) => m.estado !== "cumprida" && m.estado !== "cursando");
  if (faltam.length === 0) return obrigatorias.length > 0 ? 0 : null;
  const atual = periodoAtual(obrigatorias);
  const periodosQueFaltam = faltam.map((m) => m.periodo).filter((p): p is number => p !== null);
  const pelaMatriz = atual !== null && periodosQueFaltam.length > 0 ? Math.max(...periodosQueFaltam) - atual : 0;

  const pendentes = new Set(faltam.map((m) => m.codigo));
  const prerequisitos = new Map((matriz ?? []).map((i) => [i.codigo, i.prerequisitos]));
  const profundidade = new Map<string, number>();
  const medir = (codigo: string, caminho: Set<string>): number => {
    const pronta = profundidade.get(codigo);
    if (pronta !== undefined) return pronta;
    if (caminho.has(codigo)) return 1; // matriz com ciclo: não trava
    caminho.add(codigo);
    const antes = (prerequisitos.get(codigo) ?? []).filter((p) => pendentes.has(p)).map((p) => medir(p, caminho));
    caminho.delete(codigo);
    const valor = 1 + (antes.length > 0 ? Math.max(...antes) : 0);
    profundidade.set(codigo, valor);
    return valor;
  };
  const cadeia = Math.max(...faltam.map((m) => medir(m.codigo, new Set())));
  return Math.max(pelaMatriz, cadeia);
}

/** "2026.2" mais 3 semestres → "2028.1". `null` se o nome não for de semestre. */
export function semestreDepois(nome: string, semestres: number): string | null {
  const achado = /^(\d{4})\s*[./]\s*([12])$/.exec(nome.trim());
  if (!achado) return null;
  const indice = Number(achado[1]) * 2 + (Number(achado[2]) - 1) + semestres;
  return `${Math.floor(indice / 2)}.${(indice % 2) + 1}`;
}
