import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { iniciais, juntarMensagens, type ConversaChat, type MensagemChat, type PessoaAchada } from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail } from "../formatos";
import { abrirNoNavegador, estaConectado, lerSiteMoodle } from "../moodle/api";
import { abrirChat, chatDeExemplo, MENSAGENS_POR_VEZ, TAMANHO_MAXIMO, type Chat } from "../moodle/chat";
import { useIrPara } from "../navegacao";

/** Com o chat aberto na tela, procura mensagem nova neste intervalo. */
const CONVERSA_MS = 8_000;
const LISTA_MS = 30_000;

/** A conversa aberta: uma que já existe, ou a primeira com uma pessoa. */
type Aberta = { id: number; nome: string; nova?: false } | { pessoaId: number; nome: string; nova: true };

/**
 * O chat do Moodle: conversas, mensagens e envio. Busca mensagem nova só
 * enquanto está na tela, e nada fica guardado no computador.
 */
export function ChatMoodle() {
  const { t } = useTranslation();
  const { banco } = useSemestre();
  const ir = useIrPara();
  // undefined = carregando; null = Moodle não conectado.
  const [chat, setChat] = useState<Chat | null | undefined>(undefined);
  const [conversas, setConversas] = useState<ConversaChat[] | null>(null);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [busca, setBusca] = useState("");
  const [achadas, setAchadas] = useState<PessoaAchada[] | null>(null);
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

  // Procura enquanto digita, com uma pausa para não pedir a cada letra.
  useEffect(() => {
    const nome = busca.trim();
    setAchadas(null);
    if (!chat || nome.length < 3) return;
    let vivo = true;
    const espera = window.setTimeout(() => {
      chat
        .procurar(nome)
        .then((lista) => vivo && setAchadas(lista))
        .catch((e) => vivo && setErro(String(e)));
    }, 400);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [busca, chat]);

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

  const procurando = busca.trim().length > 0;
  return (
    <>
      {chatDeExemplo && <p className="pequeno texto-atencao">{t("chat.exemplo")}</p>}
      {erro && <p className="aviso">{t("chat.erro", { mensagem: erro })}</p>}
      <div className="chat">
        <aside className="chat-lista">
          <input
            type="search"
            className="email-busca"
            placeholder={t("chat.procurar")}
            aria-label={t("chat.procurar")}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {procurando ? (
            busca.trim().length < 3 ? (
              <p className="pequeno suave">{t("chat.tresLetras")}</p>
            ) : achadas === null ? (
              <p className="pequeno suave">{t("chat.procurando")}</p>
            ) : achadas.length === 0 ? (
              <p className="pequeno suave">{t("chat.ninguem")}</p>
            ) : (
              <ul>
                {achadas.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="chat-conversa"
                      onClick={() => {
                        setAberta(p.conversaId ? { id: p.conversaId, nome: p.nome } : { pessoaId: p.id, nome: p.nome, nova: true });
                        setBusca("");
                      }}
                    >
                      <Avatar nome={p.nome} online={p.online} />
                      <span className="item-texto">
                        <strong>{p.nome}</strong>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : conversas === null ? (
            <p className="pequeno suave">{t("app.carregando")}</p>
          ) : conversas.length === 0 ? (
            <p className="pequeno suave">{t("chat.semConversas")}</p>
          ) : (
            <ul>
              {conversas.map((c) => {
                const ativa = !!aberta && !aberta.nova && aberta.id === c.id;
                const nome = c.tipo === "eu" ? t("chat.voceMesmo") : c.nome;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`chat-conversa ${ativa ? "ativa" : ""}`}
                      aria-current={ativa}
                      onClick={() => {
                        setAberta({ id: c.id, nome });
                        setConversas((atual) => atual?.map((x) => (x.id === c.id ? { ...x, naoLidas: 0 } : x)) ?? null);
                      }}
                    >
                      <Avatar nome={nome} online={c.tipo === "pessoa" ? (c.pessoas[0]?.online ?? null) : null} />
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
            aoCriar={(id) => setAberta({ id, nome: aberta.nome })}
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
  const [nomes, setNomes] = useState<Map<number, string>>(new Map());
  const [temMais, setTemMais] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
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
      setNomes((atual) => new Map([...atual, ...r.pessoas.map((p): [number, string] => [p.id, p.nome])]));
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

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    const conteudo = texto.trim();
    if (!conteudo || enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      noFim.current = true;
      if (aberta.nova) aoCriar(await chat.comecar(aberta.pessoaId, conteudo));
      else await chat.enviar(aberta.id, conteudo);
      // Só apaga o que a pessoa escreveu depois que o Moodle aceitou.
      setTexto("");
      await ler();
      aoMudar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setEnviando(false);
    }
  }

  let diaAnterior = "";
  return (
    <section className="chat-conversa-aberta">
      <header className="chat-topo">
        <Avatar nome={aberta.nome} online={null} />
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
                <div className={`chat-balao ${minha ? "minha" : ""}`}>
                  {/* Em grupo, diz quem escreveu. */}
                  {!minha && nomes.size > 2 && <div className="pequeno chat-autor">{nomes.get(m.de)}</div>}
                  <TextoComLinks texto={m.texto} />
                  <span className="pequeno chat-hora">{quando.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
            );
          })
        )}
      </div>
      {erro && <p className="aviso">{t("chat.erro", { mensagem: erro })}</p>}
      <form className="chat-escrever" onSubmit={(e) => void enviar(e)}>
        <textarea
          rows={2}
          maxLength={TAMANHO_MAXIMO}
          placeholder={t("chat.escreva")}
          aria-label={t("chat.escreva")}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            // Enter envia; Shift+Enter quebra a linha. Acento sendo montado não envia.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void enviar();
            }
          }}
        />
        <button type="submit" className="botao primario" disabled={enviando || !texto.trim()}>
          {t(enviando ? "chat.enviando" : "chat.enviar")}
        </button>
      </form>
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

function Avatar({ nome, online }: { nome: string; online: boolean | null }) {
  const { t } = useTranslation();
  return (
    <span className="avatar chat-avatar">
      {iniciais(nome)}
      {online && <span className="chat-online" title={t("chat.online")} />}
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
