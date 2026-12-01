import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bancoEmMemoria } from "../banco/memoria.ts";
import type { Disciplina } from "../tipos.ts";
import { gravarAjustesIra, iraPonderado, itensDoIra, lerAjustesIra } from "./ira.ts";

const disciplina = (id: string, totalAulas: number, mfd: number | null, media: number | null = mfd) =>
  ({ id, nome: id, totalAulas, suap: { mfd, media, etapas: [], detalhe: null } }) as unknown as Disciplina;

describe("I.R.A. parcial", () => {
  it("pondera pelo número de aulas, como o SUAP", () => {
    // Média simples seria 8,5; com peso, a de 80 aulas conta o dobro.
    const itens = itensDoIra([disciplina("a", 80, 10), disciplina("b", 40, 7)]);
    assert.equal(iraPonderado(itens), 9);
  });

  it("por padrão entra só quem tem nota; a média até agora vale enquanto não há a final", () => {
    const itens = itensDoIra([disciplina("a", 80, null, 6), disciplina("b", 40, null, null)]);
    assert.deepEqual(itens.map((i) => [i.nota, i.incluida]), [[6, true], [null, false]]);
    assert.equal(iraPonderado(itens), 6);
    assert.equal(iraPonderado(itensDoIra([disciplina("b", 40, null, null)])), null);
  });

  it("o aluno tira matérias e corrige notas, sem mexer no que veio do SUAP", () => {
    const lista = [disciplina("a", 80, 5), disciplina("b", 80, 8), disciplina("c", 40, null)];
    const itens = itensDoIra(lista, { a: { nota: 7 }, b: { incluida: false }, c: { nota: 9, incluida: true } });
    assert.deepEqual(itens.map((i) => [i.nota, i.incluida, i.ajustada]), [[7, true, true], [8, false, true], [9, true, true]]);
    assert.equal(itens[0]!.notaSuap, 5);
    // (7·80 + 9·40) / 120
    assert.equal(iraPonderado(itens), 7.67);
  });

  it("guarda os ajustes por semestre", async () => {
    const banco = bancoEmMemoria();
    await gravarAjustesIra(banco, "s1", { a: { nota: 7 } });
    await gravarAjustesIra(banco, "s2", { b: { incluida: false } });
    assert.deepEqual(await lerAjustesIra(banco, "s1"), { a: { nota: 7 } });
    assert.deepEqual(await lerAjustesIra(banco, "s3"), {});
  });
});
