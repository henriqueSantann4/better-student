import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buscar, iniciaisDaMateria, prepararBusca, type ItemBusca } from "./busca.ts";

const materia = (nome: string) => [nome, ...iniciaisDaMateria(nome)].join(" ");
const BD = materia("Banco de Dados I");
const itens: ItemBusca<string>[] = [
  { id: "tela", grupo: "telas", titulo: "Notas", destino: "" },
  { id: "bd", grupo: "materias", titulo: "Banco de Dados I", detalhe: "Prof. Exemplo", materia: BD, destino: "" },
  { id: "prova", grupo: "pendentes", titulo: "P2", detalhe: "Prova", materia: BD, destino: "" },
  { id: "aula", grupo: "grade", titulo: "segunda-feira 19:00", materia: BD, destino: "" },
  { id: "email", grupo: "emails", titulo: "Aviso", detalhe: "Secretaria", texto: "A matrícula começa amanhã", destino: "" },
  { id: "outra", grupo: "pendentes", titulo: "Lista", detalhe: "Trabalho", materia: materia("Estrutura de Dados"), destino: "" },
];
const p = prepararBusca(itens);
const ids = (consulta: string) => buscar(p, consulta).flatMap((g) => g.itens.map((i) => i.id));

describe("busca em tudo", () => {
  it("pelo nome da matéria acha a matéria e tudo o que é dela", () => {
    assert.deepEqual(ids("banco de dados"), ["bd", "prova", "aula"]);
    assert.deepEqual(ids("bd"), ["bd", "prova", "aula"]);
    assert.deepEqual(ids("prova banco"), ["prova"]);
  });

  it("sem acento, pelo texto escondido e só com o começo da palavra", () => {
    assert.deepEqual(ids("MATRICULA"), ["email"]);
    assert.deepEqual(ids("secret"), ["email"]);
    assert.deepEqual(ids("not"), ["tela"]);
  });

  it("aceita um erro de digitação só quando não acha de outro jeito", () => {
    assert.deepEqual(ids("bamco"), ["bd", "prova", "aula"]);
    assert.deepEqual(ids("estrutrua"), ["outra"]);
    assert.deepEqual(ids("xyzw"), []);
  });

  it("vazio não acha nada", () => {
    assert.deepEqual(ids("  "), []);
  });
});
