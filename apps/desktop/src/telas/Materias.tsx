import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  diasDeAula,
  encontrosRestantes,
  mediaAtual,
  mensagemDaMateria,
  nivelFaltas,
  professoresDe,
  resumirFaltas,
  tarefas as repoTarefas,
  type Disciplina,
  type MensagemSuap,
  type PessoaDaSala,
  type Tarefa,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarDataEmail, formatarPercentual, formatarPrazo, nomeDia } from "../formatos";
import { abrirTarefa, useIrPara } from "../navegacao";
import { chatParaBusca, type DestinoBusca } from "../busca";
import { lerMensagens } from "../mensagens";
import { lerCacheMoodle, salaDaDisciplina } from "../moodle/cache";
import { useSincronizacao } from "../sincronizacao";
import { ResumoDisciplina } from "./Faltas";
import { MateriaisDaDisciplina } from "./Materiais";
import { ConteudoNotas, NotaComMarca, useCasamentoMoodle } from "./Notas";
import { SeletorSemestre } from "./SeletorSemestre";
import { SimuladorNotas } from "./SimuladorNotas";

/** Mensagens do SUAP mostradas na página da matéria (as mais novas). */
const MENSAGENS_NA_PAGINA = 5;

/**
 * Matérias: um cartão por matéria do semestre escolhido (o atual ou um
 * anterior) e, ao clicar, a página dela, com tudo o que as outras telas
 * mostram daquela matéria: nota, faltas, provas e entregas, materiais e o
 * professor. Nada aqui é dado novo: é o mesmo das outras telas, junto.
 *
 * `disciplinaId` = a matéria a abrir ao chegar (pela busca ou pelo Início).
 */
