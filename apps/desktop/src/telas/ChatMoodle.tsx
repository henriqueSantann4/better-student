import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { juntarMensagens, type ConversaChat, type MensagemChat, type PessoaChat } from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail } from "../formatos";
import { abrirNoNavegador, estaConectado, lerSiteMoodle } from "../moodle/api";
import { abrirChat, chatDeExemplo, MENSAGENS_POR_VEZ, type Chat } from "../moodle/chat";
import { useIrPara } from "../navegacao";
import { Avatar } from "./AvatarChat";
import { EscreverChat } from "./EscreverChat";
import { PessoasChat } from "./PessoasChat";
import { TextoFormatado } from "./TextoFormatado";

/** Com o chat aberto na tela, procura mensagem nova neste intervalo. */
const CONVERSA_MS = 8_000;
const LISTA_MS = 30_000;

/** A conversa aberta: uma que já existe, ou a primeira com uma pessoa. */
type Aberta = { nome: string; foto: string | null } & ({ id: number; nova?: false } | { pessoaId: number; nova: true });

/**
 * O chat do Moodle: conversas, mensagens e envio. Busca mensagem nova só
 * enquanto está na tela, e nada fica guardado no computador.
 */
export function ChatMoodle() {
  const { t } = useTranslation();
  return (
    <>
      <header className="cabecalho">
        <h1>{t("chat.titulo")}</h1>
        <span className="suave">{t("chat.doMoodle")}</span>
      </header>
      <Conversas />
    </>
  );
}

