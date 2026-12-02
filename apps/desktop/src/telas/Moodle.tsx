import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  casarDisciplinaMoodle,
  ErroMoodle,
  proximosPrazos,
  tarefas as repoTarefas,
  type FilaPrazo,
  type Tarefa,
} from "@better-student/shared";
import { useApp, useSemestre } from "../contexto";
import { useSincronizacao } from "../sincronizacao";
import { formatarPrazo } from "../formatos";
import { useIrPara } from "../navegacao";
import {
  abrirNoNavegador,
  carregarPainel,
  conectar,
  desconectar,
  estaConectado,
  lerSiteMoodle,
  moodleDisponivel,
  type PainelMoodle,
} from "../moodle/api";

const FILAS: FilaPrazo[] = ["provas", "trabalhos", "tarefas"];

/**
 * Atividades: tudo o que está pendente, nas mesmas filas dos "Próximos
 * prazos" do Início (que são um resumo desta tela): provas, trabalhos e
 * tarefas, vindos do SUAP, do Moodle ou anotados na Agenda, mais as
 * atrasadas. As do Moodle têm o botão para abrir a página da atividade.
 * Embaixo, a conexão com o Moodle e as salas.
 *
 * `disciplinaId` = a matéria escolhida ao chegar por um "Abrir" da Agenda ou
 * do Início (o filtro já vem nela).
 */
