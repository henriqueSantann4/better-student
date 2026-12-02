import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bancoEmMemoria } from "../banco/memoria.ts";
import { mensagensSuap } from "../banco/mensagensSuap.ts";
import { lerMensagensSuap, lerTextoMensagemSuap } from "./mensagensSuap.ts";

const linha = (id: number, nome: string, assunto: string, data: string) =>
  `<tr><td><input name="caixas_ids[]" value="9${id}"></td><td><a href="/-/comunicacao/comunicador/mensagem/${id}/">Visualizar</a></td><td>${nome}</td><td>${assunto}</td><td>${data}</td></tr>`;
const A = linha(3, "Pessoa Um (1000001)", "Aula &amp; prova", "2 de Dezembro de 2026 às 11:44");
const B = linha(2, "Pessoa Dois (1000002)", "Aviso", "24 de Novembro de 2026 às 9:06");
const C = linha(1, "Pessoa Um (1000001)", "Antiga", "1 de Março de 2026 às 08:00");
const pagina = (naoLidas: string[], todas: string[], total: number) =>
  `<div class="tab-container" data-title="Não Lidas" data-counter="1"><table>${naoLidas.join("")}</table></div>` +
  `<div class="tab-container oculto" data-title="Todas" data-counter="${total}"><table>${todas.join("")}</table></div>` +
  `<div class="tab-container oculto" data-title="Lixeira" data-counter="0"></div>`;

describe("mensagens do SUAP", () => {
  it("junta as páginas, com data, remetente sem matrícula e o que falta ler", () => {
    const caixa = lerMensagensSuap([pagina([A], [A, B], 3), pagina([], [C], 3)])!;
    assert.deepEqual(caixa.mensagens, [
      { id: "3", remetente: "Pessoa Um", assunto: "Aula & prova", data: "2026-12-02T11:44", lida: false },
      { id: "2", remetente: "Pessoa Dois", assunto: "Aviso", data: "2026-11-24T09:06", lida: true },
      { id: "1", remetente: "Pessoa Um", assunto: "Antiga", data: "2026-03-01T08:00", lida: true },
    ]);
    assert.equal(caixa.inteira, true);
    assert.equal(lerMensagensSuap([pagina([A], [A, B], 3)])!.inteira, false);
  });

  it("página que não é a de mensagens (login) não vira caixa vazia", () => {
    assert.equal(lerMensagensSuap(["<p>Entrar</p>"]), null);
    assert.deepEqual(lerMensagensSuap([pagina([], [], 0)]), { mensagens: [], inteira: true });
  });

  it("guarda: só o que é novo avisa, o lido no app continua lido, o que saiu some", async () => {
    const banco = bancoEmMemoria();
    assert.deepEqual(await mensagensSuap.gravar(banco, lerMensagensSuap([pagina([B], [B, C], 2)])!), []);
    await mensagensSuap.marcarLida(banco, "2");
    const novas = await mensagensSuap.gravar(banco, lerMensagensSuap([pagina([A, B], [A, B], 2)])!);
    assert.deepEqual(novas.map((m) => m.id), ["3"]);
    assert.deepEqual((await mensagensSuap.listar(banco)).map((m) => [m.id, m.lida]), [["3", false], ["2", true]]);
    // Caixa pela metade não apaga nada.
    await mensagensSuap.gravar(banco, lerMensagensSuap([pagina([], [A], 5)])!);
    assert.equal((await mensagensSuap.listar(banco)).length, 2);
  });

  it("texto: tira o título repetido e os scripts, mantém a formatação", () => {
    assert.equal(
      lerTextoMensagemSuap('<div class="box"><h3 title="x">Mensagem</h3><div><h4>Aviso</h4><script>x()</script><p>Olá<br><b>turma</b></p></div></div>'),
      '<div class="box"><div><p>Olá<br><b>turma</b></p></div></div>',
    );
    assert.equal(lerTextoMensagemSuap('<div class="box"><h3>Mensagem</h3><div><h4>Aviso</h4></div></div>'), null);
  });

  it("texto guardado não some quando a lista é atualizada", async () => {
    const banco = bancoEmMemoria();
    await mensagensSuap.gravar(banco, lerMensagensSuap([pagina([A], [A, B], 2)])!);
    assert.equal(await mensagensSuap.texto(banco, "3"), null);
    await mensagensSuap.gravarTexto(banco, "3", "<p>Olá</p>");
    await mensagensSuap.gravar(banco, lerMensagensSuap([pagina([A], [A, B], 2)])!);
    assert.equal(await mensagensSuap.texto(banco, "3"), "<p>Olá</p>");
    assert.equal((await mensagensSuap.listar(banco))[0]!.lida, true);
  });
});
