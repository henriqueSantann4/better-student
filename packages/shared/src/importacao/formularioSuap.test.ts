import assert from "node:assert/strict";
import { test } from "node:test";
import { formatarDataDigitada, lerFormularioSuap, valoresIniciais } from "./formularioSuap.ts";

test("põe as barras na data enquanto o aluno digita", () => {
  let valor = "";
  const passos = [..."18122026"].map((d) => (valor = formatarDataDigitada(valor + d)));
  assert.deepEqual(passos, ["1", "18", "18/1", "18/12", "18/12/2", "18/12/20", "18/12/202", "18/12/2026"]);
  assert.equal(formatarDataDigitada("18/12/20269"), "18/12/2026");
});

test("dá para apagar a data até o fim", () => {
  let valor = "18/12/2026";
  for (let i = 0; i < 10 && valor; i++) valor = formatarDataDigitada(valor.slice(0, -1));
  assert.equal(valor, "");
});

test("aceita barra digitada e data colada", () => {
  let valor = "";
  for (const c of "5/3/2026") valor = formatarDataDigitada(valor + c);
  assert.equal(valor, "05/03/2026");
  assert.equal(formatarDataDigitada("2026-12-18"), "18/12/2026");
});

test("campo de texto chamado Data vira campo de data", () => {
  const f = lerFormularioSuap({
    campos: [
      { tipo: "texto", nome: "data_relatorio", rotulo: "Data do Relatório", inicial: "2026-12-18" },
      { tipo: "texto", nome: "outro", rotulo: "Descrição de Outro Motivo" },
    ],
  });
  assert.ok(f);
  assert.deepEqual(f.campos.map((c) => c.tipo), ["data", "texto"]);
  assert.equal(valoresIniciais(f).data_relatorio, "18/12/2026");
});
