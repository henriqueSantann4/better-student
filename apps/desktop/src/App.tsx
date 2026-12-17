import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { temRecurso, type Banco, type RecursoAcademico } from "@better-student/shared";
import { abrirBanco } from "./banco";
import { NoSemestreVisto, ProvedorApp, useApp } from "./contexto";
import { ContextoIrPara, destacar } from "./navegacao";
import { ehDuplicado } from "./formatos";
import type { DestinoBusca } from "./busca";
import { Agenda } from "./telas/Agenda";
import { BuscaTudo } from "./telas/BuscaTudo";
import { Configuracoes } from "./telas/Configuracoes";
import { CriarSemestre } from "./telas/CriarSemestre";
import { Email } from "./telas/Email";
import { EscolherInstituicao } from "./telas/EscolherInstituicao";
import { Faltas } from "./telas/Faltas";
import { Grade } from "./telas/Grade";
import { Inicio } from "./telas/Inicio";
import { Materiais } from "./telas/Materiais";
import { Materias } from "./telas/Materias";
import { ChatMoodle } from "./telas/ChatMoodle";
import { Mensagens } from "./telas/Mensagens";
import { Moodle } from "./telas/Moodle";
import { Notas } from "./telas/Notas";
import { Suap } from "./telas/Suap";
import { Rematricula } from "./telas/Rematricula";
import { Formatura } from "./telas/Formatura";
import { Estagio } from "./telas/Estagio";
import { CaixaNovidades, PainelAtualizar } from "./telas/Novidades";
import { PerguntaInicioWindows } from "./telas/PerguntaInicioWindows";
import { precisaPerguntarInicio } from "./inicioWindows";
import { ProvedorSincronizacao } from "./sincronizacao";
import { IconeAtencao, IconeMenu } from "./telas/IconeMenu";
import { useEstagios } from "./estagios";
import { relatoriosPendentes } from "@better-student/shared";
import { IconePessoa, iniciais, nomeCurto, Perfil, usePerfil } from "./telas/Perfil";

// Ordem do menu, por importância no dia a dia (escolhida pelo Antonio em 01/12/2026).
// "materias" logo abaixo de Atividades (pedido do Antonio em 04/12/2026).
// "rematricula" logo abaixo das Horas complementares (pedido do Antonio em 08/12/2026), e o caminho até a formatura depois dela.
// "estagio" logo abaixo das Horas complementares (pedido do Antonio em 17/12/2026).
const SECOES = ["inicio", "moodle", "materias", "materiais", "mensagens", "chat", "email", "faltas", "notas", "agenda", "grade", "suap", "estagio", "rematricula", "formatura", "configuracoes"] as const;
// "perfil" não fica na lista: abre pelo rodapé do menu, com o nome do aluno.
type Secao = (typeof SECOES)[number] | "perfil";

// Abas que só têm dados vindos do sistema acadêmico (não dá para preencher à mão).
// Quando o sistema da faculdade ainda não entrega o recurso, a aba fica cinza no menu.
const RECURSO_DA_SECAO: Partial<Record<Secao, RecursoAcademico>> = {
  suap: "horasComplementares",
  mensagens: "mensagens",
  rematricula: "rematricula",
  formatura: "formatura",
  estagio: "estagio",
};

export function App() {
  const { t } = useTranslation();
  const [banco, setBanco] = useState<Banco | null>(null);
  const [erro, setErro] = useState<unknown>(null);

  useEffect(() => {
    abrirBanco().then(setBanco).catch(setErro);
  }, []);

  if (erro) {
    return (
      <main className="conteudo">
        <p className="aviso">
          {t("app.erroBanco")} {String(erro)}
        </p>
      </main>
    );
  }
  if (!banco) return <main className="conteudo suave">{t("app.carregando")}</main>;

  return (
    <ProvedorApp banco={banco}>
      <ProvedorSincronizacao>
        <Layout />
      </ProvedorSincronizacao>
    </ProvedorApp>
  );
}

