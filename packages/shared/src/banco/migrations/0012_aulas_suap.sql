-- Better Student: dias de aula e faltas de cada dia, das "Aulas Ministradas"
-- da Turma Virtual do SUAP. É com isso que as faltas são contadas em DIAS
-- (quantas aulas vale cada dia, em quantos dias o aluno faltou, quantos
-- dias ainda faltam), sem deduzir nada da grade. Atualizado a cada busca.

ALTER TABLE disciplina ADD COLUMN suap_aulas TEXT; -- JSON: AulaSuap[]; NULL = ainda não buscado
