import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  avaliacoesDoDetalhe,
  casarDisciplinaMoodle,
  casarNotasMoodle,
  disciplinas as repoDisciplinas,
  escolherNotaMoodle,
  lerEscolhasMoodle,
  explicarEtapa,
  mediaAtual,
  notaDaEtapa,
  type NotaAtual,
  gravarAjustesIra,
  iraDoPeriodo,
  iraPonderado,
  itensDoIra,
  lerAjustesIra,
  lerRendimentoGuardado,
  type AjustesIra,
  type EscolhasMoodle,
  type NotaCasada,
  tarefas as repoTarefas,
  textosRecuperacao,
  type DetalheNotasSuap,
  type Disciplina,
  type EtapaDetalhe,
  type NotaMoodle,
  type RendimentoSuap,
  type Tarefa,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarData, formatarDataHora, formatarNota, formatarPrazo } from "../formatos";
import { ImportarSuap } from "./ImportarSuap";
import { CampoNota } from "./CampoNota";
import { SeletorSemestre } from "./SeletorSemestre";
import { SimuladorNotas } from "./SimuladorNotas";
import { abrirNoNavegador } from "../moodle/api";
import { lerCacheMoodle, type CacheMoodle } from "../moodle/cache";
import { useSincronizacao } from "../sincronizacao";

type EstadoMoodle = "sem_conexao" | "carregando" | "ok" | "erro";

/**
 * Notas do Moodle de cada disciplina do app (casadas pela sala), da última
 * atualização (ao abrir o app ou no botão Atualizar). No modo navegador,
 * usa notas de exemplo.
 */
export function useNotasMoodle(): { estado: EstadoMoodle; porDisciplina: Map<string, NotaMoodle[]> } {
  const { banco, disciplinas } = useSemestre();
  const { fontes, versao } = useSincronizacao();
  const [cache, setCache] = useState<CacheMoodle | null | undefined>(undefined);

  useEffect(() => {
    lerCacheMoodle(banco).then(setCache).catch(() => setCache(null));
  }, [banco, versao]);

  const porDisciplina = new Map<string, NotaMoodle[]>();
  for (const sala of cache?.salas ?? []) {
    const d = casarDisciplinaMoodle(sala, disciplinas);
    const notas = cache?.notas[sala.id] ?? [];
    if (d && notas.length > 0) porDisciplina.set(d.id, [...(porDisciplina.get(d.id) ?? []), ...notas]);
  }
  const fonte = fontes.moodle.estado;
  const estado: EstadoMoodle =
    cache === undefined ? "carregando"
    : cache ? "ok"
    : fonte === "buscando" ? "carregando"
    : fonte === "erro" ? "erro"
    : "sem_conexao";
  return { estado, porDisciplina };
}

/**
 * Notas do Moodle de cada matéria e o casamento com as avaliações do SUAP,
 * com as escolhas do aluno (confirmar, recusar). Usado em Notas e na página
 * da matéria.
 */
export function useCasamentoMoodle() {
  const { banco, historico } = useSemestre();
  const moodle = useNotasMoodle();
  const [escolhas, setEscolhas] = useState<Record<string, EscolhasMoodle>>({});

  // Notas do Moodle que o aluno ligou (ou recusou) a avaliações do SUAP.
  useEffect(() => {
    lerEscolhasMoodle(banco).then(setEscolhas).catch(() => setEscolhas({}));
  }, [banco]);

  /**
   * Notas do Moodle de avaliações ainda sem nota no SUAP (ver
   * `moodle/avaliacoes.ts`). Semestre anterior: o Moodle guardado é do atual.
   */
  const casadasDe = (d: Disciplina): NotaCasada[] =>
    historico ? [] : casarNotasMoodle(d.suap?.detalhe, moodle.porDisciplina.get(d.id) ?? [], escolhas[d.id]);
  const escolher = (disciplinaId: string, moodleId: number, chave: string | null | undefined) => {
    void escolherNotaMoodle(banco, disciplinaId, moodleId, chave).then(setEscolhas).catch(() => undefined);
  };
  return { moodle, escolhas, casadasDe, escolher };
}

/** Tipos de tarefa da Agenda que costumam valer nota. */
const TIPOS_AVALIADOS = new Set(["prova", "trabalho", "apresentacao"]);

/**
 * Notas: um boletim de verdade, uma linha por disciplina com o que o SUAP já
 * tem e a próxima avaliação. "Detalhes" abre uma janela com como a nota é
 * calculada (o critério do professor e as avaliações lançadas no SUAP), as
 * notas do Moodle e as próximas provas e trabalhos.
 *
 * De propósito, o app NÃO tenta prever a média nem se o aluno vai para a
 * recuperação: para isso ele teria de saber quanto vale cada prova, e pedir
 * isso ao aluno é trabalho demais. Saber que ainda tem uma prova e um
 * trabalho pendentes já é o que importa no dia a dia.
 */