function Layout() {
  const { t } = useTranslation();
  const { banco, dados, instituicao, vistos, verSemestre, semestreAtualId } = useApp();
  // Relatório de estágio pendente: símbolo de atenção na aba Estágio do menu.
  const estagios = useEstagios();
  const estagioPendente = relatoriosPendentes(estagios?.estagios ?? []).length > 0;
  const [secao, setSecao] = useState<Secao | null>(null);
  const [versaoNucleo, setVersaoNucleo] = useState<string | null>(null);
  // E-mail a abrir quando o Início leva para a tela de E-mail.
  const [emailAlvo, setEmailAlvo] = useState<string | null>(null);
  // Mensagem do SUAP a abrir quando o Início leva para Mensagens.
  const [mensagemAlvo, setMensagemAlvo] = useState<string | null>(null);
  // Matéria a mostrar em Atividades quando um "Abrir" (Agenda, Início) leva para lá.
  const [atividadesAlvo, setAtividadesAlvo] = useState<string | null>(null);
  // Matéria cuja página abre em Matérias (busca, Início).
  const [materiaAlvo, setMateriaAlvo] = useState<string | null>(null);
  // Matéria cuja pasta abre em Materiais (um arquivo novo dela, no Início).
  const [materiaisAlvo, setMateriaisAlvo] = useState<string | null>(null);
  // O que a busca mandou abrir, com um número que muda a cada vez (para abrir de novo o mesmo).
  const [daBusca, setDaBusca] = useState<{ vez: number; destino: DestinoBusca } | null>(null);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const indisponivel = (s: Secao) => {
    const recurso = RECURSO_DA_SECAO[s];
    return !!recurso && !!instituicao && !temRecurso(instituicao.sistemas.academico, recurso);
  };
  const irPara = (destino: Secao, alvo?: string, destaque?: string[]) => {
    if (indisponivel(destino)) return;
    setMensagemAlvo(destino === "mensagens" ? (alvo ?? null) : null);
    setEmailAlvo(destino === "email" ? (alvo ?? null) : null);
    setAtividadesAlvo(destino === "moodle" ? (alvo ?? null) : null);
    setMateriaisAlvo(destino === "materiais" ? (alvo ?? null) : null);
    setMateriaAlvo(destino === "materias" ? (alvo ?? null) : null);
    setDaBusca(null);
    setSecao(destino);
    if (destaque) destacar(destaque);
  };
  const abrirDaBusca = (d: DestinoBusca) => {
    setBuscaAberta(false);
    // Notas, Faltas, Grade e Materiais mostram o semestre do item.
    verSemestre(d.semestreId && d.semestreId !== semestreAtualId ? d.semestreId : null);
    irPara(d.secao, d.alvo, d.destaque);
    setDaBusca((antes) => ({ vez: (antes?.vez ?? 0) + Date.now(), destino: d }));
  };
  // A caixa "Enquanto você estava fora" abre uma vez, junto com o app.
  const [caixa, setCaixa] = useState<"fechada" | "aberta" | "vista">("fechada");
  const pronto = !!dados && !!instituicao;
  // Antes dela, uma vez só na vida do app: abrir junto com o Windows?
  const [pergunta, setPergunta] = useState<"carregando" | "perguntar" | "feita">("carregando");
  useEffect(() => {
    if (!pronto || pergunta !== "carregando") return;
    precisaPerguntarInicio(banco)
      .then((precisa) => setPergunta(precisa ? "perguntar" : "feita"))
      .catch(() => setPergunta("feita"));
  }, [pronto, pergunta, banco]);
  useEffect(() => {
    if (pronto && pergunta === "feita" && caixa === "fechada") setCaixa("aberta");
  }, [pronto, pergunta, caixa]);

  useEffect(() => {
    if (!isTauri()) return;
    invoke<string>("versao_nucleo").then(setVersaoNucleo).catch(console.error);
  }, []);

  // A tela inicial é escolhida uma vez só, quando os dados chegam: Faltas no
  // dia a dia, ou Grade se ainda não há disciplinas (é por onde se começa).
  // Escolher só uma vez evita que a tela "pule" quando a primeira disciplina
  // é cadastrada.
  useEffect(() => {
    if (secao === null && dados !== undefined) {
      setSecao(dados && dados.disciplinas.length > 0 ? "inicio" : "grade");
    }
  }, [dados, secao]);

  // Ctrl+K abre e fecha a busca, de qualquer tela.
  useEffect(() => {
    if (!pronto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscaAberta((aberta) => !aberta);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [pronto]);

  const secaoAtiva: Secao = secao === null ? "grade" : indisponivel(secao) ? "inicio" : secao;
  const vez = daBusca?.vez ?? "";

  // Abriu uma aba que estava fora da parte visível do menu (pela busca, pelo
  // Início): rola o menu até ela, para o aluno ver onde está.
  const abas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    abas.current?.querySelector(".menu-item.ativo")?.scrollIntoView({ block: "nearest" });
  }, [secaoAtiva]);

  return (
    <div className="layout">
      <nav className="menu">
        <strong className="logo">{t("app.nome")}</strong>
        {dados && (
          <span className="menu-semestre suave">
            {instituicao ? `${dados.semestre.nome} · ${instituicao.perfil.sigla}${instituicao.campus ? ` ${instituicao.campus.nome}` : ""}` : dados.semestre.nome}
          </span>
        )}
        {pronto && (
          <button type="button" className="botao menu-buscar" onClick={() => setBuscaAberta(true)}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M16.5 16.5L21 21" />
            </svg>
            <span>{t("busca.botao")}</span>
            <kbd className="pequeno suave">Ctrl K</kbd>
          </button>
        )}
        {pronto && <PainelAtualizar aoTerminarComNovidades={() => setCaixa("aberta")} />}
        {/* Na pergunta inicial (faculdade), o menu fica escondido: ela vem antes de tudo.
            As abas rolam sozinhas quando a janela é baixa demais para todas
            (tela grande com resolução baixa, ou janela pequena); o topo e o
            rodapé do menu ficam parados. */}
        <div className="menu-abas" ref={abas}>
        {instituicao !== null &&
          SECOES.map((s) => {
            const fora = indisponivel(s);
            const sistema = instituicao?.sistemas.academico;
            return (
              <button
                key={s}
                type="button"
                className={`menu-item ${s === secaoAtiva ? "ativo" : ""} ${fora ? "indisponivel" : ""}`}
                aria-current={s === secaoAtiva ? "page" : undefined}
                // Cinza e sem efeito, mas continua recebendo foco para a dica explicar o porquê.
                aria-disabled={fora || undefined}
                title={
                  fora
                    ? sistema
                      ? t("menu.indisponivel", { sistema: sistema.nome })
                      : t("menu.indisponivelSemSistema")
                    : undefined
                }
                onClick={() => irPara(s)}
              >
                <IconeMenu nome={s} />
                <span>{t(`menu.${s}`)}</span>
                {s === "estagio" && estagioPendente && !fora && <IconeAtencao dica={t("menu.estagioPendente")} className="no-menu" />}
              </button>
            );
          })}
        </div>
        {instituicao && dados && <BotaoPerfil ativo={secaoAtiva === "perfil"} aoAbrir={() => irPara("perfil")} />}
        <span className="menu-rodape suave">
          {versaoNucleo ? t("app.versaoNucleo", { versao: versaoNucleo }) : t("app.modoNavegador")}
        </span>
      </nav>
      <main className="conteudo">
        <ContextoIrPara.Provider value={irPara}>
        <AvisoErro />
        {dados === undefined || instituicao === undefined ? (
          <p className="suave">{t("app.carregando")}</p>
        ) : instituicao === null ? (
          // Primeiro acesso: a faculdade vem antes de tudo, porque preenche o resto.
          <EscolherInstituicao />
        ) : secaoAtiva === "configuracoes" ? (
          <Configuracoes abaInicial={daBusca?.destino.aba ?? null} key={`config${vez}`} />
        ) : dados === null ? (
          <CriarSemestre />
        ) : secaoAtiva === "perfil" ? (
          <Perfil />
        ) : secaoAtiva === "inicio" ? (
          <Inicio aoIr={irPara} />
        ) : secaoAtiva === "agenda" ? (
          <Agenda diaInicial={daBusca?.destino.dia ?? null} key={`agenda${vez}`} />
        ) : secaoAtiva === "grade" ? (
          <NoSemestreVisto>
            <Grade />
          </NoSemestreVisto>
        ) : secaoAtiva === "faltas" ? (
          <NoSemestreVisto>
            <Faltas />
          </NoSemestreVisto>
        ) : secaoAtiva === "notas" ? (
          <NoSemestreVisto>
            <Notas aoIrAgenda={() => setSecao("agenda")} />
          </NoSemestreVisto>
        ) : secaoAtiva === "materias" ? (
          <NoSemestreVisto>
            <Materias disciplinaId={materiaAlvo} aoAbrir={abrirDaBusca} key={`${vistos?.semestre.id}${materiaAlvo ?? "materias"}${vez}`} />
          </NoSemestreVisto>
        ) : secaoAtiva === "materiais" ? (
          <NoSemestreVisto>
            <Materiais disciplinaId={materiaisAlvo} key={`${vistos?.semestre.id}${materiaisAlvo ?? "materiais"}${vez}`} />
          </NoSemestreVisto>
        ) : secaoAtiva === "suap" ? (
          <Suap />
        ) : secaoAtiva === "rematricula" ? (
          <Rematricula />
        ) : secaoAtiva === "formatura" ? (
          <Formatura />
        ) : secaoAtiva === "estagio" ? (
          <Estagio />
        ) : secaoAtiva === "mensagens" ? (
          <Mensagens abrirId={mensagemAlvo} key={`${mensagemAlvo ?? "mensagens"}${vez}`} />
        ) : secaoAtiva === "chat" ? (
          <ChatMoodle abrir={daBusca?.destino.chat ?? null} key={`chat${vez}`} />
        ) : secaoAtiva === "email" ? (
          <Email abrirId={emailAlvo} key={`${emailAlvo ?? "email"}${vez}`} />
        ) : (
          <Moodle disciplinaId={atividadesAlvo} key={`${atividadesAlvo ?? "moodle"}${vez}`} />
        )}
        </ContextoIrPara.Provider>
      </main>
      {pronto && buscaAberta && <BuscaTudo aoIr={abrirDaBusca} aoFechar={() => setBuscaAberta(false)} />}
      {pronto && pergunta === "perguntar" && <PerguntaInicioWindows aoResponder={() => setPergunta("feita")} />}
      {pronto && caixa === "aberta" && <CaixaNovidades aoFechar={() => setCaixa("vista")} aoIr={setSecao} />}
    </div>
  );
}

