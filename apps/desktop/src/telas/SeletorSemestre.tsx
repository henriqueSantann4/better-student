import { useTranslation } from "react-i18next";
import { useApp } from "../contexto";

/**
 * Caixa pequena no topo das telas (Notas, Faltas, Grade, Materiais) para ver
 * um semestre anterior. A escolha vale para todas essas telas até o app
 * fechar; ao abrir de novo, volta ao semestre atual. Só aparece quando há
 * mais de um semestre.
 */
export function SeletorSemestre() {
  const { t } = useTranslation();
  const { semestres, semestreAtualId: atual, semestreVistoId, verSemestre } = useApp();
  if (!atual || semestres.length < 2) return null;
  const escolhido = semestreVistoId ?? atual;

  return (
    <span className="seletor-semestre">
      <label>
        <span className="so-leitor">{t("semestre.ver")}</span>
        <select value={escolhido} onChange={(e) => verSemestre(e.target.value === atual ? null : e.target.value)}>
          {semestres.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id === atual ? t("semestre.opcaoAtual", { nome: s.nome }) : s.nome}
            </option>
          ))}
        </select>
      </label>
      {escolhido !== atual && (
        <>
          <span className="etiqueta">{t("semestre.anterior")}</span>
          <button type="button" className="link pequeno" onClick={() => verSemestre(null)}>
            {t("semestre.voltarAtual")}
          </button>
        </>
      )}
    </span>
  );
}
