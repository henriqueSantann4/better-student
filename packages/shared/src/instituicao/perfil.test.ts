import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import {
  ErroPerfilInstituicao,
  academicoIntegrado,
  campusPeloMoodle,
  gravarEscolhaInstituicao,
  lerEscolhaInstituicao,
  lerPerfilInstituicao,
  resolverEscolha,
  temRecurso,
} from "./perfil.ts";
import { lerPacoteCalendario } from "../calendario/pacote.ts";
import { bancoEmMemoria } from "../banco/memoria.ts";
import { configuracao } from "../banco/configuracao.ts";

const pasta = new URL("../../instituicoes/", import.meta.url);
const perfis = readdirSync(pasta)
  .filter((f) => f.endsWith(".json"))
  .map((f) => lerPerfilInstituicao(JSON.parse(readFileSync(new URL(f, pasta), "utf8"))));
const ifsp = perfis.find((p) => p.id === "ifsp")!;

describe("perfis de instituição embutidos", () => {
  it("todos os arquivos da pasta são válidos e têm id único", () => {
    assert.ok(perfis.length > 0);
    assert.equal(new Set(perfis.map((p) => p.id)).size, perfis.length);
  });

  it("os calendários citados pelos campi existem", () => {
    const calendarios = new URL("../../calendarios/", import.meta.url);
    const ids = new Set(
      readdirSync(calendarios).map((f) => lerPacoteCalendario(JSON.parse(readFileSync(new URL(f, calendarios), "utf8"))).id),
    );
    for (const p of perfis) for (const c of p.campi) for (const id of c.calendarios ?? []) assert.ok(ids.has(id), id);
  });

  it("IFSP: regras padrão, SUAP para todos e Moodle próprio em Votuporanga", () => {
    assert.equal(ifsp.regras.mediaAprovacao, 6);
    assert.equal(ifsp.recuperacao, "IFA");
    const vtp = resolverEscolha(perfis, { instituicaoId: "ifsp", campusId: "vtp" });
    assert.equal(vtp.campus?.nome, "Votuporanga");
    assert.equal(vtp.sistemas.suap, "https://suap.ifsp.edu.br/");
    assert.equal(vtp.sistemas.moodle, "https://ead.vtp.ifsp.edu.br");
    const spo = resolverEscolha(perfis, { instituicaoId: "ifsp", campusId: "spo" });
    assert.equal(spo.sistemas.moodle, null, "Moodle de outro campus não é inventado");
  });

  it("campi em ordem alfabética", () => {
    const nomes = ifsp.campi.map((c) => c.nome);
    assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR")));
  });
});

describe("escolha da instituição", () => {
  it("instituição desconhecida cai no perfil genérico, sem sistemas", () => {
    const r = resolverEscolha(perfis, { instituicaoId: "nao-existe", campusId: null });
    assert.equal(r.perfil.id, "outra");
    assert.equal(r.sistemas.suap, null);
  });

  it("acha o campus pelo endereço do Moodle salvo", () => {
    assert.equal(campusPeloMoodle(ifsp, "https://ead.vtp.ifsp.edu.br/")?.id, "vtp");
    assert.equal(campusPeloMoodle(ifsp, null), null);
  });

  it("gravar preenche SUAP e Moodle na configuração", async () => {
    const banco = bancoEmMemoria();
    assert.equal(await lerEscolhaInstituicao(banco), null);
    await gravarEscolhaInstituicao(banco, perfis, { instituicaoId: "ifsp", campusId: "vtp" });
    assert.deepEqual(await lerEscolhaInstituicao(banco), { instituicaoId: "ifsp", campusId: "vtp" });
    assert.equal(await configuracao.ler(banco, "suapServidor"), "https://suap.ifsp.edu.br/");
    assert.equal(await configuracao.ler(banco, "moodleSite"), "https://ead.vtp.ifsp.edu.br");
  });

  it("recusa perfil com regra faltando", () => {
    assert.throws(() => lerPerfilInstituicao({ ...ifsp, regras: { mediaAprovacao: 6 } }), ErroPerfilInstituicao);
  });
});

describe("sistema acadêmico", () => {
  it("cada faculdade diz o seu sistema; só o SUAP é integrado por enquanto", () => {
    const tipo = (id: string) => perfis.find((p) => p.id === id)?.sistemas.academico?.tipo;
    assert.equal(tipo("ifsp"), "suap");
    assert.equal(tipo("usp"), "jupiterweb");
    assert.equal(tipo("unesp"), "sisgrad");
    assert.equal(tipo("ufu"), "portal-estudante-ufu");
    assert.ok(academicoIntegrado(ifsp.sistemas.academico));
    const usp = resolverEscolha(perfis, { instituicaoId: "usp", campusId: null });
    assert.equal(academicoIntegrado(usp.sistemas.academico), false);
    assert.equal(usp.sistemas.suap, null, "sem SUAP, a integração do SUAP não roda");
    assert.equal(usp.sistemas.moodle, "https://edisciplinas.usp.br", "um Moodle só para a universidade inteira");
  });

  it("perfil antigo, só com suap, vira sistema acadêmico SUAP", () => {
    const p = lerPerfilInstituicao({ ...ifsp, sistemas: { suap: "https://suap.exemplo.edu.br/", moodle: null, email: null } });
    assert.deepEqual(p.sistemas.academico, { tipo: "suap", nome: "SUAP", endereco: "https://suap.exemplo.edu.br/" });
  });

  it("recusa tipo de sistema desconhecido", () => {
    assert.throws(() =>
      lerPerfilInstituicao({ ...ifsp, sistemas: { ...ifsp.sistemas, academico: { tipo: "xyz", nome: "X", endereco: "https://x.br" } } }),
    );
  });
});

describe("recursos do sistema acadêmico", () => {
  it("o SUAP entrega tudo; os outros sistemas, nada por enquanto", () => {
    const sistema = (id: string) => perfis.find((p) => p.id === id)!.sistemas.academico;
    assert.equal(temRecurso(sistema("ifsp"), "formatura"), true);
    assert.equal(temRecurso(sistema("unesp"), "formatura"), false);
    assert.equal(temRecurso(sistema("usp"), "mensagens"), false);
    assert.equal(temRecurso(null, "rematricula"), false, "sem sistema acadêmico, nada");
  });
});
