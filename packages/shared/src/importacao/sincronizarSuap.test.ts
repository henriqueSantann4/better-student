import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { bancoEmMemoria } from "../banco/memoria.ts";
import { semestres } from "../banco/semestres.ts";
import { disciplinas } from "../banco/disciplinas.ts";
import { tarefas } from "../banco/tarefas.ts";
import type { Disciplina } from "../tipos.ts";
import { lerBoletimSuap } from "./boletimSuap.ts";
import { lerDetalheNotasSuap } from "./detalheNotasSuap.ts";
import {
  codigoDoPeriodo,
  notasNovas,
  precisaBuscaCompleta,
  semestreEncerrado,
  sincronizarAnterior,
  sincronizarSuap,
  SEM_EXTRAS,
} from "./sincronizarSuap.ts";
import { lerTurmaSuap } from "./turmaSuap.ts";

const fixture = (nome: string) => readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8");
const boletim = lerBoletimSuap(fixture("boletim-suap.html"));
const detalhe = lerDetalheNotasSuap(fixture("detalhe-notas-suap.html"));

const comSuap = (id: string, suap: Partial<NonNullable<Disciplina["suap"]>> | null) =>
  ({ id, suap: suap && { etapas: [], detalhe: null, ...suap } }) as Disciplina;

describe("notas novas do SUAP", () => {
  it("na primeira importação nada é novidade", () => {
    assert.deepEqual(notasNovas([comSuap("a", null)], [comSuap("a", { etapas: [{ numero: 1, nota: 7, faltas: 0 }] })]), []);
  });

  it("pelo boletim: etapa que ganhou ou mudou de nota", () => {
    const antes = [comSuap("a", { etapas: [{ numero: 1, nota: null, faltas: 0 }] })];
    const depois = [comSuap("a", { etapas: [{ numero: 1, nota: 6.5, faltas: 0 }] })];
    assert.deepEqual(notasNovas(antes, depois), [{ disciplinaId: "a", descricao: "Etapa 1", nota: 6.5 }]);
  });

  it("pelo Detalhar: avaliação que ganhou nota", () => {
    const semA3 = structuredClone(detalhe);
    const comA3 = structuredClone(detalhe);
    comA3.etapas[0]!.avaliacoes.find((a) => a.sigla === "A3")!.nota = 3;
    assert.deepEqual(notasNovas([comSuap("a", { detalhe: semA3 })], [comSuap("a", { detalhe: comA3 })]), [
      { disciplinaId: "a", descricao: "Prova 3", nota: 3 },
    ]);
  });
});

