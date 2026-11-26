/**
 * "Atualizar do SUAP" completo, sem prévia: é o que roda sozinho ao abrir o
 * app (e no botão Atualizar). Faz, na ordem certa, tudo o que a importação
 * manual faz e diz o que mudou, para a caixa "Enquanto você estava fora".
 */
import type { Disciplina, Semestre } from "../tipos.ts";
import type { Banco } from "../banco/banco.ts";
import { calendario as repoCalendario } from "../banco/calendario.ts";
import { disciplinas as repoDisciplinas } from "../banco/disciplinas.ts";
import { horarios as repoHorarios } from "../banco/horarios.ts";
import type { SemestrePacote } from "../calendario/pacote.ts";
import { periodoDoNome } from "../regras/semestre.ts";
import type { BoletimSuap } from "./boletimSuap.ts";
import type { AulaSuap } from "./aulasSuap.ts";
import type { MaterialSuap } from "./materiaisSuap.ts";
import type { HorariosSuap } from "./horariosSuap.ts";
import { importarHorarios, type ResultadoHorarios } from "./importarHorarios.ts";
import {
  aplicarDetalhesSuap,
  aplicarImportacao,
  planejarImportacao,
  type DetalheDoDiario,
  type ItemImportacao,
  type ResultadoImportacao,
} from "./importarSuap.ts";
import { importarProvasSuap, type ResultadoProvasSuap } from "./provasSuap.ts";

/** O que veio junto com o boletim na busca automática. */
export interface ExtrasSuap {
  horarios: HorariosSuap | null;
  calendario: SemestrePacote | null;
  /** "Detalhar" de cada disciplina (as avaliações e a forma de cálculo). */
  detalhes: DetalheDoDiario[];
  /** Critérios de avaliação do plano de ensino de cada turma virtual (só na busca completa). */
  criterios: { diario: string; texto: string }[];
  /** Dias de aula e faltas de cada dia, de cada turma virtual (em toda busca). */
  aulas: { diario: string; aulas: AulaSuap[] }[];
  /** Materiais de Aula de cada turma virtual (em toda busca). */
  materiais: { diario: string; materiais: MaterialSuap[] }[];
}

export const SEM_EXTRAS: ExtrasSuap = { horarios: null, calendario: null, detalhes: [], criterios: [], aulas: [], materiais: [] };

type Periodo = { ano: number; periodo: number } | null;

/** Mesmo período, ou não dá para saber (aí aceita). */
export function mesmoPeriodo(a: Periodo, b: Periodo): boolean {
  return !a || !b || (a.ano === b.ano && a.periodo === b.periodo);
}

/** Calendário do SUAP só vale se for do mesmo período do semestre (aqui é preciso saber). */
export function calendarioServe(calendario: SemestrePacote | null, semestre: Pick<Semestre, "nome">): boolean {
  const doSemestre = periodoDoNome(semestre.nome);
  const doCalendario = calendario ? periodoDoNome(calendario.periodo) : null;
  return !!doSemestre && !!doCalendario && doSemestre.ano === doCalendario.ano && doSemestre.periodo === doCalendario.periodo;
}

/** Uma nota que apareceu (ou mudou) desde a última atualização. */
export interface NotaNova {
  disciplinaId: string;
  /** "Prova 2", "Etapa 1"... */
  descricao: string;
  nota: number;
}

/**
 * Compara o retrato do SUAP antes e depois. Na primeira vez que uma
 * disciplina recebe notas, nada conta como novidade (seria tudo "novo").
 * Com o "Detalhar", a novidade é por avaliação; sem ele, por etapa do boletim.
 */
export function notasNovas(antes: readonly Disciplina[], depois: readonly Disciplina[]): NotaNova[] {
  const novas: NotaNova[] = [];
  for (const d of depois) {
    const anterior = antes.find((a) => a.id === d.id)?.suap;
    if (!anterior || !d.suap) continue;

    if (d.suap.detalhe && anterior.detalhe) {
      const notaAntes = new Map<string, number | null>();
      for (const e of anterior.detalhe.etapas) for (const a of e.avaliacoes) notaAntes.set(`${e.numero}:${a.sigla}`, a.nota);
      for (const e of d.suap.detalhe.etapas) {
        for (const a of e.avaliacoes) {
          if (a.nota !== null && notaAntes.get(`${e.numero}:${a.sigla}`) !== a.nota) {
            novas.push({ disciplinaId: d.id, descricao: a.descricao ?? a.tipo ?? a.sigla, nota: a.nota });
          }
        }
      }
      continue;
    }
    for (const e of d.suap.etapas) {
      const antes = anterior.etapas.find((x) => x.numero === e.numero)?.nota ?? null;
      if (e.nota !== null && e.nota !== antes) novas.push({ disciplinaId: d.id, descricao: `Etapa ${e.numero}`, nota: e.nota });
    }
  }
  return novas;
}

