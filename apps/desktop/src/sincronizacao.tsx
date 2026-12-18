/**
 * Atualização de tudo (SUAP, Moodle e e-mail) ao abrir o app, no botão
 * Atualizar e, com o app aberto, de tempos em tempos e ao voltar para a
 * janela (intervalos em Configurações, ver `regras/atualizacao.ts`). Cada fonte roda por conta própria: uma que falhar não segura as
 * outras. O que vier de novo vira "novidade" no banco, para a caixa
 * "Enquanto você estava fora".
 *
 * Princípio do app: nada roda em segundo plano com o app fechado. Isto só
 * acontece enquanto a janela está aberta.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  calendario as repoCalendario,
  casarDisciplinaMoodle,
  casarNotasMoodle,
  configuracao,
  fontesVencidas,
  lerPreferenciasAtualizacao,
  lerPreferenciasNotificacao,
  lerEscolhasMoodle,
  horarios as repoHorarios,
  precisaBuscaCompleta,
  ErroBoletim,
  novidades,
  periodoConfere,
  semestres,
  codigoDoPeriodo,
  semestreEncerrado,
  sincronizarAnterior,
  sincronizarSuap,
  tarefas as repoTarefas,
  disciplinas as repoDisciplinas,
  gravarAtividadesComplementares,
  gravarFormaturaSuap,
  gravarRendimentoSuap,
  gravarPerfilSuap,
  lerPerfilSuap,
  gravarEstagiosSuap,
  lerEstagiosSuap,
  lerFormaturaGuardada,
  lerHistoricoSuap,
  lerMatrizSuap,
  lerRequisitosSuap,
  lerMensagensSuap,
  mensagensSuap,
  lerRendimentoSuap,
  lerAtividadesComplementares,
  type Banco,
  type Disciplina,
  type NovaNovidade,
} from "@better-student/shared";
import { useApp } from "./contexto";
import { CORES } from "./cores";
import { avisarNovidades, reprogramarLembretes } from "./notificacoes";
import { sincronizar as sincronizarEmail, estaConectado as emailConectado } from "./email/conexao";
import { conectarEscondido, estaConectado as moodleConectado, lerSiteMoodle, PRECISA_ENTRAR_SUAP } from "./moodle/api";
import { conferirChat, esquecerChat } from "./moodle/avisosChat";
import { buscarMoodle, gravarCacheMoodle, lerCacheMoodle, type CacheMoodle } from "./moodle/cache";
import { buscarBoletimNoSuap, buscarSuapEscondido, lerAnteriores, lerPacoteSuap, lerServidorSuap, temFormularioAberto, type PacoteSuap } from "./suap";

export type Fonte = "suap" | "moodle" | "email";

export type EstadoFonte =
  /** Não configurado (ou modo navegador): não aparece. */
  | { estado: "inativo" }
  | { estado: "buscando" }
  | { estado: "ok"; em: Date }
  /** SUAP: a sessão expirou; o aluno precisa entrar de novo (a janela aparece). */
  | { estado: "entrar" }
  | { estado: "erro"; mensagem: string };

/** Andamento da busca do SUAP (o passo atual e quanto já foi), para o anel do menu. */
export interface ProgressoSuap {
  passo: string;
  porcento: number;
}

interface Sincronizacao {
  fontes: Record<Fonte, EstadoFonte>;
  /** Só vale enquanto o SUAP está buscando. */
  progressoSuap: ProgressoSuap | null;
  buscando: boolean;
  /** Muda a cada atualização gravada: telas com listas próprias leem de novo. */
  versao: number;
  /** A primeira atualização desde que o app abriu já terminou. */
  primeiraFeita: boolean;
  atualizar: () => Promise<void>;
  /** Abre a janela do SUAP visível para o aluno entrar; ao terminar, grava tudo. */
  entrarNoSuap: () => Promise<void>;
  /** Busca de novo TUDO do SUAP (horários, calendário, critérios), não só o que muda. */
  buscarTudoDoSuap: () => Promise<void>;
  /** Atualiza só o Moodle (depois de conectar, ou no botão da aba Moodle). */
  atualizarMoodle: () => Promise<void>;
}

