import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  aulasDoDia,
  diaLetivo,
  diasDeAula,
  encontrosRestantes,
  faltas as repoFaltas,
  hojeIso,
  nivelFaltas,
  planejarEncontros,
  resumirFaltas,
  type AulaSuap,
  type Disciplina,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarData, formatarDataHora, formatarPercentual } from "../formatos";
import { ImportarSuap } from "./ImportarSuap";
import { SeletorSemestre } from "./SeletorSemestre";

export function Faltas() {
  const { t } = useTranslation();
  const { disciplinas, faltas, historico } = useSemestre();
  const [importando, setImportando] = useState(false);
  // Quem usa o SUAP não precisa anotar nada: a parte manual fica recolhida.
  // Ela abre sozinha só para quem não importou nada ou já anota faltas no app.
  const usaSuap = disciplinas.some((d) => d.suap !== null);
  const manualAberto = !usaSuap || faltas.length > 0;

  return (
    <>
      <header className="cabecalho">
        <h1>{t("faltas.titulo")}</h1>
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
          <section className="cartao">
            <h2>{t("faltas.porDisciplina")}</h2>
            <div className="grade-cartoes">
              {disciplinas.map((d) => (
                <ResumoDisciplina key={d.id} disciplina={d} />
              ))}
            </div>
          </section>
          {/* Semestre anterior é só consulta: nada de anotar falta nele. */}
          {!historico && (
          <details className="cartao recolhivel" open={manualAberto}>
            <summary>
              <strong>{t("faltas.anotarTitulo")}</strong>
              <span className="pequeno suave"> {t("faltas.anotarDica")}</span>
            </summary>
            <AulasDeHoje />
            <FormFalta />
            <Historico />
          </details>
          )}
        </>
      )}
    </>
  );
}

