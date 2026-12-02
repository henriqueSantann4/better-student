import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  formulaValida,
  gravarAjustesNecessaria,
  lerAjustesNecessaria,
  notaNecessaria,
  textosRecuperacao,
  type AjustesNecessaria,
  type Disciplina,
  type ItemEscrito,
  type NotaCasada,
  type NotaMoodle,
} from "@better-student/shared";
import { useSemestre } from "../contexto";
import { formatarNota } from "../formatos";
import { CampoNota } from "./CampoNota";

/**
 * "Quanto preciso tirar", no Detalhes das notas. O app procura tudo sozinho
 * (SUAP, Moodle e o texto do professor, ver `regras/notaNecessaria`); os
 * campos servem só para o que ele não achou, e ninguém é obrigado a preencher.
 */
export function NotaNecessaria({
  disciplina,
  casadas,
  notasMoodle,
}: {
  disciplina: Disciplina;
  casadas: NotaCasada[];
  notasMoodle: NotaMoodle[];
}) {
  const { t } = useTranslation();
  const { banco, semestre, instituicao } = useSemestre();
  const [ajustes, setAjustes] = useState<AjustesNecessaria>({});
  const [formula, setFormula] = useState("");

  useEffect(() => {
    let vivo = true;
    lerAjustesNecessaria(banco, disciplina.id)
      .then((a) => {
        if (!vivo) return;
        setAjustes(a);
        setFormula(a.formula ?? "");
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [banco, disciplina.id]);

  const mudar = (novos: AjustesNecessaria) => {
    setAjustes(novos);
    void gravarAjustesNecessaria(banco, disciplina.id, novos).catch(() => undefined);
  };
  const r = notaNecessaria({
    detalhe: disciplina.suap?.detalhe ?? null,
    criterios: disciplina.criterios.editados ?? disciplina.criterios.suap,
    mediaSuap: disciplina.suap?.media ?? null,
    casadas,
    notasMoodle,
    regras: semestre,
    ajustes,
  });

  const mudarItem = (sigla: string, campo: "nota" | "maxima", valor: number | null) => {
    const item = { ...ajustes.itens?.[sigla] };
    if (valor === null) delete item[campo];
    else item[campo] = valor;
    mudar({ ...ajustes, itens: { ...ajustes.itens, [sigla]: item } });
  };
  const escritos = ajustes.escritos ?? [];
  const escrever = (lista: ItemEscrito[]) => mudar({ ...ajustes, escritos: lista });
  const mudarEscrito = (id: string, campos: Partial<ItemEscrito>) =>
    escrever(escritos.map((e) => (e.id === id ? { ...e, ...campos } : e)));
  // Matéria sem avaliações no SUAP: o que conta é o que o aluno escreveu.
  const aMao = r.estado === "sem_avaliacoes" || (escritos.length > 0 && r.itens.length === escritos.length && r.itens[0]?.sigla === "N1");
  const doMoodle = notasMoodle.filter((n) => n.nota !== null && !escritos.some((e) => e.id === `moodle-${n.id}`));
  const siglas = r.itens.map((i) => i.sigla);
  const formulaRuim = formula.trim() !== "" && !formulaValida(formula, siglas);
  const meta = formatarNota(semestre.mediaAprovacao);
  // Os títulos de várias linhas iguais ("Prova") ficam claros com a sigla.
  const nomeDe = (p: { sigla: string; nome: string }) => (aMao ? p.nome || p.sigla : `${p.nome} (${p.sigla})`);
  const pede = (p: { sigla: string; nome: string; nota: number; maxima: number | null }) =>
    t(p.maxima !== null ? "notas.precisa.emDe" : "notas.precisa.em", { nome: nomeDe(p), nota: formatarNota(p.nota), maxima: formatarNota(p.maxima) });
  // Com notas que são só esperança, o texto não pode dizer "você já tem".
  const comPalpite = r.itens.some((i) => i.pendente && i.origem === "aluno");
  const alcanca = (p: { nota: number; maxima: number | null }) => p.maxima === null || p.nota <= p.maxima + 1e-6;

  return (
    <section>
      <h3 className="notas-subtitulo">{t("notas.precisa.titulo")}</h3>
      {r.estado === "sem_avaliacoes" && <p className="pequeno suave">{t("notas.precisa.semAvaliacoes")}</p>}
      {r.estado === "sem_formula" && <p className="pequeno suave">{t("notas.precisa.semFormula", { siglas: siglas.join(", ") })}</p>}

      {r.estado === "calculado" && (
        <div className="precisa-resultado">
          {r.situacao === "aprovado" ? (
            <strong>{t(comPalpite ? "notas.precisa.passaria" : "notas.precisa.passou", { media: formatarNota(r.ate), meta })}</strong>
          ) : r.precisa.length === 0 ? (
            <strong>{t(comPalpite ? "notas.precisa.fecharia" : "notas.precisa.fechou", { media: formatarNota(r.ate), meta })}</strong>
          ) : r.situacao === "ifa" || r.situacao === "reprovado" ? (
            <strong className="texto-perigo">{t("notas.precisa.impossivel", { melhor: formatarNota(r.melhor), meta })}</strong>
          ) : r.precisa.length === 1 ? (
            <strong>{pede(r.precisa[0]!)}</strong>
          ) : (
            <>
              <strong>{t(comPalpite ? "notas.precisa.variasPalpite" : "notas.precisa.varias", { media: formatarNota(r.ate), meta })}</strong>
              <ul className="pequeno">
                {r.precisa.map((p) => (
                  <li key={p.sigla}>{alcanca(p) ? pede(p) : t("notas.precisa.sozinhaNao", { nome: nomeDe(p) })}</li>
                ))}
              </ul>
              <span className="pequeno suave">{t("notas.precisa.outrasZero")}</span>
            </>
          )}
          {/* Nas regras da instituição, quem fica nesta faixa vai para a recuperação. */}
          {r.situacao === "ifa" && (
            <span className="pequeno">{t("notas.precisa.ifa", { ...textosRecuperacao(instituicao.perfil), minima: formatarNota(semestre.notaMinimaIfa) })}</span>
          )}
          {r.seZero.map((p) => (
            <span key={p.sigla} className="pequeno texto-atencao">
              {t(alcanca(p) ? "notas.precisa.seZero" : "notas.precisa.seZeroNao", { nome: nomeDe(p), nota: formatarNota(p.nota) })}
            </span>
          ))}
          {r.naoBate && (
            <span className="pequeno texto-atencao">
              {t("notas.precisa.naoBate", { conta: formatarNota(r.ate), suap: formatarNota(disciplina.suap?.media) })}
            </span>
          )}
          {comPalpite && r.precisa.length === 1 && <span className="pequeno suave">{t("notas.precisa.comEsperadas")}</span>}
          {!aMao && <span className="pequeno suave">{t(`notas.precisa.fonte.${r.fonte}`, { formula: r.formula })}</span>}
        </div>
      )}

      {!aMao && r.itens.some((i) => i.pendente) && (
        <table className="tabela ira-tabela">
          <thead>
            <tr>
              <th>{t("notas.precisa.avaliacao")}</th>
              <th className="numero">{t("notas.precisa.vale")}</th>
              <th className="numero">{t("notas.precisa.espero")}</th>
            </tr>
          </thead>
          <tbody>
            {r.itens
              .filter((i) => i.pendente)
              .map((i) => (
                <tr key={i.sigla}>
                  <td>{nomeDe(i)}</td>
                  <td className="numero">
                    <CampoNota rotulo={t("notas.precisa.valeDe", { nome: nomeDe(i) })} valor={i.maxima} doSuap={null} aoMudar={(v) => mudarItem(i.sigla, "maxima", v)} />
                  </td>
                  <td className="numero">
                    <CampoNota
                      rotulo={t("notas.precisa.esperoDe", { nome: nomeDe(i) })}
                      valor={i.origem === "aluno" ? i.nota : null}
                      doSuap={i.origem === "aluno" ? null : i.nota}
                      aoMudar={(v) => mudarItem(i.sigla, "nota", v)}
                    />
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      )}

      {!aMao && (r.estado === "sem_formula" || r.naoBate || r.fonte === "aluno") && (
        <label className="precisa-formula pequeno">
          {t("notas.precisa.formula")}
          <input
            value={formula}
            placeholder={siglas.join(" + ")}
            onChange={(e) => setFormula(e.target.value)}
            onBlur={() => {
              if (!formulaRuim) mudar({ ...ajustes, formula: formula.trim() || undefined });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
          {formulaRuim && <span className="texto-perigo">{t("notas.precisa.formulaRuim", { siglas: siglas.join(", ") })}</span>}
        </label>
      )}

      {aMao && (
        <>
          {escritos.length > 0 && (
            <table className="tabela ira-tabela">
              <thead>
                <tr>
                  <th>{t("notas.precisa.avaliacao")}</th>
                  <th className="numero">{t("notas.precisa.vale")}</th>
                  <th className="numero">{t("notas.precisa.nota")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {escritos.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <input
                        aria-label={t("notas.precisa.avaliacao")}
                        value={e.nome}
                        placeholder={t("notas.precisa.nomeExemplo")}
                        onChange={(ev) => mudarEscrito(e.id, { nome: ev.target.value })}
                      />
                    </td>
                    <td className="numero">
                      <CampoNota rotulo={t("notas.precisa.valeDe", { nome: e.nome })} valor={e.maxima} doSuap={null} aoMudar={(v) => mudarEscrito(e.id, { maxima: v })} />
                    </td>
                    <td className="numero">
                      <CampoNota rotulo={t("notas.precisa.notaDe", { nome: e.nome })} valor={e.nota} doSuap={null} aoMudar={(v) => mudarEscrito(e.id, { nota: v })} />
                    </td>
                    <td>
                      <button type="button" className="botao-icone" aria-label={t("notas.precisa.remover", { nome: e.nome })} onClick={() => escrever(escritos.filter((x) => x.id !== e.id))}>
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="acoes">
            <button
              type="button"
              className="botao pequeno"
              onClick={() => escrever([...escritos, { id: crypto.randomUUID(), nome: "", nota: null, maxima: null }])}
            >
              {t("notas.precisa.adicionar")}
            </button>
            {doMoodle.map((n) => (
              <button
                key={n.id}
                type="button"
                className="botao pequeno"
                onClick={() => escrever([...escritos, { id: `moodle-${n.id}`, nome: n.nome, nota: n.nota, maxima: n.maxima }])}
              >
                {t("notas.precisa.doMoodle", { nome: n.nome, nota: formatarNota(n.nota) })}
              </button>
            ))}
          </div>
          {escritos.length > 0 && <p className="pequeno suave">{t("notas.precisa.somaEscrita")}</p>}
        </>
      )}
    </section>
  );
}