const ContextoSincronizacao = createContext<Sincronizacao | null>(null);

const INATIVO: EstadoFonte = { estado: "inativo" };

export function ProvedorSincronizacao({ children }: { children: ReactNode }) {
  const { banco, dados, instituicao, recarregar } = useApp();
  const [fontes, setFontes] = useState<Record<Fonte, EstadoFonte>>({ suap: INATIVO, moodle: INATIVO, email: INATIVO });
  const [versao, setVersao] = useState(0);
  const [primeiraFeita, setPrimeiraFeita] = useState(false);
  const rodando = useRef(false);
  const pararEspera = useRef<(() => void) | null>(null);

  const [progressoSuap, setProgressoSuap] = useState<ProgressoSuap | null>(null);
  const marcar = useCallback((fonte: Fonte, estado: EstadoFonte) => {
    // Cada busca do SUAP começa do zero no anel.
    if (fonte === "suap" && estado.estado === "buscando") setProgressoSuap({ passo: "", porcento: 0 });
    setFontes((f) => ({ ...f, [fonte]: estado }));
  }, []);

  // A janela do SUAP (escondida ou não) conta cada passo da busca.
  useEffect(() => {
    if (!isTauri()) return;
    let parar: (() => void) | null = null;
    let vivo = true;
    void listen<ProgressoSuap>("suap:progresso", (e) => setProgressoSuap(e.payload)).then((p) => {
      if (vivo) parar = p;
      else p();
    });
    return () => {
      vivo = false;
      parar?.();
    };
  }, []);
  const fontesRef = useRef(fontes);
  fontesRef.current = fontes;

  /**
   * Quando cada fonte foi buscada pela última vez (para a atualização
   * automática) e quais estão buscando agora (para não começar uma busca da
   * mesma fonte por cima da outra). Ficam em `useRef`: mudam sem redesenhar a tela.
   */
  const ultimas = useRef<Record<Fonte, number | null>>({ suap: null, moodle: null, email: null });
  const emAndamento = useRef(new Set<Fonte>());
  const rodar = useCallback(async (fonte: Fonte, buscar: () => Promise<void>) => {
    if (emAndamento.current.has(fonte)) return;
    emAndamento.current.add(fonte);
    // Conta a partir do começo: uma busca que falha não é repetida a cada minuto.
    ultimas.current[fonte] = Date.now();
    try {
      await buscar();
    } finally {
      emAndamento.current.delete(fonte);
    }
  }, []);

  /** Depois de gravar: as telas leem o banco de novo. */
  const avisarTelas = useCallback(async () => {
    await recarregar().catch(() => undefined);
    setVersao((v) => v + 1);
  }, [recarregar]);

  const aplicarPacote = useCallback(
    async (pacote: PacoteSuap) => {
      const semestre = await semestres.atual(banco);
      if (!semestre) throw new Error("sem semestre atual");
      const { boletim, extras } = lerPacoteSuap(pacote);
      await registrarBuscaSuap(banco, {
        etapa: "recebido",
        disciplinas: boletim.disciplinas.length,
        diarios: boletim.disciplinas.map((d) => d.diario),
        aulas: extras.aulas.map((a) => `${a.diario}:${a.aulas.length}`),
        materiais: extras.materiais.map((m) => `${m.diario}:${m.materiais.length}`),
        tabelasMateriais: (pacote.materiais ?? []).map((m) => `${m.diario}:${m.html.length}`),
      });
      // Semestres anteriores: cada um no seu semestre (criado se ainda não existe).
      // Um que falhar não segura o atual.
      for (const anterior of lerAnteriores(pacote)) {
        await sincronizarAnterior(banco, anterior, { regras: semestre, cores: CORES }).catch((erro) =>
          registrarBuscaSuap(banco, { etapa: "anterior", periodo: anterior.boletim.periodo, erro: mensagemDe(erro) }),
        );
      }
      // I.R.A.: o número oficial do SUAP; o app não calcula.
      if (pacote.rendimento) await gravarRendimentoSuap(banco, lerRendimentoSuap(pacote.rendimento)).catch(() => undefined);
      if (pacote.perfil) await gravarPerfilSuap(banco, lerPerfilSuap(pacote.perfil)).catch(() => undefined);
      // Estágios: sem o campo (busca falhou), fica o que já se tinha.
      if (typeof pacote.estagios === "string") await gravarEstagiosSuap(banco, lerEstagiosSuap(pacote.estagios)).catch(() => undefined);
      // Caminho até a formatura: o que não veio (a matriz só vem na busca completa) fica como estava.
      await gravarFormaturaSuap(banco, {
        historico: pacote.historico ? lerHistoricoSuap(pacote.historico) : null,
        requisitos: pacote.requisitos ? lerRequisitosSuap(pacote.requisitos) : null,
        matriz: pacote.matriz ? lerMatrizSuap(pacote.matriz) : null,
      }).catch(() => undefined);
      // Mensagens: uma página que não deu para ler não mexe no que já se tinha.
      const caixa = lerMensagensSuap(pacote.mensagens ?? []);
      const novasMensagens = caixa ? await mensagensSuap.gravar(banco, caixa).catch(() => []) : [];
      const querMensagens = (await lerPreferenciasNotificacao(banco)).mensagens;
      const doCorreio = (querMensagens ? novasMensagens : []).map((m): NovaNovidade => ({ tipo: "mensagem_suap", titulo: m.assunto, detalhe: m.remetente }));
      await novidades.registrar(banco, doCorreio);
      // Avisa já: um boletim de outro período, logo abaixo, não pode calar as mensagens.
      void avisarNovidades(banco, doCorreio);
      // Boletim de outro período (ex.: o semestre virou): não mistura sozinho.
      if (periodoConfere(boletim, semestre) === false) throw new Error("periodoDiferente");
      const r = await sincronizarSuap(banco, semestre, boletim, extras, { cores: CORES });
      await registrarBuscaSuap(banco, { etapa: "gravado", materiaisNovos: r.materiaisNovos.length });
      // Atividades complementares: avaliadas desde a última vez viram novidade.
      const avaliadas = pacote.atividades
        ? await gravarAtividadesComplementares(banco, lerAtividadesComplementares(pacote.atividades)).catch(() => [])
        : [];
      const doSuap = [
        ...novidadesDoSuap(r),
        ...avaliadas.map((l): NovaNovidade => ({ tipo: "atividade_complementar", titulo: l.atividade, detalhe: l.situacao })),
      ];
      await novidades.registrar(banco, doSuap);
      void avisarNovidades(banco, doSuap);
      await avisarTelas();
    },
    [banco, avisarTelas],
  );

  /**
   * Na primeira vez (ou se falta algo), a busca é completa; depois, só o que
   * muda ao longo do semestre (boletim, notas, datas de prova).
   */
  const buscaCompleta = useCallback(async (forcar: boolean) => {
    if (forcar) return true;
    const semestre = await semestres.atual(banco);
    if (!semestre) return true;
    const [lista, grade, eventos, formatura] = await Promise.all([
      repoDisciplinas.listar(banco, semestre.id),
      repoHorarios.listarDoSemestre(banco, semestre.id),
      repoCalendario.listar(banco, semestre.id),
      lerFormaturaGuardada(banco),
    ]);
    // A matriz curricular só vem na busca completa: sem ela, a próxima busca é completa.
    return precisaBuscaCompleta(lista, grade.length > 0, eventos.length > 0) || !formatura.matriz?.length;
  }, [banco]);

  /**
   * Semestres anteriores que já estão inteiros no app: a janela do SUAP pula
   * esses períodos. "Buscar tudo do SUAP de novo" busca todos outra vez.
   */
  const periodosConhecidos = useCallback(async (forcar: boolean) => {
    if (forcar) return [];
    const codigos: string[] = [];
    for (const s of await semestres.listar(banco)) {
      const codigo = codigoDoPeriodo(s);
      if (codigo && semestreEncerrado(await repoDisciplinas.listar(banco, s.id))) codigos.push(codigo);
    }
    return codigos;
  }, [banco]);

  const atualizarSuap = useCallback(async (forcarCompleta = false) => {
    const servidor = isTauri() ? await lerServidorSuap(banco) : null;
    if (!servidor) return marcar("suap", INATIVO);
    // O aluno está preenchendo um formulário do SUAP no app: a janela é uma só, então esta busca fica para depois.
    if (temFormularioAberto()) return;
    marcar("suap", { estado: "buscando" });
    await registrarBuscaSuap(banco, { etapa: "iniciado", escondida: true });
    try {
      const resposta = await buscarSuapEscondido(servidor, await buscaCompleta(forcarCompleta), await periodosConhecidos(forcarCompleta));
      if ("semSessao" in resposta) {
        await registrarBuscaSuap(banco, { etapa: "desistiu", motivo: resposta.semSessao });
        // Só a página de login pede para entrar; qualquer outra desistência é um erro, com o motivo.
        if (resposta.semSessao === "login") return marcar("suap", { estado: "entrar" });
        return marcar("suap", { estado: "erro", mensagem: `o SUAP não devolveu os dados (${resposta.semSessao})` });
      }
      await aplicarPacote(resposta.pacote);
      marcar("suap", { estado: "ok", em: new Date() });
    } catch (erro) {
      await registrarBuscaSuap(banco, { etapa: "erro", erro: mensagemDe(erro) });
      marcar("suap", { estado: "erro", mensagem: mensagemDe(erro) });
    }
  }, [banco, marcar, aplicarPacote, buscaCompleta, periodosConhecidos]);

  /** Mensagem nova no chat: uma pergunta leve ao Moodle. Falhar aqui não é erro para o aluno. */
  const verChat = useCallback(async () => {
    const site = isTauri() ? await lerSiteMoodle(banco) : null;
    if (!site || !(await moodleConectado(site).catch(() => false))) return esquecerChat();
    try {
      if (await conferirChat(banco, site)) setVersao((v) => v + 1);
    } catch {
      esquecerChat();
    }
  }, [banco]);

  const atualizarMoodle = useCallback(async () => {
    const site = isTauri() ? await lerSiteMoodle(banco) : null;
    if (!site) return marcar("moodle", INATIVO);
    if (!(await moodleConectado(site).catch(() => false))) {
      // Ainda sem chave: tenta entrar sozinho pelo SUAP, escondido.
      marcar("moodle", { estado: "buscando" });
      const falha = await conectarEscondido(banco, site);
      if (falha === PRECISA_ENTRAR_SUAP) return marcar("moodle", { estado: "entrar" });
      if (falha) return marcar("moodle", INATIVO);
    }
    marcar("moodle", { estado: "buscando" });
    try {
      const anterior = await lerCacheMoodle(banco);
      const { cache, atividades } = await buscarMoodle(site, anterior);
      const semestre = await semestres.atual(banco);
      const lista = semestre ? await repoDisciplinas.listar(banco, semestre.id) : [];
      const disciplinaDaSala = (salaId: number | null) => {
        const sala = cache.salas.find((s) => s.id === salaId);
        return sala ? (casarDisciplinaMoodle(sala, lista)?.id ?? null) : null;
      };

      const antes = new Set((await repoTarefas.listar(banco)).filter((t) => t.origem === "moodle").map((t) => t.origemId));
      await repoTarefas.importarMoodle(banco, atividades, (a) => disciplinaDaSala(a.disciplinaId));
      await gravarCacheMoodle(banco, cache);

      // Na primeira busca, tudo seria "novo": só vira novidade a partir da segunda.
      const avaliacao = await avaliacaoDaNota(banco, cache, lista, disciplinaDaSala);
      if (anterior) {
        const lista: NovaNovidade[] = [
          ...atividades
            .filter((a) => !antes.has(String(a.id)))
            .map((a): NovaNovidade => ({ tipo: "atividade_moodle", titulo: a.nome, detalhe: a.prazo, disciplinaId: disciplinaDaSala(a.disciplinaId) })),
          ...novidadesDoCache(anterior, cache, disciplinaDaSala, avaliacao),
        ];
        await novidades.registrar(banco, lista);
        void avisarNovidades(banco, lista);
      }
      await avisarTelas();
      marcar("moodle", { estado: "ok", em: new Date() });
      void verChat();
    } catch (erro) {
      marcar("moodle", { estado: "erro", mensagem: mensagemDe(erro) });
    }
  }, [banco, marcar, avisarTelas, verChat]);

  const atualizarEmail = useCallback(async () => {
    const endereco = isTauri() ? await configuracao.ler<string>(banco, "emailInstitucional") : null;
    if (!endereco || !(await emailConectado(endereco).catch(() => false))) return marcar("email", INATIVO);
    marcar("email", { estado: "buscando" });
    try {
      const { importantes } = await sincronizarEmail(banco, endereco);
      const doEmail = importantes.map((e): NovaNovidade => ({ tipo: "email", titulo: e.assunto || "(sem assunto)", detalhe: e.deNome || e.deEmail }));
      await novidades.registrar(banco, doEmail);
      void avisarNovidades(banco, doEmail);
      await avisarTelas();
      marcar("email", { estado: "ok", em: new Date() });
    } catch (erro) {
      marcar("email", { estado: "erro", mensagem: mensagemDe(erro) });
    }
  }, [banco, marcar, avisarTelas]);

  const atualizar = useCallback(async () => {
    if (rodando.current) return;
    rodando.current = true;
    try {
      await Promise.all([
        rodar("suap", () => atualizarSuap(false)),
        rodar("moodle", atualizarMoodle),
        rodar("email", atualizarEmail),
      ]);
    } finally {
      // Provas do SUAP e atividades do Moodle podem ter mudado: os lembretes do Windows acompanham.
      void reprogramarLembretes(banco).catch(() => undefined);
      rodando.current = false;
      setPrimeiraFeita(true);
    }
  }, [banco, rodar, atualizarSuap, atualizarMoodle, atualizarEmail]);

  /**
   * Atualização automática: busca só as fontes que já passaram do intervalo.
   * As preferências são lidas a cada vez, então o que o aluno muda em
   * Configurações vale na hora.
   */
  const atualizarVencidas = useCallback(async () => {
    if (rodando.current) return;
    const prefs = await lerPreferenciasAtualizacao(banco).catch(() => null);
    if (!prefs) return;
    // O chat é conferido a cada minuto (uma mensagem 15 minutos atrasada não serviria).
    if (prefs.ativa && fontesRef.current.moodle.estado === "ok") void verChat();
    const vencidas = fontesVencidas(ultimas.current, prefs, Date.now()).filter(
      // SUAP pedindo login: só o aluno resolve, pelo "Entrar no SUAP" do menu.
      (f) => !(f === "suap" && fontesRef.current.suap.estado === "entrar"),
    );
    if (vencidas.length === 0) return;
    const buscar: Record<Fonte, () => Promise<void>> = {
      suap: () => atualizarSuap(false),
      moodle: atualizarMoodle,
      email: atualizarEmail,
    };
    await Promise.all(vencidas.map((f) => rodar(f, buscar[f])));
    void reprogramarLembretes(banco).catch(() => undefined);
  }, [banco, rodar, atualizarSuap, atualizarMoodle, atualizarEmail, verChat]);

  const entrarNoSuap = useCallback(async () => {
    const servidor = await lerServidorSuap(banco);
    if (!servidor) return;
    pararEspera.current?.();
    marcar("suap", { estado: "buscando" });
    ultimas.current.suap = Date.now();
    await registrarBuscaSuap(banco, { etapa: "iniciado", escondida: false });
    try {
      pararEspera.current = await buscarBoletimNoSuap(
        servidor,
        (pacote) => {
          pararEspera.current = null;
          aplicarPacote(pacote)
            .then(() => marcar("suap", { estado: "ok", em: new Date() }))
            .catch(async (erro) => {
              await registrarBuscaSuap(banco, { etapa: "erro", erro: mensagemDe(erro) });
              marcar("suap", { estado: "erro", mensagem: mensagemDe(erro) });
            })
            // Com o SUAP aberto, o Moodle (que entra pelo SUAP) conecta sozinho.
            .finally(() => void atualizarMoodleRef.current());
        },
        await buscaCompleta(false),
        await periodosConhecidos(false),
        (falha) => {
          pararEspera.current = null;
          // Fechou a janela: volta ao "Entrar no SUAP". Deu erro: o painel
          // mostra o motivo, com "Tentar de novo".
          if (falha.tipo === "fechada") {
            marcar("suap", { estado: "entrar" });
            return;
          }
          void registrarBuscaSuap(banco, { etapa: "erro", erro: falha.mensagem, escondida: false });
          marcar("suap", { estado: "erro", mensagem: falha.mensagem });
        },
      );
    } catch (erro) {
      marcar("suap", { estado: "erro", mensagem: mensagemDe(erro) });
    }
  }, [banco, marcar, aplicarPacote, buscaCompleta, periodosConhecidos]);

  const atualizarMoodleRef = useRef(atualizarMoodle);
  atualizarMoodleRef.current = atualizarMoodle;

  const buscarTudoDoSuap = useCallback(async () => {
    if (rodando.current) return;
    rodando.current = true;
    try {
      await rodar("suap", () => atualizarSuap(true));
    } finally {
      rodando.current = false;
    }
  }, [rodar, atualizarSuap]);

  // Uma vez ao abrir o app, quando já existe semestre e faculdade escolhida.
  const comecou = useRef(false);
  const pronto = !!dados && !!instituicao;
  useEffect(() => {
    if (!pronto || comecou.current) return;
    comecou.current = true;
    void atualizar();
  }, [pronto, atualizar]);

  // Depois da primeira busca: confere a cada minuto o que já venceu e, ao
  // voltar para a janela (se o aluno quiser), busca o que passou do intervalo.
  // O Windows pode pausar o relógio de uma janela minimizada; a volta cobre isso.
  useEffect(() => {
    if (!primeiraFeita) return;
    const relogio = window.setInterval(() => void atualizarVencidas(), 60_000);
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      void lerPreferenciasAtualizacao(banco)
        .then((prefs) => (prefs.aoVoltar ? atualizarVencidas() : undefined))
        .catch(() => undefined);
    };
    window.addEventListener("focus", aoVoltar);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener("focus", aoVoltar);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [primeiraFeita, banco, atualizarVencidas]);

  useEffect(() => () => pararEspera.current?.(), []);

  const buscando = Object.values(fontes).some((f) => f.estado === "buscando");
  return (
    <ContextoSincronizacao.Provider value={{ fontes, progressoSuap: fontes.suap.estado === "buscando" ? progressoSuap : null, buscando, versao, primeiraFeita, atualizar, entrarNoSuap, buscarTudoDoSuap, atualizarMoodle }}>
      {children}
    </ContextoSincronizacao.Provider>
  );
}