/** Atalho do dia a dia: as aulas de hoje com um botão "Faltei". */
function AulasDeHoje() {
  const { t } = useTranslation();
  const { banco, acao, disciplinas, horarios, faltas, eventos } = useSemestre();
  const hoje = hojeIso();
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  // O calendário decide: feriado não tem aula; sábado letivo usa a grade de outro dia.
  const { dia, aulas } = aulasDoDia(hoje, horarios, eventos);

  return (
    <section className="cartao">
      <h2>{t("faltas.hoje")}</h2>
      {dia.motivo && (
        <p className="pequeno">
          {dia.letivo
            ? t("faltas.hojeSabadoLetivo", { evento: dia.motivo.titulo })
            : t("faltas.hojeSemAula", { evento: dia.motivo.titulo })}
        </p>
      )}
      {aulas.length === 0 && !dia.motivo && <p className="suave">{t("faltas.semAulasHoje")}</p>}
      <ul className="lista">
        {aulas.map((h) => {
          const d = porId.get(h.disciplinaId);
          const registrada = faltas.find((f) => f.horarioAulaId === h.id && f.data === hoje);
          return (
            <li key={h.id} className="item">
              <span className="bolinha" style={{ background: d?.cor ?? undefined }} />
              <div className="item-texto">
                <strong>{d?.nome}</strong>
                <span className="pequeno suave">
                  {h.inicio}–{h.fim} · {t("grade.aulas", { count: h.quantidadeAulas })}
                </span>
              </div>
              {registrada ? (
                <>
                  <span className="etiqueta atencao">{t("faltas.registrada")}</span>
                  <button type="button" className="botao" onClick={() => acao(() => repoFaltas.excluir(banco, registrada.id))}>
                    {t("faltas.desfazer")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="botao primario"
                  onClick={() =>
                    acao(() =>
                      repoFaltas.registrar(banco, {
                        disciplinaId: h.disciplinaId,
                        data: hoje,
                        horarioAulaId: h.id,
                        quantidadeAulas: h.quantidadeAulas,
                      }),
                    )
                  }
                >
                  {t("faltas.faltei")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ResumoDisciplina({ disciplina }: { disciplina: Disciplina }) {
  const { t } = useTranslation();
  const [relatorio, setRelatorio] = useState(false);
  const aulasSuap = disciplina.suap?.aulas ?? [];
  const { semestre, horarios, faltas, eventos, historico } = useSemestre();
  // Encontros que ainda vão acontecer até o fim das aulas (pelo calendário).
  const plano = planejarEncontros(
    disciplina.totalAulas,
    horarios.filter((h) => h.disciplinaId === disciplina.id),
    eventos,
    semestre,
    hojeIso(),
  );

  const resumo = resumirFaltas(
    disciplina,
    faltas.filter((f) => f.disciplinaId === disciplina.id),
    semestre,
    disciplina.suap?.faltas ?? null,
  );
  // Em DIAS de aula: quantas aulas vale um dia vem das Aulas Ministradas do SUAP
  // (ou, sem elas, da Grade horária). Nada é deduzido.
  const dias = diasDeAula(
    disciplina,
    horarios.filter((h) => h.disciplinaId === disciplina.id).map((h) => h.quantidadeAulas),
  );
  const aulasPorDia = dias.aulasPorDia ?? 0;
  const nivel = nivelFaltas(resumo, aulasPorDia);
  const proporcao = resumo.limite > 0 ? Math.min(1, resumo.faltas / resumo.limite) : resumo.faltas > 0 ? 1 : 0;

  return (
    <article className="resumo" data-destaque={`disciplina:${disciplina.id}`} style={{ borderTopColor: disciplina.cor ?? undefined }}>
      <div className="resumo-topo">
        {/* Clicar na matéria abre o relatório de faltas por data (quando há dados do SUAP). */}
        {aulasSuap.length > 0 ? (
          <button type="button" className="link-titulo" aria-expanded={relatorio} onClick={() => setRelatorio(!relatorio)}>
            {disciplina.nome}
          </button>
        ) : (
          <strong>{disciplina.nome}</strong>
        )}
        {!historico && <span className={`etiqueta ${nivel}`}>{t(`faltas.nivel.${nivel}`)}</span>}
      </div>
      <div
        className={`barra ${nivel}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={resumo.limite}
        aria-valuenow={resumo.faltas}
      >
        <div style={{ width: `${proporcao * 100}%` }} />
      </div>
      {/*
        O número principal é em DIAS de aula, não em aulas: "pode faltar 10
        aulas" parece 10 dias, mas se cada dia vale 4 aulas, são só 2.
      */}
      {resumo.reprovadoPorFalta ? (
        <strong className="destaque-faltas texto-perigo">{t("faltas.nivel.reprovado")}</strong>
      ) : historico ? (
        // Semestre encerrado: o que importa é como terminou, não quanto ainda dá para faltar.
        <strong className="destaque-faltas">
          {t("faltas.terminouCom", {
            valor: formatarPercentual(disciplina.suap?.frequencia ?? resumo.frequencia, disciplina.suap?.frequencia != null ? 2 : undefined),
          })}
        </strong>
      ) : resumo.restantes === 0 ? (
        <strong className="destaque-faltas texto-perigo">{t("faltas.noLimite")}</strong>
      ) : aulasPorDia === 0 ? (
        // Sem saber quantas aulas vale um dia, o app não chuta: pede o SUAP.
        <strong className="destaque-faltas suave">{t("faltas.semDias")}</strong>
      ) : encontrosRestantes(resumo.restantes, aulasPorDia) === 0 ? (
        // Sobram algumas aulas, mas menos que um dia inteiro: faltar um dia já reprova.
        <strong className="destaque-faltas texto-perigo">
          {t("faltas.nenhumDiaInteiro", { count: resumo.restantes })}
        </strong>
      ) : (
        <strong className="destaque-faltas">
          {t("faltas.podeFaltarDias", { count: encontrosRestantes(resumo.restantes, aulasPorDia) })}
        </strong>
      )}
      <span className="pequeno">
        {dias.diasFaltados !== null
          ? t("faltas.diasFaltados", { count: dias.diasFaltados, aulas: resumo.faltas })
          : t("faltas.resumoAulas", { faltas: resumo.faltas, limite: resumo.limite })}
        {aulasPorDia > 0 && ` · ${t("faltas.cadaDia", { count: aulasPorDia })}`}
      </span>
      {aulasPorDia > 0 && !historico && (
        <span className="pequeno suave">
          {t("faltas.limiteDias", { count: encontrosRestantes(resumo.limite, aulasPorDia), aulas: resumo.limite })}
        </span>
      )}
      {resumo.reprovadoPorFalta && (
        <span className="pequeno">{t("faltas.reprovadoDetalhe", { limite: resumo.limite })}</span>
      )}
      {historico ? null : dias.diasQueFaltam !== null ? (
        <span className="pequeno suave">
          {t("faltas.encontrosRestantes", { count: dias.diasQueFaltam, total: (dias.diasDados ?? 0) + dias.diasQueFaltam })}
        </span>
      ) : (
        plano.total > 0 && (
          <span className="pequeno suave">
            {t("faltas.encontrosRestantes", { count: plano.restantes, total: plano.total })}
          </span>
        )
      )}
      {/* No semestre anterior, a frequência final já está no destaque acima. */}
      {historico ? null : disciplina.suap?.frequencia != null ? (
        <>
          {/* A mesma frequência do site do SUAP: sobre as aulas já dadas. */}
          <span className="pequeno">
            {t("faltas.frequenciaAtual", {
              valor: formatarPercentual(disciplina.suap.frequencia, 2),
              aulas: disciplina.suap.aulasCumpridas ?? "?",
            })}
          </span>
          <span className="pequeno suave">{t("faltas.frequenciaFinal", { valor: formatarPercentual(resumo.frequencia) })}</span>
        </>
      ) : (
        <span className="pequeno suave">{t("faltas.frequenciaFinal", { valor: formatarPercentual(resumo.frequencia) })}</span>
      )}
      {disciplina.suap && (
        <span className="pequeno suave">
          {resumo.registradas > 0
            ? t(resumo.fonte === "suap" ? "faltas.fonteSuap" : "faltas.fonteApp", {
                registradas: resumo.registradas,
                oficiais: resumo.oficiais,
              })
            : t("faltas.fonteSoSuap")}
          {disciplina.suap.atualizadoEm && ` ${t("faltas.suapEm", { data: formatarDataHora(disciplina.suap.atualizadoEm) })}`}
        </span>
      )}
      {aulasSuap.length > 0 && (
        <button type="button" className="link pequeno notas-ver" aria-expanded={relatorio} onClick={() => setRelatorio(!relatorio)}>
          {relatorio ? t("faltas.relatorio.esconder") : t("faltas.relatorio.ver")}
        </button>
      )}
      {relatorio && <RelatorioFaltas aulas={aulasSuap} />}
    </article>
  );
}

/** Lançamento manual: falta de outro dia, falta avulsa ou falta parcial. */
function FormFalta() {
  const { t } = useTranslation();
  const { banco, acao, disciplinas, horarios, eventos } = useSemestre();
  const [disciplinaId, setDisciplinaId] = useState(disciplinas[0]?.id ?? "");
  const [data, setData] = useState(hojeIso);
  const [horarioId, setHorarioId] = useState<string | null>(null);
  const [quantidadeManual, setQuantidadeManual] = useState<number | null>(null);
  const [observacao, setObservacao] = useState("");

  const escolhida = disciplinas.some((d) => d.id === disciplinaId) ? disciplinaId : (disciplinas[0]?.id ?? "");
  // Encontros dessa disciplina no dia da grade que vale na data escolhida
  // (num sábado letivo, é a grade do dia que ele segue).
  const encontros = data
    ? horarios.filter((h) => h.disciplinaId === escolhida && h.diaSemana === diaLetivo(data, eventos).diaDaGrade)
    : [];
  // Sem escolha explícita, sugere o primeiro encontro do dia (ou avulsa, se não houver).
  const encontro = horarioId === "" ? undefined : (encontros.find((h) => h.id === horarioId) ?? encontros[0]);
  const quantidade = quantidadeManual ?? encontro?.quantidadeAulas ?? 1;

  function mudou<T>(definir: (v: T) => void) {
    return (valor: T) => {
      definir(valor);
      setQuantidadeManual(null);
    };
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const ok = await acao(() =>
      repoFaltas.registrar(banco, {
        disciplinaId: escolhida,
        data,
        horarioAulaId: encontro?.id ?? null,
        quantidadeAulas: quantidade,
        observacao: observacao.trim() || null,
      }),
    );
    if (ok) {
      setObservacao("");
      setQuantidadeManual(null);
    }
  }

  return (
    <section className="cartao">
      <h2>{t("faltas.registrar")}</h2>
      <form className="formulario" onSubmit={enviar}>
        <div className="linha">
          <label className="largo">
            {t("faltas.disciplina")}
            <select
              value={escolhida}
              onChange={(e) => {
                mudou(setDisciplinaId)(e.target.value);
                setHorarioId(null);
              }}
            >
              {disciplinas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("faltas.data")}
            <input
              type="date"
              value={data}
              onChange={(e) => {
                mudou(setData)(e.target.value);
                setHorarioId(null);
              }}
              required
            />
          </label>
        </div>
        <div className="linha">
          <label className="largo">
            {t("faltas.encontro")}
            <select value={encontro?.id ?? ""} onChange={(e) => mudou(setHorarioId)(e.target.value)}>
              {encontros.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.inicio}–{h.fim} · {t("grade.aulas", { count: h.quantidadeAulas })}
                </option>
              ))}
              <option value="">{t("faltas.avulsa")}</option>
            </select>
          </label>
          <label title={t("faltas.quantidadeDica")}>
            {t("faltas.quantidade")}
            <input
              type="number"
              min={1}
              max={12}
              value={quantidade}
              onChange={(e) => setQuantidadeManual(Number(e.target.value))}
              required
            />
          </label>
        </div>
        <label>
          <span>{t("faltas.observacao")} <span className="suave">({t("comum.opcional")})</span></span>
          <input value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </label>
        <p className="pequeno suave">{t("faltas.quantidadeDica")}</p>
        <div className="acoes">
          <button type="submit" className="botao primario">
            {t("faltas.registrar")}
          </button>
        </div>
      </form>
    </section>
  );
}

function Historico() {
  const { t } = useTranslation();
  const { banco, acao, disciplinas, faltas } = useSemestre();
  const porId = new Map(disciplinas.map((d) => [d.id, d]));

  return (
    <section className="cartao">
      <h2>{t("faltas.historico")}</h2>
      {faltas.length === 0 && <p className="suave">{t("faltas.semFaltas")}</p>}
      <ul className="lista">
        {faltas.map((f) => {
          const d = porId.get(f.disciplinaId);
          return (
            <li key={f.id} className="item">
              <span className="bolinha" style={{ background: d?.cor ?? undefined }} />
              <div className="item-texto">
                <strong>{d?.nome}</strong>
                <span className="pequeno suave">
                  {[formatarData(f.data), t("grade.aulas", { count: f.quantidadeAulas }), f.observacao]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <button type="button" className="botao" onClick={() => acao(() => repoFaltas.excluir(banco, f.id))}>
                {t("comum.remover")}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Relatório de faltas por data, das "Aulas Ministradas" do SUAP: cada dia de
 * aula, quantas aulas valeu e se o aluno faltou (e se a falta foi abonada).
 * Os dias com falta vêm destacados; os que ainda vão acontecer, apagados.
 * Por padrão mostra só os dias com falta; dá para ver todos.
 */
function RelatorioFaltas({ aulas }: { aulas: AulaSuap[] }) {
  const { t } = useTranslation();
  const [todos, setTodos] = useState(false);
  // Mais recentes primeiro, como no SUAP.
  const ordem = [...aulas].sort((a, b) => b.data.localeCompare(a.data));
  const comFalta = ordem.filter((a) => !a.prevista && a.faltas > 0);
  const lista = todos ? ordem : comFalta;

  return (
    <div className="relatorio-faltas">
      <div className="resumo-topo">
        <span className="pequeno suave">
          {t("faltas.relatorio.resumo", { dias: comFalta.length, aulas: comFalta.reduce((s, a) => s + a.faltas, 0) })}
        </span>
        <button type="button" className="link pequeno" onClick={() => setTodos(!todos)}>
          {todos ? t("faltas.relatorio.soFaltas") : t("faltas.relatorio.todos")}
        </button>
      </div>
      {lista.length === 0 ? (
        <p className="pequeno suave">{t("faltas.relatorio.nenhuma")}</p>
      ) : (
        <ul className="relatorio-lista">
          {lista.map((a) => {
            const estado = a.prevista ? "prevista" : a.faltas === 0 ? "presente" : a.abonada ? "abonada" : "falta";
            return (
              <li key={a.data} className={`relatorio-dia ${estado}`}>
                <span className="relatorio-data">{formatarData(a.data)}</span>
                <span className="pequeno">
                  {estado === "prevista"
                    ? t("faltas.relatorio.prevista", { count: a.aulas })
                    : estado === "presente"
                      ? t("faltas.relatorio.presente", { count: a.aulas })
                      : t(estado === "abonada" ? "faltas.relatorio.abonada" : "faltas.relatorio.faltou", { faltas: a.faltas, count: a.aulas })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

