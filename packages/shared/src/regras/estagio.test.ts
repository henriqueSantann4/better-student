import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lerEstagiosSuap } from "../importacao/estagioSuap.ts";
import { relatoriosPendentes } from "./estagio.ts";
import { avisosDoMomento } from "./avisos.ts";
import type { Semestre } from "../tipos.ts";

const fixture = readFileSync(new URL("../importacao/fixtures/estagios-suap.json", import.meta.url), "utf8");

test("acha o relatório pendente pelo selo do SUAP", () => {
  const pendentes = relatoriosPendentes(lerEstagiosSuap(fixture));
  assert.equal(pendentes.length, 1);
  assert.equal(pendentes[0]!.estagioId, "12345");
  assert.match(pendentes[0]!.periodo, /^De 1 de Agosto/);
});

test("sem estágio, estágio em dia ou cancelado, nada pendente", () => {
  assert.deepEqual(relatoriosPendentes([]), []);
  const emDia = lerEstagiosSuap(fixture.replace("Relatório pendente", "Relatório entregue"));
  assert.deepEqual(relatoriosPendentes(emDia), []);
  const [cancelado] = lerEstagiosSuap(fixture);
  cancelado!.cabecalho = [{ rotulo: "Situação:", valor: [{ texto: "Cancelado" }] }];
  assert.deepEqual(relatoriosPendentes([cancelado!]), []);
});

test("o aviso do relatório só aparece para quem tem estágio pendente", () => {
  const semestre = { id: "s", inicio: "2026-08-01", fim: "2026-12-20", regras: {} } as unknown as Semestre;
  const base = { semestre, disciplinas: [], horarios: [], faltas: [], eventos: [], tarefas: [] };
  const agora = new Date("2026-12-17T12:00:00");
  assert.equal(avisosDoMomento(base, agora).some((a) => a.motivo === "relatorioEstagio"), false);
  const avisos = avisosDoMomento({ ...base, estagios: lerEstagiosSuap(fixture) }, agora);
  const aviso = avisos.find((a) => a.motivo === "relatorioEstagio");
  assert.equal(aviso?.destino, "estagio");
  assert.equal(aviso?.quantidade, 1);
});
