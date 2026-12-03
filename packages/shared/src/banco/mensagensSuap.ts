import type { CaixaSuap, MensagemSuap } from "../importacao/mensagensSuap.ts";
import { configuracao } from "./configuracao.ts";
import { agora, paraBooleano, type Banco } from "./banco.ts";

interface Linha {
  id: string;
  remetente: string;
  assunto: string;
  data: string | null;
  lida: number;
}

/** Cópia local da caixa de mensagens do SUAP (ver migration 0014). */
export const mensagensSuap = {
  async listar(banco: Banco): Promise<MensagemSuap[]> {
    const linhas = await banco.selecionar<Linha>("SELECT id, remetente, assunto, data, lida FROM mensagem_suap ORDER BY data DESC, id DESC");
    return linhas.map((l) => ({ id: l.id, remetente: l.remetente, assunto: l.assunto, data: l.data, lida: paraBooleano(l.lida) }));
  },

  /**
   * Grava a caixa e devolve as mensagens novas ainda não lidas. Na primeira
   * vez nada é novo (seria a caixa inteira). Lida no app continua lida, mesmo
   * que no SUAP ainda não esteja. Se a caixa veio inteira, o que não está
   * mais lá (foi para a lixeira) sai do app também.
   */
  async gravar(banco: Banco, caixa: CaixaSuap): Promise<MensagemSuap[]> {
    const antes = await mensagensSuap.listar(banco);
    const conhecidas = new Map(antes.map((m) => [m.id, m]));
    const momento = agora();
    for (const m of caixa.mensagens) {
      const velha = conhecidas.get(m.id);
      // Nada mudou: não grava de novo (a caixa vem inteira a cada atualização).
      if (velha && velha.assunto === m.assunto && velha.remetente === m.remetente && (velha.lida || !m.lida)) continue;
      await banco.executar(
        `INSERT INTO mensagem_suap (id, remetente, assunto, data, lida, baixada_em) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET remetente = excluded.remetente, assunto = excluded.assunto,
           lida = MAX(mensagem_suap.lida, excluded.lida)`,
        [m.id, m.remetente, m.assunto, m.data, m.lida ? 1 : 0, momento],
      );
    }
    if (caixa.inteira) {
      const ficam = new Set(caixa.mensagens.map((m) => m.id));
      for (const m of antes) if (!ficam.has(m.id)) await banco.executar("DELETE FROM mensagem_suap WHERE id = ?", [m.id]);
    }
    // Caixa que já foi lida vazia: a primeira mensagem dela é nova de verdade.
    const jaLida = antes.length > 0 || (await configuracao.ler<boolean>(banco, "caixaSuapLida")) === true;
    if (!jaLida || antes.length === 0) await configuracao.gravar(banco, "caixaSuapLida", true);
    return !jaLida ? [] : caixa.mensagens.filter((m) => !m.lida && !conhecidas.has(m.id));
  },

  /** O texto já guardado de uma mensagem; `null` = ainda não foi aberta. */
  async texto(banco: Banco, id: string): Promise<string | null> {
    const [linha] = await banco.selecionar<{ corpo: string | null }>("SELECT corpo FROM mensagem_suap WHERE id = ?", [id]);
    return linha?.corpo ?? null;
  },

  /** Os textos já guardados, por mensagem (para a busca). */
  async textos(banco: Banco): Promise<Map<string, string>> {
    const linhas = await banco.selecionar<{ id: string; corpo: string }>("SELECT id, corpo FROM mensagem_suap WHERE corpo IS NOT NULL");
    return new Map(linhas.map((l) => [l.id, l.corpo]));
  },

  /** Guarda o texto: da próxima vez abre na hora, até sem internet. */
  async gravarTexto(banco: Banco, id: string, corpo: string): Promise<void> {
    await banco.executar("UPDATE mensagem_suap SET corpo = ?, lida = 1 WHERE id = ?", [corpo, id]);
  },

  /** Marca só no app; o SUAP não muda. */
  async marcarLida(banco: Banco, id: string): Promise<void> {
    await banco.executar("UPDATE mensagem_suap SET lida = 1 WHERE id = ?", [id]);
  },
};
