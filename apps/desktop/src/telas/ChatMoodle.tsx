import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { iniciais, juntarMensagens, type ConversaChat, type MensagemChat, type PessoaAchada, type PessoaChat } from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail } from "../formatos";
import { abrirNoNavegador, estaConectado, lerSiteMoodle } from "../moodle/api";
import { abrirChat, chatDeExemplo, MENSAGENS_POR_VEZ, TAMANHO_MAXIMO, type Chat } from "../moodle/chat";
import { useIrPara } from "../navegacao";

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
                        const quem = { nome: p.nome, foto: p.foto };
                        setAberta(p.conversaId ? { ...quem, id: p.conversaId } : { ...quem, pessoaId: p.id, nova: true });
                        setBusca("");
                      }}
                    >
                      <Avatar chat={chat} nome={p.nome} foto={p.foto} online={p.online} />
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

/** Largura máxima de uma mensagem com formatação. */
const LARGURA_FORMATADO = 520;

/** Claridade de uma cor "rgb(r, g, b)", de 0 (preto) a 1 (branco). */
function claridade(cor: string): number | null {
  const [r, g, b, a] = (cor.match(/[\d.]+/g) ?? []).map(Number);
  if (r === undefined || g === undefined || b === undefined || a === 0) return null;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Quem escreveu pode ter escolhido uma cor pensando no fundo claro do Moodle.
 * Texto que sumiria no fundo do balão perde a cor e usa a do app; o que tem
 * fundo próprio (um botão) fica como está.
 */
function clarearTextos(doc: Document, quadro: HTMLElement) {
  const janela = doc.defaultView;
  const texto = claridade(getComputedStyle(quadro).color);
  if (!janela || texto === null) return;
  for (const el of doc.body.querySelectorAll<HTMLElement>("[style], font")) {
    let pai: HTMLElement | null = el;
    let temFundo = false;
    for (; pai && pai !== doc.body && !temFundo; pai = pai.parentElement) {
      const estilo = janela.getComputedStyle(pai);
      temFundo = claridade(estilo.backgroundColor) !== null || estilo.backgroundImage !== "none";
    }
    const cor = claridade(janela.getComputedStyle(el).color);
    // Do mesmo lado do fundo: escuro no tema escuro, claro no tema claro.
    if (!temFundo && cor !== null && (texto > 0.5 ? cor < 0.4 : cor > 0.75)) el.style.setProperty("color", "inherit", "important");
  }
}

/**
 * Mensagem com formatação (título, botão, imagem), num quadro isolado como o
 * do e-mail: nenhum script roda, e nada sai do quadro. Um botão pode dizer uma
 * coisa e levar a outra, então o app mostra o endereço antes de abrir.
 */
function TextoFormatado({ html, titulo }: { html: string; titulo: string }) {
  const { t } = useTranslation();
  const quadro = useRef<HTMLIFrameElement>(null);
  const [destino, setDestino] = useState<string | null>(null);

  // Sem fundo: o balão aparece atrás, e a mensagem parece parte da conversa.
  const documento = `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { background: transparent; overflow-x: auto; overflow-y: hidden; }
    body { width: fit-content; margin: 0; padding: 4px 0; font: 16px/1.4 "Segoe UI", system-ui, sans-serif; overflow-wrap: anywhere; }
    h1, h2, h3, h4 { margin: 0 0 8px; line-height: 1.2; }
    p { margin: 0 0 6px; }
    a { display: inline-block; color: inherit; }
    img { max-width: 100%; height: auto; }
  </style></head><body>${html}</body></html>`;

  function aoCarregar() {
    const el = quadro.current;
    const doc = el?.contentDocument;
    if (!el || !doc) return;
    /** A cor de texto do tema do app, e o quadro do tamanho do conteúdo. */
    const ajustar = () => {
      if (!el.isConnected) return;
      doc.body.style.color = getComputedStyle(el).color;
      el.style.width = `${LARGURA_FORMATADO}px`;
      // Um a mais: largura quebrada não pode empurrar a última palavra para baixo.
      el.style.width = `${Math.ceil(doc.body.getBoundingClientRect().width) + 1}px`;
      el.style.height = `${Math.min(800, Math.ceil(doc.body.scrollHeight))}px`;
    };
    clarearTextos(doc, el);
    ajustar();
    // Imagens chegam depois e mudam o tamanho.
    doc.addEventListener("load", ajustar, true);
    const aoClicar = (e: Event) => {
      const link = (e.target as Element | null)?.closest?.("a, area");
      if (!link) return;
      e.preventDefault();
      const endereco = link.getAttribute("href") ?? "";
      if (/^(https?:|mailto:)/i.test(endereco)) setDestino(endereco);
    };
    doc.addEventListener("click", aoClicar);
    // Botão do meio também abriria o link.
    doc.addEventListener("auxclick", aoClicar);
  }

  return (
    <>
      <iframe ref={quadro} className="chat-formatado" title={titulo} sandbox="allow-same-origin" srcDoc={documento} onLoad={aoCarregar} />
      {destino && (
        <div className="chat-destino" role="alertdialog" aria-label={t("chat.destino")}>
          <span>{t("chat.destino")}</span>
          <strong>{destino}</strong>
          <div className="acoes">
            <button
              type="button"
              className="botao"
              onClick={() => {
                void abrirNoNavegador(destino);
                setDestino(null);
              }}
            >
              {t("chat.abrirDestino")}
            </button>
            <button type="button" className="botao" autoFocus onClick={() => setDestino(null)}>
              {t("comum.cancelar")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Avatar({ chat, nome, foto, online }: { chat: Chat; nome: string; foto: string | null; online: boolean | null }) {
  const { t } = useTranslation();
  const [imagem, setImagem] = useState<string | null>(null);
  useEffect(() => {
    setImagem(null);
    if (!foto) return;
    let vivo = true;
    void chat.foto(foto).then((x) => vivo && setImagem(x));
    return () => {
      vivo = false;
    };
  }, [chat, foto]);
  return (
    <span className="avatar chat-avatar">
      {imagem ? <img src={imagem} alt="" /> : iniciais(nome)}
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
