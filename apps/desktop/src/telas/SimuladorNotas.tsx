import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  formulaValida,
  gravarAjustesNecessaria,
  lerAjustesNecessaria,
  mediaSimulada,
  notaDoItem,
  notasParaMedia,
  prepararSimulacao,
  textosRecuperacao,
  type AjustesNecessaria,
  type Disciplina,
  type ItemEscrito,
  type NotaCasada,
  type NotaMoodle,
  type NotasSimuladas,
  type Simulacao,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarNota } from "../formatos";
import { CaixaMarcar } from "./CaixaMarcar";

interface Props {
  disciplina: Disciplina;
  casadas: NotaCasada[];
  notasMoodle: NotaMoodle[];
  aoVoltar: () => void;
}

/**
 * "Quanto preciso tirar": o simulador da média, em tela inteira. Vale nos dois
 * sentidos e na hora, a cada tecla: mudar uma nota muda a média, e mudar a
 * média diz as notas. O que o SUAP já fechou não muda; a conta pode ser trocada.
 */
export function SimuladorNotas(props: Props) {
  const { banco } = useSemestre();
  const { disciplina } = props;
  const [ajustes, setAjustes] = useState<AjustesNecessaria | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    lerAjustesNecessaria(banco, disciplina.id).then(setAjustes).catch(() => setAjustes({}));
  }, [banco, disciplina.id]);

  // Só começa com o que estava salvo, para não piscar outro resultado antes.
  return ajustes ? <Simulador {...props} iniciais={ajustes} /> : null;
}

/** As notas que o aluno digitou (as calculadas pelo app não são guardadas). */
function digitadas(sim: Simulacao, ajustes: AjustesNecessaria): NotasSimuladas {
  const notas: NotasSimuladas = {};
  for (const i of sim.itens) {
    const n = sim.aMao ? i.nota : ajustes.itens?.[i.sigla]?.nota;
    if (!i.fechada && n !== undefined && n !== null) notas[i.sigla] = n;
  }
  return notas;
}

