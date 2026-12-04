import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  nomeSeguro,
  normalizar,
  PASTA_SEM_DISCIPLINA,
  pastaDaDisciplina,
  tamanhoLegivel,
  type ArquivoMoodle,
  type Disciplina,
  type MaterialSuap,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import * as arquivos from "../materiais";
import type { PastaMaterial } from "../materiais";
import { abrirNoNavegador as abrirLink, lerSiteMoodle } from "../moodle/api";
import { baixarMateriaisSuap, lerServidorSuap } from "../suap";
import { formatarData } from "../formatos";
import { lerCacheMoodle, salaDaDisciplina, type CacheMoodle } from "../moodle/cache";
import { useSincronizacao, type EstadoFonte } from "../sincronizacao";
import { SeletorSemestre } from "./SeletorSemestre";

/** Data de modificação (milissegundos) no formato curto: "18/11/2026 14:30". */
function quando(ms: number): string {
  return ms ? new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" }).format(new Date(ms)) : "";
}

/** Extensão em maiúsculas, para a etiqueta do tipo (PDF, PPTX...). */
function tipoDo(nome: string): string {
  const i = nome.lastIndexOf(".");
  return i > 0 && nome.length - i <= 6 ? nome.slice(i + 1).toUpperCase() : "";
}

/**
 * Aviso de um download que não deu certo: o motivo e, quando falta o login,
 * a pergunta se o aluno quer entrar no SUAP (o Moodle também entra por ele).
 */
interface AvisoDownload {
  texto: string;
  entrar: boolean;
}

/** Quanto tempo o aviso fica na tela, se ninguém mexer nele. */
const AVISO_MS = 20_000;

/** Erros do Moodle que querem dizer "sem conexão": a chave não existe ou não vale mais. */
function moodleSemConexao(erro: string): boolean {
  return /não conectado|chave expirada|HTTP 401|HTTP 403/i.test(erro);
}

interface Contexto {
  raiz: string;
  /** No modo navegador, tudo é de exemplo e nada mexe em disco. */
  exemplo: boolean;
}

/**
 * A pasta de materiais, as pastas lidas do disco (de novo quando a janela
 * volta ao foco) e o que dá para baixar do Moodle e do SUAP. Usado em
 * Materiais e na página da matéria.
 */
