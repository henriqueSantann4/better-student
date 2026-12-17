import { useTranslation } from "react-i18next";
import { useSincronizacao, type Fonte } from "../sincronizacao";
import { IconeAtencao } from "./IconeMenu";

const FONTES: Fonte[] = ["suap", "moodle", "email"];
const RAIO = 9;
const VOLTA = 2 * Math.PI * RAIO;

/**
 * Anel ao lado do botão Atualizar: vai se enchendo enquanto o app busca
 * (SUAP, Moodle e e-mail juntos) e some quando tudo termina. Com problema em
 * alguma fonte, fica com o símbolo de atenção dentro. Passando o cursor, diz
 * o passo de cada fonte.
 */
export function AnelProgresso() {
  const { t } = useTranslation();
  const { fontes, progressoSuap, buscando } = useSincronizacao();
  const ativas = FONTES.filter((f) => fontes[f].estado !== "inativo");
  const problemas = ativas.filter((f) => fontes[f].estado === "erro" || fontes[f].estado === "entrar");
  if (!buscando && problemas.length === 0) return null;

  // Cada fonte vale o mesmo pedaço do anel: terminada conta inteira; o SUAP,
  // que é o mais demorado, conta pelo passo em que está; as outras, metade
  // enquanto buscam (são rápidas e não contam os passos).
  const parte = (f: Fonte) => {
    const e = fontes[f];
    if (e.estado !== "buscando") return 100;
    return f === "suap" ? (progressoSuap?.porcento ?? 0) : 50;
  };
  const porcento = ativas.length ? ativas.reduce((soma, f) => soma + parte(f), 0) / ativas.length : 0;

  const linhas = ativas.map((f) => {
    const e = fontes[f];
    const nome = t(`atualizar.fontes.${f}`);
    if (e.estado === "buscando") {
      return f === "suap" && progressoSuap?.passo
        ? `${nome}: ${progressoSuap.passo} (${Math.round(progressoSuap.porcento)}%)`
        : `${nome}: ${t("atualizar.estados.buscando")}`;
    }
    if (e.estado === "erro") return `${nome}: ${t("atualizar.estados.erro")} (${e.mensagem})`;
    if (e.estado === "entrar") return `${nome}: ${t("atualizar.entrarSuap")}`;
    return `${nome}: ${t("atualizar.estados.ok")}`;
  });
  const dica = linhas.join("\n");
  const comProblema = problemas.length > 0;

  return (
    <span
      className={`anel-progresso ${comProblema ? "problema" : ""}`}
      title={dica}
      role={buscando ? "progressbar" : "img"}
      aria-label={dica}
      aria-valuemin={buscando ? 0 : undefined}
      aria-valuemax={buscando ? 100 : undefined}
      aria-valuenow={buscando ? Math.round(porcento) : undefined}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={RAIO} className="anel-trilho" />
        <circle
          cx="12"
          cy="12"
          r={RAIO}
          className="anel-cheio"
          strokeDasharray={VOLTA}
          strokeDashoffset={VOLTA * (1 - (buscando ? porcento : 100) / 100)}
        />
      </svg>
      {comProblema && <IconeAtencao dica={dica} className="no-anel" />}
    </span>
  );
}
