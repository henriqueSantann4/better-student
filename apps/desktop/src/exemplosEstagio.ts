/**
 * Estágio de EXEMPLO, inventado, para ver a aba Estágio no modo navegador
 * (`pnpm dev:web`). Só é importado em desenvolvimento: não entra no instalador.
 */
import { lerEstagiosSuap, lerFormularioSuap, type EstagiosGuardados, type FormularioSuap } from "@better-student/shared";
import fixture from "../../../packages/shared/src/importacao/fixtures/estagios-suap.json?raw";

export function estagiosDeExemplo(): EstagiosGuardados {
  const estagios = lerEstagiosSuap(fixture);
  // Algumas sub-abas preenchidas, para ver tabela, lista e campos.
  const [e] = estagios;
  if (e) {
    e.abas[0]!.caixas = [
      {
        titulo: "Dados do Estágio",
        pecas: [
          {
            tipo: "campos",
            campos: [
              { rotulo: "Tipo", valor: [{ texto: "Não obrigatório" }] },
              { rotulo: "Carga horária semanal", valor: [{ texto: "30 horas" }] },
              { rotulo: "Supervisor", valor: [{ texto: "Supervisor de Exemplo" }] },
              { rotulo: "Bolsa", valor: [{ texto: "R$ 1.000,00" }] },
            ],
          },
        ],
      },
    ];
    e.abas[1]!.caixas = [
      {
        titulo: "Documentos",
        pecas: [
          {
            tipo: "tabela",
            colunas: ["Documento", "Data", "Situação"],
            linhas: [
              [{ texto: "Termo de compromisso", caminho: "/exemplo/termo/" }, { texto: "01/08/2026" }, { texto: "", etiquetas: [{ texto: "Entregue", nivel: "ok" }] }],
              [{ texto: "Plano de atividades" }, { texto: "01/08/2026" }, { texto: "", etiquetas: [{ texto: "Pendente", nivel: "atencao" }] }],
            ],
          },
        ],
      },
    ];
  }
  return { atualizadoEm: new Date().toISOString(), estagios };
}

export function formularioDeExemplo(): FormularioSuap {
  return lerFormularioSuap({
    titulo: "Registrar Relatório (exemplo)",
    avisos: ["Formulário inventado: no app, os campos vêm do SUAP."],
    campos: [
      { tipo: "secao", titulo: "Atividades" },
      { tipo: "area", nome: "atividades", rotulo: "Atividades desenvolvidas", obrigatorio: true },
      { tipo: "lista", nome: "relacao", rotulo: "As atividades têm relação com o curso?", obrigatorio: true, opcoes: [{ valor: "1", texto: "Sim" }, { valor: "0", texto: "Não" }] },
      { tipo: "opcoes", nome: "avaliacao", rotulo: "Como você avalia o estágio?", obrigatorio: true, opcoes: [{ valor: "3", texto: "Ótimo" }, { valor: "2", texto: "Bom" }, { valor: "1", texto: "Regular" }] },
      { tipo: "marcarVarios", nome: "aprendizados", rotulo: "O que você aprendeu", opcoes: [{ valor: "a", texto: "Trabalho em equipe" }, { valor: "b", texto: "Programação" }] },
      { tipo: "data", nome: "data", rotulo: "Data", obrigatorio: false },
      { tipo: "arquivo", nome: "arquivo", rotulo: "Relatório assinado", obrigatorio: true, aceita: ".pdf", ajuda: "PDF de até 5 MB" },
      { tipo: "marcar", nome: "declaro", rotulo: "Declaro que as informações são verdadeiras", obrigatorio: true },
    ],
  })!;
}
