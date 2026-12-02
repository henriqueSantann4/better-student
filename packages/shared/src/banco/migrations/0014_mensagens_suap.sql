-- Better Student: cópia local da caixa de mensagens do SUAP.
--
-- O original fica no SUAP. "lida" junta o que está lido lá com o que o aluno
-- marcou no app (marcar no app não muda o SUAP). "corpo" fica vazio até o
-- aluno abrir a mensagem: o app nunca baixa o texto sozinho, porque abrir a
-- página de uma mensagem pode marcá-la como lida no SUAP.
CREATE TABLE mensagem_suap (
  id         TEXT PRIMARY KEY,
  remetente  TEXT NOT NULL DEFAULT '',
  assunto    TEXT NOT NULL DEFAULT '',
  data       TEXT,
  lida       INTEGER NOT NULL DEFAULT 0 CHECK (lida IN (0, 1)),
  corpo      TEXT,
  baixada_em TEXT NOT NULL
);
CREATE INDEX idx_mensagem_suap_data ON mensagem_suap(data DESC);
