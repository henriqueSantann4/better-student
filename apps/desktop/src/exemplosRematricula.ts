/**
 * Turmas de EXEMPLO, todas inventadas, para ver a aba Rematrícula no modo
 * navegador (`pnpm dev:web`) enquanto o SUAP não abre a rematrícula. Só é
 * importado em desenvolvimento: não entra no instalador.
 */
import type { DiaSemana, TurmaOferecida } from "@better-student/shared";

function turma(
  id: string,
  codigo: string,
  nome: string,
  sigla: string,
  periodo: number,
  professor: string,
  horarios: [DiaSemana, string, string][],
): TurmaOferecida {
  return { id, codigo, nome, sigla, periodo, professor, horarios: horarios.map(([diaSemana, inicio, fim]) => ({ diaSemana, inicio, fim })) };
}

export function turmasDeExemplo(): TurmaOferecida[] {
  return [
    turma("t1", "EX.401", "Engenharia de Software Exemplo", "ESE", 4, "Profa. Ana Exemplo", [[1, "19:00", "20:40"], [3, "19:00", "20:40"]]),
    turma("t2", "EX.402", "Redes de Exemplo", "RDE", 4, "Prof. Bruno Exemplo", [[1, "20:50", "22:30"], [4, "19:00", "20:40"]]),
    turma("t3", "EX.403", "Banco de Dados Exemplo II", "BDE", 4, "Profa. Carla Exemplo", [[2, "19:00", "20:40"], [5, "20:50", "22:30"]]),
    turma("t4", "EX.404", "Programação Web Exemplo", "PWE", 4, "Prof. Davi Exemplo", [[2, "20:50", "22:30"], [6, "08:00", "11:30"]]),
    turma("t5", "EX.405", "Estatística de Exemplo", "EST", 4, "Profa. Elisa Exemplo", [[3, "20:50", "22:30"]]),
    // Duas turmas da mesma matéria: escolher uma bloqueia a outra.
    turma("t6", "EX.301", "Algoritmos de Exemplo", "ALG", 3, "Prof. Fábio Exemplo", [[1, "19:00", "20:40"], [5, "19:00", "20:40"]]),
    turma("t7", "EX.301", "Algoritmos de Exemplo (turma B)", "ALG", 3, "Prof. Gil Exemplo", [[4, "20:50", "22:30"], [6, "13:00", "14:40"]]),
    turma("t8", "EX.302", "Sistemas Operacionais Exemplo", "SOE", 3, "Profa. Helena Exemplo", [[2, "19:30", "21:10"]]),
    turma("t9", "EX.501", "Inteligência Artificial Exemplo", "IAE", 5, "Prof. Igor Exemplo", [[4, "19:00", "22:30"]]),
    turma("t10", "EX.502", "Empreendedorismo de Exemplo", "EMP", 5, "Profa. Júlia Exemplo", [[6, "09:00", "10:40"]]),
  ];
}