export function Moodle({ disciplinaId = null }: { disciplinaId?: string | null }) {
  const { t } = useTranslation();
  const { banco, disciplinas } = useSemestre();
  const { versao } = useSincronizacao();
  // "" = todas as matérias.
  const [filtro, setFiltro] = useState(disciplinaId ?? "");
  const [tarefas, setTarefas] = useState<Tarefa[] | null>(null);

  useEffect(() => {
    repoTarefas.listar(banco).then(setTarefas).catch(() => setTarefas([]));
  }, [banco, versao]);

  return (
    <>
      <header className="cabecalho">
        <h1>{t("moodle.tituloAtividades")}</h1>
        <label className="atividades-filtro empurrar-direita">
          <span className="so-leitor">{t("moodle.filtro")}</span>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">{t("moodle.todas")}</option>
            {disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
        </label>
      </header>
      {tarefas && <ListaPendentes tarefas={tarefas} filtro={filtro} aoFiltrar={setFiltro} />}
      <SecaoMoodle />
    </>
  );
}

/** As pendentes, em filas: atrasadas, provas, trabalhos e tarefas (todas, sem o limite do Início). */
function ListaPendentes({ tarefas, filtro, aoFiltrar }: { tarefas: Tarefa[]; filtro: string; aoFiltrar: (id: string) => void }) {
  const { t } = useTranslation();
  const { disciplinas } = useSemestre();
  const agora = new Date();
  const daMateria = filtro ? tarefas.filter((x) => x.disciplinaId === filtro) : tarefas;
  const prazos = proximosPrazos(daMateria, agora, Infinity);
  const filas: { chave: string; titulo: string; lista: Tarefa[]; atrasada?: boolean }[] = [
    { chave: "atrasadas", titulo: t("moodle.atrasadas"), lista: prazos.atrasadas, atrasada: true },
    ...FILAS.map((f) => ({ chave: f, titulo: t(`inicio.fila.${f}`), lista: prazos[f] })),
  ];
  const vazio = filas.every((f) => f.lista.length === 0);
  const escolhida = disciplinas.find((d) => d.id === filtro);
  const porId = new Map(disciplinas.map((d) => [d.id, d]));

  if (vazio) {
    return (
      <section className="cartao">
        <p className="suave">
          {escolhida ? t("moodle.nadaPendenteEm", { nome: escolhida.nome }) : t("moodle.nadaPendente")}{" "}
          {escolhida && (
            <button type="button" className="link" onClick={() => aoFiltrar("")}>
              {t("moodle.verTodas")}
            </button>
          )}
        </p>
      </section>
    );
  }

  return (
    <section className="cartao">
      {filas
        .filter((f) => f.lista.length > 0)
        .map((f) => (
          <div key={f.chave} className="inicio-fila">
            <h3 className={`pequeno ${f.atrasada ? "texto-perigo" : "suave"}`}>
              {f.titulo} <span className="contagem">{f.lista.length}</span>
            </h3>
            <ul className="lista">
              {f.lista.map((tarefa) => (
                <ItemPendente key={tarefa.id} tarefa={tarefa} cor={tarefa.disciplinaId ? (porId.get(tarefa.disciplinaId)?.cor ?? null) : null}
                  materia={tarefa.disciplinaId ? (porId.get(tarefa.disciplinaId)?.nome ?? null) : null} agora={agora} atrasada={!!f.atrasada} />
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}

function ItemPendente({
  tarefa,
  cor,
  materia,
  agora,
  atrasada,
}: {
  tarefa: Tarefa;
  cor: string | null;
  materia: string | null;
  agora: Date;
  atrasada: boolean;
}) {
  const { t } = useTranslation();
  const ir = useIrPara();
  const origem = tarefa.origem === "moodle" ? "Moodle" : tarefa.origem === "suap" ? "SUAP" : null;
  const proximo = !atrasada && new Date(tarefa.prazo!).getTime() - agora.getTime() < 2 * 86_400_000;
  return (
    <li className="item" data-destaque={`tarefa:${tarefa.id}`}>
      <span className="bolinha" style={{ background: cor ?? undefined }} />
      <div className="item-texto">
        <strong>{tarefa.titulo}</strong>
        <span className="pequeno suave">{[...new Set([materia, t(`agenda.tipos.${tarefa.tipo}`), origem].filter(Boolean))].join(" · ")}</span>
      </div>
      <span className={`pequeno inicio-quando ${atrasada ? "texto-perigo" : proximo ? "texto-atencao" : "suave"}`}>
        {formatarPrazo(tarefa.prazo!, agora)}
      </span>
      {tarefa.url ? (
        <button type="button" className="botao primario" onClick={() => void abrirNoNavegador(tarefa.url!)}>
          {t("moodle.abrir")}
        </button>
      ) : (
        <button type="button" className="botao" onClick={() => ir("agenda")}>
          {t("moodle.verNaAgenda")}
        </button>
      )}
    </li>
  );
}

/** A parte do Moodle: entrar (pelo SUAP, como no app oficial), as salas, atualizar e desconectar. */
function SecaoMoodle() {
  const { t } = useTranslation();
  const { banco } = useApp();
  const { atualizarMoodle } = useSincronizacao();
  // undefined = carregando; null = o campus não tem Moodle conhecido (o aluno informa).
  const [site, setSite] = useState<string | null | undefined>(undefined);
  const [conectado, setConectado] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    void lerSiteMoodle(banco).then(setSite);
  }, [banco]);

  useEffect(() => {
    if (!site) return;
    if (!moodleDisponivel()) {
      setConectado(false);
      return;
    }
    estaConectado(site).then(setConectado).catch(() => setConectado(false));
  }, [site]);

  if (!moodleDisponivel()) {
    return (
      <section className="cartao">
        <h2>{t("moodle.titulo")}</h2>
        <p className="suave">{t("moodle.soNoApp")}</p>
      </section>
    );
  }
  if (site === undefined || (site && conectado === undefined)) return <p className="suave">{t("app.carregando")}</p>;
  if (!site || !conectado) {
    return (
      <ConectarMoodle
        site={site ?? ""}
        aoMudarSite={setSite}
        aoConectar={() => {
          setConectado(true);
          // Já traz atividades, notas e a lista de arquivos (Materiais, Notas, Agenda).
          void atualizarMoodle();
        }}
      />
    );
  }
  return (
    <PainelConectado
      site={site}
      aoDesconectar={() => {
        void desconectar(site).then(() => setConectado(false));
      }}
    />
  );
}

function ConectarMoodle({
  site,
  aoMudarSite,
  aoConectar,
}: {
  site: string;
  aoMudarSite: (site: string) => void;
  aoConectar: () => void;
}) {
  const { t } = useTranslation();
  const { banco } = useApp();
  const [endereco, setEndereco] = useState(site);
  const [aguardando, setAguardando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pararEspera = useRef<(() => void) | null>(null);

  useEffect(() => () => pararEspera.current?.(), []);

  async function entrar() {
    setErro(null);
    setAguardando(true);
    try {
      const limpo = endereco.trim().replace(/\/+$/, "");
      aoMudarSite(limpo);
      pararEspera.current = await conectar(banco, limpo, (falha) => {
        setAguardando(false);
        if (falha) setErro(falha);
        else aoConectar();
      });
    } catch (falha) {
      setAguardando(false);
      setErro(String(falha));
    }
  }

  return (
    <section className="cartao">
      <h2>{t("moodle.titulo")}</h2>
      <p className="suave">{t("moodle.descricao")}</p>
      <ol className="passos pequeno">
        <li>{t("moodle.passo1")}</li>
        <li>{t("moodle.passo2")}</li>
        <li>{t("moodle.passo3")}</li>
      </ol>
      {!site && <p className="pequeno texto-atencao">{t("moodle.semSite")}</p>}
      {aguardando ? (
        <div className="acoes">
          <p className="pequeno">{t("moodle.aguardando")}</p>
          <button
            type="button"
            className="botao"
            onClick={() => {
              pararEspera.current?.();
              setAguardando(false);
            }}
          >
            {t("comum.cancelar")}
          </button>
        </div>
      ) : (
        <button type="button" className="botao primario" onClick={entrar} disabled={!endereco.trim()}>
          {t("moodle.entrar")}
        </button>
      )}
      {erro && <p className="aviso">{erro}</p>}
      <details className="pequeno" open={!site}>
        <summary>{t("moodle.outroSite")}</summary>
        <label className="formulario">
          {t("moodle.endereco")}
          <input value={endereco} onChange={(e) => setEndereco(e.target.value)} placeholder="https://moodle.exemplo.edu.br" />
        </label>
      </details>
      <p className="pequeno suave">{t("moodle.seguranca")}</p>
    </section>
  );
}

function PainelConectado({ site, aoDesconectar }: { site: string; aoDesconectar: () => void }) {
  const { t } = useTranslation();
  const { atualizarMoodle } = useSincronizacao();
  const { dados } = useApp();
  const disciplinasApp = dados?.disciplinas ?? [];
  const [painel, setPainel] = useState<PainelMoodle | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const buscando = useRef(false);

  const atualizar = useCallback(async () => {
    if (buscando.current) return;
    buscando.current = true;
    setCarregando(true);
    setErro(null);
    try {
      setPainel(await carregarPainel(site));
      // O botão Atualizar também refaz as atividades, a lista de arquivos e as notas guardadas.
      void atualizarMoodle();
    } catch (falha) {
      // Chave revogada ou expirada: o jeito é entrar de novo.
      if (falha instanceof ErroMoodle && /invalidtoken|accessexception/i.test(falha.codigo)) {
        setErro(t("moodle.chaveInvalida"));
      } else {
        setErro(String(falha));
      }
    } finally {
      buscando.current = false;
      setCarregando(false);
    }
  }, [site, t, atualizarMoodle]);

  // Ao abrir a aba, só o painel (as atividades já vieram na atualização ao abrir o app).
  useEffect(() => {
    if (buscando.current) return;
    buscando.current = true;
    setCarregando(true);
    carregarPainel(site)
      .then(setPainel)
      .catch((falha) =>
        setErro(falha instanceof ErroMoodle && /invalidtoken|accessexception/i.test(falha.codigo) ? t("moodle.chaveInvalida") : String(falha)),
      )
      .finally(() => {
        buscando.current = false;
        setCarregando(false);
      });
  }, [site, t]);

  return (
    <section className="cartao">
      <div className="resumo-topo">
        <h2>
          {t("moodle.titulo")}
          {painel && (
            <span className="pequeno suave">
              {" "}
              · {painel.info.nomeSite} · {painel.info.nomeUsuario}
            </span>
          )}
        </h2>
        <div className="acoes">
          <button type="button" className="botao" onClick={atualizar} disabled={carregando}>
            {carregando ? t("moodle.carregando") : t("moodle.atualizar")}
          </button>
          <button
            type="button"
            className="botao perigo"
            onClick={() => {
              if (window.confirm(t("moodle.confirmarDesconectar"))) aoDesconectar();
            }}
          >
            {t("moodle.desconectar")}
          </button>
        </div>
      </div>

      {erro && <p className="aviso faixa">{erro}</p>}

      {painel && (
        <>
          <h3 className="pequeno suave">{t("moodle.disciplinas", { count: painel.disciplinas.length })}</h3>
          <ul className="lista">
            {painel.disciplinas.map((d) => {
              // Mostra o nome da disciplina do app (com a cor), quando a sala casa com uma.
              const doApp = casarDisciplinaMoodle(d, disciplinasApp);
              return (
                <li key={d.id} className={`item ${doApp ? "" : "passado"}`}>
                  <span className="bolinha" style={{ background: doApp?.cor ?? undefined }} />
                  <div className="item-texto">
                    <strong>{doApp?.nome ?? d.nome}</strong>
                    <span className="pequeno suave">
                      {[
                        doApp ? d.nome : t("moodle.semDisciplina"),
                        d.progresso !== null ? t("moodle.progresso", { valor: d.progresso }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
