import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Tarefa } from "../tipos.ts";
import { LEMBRETES_PADRAO, SEM_LEMBRETES } from "./lembretes.ts";
import { lembretesParaAgendar, novidadeNotifica, PREFERENCIAS_PADRAO } from "./notificacoes.ts";

const AGORA = new Date("2026-11-26T12:00:00Z");
const tarefa = (parcial: Partial<Tarefa>): Tarefa =>
  ({
    id: "t", criadoEm: "", atualizadoEm: "", excluidoEm: null, disciplinaId: null, tipo: "prova", titulo: "Prova",
    descricao: null, prazo: null, prioridade: "media", concluidaEm: null, lembretes: null, origem: null, origemId: null,
    url: null, suapChave: null, suapData: null, ...parcial,
  }) as Tarefa;

describe("notificações do Windows", () => {
  it("cada tipo de novidade respeita a sua chave e a chave geral", () => {
    assert.equal(novidadeNotifica("nota", PREFERENCIAS_PADRAO), true);
    assert.equal(novidadeNotifica("nota", { ...PREFERENCIAS_PADRAO, notas: false }), false);
    assert.equal(novidadeNotifica("arquivo_moodle", { ...PREFERENCIAS_PADRAO, windows: false }), false);
  });

  it("mensagens do SUAP e chat têm chave própria", () => {
    assert.equal(novidadeNotifica("mensagem_suap", { ...PREFERENCIAS_PADRAO, mensagens: false }), false);
    assert.equal(novidadeNotifica("mensagem_chat", { ...PREFERENCIAS_PADRAO, chat: false }), false);
    assert.equal(novidadeNotifica("email", { ...PREFERENCIAS_PADRAO, mensagens: false, chat: false }), true);
  });

  it("agenda só os lembretes que ainda não passaram, dos mais próximos aos mais distantes", () => {
    // Prova daqui a 2 dias e 1 hora: a regra padrão (3 lembretes, a partir de 3 dias antes, um por dia)
    // já perdeu o primeiro; sobram o de daqui a 1 hora e o da véspera.
    const prova = tarefa({ id: "p", prazo: "2026-11-28T13:00:00Z" });
    const lista = lembretesParaAgendar([prova], LEMBRETES_PADRAO, AGORA);
    assert.deepEqual(lista.map((l) => l.quando.toISOString()), ["2026-11-26T13:00:00.000Z", "2026-11-27T13:00:00.000Z"]);
  });

  it("ignora concluídas, sem prazo, prazos passados e tipos sem lembrete", () => {
    const lista = lembretesParaAgendar(
      [
        tarefa({ id: "a", prazo: "2026-12-10T12:00:00Z", concluidaEm: "2026-11-20T00:00:00Z" }),
        tarefa({ id: "b" }),
        tarefa({ id: "c", prazo: "2026-11-20T12:00:00Z" }),
        tarefa({ id: "d", tipo: "lista", prazo: "2026-12-10T12:00:00Z" }),
      ],
      { ...LEMBRETES_PADRAO, lista: null },
      AGORA,
    );
    assert.deepEqual(lista, []);
  });

  it("tarefa marcada sem lembrete não agenda nada, mesmo com o tipo ligado", () => {
    const prova = tarefa({ id: "p", prazo: "2026-12-10T12:00:00Z", lembretes: SEM_LEMBRETES });
    assert.deepEqual(lembretesParaAgendar([prova], LEMBRETES_PADRAO, AGORA), []);
  });

  it("a regra da própria tarefa vence a do tipo, e o limite corta os mais distantes", () => {
    const t1 = tarefa({ id: "x", prazo: "2026-12-10T12:00:00Z", lembretes: { quantidade: 1, inicioAntesMinutos: 60, intervaloMinutos: 60 } });
    assert.equal(lembretesParaAgendar([t1], LEMBRETES_PADRAO, AGORA).length, 1);
    const muitas = Array.from({ length: 5 }, (_, i) => tarefa({ id: String(i), prazo: `2026-12-1${i}T12:00:00Z` }));
    assert.equal(lembretesParaAgendar(muitas, LEMBRETES_PADRAO, AGORA, 4).length, 4);
  });
});
