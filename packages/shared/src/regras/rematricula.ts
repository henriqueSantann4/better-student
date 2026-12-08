import type { DiaSemana, Hora } from "../tipos.ts";

/**
 * Rematrícula: as turmas oferecidas para o próximo semestre e a escolha do
 * aluno. A parte chata da rematrícula é descobrir o que bate horário; aqui
 * fica a regra que diz, para cada turma não escolhida, o que a impede.
 */

export interface EncontroOferecido {
  diaSemana: DiaSemana;
  inicio: Hora;
  fim: Hora;
}

export interface TurmaOferecida {
  /** Identificador da turma (no SUAP, o do diário). */
  id: string;
  /** Código da matéria: duas turmas da mesma matéria têm o mesmo código. */
  codigo: string;
  nome: string;
  sigla: string | null;
  professor: string | null;
  /** Período da matriz em que a matéria fica (1º, 2º...), quando se sabe. */
  periodo: number | null;
  horarios: EncontroOferecido[];
}

/** O que impede de escolher uma turma: um choque de horário ou a mesma matéria em outra turma. */
export interface Impedimento {
  /** A turma escolhida que bloqueia esta. */
  por: TurmaOferecida;
  motivo: "horario" | "mesmaMateria";
  /** Os encontros que se sobrepõem (só no choque de horário). */
  encontros: EncontroOferecido[];
}

function minutos(hora: Hora): number {
  const [h, m] = hora.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Dois encontros se sobrepõem se são no mesmo dia e um começa antes do outro acabar. Encostar (um termina às 19:00, outro começa às 19:00) não é choque. */
export function encontrosChocam(a: EncontroOferecido, b: EncontroOferecido): boolean {
  return a.diaSemana === b.diaSemana && minutos(a.inicio) < minutos(b.fim) && minutos(b.inicio) < minutos(a.fim);
}

/** Os encontros de `a` que chocam com algum de `b`. */
export function choquesEntre(a: TurmaOferecida, b: TurmaOferecida): EncontroOferecido[] {
  return a.horarios.filter((x) => b.horarios.some((y) => encontrosChocam(x, y)));
}

/**
 * Para cada turma NÃO escolhida, o que a impede (a primeira escolhida que
 * bloqueia). As escolhidas e as livres não aparecem no mapa.
 */
export function impedimentos(turmas: TurmaOferecida[], escolhidas: ReadonlySet<string>): Map<string, Impedimento> {
  const marcadas = turmas.filter((t) => escolhidas.has(t.id));
  const resultado = new Map<string, Impedimento>();
  for (const turma of turmas) {
    if (escolhidas.has(turma.id)) continue;
    for (const outra of marcadas) {
      if (outra.codigo === turma.codigo) {
        resultado.set(turma.id, { por: outra, motivo: "mesmaMateria", encontros: [] });
        break;
      }
      const encontros = choquesEntre(turma, outra);
      if (encontros.length > 0) {
        resultado.set(turma.id, { por: outra, motivo: "horario", encontros });
        break;
      }
    }
  }
  return resultado;
}

/**
 * Tira da escolha guardada o que não faz mais sentido: turmas que não são
 * mais oferecidas e, se a oferta mudou e duas escolhidas passaram a chocar,
 * a que foi marcada depois (a ordem da lista é a ordem em que foram marcadas).
 */
export function escolhaValida(turmas: TurmaOferecida[], escolhidas: readonly string[]): string[] {
  const porId = new Map(turmas.map((t) => [t.id, t]));
  const ficam: TurmaOferecida[] = [];
  for (const id of escolhidas) {
    const turma = porId.get(id);
    if (!turma || ficam.some((f) => f.id === id)) continue;
    const bate = ficam.some((f) => f.codigo === turma.codigo || choquesEntre(turma, f).length > 0);
    if (!bate) ficam.push(turma);
  }
  return ficam.map((t) => t.id);
}
