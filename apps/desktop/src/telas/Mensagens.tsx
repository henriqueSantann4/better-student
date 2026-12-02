import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { iniciais, type MensagemSuap } from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail } from "../formatos";
import { abrirMensagemNoSuap, lerMensagens, lerTexto, mensagensDeExemplo, PrecisaEntrar } from "../mensagens";
import { useSincronizacao } from "../sincronizacao";
import { ChatMoodle } from "./ChatMoodle";
import { CorpoHtml } from "./Email";

/** Quantas mensagens aparecem de cada vez. */
const POR_VEZ = 30;
const ABAS = ["todas", "naoLidas"] as const;

/** Acentos e maiúsculas não atrapalham a busca. */
const simples = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const PARTES = ["suap", "moodle"] as const;

/** A tela Mensagens: a caixa do SUAP e o chat do Moodle. */
export function Mensagens({ abrirId = null }: { abrirId?: string | null }) {
  const { t } = useTranslation();
  const [parte, setParte] = useState<(typeof PARTES)[number]>("suap");
  return (
    <>
      <header className="cabecalho cabecalho-config">
        <h1>{t("mensagens.titulo")}</h1>
        <div className="abas-config" role="tablist" aria-label={t("mensagens.titulo")}>
          {PARTES.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={parte === p} className={parte === p ? "ativo" : ""} onClick={() => setParte(p)}>
              {t(`mensagens.partes.${p}`)}
            </button>
          ))}
        </div>
      </header>
      {parte === "suap" ? <MensagensSuap abrirId={abrirId} /> : <ChatMoodle />}
    </>
  );
}

/**
 * A caixa de mensagens do SUAP. A lista vem em toda atualização do SUAP; o
 * texto, só quando o aluno abre a mensagem (`abrirId` = já abre uma, vinda do
 * Início), para não marcar como lida no SUAP uma que ele não leu.
 */
function MensagensSuap({ abrirId }: { abrirId: string | null }) {
  const { t } = useTranslation();
  const { banco } = useSemestre();
  const { versao } = useSincronizacao();
  const [lista, setLista] = useState<MensagemSuap[] | null>(null);
  const [aba, setAba] = useState<(typeof ABAS)[number]>("todas");
  const [busca, setBusca] = useState("");
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [erro, setErro] = useState<string | null>(null);
  const [abertaId, setAbertaId] = useState(abrirId);

  useEffect(() => {
    lerMensagens(banco).then(setLista).catch((e) => setErro(String(e)));
  }, [banco, versao]);

  const marcar = useCallback((id: string) => {
    setLista((atual) => atual?.map((x) => (x.id === id ? { ...x, lida: true } : x)) ?? null);
  }, []);
  const aberta = lista?.find((m) => m.id === abertaId);

  const naoLidas = (lista ?? []).filter((m) => !m.lida).length;
  const procurado = simples(busca.trim());
  const filtradas = (lista ?? []).filter(
    (m) => (aba === "todas" || !m.lida) && (!procurado || simples(`${m.assunto} ${m.remetente}`).includes(procurado)),
  );

  return (
    <>
      {mensagensDeExemplo && <p className="pequeno texto-atencao">{t("mensagens.exemplo")}</p>}
      {erro && <p className="aviso">{erro}</p>}
      {aberta ? (
        <section className="email-principal">
          <Leitura key={aberta.id} mensagem={aberta} aoLer={marcar} aoVoltar={() => setAbertaId(null)} />
        </section>
      ) : (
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
                <button type="button" className="email-linha-conteudo mensagem-linha" onClick={() => setAbertaId(m.id)}>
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
      )}
    </>
  );
}

/** Uma mensagem aberta, como um e-mail. O texto vem guardado ou do SUAP. */
function Leitura({
  mensagem,
  aoLer,
  aoVoltar,
}: {
  mensagem: MensagemSuap;
  aoLer: (id: string) => void;
  aoVoltar: () => void;
}) {
  const { t } = useTranslation();
  const { banco } = useSemestre();
  const { entrarNoSuap, fontes } = useSincronizacao();
  const [texto, setTexto] = useState<string | null>(null);
  const [falha, setFalha] = useState<"login" | "erro" | null>(null);
  const { id } = mensagem;

  // Uma busca por vez: o React, em desenvolvimento, roda os efeitos duas vezes.
  const buscar = useCallback(() => {
    let vivo = true;
    setFalha(null);
    textoDe(banco, id)
      .then((x) => {
        if (!vivo) return;
        setTexto(x);
        aoLer(id);
      })
      .catch((e) => vivo && setFalha(e instanceof PrecisaEntrar ? "login" : "erro"));
    return () => {
      vivo = false;
    };
  }, [banco, id, aoLer]);
  useEffect(() => buscar(), [buscar]);

  const atualizando = fontes.suap.estado === "buscando";
  return (
    <article className="email-leitura">
      <div className="email-leitura-barra">
        <button type="button" className="botao" onClick={aoVoltar}>
          {t("mensagens.voltar")}
        </button>
      </div>
      <div className="email-leitura-titulo">
        <h2>{mensagem.assunto}</h2>
      </div>
      <div className="email-cabecalho">
        <span className="avatar">{iniciais(mensagem.remetente)}</span>
        <div className="item-texto">
          <strong>{mensagem.remetente}</strong>
        </div>
        <span className="pequeno suave">{mensagem.data && formatarDataEmail(mensagem.data, true)}</span>
      </div>
      {texto !== null ? (
        <CorpoHtml html={texto} titulo={mensagem.assunto} />
      ) : falha ? (
        <div className="email-corpo">
          <p>{t(`mensagens.falha.${falha}`)}</p>
          <div className="acoes">
            {falha === "login" && (
              <button type="button" className="botao primario" onClick={() => void entrarNoSuap()}>
                {t("mensagens.entrar")}
              </button>
            )}
            <button type="button" className="botao" onClick={() => buscar()}>
              {t("mensagens.tentar")}
            </button>
            <button type="button" className="link" onClick={() => void abrirMensagemNoSuap(banco, id)}>
              {t("mensagens.abrirSite")}
            </button>
          </div>
        </div>
      ) : (
        <p className="email-corpo suave" role="status">
          {t(atualizando ? "mensagens.esperando" : "mensagens.buscando")}
        </p>
      )}
    </article>
  );
}

/** Buscas em andamento, para a mesma mensagem não ser pedida duas vezes ao SUAP. */
const emAndamento = new Map<string, Promise<string>>();
function textoDe(banco: Parameters<typeof lerTexto>[0], id: string): Promise<string> {
  const ja = emAndamento.get(id);
  if (ja) return ja;
  const busca = lerTexto(banco, id).finally(() => emAndamento.delete(id));
  emAndamento.set(id, busca);
  return busca;
}
