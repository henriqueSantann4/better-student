-- Better Student: materiais de aula das Turmas Virtuais do SUAP (a lista;
-- os arquivos ficam na pasta da disciplina, quando o aluno baixa).
-- Atualizado a cada busca, como as Aulas Ministradas.

ALTER TABLE disciplina ADD COLUMN suap_materiais TEXT; -- JSON: MaterialSuap[]; NULL = ainda não buscado
