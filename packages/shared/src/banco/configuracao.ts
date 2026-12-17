import { agora, type Banco } from "./banco.ts";

/** Chaves conhecidas da tabela `configuracao`. */
export type ChaveConfiguracao =
  | "semestreAtualId"
  | "instituicao"
  | "pastaMateriais"
  | "lembretesPadrao"
  | "suapServidor"
  | "emailInstitucional"
  | "moodleSite"
  /** Avisos que o aluno marcou como vistos, com o nível de cada um (ver regras/avisos). */
  | "avisosDispensados"
  /** Última lista de salas, notas e arquivos do Moodle (para abrir as telas sem esperar). */
  | "cacheMoodle"
  /** Quando a caixa "Enquanto você estava fora" foi fechada pela última vez. */
  | "ultimaVisita"
  /** O que vira notificação do Windows (ver regras/notificacoes). */
  | "notificacoes"
  /** Resumo da última busca do SUAP (quando, o que veio ou o erro): para achar problemas. */
  | "ultimaBuscaSuap"
  /** Se o app já perguntou sobre abrir junto com o Windows (a escolha em si fica no Windows). */
  | "inicioComWindowsPerguntado"
  /** Última leitura da aba "Atividades Complementares" do SUAP (ver importacao/atividadesComplementaresSuap). */
  | "atividadesComplementares"
  /** I.R.A. geral e de cada período, do SUAP (ver importacao/rendimentoSuap). */
  | "rendimentoSuap"
  /** Perfil do aluno: nome, matrícula, curso, ingresso... do SUAP (ver importacao/perfilSuap). */
  | "perfilSuap"
  /** Estágios do SUAP: cabeçalho e cada sub-aba, já em caixas (ver importacao/estagioSuap). */
  | "estagiosSuap"
  /** Caminho até a formatura: histórico, requisitos de conclusão e matriz do SUAP (ver importacao/formaturaSuap). */
  | "formaturaSuap"
  /** I.R.A. parcial: matérias escolhidas e notas corrigidas pelo aluno, por semestre (ver regras/ira). */
  | "iraParcial"
  /** Notas do Moodle que o aluno ligou (ou recusou) a avaliações do SUAP, por disciplina (ver moodle/avaliacoes). */
  | "escolhasNotasMoodle"
  /** Atualização automática com o app aberto: ligada, intervalos e ao voltar para a janela (ver regras/atualizacao). */
  | "atualizacaoAutomatica"
  /** "Quanto preciso tirar": o que o aluno escreveu à mão, por disciplina (ver regras/notaNecessaria). */
  | "notaNecessaria"
  /** Chat: número da última mensagem já avisada, por conversa (ver moodle/chat). */
  | "chatVisto"
  /** A caixa de mensagens do SUAP já foi lida uma vez (mesmo vazia). */
  | "caixaSuapLida"
  /** Rematrícula: as turmas que o aluno marcou, na ordem em que marcou (ver regras/rematricula). */
  | "rematricula";

/** Configurações gerais, guardadas como JSON numa tabela chave/valor. */
export const configuracao = {
  async ler<T>(banco: Banco, chave: ChaveConfiguracao): Promise<T | null> {
    const [linha] = await banco.selecionar<{ valor: string }>(
      "SELECT valor FROM configuracao WHERE chave = ?",
      [chave],
    );
    return linha ? (JSON.parse(linha.valor) as T) : null;
  },

  async gravar(banco: Banco, chave: ChaveConfiguracao, valor: unknown): Promise<void> {
    // "UPSERT": insere, ou atualiza se a chave já existe.
    await banco.executar(
      `INSERT INTO configuracao (chave, valor, atualizado_em) VALUES (?, ?, ?)
       ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`,
      [chave, JSON.stringify(valor), agora()],
    );
  },
};
