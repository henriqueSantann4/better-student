import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { abrirNoNavegador } from "../moodle/api";

/** Largura máxima de uma mensagem com formatação. */
const LARGURA_FORMATADO = 520;

/** Claridade de uma cor "rgb(r, g, b)", de 0 (preto) a 1 (branco). */
export function claridade(cor: string): number | null {
  const [r, g, b, a] = (cor.match(/[\d.]+/g) ?? []).map(Number);
  if (r === undefined || g === undefined || b === undefined || a === 0) return null;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/**
 * Quem escreveu pode ter escolhido uma cor pensando no fundo claro do Moodle.
 * Texto que sumiria no fundo do balão perde a cor e usa a do app; o que tem
 * fundo próprio (um botão) fica como está.
 */
export function clarearTextos(doc: Document, quadro: HTMLElement) {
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
export function TextoFormatado({ html, titulo, aoMenu }: { html: string; titulo: string; /** Botão direito dentro do quadro, com o lugar na janela. */ aoMenu?: (x: number, y: number) => void }) {
  const menu = useRef(aoMenu);
  menu.current = aoMenu;
  const { t } = useTranslation();
  const quadro = useRef<HTMLIFrameElement>(null);
  const [destino, setDestino] = useState<string | null>(null);

  // Sem fundo: o balão aparece atrás, e a mensagem parece parte da conversa.
  const documento = `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><style>
    html, body { background: transparent; overflow-x: auto; overflow-y: hidden; }
    body { width: fit-content; margin: 0; padding: 4px 0; font: 16px/1.4 "Segoe UI", system-ui, sans-serif; overflow-wrap: anywhere; }
    h1, h2, h3, h4 { margin: 0 0 8px; line-height: 1.2; }
    p { margin: 0 0 6px; }
    a { display: inline-block; color: inherit; }
    img, video { max-width: 100%; height: auto; }
    audio { width: 300px; max-width: 100%; }
    ul, ol { margin: 0 0 6px; padding-left: 22px; }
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
    doc.addEventListener("loadedmetadata", ajustar, true);
    const aoClicar = (e: Event) => {
      const link = (e.target as Element | null)?.closest?.("a, area");
      if (!link) return;
      e.preventDefault();
      const endereco = link.getAttribute("href") ?? "";
      if (/^(https?:|mailto:)/i.test(endereco)) setDestino(endereco);
    };
    doc.addEventListener("click", aoClicar);
    // O clique direito dentro do quadro não chega à página: passa adiante.
    doc.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      menu.current?.(r.left + e.clientX, r.top + e.clientY);
    });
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
