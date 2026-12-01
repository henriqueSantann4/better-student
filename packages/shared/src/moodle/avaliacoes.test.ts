import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bancoEmMemoria } from "../banco/memoria.ts";
import type { DetalheNotasSuap } from "../importacao/detalheNotasSuap.ts";
import { casarNotasMoodle, escolherNotaMoodle, lerEscolhasMoodle, numeroDe, tipoDe } from "./avaliacoes.ts";
import type { NotaMoodle } from "./moodle.ts";

// Parecido com um caso real (anônimo): critério ((T1+P1)+(T2+P2))/2, prova valendo 7.
const detalhe: DetalheNotasSuap = {
  etapas: [
    {
      numero: 1,
      forma: "Fórmula",
      legenda: [],
      avaliacoes: [
        { sigla: "P1", tipo: "Prova", descricao: "Avaliação Bimestral", data: "2026-09-23", peso: null, nota: 5 },
        { sigla: "T1", tipo: "Trabalho", descricao: "Nota de Trabalho", data: "2026-09-23", peso: null, nota: 2.9 },
        { sigla: "P2", tipo: "Prova", descricao: "Segunda avaliação", data: "2026-11-18", peso: null, nota: null },
        { sigla: "T2", tipo: "Trabalho", descricao: "Segunda nota de trabalho", data: "2026-11-18", peso: null, nota: null },
      ],
    },
  ],
} as DetalheNotasSuap;

let proximoId = 1;
const nota = (nome: string, valor: number | null, maxima: number | null, corrigidaEm: string | null): NotaMoodle => ({
  id: proximoId++, nome, modulo: "quiz", nota: valor, maxima, corrigidaEm, url: null,
});

const notas = [
  nota("SÁBADO LETIVO - 29/08/26", 9, 10, "2026-09-02T14:00:00Z"),
  nota("EXERCÍCIOS DE FIXAÇÃO", 10, 10, "2026-09-28T17:00:00Z"),
  nota("ATIVIDADE AVALIATIVA 1 - 2026", 4.95, 7, "2026-09-28T12:00:00Z"),
  nota("LISTA DE EXERCÍCIOS", null, 100, null),
  nota("SEGUNDA ATIVIDADE AVALIATIVA", 5.74, 7, "2026-11-25T11:00:00Z"),
];

describe("pistas", () => {
  it("número da avaliação, sem confundir com datas e anos", () => {
    assert.equal(numeroDe("SEGUNDA ATIVIDADE AVALIATIVA"), 2);
    assert.equal(numeroDe("ATIVIDADE AVALIATIVA 1 - 2026"), 1);
    assert.equal(numeroDe("P2"), 2);
    assert.equal(numeroDe("2ª Prova"), 2);
    assert.equal(numeroDe("SÁBADO LETIVO - 29/08/26"), null);
  });

  it("prova ou trabalho pelo nome", () => {
    assert.equal(tipoDe("ATIVIDADE AVALIATIVA 1"), "prova");
    assert.equal(tipoDe("Lista de exercícios"), "trabalho");
    assert.equal(tipoDe("EXERCÍCIOS DE FIXAÇÃO"), null);
  });
});

describe("notas do Moodle nas avaliações do SUAP", () => {
  it("acha a P2 com certeza, aprendendo com a P1 que já bateu (5 no SUAP, 4,95 no Moodle)", () => {
    const casadas = casarNotasMoodle(detalhe, notas);
    assert.equal(casadas.length, 1);
    assert.equal(casadas[0]!.sigla, "P2");
    assert.equal(casadas[0]!.nota, 5.74);
    assert.equal(casadas[0]!.confianca, "alta");
  });

  it("sem o par confirmado, fica como sugestão a confirmar", () => {
    const semP1 = structuredClone(detalhe);
    semP1.etapas[0]!.avaliacoes[0]!.nota = null;
    const casadas = casarNotasMoodle(semP1, notas.filter((n) => !n.nome.startsWith("ATIVIDADE AVALIATIVA 1")));
    assert.deepEqual(casadas.map((c) => [c.sigla, c.confianca]), [["P2", "media"]]);
  });

  it("quando o SUAP lança a nota, o casamento some (vale a do SUAP)", () => {
    const lancada = structuredClone(detalhe);
    lancada.etapas[0]!.avaliacoes[2]!.nota = 5.7;
    assert.deepEqual(casarNotasMoodle(lancada, notas), []);
  });

  it("a escolha do aluno vence: recusar some, escolher outra avaliação vale", () => {
    const id = String(notas[4]!.id);
    assert.deepEqual(casarNotasMoodle(detalhe, notas, { [id]: null }), []);
    const outra = casarNotasMoodle(detalhe, notas, { [id]: "1:T2" });
    assert.deepEqual(outra.map((c) => [c.sigla, c.confianca]), [["T2", "aluno"]]);
  });

  it("guarda as escolhas por disciplina", async () => {
    const banco = bancoEmMemoria();
    await escolherNotaMoodle(banco, "d1", 7, "1:P2");
    await escolherNotaMoodle(banco, "d1", 8, null);
    await escolherNotaMoodle(banco, "d1", 7, undefined);
    assert.deepEqual(await lerEscolhasMoodle(banco), { d1: { "8": null } });
  });
});
