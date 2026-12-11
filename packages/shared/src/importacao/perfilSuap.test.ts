import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { lerPerfilSuap, nomeProprio } from "./perfilSuap.ts";

const fixture = readFileSync(new URL("./fixtures/perfil-suap.html", import.meta.url), "utf8");

describe("perfil do aluno no SUAP", () => {
  it("lê os campos da lista dos quadros Dados Gerais e Dados Acadêmicos", () => {
    assert.deepEqual(lerPerfilSuap(fixture), {
      nome: "Maria da Silva Teste",
      matricula: "XX0000000",
      situacao: "Matriculado",
      curso: "Bacharelado em Sistemas de Informação",
      ingresso: "2025.2",
      periodo: 3,
      totalPeriodos: 8,
      turno: "Noturno",
      formaIngresso: "Ampla Concorrência (Geral)",
      previsaoConclusao: 2029,
    });
  });

  it("não guarda nada fora da lista, mesmo com a página inteira", () => {
    const texto = JSON.stringify(lerPerfilSuap(fixture));
    assert.ok(!texto.includes("000.111.222-33"));
    assert.ok(!texto.includes("Escola Inventada"));
  });

  it("nome já com minúsculas fica como veio", () => {
    assert.equal(nomeProprio("Ana de Souza"), "Ana de Souza");
    assert.equal(nomeProprio("JOSÉ DOS SANTOS E SILVA"), "José dos Santos e Silva");
  });

  it("lê a página salva de verdade, se existir (amostra privada)", { skip: !amostra() }, () => {
    const p = lerPerfilSuap(readFileSync(amostra()!, "utf8"));
    assert.ok(p.nome && p.matricula && p.curso && p.ingresso);
    assert.ok(p.periodo !== null && p.totalPeriodos !== null);
  });
});

/** A página do aluno salva em amostras-privadas/ (fora do git), se existir: o título tem a matrícula entre parênteses. */
function amostra(): URL | null {
  const pasta = new URL("../../../../amostras-privadas/", import.meta.url);
  if (!existsSync(pasta)) return null;
  const nome = readdirSync(pasta).find((n) => /\([A-Z]{2}\d+\) - SUAP.*\.html$/.test(n));
  return nome ? new URL(encodeURIComponent(nome), pasta) : null;
}
