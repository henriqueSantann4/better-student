import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { lerHistoricoSuap, lerMatrizSuap, lerRequisitosSuap } from "./formaturaSuap.ts";
import { montarCaminho, semestreDepois } from "../regras/formatura.ts";

const fixture = (nome: string) => readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), "utf8");
const historico = lerHistoricoSuap(fixture("historico-suap.html"));
const matriz = lerMatrizSuap(fixture("matriz-suap.json"));

describe("caminho até a formatura: leitores do SUAP", () => {
  it("lê o histórico: cursadas, em curso e as que faltam", () => {
    assert.equal(historico.length, 7);
    assert.deepEqual(historico[0], {
      codigo: "EXE.10001",
      sigla: "EXALG",
      nome: "ALGORITMOS DE EXEMPLO",
      periodo: 1,
      anoPeriodo: "2025/1",
      cargaHoraria: 66.7,
      nota: 8.5,
      frequencia: 0.9,
      situacao: "Aprovado",
      grupo: "obrigatorio",
    });
    const falta = historico.find((c) => c.codigo === "EXE.10006")!;
    assert.equal(falta.anoPeriodo, null);
    assert.equal(falta.situacao, null);
    assert.equal(falta.nota, null);
    assert.equal(falta.periodo, 4);
  });

  it("lê os requisitos de conclusão, com o total e o progresso", () => {
    const r = lerRequisitosSuap(fixture("requisitos-suap.html"))!;
    assert.equal(r.percentual, 0.125);
    assert.deepEqual(r.total, { prevista: 2100, cumprida: 350, pendente: 1750 });
    assert.deepEqual(r.itens[0], {
      nome: "Disciplinas Obrigatórias",
      situacao: "Não-cumprido",
      cumprido: false,
      prevista: 2000,
      cumprida: 250,
      pendente: 1750,
      observacao: null,
    });
    assert.equal(r.itens[1]!.cumprido, true);
    assert.equal(r.itens[2]!.observacao, "Situação Irregular ou Sem Convocações.");
    assert.equal(r.itens[2]!.prevista, null);
  });

  it("lê a matriz com os pré-requisitos pelo código", () => {
    assert.equal(matriz.length, 7);
    const banco = matriz.find((m) => m.codigo === "EXE.10006")!;
    assert.deepEqual(banco.prerequisitos, ["EXE.10004", "EXE.10002"]);
    const libras = matriz.find((m) => m.sigla === "EXLIB")!;
    assert.equal(libras.optativo, true);
    assert.equal(libras.periodo, null);
    assert.deepEqual(lerMatrizSuap("não é json"), []);
  });
});

describe("caminho até a formatura: regra", () => {
  const caminho = montarCaminho(historico, matriz);
  const de = (codigo: string) => caminho.periodos.flatMap((p) => p.materias).find((m) => m.codigo === codigo)!;

  it("estado de cada matéria pelo histórico e pelos pré-requisitos", () => {
    assert.equal(de("EXE.10001").estado, "cumprida");
    // Reprovou e está cursando de novo.
    assert.equal(de("EXE.10002").estado, "cursando");
    assert.equal(de("EXE.10002").tentativasSemSucesso, 1);
    assert.equal(de("EXE.10003").estado, "cursando");
    // Depende de uma que está sendo cursada.
    assert.equal(de("EXE.10004").estado, "bloqueada");
    assert.deepEqual(de("EXE.10004").faltam, [{ codigo: "EXE.10003", nome: "ESTRUTURAS DE EXEMPLO 1", cursando: true }]);
    assert.equal(de("EXE.10005").estado, "liberada");
    assert.equal(de("EXE.10006").estado, "bloqueada");
  });

  it("optativas ficam à parte e não contam", () => {
    assert.equal(caminho.periodos.at(-1)!.periodo, null);
    assert.equal(caminho.obrigatorias.total, 6);
    assert.equal(caminho.obrigatorias.cumpridas, 1);
    assert.equal(caminho.obrigatorias.cursando, 2);
  });

  it("previsão: o maior entre o período que falta e a cadeia de pré-requisitos", () => {
    assert.equal(caminho.periodoAtual, 2);
    // Falta o 4º período (2 depois do atual); a cadeia ED2 → Banco também dá 2.
    assert.equal(caminho.semestresFaltando, 2);
    assert.equal(semestreDepois("2026.2", 2), "2027.2");
    assert.equal(semestreDepois("2026.2", 3), "2028.1");
    assert.equal(semestreDepois("2026", 1), null);
  });

  it("sem a matriz, o que falta fica pendente", () => {
    const sem = montarCaminho(historico, null);
    assert.equal(sem.temMatriz, false);
    assert.equal(sem.periodos.flatMap((p) => p.materias).find((m) => m.codigo === "EXE.10005")!.estado, "pendente");
  });

  it("lê as páginas salvas de verdade, se existirem (amostras privadas)", { skip: !existsSync(pasta()) }, () => {
    const arquivos = readdirSync(pasta()).filter((n) => n.endsWith(".html"));
    const ler = (n: string) => readFileSync(new URL(encodeURIComponent(n), pasta()), "utf8");
    const hist = arquivos.map(ler).find((h) => /<h3>\s*Componentes Curriculares/.test(h));
    const req = arquivos.map(ler).find((h) => /Requisitos de Conclus/.test(h) && /CH Prevista/.test(h));
    const mat = arquivos.map(ler).find((h) => h.includes("draw_rectangle('"));
    if (hist) assert.ok(lerHistoricoSuap(hist).length > 10);
    if (req) assert.ok((lerRequisitosSuap(req)?.itens.length ?? 0) > 2);
    if (mat) {
      const inicio = mat.indexOf("draw_rectangle('") + "draw_rectangle('".length;
      const json = mat.slice(inicio, mat.indexOf("}'", inicio) + 1);
      assert.ok(lerMatrizSuap(json).some((m) => m.prerequisitos.length > 0));
    }
  });
});

function pasta(): URL {
  return new URL("../../../../amostras-privadas/", import.meta.url);
}
