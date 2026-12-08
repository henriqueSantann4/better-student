/**
 * Curso de EXEMPLO, todo inventado, para ver a aba "Caminho até a formatura"
 * no modo navegador (`pnpm dev:web`). Só é importado em desenvolvimento: não
 * entra no instalador.
 */
import type { ComponenteHistorico, FormaturaSuap, ItemMatriz } from "@better-student/shared";

// [código, nome, período, horas, pré-requisitos]
const CURSO: [string, string, number, number, string[]][] = [
  ["EX.101", "Algoritmos de Exemplo", 1, 66.7, []],
  ["EX.102", "Matemática de Exemplo", 1, 66.7, []],
  ["EX.103", "Comunicação de Exemplo", 1, 33.3, []],
  ["EX.104", "Arquitetura de Exemplo", 1, 33.3, []],
  ["EX.201", "Estruturas de Exemplo 1", 2, 66.7, ["EX.101"]],
  ["EX.202", "Orientação a Objetos de Exemplo", 2, 66.7, ["EX.101"]],
  ["EX.203", "Matemática Aplicada de Exemplo", 2, 66.7, ["EX.102"]],
  ["EX.204", "Projeto de Extensão de Exemplo 1", 2, 83.3, []],
  ["EX.301", "Estruturas de Exemplo 2", 3, 66.7, ["EX.201"]],
  ["EX.302", "Banco de Exemplo 1", 3, 66.7, []],
  ["EX.303", "Redes de Exemplo", 3, 66.7, []],
  ["EX.304", "Interação de Exemplo", 3, 33.3, []],
  ["EX.401", "Banco de Exemplo 2", 4, 66.7, ["EX.302"]],
  ["EX.402", "Web de Exemplo 1", 4, 66.7, ["EX.202"]],
  ["EX.403", "Sistemas Operacionais de Exemplo", 4, 66.7, ["EX.104"]],
  ["EX.501", "Web de Exemplo 2", 5, 66.7, ["EX.402"]],
  ["EX.502", "Engenharia de Exemplo", 5, 33.3, []],
  ["EX.503", "Estatística de Exemplo", 5, 66.7, ["EX.203"]],
  ["EX.601", "Dispositivos Móveis de Exemplo", 6, 66.7, ["EX.501"]],
  ["EX.602", "Segurança de Exemplo", 6, 66.7, ["EX.303"]],
  ["EX.701", "Ciência de Dados de Exemplo", 7, 66.7, ["EX.503"]],
  ["EX.702", "Gestão de Projetos de Exemplo", 7, 33.3, []],
  ["EX.801", "Inteligência Artificial de Exemplo", 8, 33.3, ["EX.701"]],
  ["EX.802", "Empreendedorismo de Exemplo", 8, 33.3, []],
];

export function formaturaDeExemplo(): FormaturaSuap {
  const matriz: ItemMatriz[] = [
    ...CURSO.map(([codigo, nome, periodo, cargaHoraria, prerequisitos]) => ({
      codigo,
      sigla: null,
      nome,
      periodo,
      cargaHoraria,
      optativo: false,
      prerequisitos,
      corequisitos: [],
    })),
    { codigo: "EX.901", sigla: null, nome: "Libras de Exemplo", periodo: null, cargaHoraria: 33.3, optativo: true, prerequisitos: [], corequisitos: [] },
  ];
  const linha = (codigo: string, anoPeriodo: string | null, situacao: string | null, nota: number | null): ComponenteHistorico => {
    const [, nome, periodo, cargaHoraria] = CURSO.find((c) => c[0] === codigo)!;
    return { codigo, sigla: null, nome, periodo, anoPeriodo, cargaHoraria, nota, frequencia: null, situacao, grupo: "obrigatorio" };
  };
  const historico: ComponenteHistorico[] = [
    linha("EX.101", "2026/1", "Aprovado", 9.1),
    linha("EX.102", "2026/1", "Aprovado", 7.4),
    linha("EX.103", "2026/1", "Aprovado", 8),
    linha("EX.104", "2026/1", "Reprovado", 3.5),
    linha("EX.201", "2026/2", "Cursando", null),
    linha("EX.202", "2026/2", "Cursando", null),
    linha("EX.203", "2026/2", "Cursando", null),
    linha("EX.204", "2026/2", "Cursando", null),
    ...CURSO.filter(([, , periodo]) => periodo >= 3).map(([codigo]) => linha(codigo, null, null, null)),
  ];
  return {
    historico,
    matriz,
    requisitos: {
      percentual: 0.09,
      total: { prevista: 2000, cumprida: 180, pendente: 1820 },
      itens: [
        { nome: "Disciplinas Obrigatórias", situacao: "Não-cumprido", cumprido: false, prevista: 1500, cumprida: 166.7, pendente: 1333.3, observacao: null },
        { nome: "Atividades Complementares", situacao: "Não-cumprido", cumprido: false, prevista: 150, cumprida: 13.3, pendente: 136.7, observacao: null },
        { nome: "Apresentação do TCC", situacao: "Não-cumprido", cumprido: false, prevista: 250, cumprida: 0, pendente: 250, observacao: null },
        { nome: "Exame Nacional de Desempenho dos Estudantes (ENADE)", situacao: "Não-cumprido", cumprido: false, prevista: null, cumprida: null, pendente: null, observacao: "Situação Irregular ou Sem Convocações." },
        { nome: "Colação de Grau", situacao: "Não-cumprido", cumprido: false, prevista: null, cumprida: null, pendente: null, observacao: "Aguardando realização." },
      ],
    },
  };
}
