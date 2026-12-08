import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { isTauri } from "@tauri-apps/api/core";
import {
  configuracao,
  escolhaValida,
  impedimentos,
  type DiaSemana,
  type EncontroOferecido,
  type Impedimento,
  type TurmaOferecida,
} from "@better-student/shared";
import { useApp } from "../contexto";
import { CORES } from "../cores";
import { nomeDia } from "../formatos";
import { CaixaMarcar } from "./CaixaMarcar";

/** Segunda a sábado, como a grade do curso. */
const DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6];

interface Guardado {
  /** Ids das turmas marcadas, na ordem em que foram marcadas. */
  escolhidas: string[];
}

/**
 * Rematrícula: à esquerda, as turmas oferecidas para marcar; à direita, a
 * semana com o que foi marcado. Uma turma que bate horário com outra já
 * marcada (ou que é outra turma da mesma matéria) fica cinza e não pode ser
 * marcada até a outra ser desmarcada. É só um planejamento: a matrícula de
 * verdade continua sendo feita no SUAP.
 */
export function Rematricula() {
  const { t } = useTranslation();
  const { banco } = useApp();
  // `null` = carregando.
  const [turmas, setTurmas] = useState<TurmaOferecida[] | null>(null);
  const [escolhidas, setEscolhidas] = useState<string[]>([]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      // As turmas oferecidas vêm do SUAP quando a rematrícula abrir (o leitor
      // da página fica para quando ela estiver aberta). No modo navegador, turmas de exemplo.
      const oferta = !isTauri() && import.meta.env.DEV ? (await import("../exemplosRematricula")).turmasDeExemplo() : [];
      const guardado = await configuracao.ler<Guardado>(banco, "rematricula");
      if (!vivo) return;
      setTurmas(oferta);
      setEscolhidas(escolhaValida(oferta, guardado?.escolhidas ?? []));
    })().catch(console.error);
    return () => {
      vivo = false;
    };
  }, [banco]);

  function mudar(nova: string[]) {
    setEscolhidas(nova);
    void configuracao.gravar(banco, "rematricula", { escolhidas: nova } satisfies Guardado).catch(console.error);
  }

  const marcadas = useMemo(() => new Set(escolhidas), [escolhidas]);
  const bloqueios = useMemo(() => impedimentos(turmas ?? [], marcadas), [turmas, marcadas]);

  // Cor de cada turma marcada, pela ordem em que foi marcada: a mesma na lista e na semana.
  const cores = new Map(escolhidas.map((id, i) => [id, CORES[i % CORES.length]!]));

  if (turmas === null) return <p className="suave">{t("comum.carregando")}</p>;

  // Agrupa pelo período da matriz (1º, 2º...), quando se sabe.
  const periodos = [...new Set(turmas.map((x) => x.periodo))].sort((a, b) => (a ?? 99) - (b ?? 99));
  const escolhidasNaOrdem = escolhidas.map((id) => turmas.find((x) => x.id === id)).filter((x): x is TurmaOferecida => !!x);

  return (
    <>
      <header className="cabecalho">
        <h1>{t("rematricula.titulo")}</h1>
        <span className="suave">{t("rematricula.subtitulo")}</span>
      </header>
      {!isTauri() && import.meta.env.DEV && <p className="pequeno texto-atencao">{t("rematricula.exemplo")}</p>}

      {turmas.length === 0 ? (
        <section className="cartao">
          <h2>{t("rematricula.fechadaTitulo")}</h2>
          <p className="suave">{t("rematricula.fechada")}</p>
        </section>
      ) : (
        <div className="rematricula">
          <section className="cartao rematricula-oferta">
            <div className="rematricula-topo">
              <h2>{t("rematricula.oferecidas")}</h2>
              <span className="suave pequeno">{t("rematricula.escolhidas", { count: escolhidas.length })}</span>
              {escolhidas.length > 0 && (
                <button type="button" className="link pequeno empurrar-direita" onClick={() => mudar([])}>
                  {t("rematricula.limpar")}
                </button>
              )}
            </div>
            {periodos.map((periodo) => (
              <div key={periodo ?? "sem"} className="rematricula-grupo">
                <h3 className="suave pequeno">{periodo === null ? t("rematricula.semPeriodo") : t("rematricula.periodo", { periodo })}</h3>
                <ul className="lista">
                  {turmas
                    .filter((x) => x.periodo === periodo)
                    .map((turma) => (
                      <ItemTurma
                        key={turma.id}
                        turma={turma}
                        marcada={marcadas.has(turma.id)}
                        cor={cores.get(turma.id) ?? null}
                        impedimento={bloqueios.get(turma.id) ?? null}
                        aoMudar={(marcar) => mudar(marcar ? [...escolhidas, turma.id] : escolhidas.filter((id) => id !== turma.id))}
                      />
                    ))}
                </ul>
              </div>
            ))}
          </section>

          <section className="cartao rematricula-semana">
            <h2>{t("rematricula.semana")}</h2>
            {escolhidasNaOrdem.length === 0 && <p className="suave pequeno">{t("rematricula.nadaEscolhido")}</p>}
            <div className="semana">
              {DIAS.map((dia) => {
                const doDia = escolhidasNaOrdem
                  .flatMap((turma) => turma.horarios.filter((h) => h.diaSemana === dia).map((h) => ({ turma, h })))
                  .sort((a, b) => a.h.inicio.localeCompare(b.h.inicio));
                return (
                  <div key={dia} className="dia">
                    <strong className="dia-nome">{nomeDia(dia, "short").replace(".", "")}</strong>
                    {doDia.length === 0 && <span className="suave pequeno">{t("grade.semAulas")}</span>}
                    {doDia.map(({ turma, h }) => (
                      <div key={`${turma.id}${h.inicio}`} className="aula" style={{ borderLeftColor: cores.get(turma.id) }}>
                        <span className="pequeno suave">
                          {h.inicio}–{h.fim}
                        </span>
                        <strong title={turma.nome}>{turma.sigla || turma.nome}</strong>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function ItemTurma({
  turma,
  marcada,
  cor,
  impedimento,
  aoMudar,
}: {
  turma: TurmaOferecida;
  marcada: boolean;
  cor: string | null;
  impedimento: Impedimento | null;
  aoMudar: (marcar: boolean) => void;
}) {
  const { t } = useTranslation();
  const bloqueada = impedimento !== null;
  return (
    <li className={`rematricula-turma ${bloqueada ? "bloqueada" : ""} ${marcada ? "marcada" : ""}`} style={cor ? { borderLeftColor: cor } : undefined}>
      <label className="linha-marcar">
        <CaixaMarcar marcada={marcada} aoMudar={aoMudar} disabled={bloqueada} />
        <span className="rematricula-texto">
          <strong>
            {turma.nome}
            {turma.sigla && <span className="suave"> · {turma.sigla}</span>}
          </strong>
          <span className="pequeno suave">{turma.horarios.map(textoEncontro).join(" · ")}</span>
          {turma.professor && <span className="pequeno suave">{turma.professor}</span>}
          {impedimento && (
            <span className="pequeno rematricula-motivo">
              {impedimento.motivo === "mesmaMateria"
                ? t("rematricula.mesmaMateria", { nome: impedimento.por.sigla || impedimento.por.nome })
                : t("rematricula.choca", {
                    nome: impedimento.por.sigla || impedimento.por.nome,
                    quando: impedimento.encontros.map(textoEncontro).join(", "),
                  })}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

function textoEncontro(h: EncontroOferecido): string {
  return `${nomeDia(h.diaSemana, "short").replace(".", "")} ${h.inicio}–${h.fim}`;
}