/** Rodapé do menu: iniciais, nome e matrícula; abre o Perfil. Sem o perfil do SUAP, só "Perfil". */
function BotaoPerfil({ ativo, aoAbrir }: { ativo: boolean; aoAbrir: () => void }) {
  const { t } = useTranslation();
  const perfil = usePerfil()?.perfil ?? null;
  return (
    <button
      type="button"
      className={`menu-perfil ${ativo ? "ativo" : ""}`}
      aria-current={ativo ? "page" : undefined}
      onClick={aoAbrir}
      title={perfil?.nome ?? undefined}
    >
      <span className="perfil-avatar" aria-hidden="true">
        {iniciais(perfil?.nome) || <IconePessoa />}
      </span>
      <span className="menu-perfil-texto">
        <strong>{perfil?.nome ? nomeCurto(perfil.nome) : t("perfil.titulo")}</strong>
        {perfil?.matricula && <span className="pequeno suave">{perfil.matricula}</span>}
      </span>
    </button>
  );
}

function AvisoErro() {
  const { t } = useTranslation();
  const { erro, limparErro } = useApp();
  if (!erro) return null;
  const mensagem = ehDuplicado(erro) ? t("faltas.duplicada") : t("comum.erro", { mensagem: String(erro) });
  return (
    <div className="aviso faixa" role="alert">
      <span>{mensagem}</span>
      <button type="button" className="botao-icone" onClick={limparErro} aria-label={t("comum.fechar")}>
        ×
      </button>
    </div>
  );
}
