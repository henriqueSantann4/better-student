import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { enderecoSeguro, filtrarPessoas, formatacaoDoChat, formatarTexto, juntarPessoas, lerParticipantes, juntarMensagens, lerConversas, lerEnvio, lerMensagensAchadas, lerMensagensChat, lerPessoasAchadas, montarMensagem, nomeDoArquivo, novasDoChat, textoDoChat, textoParaEnviar } from "./chat.ts";
import type { ConversaChat } from "./chat.ts";
import { ErroMoodle } from "./moodle.ts";

const pessoa = (id: number, fullname: string) => ({ id, fullname, isonline: id === 2 });
const msg = (id: number, useridfrom: number, text: string, timecreated: number) => ({ id, useridfrom, text, timecreated });

describe("chat do Moodle", () => {
  it("HTML vira texto puro, com as quebras de linha", () => {
    assert.equal(textoDoChat("<p>Oi &amp; tchau<br />linha 2</p><p>fim</p>"), "Oi & tchau\nlinha 2\nfim");
    assert.equal(textoDoChat("<b>a</b> &lt;script&gt;"), "a <script>");
  });

  it("formatação: só o que tem botão, título ou imagem; nunca script", () => {
    assert.equal(formatacaoDoChat("<p>Olá<br>turma</p>"), null);
    assert.equal(formatacaoDoChat('<p>veja <a href="https://x.edu.br/a?b=1&amp;c=2" target="_blank">https://x.edu.br/a?b=1&amp;c=2</a></p>'), null);
    assert.equal(formatacaoDoChat('<p>oi <img class="emoticon" alt=":)" src="x"></p>'), null);
    const botao = '<h1>Título</h1><a href="https://x.com/" style="background:#f00">Agendar</a>';
    assert.equal(formatacaoDoChat(botao), botao);
    assert.equal(formatacaoDoChat(`<script>x()</script><meta http-equiv="refresh" content="0">${botao}`), botao);
  });

  it("foto: só a enviada pela pessoa, não a figura padrão", () => {
    const de = (url: string) => lerPessoasAchadas({ contacts: [{ ...pessoa(2, "A"), profileimageurl: url }] })[0]!.foto;
    assert.equal(de("https://m.edu.br/pluginfile.php/9/user/icon/boost/f1?rev=1"), "https://m.edu.br/pluginfile.php/9/user/icon/boost/f1?rev=1");
    assert.equal(de("https://m.edu.br/theme/image.php/boost/core/1/u/f1"), null);
  });

  it("o que a pessoa digita chega igual do outro lado", () => {
    const digitado = "if (a < b && c > d) return;";
    assert.equal(textoDoChat(textoParaEnviar(digitado)), digitado);
  });

  it("endereço: só https, e nada que disfarce o site", () => {
    assert.equal(enderecoSeguro("exemplo.edu.br/lista"), "https://exemplo.edu.br/lista");
    for (const ruim of ["", "http://x.com", "javascript:alert(1)", "data:text/html,x", "https://banco.com@mau.com", "duas palavras.com", "https://local"]) {
      assert.equal(enderecoSeguro(ruim), null, ruim);
    }
  });

  it("monta botão e imagem sem deixar o texto virar HTML", () => {
    assert.equal(montarMensagem(" oi ", null), "oi");
    assert.equal(montarMensagem("  ", null), "");
    const botao = montarMensagem("veja <b>\nisto", { tipo: "botao", rotulo: "Ver <x>", endereco: 'https://x.com/?a=1&b="2"', cor: "red;x" });
    assert.ok(botao.startsWith("<p>veja &lt;b&gt;<br>isto</p><a href=\"https://x.com/?a=1&amp;b=&quot;2&quot;\""));
    assert.ok(botao.includes("background:#3b5bdb") && botao.endsWith(">Ver &lt;x&gt;</a>"));
    assert.equal(formatacaoDoChat(botao), botao);
    assert.equal(textoDoChat(montarMensagem("", { tipo: "imagem", endereco: "https://x.com/a.gif" })), "Imagem");
  });

  it("conversas: nome da outra pessoa, não lidas e a mais recente primeiro", () => {
    const lista = lerConversas(
      {
        conversations: [
          { id: 10, name: "", type: 1, unreadcount: 2, members: [pessoa(2, "Colega Um")], messages: [msg(5, 2, "<p>oi</p>", 1000)] },
          { id: 11, name: "Grupo A", type: 2, unreadcount: null, members: [pessoa(3, "Colega Dois")], messages: [msg(6, 3, "olá", 2000)] },
          { id: 12, name: "", type: 3, members: [pessoa(1, "Eu Mesmo")], messages: [] },
        ],
      },
      1,
    );
    assert.deepEqual(lista.map((c) => [c.id, c.tipo, c.nome, c.naoLidas, c.ultima?.texto ?? null]), [
      [11, "grupo", "Grupo A", 0, "olá"],
      [10, "pessoa", "Colega Um", 2, "oi"],
      [12, "eu", "Eu Mesmo", 0, null],
    ]);
  });

  it("mensagens na ordem em que foram escritas, sem repetir ao juntar", () => {
    const { mensagens } = lerMensagensChat({ messages: [msg(2, 1, "dois", 200), msg(1, 2, "um", 100)], members: [pessoa(2, "Colega")] });
    assert.deepEqual(mensagens.map((m) => m.texto), ["um", "dois"]);
    const tres = lerMensagensChat({ messages: [msg(3, 1, "três", 200), msg(2, 1, "dois", 200)] }).mensagens;
    assert.deepEqual(juntarMensagens(mensagens, tres).map((m) => m.id), [1, 2, 3]);
  });

  it("busca de pessoas: contatos primeiro, com a conversa que já existe", () => {
    assert.deepEqual(
      lerPessoasAchadas({
        contacts: [{ ...pessoa(2, "Colega Um"), conversations: [{ id: 9, type: 2 }, { id: 10, type: 1 }] }],
        noncontacts: [pessoa(3, "Colega Dois")],
      }).map((p) => [p.nome, p.conversaId]),
      [["Colega Um", 10], ["Colega Dois", null]],
    );
  });

  it("formata título, negrito e lista, sem deixar passar HTML", () => {
    assert.equal(formatarTexto("# Aviso <b>\nOi **turma**!\n- um\n- **dois**\nfim").html,
      "<h3>Aviso &lt;b&gt;</h3><p>Oi <strong>turma</strong>!</p><ul><li>um</li><li><strong>dois</strong></li></ul><p>fim</p>");
    for (const codigo of ["a**b**c", "2 ** 3 ** 4", "#include <x>", "-1 + 2", "x - y"]) {
      assert.deepEqual(formatarTexto(codigo).rico, false, codigo);
      assert.equal(textoDoChat(montarMensagem(codigo, null)), codigo);
    }
  });

  it("vídeo, áudio e arquivo pelo endereço", () => {
    const video = montarMensagem("veja", { tipo: "video", endereco: "https://x.com/a.mp4" });
    assert.ok(video.startsWith('<p>veja</p><video src="https://x.com/a.mp4" controls'));
    assert.equal(textoDoChat(video), "veja\nVídeo");
    assert.equal(textoDoChat(montarMensagem("", { tipo: "audio", endereco: "https://x.com/a.mp3" })), "Áudio");
    assert.equal(textoDoChat(montarMensagem("", { tipo: "arquivo", rotulo: "Lista <1>", endereco: "https://x.com/l.pdf" })), "Arquivo: Lista <1>");
    assert.equal(nomeDoArquivo("https://x.com/pasta/Lista%201.pdf?dl=1"), "Lista 1.pdf");
    assert.equal(nomeDoArquivo("https://drive.google.com/file/d/abc/view"), "");
  });

  it("pessoas das salas: uma vez cada, sem o próprio aluno, professores primeiro", () => {
    const sala = (...l: [number, string, string][]) => lerParticipantes(l.map(([id, fullname, shortname]) => ({ id, fullname, roles: [{ shortname }], email: "x@x" })));
    const todas = juntarPessoas(
      new Map([
        [7, sala([1, "Eu Mesmo", "student"], [2, "João da Silva", "student"], [3, "Zélia Prof", "editingteacher"])],
        [8, sala([2, "João da Silva", "student"], [4, "Ana Souza", "student"])],
      ]),
      1,
    );
    assert.deepEqual(todas.map((p) => [p.nome, p.professor, p.salas]), [["Zélia Prof", true, [7]], ["Ana Souza", false, [8]], ["João da Silva", false, [7, 8]]]);
    assert.ok(!("email" in todas[0]!));
    assert.deepEqual(filtrarPessoas(todas, "jo si", null).map((p) => p.id), [2]);
    assert.deepEqual(filtrarPessoas(todas, "ZELIA", null).map((p) => p.id), [3]);
    assert.deepEqual(filtrarPessoas(todas, "", 8).map((p) => p.id), [4, 2]);
    assert.deepEqual(filtrarPessoas(todas, "oao", null), []);
  });

  it("junta as contas repetidas da mesma pessoa, sem juntar quem só tem o mesmo nome", () => {
    const sala = (...l: [number, string, number][]) => lerParticipantes(l.map(([id, fullname, lastaccess]) => ({ id, fullname, lastaccess })));
    const todas = juntarPessoas(
      new Map([
        [7, sala([2, "Maria Clara de Exemplo", 100], [5, "Ana Souza", 1], [8, "Rui Lima Teste", 1], [9, "Rui Lima Teste", 2])],
        [8, sala([2, "Maria Clara de Exemplo", 100])],
        [9, sala([3, "MARIA  Clara de Exemplo", 900], [6, "Ana Souza", 1])],
      ]),
      1,
    );
    const maria = todas.filter((p) => /maria/i.test(p.nome));
    // Uma linha só, na conta usada por último, com todas as salas.
    assert.deepEqual(maria.map((p) => [p.id, p.contas, p.salas]), [[3, [3, 2], [9, 7, 8]]]);
    // Nome curto e gente da mesma sala ficam separados.
    assert.equal(todas.filter((p) => p.nome === "Ana Souza").length, 2);
    assert.equal(todas.filter((p) => p.nome === "Rui Lima Teste").length, 2);
  });

  it("avisa só de mensagem nova, de outra pessoa, não lida e não silenciada", () => {
    const conversa = (id: number, msg: number, de: number, naoLidas = 1, silenciada = false) =>
      ({ id, tipo: "pessoa", nome: `C${id}`, pessoas: [], naoLidas, silenciada, ultima: { id: msg, de, texto: "", html: null, data: "" } }) as ConversaChat;
    const primeira = novasDoChat([conversa(1, 10, 2)], 9, null);
    assert.deepEqual(primeira, { novas: [], visto: { "1": 10 } });
    const r = novasDoChat([conversa(1, 11, 2), conversa(2, 12, 9), conversa(3, 13, 2, 0), conversa(4, 14, 2, 1, true), conversa(5, 15, 2)], 9, primeira.visto);
    assert.deepEqual(r.novas.map((c) => c.id), [1, 5]);
    // Da segunda vez, a mesma mensagem não avisa de novo.
    assert.deepEqual(novasDoChat([conversa(1, 11, 2)], 9, r.visto).novas, []);
  });

  it("mensagens achadas pela busca do Moodle", () => {
    assert.deepEqual(
      lerMensagensAchadas({ contacts: [{ messageid: 5, conversationid: 8, fullname: "Ana", lastmessage: "<p>a prova</p>" }, { fullname: "Sem conversa" }] }),
      [{ id: 5, conversaId: 8, nome: "Ana", texto: "a prova" }],
    );
  });

  it("envio: conversa nova, recusa com o motivo, e erro do Moodle", () => {
    assert.deepEqual(lerEnvio([{ msgid: 7, conversationid: 20 }]), { conversaId: 20 });
    assert.deepEqual(lerEnvio([{ msgid: -1, errormessage: "Não é contato" }]), { erro: "Não é contato" });
    assert.throws(() => lerEnvio({ exception: "x", errorcode: "accessexception", message: "não" }), ErroMoodle);
  });
});
