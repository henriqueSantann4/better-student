import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { acaoDeRelatorio, caminhoSuap, lerEstagiosSuap } from "./estagioSuap.ts";
import { camposFaltando, lerFormularioSuap, valoresIniciais } from "./formularioSuap.ts";

const fixture = readFileSync(new URL("./fixtures/estagios-suap.json", import.meta.url), "utf8");

describe("estágios do SUAP", () => {
  it("lê o cabeçalho, as sub-abas e as peças de cada caixa", () => {
    const [e] = lerEstagiosSuap(fixture);
    assert.ok(e);
    assert.equal(e.id, "12345");
    assert.deepEqual(e.cabecalho[0], { rotulo: "Situação", valor: [{ texto: "Pendências: de relatório do estagiário" }] });
    assert.deepEqual(
      e.abas.map((a) => a.chave),
      ["informacoes", "documentacao", "visitas", "reunioes", "relatorios", "avaliacaosupervisor", "encerramento"],
    );
    const relatorios = e.abas.find((a) => a.chave === "relatorios")!;
    const pecas = relatorios.caixas[0]!.pecas;
    assert.deepEqual(pecas.map((p) => p.tipo), ["acoes", "campos", "aviso"]);
    const periodos = (pecas[1] as { campos: { valor: unknown[] }[] }).campos[1]!.valor;
    assert.deepEqual(periodos, [
      { texto: "De 1 de Agosto de 2026 até 1 de Novembro de 2026", etiquetas: [{ texto: "Relatório pendente", nivel: "atencao" }] },
    ]);
    assert.deepEqual(acaoDeRelatorio(e), { texto: "Registrar Relatório", caminho: "/estagios/submeter_relatorio_semestral/12345/" });
  });

  it("descarta o que não tem a forma esperada e links para fora do SUAP", () => {
    const json = JSON.stringify([
      { id: "1", abas: [{ chave: "x", titulo: "X", caixas: [{ pecas: [{ tipo: "acoes", acoes: [{ texto: "Fora", caminho: "//mal.com/" }] }, { tipo: "script" }] }] }] },
      { id: "nao-numero" },
    ]);
    const estagios = lerEstagiosSuap(json);
    assert.equal(estagios.length, 1);
    assert.deepEqual(estagios[0]!.abas[0]!.caixas, []);
    assert.equal(caminhoSuap("https://outro.com/"), null);
    assert.equal(caminhoSuap("/estagios/1/"), "/estagios/1/");
    assert.deepEqual(lerEstagiosSuap("não é json"), []);
  });
});

describe("formulário do SUAP", () => {
  const formulario = lerFormularioSuap({
    titulo: "Registrar Relatório",
    avisos: ["Preencha tudo."],
    campos: [
      { tipo: "secao", titulo: "Atividades" },
      { tipo: "area", nome: "atividades", rotulo: "Atividades desenvolvidas", obrigatorio: true },
      { tipo: "opcoes", nome: "nota", rotulo: "Avaliação", obrigatorio: true, opcoes: [{ valor: "1", texto: "Ótimo" }] },
      { tipo: "marcar", nome: "aceite", rotulo: "Declaro", obrigatorio: false, inicial: "on" },
      { tipo: "arquivo", nome: "arquivo", rotulo: "Relatório", obrigatorio: true, aceita: ".pdf" },
      { tipo: "invalido", nome: "x" },
      { tipo: "texto", nome: "nome com espaço" },
    ],
  });

  it("lê os campos válidos e diz os obrigatórios vazios", () => {
    assert.ok(formulario);
    assert.equal(formulario.campos.length, 5);
    const valores = valoresIniciais(formulario);
    assert.deepEqual(valores, { atividades: "", nota: "", aceite: true, arquivo: null });
    assert.deepEqual(camposFaltando(formulario, valores), ["Atividades desenvolvidas", "Avaliação", "Relatório"]);
    const preenchido = { ...valores, atividades: "Programei", nota: "1", arquivo: { nome: "r.pdf", tipo: "application/pdf", base64: "AA==" } };
    assert.deepEqual(camposFaltando(formulario, preenchido), []);
  });

  it("sem nenhum campo de verdade, não há formulário", () => {
    assert.equal(lerFormularioSuap({ campos: [{ tipo: "secao", titulo: "Só título" }] }), null);
    assert.equal(lerFormularioSuap(null), null);
  });
});
