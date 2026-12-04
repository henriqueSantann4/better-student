import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Disciplina } from "../tipos.ts";
import { mediaAtual, notaDaEtapa } from "./notaAtual.ts";

// Notas inventadas: o boletim ainda sem o trabalho, o "Detalhar" já com ele.
const av = (sigla: string, tipo: string, descricao: string, nota: number | null) => ({ sigla, tipo, descricao, data: null, peso: null, nota });
const disciplina = (etapa: number | null, avaliacoes: ReturnType<typeof av>[], forma = "Soma Simples", mfd: number | null = null) =>
  ({
    suap: {
      etapas: [{ numero: 1, nota: etapa, faltas: 0 }],
      media: etapa,
      mfd,
      detalhe: { etapas: [{ numero: 1, forma, legenda: [], avaliacoes }] },
    },
  }) as unknown as Disciplina;

describe("nota de agora", () => {
  const atrasada = disciplina(4, [av("T", "Trabalho", "Trabalho", 2), av("P1", "Prova", "Prova 1", 1.5), av("P2", "Prova", "Prova 2", 2.5), av("RP", "Ponto Extra", "Substitutiva", 0)]);

  it("boletim atrasado: vale a soma das avaliações lançadas, marcada como adiantada", () => {
    assert.deepEqual(notaDaEtapa(atrasada, 1), { valor: 6, adiantada: true, doSuap: 4 });
    assert.deepEqual(mediaAtual(atrasada), { valor: 6, adiantada: true, doSuap: 4 });
  });

  it("boletim em dia, arredondamento ou conta desconhecida: vale o SUAP", () => {
    assert.deepEqual(notaDaEtapa(disciplina(6, [av("P1", "Prova", "", 3.02), av("P2", "Prova", "", 2.99)]), 1), { valor: 6, adiantada: false, doSuap: 6 });
    assert.deepEqual(notaDaEtapa(disciplina(4, [av("P1", "Prova", "", 9)], "Fórmula"), 1)?.adiantada, false);
  });

  it("substitutiva ou ponto extra lançados: o app não refaz a conta", () => {
    const comExtra = disciplina(4, [av("P1", "Prova", "", 4), av("RP", "Ponto Extra", "Substitutiva da Pior Nota", 3)]);
    assert.deepEqual(notaDaEtapa(comExtra, 1), { valor: 4, adiantada: false, doSuap: 4 });
  });

  it("com média final, ela vence", () => {
    const fechada = disciplina(4, [av("P1", "Prova", "", 9)], "Soma Simples", 7);
    assert.deepEqual(mediaAtual(fechada), { valor: 7, adiantada: false, doSuap: 7 });
  });

  it("sem nota no boletim, a etapa ainda não fechou: nada a mostrar", () => {
    assert.equal(notaDaEtapa(disciplina(null, [av("P1", "Prova", "", 3)]), 1), null);
  });
});