export function Notas({ aoIrAgenda }: { aoIrAgenda: () => void }) {
  const { t } = useTranslation();
  const { banco, semestre, disciplinas, instituicao, historico } = useSemestre();
  const [importando, setImportando] = useState(false);
  const [rendimento, setRendimento] = useState<RendimentoSuap | null>(null);
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [detalhando, setDetalhando] = useState<string | null>(null);
  // O simulador da matéria aberta no Detalhes; Voltar devolve ao Detalhes.
  const [simulando, setSimulando] = useState(false);
  const { moodle, escolhas, casadasDe, escolher } = useCasamentoMoodle();
  const { versao } = useSincronizacao();
  const recuperacao = textosRecuperacao(instituicao.perfil);

  // I.R.A.: o número oficial do SUAP, trazido em toda atualização.
  useEffect(() => {
    lerRendimentoGuardado(banco).then(setRendimento).catch(() => setRendimento(null));
  }, [banco, versao]);

  // Provas e trabalhos (inclusive os que vêm do SUAP) mudam a cada atualização.
  useEffect(() => {
    repoTarefas.listar(banco).then(setTarefas).catch(() => setTarefas([]));
  }, [banco, versao]);

  // Data da última importação do SUAP (a mesma para todas as disciplinas).
  const atualizado = disciplinas
    .map((d) => d.suap?.importadoEm)
    .filter((x): x is string => !!x)
    .sort()
    .at(-1);
  const agora = new Date();

  function pendentesDe(id: string): Tarefa[] {
    return (
      tarefas
        .filter(
          (x) =>
            x.disciplinaId === id &&
            TIPOS_AVALIADOS.has(x.tipo) &&
            x.concluidaEm === null &&
            x.excluidoEm === null &&
            (x.prazo === null || new Date(x.prazo).getTime() >= agora.getTime()),
        )
        // Com data primeiro, na ordem; sem data no fim.
        .sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999"))
    );
  }

  // Colunas do boletim: uma por etapa (o maior número de etapas entre as
  // disciplinas) e a da recuperação só se alguém já tem nota nela.
  const etapas = Math.max(1, ...disciplinas.map((d) => d.suap?.etapas.length ?? 0));
  const temRecuperacao = disciplinas.some((d) => d.suap?.naf != null);
  const aberta = disciplinas.find((d) => d.id === detalhando) ?? null;
  const algumaAdiantada = disciplinas.some((d) => mediaAtual(d)?.adiantada || d.suap?.etapas.some((e) => notaDaEtapa(d, e.numero)?.adiantada));

  if (aberta && simulando && !historico) {
    return (
      <SimuladorNotas
        key={aberta.id}
        disciplina={aberta}
        casadas={casadasDe(aberta)}
        notasMoodle={moodle.porDisciplina.get(aberta.id) ?? []}
        aoVoltar={() => setSimulando(false)}
      />
    );
  }

  return (
    <>
      <header className="cabecalho">
        <h1>{t("notas.titulo")}</h1>
        <SeletorSemestre />
        {disciplinas.length > 0 && !importando && !historico && (
          <button type="button" className="botao empurrar-direita" onClick={() => setImportando(true)}>
            {t("faltas.atualizarSuap")}
          </button>
        )}
      </header>
      {importando && <ImportarSuap aoFechar={() => setImportando(false)} />}
      {disciplinas.length === 0 ? (
        <p className="cartao suave">{t("faltas.semDisciplinas")}</p>
      ) : (
        <>
          <p className="suave pequeno">
            {atualizado && t("notas.atualizado", { data: formatarDataHora(atualizado) })}{" "}
            {!historico && moodle.estado === "carregando" && t("notas.moodle.carregando")}
            {!historico && moodle.estado === "erro" && t("notas.moodle.erro")}
          </p>
          <ResumoIra rendimento={rendimento} />
          <div className="cartao boletim-cartao">
            <div className="tabela-rolagem">
              <table className="tabela boletim">
                <thead>
                  <tr>
                    <th>{t("notas.boletim.disciplina")}</th>
                    {Array.from({ length: etapas }, (_, i) => (
                      <th key={i} className="numero">
                        {t("notas.etapa", { numero: i + 1 })}
                      </th>
                    ))}
                    {temRecuperacao && <th className="numero">{recuperacao.Recuperacao}</th>}
                    <th className="numero">{t("notas.boletim.final")}</th>
                    <th>{t("notas.boletim.situacao")}</th>
                    {!historico && <th>{t("notas.boletim.proxima")}</th>}
                    <th>
                      <span className="so-leitor">{t("notas.boletim.detalhes")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {disciplinas.map((d) => (
                    <LinhaBoletim
                      key={d.id}
                      disciplina={d}
                      etapas={etapas}
                      temRecuperacao={temRecuperacao}
                      proxima={historico ? undefined : (pendentesDe(d.id)[0] ?? null)}
                      casadas={casadasDe(d)}
                      agora={agora}
                      aoDetalhar={() => setDetalhando(d.id)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          {algumaAdiantada && <p className="pequeno suave">{t("notas.adiantadaLegenda")}</p>}
          </div>
        </>
      )}
      {aberta && (
        <JanelaDetalhes
          disciplina={aberta}
          pendentes={historico ? null : pendentesDe(aberta.id)}
          agora={agora}
          notasMoodle={historico ? [] : (moodle.porDisciplina.get(aberta.id) ?? [])}
          casadas={casadasDe(aberta)}
          escolhas={escolhas[aberta.id] ?? {}}
          aoEscolher={(moodleId, chave) => escolher(aberta.id, moodleId, chave)}
          aoSimular={historico ? undefined : () => setSimulando(true)}
          aoIrAgenda={() => {
            setDetalhando(null);
            aoIrAgenda();
          }}
          aoFechar={() => setDetalhando(null)}
        />
      )}
    </>
  );
}

/** Uma disciplina no boletim: só o que o SUAP já tem; nada calculado pelo app. */
function LinhaBoletim({
  disciplina,
  etapas,
  temRecuperacao,
  proxima,
  casadas,
  agora,
  aoDetalhar,
}: {
  disciplina: Disciplina;
  etapas: number;
  temRecuperacao: boolean;
  /** `undefined` = sem a coluna (semestre anterior). */
  proxima?: Tarefa | null;
  /** Notas do Moodle de avaliações ainda sem nota no SUAP. */
  casadas: NotaCasada[];
  agora: Date;
  aoDetalhar: () => void;
}) {
  const { t } = useTranslation();
  const suap = disciplina.suap;
  const final = mediaAtual(disciplina);

  return (
    <tr data-destaque={`disciplina:${disciplina.id}`}>
      <td className="boletim-disciplina" style={{ borderLeftColor: disciplina.cor ?? undefined }}>
        <strong>{disciplina.nome}</strong>
      </td>
      {Array.from({ length: etapas }, (_, i) => {
        const numero = i + 1;
        const nota = notaDaEtapa(disciplina, numero);
        // Etapa sem nota fechada, mas com avaliações já corrigidas no "Detalhar".
        const lancadas =
          suap?.detalhe?.etapas.find((e) => e.numero === numero)?.avaliacoes.filter((a) => a.nota !== null).length ?? 0;
        // Do Moodle, só as que o app tem certeza (ou o aluno confirmou); sugestão fica no Detalhes.
        const doMoodle = casadas.filter((c) => c.chave.startsWith(`${numero}:`) && c.confianca !== "media").length;
        return (
          <td key={i} className="numero">
            {nota !== null ? (
              <NotaComMarca nota={nota} />
            ) : lancadas > 0 || doMoodle > 0 ? (
              <span className="pequeno suave">
                {lancadas > 0 && t("notas.boletim.parcial", { count: lancadas })}
                {doMoodle > 0 && (
                  <span className="nota-moodle-etiqueta">
                    {lancadas > 0 ? " + " : ""}
                    {t("notas.boletim.doMoodle", { count: doMoodle })}
                  </span>
                )}
              </span>
            ) : (
              <span className="suave">-</span>
            )}
          </td>
        );
      })}
      {temRecuperacao && (
        <td className="numero">{suap?.naf != null ? formatarNota(suap.naf) : <span className="suave">-</span>}</td>
      )}
      <td className="numero boletim-final">{final !== null ? <NotaComMarca nota={final} /> : <span className="suave">-</span>}</td>
      <td className="pequeno">{suap?.situacao ?? <span className="suave">{t("notas.boletim.semSuap")}</span>}</td>
      {proxima !== undefined && (
      <td className="pequeno">
        {proxima ? (
          <>
            <div>{proxima.titulo}</div>
            <div className={proxima.tipo === "prova" ? "texto-perigo" : "suave"}>
              {t(`agenda.tipos.${proxima.tipo}`)} · {proxima.prazo ? formatarPrazo(proxima.prazo, agora) : t("notas.semData")}
            </div>
          </>
        ) : (
          <span className="suave">{t("notas.boletim.nenhuma")}</span>
        )}
      </td>
      )}
      <td className="boletim-acao">
        <button type="button" className="botao pequeno" onClick={aoDetalhar}>
          {t("notas.boletim.detalhes")}
        </button>
      </td>
    </tr>
  );
}

/**
 * Janela de detalhes de uma disciplina: as notas do SUAP, como a nota é
 * calculada (o critério do professor no plano de ensino e as avaliações do
 * "Detalhar", juntos: são a mesma pergunta), o Moodle e o que vem pela frente.
 */
function JanelaDetalhes({
  disciplina,
  pendentes,
  agora,
  notasMoodle,
  casadas,
  escolhas,
  aoEscolher,
  aoSimular,
  aoIrAgenda,
  aoFechar,
}: {
  disciplina: Disciplina;
  /** `null` = semestre anterior: sem a seção de próximas avaliações. */
  pendentes: Tarefa[] | null;
  agora: Date;
  notasMoodle: NotaMoodle[];
  casadas: NotaCasada[];
  escolhas: EscolhasMoodle;
  aoEscolher: (moodleId: number, chave: string | null | undefined) => void;
  /** Abre o simulador em tela inteira; ausente no semestre anterior. */
  aoSimular?: () => void;
  aoIrAgenda: () => void;
  aoFechar: () => void;
}) {
  const { t } = useTranslation();
  const suap = disciplina.suap;

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  return (
    <div className="sobreposto" role="presentation" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
      <section
        className="cartao janela-notas"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-detalhes-notas"
        style={{ borderTopColor: disciplina.cor ?? undefined }}
      >
        <header className="janela-notas-topo">
          <div>
            <h2 id="titulo-detalhes-notas">{disciplina.nome}</h2>
            {suap?.situacao && <div className="pequeno suave">{suap.situacao}</div>}
          </div>
          <button type="button" className="botao pequeno" onClick={aoFechar} autoFocus>
            {t("notas.boletim.fechar")}
          </button>
        </header>

        <ConteudoNotas
          disciplina={disciplina}
          notasMoodle={notasMoodle}
          casadas={casadas}
          escolhas={escolhas}
          aoEscolher={aoEscolher}
          aoSimular={aoSimular}
        />

        {pendentes && <h3 className="notas-subtitulo">{t("notas.proximas")}</h3>}
        {!pendentes ? null : pendentes.length > 0 ? (
          <ul className="lista">
            {pendentes.map((x) => (
              <li key={x.id} className="item">
                <div className="item-texto">
                  <span>{x.titulo}</span>
                  <span className={`pequeno ${x.tipo === "prova" ? "texto-perigo" : "suave"}`}>{t(`agenda.tipos.${x.tipo}`)}</span>
                </div>
                <span className="pequeno suave inicio-quando">{x.prazo ? formatarPrazo(x.prazo, agora) : t("notas.semData")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pequeno suave">
            {t("notas.nadaMarcado")}{" "}
            <button type="button" className="link" onClick={aoIrAgenda}>
              {t("notas.marcar")}
            </button>
          </p>
        )}
      </section>
    </div>
  );
}


/**
 * O que se sabe da nota de uma matéria: as notas do SUAP, o simulador, como a
 * nota é calculada, as avaliações do "Detalhar" e as notas do Moodle. Na
 * janela de Detalhes e na página da matéria.
 */
export function ConteudoNotas({
  disciplina,
  notasMoodle,
  casadas,
  escolhas,
  aoEscolher,
  aoSimular,
}: {
  disciplina: Disciplina;
  notasMoodle: NotaMoodle[];
  casadas: NotaCasada[];
  escolhas: EscolhasMoodle;
  aoEscolher: (moodleId: number, chave: string | null | undefined) => void;
  /** Abre o simulador em tela inteira; ausente no semestre anterior. */
  aoSimular?: () => void;
}) {
  const { t } = useTranslation();
  const { instituicao } = useSemestre();
  const recuperacao = textosRecuperacao(instituicao.perfil);
  const suap = disciplina.suap;
  const detalhe = suap?.detalhe ?? null;
  const [criteriosAbertos, setCriteriosAbertos] = useState(false);

  const notas: { rotulo: string; valor: number; destaque?: boolean; doSuap?: number | null }[] = [];
  for (const e of suap?.etapas ?? []) {
    const nota = notaDaEtapa(disciplina, e.numero);
    if (nota) notas.push({ rotulo: t("notas.etapa", { numero: e.numero }), valor: nota.valor, doSuap: nota.adiantada ? nota.doSuap : undefined });
  }
  const media = mediaAtual(disciplina);
  if (suap?.media != null && suap.mfd == null && media && (suap.etapas.length !== 1 || !media.adiantada) && (suap.etapas.length !== 1 || suap.etapas[0]?.nota !== suap.media)) {
    notas.push({ rotulo: t("notas.media"), valor: media.valor, doSuap: media.adiantada ? media.doSuap : undefined });
  }
  if (suap?.naf != null) notas.push({ rotulo: t("notas.naf", recuperacao), valor: suap.naf });
  if (suap?.mfd != null) notas.push({ rotulo: t("notas.mfd"), valor: suap.mfd, destaque: true });

  return (
    <>
      {notas.length > 0 ? (
        <ListaNotas notas={notas} />
      ) : (
        <p className="pequeno suave">{suap ? t("notas.semNotaSuap") : t("notas.semSuap")}</p>
      )}

      {/* Semestre anterior ou matéria com média final: não há o que precisar tirar. */}
      {aoSimular && suap?.mfd == null && (
        <button type="button" className="recolhivel-botao" onClick={aoSimular}>
          <span>{t("notas.precisa.titulo")}</span>
          <span className="recolhivel-seta recolhivel-seta-ir" aria-hidden="true" />
        </button>
      )}

      {/* Fechado por padrão: o texto do professor é longo. Um clique abre, outro fecha. */}
      <button
        type="button"
        className="recolhivel-botao"
        aria-expanded={criteriosAbertos}
        onClick={() => setCriteriosAbertos(!criteriosAbertos)}
      >
        <span>{t("notas.criterios.ver")}</span>
        <span className="recolhivel-seta" aria-hidden="true" />
      </button>
      {criteriosAbertos && <ComoCalcula disciplina={disciplina} />}
      {detalhe && (
        <>
          <h4 className="pequeno suave notas-subtitulo">{t("notas.boletim.avaliacoes")}</h4>
          <DetalheDaNota detalhe={detalhe} casadas={casadas} aoEscolher={aoEscolher} />
        </>
      )}

      {notasMoodle.length > 0 && (
        <NotasDoMoodle notas={notasMoodle} detalhe={detalhe} casadas={casadas} escolhas={escolhas} aoEscolher={aoEscolher} />
      )}
    </>
  );
}

/** A nota, com a marca de quando o boletim do SUAP ainda não a mostra. */
export function NotaComMarca({ nota }: { nota: NotaAtual }) {
  const { t } = useTranslation();
  if (!nota.adiantada) return <>{formatarNota(nota.valor)}</>;
  const dica = t("notas.adiantada", { suap: nota.doSuap !== null ? formatarNota(nota.doSuap) : "-" });
  return (
    <span className="nota-adiantada" title={dica}>
      {formatarNota(nota.valor)}
      <span aria-hidden="true">*</span>
      <span className="so-leitor">{dica}</span>
    </span>
  );
}

function ListaNotas({ notas }: { notas: { rotulo: string; valor: number; destaque?: boolean; doSuap?: number | null }[] }) {
  return (
    <dl className="notas-suap">
      {notas.map((n) => (
        <div key={n.rotulo} className={n.destaque ? "destaque" : undefined}>
          <dt className="pequeno suave">{n.rotulo}</dt>
          <dd>
            {n.doSuap !== undefined ? <NotaComMarca nota={{ valor: n.valor, adiantada: true, doSuap: n.doSuap }} /> : formatarNota(n.valor)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * O "Detalhar" do SUAP: as avaliações de cada etapa e a conta que o SUAP faz.
 * A etapa final (a prova de recuperação) só aparece se já tiver nota.
 */
type AoEscolher = (moodleId: number, chave: string | null | undefined) => void;

function DetalheDaNota({
  detalhe,
  casadas,
  aoEscolher,
}: {
  detalhe: DetalheNotasSuap;
  casadas: NotaCasada[];
  aoEscolher: AoEscolher;
}) {
  const etapas = detalhe.etapas.filter((e) => e.numero !== null || e.avaliacoes.some((a) => a.nota !== null));
  return (
    <div className="notas-detalhe">
      {etapas.map((etapa, i) => (
        <EtapaDaNota key={i} etapa={etapa} casadas={casadas} aoEscolher={aoEscolher} />
      ))}
    </div>
  );
}

function EtapaDaNota({ etapa, casadas, aoEscolher }: { etapa: EtapaDetalhe; casadas: NotaCasada[]; aoEscolher: AoEscolher }) {
  const { t } = useTranslation();
  const { instituicao } = useSemestre();
  const explicacao = explicarEtapa(etapa);
  const titulo =
    etapa.numero === null
      ? t("notas.etapaFinal", textosRecuperacao(instituicao.perfil))
      : t("notas.etapa", { numero: etapa.numero });
  // Na conta, só as notas que somam algo (zeros de ponto extra não ajudam a ler).
  const parcelas = explicacao.parcelas.filter((n) => n !== 0);

  return (
    <section>
      <h4 className="notas-etapa">
        {titulo} <span className="suave">· {etapa.forma}</span>
      </h4>
      {etapa.legenda.length > 0 && (
        <ul className="pequeno suave notas-legenda">
          {etapa.legenda.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      <table className="tabela notas-tabela">
        <tbody>
          {etapa.avaliacoes.map((a, i) => (
            <tr key={`${a.sigla}-${i}`}>
              <td className="sem-quebra">
                <strong>{a.sigla}</strong>
              </td>
              <td>
                {a.descricao ?? a.tipo}
                {a.tipo && a.descricao && a.tipo !== a.descricao && <span className="pequeno suave"> · {a.tipo}</span>}
              </td>
              <td className="pequeno suave sem-quebra">{a.data ? formatarData(a.data) : ""}</td>
              <td className="numero">
                {a.nota !== null ? (
                  formatarNota(a.nota)
                ) : (
                  <NotaDoMoodleNaAvaliacao
                    casada={casadas.find((c) => c.chave === `${etapa.numero ?? "F"}:${a.sigla}`) ?? null}
                    aoEscolher={aoEscolher}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pequeno notas-conta">
        {explicacao.resultado !== null && explicacao.conta === "soma" &&
          t("notas.conta.soma", {
            parcelas: parcelas.length > 0 ? parcelas.map((n) => formatarNota(n)).join(" + ") : "0",
            resultado: formatarNota(explicacao.resultado),
          })}
        {explicacao.resultado !== null && explicacao.conta === "media" &&
          t("notas.conta.media", {
            parcelas: explicacao.parcelas.map((n) => formatarNota(n)).join(" + "),
            quantidade: explicacao.parcelas.length,
            resultado: formatarNota(explicacao.resultado),
          })}
        {explicacao.resultado !== null && explicacao.conta === "media_ponderada" &&
          t("notas.conta.ponderada", { resultado: formatarNota(explicacao.resultado) })}
        {explicacao.conta === "desconhecida" && t("notas.conta.formula")}
        {explicacao.pendentes.length > 0 &&
          ` ${t("notas.conta.pendentes", { siglas: explicacao.pendentes.map((a) => a.sigla).join(", ") })}`}
      </p>
    </section>
  );
}

/**
 * As atividades do Moodle que já têm nota (como o professor lançou) e quantas
 * ainda não têm. Clicar no nome abre a atividade no Moodle.
 */
function NotasDoMoodle({
  notas,
  detalhe,
  casadas,
  escolhas,
  aoEscolher,
}: {
  notas: NotaMoodle[];
  detalhe: DetalheNotasSuap | null;
  casadas: NotaCasada[];
  escolhas: EscolhasMoodle;
  aoEscolher: AoEscolher;
}) {
  const { t } = useTranslation();
  const comNota = notas.filter((n) => n.nota !== null);
  // Para ligar à mão: as avaliações do SUAP que ainda não têm nota lá.
  const pendentes = avaliacoesDoDetalhe(detalhe).filter((a) => a.nota === null);
  const semNota = notas.length - comNota.length;
  return (
    <>
      <h3 className="notas-subtitulo">{t("notas.moodle.titulo")}</h3>
      {comNota.length > 0 ? (
        <ul className="lista">
          {comNota.map((n) => (
            <li key={n.id} className="item">
              <div className="item-texto">
                {n.url ? (
                  <button type="button" className="link" onClick={() => void abrirNoNavegador(n.url!)}>
                    {n.nome}
                  </button>
                ) : (
                  <span>{n.nome}</span>
                )}
              </div>
              <span className="sem-quebra">
                <strong>{formatarNota(n.nota)}</strong>
                {n.maxima !== null && <span className="pequeno suave"> {t("notas.moodle.de", { maxima: formatarNota(n.maxima) })}</span>}
              </span>
              {pendentes.length > 0 && (
                <select
                  className="pequeno nota-moodle-escolha"
                  aria-label={t("notas.moodle.qualAvaliacao", { nome: n.nome })}
                  value={escolhas[String(n.id)] === undefined ? "" : (escolhas[String(n.id)] ?? "nenhuma")}
                  onChange={(e) => aoEscolher(n.id, e.target.value === "" ? undefined : e.target.value === "nenhuma" ? null : e.target.value)}
                >
                  <option value="">
                    {(() => {
                      const c = casadas.find((x) => x.moodleId === n.id && x.confianca !== "aluno");
                      return c ? t("notas.moodle.appAcha", { sigla: c.sigla }) : t("notas.moodle.appNaoSabe");
                    })()}
                  </option>
                  <option value="nenhuma">{t("notas.moodle.nenhuma")}</option>
                  {pendentes.map((a) => (
                    <option key={a.chave} value={a.chave}>
                      {a.sigla}
                      {a.descricao ? ` - ${a.descricao}` : ""}
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="pequeno suave">{t("notas.moodle.nenhumaComNota")}</p>
      )}
      {semNota > 0 && comNota.length > 0 && <p className="pequeno suave">{t("notas.moodle.semNota", { count: semNota })}</p>}
    </>
  );
}

/**
 * "Como a nota é calculada": o texto do professor no plano de ensino da Turma
 * Virtual do SUAP. Se o professor mudou as regras no meio do semestre, o
 * aluno reescreve; a versão dele vale até ele voltar ao texto do SUAP.
 */
function ComoCalcula({ disciplina }: { disciplina: Disciplina }) {
  const { t } = useTranslation();
  const { banco, acao } = useSemestre();
  const { suap: doSuap, editados } = disciplina.criterios;
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const texto = editados ?? (doSuap || null);

  function comecarEdicao() {
    setRascunho(texto ?? "");
    setEditando(true);
  }

  async function salvar() {
    // Igual ao do SUAP = não há edição (fica no padrão).
    const valor = rascunho.trim() && rascunho.trim() !== (doSuap ?? "").trim() ? rascunho : null;
    if (await acao(() => repoDisciplinas.editarCriterios(banco, disciplina.id, valor))) setEditando(false);
  }

  return (
    <div className="como-calcula">
      {editando ? (
          <div className="formulario">
            <textarea value={rascunho} onChange={(e) => setRascunho(e.target.value)} rows={8} autoFocus />
            <div className="acoes">
              <button type="button" className="botao primario" onClick={() => void salvar()}>
                {t("comum.salvar")}
              </button>
              <button type="button" className="botao" onClick={() => setEditando(false)}>
                {t("comum.cancelar")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="pequeno suave">
              {editados !== null
                ? t("notas.criterios.daVoce")
                : doSuap
                  ? t("notas.criterios.doSuap")
                  : doSuap === ""
                    ? t("notas.criterios.vazioSuap")
                    : t("notas.criterios.naoBuscado")}
            </p>
            {texto && <p className="criterios-texto">{texto}</p>}
            <div className="acoes">
              <button type="button" className="botao pequeno" onClick={comecarEdicao}>
                {texto ? t("comum.editar") : t("notas.criterios.escrever")}
              </button>
              {editados !== null && (
                <button
                  type="button"
                  className="botao pequeno"
                  onClick={() => {
                    if (window.confirm(t("notas.criterios.confirmarVoltar"))) {
                      void acao(() => repoDisciplinas.editarCriterios(banco, disciplina.id, null));
                    }
                  }}
                >
                  {t("notas.criterios.voltar")}
                </button>
              )}
            </div>
          </>
        )}
    </div>
  );
}

/**
 * I.R.A. (Índice de Rendimento Acadêmico) do semestre mostrado e o geral do
 * curso. Semestre fechado: o número oficial do SUAP. Semestre em andamento
 * (o SUAP ainda não mostra): o I.R.A. parcial, com a mesma conta do SUAP
 * (ver `regras/ira.ts`) sobre as matérias que o aluno escolher.
 */
function ResumoIra({ rendimento }: { rendimento: RendimentoSuap | null }) {
  const { t } = useTranslation();
  const { banco, semestre, disciplinas } = useSemestre();
  const [ajustes, setAjustes] = useState<AjustesIra>({});
  const [escolhendo, setEscolhendo] = useState(false);

  useEffect(() => {
    lerAjustesIra(banco, semestre.id).then(setAjustes).catch(() => setAjustes({}));
  }, [banco, semestre.id]);

  const oficial = iraDoPeriodo(rendimento, semestre.nome);
  const itens = itensDoIra(disciplinas, ajustes);
  const parcial = iraPonderado(itens);
  const incluidas = itens.filter((i) => i.incluida).length;

  const mudar = (novos: AjustesIra) => {
    setAjustes(novos);
    void gravarAjustesIra(banco, semestre.id, novos).catch(() => undefined);
  };

  return (
    <div className="ira-resumo">
      {oficial !== null ? (
        <div className="cartao ira-item">
          <span className="pequeno suave">{t("notas.ira.semestre", { nome: semestre.nome })}</span>
          <strong className="ira-valor">{formatarNota(oficial)}</strong>
        </div>
      ) : (
        <div className="cartao ira-item">
          <span className="pequeno suave">{t("notas.ira.parcial", { nome: semestre.nome })}</span>
          <strong className="ira-valor">{parcial !== null ? formatarNota(parcial) : "–"}</strong>
          <span className="pequeno suave">
            {t("notas.ira.materias", { entram: incluidas, total: itens.length })}{" "}
            <button type="button" className="link" onClick={() => setEscolhendo(true)}>
              {t("notas.ira.escolher")}
            </button>
          </span>
        </div>
      )}
      {rendimento?.geral != null && (
        <div className="cartao ira-item">
          <span className="pequeno suave">{t("notas.ira.geral")}</span>
          <strong className="ira-valor">{formatarNota(rendimento.geral)}</strong>
        </div>
      )}
      <p className="pequeno suave ira-dica">{t(oficial !== null ? "notas.ira.dica" : "notas.ira.dicaParcial")}</p>
      {escolhendo && <JanelaIra ajustes={ajustes} aoMudar={mudar} aoFechar={() => setEscolhendo(false)} />}
    </div>
  );
}

/**
 * Escolher as matérias do I.R.A. parcial e corrigir a nota de cada uma (ex.:
 * pontos extras que o professor ainda não lançou no SUAP). Só muda a conta do
 * I.R.A. parcial; as notas do SUAP no app continuam as mesmas.
 */
function JanelaIra({
  ajustes,
  aoMudar,
  aoFechar,
}: {
  ajustes: AjustesIra;
  aoMudar: (ajustes: AjustesIra) => void;
  aoFechar: () => void;
}) {
  const { t } = useTranslation();
  const { semestre, disciplinas } = useSemestre();
  const itens = itensDoIra(disciplinas, ajustes);
  const parcial = iraPonderado(itens);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aoFechar]);

  /** Muda um campo do ajuste; `undefined` = volta a valer o do SUAP. */
  const ajustar = (id: string, campo: "incluida" | "nota", valor: boolean | number | null | undefined) => {
    const atual: Record<string, unknown> = { ...ajustes[id] };
    if (valor === undefined) delete atual[campo];
    else atual[campo] = valor;
    const novos = { ...ajustes };
    if (Object.keys(atual).length === 0) delete novos[id];
    else novos[id] = atual;
    aoMudar(novos);
  };

  return (
    <div className="sobreposto" role="presentation" onClick={(e) => e.target === e.currentTarget && aoFechar()}>
      <section className="cartao janela-notas" role="dialog" aria-modal="true" aria-labelledby="titulo-ira">
        <header className="janela-notas-topo">
          <div>
            <h2 id="titulo-ira">{t("notas.ira.janelaTitulo", { nome: semestre.nome })}</h2>
            <div className="pequeno suave">{t("notas.ira.janelaDica")}</div>
          </div>
          <button type="button" className="botao pequeno" onClick={aoFechar} autoFocus>
            {t("notas.boletim.fechar")}
          </button>
        </header>
        <p className="ira-janela-valor">
          <span className="suave">{t("notas.ira.parcialCurto")}</span>{" "}
          <strong className="ira-valor">{parcial !== null ? formatarNota(parcial) : "–"}</strong>
        </p>
        <table className="tabela ira-tabela">
          <thead>
            <tr>
              <th>{t("notas.ira.entra")}</th>
              <th>{t("notas.boletim.disciplina")}</th>
              <th className="numero">{t("notas.ira.aulas")}</th>
              <th className="numero">{t("notas.ira.nota")}</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((item) => (
              <tr key={item.disciplinaId}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={t("notas.ira.entraEm", { nome: item.nome })}
                    checked={item.incluida}
                    disabled={item.nota === null}
                    onChange={(e) =>
                      // Igual ao padrão (entra quem tem nota no SUAP): deixa de ser ajuste.
                      ajustar(item.disciplinaId, "incluida", e.target.checked === (item.notaSuap !== null) ? undefined : e.target.checked)
                    }
                  />
                </td>
                <td>
                  {item.nome}
                  {item.nota === null && <div className="pequeno suave">{t("notas.ira.semNota")}</div>}
                </td>
                <td className="numero">{item.peso}</td>
                <td className="numero">
                  <CampoNota
                    rotulo={t("notas.ira.notaDe", { nome: item.nome })}
                    valor={item.nota}
                    doSuap={item.notaSuap}
                    aoMudar={(nota) => {
                      // Igual à do SUAP (ou apagada): volta a valer a do SUAP.
                      const igual = nota === item.notaSuap || (nota === null && item.notaSuap !== null);
                      ajustar(item.disciplinaId, "nota", igual ? undefined : nota);
                    }}
                  />
                  <div className="pequeno suave">
                    {item.notaSuap !== null ? t("notas.ira.doSuap", { nota: formatarNota(item.notaSuap) }) : t("notas.ira.suapSemNota")}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {Object.keys(ajustes).length > 0 && (
          <p>
            <button type="button" className="link pequeno" onClick={() => aoMudar({})}>
              {t("notas.ira.voltarSuap")}
            </button>
          </p>
        )}
      </section>
    </div>
  );
}


/**
 * Nota do Moodle no lugar de uma avaliação que ainda não tem nota no SUAP.
 * Com certeza (ou escolhida pelo aluno): aparece, marcada como do Moodle.
 * Sugestão: pergunta se é ela.
 */
function NotaDoMoodleNaAvaliacao({ casada, aoEscolher }: { casada: NotaCasada | null; aoEscolher: AoEscolher }) {
  const { t } = useTranslation();
  if (!casada) return <span className="suave pequeno">{t("notas.semNota")}</span>;
  const valor = (
    <>
      <strong className="nota-moodle">{formatarNota(casada.nota)}</strong>
      {casada.maxima !== null && <span className="pequeno suave"> {t("notas.moodle.de", { maxima: formatarNota(casada.maxima) })}</span>}
    </>
  );
  if (casada.confianca === "media") {
    return (
      <div className="nota-moodle-sugestao">
        <span className="pequeno suave">{t("notas.moodle.podeSer", { nome: casada.moodleNome })}</span> {valor}
        <div>
          <button type="button" className="link pequeno" onClick={() => aoEscolher(casada.moodleId, casada.chave)}>
            {t("notas.moodle.eEsta")}
          </button>{" "}
          <button type="button" className="link pequeno" onClick={() => aoEscolher(casada.moodleId, null)}>
            {t("notas.moodle.naoE")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div>
      {valor}
      <div className="pequeno suave" title={casada.moodleNome}>
        {t("notas.moodle.doMoodle")}{" "}
        {casada.confianca === "aluno" ? (
          <button type="button" className="link pequeno" onClick={() => aoEscolher(casada.moodleId, undefined)}>
            {t("notas.moodle.desfazer")}
          </button>
        ) : (
          <button type="button" className="link pequeno" onClick={() => aoEscolher(casada.moodleId, null)}>
            {t("notas.moodle.naoEEsta")}
          </button>
        )}
      </div>
    </div>
  );
}
