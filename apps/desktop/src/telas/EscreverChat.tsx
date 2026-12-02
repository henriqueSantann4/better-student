import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CORES_BOTAO, enderecoSeguro, montarMensagem, TAMANHO_MAXIMO_CHAT, type AnexoChat } from "@better-student/shared";

/**
 * Emojis do seletor, por código (o Windows desenha cada um). Faixas do
 * Unicode, sem biblioteca: nada a baixar.
 */
const faixa = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => de + i);
const EMOJIS: { grupo: string; codigos: number[] }[] = [
  { grupo: "rostos", codigos: [...faixa(0x1f600, 0x1f644), ...faixa(0x1f910, 0x1f917), ...faixa(0x1f920, 0x1f92f), ...faixa(0x1f970, 0x1f976)] },
  { grupo: "gestos", codigos: [0x1f44d, 0x1f44e, 0x1f44f, 0x1f44b, 0x1f44c, 0x1f44a, 0x1f64f, 0x1f64c, 0x1f4aa, 0x1f91d, 0x1f91e, 0x1f918, 0x1f919, ...faixa(0x1f446, 0x1f449), 0x1f440] },
  { grupo: "coracoes", codigos: [...faixa(0x1f493, 0x1f49f), 0x1f5a4, 0x1f9e1, 0x1f90d, 0x1f525, 0x2728, 0x2b50, 0x1f4af, 0x1f389, 0x1f38a] },
  { grupo: "escola", codigos: [0x1f393, ...faixa(0x1f4d3, 0x1f4da), 0x1f4dd, 0x1f4cc, 0x1f4c5, 0x1f4c8, 0x1f4bb, 0x1f4be, 0x1f4a1, 0x23f0, 0x2705, 0x274c, 0x2753, 0x2757] },
  { grupo: "animais", codigos: [...faixa(0x1f428, 0x1f43e), ...faixa(0x1f98a, 0x1f991)] },
  { grupo: "comida", codigos: [...faixa(0x1f345, 0x1f370), ...faixa(0x1f354, 0x1f35f), 0x2615, 0x1f37a, 0x1f382] },
];

type Painel = "emoji" | "botao" | "imagem" | null;

/**
 * O campo de escrever do chat, com emoji, botão e imagem ou GIF. O chat do
 * Moodle não guarda arquivos: imagem e GIF vão pelo endereço na internet.
 */
