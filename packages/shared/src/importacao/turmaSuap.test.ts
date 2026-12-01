import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lerTurmaSuap } from "./turmaSuap.ts";

const fixture = readFileSync(new URL("./fixtures/turma-virtual-dados.html", import.meta.url), "utf8");

describe("dados gerais da Turma Virtual", () => {
  it("lê as datas do período e junta as aulas seguidas num encontro", () => {
    const turma = lerTurmaSuap(fixture, "123456");
    assert.equal(turma.inicio, "2025-02-04");
    assert.equal(turma.fim, "2025-06-30");
    assert.equal(turma.encontros.length, 1);
    const [e] = turma.encontros;
    assert.equal(e!.codigo, "XYZCAL1");
    assert.equal(e!.diaSemana, 3);
    assert.equal(e!.inicio, "07:00");
    assert.equal(e!.fim, "08:40");
    assert.equal(e!.quantidadeAulas, 2);
    assert.equal(e!.diario, "123456");
  });

  it("página sem quadro nem calendário não quebra", () => {
    assert.deepEqual(lerTurmaSuap("<p>nada</p>"), { inicio: null, fim: null, encontros: [] });
  });
});
