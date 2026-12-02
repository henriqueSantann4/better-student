import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { formulaDoTexto, formulaValida, mediaSimulada, notasParaMedia, prepararSimulacao, type AjustesNecessaria } from "./notaNecessaria.ts";

type Av = [sigla: string, tipo: string, descricao: string | null, nota: number | null];
const detalhe = (forma: string, ...avs: Av[]): DetalheNotasSuap =>
  ({
    etapas: [
      { numero: 1, forma, legenda: [], avaliacoes: avs.map(([sigla, tipo, descricao, nota]) => ({ sigla, tipo, descricao, nota, data: null, peso: null })) },
      { numero: null, forma: "Média Aritmética", legenda: [], avaliacoes: [] },
    ],
  }) as DetalheNotasSuap;
const sim = (d: DetalheNotasSuap | null, criterios: string | null = null, ajustes: AjustesNecessaria = {}, mediaSuap: number | null = null) =>
  prepararSimulacao({ detalhe: d, criterios, mediaSuap, casadas: [], notasMoodle: [], ajustes });
const para = (s: ReturnType<typeof sim>, desejada: number, notas = {}, mantidas: string[] = []) =>
  notasParaMedia(s.formula!, s.itens, notas, new Set(mantidas), desejada);

describe("fórmula", () => {
  const siglas = ["T1", "P1", "T2", "P2"];
  it("acha no meio do texto do professor", () => {
    assert.equal(formulaDoTexto("Critérios: ((T1+P1)+(T2+P2))/2\nOnde: P1 é a prova", siglas, siglas), "((T1+P1)+(T2+P2))/2");
  });
  it("recusa a que não usa todas as avaliações, ou usa siglas de fora", () => {
    assert.equal(formulaDoTexto("Nota = T1 + P1", siglas, siglas), null);
    assert.equal(formulaDoTexto("Nota = TB + AV", siglas, siglas), null);
  });
  it("valida a escrita pelo aluno", () => {
    assert.equal(formulaValida("P1*0,6 + T1*0,4", ["P1", "T1"]), true);
    assert.equal(formulaValida("P1 + X", ["P1", "T1"]), false);
    assert.equal(formulaValida("P1 +", ["P1"]), false);
  });
});

describe("simulador da média", () => {
  // Três provas fechadas e o trabalho com 0 (pode não ter sido lançado).
  const texto = "Haverá um Trabalho (T), no valor de 2,5 pontos. Serão 3 Provas escritas, no valor de 2,5 pontos cada.";
  const soma = sim(
    detalhe("Soma Simples", ["T", "Trabalho", "Trabalho", 0], ["A1", "Prova", "Prova 1", 1.5], ["A2", "Prova", "Prova 2", 1.5], ["A3", "Prova", "Prova 3", 2], ["RP", "Ponto Extra", "Substitutiva", 0]),
    texto,
  );

  it("fecha só as notas do SUAP; o 0 continua aberto", () => {
    assert.deepEqual(soma.itens.map((i) => [i.sigla, i.fechada, i.maxima]), [
      ["T", false, 2.5], ["A1", true, 2.5], ["A2", true, 2.5], ["A3", true, 2.5], ["RP", false, null],
    ]);
  });

  it("a nota muda a média; a fechada não obedece", () => {
    assert.equal(mediaSimulada(soma.formula!, soma.itens, { T: 2 }), 7);
    assert.equal(mediaSimulada(soma.formula!, soma.itens, { A1: 2.5 }), 5);
  });

  it("a média desejada diz a nota, sem contar com o ponto extra", () => {
    assert.deepEqual(para(soma, 6), { notas: { T: 1 }, alcanca: true });
    assert.deepEqual(para(soma, 9), { notas: { T: 2.5 }, alcanca: false });
  });

  it("fórmula quebrada: ((T1+P1)+(T2+P2))/2", () => {
    const s = sim(
      detalhe("Fórmula", ["P1", "Prova", "Primeira", 4], ["T1", "Trabalho", "Trab", 2], ["P2", "Prova", "Segunda", null], ["T2", "Trabalho", "Trab", 2]),
      "((T1+P1)+(T2+P2))/2",
    );
    assert.equal(s.fonte, "texto");
    assert.deepEqual(para(s, 6), { notas: { P2: 4 }, alcanca: true });
    assert.equal(mediaSimulada(s.formula!, s.itens, { P2: 7 }), 7.5);
  });

  it("várias abertas: divide pelo que valem, e respeita a que o aluno manteve", () => {
    const s = sim(detalhe("Soma Simples", ["A1", "Prova", "Primeira", 3], ["A2", "Prova", "Segunda", null], ["T", "Trabalho", "Lista", null]), null, {
      itens: { A2: { maxima: 4 }, T: { maxima: 2 } },
    });
    assert.deepEqual(para(s, 6), { notas: { A2: 2, T: 1 }, alcanca: true });
    assert.deepEqual(para(s, 6, { T: 2 }, ["T"]), { notas: { T: 2, A2: 1 }, alcanca: true });
    assert.equal(para(s, 6, {}, ["A2", "T"]), null);
  });

  it("a média calculada nunca fica abaixo da desejada por causa do arredondamento", () => {
    const s = sim(detalhe("Média Aritmética", ["A", "Prova", "a", 5], ["B", "Prova", "b", null], ["C", "Prova", "c", null]));
    for (const m of [4.1, 5.55, 6, 6.37]) assert.ok(mediaSimulada(s.formula!, s.itens, para(s, m)!.notas)! >= m - 1e-9);
  });

  it("o aluno troca a conta, e a do app continua guardada para voltar", () => {
    const s = sim(detalhe("Soma Simples", ["A1", "Prova", "Primeira", 8], ["T", "Trabalho", "Lista", null]), null, { formula: "A1*0,6 + T*0,4" });
    assert.equal(s.fonte, "aluno");
    assert.equal(s.formulaDoApp, "A1 + T");
    assert.deepEqual(para(s, 6), { notas: { T: 3 }, alcanca: true });
  });

  it("sem avaliações no SUAP: as linhas são as do aluno", () => {
    const d = detalhe("Média Aritmética", ["A1", "Prova", null, null]);
    assert.deepEqual([sim(d).aMao, sim(d).formula], [true, null]);
    const s = sim(d, null, { escritos: [{ id: "1", nome: "Trabalhos", nota: 2.5, maxima: 3 }, { id: "2", nome: "Prova", nota: null, maxima: 7 }] });
    assert.deepEqual(para(s, 6, {}, ["N1"]), { notas: { N2: 3.5 }, alcanca: true });
  });

  it("fórmula desconhecida não é chutada; a que não bate com o SUAP avisa", () => {
    const d = detalhe("Fórmula", ["P1", "Prova", "Prova", 7], ["T1", "Trabalho", "Trab", 9.5]);
    assert.equal(sim(d, "texto sem fórmula").formula, null);
    assert.equal(sim(d, null, { formula: "P1*0,6+T1*0,4" }, 7.8).naoBate, true);
    assert.equal(sim(d, null, { formula: "P1*0,7+T1*0,3" }, 7.8).naoBate, false);
  });
});
