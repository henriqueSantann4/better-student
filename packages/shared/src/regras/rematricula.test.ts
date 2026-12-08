import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { encontrosChocam, escolhaValida, impedimentos, type TurmaOferecida } from "./rematricula.ts";

// Matérias inventadas.
function turma(id: string, codigo: string, horarios: [number, string, string][]): TurmaOferecida {
  return {
    id,
    codigo,
    nome: `Matéria ${codigo}`,
    sigla: null,
    professor: null,
    periodo: null,
    horarios: horarios.map(([diaSemana, inicio, fim]) => ({ diaSemana: diaSemana as 1, inicio, fim })),
  };
}

const a = turma("a", "A1", [[1, "19:00", "20:40"]]);
const b = turma("b", "B1", [[1, "20:00", "22:30"]]); // choca com a na segunda
const c = turma("c", "C1", [[1, "20:40", "22:30"]]); // encosta em a: não choca
const a2 = turma("a2", "A1", [[3, "19:00", "20:40"]]); // outra turma da mesma matéria de a

describe("rematrícula", () => {
  it("choque só com sobreposição no mesmo dia", () => {
    assert.equal(encontrosChocam(a.horarios[0]!, b.horarios[0]!), true);
    assert.equal(encontrosChocam(a.horarios[0]!, c.horarios[0]!), false);
    assert.equal(encontrosChocam(a.horarios[0]!, { ...b.horarios[0]!, diaSemana: 2 }), false);
  });

  it("bloqueia o que choca com a escolhida e a outra turma da mesma matéria", () => {
    const mapa = impedimentos([a, b, c, a2], new Set(["a"]));
    assert.equal(mapa.get("b")?.motivo, "horario");
    assert.equal(mapa.get("b")?.por.id, "a");
    assert.equal(mapa.get("a2")?.motivo, "mesmaMateria");
    assert.equal(mapa.has("c"), false);
    assert.equal(mapa.has("a"), false);
  });

  it("desmarcar libera de novo", () => {
    assert.equal(impedimentos([a, b, c, a2], new Set()).size, 0);
  });

  it("escolha guardada perde o que sumiu ou passou a chocar", () => {
    assert.deepEqual(escolhaValida([a, b, c], ["a", "sumiu", "b", "c"]), ["a", "c"]);
  });
});