function Conversas() {
  const { t } = useTranslation();
  const { banco } = useSemestre();
  const ir = useIrPara();
  // undefined = carregando; null = Moodle não conectado.
  const [chat, setChat] = useState<Chat | null | undefined>(undefined);
  const [conversas, setConversas] = useState<ConversaChat[] | null>(null);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [aba, setAba] = useState<"conversas" | "pessoas">("conversas");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const site = chatDeExemplo ? "exemplo" : await lerSiteMoodle(banco);
        const pronto = chatDeExemplo || (!!site && (await estaConectado(site)));
        const novo = pronto ? await abrirChat(site!) : null;
        if (vivo) setChat(novo);
      } catch (e) {
        if (vivo) {
          setChat(null);
          setErro(String(e));
        }
      }
    })();
    return () => {
      vivo = false;
    };
  }, [banco]);

  const lerLista = useCallback(async () => {
    if (!chat) return;
    try {
      setConversas(await chat.conversas());
      setErro(null);
    } catch (e) {
      setErro(String(e));
    }
  }, [chat]);
  useRepetir(lerLista, LISTA_MS);

  if (chat === undefined) return <p className="suave">{t("app.carregando")}</p>;
  if (chat === null) {
    return (
      <section className="cartao">
        <p>{t("chat.semMoodle")}</p>
        {erro && <p className="aviso">{erro}</p>}
        <button type="button" className="botao primario" onClick={() => ir("moodle")}>
          {t("chat.conectar")}
        </button>
      </section>
    );
  }

  return (
    <>
      {chatDeExemplo && <p className="pequeno texto-atencao">{t("chat.exemplo")}</p>}
      {erro && <p className="aviso">{t("chat.erro", { mensagem: erro })}</p>}
      <div className="chat">
        <aside className="chat-lista">
          <div className="chat-abas" role="tablist">
            {(["conversas", "pessoas"] as const).map((a) => (
              <button key={a} type="button" role="tab" aria-selected={aba === a} className={aba === a ? "ativo" : ""} onClick={() => setAba(a)}>
                {t(`chat.abas.${a}`)}
              </button>
            ))}
          </div>
          {aba === "pessoas" ? (
            <PessoasChat
              chat={chat}
              conversaCom={(id) => conversas?.find((c) => c.tipo === "pessoa" && c.pessoas.some((p) => p.id === id))?.id ?? null}
              aoEscolher={(p) => {
                const quem = { nome: p.nome, foto: p.foto };
                setAberta(p.conversaId ? { ...quem, id: p.conversaId } : { ...quem, pessoaId: p.id, nova: true });
              }}
            />
          ) : conversas === null ? (
            <p className="pequeno suave">{t("app.carregando")}</p>
          ) : conversas.length === 0 ? (
            <p className="pequeno suave">
              {t("chat.semConversas")}{" "}
              <button type="button" className="link" onClick={() => setAba("pessoas")}>
                {t("chat.verPessoas")}
              </button>
            </p>
          ) : (
            <ul>
              {conversas.map((c) => {
                const ativa = !!aberta && !aberta.nova && aberta.id === c.id;
                const nome = c.tipo === "eu" ? t("chat.voceMesmo") : c.nome;
                const outra = c.tipo === "grupo" ? undefined : (c.pessoas.find((x) => x.id !== chat.euId) ?? c.pessoas[0]);
                const foto = outra?.foto ?? null;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`chat-conversa ${ativa ? "ativa" : ""}`}
                      aria-current={ativa}
                      onClick={() => {
                        setAberta({ id: c.id, nome, foto });
                        setConversas((atual) => atual?.map((x) => (x.id === c.id ? { ...x, naoLidas: 0 } : x)) ?? null);
                      }}
                    >
                      <Avatar chat={chat} nome={nome} foto={foto} online={c.tipo === "pessoa" ? (outra?.online ?? null) : null} />
                      <span className="item-texto">
                        <strong>{nome}</strong>
                        {c.ultima && (
                          <span className="pequeno suave chat-previa">
                            {c.ultima.de === chat.euId && `${t("chat.voce")}: `}
                            {c.ultima.texto}
                          </span>
                        )}
                      </span>
                      <span className="chat-lado pequeno suave">
                        {c.ultima && formatarDataEmail(c.ultima.data)}
                        {c.naoLidas > 0 && <span className="contador">{c.naoLidas}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
        {aberta ? (
          <Conversa
            key={aberta.nova ? `p${aberta.pessoaId}` : aberta.id}
            chat={chat}
            aberta={aberta}
            aoMudar={() => void lerLista()}
            aoCriar={(id) => setAberta({ id, nome: aberta.nome, foto: aberta.foto })}
          />
        ) : (
          <section className="chat-conversa-aberta chat-vazio suave">{t("chat.escolha")}</section>
        )}
      </div>
    </>
  );
}

function Conversa({
  chat,
  aberta,
  aoMudar,
  aoCriar,
}: {
  chat: Chat;
  aberta: Aberta;
  /** Algo mudou (enviou, leu): a lista ao lado lê de novo. */
  aoMudar: () => void;
  aoCriar: (conversaId: number) => void;
}) {
  const { t } = useTranslation();
  const id = aberta.nova ? null : aberta.id;
  const [mensagens, setMensagens] = useState<MensagemChat[] | null>(id === null ? [] : null);
  const [pessoas, setPessoas] = useState<Map<number, PessoaChat>>(new Map());
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  // Para saber se é a pessoa que está lendo mais acima (aí a tela não pula).
  const noFim = useRef(true);
  const alturaAntes = useRef<number | null>(null);
  const primeira = useRef(true);
  const ultimaVista = useRef(0);

  const ler = useCallback(async () => {
    if (id === null) return;
    try {
      const r = await chat.mensagens(id);
      if (primeira.current) setTemMais(r.mensagens.length >= MENSAGENS_POR_VEZ);
      primeira.current = false;
      setMensagens((atual) => juntarMensagens(atual ?? [], r.mensagens));
      setPessoas((atual) => new Map([...atual, ...r.pessoas.map((p): [number, PessoaChat] => [p.id, p])]));
      setErro(null);
      // Marca como lida no Moodle só quando chegou algo de outra pessoa.
      const deOutra = r.mensagens.filter((m) => m.de !== chat.euId).at(-1)?.id ?? 0;
      if (deOutra > ultimaVista.current) {
        ultimaVista.current = deOutra;
        await chat.marcarLida(id);
        aoMudar();
      }
    } catch (e) {
      setErro(String(e));
    }
  }, [chat, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useRepetir(ler, CONVERSA_MS);

  async function maisAntigas() {
    if (id === null || !mensagens) return;
    try {
      const r = await chat.mensagens(id, mensagens.length);
      alturaAntes.current = rolagem.current?.scrollHeight ?? null;
      setTemMais(r.mensagens.length >= MENSAGENS_POR_VEZ);
      setMensagens((atual) => juntarMensagens(atual ?? [], r.mensagens));
    } catch (e) {
      setErro(String(e));
    }
  }

  useLayoutEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    // Chegaram antigas em cima: fica na mesma mensagem. Senão, acompanha o fim.
    if (alturaAntes.current !== null) el.scrollTop += el.scrollHeight - alturaAntes.current;
    else if (noFim.current) el.scrollTop = el.scrollHeight;
    alturaAntes.current = null;
  }, [mensagens]);

  async function enviar(html: string): Promise<boolean> {
    setErro(null);
    try {
      noFim.current = true;
      if (aberta.nova) aoCriar(await chat.comecar(aberta.pessoaId, html));
      else await chat.enviar(aberta.id, html);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
      return false;
    }
    await ler();
    aoMudar();
    return true;
  }

  let diaAnterior = "";
  return (
    <section className="chat-conversa-aberta">
      <header className="chat-topo">
        <Avatar chat={chat} nome={aberta.nome} foto={aberta.foto} online={null} />
        <strong>{aberta.nome}</strong>
      </header>
      <div
        className="chat-mensagens"
        ref={rolagem}
        onScroll={(e) => {
          const el = e.currentTarget;
          noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {temMais && (
          <button type="button" className="link pequeno" onClick={() => void maisAntigas()}>
            {t("chat.maisAntigas")}
          </button>
        )}
        {mensagens === null ? (
          <p className="suave">{t("app.carregando")}</p>
        ) : mensagens.length === 0 ? (
          <p className="suave">{t("chat.primeira", { nome: aberta.nome })}</p>
        ) : (
          mensagens.map((m) => {
            const quando = new Date(m.data);
            const dia = quando.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
            const novoDia = dia !== diaAnterior;
            diaAnterior = dia;
            const minha = m.de === chat.euId;
            return (
              <div key={m.id} className="chat-bloco">
                {novoDia && <div className="chat-dia pequeno suave">{dia}</div>}
                <div className={`chat-linha ${minha ? "minha" : ""}`}>
                  {!minha && <Avatar chat={chat} nome={pessoas.get(m.de)?.nome ?? aberta.nome} foto={pessoas.get(m.de)?.foto ?? null} online={null} />}
                  <div className={`chat-balao ${minha ? "minha" : ""} ${m.html ? "formatado" : ""}`}>
                    {!minha && <div className="pequeno chat-autor">{pessoas.get(m.de)?.nome ?? aberta.nome}</div>}
                    {m.html ? <TextoFormatado html={m.html} titulo={m.texto} /> : <TextoComLinks texto={m.texto} />}
                    <span className="pequeno chat-hora">{quando.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      {erro && <p className="aviso">{t("chat.erro", { mensagem: erro })}</p>}
      <EscreverChat aoEnviar={enviar} />
    </section>
  );
}

/** Texto puro (o React escapa tudo); só os endereços viram links. */
function TextoComLinks({ texto }: { texto: string }) {
  return (
    <span className="chat-texto">
      {texto.split(/(https?:\/\/[^\s<>"]+)/g).map((parte, i) =>
        i % 2 === 1 ? (
          <button key={i} type="button" className="link" onClick={() => void abrirNoNavegador(parte)}>
            {parte}
          </button>
        ) : (
          parte
        ),
      )}
    </span>
  );
}

/** Roda já e depois de tempos em tempos, só com a janela à vista e uma vez por vez. */
function useRepetir(fazer: () => Promise<void>, intervalo: number) {
  useEffect(() => {
    let ocupado = false;
    const rodar = async () => {
      if (ocupado) return;
      ocupado = true;
      await fazer().finally(() => (ocupado = false));
    };
    void rodar();
    const relogio = window.setInterval(() => {
      if (document.visibilityState === "visible") void rodar();
    }, intervalo);
    return () => window.clearInterval(relogio);
  }, [fazer, intervalo]);
}
