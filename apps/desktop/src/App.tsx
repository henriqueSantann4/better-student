import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Banco } from "@better-student/shared";
import { abrirBanco } from "./banco";
import { NoSemestreVisto, ProvedorApp, useApp } from "./contexto";
import { ContextoIrPara, destacar } from "./navegacao";
import { ehDuplicado } from "./formatos";
import { Agenda } from "./telas/Agenda";
import { Configuracoes } from "./telas/Configuracoes";
import { CriarSemestre } from "./telas/CriarSemestre";
import { Email } from "./telas/Email";
import { EscolherInstituicao } from "./telas/EscolherInstituicao";
import { Faltas } from "./telas/Faltas";
import { Grade } from "./telas/Grade";
import { Inicio } from "./telas/Inicio";
import { Materiais } from "./telas/Materiais";
import { ChatMoodle } from "./telas/ChatMoodle";
import { Mensagens } from "./telas/Mensagens";
import { Moodle } from "./telas/Moodle";
import { Notas } from "./telas/Notas";
import { Suap } from "./telas/Suap";
import { CaixaNovidades, PainelAtualizar } from "./telas/Novidades";
import { PerguntaInicioWindows } from "./telas/PerguntaInicioWindows";
import { precisaPerguntarInicio } from "./inicioWindows";
import { ProvedorSincronizacao } from "./sincronizacao";

// Ordem do menu, por importância no dia a dia (escolhida pelo Antonio em 01/12/2026).
const SECOES = ["inicio", "moodle", "materiais", "mensagens", "chat", "email", "faltas", "notas", "agenda", "grade", "suap", "configuracoes"] as const;
type Secao = (typeof SECOES)[number];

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
  const { banco, dados, instituicao } = useApp();
  const [secao, setSecao] = useState<Secao | null>(null);
  const [versaoNucleo, setVersaoNucleo] = useState<string | null>(null);
  // E-mail a abrir quando o Início leva para a tela de E-mail.
  const [emailAlvo, setEmailAlvo] = useState<string | null>(null);
  // Mensagem do SUAP a abrir quando o Início leva para Mensagens.
  const [mensagemAlvo, setMensagemAlvo] = useState<string | null>(null);
  // Matéria a mostrar em Atividades quando um "Abrir" (Agenda, Início) leva para lá.
  const [atividadesAlvo, setAtividadesAlvo] = useState<string | null>(null);
  // Matéria cuja pasta abre em Materiais (um arquivo novo dela, no Início).
  const [materiaisAlvo, setMateriaisAlvo] = useState<string | null>(null);
  const irPara = (destino: Secao, alvo?: string, destaque?: string[]) => {
    setMensagemAlvo(destino === "mensagens" ? (alvo ?? null) : null);
    setEmailAlvo(destino === "email" ? (alvo ?? null) : null);
    setAtividadesAlvo(destino === "moodle" ? (alvo ?? null) : null);
    setMateriaisAlvo(destino === "materiais" ? (alvo ?? null) : null);
    setSecao(destino);
    if (destaque) destacar(destaque);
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

  const secaoAtiva: Secao = secao ?? "grade";

  return (
    <div className="layout">
      <nav className="menu">
        <strong className="logo">{t("app.nome")}</strong>
        {dados && (
          <span className="menu-semestre suave">
            {instituicao ? `${dados.semestre.nome} · ${instituicao.perfil.sigla}${instituicao.campus ? ` ${instituicao.campus.nome}` : ""}` : dados.semestre.nome}
          </span>
        )}
        {pronto && <PainelAtualizar aoTerminarComNovidades={() => setCaixa("aberta")} />}
        {/* Na pergunta inicial (faculdade), o menu fica escondido: ela vem antes de tudo. */}
        {instituicao !== null && SECOES.map((s) => (
          <button
            key={s}
            type="button"
            className={`menu-item ${s === secaoAtiva ? "ativo" : ""}`}
            aria-current={s === secaoAtiva ? "page" : undefined}
            onClick={() => irPara(s)}
          >
            {t(`menu.${s}`)}
          </button>
        ))}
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
          <Configuracoes />
        ) : dados === null ? (
          <CriarSemestre />
        ) : secaoAtiva === "inicio" ? (
          <Inicio aoIr={irPara} />
        ) : secaoAtiva === "agenda" ? (
          <Agenda />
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
        ) : secaoAtiva === "materiais" ? (
          <NoSemestreVisto>
            <Materiais disciplinaId={materiaisAlvo} key={materiaisAlvo ?? "materiais"} />
          </NoSemestreVisto>
        ) : secaoAtiva === "suap" ? (
          <Suap />
        ) : secaoAtiva === "mensagens" ? (
          <Mensagens abrirId={mensagemAlvo} key={mensagemAlvo ?? "mensagens"} />
        ) : secaoAtiva === "chat" ? (
          <ChatMoodle />
        ) : secaoAtiva === "email" ? (
          <Email abrirId={emailAlvo} key={emailAlvo ?? "email"} />
        ) : (
          <Moodle disciplinaId={atividadesAlvo} key={atividadesAlvo ?? "moodle"} />
        )}
        </ContextoIrPara.Provider>
      </main>
      {pronto && pergunta === "perguntar" && <PerguntaInicioWindows aoResponder={() => setPergunta("feita")} />}
      {pronto && caixa === "aberta" && <CaixaNovidades aoFechar={() => setCaixa("vista")} aoIr={setSecao} />}
    </div>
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