export function EscreverChat({ aoEnviar }: { aoEnviar: (html: string) => Promise<boolean> }) {
  const { t } = useTranslation();
  const [texto, setTexto] = useState("");
  const [anexo, setAnexo] = useState<AnexoChat | null>(null);
  const [painel, setPainel] = useState<Painel>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);

  const html = montarMensagem(texto, anexo);
  const longa = html.length > TAMANHO_MAXIMO_CHAT;

  async function enviar(e?: FormEvent) {
    e?.preventDefault();
    if (!html || longa || enviando) return;
    setEnviando(true);
    // Só apaga o que a pessoa fez depois que o Moodle aceitou.
    if (await aoEnviar(html)) {
      setTexto("");
      setAnexo(null);
      setPainel(null);
    }
    setEnviando(false);
  }

  /** Põe o emoji onde está o cursor. */
  function inserir(emoji: string) {
    const el = campo.current;
    const [inicio, fim] = [el?.selectionStart ?? texto.length, el?.selectionEnd ?? texto.length];
    setTexto(texto.slice(0, inicio) + emoji + texto.slice(fim));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(inicio + emoji.length, inicio + emoji.length);
    });
  }

  const alternar = (p: Painel) => setPainel(painel === p ? null : p);
  const anexar = (a: AnexoChat) => {
    setAnexo(a);
    setPainel(null);
    campo.current?.focus();
  };

  return (
    <div className="chat-rodape" onKeyDown={(e) => e.key === "Escape" && setPainel(null)}>
      {painel === "emoji" && (
        <div className="chat-painel chat-emojis">
          {EMOJIS.map((g) => (
            <div key={g.grupo} role="group" aria-label={t(`chat.emojis.${g.grupo}`)}>
              <div className="pequeno suave">{t(`chat.emojis.${g.grupo}`)}</div>
              {g.codigos.map((c) => (
                <button key={c} type="button" onClick={() => inserir(String.fromCodePoint(c))}>
                  {String.fromCodePoint(c)}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
      {painel === "botao" && <NovoBotao aoPronto={anexar} />}
      {painel === "imagem" && <NovaImagem aoPronto={anexar} />}

      {anexo && (
        <div className="chat-anexo">
          {anexo.tipo === "botao" ? (
            <span className="chat-botao-previa" style={{ background: anexo.cor }}>
              {anexo.rotulo}
            </span>
          ) : (
            <img src={anexo.endereco} alt={t("chat.imagem")} referrerPolicy="no-referrer" />
          )}
          <span className="pequeno suave chat-anexo-endereco">{anexo.endereco}</span>
          <button type="button" className="botao-icone" aria-label={t("chat.tirarAnexo")} title={t("chat.tirarAnexo")} onClick={() => setAnexo(null)}>
            ×
          </button>
        </div>
      )}

      <form className="chat-escrever" onSubmit={(e) => void enviar(e)}>
        <div className="chat-ferramentas">
          <Ferramenta nome={t("chat.ferramentas.emoji")} ativa={painel === "emoji"} aoClicar={() => alternar("emoji")}>
            <circle cx="12" cy="12" r="9" />
            <path d="M8 14c1 2 2.4 3 4 3s3-1 4-3M9 9v.5M15 9v.5" />
          </Ferramenta>
          <Ferramenta nome={t("chat.ferramentas.botao")} ativa={painel === "botao"} aoClicar={() => alternar("botao")}>
            <rect x="3" y="7" width="18" height="10" rx="3" />
            <path d="M8 12h8" />
          </Ferramenta>
          <Ferramenta nome={t("chat.ferramentas.imagem")} ativa={painel === "imagem"} aoClicar={() => alternar("imagem")}>
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="M3 16l5-5 5 5 3-3 5 4M15.5 9v.5" />
          </Ferramenta>
        </div>
        <textarea
          ref={campo}
          rows={2}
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
        <button type="submit" className="botao primario" disabled={enviando || !html || longa}>
          {t(enviando ? "chat.enviando" : "chat.enviar")}
        </button>
      </form>
      {longa && <p className="pequeno texto-perigo">{t("chat.longa")}</p>}
    </div>
  );
}

function Ferramenta({ nome, ativa, aoClicar, children }: { nome: string; ativa: boolean; aoClicar: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`chat-ferramenta ${ativa ? "ativa" : ""}`} title={nome} aria-label={nome} aria-expanded={ativa} onClick={aoClicar}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/** Botão: o que está escrito nele e para onde leva. */
function NovoBotao({ aoPronto }: { aoPronto: (a: AnexoChat) => void }) {
  const { t } = useTranslation();
  const [rotulo, setRotulo] = useState("");
  const [endereco, setEndereco] = useState("");
  const [cor, setCor] = useState<string>(CORES_BOTAO[0]);
  const url = enderecoSeguro(endereco);
  const pronto = () => {
    if (url && rotulo.trim()) aoPronto({ tipo: "botao", rotulo: rotulo.trim(), endereco: url, cor });
  };
  return (
    <div className="chat-painel" onKeyDown={(e) => e.key === "Enter" && pronto()}>
      <label>
        {t("chat.botao.texto")}
        <input autoFocus maxLength={60} value={rotulo} placeholder={t("chat.botao.exemplo")} onChange={(e) => setRotulo(e.target.value)} />
      </label>
      <label>
        {t("chat.botao.endereco")}
        <input value={endereco} placeholder="https://" onChange={(e) => setEndereco(e.target.value)} />
      </label>
      {endereco.trim() !== "" && !url && <p className="pequeno texto-perigo">{t("chat.enderecoRuim")}</p>}
      <div className="chat-cores" role="radiogroup" aria-label={t("chat.botao.cor")}>
        {CORES_BOTAO.map((c, i) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={cor === c}
            aria-label={t("chat.botao.corNumero", { numero: i + 1 })}
            style={{ background: c }}
            onClick={() => setCor(c)}
          />
        ))}
      </div>
      <button type="button" className="botao primario" disabled={!url || !rotulo.trim()} onClick={pronto}>
        {t("chat.botao.usar")}
      </button>
    </div>
  );
}

/** Imagem ou GIF pelo endereço: só serve o que a pessoa vê aqui na prévia. */
function NovaImagem({ aoPronto }: { aoPronto: (a: AnexoChat) => void }) {
  const { t } = useTranslation();
  const [endereco, setEndereco] = useState("");
  const [estado, setEstado] = useState<"vazia" | "carregando" | "ok" | "falhou">("vazia");
  const url = enderecoSeguro(endereco);

  useEffect(() => {
    setEstado("vazia");
    if (!url) return;
    let vivo = true;
    const espera = window.setTimeout(() => {
      setEstado("carregando");
      const imagem = new Image();
      imagem.referrerPolicy = "no-referrer";
      imagem.onload = () => vivo && setEstado("ok");
      imagem.onerror = () => vivo && setEstado("falhou");
      imagem.src = url;
    }, 400);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [url]);

  const pronto = () => {
    if (url && estado === "ok") aoPronto({ tipo: "imagem", endereco: url });
  };
  return (
    <div className="chat-painel" onKeyDown={(e) => e.key === "Enter" && pronto()}>
      <label>
        {t("chat.imagemNova.endereco")}
        <input autoFocus value={endereco} placeholder="https://" onChange={(e) => setEndereco(e.target.value)} />
      </label>
      <p className="pequeno suave">{t("chat.imagemNova.dica")}</p>
      {endereco.trim() !== "" && !url && <p className="pequeno texto-perigo">{t("chat.enderecoRuim")}</p>}
      {estado === "carregando" && <p className="pequeno suave">{t("app.carregando")}</p>}
      {estado === "falhou" && <p className="pequeno texto-perigo">{t("chat.imagemNova.falhou")}</p>}
      {estado === "ok" && url && <img className="chat-imagem-previa" src={url} alt="" referrerPolicy="no-referrer" />}
      <button type="button" className="botao primario" disabled={estado !== "ok"} onClick={pronto}>
        {t("chat.imagemNova.usar")}
      </button>
    </div>
  );
}
