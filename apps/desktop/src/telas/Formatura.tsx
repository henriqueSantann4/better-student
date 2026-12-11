import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { isTauri } from "@tauri-apps/api/core";
import {
  lerFormaturaGuardada,
  montarCaminho,
  semestreDepois,
  type EstadoMateria,
  type FormaturaSuap,
  type MateriaCaminho,
  type RequisitoConclusao,
} from "@better-student/shared";
import { useApp } from "../contexto";
import { formatarNota } from "../formatos";
import { useSincronizacao } from "../sincronizacao";
import { CaixaMarcar } from "./CaixaMarcar";

const EXEMPLO = !isTauri() && import.meta.env.DEV;

const horas = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;

/**
 * Caminho até a formatura: o que já foi cumprido e o que falta, matéria por
 * matéria (com os pré-requisitos da matriz), os requisitos de conclusão do
 * SUAP e uma previsão de quando as matérias acabam. Tudo vem do SUAP: o app
 * só junta e faz a conta da previsão.
 */
export function Formatura() {
  const { t } = useTranslation();
  const { banco, dados } = useApp();
  const { versao } = useSincronizacao();
  const [formatura, setFormatura] = useState<FormaturaSuap | null>(null);
  const [esconderCumpridas, setEsconderCumpridas] = useState(false);

  // Relê depois de cada atualização gravada.
  useEffect(() => {
    let vivo = true;
    (EXEMPLO ? import("../exemplosFormatura").then((m) => m.formaturaDeExemplo()) : lerFormaturaGuardada(banco))
      .then((f) => vivo && setFormatura(f))
      .catch(console.error);
    return () => {
      vivo = false;
    };
  }, [banco, versao]);

  const caminho = useMemo(
    () => (formatura?.historico?.length ? montarCaminho(formatura.historico, formatura.matriz) : null),
    [formatura],
  );

  if (formatura === null) return <p className="suave">{t("comum.carregando")}</p>;

  const semestreAtual = dados?.semestre.nome ?? "";
  const faltando = caminho?.semestresFaltando ?? null;
  const previsao = faltando !== null ? semestreDepois(semestreAtual, faltando) : null;
  const requisitos = formatura.requisitos;

  return (
    <>
      <header className="cabecalho">
        <h1>{t("formatura.titulo")}</h1>
        <span className="suave">{t("formatura.subtitulo")}</span>
      </header>
      {EXEMPLO && <p className="pequeno texto-atencao">{t("formatura.exemplo")}</p>}

      {!caminho && !requisitos ? (
        <section className="cartao">
          <h2>{t("formatura.semDadosTitulo")}</h2>
          <p className="suave">{t("formatura.semDados")}</p>
        </section>
      ) : (
        <>
          <section className="cartao formatura-resumo">
            {faltando !== null && (
              <div>
                <span className="suave pequeno">{t("formatura.previsao")}</span>
                <strong className="formatura-previsao">
                  {faltando === 0
                    ? t("formatura.esteSemestre")
                    : (previsao ?? t("formatura.semestres", { count: faltando }))}
                </strong>
                <span className="suave pequeno">
                  {faltando === 0 ? t("formatura.previsaoZero") : t("formatura.previsaoDetalhe", { count: faltando })}
                </span>
              </div>
            )}
            {caminho && (
              <div>
                <span className="suave pequeno">{t("formatura.materias")}</span>
                <strong className="formatura-previsao">
                  {caminho.obrigatorias.cumpridas}/{caminho.obrigatorias.total}
                </strong>
                <span className="suave pequeno">{t("formatura.cursando", { count: caminho.obrigatorias.cursando })}</span>
              </div>
            )}
            {requisitos?.total?.prevista != null && (
              <div className="formatura-total">
                <span className="suave pequeno">{t("formatura.cargaTotal")}</span>
                <strong className="formatura-previsao">{percentual(requisitos.percentual, requisitos.total)}</strong>
                <Barra cumprida={requisitos.total.cumprida ?? 0} prevista={requisitos.total.prevista} />
                <span className="suave pequeno">
                  {t("formatura.horasDe", { feito: horas(requisitos.total.cumprida ?? 0), total: horas(requisitos.total.prevista) })}
                </span>
              </div>
            )}
          </section>

          {requisitos && requisitos.itens.length > 0 && (
            <section className="cartao">
              <h2>{t("formatura.requisitos")}</h2>
              <ul className="lista formatura-requisitos">
                {requisitos.itens.map((r) => (
                  <ItemRequisito key={r.nome} requisito={r} />
                ))}
              </ul>
            </section>
          )}

          {caminho && (
            <section className="cartao">
              <div className="formatura-topo">
                <h2>{t("formatura.porPeriodo")}</h2>
                <label className="linha-marcar pequeno empurrar-direita">
                  <CaixaMarcar marcada={esconderCumpridas} aoMudar={setEsconderCumpridas} />
                  {t("formatura.esconderCumpridas")}
                </label>
              </div>
              <ul className="formatura-legenda pequeno suave">
                {(["cumprida", "cursando", "liberada", "bloqueada"] as const).map((e) => (
                  <li key={e}>
                    <span className={`formatura-marca estado-${e}`} /> {t(`formatura.estado.${e}`)}
                  </li>
                ))}
              </ul>
              {!caminho.temMatriz && <p className="pequeno suave">{t("formatura.semMatriz")}</p>}
              {caminho.periodos.map(({ periodo, materias }) => {
                const visiveis = esconderCumpridas ? materias.filter((m) => m.estado !== "cumprida") : materias;
                if (visiveis.length === 0) return null;
                const atual = periodo !== null && periodo === caminho.periodoAtual;
                return (
                  <div key={periodo ?? "optativas"} className="formatura-periodo">
                    <h3>
                      {periodo === null ? t("formatura.optativas") : t("formatura.periodo", { periodo })}
                      {atual && <span className="etiqueta formatura-atual">{t("formatura.atual")}</span>}
                    </h3>
                    <div className="formatura-materias">
                      {visiveis.map((m) => (
                        <CartaoMateria key={m.codigo} materia={m} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </>
  );
}

export function percentual(doSuap: number | null, total: { prevista: number | null; cumprida: number | null }): string {
  const valor = doSuap ?? (total.prevista ? (total.cumprida ?? 0) / total.prevista : 0);
  return `${(valor * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function Barra({ cumprida, prevista }: { cumprida: number; prevista: number }) {
  const porcento = prevista > 0 ? Math.min(100, (cumprida / prevista) * 100) : 0;
  return (
    <div className="barra" role="progressbar" aria-valuemin={0} aria-valuemax={prevista} aria-valuenow={cumprida}>
      <div style={{ width: `${porcento}%` }} />
    </div>
  );
}

function ItemRequisito({ requisito: r }: { requisito: RequisitoConclusao }) {
  const { t } = useTranslation();
  return (
    <li className="formatura-requisito">
      <div className="formatura-requisito-topo">
        <strong>{r.nome}</strong>
        {r.situacao && <span className={`etiqueta ${r.cumprido ? "" : "atencao"}`}>{r.situacao}</span>}
        {r.prevista !== null && r.prevista > 0 && (
          <span className="suave pequeno empurrar-direita formatura-horas">
            {t("formatura.horasDe", { feito: horas(r.cumprida ?? 0), total: horas(r.prevista) })}
          </span>
        )}
      </div>
      {r.prevista !== null && r.prevista > 0 && <Barra cumprida={r.cumprida ?? 0} prevista={r.prevista} />}
      {r.observacao && <span className="suave pequeno">{r.observacao}</span>}
    </li>
  );
}

const ESTADO_PARA_TEXTO: Record<EstadoMateria, string> = {
  cumprida: "cumprida",
  cursando: "cursando",
  liberada: "liberada",
  bloqueada: "bloqueada",
  pendente: "pendente",
};

function CartaoMateria({ materia: m }: { materia: MateriaCaminho }) {
  const { t } = useTranslation();
  return (
    <div className={`formatura-materia estado-${m.estado}`} title={m.sigla ? `${m.codigo} (${m.sigla})` : m.codigo}>
      <strong>{m.nome}</strong>
      <span className="pequeno suave">
        {/* Bloqueada: a linha "Depende de..." logo abaixo já diz o estado. */}
        {[m.cargaHoraria !== null ? horas(m.cargaHoraria) : null, m.faltam.length > 0 ? null : t(`formatura.estado.${ESTADO_PARA_TEXTO[m.estado]}`)]
          .filter(Boolean)
          .join(" · ")}
        {m.estado === "cumprida" && m.nota !== null && ` · ${t("formatura.nota", { nota: formatarNota(m.nota) })}`}
      </span>
      {m.tentativasSemSucesso > 0 && m.estado !== "cumprida" && (
        <span className="pequeno texto-atencao">{t("formatura.tentativas", { count: m.tentativasSemSucesso })}</span>
      )}
      {m.faltam.length > 0 && (
        <span className="pequeno formatura-faltam">
          {t("formatura.depende", {
            lista: m.faltam.map((f) => (f.cursando ? t("formatura.dependeCursando", { nome: f.nome }) : f.nome)).join(", "),
          })}
        </span>
      )}
    </div>
  );
}