export function useSincronizacao(): Sincronizacao {
  const contexto = useContext(ContextoSincronizacao);
  if (!contexto) throw new Error("useSincronizacao precisa estar dentro de <ProvedorSincronizacao>");
  return contexto;
}

/**
 * Guarda o que aconteceu na última busca do SUAP (cada etapa soma ao
 * registro). Só contagens e números de diário: nada de notas nem nomes.
 */
async function registrarBuscaSuap(banco: Banco, dados: Record<string, unknown>): Promise<void> {
  try {
    const anterior = dados.etapa === "iniciado" ? {} : ((await configuracao.ler<Record<string, unknown>>(banco, "ultimaBuscaSuap")) ?? {});
    await configuracao.gravar(banco, "ultimaBuscaSuap", { ...anterior, ...dados, [`em_${String(dados.etapa)}`]: new Date().toISOString() });
  } catch {
    // Registro de diagnóstico: nunca atrapalha a atualização.
  }
}

/** Erros conhecidos viram uma chave de texto ("periodoDiferente"); o resto, a mensagem. */
function mensagemDe(erro: unknown): string {
  if (erro instanceof ErroBoletim) return `boletim.${erro.motivo}`;
  return erro instanceof Error ? erro.message : String(erro);
}

function novidadesDoSuap(r: Awaited<ReturnType<typeof sincronizarSuap>>): NovaNovidade[] {
  return [
    ...r.provas.novas.map((a): NovaNovidade => ({ tipo: "prova_suap", titulo: a.titulo, detalhe: a.data, disciplinaId: a.disciplinaId })),
    ...r.provas.remarcadas.map((a): NovaNovidade => ({ tipo: "prova_remarcada", titulo: a.titulo, detalhe: a.data, disciplinaId: a.disciplinaId })),
    ...r.provas.removidas.map((titulo): NovaNovidade => ({ tipo: "prova_removida", titulo })),
    ...r.notasNovas.map((n): NovaNovidade => ({ tipo: "nota", titulo: n.descricao, detalhe: String(n.nota), disciplinaId: n.disciplinaId })),
    ...r.materiaisNovos.map((m): NovaNovidade => ({ tipo: "material_suap", titulo: m.material.descricao, disciplinaId: m.disciplinaId })),
  ];
}