function Simulador({ disciplina, casadas, notasMoodle, aoVoltar, iniciais }: Props & { iniciais: AjustesNecessaria }) {
  const { t } = useTranslation();
  const { banco, semestre, instituicao } = useSemestre();
  const meta = semestre.mediaAprovacao;
  const preparar = (a: AjustesNecessaria) =>
    prepararSimulacao({
      detalhe: disciplina.suap?.detalhe ?? null,
      criterios: disciplina.criterios.editados ?? disciplina.criterios.suap,
      mediaSuap: disciplina.suap?.media ?? null,
      casadas,
      notasMoodle,
      ajustes: a,
    });

  /** Ponto de partida: o que o aluno digitou e, se não chega à média, quanto falta nas outras. */
  const partida = (a: AjustesNecessaria) => {
    const s = preparar(a);
    const notas = digitadas(s, a);
    // A nota do Moodle é real, só não está no SUAP: o app não mexe nela sozinho.
    const mantidas = new Set([...Object.keys(notas), ...s.itens.filter((i) => i.origem === "moodle").map((i) => i.sigla)]);
    const media = s.formula ? mediaSimulada(s.formula, s.itens, notas) : null;
    const r = media !== null && media < meta ? notasParaMedia(s.formula!, s.itens, notas, mantidas, meta) : null;
    return { notas: r?.notas ?? notas, mantidas, inalcancavel: r && !r.alcanca ? meta : null };
  };

  const [ajustes, setAjustes] = useState(iniciais);
  const [estado, setEstado] = useState(() => partida(iniciais));
  const [formula, setFormula] = useState<string | null>(null);

  const sim = preparar(ajustes);
  const media = sim.formula ? mediaSimulada(sim.formula, sim.itens, estado.notas) : null;
  // Só com as notas que já saíram, para não confundir a simulação com a nota de verdade.
  const hoje = sim.formula ? mediaSimulada(sim.formula, sim.itens, {}) : null;
  const siglas = sim.itens.map((i) => i.sigla);
  const abertas = sim.itens.filter((i) => !i.fechada && !i.extra);
  const textoFormula = formula ?? sim.formula ?? "";
  const formulaRuim = textoFormula.trim() !== "" && !formulaValida(textoFormula, siglas);

  // Uma gravação por vez: digitando rápido, a última é a que fica.
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const guardar = (a: AjustesNecessaria) => {
    setAjustes(a);
    fila.current = fila.current.then(() => gravarAjustesNecessaria(banco, disciplina.id, a)).catch(() => undefined);
  };
  const escritos = ajustes.escritos ?? [];
  const mudarEscrito = (indice: number, campos: Partial<ItemEscrito>) =>
    guardar({ ...ajustes, escritos: escritos.map((e, k) => (k === indice ? { ...e, ...campos } : e)) });
  /** Linhas a mais ou a menos mudam as siglas (N1, N2...): recomeça das notas digitadas. */
  const trocarEscritos = (lista: ItemEscrito[]) => {
    const a = { ...ajustes, escritos: lista, formula: undefined };
    guardar(a);
    setFormula(null);
    setEstado(partida(a));
  };

  const mudarNota = (sigla: string, indice: number, nota: number | null) => {
    const mantidas = new Set(estado.mantidas);
    if (nota === null) mantidas.delete(sigla);
    else mantidas.add(sigla);
    setEstado({ notas: { ...estado.notas, [sigla]: nota }, mantidas, inalcancavel: null });
    if (sim.aMao) mudarEscrito(indice, { nota });
    else guardar({ ...ajustes, itens: { ...ajustes.itens, [sigla]: { ...ajustes.itens?.[sigla], nota: nota ?? undefined } } });
  };
  const mudarMaxima = (sigla: string, indice: number, maxima: number | null) => {
    if (sim.aMao) mudarEscrito(indice, { maxima });
    else guardar({ ...ajustes, itens: { ...ajustes.itens, [sigla]: { ...ajustes.itens?.[sigla], maxima: maxima ?? undefined } } });
  };
  const mudarMedia = (desejada: number | null) => {
    if (desejada === null || !sim.formula) return;
    // Tudo mantido: solta as notas, senão a média não teria o que mudar.
    const mantidas = abertas.every((i) => estado.mantidas.has(i.sigla)) ? new Set<string>() : estado.mantidas;
    const r = notasParaMedia(sim.formula, sim.itens, estado.notas, mantidas, desejada);
    if (r) setEstado({ notas: r.notas, mantidas, inalcancavel: r.alcanca ? null : desejada });
  };
  const recomecar = () => {
    const a: AjustesNecessaria = {
      ...ajustes,
      itens: Object.fromEntries(Object.entries(ajustes.itens ?? {}).map(([s, i]) => [s, { maxima: i.maxima }])),
      formula: undefined,
    };
    guardar(a);
    setFormula(null);
    setEstado(partida(a));
  };

  const arredondada = media === null ? null : Math.round(media * 100) / 100;
  const situacao =
    arredondada === null ? null : arredondada >= meta ? "aprovado" : arredondada >= semestre.mediaMinimaIfa ? "recuperacao" : "reprovado";
  const doMoodle = sim.aMao ? notasMoodle.filter((n) => n.nota !== null && !escritos.some((e) => e.id === `moodle-${n.id}`)) : [];

  return (
    <>
      <header className="cabecalho">
        <button type="button" className="botao" onClick={aoVoltar}>
          {t("notas.precisa.voltar")}
        </button>
        <h1>{t("notas.precisa.titulo")}</h1>
        <span className="suave">{disciplina.nome}</span>
      </header>

      <div className="simulador">
        <section className={`cartao simulador-media ${situacao ?? ""}`}>
          <label className="simulador-media-campo">
            <span className="suave">{t("notas.precisa.media")}</span>
            <Numero
              className="simulador-media-valor"
              valor={arredondada}
              desligado={media === null || abertas.length === 0}
              aoMudar={mudarMedia}
            />
          </label>
          {situacao && <strong className="simulador-situacao">{t(`notas.precisa.situacao.${situacao}`, textosRecuperacao(instituicao.perfil))}</strong>}
          {hoje !== null && abertas.length > 0 && <p className="suave">{t("notas.precisa.hoje", { media: formatarNota(hoje) })}</p>}
          <p className="pequeno suave">
            {t("notas.precisa.regra", { meta: formatarNota(meta), minima: formatarNota(semestre.mediaMinimaIfa), ...textosRecuperacao(instituicao.perfil) })}
          </p>
          {estado.inalcancavel !== null && (
            <p className="pequeno texto-perigo">
              {t("notas.precisa.naoAlcanca", { desejada: formatarNota(estado.inalcancavel), media: formatarNota(arredondada) })}
            </p>
          )}
          {sim.itens.length > 0 && abertas.length === 0 && <p className="pequeno suave">{t("notas.precisa.tudoFechado")}</p>}
          {abertas.length > 0 && sim.formula && <p className="pequeno suave">{t("notas.precisa.dica")}</p>}
        </section>

        <section className="cartao">
          <h2>{t("notas.precisa.notas")}</h2>
          {sim.aMao && <p className="pequeno suave">{t("notas.precisa.semAvaliacoes")}</p>}
          {sim.itens.length > 0 && (
            <table className="tabela simulador-tabela">
              <thead>
                <tr>
                  <th>{t("notas.precisa.avaliacao")}</th>
                  <th className="numero">{t("notas.precisa.vale")}</th>
                  <th className="numero">{t("notas.precisa.nota")}</th>
                  {abertas.length > 1 && <th title={t("notas.precisa.manterDica")}>{t("notas.precisa.manter")}</th>}
                  {sim.aMao && <th />}
                </tr>
              </thead>
              <tbody>
                {sim.itens.map((i, k) => {
                  const nota = notaDoItem(i, estado.notas);
                  return (
                    <tr key={sim.aMao ? escritos[k]!.id : i.sigla} className={i.fechada ? "simulador-fechada" : ""}>
                      <td>
                        {sim.aMao ? (
                          <>
                            <strong>{i.sigla}</strong>{" "}
                            <input
                              aria-label={t("notas.precisa.avaliacao")}
                              value={i.nome}
                              placeholder={t("notas.precisa.nomeExemplo")}
                              onChange={(e) => mudarEscrito(k, { nome: e.target.value })}
                            />
                          </>
                        ) : (
                          <>
                            <strong>{i.sigla}</strong> {i.nome}
                            <div className="pequeno suave">
                              {i.fechada
                                ? t("notas.precisa.fechada")
                                : i.extra
                                  ? t("notas.precisa.extra")
                                  : i.zero
                                    ? t("notas.precisa.zero")
                                    : i.origem === "moodle"
                                      ? t("notas.precisa.doMoodleAviso", { nota: formatarNota(i.nota) })
                                      : t("notas.precisa.semNota")}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="numero">
                        {i.fechada ? (
                          formatarNota(i.maxima)
                        ) : (
                          <Numero rotulo={t("notas.precisa.valeDe", { nome: i.nome })} valor={i.maxima} aoMudar={(v) => mudarMaxima(i.sigla, k, v)} />
                        )}
                      </td>
                      <td className="numero">
                        {i.fechada ? (
                          <strong>{formatarNota(nota)}</strong>
                        ) : (
                          <>
                            <Numero rotulo={t("notas.precisa.notaDe", { nome: i.nome })} valor={nota} aoMudar={(v) => mudarNota(i.sigla, k, v)} />
                            {nota !== null && i.maxima !== null && nota > i.maxima && (
                              <div className="pequeno texto-perigo">{t("notas.precisa.acima", { maxima: formatarNota(i.maxima) })}</div>
                            )}
                          </>
                        )}
                      </td>
                      {abertas.length > 1 && (
                        <td>
                          {!i.fechada && !i.extra && (
                            <CaixaMarcar
                              aria-label={t("notas.precisa.manterNota", { nome: i.nome })}
                              marcada={estado.mantidas.has(i.sigla)}
                              aoMudar={(marcada) => {
                                const mantidas = new Set(estado.mantidas);
                                if (marcada) mantidas.add(i.sigla);
                                else mantidas.delete(i.sigla);
                                setEstado({ ...estado, mantidas });
                              }}
                            />
                          )}
                        </td>
                      )}
                      {sim.aMao && (
                        <td>
                          <button type="button" className="botao-icone" aria-label={t("notas.precisa.remover", { nome: i.nome })} onClick={() => trocarEscritos(escritos.filter((_, x) => x !== k))}>
                            ×
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div className="acoes">
            {sim.aMao && (
              <button type="button" className="botao" onClick={() => trocarEscritos([...escritos, { id: crypto.randomUUID(), nome: "", nota: null, maxima: null }])}>
                {t("notas.precisa.adicionar")}
              </button>
            )}
            {doMoodle.map((n) => (
              <button
                key={n.id}
                type="button"
                className="botao"
                onClick={() => trocarEscritos([...escritos, { id: `moodle-${n.id}`, nome: n.nome, nota: n.nota, maxima: n.maxima }])}
              >
                {t("notas.precisa.doMoodle", { nome: n.nome, nota: formatarNota(n.nota) })}
              </button>
            ))}
            {!sim.aMao && (
              <button type="button" className="botao" onClick={recomecar}>
                {t("notas.precisa.recomecar")}
              </button>
            )}
          </div>
        </section>

        {sim.itens.length > 0 && (
          <section className="cartao simulador-conta">
            <h2>{t("notas.precisa.conta")}</h2>
            <p className="pequeno suave">
              {sim.formula ? t(`notas.precisa.fonte.${sim.aMao && !ajustes.formula ? "soma" : sim.fonte}`) : t("notas.precisa.semFormula")} {t("notas.precisa.contaDica", { siglas: siglas.join(", ") })}
            </p>
            <input
              aria-label={t("notas.precisa.conta")}
              value={textoFormula}
              placeholder={siglas.join(" + ")}
              onChange={(e) => {
                setFormula(e.target.value);
                // Vazia volta à conta do app; pela metade, vale a última que funcionava.
                const limpa = e.target.value.trim();
                if (limpa === "" || formulaValida(limpa, siglas)) guardar({ ...ajustes, formula: limpa || undefined });
                setEstado({ ...estado, inalcancavel: null });
              }}
            />
            {formulaRuim && <p className="pequeno texto-perigo">{t("notas.precisa.formulaRuim", { siglas: siglas.join(", ") })}</p>}
            {sim.naoBate && <p className="pequeno texto-atencao">{t("notas.precisa.naoBate", { suap: formatarNota(disciplina.suap?.media) })}</p>}
            {ajustes.formula && sim.formulaDoApp && (
              <button
                type="button"
                className="link pequeno"
                onClick={() => {
                  setFormula(null);
                  guardar({ ...ajustes, formula: undefined });
                }}
              >
                {t("notas.precisa.voltarConta")}
              </button>
            )}
          </section>
        )}
      </div>
    </>
  );
}

/**
 * Número que vale a cada tecla. Enquanto o aluno digita, mostra o que ele
 * escreveu ("5," ou vazio); fora do campo, o valor do simulador.
 */
function Numero({
  rotulo,
  valor,
  desligado = false,
  className = "ira-campo-nota",
  aoMudar,
}: {
  rotulo?: string;
  valor: number | null;
  desligado?: boolean;
  className?: string;
  aoMudar: (valor: number | null) => void;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <input
      className={className}
      type="text"
      inputMode="decimal"
      aria-label={rotulo}
      disabled={desligado}
      placeholder="–"
      value={texto ?? (valor !== null ? formatarNota(valor) : "")}
      onFocus={(e) => e.target.select()}
      onBlur={() => setTexto(null)}
      onChange={(e) => {
        setTexto(e.target.value);
        const limpo = e.target.value.trim().replace(",", ".");
        const n = Number(limpo);
        if (limpo === "") aoMudar(null);
        else if (/^\d+\.?\d*$/.test(limpo) && n <= 10) aoMudar(n);
      }}
    />
  );
}
