import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Disciplina } from "../tipos.ts";
import { mensagemDaMateria, professoresDe } from "./materia.ts";

// Nomes inventados.
const d = { nome: "Cálculo Exemplo", sigla: "CEX", professor: "Ana Teste, Rui Modelo", suap: { codigo: "VTP.123" } } as unknown as Disciplina;

describe("matéria", () => {
  it("separa os professores", () => {
    assert.deepEqual(professoresDe(d), ["Ana Teste", "Rui Modelo"]);
    assert.deepEqual(professoresDe({ professor: null }), []);
  });

  it("mensagem do professor ou com a matéria no assunto", () => {
    assert.equal(mensagemDaMateria({ remetente: "ANA TESTE", assunto: "Aviso" }, d), true);
    assert.equal(mensagemDaMateria({ remetente: "Secretaria", assunto: "Prova de calculo exemplo remarcada" }, d), true);
    assert.equal(mensagemDaMateria({ remetente: "Secretaria", assunto: "[CEX] lista 2" }, d), true);
    assert.equal(mensagemDaMateria({ remetente: "Secretaria", assunto: "Rematrícula aberta" }, d), false);
    // Sigla só vale como palavra inteira.
    assert.equal(mensagemDaMateria({ remetente: "Secretaria", assunto: "Inscrições CEXTRA" }, d), false);
  });
});