/** Arquivos postados e notas lançadas no Moodle desde a busca anterior. */
/**
 * Para o aviso de nota nova do Moodle: de qual avaliação do SUAP ela é
 * ("P2 (Segunda avaliação)"), quando o app tem certeza (ou o aluno escolheu).
 */
async function avaliacaoDaNota(
  banco: Banco,
  cache: CacheMoodle,
  disciplinas: readonly Disciplina[],
  disciplinaDaSala: (salaId: number) => string | null,
): Promise<(salaId: number, notaId: number) => string | null> {
  const escolhas = await lerEscolhasMoodle(banco).catch((): Awaited<ReturnType<typeof lerEscolhasMoodle>> => ({}));
  return (salaId, notaId) => {
    const id = disciplinaDaSala(salaId);
    const d = disciplinas.find((x) => x.id === id);
    if (!d) return null;
    const c = casarNotasMoodle(d.suap?.detalhe, cache.notas[salaId] ?? [], escolhas[d.id]).find(
      (x) => x.moodleId === notaId && x.confianca !== "media",
    );
    return c ? `${c.sigla}${c.descricao ? ` (${c.descricao})` : ""}` : null;
  };
}

function novidadesDoCache(
  anterior: CacheMoodle,
  atual: CacheMoodle,
  disciplinaDaSala: (salaId: number) => string | null,
  avaliacao: (salaId: number, notaId: number) => string | null = () => null,
): NovaNovidade[] {
  const lista: NovaNovidade[] = [];
  for (const sala of atual.salas) {
    const disciplinaId = disciplinaDaSala(sala.id);
    // Sala que não existia antes (ex.: inscrição nova): não inunda a caixa.
    const arquivosAntes = anterior.arquivos[sala.id];
    if (arquivosAntes) {
      const vistos = new Set(arquivosAntes.map((a) => a.url));
      for (const a of atual.arquivos[sala.id] ?? []) {
        if (!vistos.has(a.url)) lista.push({ tipo: "arquivo_moodle", titulo: a.nome, detalhe: a.recurso, disciplinaId });
      }
    }
    const notasAntes = anterior.notas[sala.id];
    if (notasAntes) {
      const antes = new Map(notasAntes.map((n) => [n.id, n.nota]));
      for (const n of atual.notas[sala.id] ?? []) {
        if (n.nota !== null && antes.get(n.id) !== n.nota) {
          const sigla = avaliacao(sala.id, n.id);
          lista.push({ tipo: "nota", titulo: sigla ? `${sigla}: ${n.nome}` : n.nome, detalhe: n.maxima !== null ? `${n.nota}/${n.maxima}` : String(n.nota), disciplinaId });
        }
      }
    }
  }
  return lista;
}

