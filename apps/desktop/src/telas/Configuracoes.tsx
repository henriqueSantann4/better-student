import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  configuracao,
  academicoIntegrado,
  gravarEscolhaInstituicao,
  gravarPreferenciasAtualizacao,
  lerPreferenciasAtualizacao,
  MINUTOS_MAXIMO,
  MINUTOS_MINIMO,
  type PreferenciasAtualizacao,
  gravarLembretesPadrao,
  gravarPreferenciasNotificacao,
  lerPreferenciasNotificacao,
  type PreferenciasNotificacao,
  lerLembretesPadrao,
  semestres,
  TIPOS_TAREFA,
  type EscolhaInstituicao,
  type LembretesPorTipo,
  type RegrasAcademicas,
  type Semestre,
} from "@better-student/shared";
import { isTauri } from "@tauri-apps/api/core";
import { notificacoesDisponiveis, notificar, reprogramarLembretes } from "../notificacoes";
import { useSincronizacao } from "../sincronizacao";
import { useApp } from "../contexto";
import { conexaoDisponivel, desconectar as desconectarEmail, estaConectado as emailConectado } from "../email/conexao";
import { formatarNota } from "../formatos";
import { PERFIS } from "../instituicoes";
import { desconectar as desconectarMoodle, estaConectado as moodleConectado, moodleDisponivel } from "../moodle/api";
import { caminhoCompleto, materiaisDisponivel, pastaPadrao } from "../materiais";
import { aplicarDestaque, aplicarTema, destaqueSalvo, DESTAQUES, temaSalvo, TEMAS, type Destaque, type Tema } from "../tema";
import { inicioDisponivel, inicioLigado, ligarInicio } from "../inicioWindows";
import { SeletorInstituicao } from "./EscolherInstituicao";
import { CaixaMarcar } from "./CaixaMarcar";

/** Pasta sugerida para os materiais (o caminho real é resolvido no Windows). */
const PASTA_PADRAO = "Documentos\\Better Student\\Materiais";

/** Lê "7,5" ou "7.5". Vazio ou inválido = `null`. */
function lerNumero(texto: string): number | null {
  const valor = Number(texto.trim().replace(",", "."));
  return texto.trim() !== "" && Number.isFinite(valor) && valor >= 0 ? valor : null;
}

function Secao({ titulo, dica, children }: { titulo: string; dica?: string; children: ReactNode }) {
  return (
    <section className="cartao">
      <h2>{titulo}</h2>
      {dica && <p className="pequeno suave">{dica}</p>}
      {children}
    </section>
  );
}

/** As abas de Configurações, no topo da tela. */
// Por importância: Geral junta faculdade, contas e o jeito do app.
const ABAS = ["geral", "notificacoes", "materiais"] as const;
export type Aba = (typeof ABAS)[number];

/** A aba aberta por último (só nesta sessão; se não der para guardar, abre na primeira). */
const CHAVE_ABA = "better-student:config-aba";
function abaGuardada(): Aba {
  try {
    const salva = sessionStorage.getItem(CHAVE_ABA);
    return (ABAS as readonly string[]).includes(salva ?? "") ? (salva as Aba) : "geral";
  } catch {
    return "geral";
  }
}

