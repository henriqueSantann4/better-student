import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { iraDoPeriodo, lerRendimentoSuap } from "./rendimentoSuap.ts";

const fixture = readFileSync(new URL("./fixtures/rendimento-suap.html", import.meta.url), "utf8");

describe("I.R.A. do SUAP", () => {
  it("lê o geral e o de cada período, com frequência e situação", () => {
    const r = lerRendimentoSuap(fixture);
    assert.equal(r.geral, 8.72);
    assert.deepEqual(r.periodos, [
      { ano: 2026, periodo: 2, ira: null, frequencia: 0.925, situacao: "Matriculado" },
      { ano: 2026, periodo: 1, ira: 8.72, frequencia: 0.96, situacao: "Período Fechado" },
    ]);
    assert.equal(iraDoPeriodo(r, "2026.1"), 8.72);
    assert.equal(iraDoPeriodo(r, "2026.2"), null);
  });

  it("sem as colunas extras (opção desligada), lê os períodos sem I.R.A.", () => {
    const r = lerRendimentoSuap(
      "<table><thead><tr><th>Ano/Período Letivo</th><th>Situação no Período</th></tr></thead>" +
        "<tbody><tr><td>2026/1</td><td>Período Fechado</td></tr></tbody></table>",
    );
    assert.deepEqual(r, { geral: null, periodos: [{ ano: 2026, periodo: 1, ira: null, frequencia: null, situacao: "Período Fechado" }] });
  });

  it("lê a página salva de verdade, se existir (amostra privada)", { skip: !existsSync(amostra()) }, () => {
    const r = lerRendimentoSuap(readFileSync(amostra(), "utf8"));
    assert.ok(r.geral !== null && r.geral > 0);
    assert.ok(r.periodos.length > 0);
  });
});

/** A aba de dados do aluno salva em amostras-privadas/ (fora do git), se existir. */
function amostra(): URL {
  return new URL("../../../../amostras-privadas/locais-aula.html", import.meta.url);
}