function useMateriais() {
  const { banco, disciplinas, historico } = useSemestre();
  const [ctx, setCtx] = useState<Contexto | null>(null);
  const [pastas, setPastas] = useState<PastaMaterial[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { fontes, versao } = useSincronizacao();
  const [cache, setCache] = useState<CacheMoodle | null>(null);
  const [site, setSite] = useState<string | null>(null);
  const [servidorSuap, setServidorSuap] = useState<string | null>(null);
  // Fica à parte do erro da tela: reler a pasta depois do download não o apaga.
  const [aviso, setAviso] = useState<AvisoDownload | null>(null);
  const fecharAviso = useCallback(() => setAviso(null), []);

  // A lista do Moodle vem da última atualização (ao abrir o app ou no botão
  // Atualizar): a tela abre na hora, já sabendo quantos arquivos cada sala tem.
  useEffect(() => {
    lerCacheMoodle(banco).then(setCache).catch(() => setCache(null));
    lerSiteMoodle(banco).then(setSite).catch(() => setSite(null));
    lerServidorSuap(banco).then(setServidorSuap).catch(() => setServidorSuap(null));
  }, [banco, versao]);

  /** Arquivos da sala do Moodle de uma pasta; `null` = sem sala (ou sem Moodle). */
  const doMoodle = (pasta: string): ArquivoMoodle[] | null => {
    // O cache do Moodle é do semestre atual: num anterior, não há o que baixar dele.
    if (historico) return null;
    const d = disciplinas.find((x) => pastaDaDisciplina(x.nome) === pasta);
    const sala = d ? salaDaDisciplina(cache, d, disciplinas) : null;
    return sala ? (cache?.arquivos[sala.id] ?? []) : null;
  };
  /** Materiais de Aula da Turma Virtual do SUAP de uma pasta; `null` = sem dados do SUAP. */
  const doSuap = (pasta: string): MaterialSuap[] | null =>
    disciplinas.find((x) => pastaDaDisciplina(x.nome) === pasta)?.suap?.materiais ?? null;
  const paraBaixar = (p: PastaMaterial) => {
    const tem = new Set(p.arquivos.map((a) => a.nome.toLowerCase()));
    const moodle = (doMoodle(p.pasta) ?? []).filter((a) => !tem.has(a.nome.toLowerCase())).length;
    const suap = (doSuap(p.pasta) ?? []).filter((m) => !materialBaixado(p, m)).length;
    return moodle + suap;
  };

  const nomesPastas = useMemo(
    () => [...disciplinas.map((d) => pastaDaDisciplina(d.nome)), PASTA_SEM_DISCIPLINA],
    [disciplinas],
  );

  useEffect(() => {
    if (arquivos.materiaisDisponivel()) {
      arquivos.lerPastaMateriais(banco).then((raiz) => setCtx({ raiz, exemplo: false })).catch((e) => setErro(String(e)));
    } else if (import.meta.env.DEV) {
      setCtx({ raiz: "Documentos\\Better Student\\Materiais", exemplo: true });
    }
  }, [banco]);

  const recarregar = useCallback(async () => {
    if (!ctx) return;
    try {
      const lidas = ctx.exemplo
        ? (await import("../exemplosMateriais")).pastasDeExemplo(nomesPastas)
        : await arquivos.listar(ctx.raiz, nomesPastas);
      setPastas(lidas);
      setErro(null);
    } catch (e) {
      setErro(String(e));
    }
  }, [ctx, nomesPastas]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // Lê de novo quando a janela volta ao foco: o aluno pode ter mexido na pasta pelo Explorer.
  useEffect(() => {
    const aoFocar = () => void recarregar();
    window.addEventListener("focus", aoFocar);
    return () => window.removeEventListener("focus", aoFocar);
  }, [recarregar]);
  return { ctx, pastas, erro, setErro, fontes, cache, site, servidorSuap, aviso, setAviso, fecharAviso, doMoodle, doSuap, paraBaixar, recarregar };
}

/**
 * Materiais: uma pasta por disciplina no disco, mais a "_Sem disciplina".
 * A lista vem do próprio disco (o banco não guarda os arquivos), então o que
 * o aluno colocar pela pasta, no Explorer, também aparece aqui.
 */
export function Materiais({ disciplinaId = null }: { disciplinaId?: string | null }) {
  const { t } = useTranslation();
  const { disciplinas } = useSemestre();
  const { ctx, pastas, erro, setErro, fontes, cache, site, servidorSuap, aviso, setAviso, fecharAviso, doMoodle, doSuap, paraBaixar, recarregar } =
    useMateriais();
  // Vindo do Início (um arquivo novo), já abre a pasta da matéria dele.
  const [selecionada, setSelecionada] = useState<string | null>(() => {
    const d = disciplinas.find((x) => x.id === disciplinaId);
    return d ? pastaDaDisciplina(d.nome) : null;
  });
  const [busca, setBusca] = useState("");

  if (!arquivos.materiaisDisponivel() && !import.meta.env.DEV) {
    return <p className="cartao suave">{t("materiais.soNoApp")}</p>;
  }

  // Sem escolha ainda, abre a primeira disciplina (a tela nunca fica vazia).
  const pastaAtual = pastas?.find((p) => p.pasta === selecionada) ?? pastas?.[0] ?? null;
  const nomeDe = (pasta: string) =>
    pasta === PASTA_SEM_DISCIPLINA ? t("materiais.semDisciplina") : (disciplinas.find((d) => pastaDaDisciplina(d.nome) === pasta)?.nome ?? pasta);

  return (
    <>
      <header className="cabecalho">
        <h1>{t("materiais.titulo")}</h1>
        <SeletorSemestre />
        {ctx && (
          <button
            type="button"
            className="botao empurrar-direita"
            disabled={ctx.exemplo}
            onClick={() => void arquivos.abrir(ctx.raiz, null).catch((e) => setErro(String(e)))}
          >
            {t("materiais.abrirPastaGeral")}
          </button>
        )}
      </header>
      {ctx && <p className="pequeno suave">{t("materiais.local", { pasta: ctx.raiz })}</p>}
      {ctx?.exemplo && <p className="pequeno texto-atencao">{t("materiais.exemplo")}</p>}
      {erro && <p className="aviso">{erro}</p>}

      <input
        className="materiais-busca"
        type="search"
        placeholder={t("materiais.buscar")}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      {busca.trim() ? (
        <ResultadosBusca busca={busca} pastas={pastas ?? []} nomeDe={nomeDe} ctx={ctx} aoErro={setErro} />
      ) : (
        <div className="materiais-layout">
          <ul className="materiais-pastas">
            {(pastas ?? []).map((p) => (
              <li key={p.pasta} data-destaque={`pasta:${disciplinas.find((d) => pastaDaDisciplina(d.nome) === p.pasta)?.id ?? p.pasta}`}>
                <button
                  type="button"
                  className={`materiais-pasta ${p.pasta === pastaAtual?.pasta ? "ativa" : ""}`}
                  onClick={() => setSelecionada(p.pasta)}
                >
                  <span>{nomeDe(p.pasta)}</span>
                  <span className="pequeno suave">
                    {t("materiais.arquivos", { count: p.arquivos.length })}
                    {paraBaixar(p) > 0 && ` · ${t("materiais.paraBaixar", { count: paraBaixar(p) })}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {pastaAtual && ctx ? (
            <PainelPasta
              key={pastaAtual.pasta}
              pasta={pastaAtual}
              titulo={nomeDe(pastaAtual.pasta)}
              ctx={ctx}
              moodle={doMoodle(pastaAtual.pasta)}
              suap={doSuap(pastaAtual.pasta)}
              servidorSuap={servidorSuap}
              site={site}
              fonte={cache ? null : fontes.moodle}
              aoMudar={recarregar}
              aoErro={setErro}
              aoAviso={setAviso}
            />
          ) : (
            <p className="cartao suave">{t("materiais.escolha")}</p>
          )}
        </div>
      )}
      {aviso && <AvisoFlutuante aviso={aviso} aoFechar={fecharAviso} />}
    </>
  );
}

/** Os materiais de uma matéria só, na página dela. */
export function MateriaisDaDisciplina({ disciplina }: { disciplina: Disciplina }) {
  const { t } = useTranslation();
  const m = useMateriais();
  if (!arquivos.materiaisDisponivel() && !import.meta.env.DEV) {
    return <p className="cartao suave">{t("materiais.soNoApp")}</p>;
  }
  const nome = pastaDaDisciplina(disciplina.nome);
  const pasta = m.pastas?.find((p) => p.pasta === nome) ?? null;
  return (
    <>
      {m.erro && <p className="aviso">{m.erro}</p>}
      {pasta && m.ctx ? (
        <PainelPasta
          pasta={pasta}
          titulo={t("materias.materiais")}
          ctx={m.ctx}
          moodle={m.doMoodle(nome)}
          suap={m.doSuap(nome)}
          servidorSuap={m.servidorSuap}
          site={m.site}
          fonte={m.cache ? null : m.fontes.moodle}
          aoMudar={m.recarregar}
          aoErro={m.setErro}
          aoAviso={m.setAviso}
        />
      ) : (
        <p className="cartao suave">{t("app.carregando")}</p>
      )}
      {m.aviso && <AvisoFlutuante aviso={m.aviso} aoFechar={m.fecharAviso} />}
    </>
  );
}

/** Aviso no canto da tela, que some sozinho; com o botão de entrar quando falta o login. */
function AvisoFlutuante({ aviso, aoFechar }: { aviso: AvisoDownload; aoFechar: () => void }) {
  const { t } = useTranslation();
  const { entrarNoSuap } = useSincronizacao();

  useEffect(() => {
    const relogio = window.setTimeout(aoFechar, AVISO_MS);
    return () => window.clearTimeout(relogio);
  }, [aviso, aoFechar]);

  return (
    <div className="aviso-flutuante cartao" role="alert">
      <p>{aviso.texto}</p>
      {aviso.entrar && <p className="pequeno suave">{t("materiais.avisos.depoisDeEntrar")}</p>}
      <div className="acoes">
        {aviso.entrar && (
          <button
            type="button"
            className="botao primario"
            onClick={() => {
              void entrarNoSuap();
              aoFechar();
            }}
          >
            {t("atualizar.entrarSuap")}
          </button>
        )}
        <button type="button" className="botao" onClick={aoFechar}>
          {aviso.entrar ? t("materiais.avisos.agoraNao") : t("comum.fechar")}
        </button>
      </div>
    </div>
  );
}

function ResultadosBusca({
  busca,
  pastas,
  nomeDe,
  ctx,
  aoErro,
}: {
  busca: string;
  pastas: PastaMaterial[];
  nomeDe: (pasta: string) => string;
  ctx: Contexto | null;
  aoErro: (erro: string) => void;
}) {
  const { t } = useTranslation();
  const termo = normalizar(busca.trim());
  const achados = pastas.flatMap((p) =>
    p.arquivos.filter((a) => normalizar(a.nome).includes(termo)).map((a) => ({ pasta: p.pasta, arquivo: a })),
  );
  if (achados.length === 0) return <p className="cartao suave">{t("materiais.nadaEncontrado")}</p>;
  return (
    <section className="cartao">
      <ul className="lista">
        {achados.map(({ pasta, arquivo }) => (
          <li key={`${pasta}/${arquivo.nome}`} className="item">
            <span className="etiqueta neutra-tipo">{tipoDo(arquivo.nome)}</span>
            <div className="item-texto">
              <button
                type="button"
                className="link"
                disabled={!ctx || ctx.exemplo}
                onClick={() => ctx && void arquivos.abrir(ctx.raiz, pasta, arquivo.nome).catch((e) => aoErro(String(e)))}
              >
                {arquivo.nome}
              </button>
              <span className="pequeno suave">{nomeDe(pasta)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PainelPasta({
  pasta,
  titulo,
  ctx,
  moodle,
  suap,
  servidorSuap,
  site,
  fonte,
  aoMudar,
  aoErro,
  aoAviso,
}: {
  pasta: PastaMaterial;
  titulo: string;
  ctx: Contexto;
  moodle: ArquivoMoodle[] | null;
  suap: MaterialSuap[] | null;
  servidorSuap: string | null;
  site: string | null;
  /** Estado da busca do Moodle, quando ainda não há lista guardada. */
  fonte: EstadoFonte | null;
  aoMudar: () => Promise<void>;
  aoErro: (erro: string) => void;
  aoAviso: (aviso: AvisoDownload) => void;
}) {
  const { t } = useTranslation();
  const [passando, setPassando] = useState(false);
  const [copiados, setCopiados] = useState<number | null>(null);

  // Arquivos arrastados para a janela vão para a pasta aberta.
  useEffect(() => {
    if (ctx.exemplo) return;
    let parar: (() => void) | null = null;
    let ativo = true;
    void arquivos
      .ouvirArrastar(
        async (caminhos) => {
          try {
            const nomes = await arquivos.copiar(ctx.raiz, pasta.pasta, caminhos);
            setCopiados(nomes.length);
            await aoMudar();
          } catch (e) {
            aoErro(String(e));
          }
        },
        setPassando,
      )
      .then((desligar) => {
        if (ativo) parar = desligar;
        else desligar();
      });
    return () => {
      ativo = false;
      parar?.();
    };
  }, [ctx, pasta.pasta, aoMudar, aoErro]);

  const abrir = (arquivo: string | null) =>
    !ctx.exemplo && void arquivos.abrir(ctx.raiz, pasta.pasta, arquivo).catch((e) => aoErro(String(e)));

  return (
    <section className={`cartao materiais-painel ${passando ? "soltando" : ""}`}>
      <div className="resumo-topo">
        <h2>{titulo}</h2>
        <button type="button" className="botao" disabled={ctx.exemplo} onClick={() => abrir(null)}>
          {t("materiais.abrirPasta")}
        </button>
      </div>
      {passando ? (
        <p className="materiais-soltar">{t("materiais.solte", { pasta: titulo })}</p>
      ) : (
        <p className="pequeno suave">
          {copiados !== null ? t("materiais.copiados", { count: copiados }) : t("materiais.arraste")}
        </p>
      )}

      {pasta.arquivos.length === 0 ? (
        <p className="suave">{moodle && moodle.length > 0 ? t("materiais.nadaBaixado") : t("materiais.vazia")}</p>
      ) : (
        <ul className="lista">
          {pasta.arquivos.map((a) => (
            <li key={a.nome} className="item" data-destaque={`material:${a.nome}`}>
              <span className="etiqueta neutra-tipo">{tipoDo(a.nome)}</span>
              <div className="item-texto">
                <button type="button" className="link materiais-nome" disabled={ctx.exemplo} onClick={() => abrir(a.nome)}>
                  {a.nome}
                </button>
                <span className="pequeno suave">
                  {tamanhoLegivel(a.tamanho)} · {quando(a.modificado)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {pasta.pasta !== PASTA_SEM_DISCIPLINA && (
        <ParaBaixar
          pasta={pasta}
          ctx={ctx}
          moodle={moodle}
          suap={suap}
          servidorSuap={servidorSuap}
          site={site}
          fonte={fonte}
          aoMudar={aoMudar}
          aoAviso={aoAviso}
        />
      )}
    </section>
  );
}

/**
 * Arquivos que os professores postaram na sala do Moodle e que ainda não
 * estão na pasta. A lista já veio na atualização; o download só acontece
 * quando o aluno pede.
 */
function DoMoodle({
  pasta,
  ctx,
  arquivosMoodle,
  site,
  fonte,
  aoMudar,
  aoAviso,
}: {
  pasta: PastaMaterial;
  ctx: Contexto;
  arquivosMoodle: ArquivoMoodle[] | null;
  site: string | null;
  fonte: EstadoFonte | null;
  aoMudar: () => Promise<void>;
  aoAviso: (aviso: AvisoDownload) => void;
}) {
  const { t } = useTranslation();
  const [baixando, setBaixando] = useState<{ feitos: number; total: number } | null>(null);

  if (!arquivosMoodle) {
    // Sem lista guardada: diz por quê (buscando, sem conexão); sem sala, não mostra nada.
    const motivo = fonte?.estado === "buscando" ? "carregando" : fonte?.estado === "inativo" && !ctx.exemplo ? "sem_conexao" : null;
    return motivo ? <p className="pequeno suave materiais-moodle">{t(`materiais.moodle.${motivo}`)}</p> : null;
  }

  const jaTem = new Set(pasta.arquivos.map((a) => a.nome.toLowerCase()));
  const faltam = arquivosMoodle.filter((a) => !jaTem.has(a.nome.toLowerCase()));

  async function baixar(lista: ArquivoMoodle[]) {
    if (lista.length === 0) return;
    if (!site && !ctx.exemplo) {
      aoAviso({ texto: t("materiais.avisos.moodleEntrar"), entrar: true });
      return;
    }
    setBaixando({ feitos: 0, total: lista.length });
    const falhas: string[] = [];
    let semConexao = false;
    for (const [i, a] of lista.entries()) {
      try {
        if (!ctx.exemplo) await arquivos.baixarDoMoodle(ctx.raiz, pasta.pasta, a.nome, a.url, site!);
      } catch (e) {
        // Sem conexão, os outros também falhariam: para e pergunta se quer entrar.
        if (moodleSemConexao(String(e))) {
          semConexao = true;
          break;
        }
        falhas.push(t("materiais.moodle.falhou", { nome: a.nome, erro: String(e) }));
      }
      setBaixando({ feitos: i + 1, total: lista.length });
    }
    setBaixando(null);
    await aoMudar();
    // Depois de reler a pasta, para o aviso não sumir junto.
    if (semConexao) aoAviso({ texto: t("materiais.avisos.moodleEntrar"), entrar: true });
    else if (falhas.length > 0) aoAviso({ texto: resumirFalhas(t, falhas), entrar: false });
  }

  if (faltam.length === 0) {
    return arquivosMoodle.length > 0 ? <p className="pequeno texto-ok materiais-moodle">{t("materiais.moodle.tudoBaixado")}</p> : null;
  }
  return (
    <div className="materiais-moodle">
      <div className="resumo-topo">
        <h3 className="pequeno suave notas-subtitulo">{t("materiais.moodle.titulo", { count: faltam.length })}</h3>
        {!baixando && (
          <button type="button" className="botao primario" onClick={() => void baixar(faltam)}>
            {t("materiais.moodle.baixarTodos", { count: faltam.length })}
          </button>
        )}
      </div>
      {baixando && <p className="pequeno">{t("materiais.moodle.baixando", baixando)}</p>}
      <ul className="lista">
        {faltam.map((a) => (
          <li key={a.url + a.nome} className="item" data-destaque={`material:${a.nome}`}>
            <span className="etiqueta neutra-tipo">{tipoDo(a.nome)}</span>
            <div className="item-texto">
              <span>{a.nome}</span>
              <span className="pequeno suave">
                {[a.secao, a.recurso].filter(Boolean).join(" · ")} · {tamanhoLegivel(a.tamanho)}
              </span>
            </div>
            <button type="button" className="botao" disabled={!!baixando} onClick={() => void baixar([a])}>
              {t("materiais.moodle.baixar")}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Uma falha, ou a primeira e quantas mais. */
function resumirFalhas(t: ReturnType<typeof useTranslation>["t"], falhas: string[]): string {
  return falhas.length === 1 ? falhas[0]! : t("materiais.avisos.variasFalhas", { primeira: falhas[0], count: falhas.length - 1 });
}

/** Nome (sem extensão) com que um material do SUAP fica na pasta. */
function nomeDoMaterial(m: MaterialSuap): string {
  return nomeSeguro(m.descricao, "Material", 100);
}

/** Já existe na pasta um arquivo com o nome desse material (qualquer extensão)? */
function materialBaixado(pasta: PastaMaterial, m: MaterialSuap): boolean {
  const nome = nomeDoMaterial(m).toLowerCase();
  return pasta.arquivos.some((a) => {
    const ponto = a.nome.lastIndexOf(".");
    return (ponto > 0 ? a.nome.slice(0, ponto) : a.nome).toLowerCase() === nome;
  });
}

/**
 * O que ainda dá para baixar, separado por origem: os arquivos da sala do
 * Moodle e os Materiais de Aula da Turma Virtual do SUAP (o professor pode
 * usar os dois; separar evita confusão).
 */
function ParaBaixar(props: {
  pasta: PastaMaterial;
  ctx: Contexto;
  moodle: ArquivoMoodle[] | null;
  suap: MaterialSuap[] | null;
  servidorSuap: string | null;
  site: string | null;
  fonte: EstadoFonte | null;
  aoMudar: () => Promise<void>;
  aoAviso: (aviso: AvisoDownload) => void;
}) {
  const { t } = useTranslation();
  const tem = new Set(props.pasta.arquivos.map((a) => a.nome.toLowerCase()));
  const faltamMoodle = (props.moodle ?? []).filter((a) => !tem.has(a.nome.toLowerCase())).length;
  const faltamSuap = (props.suap ?? []).filter((m) => !materialBaixado(props.pasta, m)).length;
  // Abre na aba que tem algo para baixar (o Moodle primeiro).
  const [aba, setAba] = useState<"moodle" | "suap">(faltamMoodle === 0 && faltamSuap > 0 ? "suap" : "moodle");

  return (
    <div className="materiais-moodle">
      <div className="abas-materiais" role="tablist">
        {(["moodle", "suap"] as const).map((a) => {
          const faltam = a === "moodle" ? faltamMoodle : faltamSuap;
          return (
            <button key={a} type="button" role="tab" aria-selected={aba === a} className={aba === a ? "ativo" : ""} onClick={() => setAba(a)}>
              {t(`materiais.abas.${a}`)}
              {faltam > 0 && <span className="contagem">{faltam}</span>}
            </button>
          );
        })}
      </div>
      {aba === "moodle" ? (
        <DoMoodle
          pasta={props.pasta}
          ctx={props.ctx}
          arquivosMoodle={props.moodle}
          site={props.site}
          fonte={props.fonte}
          aoMudar={props.aoMudar}
          aoAviso={props.aoAviso}
        />
      ) : (
        <DoSuap
          pasta={props.pasta}
          ctx={props.ctx}
          materiais={props.suap}
          servidor={props.servidorSuap}
          aoMudar={props.aoMudar}
          aoAviso={props.aoAviso}
        />
      )}
    </div>
  );
}

/**
 * Materiais de Aula da Turma Virtual do SUAP. O download é feito pela janela
 * do SUAP (com o login do aluno), direto para a pasta da disciplina.
 * Material que é link para outro site abre no navegador.
 */
function DoSuap({
  pasta,
  ctx,
  materiais,
  servidor,
  aoMudar,
  aoAviso,
}: {
  pasta: PastaMaterial;
  ctx: Contexto;
  materiais: MaterialSuap[] | null;
  servidor: string | null;
  aoMudar: () => Promise<void>;
  aoAviso: (aviso: AvisoDownload) => void;
}) {
  const { t } = useTranslation();
  const [baixando, setBaixando] = useState<{ feitos: number; total: number } | null>(null);
  // Materiais que não são arquivo (link, página): oferecer abrir no navegador.
  const [links, setLinks] = useState<Set<string>>(new Set());

  if (materiais === null) return <p className="pequeno suave">{t("materiais.suap.semDados")}</p>;
  if (materiais.length === 0) return <p className="pequeno suave">{t("materiais.suap.nenhum")}</p>;
  const faltam = materiais.filter((m) => !materialBaixado(pasta, m));

  async function baixar(lista: MaterialSuap[]) {
    if (lista.length === 0 || ctx.exemplo) return;
    if (!servidor) {
      aoAviso({ texto: t("materiais.avisos.suapEntrar"), entrar: true });
      return;
    }
    setBaixando({ feitos: 0, total: lista.length });
    let feitos = 0;
    const falhas: string[] = [];
    let aviso: AvisoDownload | null = null;
    try {
      const motivo = await baixarMateriaisSuap(
        servidor,
        ctx.raiz,
        pasta.pasta,
        lista.map((m) => ({ caminho: m.caminho, nome: nomeDoMaterial(m) })),
        (r) => {
          feitos++;
          setBaixando({ feitos, total: lista.length });
          const m = lista[r.indice];
          if (!r.ok && m) {
            if (r.erro === "externo" || r.erro === "pagina") setLinks((atual) => new Set(atual).add(m.id));
            else falhas.push(t("materiais.moodle.falhou", { nome: m.descricao, erro: r.erro ?? "?" }));
          }
        },
      );
      if (motivo === "login") aviso = { texto: t("materiais.avisos.suapEntrar"), entrar: true };
      else if (falhas.length > 0) aviso = { texto: resumirFalhas(t, falhas), entrar: false };
    } catch (e) {
      aviso = { texto: t("materiais.avisos.suapFalhou", { erro: String(e) }), entrar: false };
    } finally {
      setBaixando(null);
      await aoMudar();
      // Depois de reler a pasta, para o aviso não sumir junto.
      if (aviso) aoAviso(aviso);
    }
  }

  const abrirNoNavegador = (m: MaterialSuap) => servidor && void abrirLink(new URL(m.caminho, servidor).toString());

  return (
    <>
      <div className="resumo-topo">
        <h3 className="pequeno suave notas-subtitulo">
          {faltam.length > 0 ? t("materiais.suap.titulo", { count: faltam.length }) : t("materiais.suap.tudoBaixado")}
        </h3>
        {faltam.length > 0 && !baixando && (
          <button type="button" className="botao primario" disabled={ctx.exemplo} onClick={() => void baixar(faltam)}>
            {t("materiais.moodle.baixarTodos", { count: faltam.length })}
          </button>
        )}
      </div>
      {baixando && <p className="pequeno">{t("materiais.moodle.baixando", baixando)}</p>}
      {faltam.length > 0 && (
        <ul className="lista">
          {faltam.map((m) => (
            <li key={m.id} className="item" data-destaque={`material:${m.descricao}`}>
              <span className="etiqueta neutra-tipo">SUAP</span>
              <div className="item-texto">
                <span>{m.descricao}</span>
                {m.data && <span className="pequeno suave">{formatarData(m.data)}</span>}
              </div>
              {links.has(m.id) ? (
                <button type="button" className="botao" onClick={() => abrirNoNavegador(m)}>
                  {t("materiais.suap.abrir")}
                </button>
              ) : (
                <button type="button" className="botao" disabled={!!baixando || ctx.exemplo} onClick={() => void baixar([m])}>
                  {t("materiais.moodle.baixar")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {links.size > 0 && <p className="pequeno suave">{t("materiais.suap.linksDica")}</p>}
    </>
  );
}

