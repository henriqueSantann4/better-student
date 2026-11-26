import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { lerAulasMinistradas } from "./aulasSuap.ts";

const fixture = readFileSync(new URL("./fixtures/aulas-ministradas.html", import.meta.url), "utf8");

describe("Aulas Ministradas da Turma Virtual", () => {
  it("lê cada dia com aulas, faltas, abono e se ainda vai acontecer", () => {
    const aulas = lerAulasMinistradas(fixture);
    assert.equal(aulas.length, 6);
    assert.deepEqual(aulas[0], { data: "2026-11-05", etapa: 1, aulas: 2, faltas: 0, abonada: false, prevista: false });
    assert.deepEqual(aulas.find((a) => a.data === "2026-11-12"), { data: "2026-11-12", etapa: 1, aulas: 4, faltas: 2, abonada: true, prevista: false });
    assert.deepEqual(aulas.filter((a) => a.prevista).map((a) => a.data), ["2026-12-03", "2026-12-10"]);
  });

  it("sem a tabela, devolve lista vazia", () => {
    assert.deepEqual(lerAulasMinistradas("<p>nada</p>"), []);
  });

  it("lê as páginas salvas de verdade, se existirem (amostras privadas)", { skip: amostras().length === 0 }, () => {
    for (const html of amostras()) {
      const aulas = lerAulasMinistradas(html.slice(html.indexOf("<h3>Aulas Ministradas</h3>")));
      assert.ok(aulas.length > 5);
      assert.ok(aulas.every((a) => a.aulas > 0));
    }
  });
});

function amostras(): string[] {
  const pasta = new URL("../../../../amostras-privadas/", import.meta.url);
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => n.startsWith("Turma Virtual") && n.endsWith(".html"))
    .map((n) => readFileSync(new URL(encodeURIComponent(n), pasta), "utf8"))
    .filter((html) => html.includes("<h3>Aulas Ministradas</h3>"));
}
