import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { formulaDoTexto, formulaValida, notaNecessaria, type AjustesNecessaria } from "./notaNecessaria.ts";

const regras = { mediaAprovacao: 6, mediaMinimaIfa: 4 };
type Av = [sigla: string, tipo: string, descricao: string | null, nota: number | null];
const detalhe = (forma: string, ...avs: Av[]): DetalheNotasSuap =>
  ({
    etapas: [
      { numero: 1, forma, legenda: [], avaliacoes: avs.map(([sigla, tipo, descricao, nota]) => ({ sigla, tipo, descricao, nota, data: null, peso: null })) },
      { numero: null, forma: "Média Aritmética", legenda: [], avaliacoes: [] },
    ],
  }) as DetalheNotasSuap;
const calc = (d: DetalheNotasSuap | null, criterios: string | null = null, ajustes: AjustesNecessaria = {}, mediaSuap: number | null = null) =>
  notaNecessaria({ detalhe: d, criterios, mediaSuap, casadas: [], notasMoodle: [], regras, ajustes });

describe("fórmula do texto do professor", () => {
  const siglas = ["T1", "P1", "T2", "P2"];
  it("acha a fórmula no meio do texto", () => {
    assert.equal(formulaDoTexto("Critérios: ((T1+P1)+(T2+P2))/2\nOnde: P1 é a prova", siglas, siglas), "((T1+P1)+(T2+P2))/2");
  });
  it("recusa fórmula que não usa todas as avaliações, ou com siglas de fora", () => {
    assert.equal(formulaDoTexto("Nota = T1 + P1", siglas, siglas), null);
    assert.equal(formulaDoTexto("Nota = TB + AV", siglas, siglas), null);
  });
  it("valida a escrita pelo aluno", () => {
    assert.equal(formulaValida("P1*0,6 + T1*0,4", ["P1", "T1"]), true);
    assert.equal(formulaValida("P1 + X", ["P1", "T1"]), false);
    assert.equal(formulaValida("P1 +", ["P1"]), false);
  });
});

describe("quanto preciso tirar", () => {
  it("fórmula: uma prova faltando", () => {
    const r = calc(
      detalhe("Fórmula", ["P1", "Prova", "Primeira", 4], ["T1", "Trabalho", "Trab", 2], ["P2", "Prova", "Segunda", null], ["T2", "Trabalho", "Trab", 2]),
      "((T1+P1)+(T2+P2))/2",
    );
    // (2 + 4 + 2 + x) / 2 = 6
    assert.deepEqual(r.precisa.map((p) => [p.sigla, p.nota]), [["P2", 4]]);
    assert.equal(r.fonte, "texto");
    assert.equal(r.situacao, "depende");
  });

  it("soma: acha quanto vale pelo texto e diz quando é impossível", () => {
    const texto = "Haverá um Trabalho (T), no valor de 2,5 pontos. Serão 3 Provas escritas, no valor de 2,5 pontos cada.";
    const d = (n: number) => detalhe("Soma Simples", ["T", "Trabalho", "Trabalho", null], ["A1", "Prova", "Prova 1", n], ["A2", "Prova", "Prova 2", 1], ["A3", "Prova", "Prova 3", 1]);
    const r = calc(d(2), texto);
    assert.deepEqual(r.itens.map((i) => i.maxima), [2.5, 2.5, 2.5, 2.5]);
    assert.deepEqual(r.precisa.map((p) => p.nota), [2]);
    assert.equal(calc(d(1), texto).situacao, "ifa");
    assert.equal(calc(d(1), texto).melhor, 5.5);
  });

  it("0 no SUAP pode ser nota não lançada: diz quanto precisaria, sem perguntar", () => {
    const r = calc(detalhe("Soma Simples", ["T", "Trabalho", "Trabalho", 0], ["A1", "Prova", "Prova", 5.4], ["PE", "Ponto Extra", "Extra", 0]), null, {}, 5.4);
    assert.deepEqual(r.precisa, []);
    assert.deepEqual(r.seZero.map((p) => [p.sigla, p.nota]), [["T", 0.6]]);
    assert.equal(r.naoBate, false);
  });

  it("várias faltando: as outras contam 0, ou o que o aluno espera", () => {
    const d = detalhe("Soma Simples", ["A1", "Prova", "Primeira", 2.9], ["A2", "Prova", "Segunda", null], ["T", "Trabalho", "Lista", null]);
    assert.equal(calc(d).precisa.find((p) => p.sigla === "A2")!.nota, 3.1);
    assert.equal(calc(d, null, { itens: { T: { nota: 2 } } }).precisa.find((p) => p.sigla === "A2")!.nota, 1.1);
    // Sem saber quanto valem, não diz se é possível.
    assert.equal(calc(d).melhor, null);
    assert.equal(calc(d).situacao, "depende");
  });

  it("numa soma, o valor que falta é o que sobra para 10", () => {
    const d = detalhe("Soma Simples", ["A1", "Prova", "Primeira", 3], ["T", "Trabalho", "Lista", null]);
    assert.equal(calc(d, null, { itens: { A1: { maxima: 7 } } }).itens[1]!.maxima, 3);
  });

  it("sem avaliações no SUAP: só com o que o aluno escreve", () => {
    const d = detalhe("Média Aritmética", ["A1", "Prova", null, null]);
    assert.equal(calc(d).estado, "sem_avaliacoes");
    const r = calc(d, null, {
      escritos: [{ id: "1", nome: "Trabalhos", nota: 2.5, maxima: 3 }, { id: "2", nome: "Prova", nota: null, maxima: 7 }],
    });
    assert.deepEqual(r.precisa.map((p) => [p.nome, p.nota]), [["Prova", 3.5]]);
  });

  it("fórmula desconhecida não é chutada; a conta que não bate com o SUAP avisa", () => {
    const d = detalhe("Fórmula", ["P1", "Prova", "Prova", 7], ["T1", "Trabalho", "Trab", 9.5]);
    assert.equal(calc(d, "texto sem fórmula").estado, "sem_formula");
    assert.equal(calc(d, null, { formula: "P1*0,6+T1*0,4" }, 7.8).naoBate, true);
    assert.equal(calc(d, null, { formula: "P1*0,7+T1*0,3" }, 7.8).naoBate, false);
  });
});