describe("sincronizar com o SUAP", () => {
  it("cria as disciplinas, grava o detalhamento e põe as provas com data na Agenda", async () => {
    const banco = bancoEmMemoria();
    const semestre = await semestres.criar(banco, { nome: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" });
    const diario = boletim.disciplinas[0]!.diario!;
    const r = await sincronizarSuap(banco, semestre, boletim, { ...SEM_EXTRAS, detalhes: [{ diario, detalhe }] });
    assert.equal(r.importacao.criadas + r.importacao.atualizadas, boletim.disciplinas.length);
    assert.deepEqual(r.notasNovas, []);
    const lista = await disciplinas.listar(banco, semestre.id);
    assert.ok(lista.some((d) => d.suap?.detalhe));
    // A fixture tem a Prova 1 em 10/08/2026: já passou, entra concluída.
    const [prova] = await tarefas.listar(banco);
    assert.equal(prova?.titulo, "Prova 1");
    assert.ok(prova?.concluidaEm);
  });
});

describe("critérios de avaliação e busca completa", () => {
  it("grava o texto do SUAP pelo diário; a versão do aluno fica à parte e pode ser desfeita", async () => {
    const banco = bancoEmMemoria();
    const semestre = await semestres.criar(banco, { nome: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" });
    const diario = boletim.disciplinas[0]!.diario!;
    await sincronizarSuap(banco, semestre, boletim, { ...SEM_EXTRAS, criterios: [{ diario, texto: "Nota Final = P1 + P2" }] });
    let d = (await disciplinas.listar(banco, semestre.id)).find((x) => x.suap?.diario === diario)!;
    assert.deepEqual(d.criterios, { suap: "Nota Final = P1 + P2", editados: null });

    await disciplinas.editarCriterios(banco, d.id, "Agora P1 vale 6 e P2 vale 4");
    // Uma nova busca do SUAP não apaga a versão do aluno.
    await sincronizarSuap(banco, semestre, boletim, { ...SEM_EXTRAS, criterios: [{ diario, texto: "Nota Final = P1 + P2" }] });
    d = (await disciplinas.listar(banco, semestre.id)).find((x) => x.id === d.id)!;
    assert.equal(d.criterios.editados, "Agora P1 vale 6 e P2 vale 4");

    await disciplinas.editarCriterios(banco, d.id, null);
    d = (await disciplinas.listar(banco, semestre.id)).find((x) => x.id === d.id)!;
    assert.deepEqual(d.criterios, { suap: "Nota Final = P1 + P2", editados: null });
  });

  it("busca completa só enquanto falta algo que quase não muda", () => {
    const com = (suap: string | null) => ({ suap: { diario: "1" }, criterios: { suap, editados: null } }) as Disciplina;
    assert.equal(precisaBuscaCompleta([], true, true), true);
    assert.equal(precisaBuscaCompleta([com("")], false, true), true);
    assert.equal(precisaBuscaCompleta([com("")], true, false), true);
    // Os critérios vêm em toda busca: não forçam a busca completa.
    assert.equal(precisaBuscaCompleta([com(null), com("texto")], true, true), false);
  });
});

describe("semestres anteriores do SUAP", () => {
  const turma = lerTurmaSuap(fixture("turma-virtual-dados.html"));

  it("cria o semestre sem trocar o atual, com as datas das turmas e sem provas na Agenda", async () => {
    const banco = bancoEmMemoria();
    const atual = await semestres.criar(banco, { nome: "2026.2", inicio: "2026-08-03", fim: "2026-12-18" });
    const diario = boletim.disciplinas[0]!.diario!;
    const anterior = { ...boletim, periodo: { ano: 2025, periodo: 1 } };
    const criado = await sincronizarAnterior(banco, {
      boletim: anterior,
      extras: { ...SEM_EXTRAS, detalhes: [{ diario, detalhe }] },
      turmas: [{ diario, turma }],
    });
    assert.equal(criado?.nome, "2025.1");
    assert.equal(criado?.inicio, "2025-02-04");
    assert.equal(criado?.fim, "2025-06-30");
    assert.equal(criado?.datasEstimadas, false);
    assert.equal((await semestres.atual(banco))?.id, atual.id);
    assert.equal((await disciplinas.listar(banco, criado!.id)).length, boletim.disciplinas.length);
    assert.deepEqual(await tarefas.listar(banco), []);

    // Buscar de novo usa o mesmo semestre (não duplica).
    const denovo = await sincronizarAnterior(banco, { boletim: anterior, extras: SEM_EXTRAS, turmas: [] });
    assert.equal(denovo?.id, criado?.id);
    assert.equal((await semestres.listar(banco)).length, 2);
  });

  it("encerrado só quando todas as disciplinas do SUAP têm situação final", () => {
    assert.equal(semestreEncerrado([comSuap("a", { diario: "1", situacao: "Aprovado" })]), true);
    assert.equal(semestreEncerrado([comSuap("a", { diario: "1", situacao: "Aprovado" }), comSuap("b", { diario: "2", situacao: "Cursando" })]), false);
    assert.equal(semestreEncerrado([comSuap("a", null)]), false);
    assert.equal(codigoDoPeriodo({ nome: "2026.1" }), "2026_1");
  });
});