export function Configuracoes({ abaInicial = null }: { abaInicial?: Aba | null }) {
  const { t } = useTranslation();
  const { dados } = useApp();
  const [aba, setAba] = useState<Aba>(() => abaInicial ?? abaGuardada());

  function escolher(nova: Aba) {
    setAba(nova);
    try {
      sessionStorage.setItem(CHAVE_ABA, nova);
    } catch {
      // Sem armazenamento: só não lembra a aba.
    }
  }

  return (
    <>
      <header className="cabecalho cabecalho-config">
        <h1>{t("config.titulo")}</h1>
        <nav className="abas-config" role="tablist" aria-label={t("config.titulo")}>
          {ABAS.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              id={`aba-config-${a}`}
              aria-selected={aba === a}
              aria-controls="painel-config"
              className={aba === a ? "ativo" : ""}
              onClick={() => escolher(a)}
            >
              {t(`config.abas.${a}`)}
            </button>
          ))}
        </nav>
      </header>
      <div id="painel-config" role="tabpanel" aria-labelledby={`aba-config-${aba}`}>
        {aba === "geral" && (
          <>
            <Instituicao />
            <Contas />
            <AtualizacaoAutomatica />
            <InicioComWindows />
            <Aparencia />
            {dados && <Regras semestre={dados.semestre} />}
          </>
        )}
        {aba === "notificacoes" && (
          <>
            <NotificacoesWindows />
            <NotificacoesMensagens />
            <Notificacoes />
          </>
        )}
        {aba === "materiais" && <Materiais />}
      </div>
    </>
  );
}

function Instituicao() {
  const { t } = useTranslation();
  const { banco, acao, instituicao } = useApp();
  const atual: EscolhaInstituicao = {
    instituicaoId: instituicao?.perfil.id ?? "outra",
    campusId: instituicao?.campus?.id ?? null,
  };
  const [escolha, setEscolha] = useState(atual);
  const [aplicarRegras, setAplicarRegras] = useState(true);
  const [salvo, setSalvo] = useState(false);
  const mudou = escolha.instituicaoId !== atual.instituicaoId || escolha.campusId !== atual.campusId;

  async function salvar() {
    const ok = await acao(async () => {
      const { perfil } = await gravarEscolhaInstituicao(banco, PERFIS, escolha);
      const semestre = await semestres.atual(banco);
      if (semestre && aplicarRegras) await semestres.atualizarRegras(banco, semestre.id, perfil.regras);
    });
    setSalvo(ok);
  }

  return (
    <Secao titulo={t("config.instituicao.titulo")} dica={t("config.instituicao.dica")}>
      <SeletorInstituicao
        escolha={escolha}
        aoMudar={(e) => {
          setSalvo(false);
          setEscolha(e);
        }}
      />
      {mudou && (
        <label className="pequeno caixa-marcar">
          <CaixaMarcar marcada={aplicarRegras} aoMudar={(marcada) => setAplicarRegras(marcada)} />
          {t("config.instituicao.aplicarRegras")}
        </label>
      )}
      <div className="acoes">
        <button type="button" className="botao primario" onClick={salvar} disabled={!mudou}>
          {t("comum.salvar")}
        </button>
        {salvo && <span className="pequeno texto-ok">{t("config.salvo")}</span>}
      </div>
    </Secao>
  );
}

/**
 * Frequência mínima do semestre atual (vem da instituição; dá para ajustar).
 * É a única regra que o app usa: ele não prevê média nem recuperação.
 */
function Regras({ semestre }: { semestre: Semestre }) {
  const { t } = useTranslation();
  const { banco, acao, instituicao } = useApp();
  const paraCampo = (r: RegrasAcademicas) => formatarNota(r.frequenciaMinima * 100);
  const [campo, setCampo] = useState(() => paraCampo(semestre));
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  // Se a regra mudar por fora (ex.: trocou a instituição), acompanha.
  useEffect(() => setCampo(paraCampo(semestre)), [semestre]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const valor = lerNumero(campo);
    if (valor === null || valor > 100) {
      setAviso(t("config.regras.invalido"));
      return;
    }
    setAviso(null);
    // As outras regras ficam como estão no semestre.
    const regras: RegrasAcademicas = {
      frequenciaMinima: valor / 100,
      mediaAprovacao: semestre.mediaAprovacao,
      mediaMinimaIfa: semestre.mediaMinimaIfa,
      notaMinimaIfa: semestre.notaMinimaIfa,
      tetoAposIfa: semestre.tetoAposIfa,
    };
    setSalvo(await acao(() => semestres.atualizarRegras(banco, semestre.id, regras)));
  }

  return (
    <Secao
      titulo={t("config.regras.titulo", { semestre: semestre.nome })}
      dica={t("config.regras.dica", { instituicao: instituicao?.perfil.sigla ?? "" })}
    >
      <form className="formulario" onSubmit={enviar}>
        <label>
          {t("config.regras.frequenciaMinima")}
          <input
            className="campo-nota"
            inputMode="decimal"
            value={campo}
            onChange={(e) => {
              setSalvo(false);
              setCampo(e.target.value);
            }}
          />
        </label>
        {aviso && <p className="aviso">{aviso}</p>}
        <div className="acoes">
          <button type="submit" className="botao primario">
            {t("comum.salvar")}
          </button>
          {instituicao && (
            <button
              type="button"
              className="botao"
              onClick={() => {
                setSalvo(false);
                setCampo(paraCampo(instituicao.perfil.regras));
              }}
            >
              {t("config.regras.restaurar", { instituicao: instituicao.perfil.sigla })}
            </button>
          )}
          {salvo && <span className="pequeno texto-ok">{t("config.salvo")}</span>}
        </div>
      </form>
    </Secao>
  );
}