export interface ResultadoSincronizacaoSuap {
  /** Materiais de aula que não existiam na busca anterior (por disciplina). */
  materiaisNovos: { disciplinaId: string; material: MaterialSuap }[];
  importacao: ResultadoImportacao;
  horarios: ResultadoHorarios | null;
  provas: ResultadoProvasSuap;
  notasNovas: NotaNova[];
}

/**
 * Aplica tudo o que veio do SUAP no semestre: disciplinas (boletim), horários,
 * "Detalhar", calendário acadêmico e, por fim, as provas e trabalhos com data
 * (que usam os horários para saber a hora). Horários e calendário de outro
 * período são ignorados. `plano` permite usar o que a prévia mostrou.
 */
export async function sincronizarSuap(
  banco: Banco,
  semestre: Semestre,
  boletim: BoletimSuap,
  extras: ExtrasSuap,
  opcoes: { plano?: readonly ItemImportacao[]; cores?: readonly string[]; agora?: Date } = {},
): Promise<ResultadoSincronizacaoSuap> {
  const antes = await repoDisciplinas.listar(banco, semestre.id);
  const plano = opcoes.plano ?? planejarImportacao(boletim, antes);
  const cores = opcoes.cores ?? [];
  // As cores novas continuam o rodízio a partir das disciplinas que já existem.
  const rodizio = cores.length > 0 ? [...cores.slice(antes.length % cores.length), ...cores] : [];

  const importacao = await aplicarImportacao(banco, semestre.id, boletim, plano, rodizio);
  // Depois das disciplinas: os horários precisam delas já criadas para casar.
  const grade = extras.horarios && mesmoPeriodo(extras.horarios.periodo, periodoDoNome(semestre.nome)) ? extras.horarios : null;
  const horarios = grade ? await importarHorarios(banco, semestre.id, grade) : null;
  // O detalhamento casa pelo número do diário, gravado logo acima pelo boletim.
  if (extras.detalhes.length > 0) await aplicarDetalhesSuap(banco, semestre.id, extras.detalhes);
  if (extras.criterios.length > 0 || extras.aulas.length > 0 || extras.materiais.length > 0) {
    const lista = await repoDisciplinas.listar(banco, semestre.id);
    const pelo = (diario: string) => lista.find((x) => x.suap?.diario === diario);
    for (const { diario, texto } of extras.criterios) {
      const d = pelo(diario);
      if (d) await repoDisciplinas.gravarCriteriosSuap(banco, d.id, texto);
    }
    // Tabela vazia (página não carregou) não apaga o que já se sabia.
    for (const { diario, aulas } of extras.aulas) {
      const d = pelo(diario);
      if (d && aulas.length > 0) await repoDisciplinas.gravarAulasSuap(banco, d.id, aulas);
    }
    // Materiais: lista vazia vale (o professor pode não usar o SUAP para isso).
    for (const { diario, materiais } of extras.materiais) {
      const d = pelo(diario);
      if (d) await repoDisciplinas.gravarMateriaisSuap(banco, d.id, materiais);
    }
  }
  if (extras.calendario && calendarioServe(extras.calendario, semestre)) {
    await repoCalendario.aplicarPacote(banco, semestre, "suap", extras.calendario);
  }

  const depois = await repoDisciplinas.listar(banco, semestre.id);
  const provas = await importarProvasSuap(
    banco,
    depois,
    await repoHorarios.listarDoSemestre(banco, semestre.id),
    await repoCalendario.listar(banco, semestre.id),
    opcoes.agora,
  );
  return { importacao, horarios, provas, notasNovas: notasNovas(antes, depois), materiaisNovos: materiaisNovos(antes, depois) };
}

/**
 * Se a próxima busca no SUAP precisa ser COMPLETA: falta algo que só a busca
 * completa traz (horários, calendário acadêmico ou os critérios de avaliação
 * de alguma disciplina). Depois de trazido, isso quase não muda, então as
 * buscas seguintes pegam só o que muda (boletim e notas).
 */
export function precisaBuscaCompleta(
  disciplinas: readonly Disciplina[],
  temHorarios: boolean,
  temCalendario: boolean,
): boolean {
  const doSuap = disciplinas.filter((d) => d.suap?.diario);
  if (doSuap.length === 0) return true;
  return !temHorarios || !temCalendario || doSuap.some((d) => d.criterios.suap === null);
}

/**
 * Materiais de aula do SUAP que apareceram desde a busca anterior. Na
 * primeira busca de uma disciplina nada é novidade (seria a lista inteira).
 */
export function materiaisNovos(
  antes: readonly Disciplina[],
  depois: readonly Disciplina[],
): { disciplinaId: string; material: MaterialSuap }[] {
  const novos: { disciplinaId: string; material: MaterialSuap }[] = [];
  for (const d of depois) {
    const anteriores = antes.find((a) => a.id === d.id)?.suap?.materiais;
    if (!anteriores || !d.suap?.materiais) continue;
    const vistos = new Set(anteriores.map((m) => m.id));
    for (const m of d.suap.materiais) if (!vistos.has(m.id)) novos.push({ disciplinaId: d.id, material: m });
  }
  return novos;
}

