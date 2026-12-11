/**
 * Perfil de EXEMPLO, inventado, para ver a tela Perfil no modo navegador
 * (`pnpm dev:web`). Só é importado em desenvolvimento: não entra no instalador.
 */
import type { PerfilSuap } from "@better-student/shared";

export function perfilDeExemplo(): PerfilSuap {
  return {
    nome: "Maria da Silva Teste",
    matricula: "XX0000000",
    situacao: "Matriculado",
    curso: "Bacharelado em Sistemas de Informação",
    ingresso: "2025.2",
    periodo: 3,
    totalPeriodos: 8,
    turno: "Noturno",
    formaIngresso: "Ampla Concorrência (Geral)",
    previsaoConclusao: 2029,
  };
}