/** Endereços dos sistemas e as contas conectadas (senhas e chaves ficam no cofre do Windows). */
function Contas() {
  const { t } = useTranslation();
  const { banco, acao, instituicao } = useApp();
  const academico = instituicao?.sistemas.academico ?? null;
  const [trocando, setTrocando] = useState(false);
  const [suap, setSuap] = useState("");
  const [moodle, setMoodle] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [moodleOk, setMoodleOk] = useState<boolean | null>(null);
  const [emailOk, setEmailOk] = useState<boolean | null>(null);
  const [salvo, setSalvo] = useState(false);
  const { fontes, buscando, buscarTudoDoSuap } = useSincronizacao();

  useEffect(() => {
    void (async () => {
      const [s, m, e] = await Promise.all([
        configuracao.ler<string>(banco, "suapServidor"),
        configuracao.ler<string>(banco, "moodleSite"),
        configuracao.ler<string>(banco, "emailInstitucional"),
      ]);
      setSuap(s ?? "");
      setMoodle(m ?? "");
      setEmail(e);
      if (m && moodleDisponivel()) setMoodleOk(await moodleConectado(m).catch(() => false));
      if (e && conexaoDisponivel()) setEmailOk(await emailConectado(e).catch(() => false));
    })();
  }, [banco, instituicao]);

  async function salvarEnderecos(e: FormEvent) {
    e.preventDefault();
    const limpo = (texto: string) => texto.trim().replace(/\/+$/, "") || null;
    setSalvo(
      await acao(async () => {
        await configuracao.gravar(banco, "suapServidor", limpo(suap) && `${limpo(suap)}/`);
        await configuracao.gravar(banco, "moodleSite", limpo(moodle));
      }),
    );
  }

  return (
    <Secao titulo={t("config.contas.titulo")} dica={t("config.contas.dica")}>
      {/* Os endereços vêm da faculdade: ficam escondidos e só abrem para quem precisa trocar. */}
      {!trocando && (
        <ul className="lista config-enderecos">
          <li className="item">
            <div className="item-texto">
              <strong>{t("config.contas.academico")}</strong>
              <span className="pequeno suave">
                {academico
                  ? `${academico.nome} · ${academicoIntegrado(academico) ? t("config.contas.integrado") : t("config.contas.naoIntegrado")}`
                  : t("config.contas.semAcademico")}
              </span>
            </div>
          </li>
          <li className="item">
            <div className="item-texto">
              <strong>{t("config.contas.moodle")}</strong>
              <span className="pequeno suave">{moodle ? moodle.replace(/^https?:\/\//, "") : t("config.contas.semMoodle")}</span>
            </div>
          </li>
        </ul>
      )}
      {trocando ? (
        <form className="formulario" onSubmit={salvarEnderecos}>
          {/* O campo do SUAP só aparece para quem usa SUAP (ou já tinha um endereço salvo). */}
          {(academico?.tipo === "suap" || suap) && (
            <label>
              {t("config.contas.suap")}
              <input value={suap} onChange={(e) => (setSalvo(false), setSuap(e.target.value))} placeholder={t("config.contas.naoUsa")} />
            </label>
          )}
          <label>
            {t("config.contas.moodle")}
            <input value={moodle} onChange={(e) => (setSalvo(false), setMoodle(e.target.value))} placeholder={t("config.contas.naoUsa")} />
          </label>
          <div className="acoes">
            <button type="submit" className="botao">
              {t("config.contas.salvarEnderecos")}
            </button>
            <button type="button" className="botao" onClick={() => setTrocando(false)}>
              {t("comum.fechar")}
            </button>
            {salvo && <span className="pequeno texto-ok">{t("config.salvo")}</span>}
          </div>
        </form>
      ) : (
        <button type="button" className="link pequeno" onClick={() => setTrocando(true)}>
          {t("config.contas.trocarEnderecos")}
        </button>
      )}

      <ul className="lista config-contas">
        {suap && (
          <li className="item">
            <div className="item-texto">
              <strong>{t("config.contas.suap")}</strong>
              <span className="pequeno suave">{t("config.suapTudo.dica")}</span>
            </div>
            <button
              type="button"
              className="botao"
              disabled={!isTauri() || buscando}
              onClick={() => void buscarTudoDoSuap()}
            >
              {fontes.suap.estado === "buscando" ? t("config.suapTudo.buscando") : t("config.suapTudo.botao")}
            </button>
          </li>
        )}
        <li className="item">
          <div className="item-texto">
            <strong>{t("config.contas.moodle")}</strong>
            <span className="pequeno suave">
              {moodleOk === null ? t("config.contas.soNoApp") : moodleOk ? t("config.contas.conectado") : t("config.contas.desconectado")}
            </span>
          </div>
          {moodleOk && (
            <button
              type="button"
              className="botao perigo"
              onClick={() => void desconectarMoodle(moodle.replace(/\/+$/, "")).then(() => setMoodleOk(false))}
            >
              {t("config.contas.desconectar")}
            </button>
          )}
        </li>
        <li className="item">
          <div className="item-texto">
            <strong>{t("config.contas.email")}</strong>
            <span className="pequeno suave">
              {email ?? t("config.contas.semEmail")}
              {email && emailOk !== null && ` · ${emailOk ? t("config.contas.conectado") : t("config.contas.desconectado")}`}
            </span>
          </div>
          {emailOk && email && (
            <button type="button" className="botao perigo" onClick={() => void desconectarEmail(banco, email).then(() => setEmailOk(false))}>
              {t("config.contas.desconectar")}
            </button>
          )}
        </li>
      </ul>
      <p className="pequeno suave">{t("config.contas.seguranca")}</p>
    </Secao>
  );
}

const MINUTOS_DIA = 24 * 60;

/** Abrir junto com o Windows: o estado vem do próprio Windows (ver inicioWindows.ts). */
/**
 * Atualização automática com o app aberto: ligar ou desligar, de quanto em
 * quanto tempo (em minutos) e se busca ao voltar para a janela. Grava na
 * hora; a sincronização lê as preferências a cada conferência.
 */
function AtualizacaoAutomatica() {
  const { t } = useTranslation();
  const { banco, acao } = useApp();
  const [prefs, setPrefs] = useState<PreferenciasAtualizacao | null>(null);

  useEffect(() => {
    void lerPreferenciasAtualizacao(banco).then(setPrefs);
  }, [banco]);
  if (!prefs) return null;

  function mudar(novas: PreferenciasAtualizacao) {
    setPrefs(novas);
    void acao(() => gravarPreferenciasAtualizacao(banco, novas));
  }

  return (
    <Secao titulo={t("config.atualizacao.titulo")} dica={t("config.atualizacao.dica")}>
      <label className="linha-marcar">
        <CaixaMarcar marcada={prefs.ativa} aoMudar={(marcada) => mudar({ ...prefs, ativa: marcada })} />
        <strong>{t("config.atualizacao.ligar")}</strong>
      </label>
      <ul className="lista-marcar">
        <li>
          <CampoMinutos
            rotulo={t("config.atualizacao.moodleEmail")}
            valor={prefs.minutosMoodleEmail}
            desligado={!prefs.ativa}
            aoMudar={(minutos) => mudar({ ...prefs, minutosMoodleEmail: minutos })}
          />
        </li>
        <li>
          <CampoMinutos
            rotulo={t("config.atualizacao.suap")}
            valor={prefs.minutosSuap}
            desligado={!prefs.ativa}
            aoMudar={(minutos) => mudar({ ...prefs, minutosSuap: minutos })}
          />
        </li>
        <li>
          <label className="linha-marcar">
            <CaixaMarcar
              disabled={!prefs.ativa}
              marcada={prefs.aoVoltar}
              aoMudar={(marcada) => mudar({ ...prefs, aoVoltar: marcada })}
            />
            <span>
              {t("config.atualizacao.aoVoltar")}
              <span className="pequeno suave"> · {t("config.atualizacao.aoVoltarDica")}</span>
            </span>
          </label>
        </li>
      </ul>
      <p className="pequeno suave">{t("config.atualizacao.limites", { minimo: MINUTOS_MINIMO, maximo: MINUTOS_MAXIMO })}</p>
    </Secao>
  );
}

/** Minutos entre as buscas. Grava ao sair do campo; fora dos limites, ajusta ao limite. */
function CampoMinutos({
  rotulo,
  valor,
  desligado,
  aoMudar,
}: {
  rotulo: string;
  valor: number;
  desligado: boolean;
  aoMudar: (minutos: number) => void;
}) {
  const { t } = useTranslation();
  const [texto, setTexto] = useState(String(valor));
  useEffect(() => setTexto(String(valor)), [valor]);

  const confirmar = () => {
    const n = lerNumero(texto);
    if (n === null) return setTexto(String(valor));
    const minutos = Math.min(MINUTOS_MAXIMO, Math.max(MINUTOS_MINIMO, Math.round(n)));
    setTexto(String(minutos));
    if (minutos !== valor) aoMudar(minutos);
  };

  return (
    <label className="linha-minutos">
      <span>{rotulo}</span>
      <input
        type="number"
        min={MINUTOS_MINIMO}
        max={MINUTOS_MAXIMO}
        step={1}
        disabled={desligado}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      <span className="suave">{t("config.atualizacao.minutos")}</span>
    </label>
  );
}

function InicioComWindows() {
  const { t } = useTranslation();
  const [ligado, setLigado] = useState<boolean | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    void inicioLigado()
      .then(setLigado)
      .catch(() => setLigado(false));
  }, []);

  async function mudar(valor: boolean) {
    setErro(null);
    try {
      await ligarInicio(valor);
      setLigado(await inicioLigado());
    } catch (e) {
      setErro(t("inicioWindows.falhou", { erro: String(e) }));
    }
  }

  return (
    <Secao titulo={t("config.inicio.titulo")} dica={t("config.inicio.dica")}>
      <label className="linha-marcar">
        <CaixaMarcar disabled={!inicioDisponivel() || ligado === null} marcada={!!ligado} aoMudar={(marcada) => void mudar(marcada)} />
        <strong>{t("config.inicio.ligar")}</strong>
      </label>
      {erro && <p className="aviso">{erro}</p>}
      {!inicioDisponivel() && <p className="pequeno suave">{t("config.inicio.soNoApp")}</p>}
    </Secao>
  );
}

