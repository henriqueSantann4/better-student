import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { mensagensSuap, type MensagemSuap } from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail } from "../formatos";
import { abrirMensagemNoSuap, lerMensagens, mensagensDeExemplo } from "../mensagens";
import { useSincronizacao } from "../sincronizacao";

/** Quantas mensagens aparecem de cada vez. */
const POR_VEZ = 30;
const ABAS = ["todas", "naoLidas"] as const;

/** Acentos e maiúsculas não atrapalham a busca. */
const simples = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * A caixa de mensagens do SUAP. A lista vem em toda atualização do SUAP. O
 * texto ainda abre no site: o app não o baixa sozinho, para não marcar como
 * lida no SUAP uma mensagem que o aluno não leu.
 */
export function Mensagens() {
  const { t } = useTranslation();
  const { banco } = useSemestre();
  const { versao } = useSincronizacao();
  const [lista, setLista] = useState<MensagemSuap[] | null>(null);
  const [aba, setAba] = useState<(typeof ABAS)[number]>("todas");
  const [busca, setBusca] = useState("");
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    lerMensagens(banco).then(setLista).catch((e) => setErro(String(e)));
  }, [banco, versao]);

  function abrir(m: MensagemSuap) {
    setErro(null);
    void abrirMensagemNoSuap(banco, m.id)
      .then(() => mensagensSuap.marcarLida(banco, m.id))
      .then(() => setLista((atual) => atual?.map((x) => (x.id === m.id ? { ...x, lida: true } : x)) ?? null))
      .catch((e) => setErro(String(e)));
  }

  const naoLidas = (lista ?? []).filter((m) => !m.lida).length;
  const procurado = simples(busca.trim());
  const filtradas = (lista ?? []).filter(
    (m) => (aba === "todas" || !m.lida) && (!procurado || simples(`${m.assunto} ${m.remetente}`).includes(procurado)),
  );

  return (
    <>
      <header className="cabecalho">
        <h1>{t("mensagens.titulo")}</h1>
        <span className="suave">{t("mensagens.doSuap")}</span>
      </header>
      {mensagensDeExemplo && <p className="pequeno texto-atencao">{t("mensagens.exemplo")}</p>}
      {erro && <p className="aviso">{erro}</p>}
      <section className="email-principal">
        <div className="email-topo">
          <input
            type="search"
            className="email-busca"
            placeholder={t("mensagens.buscar")}
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setMostrar(POR_VEZ);
            }}
          />
        </div>
        <div className="email-abas" role="tablist">
          {ABAS.map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              className={`email-aba aba-principal ${aba === a ? "ativo" : ""}`}
              onClick={() => {
                setAba(a);
                setMostrar(POR_VEZ);
              }}
            >
              {t(`mensagens.abas.${a}`)}
              {a === "naoLidas" && naoLidas > 0 && <span className="contador">{naoLidas}</span>}
            </button>
          ))}
        </div>
        {lista === null ? null : filtradas.length === 0 ? (
          <p className="email-vazio suave">{t(lista.length === 0 ? "mensagens.vazia" : procurado ? "mensagens.nadaEncontrado" : "mensagens.semNaoLidas")}</p>
        ) : (
          <ul className="email-lista">
            {filtradas.slice(0, mostrar).map((m) => (
              <li key={m.id} className={`email-linha ${m.lida ? "lido" : "nao-lido"}`} data-destaque={`mensagem:${m.id}`}>
                <button type="button" className="email-linha-conteudo mensagem-linha" title={t("mensagens.abrirDica")} onClick={() => abrir(m)}>
                  <span className="email-remetente">{m.remetente}</span>
                  <span className="email-resumo">
                    <span className="email-assunto">{m.assunto}</span>
                  </span>
                  <span className="email-data">{m.data && formatarDataEmail(m.data)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {filtradas.length > mostrar && (
          <button type="button" className="botao mensagens-mais" onClick={() => setMostrar(mostrar + POR_VEZ)}>
            {t("mensagens.mais", { count: filtradas.length - mostrar })}
          </button>
        )}
      </section>
    </>
  );
}
