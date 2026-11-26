import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { lerMateriaisSuap } from "./materiaisSuap.ts";

const fixture = readFileSync(new URL("./fixtures/materiais-suap.html", import.meta.url), "utf8");

describe("Materiais de Aula da Turma Virtual", () => {
  it("lê id, descrição, data (por extenso ou numérica) e o caminho do link", () => {
    assert.deepEqual(lerMateriaisSuap(fixture), [
      { id: "9002", descricao: "AULA 2 - FUNÇÕES", data: "2026-03-12", caminho: "/edu/registrar_acesso_aluno_material_aula/100/9002/" },
      { id: "9001", descricao: "Lista 1", data: "2026-03-05", caminho: "/edu/registrar_acesso_aluno_material_aula/100/9001/" },
    ]);
  });

  it("sem tabela, lista vazia", () => {
    assert.deepEqual(lerMateriaisSuap("<p>Nenhum material</p>"), []);
  });

  it("lê a página salva de verdade, se existir (amostra privada)", { skip: !amostra() }, () => {
    const html = amostra()!;
    const lista = lerMateriaisSuap(html.slice(html.indexOf("<h3>Materiais de Aula</h3>")));
    assert.ok(lista.length > 3);
    assert.ok(lista.every((m) => m.descricao && m.data && m.caminho.startsWith("/edu/")));
  });
});

function amostra(): string | null {
  const pasta = new URL("../../../../amostras-privadas/", import.meta.url);
  if (!existsSync(pasta)) return null;
  const nome = readdirSync(pasta).find(
    (n) => n.startsWith("Turma Virtual") && n.endsWith(".html") && readFileSync(new URL(encodeURIComponent(n), pasta), "utf8").includes("<h3>Materiais de Aula</h3>"),
  );
  return nome ? readFileSync(new URL(encodeURIComponent(nome), pasta), "utf8") : null;
}