/** O que vira notificação do Windows (avisos na hora e lembretes agendados). */
function NotificacoesWindows() {
  const { t } = useTranslation();
  const { banco, acao } = useApp();
  const [prefs, setPrefs] = useState<PreferenciasNotificacao | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  useEffect(() => {
    void lerPreferenciasNotificacao(banco).then(setPrefs);
  }, [banco]);
  if (!prefs) return null;

  async function mudar(campo: keyof PreferenciasNotificacao, valor: boolean) {
    // Lê de novo: o quadro de mensagens, abaixo, grava na mesma chave.
    const novas = { ...(await lerPreferenciasNotificacao(banco)), [campo]: valor };
    setPrefs(novas);
    setMensagem(null);
    // Grava na hora (é só uma caixa de marcar) e reagenda os lembretes.
    if (await acao(() => gravarPreferenciasNotificacao(banco, novas))) void reprogramarLembretes(banco).catch(() => undefined);
  }

  async function testar() {
    try {
      await notificar(t("config.windows.testeTitulo"), t("config.windows.testeTexto"));
      setMensagem(t("config.windows.testeEnviado"));
    } catch (e) {
      setMensagem(t("config.windows.testeFalhou", { erro: String(e) }));
    }
  }

  const grupos = ["notas", "provas", "moodle", "email", "lembretes"] as const;
  return (
    <Secao titulo={t("config.windows.titulo")} dica={t("config.windows.dica")}>
      <label className="linha-marcar">
        <CaixaMarcar marcada={prefs.windows} aoMudar={(marcada) => void mudar("windows", marcada)} />
        <strong>{t("config.windows.geral")}</strong>
      </label>
      <ul className="lista-marcar">
        {grupos.map((g) => (
          <li key={g}>
            <label className="linha-marcar">
              <CaixaMarcar disabled={!prefs.windows} marcada={prefs[g]} aoMudar={(marcada) => void mudar(g, marcada)} />
              <span>
                {t(`config.windows.grupos.${g}`)}
                <span className="pequeno suave"> · {t(`config.windows.dicas.${g}`)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="acoes">
        <button type="button" className="botao" disabled={!notificacoesDisponiveis() || !prefs.windows} onClick={() => void testar()}>
          {t("config.windows.testar")}
        </button>
        {mensagem && <span className="pequeno suave">{mensagem}</span>}
      </div>
      {!notificacoesDisponiveis() && <p className="pequeno suave">{t("config.windows.soNoApp")}</p>}
    </Secao>
  );
}

/** Mensagens do SUAP e chat: desligados, não avisam em lugar nenhum (nem no Início). */
function NotificacoesMensagens() {
  const { t } = useTranslation();
  const { banco, acao } = useApp();
  const [prefs, setPrefs] = useState<PreferenciasNotificacao | null>(null);

  useEffect(() => {
    void lerPreferenciasNotificacao(banco).then(setPrefs);
  }, [banco]);
  if (!prefs) return null;

  async function mudar(campo: "mensagens" | "chat", valor: boolean) {
    setPrefs({ ...prefs!, [campo]: valor });
    // Lê de novo antes de gravar: o quadro de cima grava na mesma chave.
    await acao(async () => gravarPreferenciasNotificacao(banco, { ...(await lerPreferenciasNotificacao(banco)), [campo]: valor }));
  }

  return (
    <Secao titulo={t("config.mensagens.titulo")} dica={t("config.mensagens.dica")}>
      <ul className="lista-marcar">
        {(["mensagens", "chat"] as const).map((c) => (
          <li key={c}>
            <label className="linha-marcar">
              <CaixaMarcar marcada={prefs[c]} aoMudar={(marcada) => void mudar(c, marcada)} />
              <span>
                {t(`config.mensagens.${c}`)}
                <span className="pequeno suave"> · {t(`config.mensagens.${c}Dica`)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Secao>
  );
}

function Notificacoes() {
  const { t } = useTranslation();
  const { banco, acao } = useApp();
  const [lembretes, setLembretes] = useState<LembretesPorTipo | null>(null);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    void lerLembretesPadrao(banco).then(setLembretes);
  }, [banco]);

  if (!lembretes) return null;

  function mudar(tipo: keyof LembretesPorTipo, campo: "ativo" | "quantidade" | "dias" | "intervalo", valor: string | boolean) {
    setSalvo(false);
    const atual = lembretes![tipo] ?? { quantidade: 1, inicioAntesMinutos: MINUTOS_DIA, intervaloMinutos: MINUTOS_DIA };
    if (campo === "ativo") {
      setLembretes({ ...lembretes!, [tipo]: valor ? atual : null });
      return;
    }
    const n = Math.max(campo === "quantidade" ? 1 : 0, Math.round(lerNumero(String(valor)) ?? 0));
    const novo =
      campo === "quantidade"
        ? { ...atual, quantidade: Math.min(10, n) }
        : campo === "dias"
          ? { ...atual, inicioAntesMinutos: Math.max(1, n) * MINUTOS_DIA }
          : { ...atual, intervaloMinutos: Math.max(1, n) * 60 };
    setLembretes({ ...lembretes!, [tipo]: novo });
  }

  return (
    <Secao titulo={t("config.notificacoes.titulo")} dica={t("config.notificacoes.dica")}>
      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr>
              <th>{t("config.notificacoes.tipo")}</th>
              <th>{t("config.notificacoes.avisar")}</th>
              <th className="numero">{t("config.notificacoes.quantidade")}</th>
              <th className="numero">{t("config.notificacoes.dias")}</th>
              <th className="numero">{t("config.notificacoes.intervalo")}</th>
            </tr>
          </thead>
          <tbody>
            {TIPOS_TAREFA.map((tipo) => {
              const r = lembretes[tipo];
              return (
                <tr key={tipo}>
                  <td>{t(`agenda.tipos.${tipo}`)}</td>
                  <td>
                    <CaixaMarcar
                      aria-label={t("config.notificacoes.avisarDe", { tipo: t(`agenda.tipos.${tipo}`) })}
                      marcada={r !== null}
                      aoMudar={(marcada) => mudar(tipo, "ativo", marcada)}
                    />
                  </td>
                  <td className="numero">
                    <input className="campo-nota" inputMode="numeric" disabled={!r} value={r?.quantidade ?? ""} onChange={(e) => mudar(tipo, "quantidade", e.target.value)} />
                  </td>
                  <td className="numero">
                    <input className="campo-nota" inputMode="numeric" disabled={!r} value={r ? Math.round(r.inicioAntesMinutos / MINUTOS_DIA) : ""} onChange={(e) => mudar(tipo, "dias", e.target.value)} />
                  </td>
                  <td className="numero">
                    <input className="campo-nota" inputMode="numeric" disabled={!r} value={r ? Math.round(r.intervaloMinutos / 60) : ""} onChange={(e) => mudar(tipo, "intervalo", e.target.value)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="pequeno suave">{t("config.notificacoes.aviso")}</p>
      <div className="acoes">
        <button
          type="button"
          className="botao primario"
          onClick={async () => {
            const ok = await acao(() => gravarLembretesPadrao(banco, lembretes));
            setSalvo(ok);
            // As regras novas valem já para os lembretes agendados no Windows.
            if (ok) void reprogramarLembretes(banco).catch(() => undefined);
          }}
        >
          {t("comum.salvar")}
        </button>
        {salvo && <span className="pequeno texto-ok">{t("config.salvo")}</span>}
      </div>
    </Secao>
  );
}

/**
 * Quadrinho com as cores do tema: o atributo `data-tema` faz as variáveis do
 * CSS valerem só dentro dele. "Igual ao do sistema" mostra claro e escuro.
 */
function PreviaTema({ tema }: { tema: Tema }) {
  const partes: Tema[] = tema === "sistema" ? ["claro", "escuro"] : [tema];
  return (
    <span className="previa-tema" aria-hidden="true">
      {partes.map((p) => (
        <span key={p} className="previa-tema-parte" data-tema={p}>
          <span className="previa-tema-menu" />
          <span className="previa-tema-corpo">
            <span className="previa-tema-linha" />
            <span className="previa-tema-linha curta" />
            <span className="previa-tema-botao" />
          </span>
        </span>
      ))}
    </span>
  );
}

function Aparencia() {
  const { t } = useTranslation();
  const [tema, setTema] = useState<Tema>(temaSalvo);
  const [destaque, setDestaque] = useState<Destaque>(destaqueSalvo);
  return (
    <Secao titulo={t("config.aparencia.titulo")}>
      <h4 className="aparencia-rotulo">{t("config.aparencia.tema")}</h4>
      <div className="opcoes-tema" role="radiogroup" aria-label={t("config.aparencia.tema")}>
        {TEMAS.map((opcao) => (
          <label key={opcao} className={`opcao-tema ${tema === opcao ? "ativa" : ""}`}>
            <PreviaTema tema={opcao} />
            <span className="opcao-tema-nome">
              <input
                type="radio"
                name="tema"
                checked={tema === opcao}
                onChange={() => {
                  setTema(opcao);
                  aplicarTema(opcao);
                }}
              />
              {t(`config.aparencia.temas.${opcao}`)}
            </span>
          </label>
        ))}
      </div>
      <h4 className="aparencia-rotulo">{t("config.aparencia.destaque")}</h4>
      <p className="pequeno suave">{t("config.aparencia.destaqueDica")}</p>
      <div className="opcoes-destaque" role="radiogroup" aria-label={t("config.aparencia.destaque")}>
        {DESTAQUES.map((opcao) => (
          <label key={opcao} className={`opcao-destaque ${destaque === opcao ? "ativa" : ""}`}>
            <input
              type="radio"
              name="destaque"
              checked={destaque === opcao}
              onChange={() => {
                setDestaque(opcao);
                aplicarDestaque(opcao);
              }}
            />
            <span className="amostra-destaque" data-destaque={opcao} aria-hidden="true" />
            {t(`config.aparencia.destaques.${opcao}`)}
          </label>
        ))}
      </div>
    </Secao>
  );
}

function Materiais() {
  const { t } = useTranslation();
  const { banco, acao } = useApp();
  const [pasta, setPasta] = useState("");
  const [padrao, setPadrao] = useState(PASTA_PADRAO);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    // No app, o caminho padrão de verdade (a pasta Documentos de quem usa).
    if (materiaisDisponivel()) void pastaPadrao().then(setPadrao).catch(() => undefined);
    void configuracao.ler<string>(banco, "pastaMateriais").then((p) => setPasta(p && caminhoCompleto(p) ? p : ""));
  }, [banco]);

  return (
    <Secao titulo={t("config.materiais.titulo")} dica={t("config.materiais.dica")}>
      <form
        className="formulario"
        onSubmit={async (e) => {
          e.preventDefault();
          const valor = pasta.trim();
          if (valor && !caminhoCompleto(valor)) {
            setAviso(t("config.materiais.caminhoCompleto"));
            return;
          }
          setAviso(null);
          // Vazio = volta para a pasta padrão.
          setSalvo(await acao(() => configuracao.gravar(banco, "pastaMateriais", valor || null)));
        }}
      >
        <label>
          {t("config.materiais.pasta")}
          <input value={pasta} placeholder={padrao} onChange={(e) => (setSalvo(false), setPasta(e.target.value))} />
        </label>
        <p className="pequeno suave">{t("config.materiais.vazioPadrao")}</p>
        {aviso && <p className="aviso">{aviso}</p>}
        <div className="acoes">
          <button type="submit" className="botao">
            {t("comum.salvar")}
          </button>
          {salvo && <span className="pequeno texto-ok">{t("config.salvo")}</span>}
        </div>
      </form>
    </Secao>
  );
}