export function Materias({ disciplinaId = null, aoAbrir }: { disciplinaId?: string | null; aoAbrir: (destino: DestinoBusca) => void }) {
  const { t } = useTranslation();
  const { banco, disciplinas, historico } = useSemestre();
  const { versao } = useSincronizacao();
  const [aberta, setAberta] = useState<string | null>(disciplinaId);
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);

  useEffect(() => {
    repoTarefas.listar(banco).then(setTarefas).catch(() => setTarefas([]));
  }, [banco, versao]);

  const agora = new Date();
  // Pendentes da matéria: com prazo primeiro, na ordem; sem prazo no fim.
  const pendentesDe = (id: string) =>
    tarefas
      .filter((x) => x.disciplinaId === id && x.concluidaEm === null && x.excluidoEm === null)
      .sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"));

  // Trocar de semestre na caixa pode deixar a matéria aberta de fora: volta à lista.
  const materia = disciplinas.find((d) => d.id === aberta);
  if (materia) {
    return (
      <PaginaMateria
        key={materia.id}
        disciplina={materia}
        pendentes={historico ? null : pendentesDe(materia.id)}
        agora={agora}
        aoVoltar={() => setAberta(null)}
        aoAbrir={aoAbrir}
      />
    );
  }

  return (
    <>
      <header className="cabecalho">
        <h1>{t("materias.titulo")}</h1>
        <SeletorSemestre />
      </header>
      {disciplinas.length === 0 ? (
        <p className="cartao suave">{t("faltas.semDisciplinas")}</p>
      ) : (
        <ul className="materias-lista">
          {disciplinas.map((d) => (
            <li key={d.id}>
              <CartaoMateria
                disciplina={d}
                proxima={historico ? undefined : (pendentesDe(d.id).find((x) => x.prazo && new Date(x.prazo).getTime() >= agora.getTime()) ?? null)}
                agora={agora}
                aoAbrir={() => setAberta(d.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Faltas em uma frase, em dias de aula (a mesma conta da tela de Faltas). */
function useFaltasEmDias(disciplina: Disciplina): { texto: string; nivel: string; cor: string } {
  const { t } = useTranslation();
  const { semestre, horarios, faltas, historico } = useSemestre();
  const resumo = resumirFaltas(
    disciplina,
    faltas.filter((f) => f.disciplinaId === disciplina.id),
    semestre,
    disciplina.suap?.faltas ?? null,
  );
  const dias = diasDeAula(
    disciplina,
    horarios.filter((h) => h.disciplinaId === disciplina.id).map((h) => h.quantidadeAulas),
  );
  const porDia = dias.aulasPorDia ?? 0;
  const nivel = nivelFaltas(resumo, porDia);
  const texto = resumo.reprovadoPorFalta
    ? t("faltas.nivel.reprovado")
    : historico
      ? t("faltas.terminouCom", {
          valor: formatarPercentual(disciplina.suap?.frequencia ?? resumo.frequencia, disciplina.suap?.frequencia != null ? 2 : undefined),
        })
      : resumo.restantes === 0
        ? t("faltas.noLimite")
        : porDia === 0
          ? t("faltas.semDias")
          : encontrosRestantes(resumo.restantes, porDia) === 0
            ? t("faltas.nenhumDiaInteiro", { count: resumo.restantes })
            : t("faltas.podeFaltarDias", { count: encontrosRestantes(resumo.restantes, porDia) });
  // As mesmas cores da tela de Faltas: no limite ou reprovado em vermelho.
  const cor =
    resumo.reprovadoPorFalta || (!historico && (resumo.restantes === 0 || (porDia > 0 && encontrosRestantes(resumo.restantes, porDia) === 0)))
      ? "texto-perigo"
      : "";
  return { texto, nivel, cor };
}

function CartaoMateria({
  disciplina,
  proxima,
  agora,
  aoAbrir,
}: {
  disciplina: Disciplina;
  /** `undefined` = semestre anterior (sem a linha). */
  proxima?: Tarefa | null;
  agora: Date;
  aoAbrir: () => void;
}) {
  const { t } = useTranslation();
  const { historico } = useSemestre();
  const nota = mediaAtual(disciplina);
  const faltas = useFaltasEmDias(disciplina);

  return (
    <button
      type="button"
      className="resumo materia-cartao"
      style={{ borderTopColor: disciplina.cor ?? undefined }}
      data-destaque={`materia:${disciplina.id}`}
      onClick={aoAbrir}
    >
      <span className="resumo-topo">
        <strong>{disciplina.nome}</strong>
        {!historico && <span className={`etiqueta ${faltas.nivel}`}>{t(`faltas.nivel.${faltas.nivel}`)}</span>}
      </span>
      {disciplina.professor && <span className="pequeno suave">{disciplina.professor}</span>}
      <span className="materia-cartao-nota">
        <span className="pequeno suave">{t("materias.nota")}</span>
        <strong>{nota ? <NotaComMarca nota={nota} /> : "-"}</strong>
        {disciplina.suap?.situacao && <span className="pequeno suave">{disciplina.suap.situacao}</span>}
      </span>
      <span className={`pequeno ${faltas.cor}`}>{faltas.texto}</span>
      {proxima !== undefined && (
        <span className="pequeno">
          {proxima ? (
            <>
              <span className={proxima.tipo === "prova" ? "texto-perigo" : "suave"}>{t(`agenda.tipos.${proxima.tipo}`)}</span>
              {` · ${proxima.titulo} · ${formatarPrazo(proxima.prazo!, agora)}`}
            </>
          ) : (
            <span className="suave">{t("materias.nadaMarcado")}</span>
          )}
        </span>
      )}
    </button>
  );
}

/**
 * A página de uma matéria. No semestre anterior, só o que ainda interessa:
 * nota, faltas, avaliações e materiais (sem provas por vir, simulador nem chat).
 */
function PaginaMateria({
  disciplina,
  pendentes,
  agora,
  aoVoltar,
  aoAbrir,
}: {
  disciplina: Disciplina;
  /** `null` = semestre anterior. */
  pendentes: Tarefa[] | null;
  agora: Date;
  aoVoltar: () => void;
  aoAbrir: (destino: DestinoBusca) => void;
}) {
  const { t } = useTranslation();
  const { horarios, historico } = useSemestre();
  const { moodle, escolhas, casadasDe, escolher } = useCasamentoMoodle();
  const [simulando, setSimulando] = useState(false);
  const ir = useIrPara();
  const nota = mediaAtual(disciplina);

  // A página abre no topo, mesmo vindo de uma lista rolada.
  useEffect(() => {
    document.querySelector(".conteudo")?.scrollTo({ top: 0 });
  }, []);

  if (simulando && !historico) {
    return (
      <SimuladorNotas
        disciplina={disciplina}
        casadas={casadasDe(disciplina)}
        notasMoodle={moodle.porDisciplina.get(disciplina.id) ?? []}
        aoVoltar={() => setSimulando(false)}
      />
    );
  }

  const encontros = horarios
    .filter((h) => h.disciplinaId === disciplina.id)
    .sort((a, b) => a.diaSemana - b.diaSemana || a.inicio.localeCompare(b.inicio));

  return (
    <>
      <header className="cabecalho">
        <button type="button" className="botao" onClick={aoVoltar}>
          {t("materias.voltar")}
        </button>
        <h1 className="materia-titulo" style={{ borderLeftColor: disciplina.cor ?? undefined }}>
          {disciplina.nome}
        </h1>
      </header>

      <section className="cartao materia-bloco">
        <dl className="materia-resumo">
          <div>
            <dt className="pequeno suave">{t("materias.nota")}</dt>
            <dd>{nota ? <NotaComMarca nota={nota} /> : "-"}</dd>
          </div>
          {disciplina.suap?.situacao && (
            <div>
              <dt className="pequeno suave">{t("notas.boletim.situacao")}</dt>
              <dd>{disciplina.suap.situacao}</dd>
            </div>
          )}
          {professoresDe(disciplina).length > 0 && (
            <div>
              <dt className="pequeno suave">{t("materias.professor", { count: professoresDe(disciplina).length })}</dt>
              <dd>{professoresDe(disciplina).join(", ")}</dd>
            </div>
          )}
          {disciplina.suap?.codigo && (
            <div>
              <dt className="pequeno suave">{t("materias.codigo")}</dt>
              <dd>{disciplina.suap.codigo}</dd>
            </div>
          )}
        </dl>
        {encontros.length > 0 && (
          <ul className="materia-horarios pequeno">
            {encontros.map((h) => (
              <li key={h.id}>
                <strong>{nomeDia(h.diaSemana)}</strong> {h.inicio}–{h.fim}
                {h.sala && <span className="suave"> · {h.sala}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {pendentes && (
        <section className="cartao materia-bloco">
          <h2>{t("materias.proximas")}</h2>
          {pendentes.length === 0 ? (
            <p className="pequeno suave">{t("materias.nadaMarcado")}</p>
          ) : (
            <ul className="lista">
              {pendentes.map((x) => {
                const atrasada = x.prazo !== null && new Date(x.prazo).getTime() < agora.getTime();
                return (
                  <li key={x.id} className="item">
                    <div className="item-texto">
                      <span>{x.titulo}</span>
                      <span className={`pequeno ${x.tipo === "prova" || atrasada ? "texto-perigo" : "suave"}`}>
                        {t(`agenda.tipos.${x.tipo}`)}
                        {atrasada && ` · ${t("materias.atrasada")}`}
                      </span>
                    </div>
                    <span className="pequeno suave inicio-quando">{x.prazo ? formatarPrazo(x.prazo, agora) : t("notas.semData")}</span>
                    <button type="button" className="botao pequeno" onClick={() => abrirTarefa(x, ir)}>
                      {t("agenda.abrir")}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="cartao materia-bloco">
        <h2>{t("materias.notas")}</h2>
        <ConteudoNotas
          disciplina={disciplina}
          notasMoodle={historico ? [] : (moodle.porDisciplina.get(disciplina.id) ?? [])}
          casadas={casadasDe(disciplina)}
          escolhas={escolhas[disciplina.id] ?? {}}
          aoEscolher={(moodleId, chave) => escolher(disciplina.id, moodleId, chave)}
          aoSimular={historico ? undefined : () => setSimulando(true)}
        />
      </section>

      <section className="materia-bloco">
        <h2>{t("materias.faltas")}</h2>
        <ResumoDisciplina disciplina={disciplina} />
      </section>

      <section className="materia-bloco">
        <MateriaisDaDisciplina disciplina={disciplina} />
      </section>

      {!historico && <Professor disciplina={disciplina} aoAbrir={aoAbrir} />}
    </>
  );
}

/**
 * O professor: as mensagens dele (ou sobre a matéria) na caixa do SUAP e o
 * botão para conversar no chat do Moodle (os professores da sala da matéria).
 */
function Professor({ disciplina, aoAbrir }: { disciplina: Disciplina; aoAbrir: (destino: DestinoBusca) => void }) {
  const { t } = useTranslation();
  const { banco, disciplinas } = useSemestre();
  const { versao } = useSincronizacao();
  const [mensagens, setMensagens] = useState<MensagemSuap[]>([]);
  const [noMoodle, setNoMoodle] = useState<PessoaDaSala[]>([]);

  useEffect(() => {
    lerMensagens(banco)
      .then((lista) => setMensagens(lista.filter((m) => mensagemDaMateria(m, disciplina))))
      .catch(() => setMensagens([]));
  }, [banco, versao, disciplina]);

  // Os professores da sala do Moodle, perguntados ao Moodle (não ficam guardados).
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const chat = await chatParaBusca(banco);
      const sala = chat ? salaDaDisciplina(await lerCacheMoodle(banco), disciplina, disciplinas) : null;
      if (!chat || !sala) return;
      const pessoas = await chat.participantes(sala.id);
      if (vivo) setNoMoodle(pessoas.filter((p) => p.professor && p.id !== chat.euId));
    })().catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [banco, disciplina, disciplinas]);

  if (mensagens.length === 0 && noMoodle.length === 0) return null;

  return (
    <section className="cartao materia-bloco">
      <h2>{t("materias.professor", { count: Math.max(1, professoresDe(disciplina).length, noMoodle.length) })}</h2>
      {noMoodle.length > 0 && (
        <div className="acoes">
          {noMoodle.map((p) => (
            <button
              key={p.id}
              type="button"
              className="botao"
              onClick={() => aoAbrir({ secao: "chat", chat: { nome: p.nome, foto: p.foto, pessoaId: p.id } })}
            >
              {t("materias.conversar", { nome: p.nome })}
            </button>
          ))}
        </div>
      )}
      {mensagens.length > 0 && (
        <>
          <h3 className="pequeno suave notas-subtitulo">{t("materias.mensagens")}</h3>
          <ul className="lista">
            {mensagens.slice(0, MENSAGENS_NA_PAGINA).map((m) => (
              <li key={m.id} className="item">
                <div className="item-texto">
                  <button type="button" className={`link ${m.lida ? "" : "negrito"}`} onClick={() => aoAbrir({ secao: "mensagens", alvo: m.id })}>
                    {m.assunto}
                  </button>
                  <span className="pequeno suave">
                    {m.remetente}
                    {m.data && ` · ${formatarDataEmail(m.data)}`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
