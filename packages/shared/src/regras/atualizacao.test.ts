import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bancoEmMemoria } from "../banco/memoria.ts";
import {
  ATUALIZACAO_PADRAO,
  fontesVencidas,
  gravarPreferenciasAtualizacao,
  lerPreferenciasAtualizacao,
  normalizarAtualizacao,
} from "./atualizacao.ts";

const MIN = 60_000;

describe("atualização automática", () => {
  it("padrão: Moodle e e-mail a cada 15 minutos, SUAP a cada 30", () => {
    assert.deepEqual(normalizarAtualizacao(null), { ativa: true, minutosMoodleEmail: 15, minutosSuap: 30, aoVoltar: true });
  });

  it("minutos fora dos limites voltam para dentro", () => {
    const p = normalizarAtualizacao({ minutosSuap: 1, minutosMoodleEmail: 99_999 });
    assert.equal(p.minutosSuap, 5);
    assert.equal(p.minutosMoodleEmail, 1440);
  });

  it("vence cada fonte pelo seu intervalo; nunca buscada não entra", () => {
    const agora = 100 * MIN;
    const ultimas = { suap: agora - 20 * MIN, moodle: agora - 15 * MIN, email: null };
    assert.deepEqual(fontesVencidas(ultimas, ATUALIZACAO_PADRAO, agora), ["moodle"]);
    assert.deepEqual(fontesVencidas({ ...ultimas, suap: agora - 30 * MIN }, ATUALIZACAO_PADRAO, agora), ["suap", "moodle"]);
  });

  it("desligada, nada vence", () => {
    const agora = 100 * MIN;
    const ultimas = { suap: 0, moodle: 0, email: 0 };
    assert.deepEqual(fontesVencidas(ultimas, { ...ATUALIZACAO_PADRAO, ativa: false }, agora), []);
  });

  it("guarda e lê as preferências", async () => {
    const banco = bancoEmMemoria();
    assert.deepEqual(await lerPreferenciasAtualizacao(banco), ATUALIZACAO_PADRAO);
    await gravarPreferenciasAtualizacao(banco, { ...ATUALIZACAO_PADRAO, minutosSuap: 60, aoVoltar: false });
    assert.deepEqual(await lerPreferenciasAtualizacao(banco), { ...ATUALIZACAO_PADRAO, minutosSuap: 60, aoVoltar: false });
  });
});
