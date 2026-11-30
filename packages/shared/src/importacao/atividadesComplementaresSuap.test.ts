import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { bancoEmMemoria } from "../banco/memoria.ts";
import {
  atividadesAvaliadas,
  gravarAtividadesComplementares,
  lerAtividadesGuardadas,
  horasAguardando,
  horasQueFaltam,
  lerAtividadesComplementares,
  type AtividadesComplementares,
} from "./atividadesComplementaresSuap.ts";

const fixture = readFileSync(new URL("./fixtures/atividades-complementares.html", import.meta.url), "utf8");

/** A página real (com dados pessoais), se existir na máquina. Fica fora do git. */
function amostraReal(): string | null {
  const pasta = new URL("../../../../amostras-privadas/", import.meta.url);
  if (!existsSync(pasta)) return null;
  for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".html"))) {
    const html = readFileSync(new URL(encodeURIComponent(nome), pasta), "utf8");
    if (html.includes("Quadro Resumo (AACCs)")) return html;
  }
  return null;
}

describe("atividades complementares do SUAP", () => {
  it("lê a carga horária prevista, cadastrada e cumprida", () => {
    const a = lerAtividadesComplementares(fixture);
    assert.equal(a.prevista, 150);
    assert.equal(a.cadastrada, 14);
    assert.equal(a.cumprida, 6);
  });

  it("lê o quadro por tipo, com '-' virando vazio", () => {
    const a = lerAtividadesComplementares(fixture);
    assert.deepEqual(a.tipos, [
      { tipo: "Participação como ouvinte em palestra", minimoCurso: null, maximoPeriodo: null, maximoCurso: 80, cadastrada: 6, contabilizada: 4 },
      { tipo: "Visita Técnica", minimoCurso: 10, maximoPeriodo: 20, maximoCurso: 40, cadastrada: 2, contabilizada: 2 },
    ]);
  });

  it("lê cada lançamento: tipo e horas, data e nome, curricular e situação", () => {
    const a = lerAtividadesComplementares(fixture);
    assert.equal(a.lancamentos.length, 5);
    assert.deepEqual(a.lancamentos[0], {
      id: "1001",
      periodo: "2026.1",
      tipo: "Participação como ouvinte em palestra",
      horas: 4,
      data: "2026-03-12",
      atividade: "Semana de Tecnologia - palestra de abertura",
      curricular: true,
      situacao: "deferida",
      motivo: null,
    });
    assert.deepEqual(
      a.lancamentos.map((l) => [l.id, l.situacao, l.curricular, l.motivo]),
      [
        ["1001", "deferida", true, null],
        ["1002", "deferida", true, null],
        ["1003", "indeferida", true, "Certificado ilegível"],
        ["1004", "aguardando", true, null],
        ["1005", "aguardando", false, null],
      ],
    );
  });

  it("calcula quanto falta e quanto espera avaliação", () => {
    const a = lerAtividadesComplementares(fixture);
    assert.equal(horasQueFaltam(a), 144);
    assert.equal(horasAguardando(a), 6);
    assert.equal(horasQueFaltam({ ...a, cumprida: 200 }), 0);
    assert.equal(horasQueFaltam({ ...a, prevista: null }), null);
  });

  it("página sem as caixas não quebra", () => {
    assert.deepEqual(lerAtividadesComplementares("<p>nada</p>"), { prevista: null, cadastrada: null, cumprida: null, tipos: [], lancamentos: [] });
  });

  it("avisa só das que foram avaliadas desde a busca anterior", () => {
    const depois = lerAtividadesComplementares(fixture);
    const aguardando = (a: AtividadesComplementares): AtividadesComplementares => ({
      ...a,
      lancamentos: a.lancamentos.map((l) => (l.id === "1003" ? { ...l, situacao: "aguardando", motivo: null } : l)),
    });
    assert.deepEqual(atividadesAvaliadas(null, depois), [], "primeira busca: nada é novidade");
    assert.deepEqual(atividadesAvaliadas(aguardando(depois), depois).map((l) => l.id), ["1003"]);
    assert.deepEqual(atividadesAvaliadas(depois, depois), []);
  });

  it("guarda a leitura e avisa das avaliadas; página vazia não apaga", async () => {
    const banco = bancoEmMemoria();
    const dados = lerAtividadesComplementares(fixture);
    const pendente = { ...dados, lancamentos: dados.lancamentos.map((l) => (l.id === "1003" ? { ...l, situacao: "aguardando" as const } : l)) };
    assert.deepEqual(await gravarAtividadesComplementares(banco, pendente), []);
    assert.deepEqual((await gravarAtividadesComplementares(banco, dados)).map((l) => l.id), ["1003"]);
    assert.deepEqual(await gravarAtividadesComplementares(banco, lerAtividadesComplementares("<p>erro</p>")), []);
    assert.equal((await lerAtividadesGuardadas(banco))?.dados.prevista, 150);
  });

  it("a página real, se existir, ainda é lida", { skip: amostraReal() === null }, () => {
    const a = lerAtividadesComplementares(amostraReal()!);
    assert.ok(a.prevista !== null && a.prevista > 0);
    assert.ok(a.tipos.length > 0);
    assert.ok(a.lancamentos.length > 0);
    assert.ok(a.lancamentos.every((l) => l.id && l.tipo && l.horas !== null && l.periodo));
  });
});
