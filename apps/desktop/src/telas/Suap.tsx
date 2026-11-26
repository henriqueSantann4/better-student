import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSemestre } from "../contexto";
import { abrirNoSuap, lerServidorSuap, suapAutomaticoDisponivel } from "../suap";

/**
 * Atalhos para páginas do SUAP que são difíceis de achar no site. O app só
 * ABRE a página (na janela do SUAP, com o login do aluno); preencher, anexar
 * arquivos e enviar é sempre com o aluno, pelo próprio SUAP.
 * Caminhos tirados das páginas reais do SUAP do IFSP.
 */
const ATALHOS = [
  { id: "atividadeComplementar", caminho: "/edu/solicitar_atividade_complementar/" },
  { id: "minhasAvaliacoes", caminho: "/djtools/breadcrumbs_reset/ensino_minhasavalia%C3%A7%C3%B5es/edu/calendario_avaliacao/" },
  { id: "boletins", caminho: "/djtools/breadcrumbs_reset/ensino_boletins/edu/boletim_aluno/" },
  { id: "turmasVirtuais", caminho: "/djtools/breadcrumbs_reset/ensino_turmasvirtuais/edu/salas_virtuais/" },
  { id: "dadosAluno", caminho: "/djtools/breadcrumbs_reset/ensino_dadosdoaluno/edu/meus_dados_academicos/" },
] as const;

export function Suap() {
  const { t } = useTranslation();
  const { banco, disciplinas } = useSemestre();
  const [servidor, setServidor] = useState<string | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    lerServidorSuap(banco).then(setServidor).catch(() => setServidor(null));
  }, [banco]);

  const disponivel = suapAutomaticoDisponivel() && !!servidor;
  const abrir = (caminho: string) => {
    if (!servidor) return;
    setErro(null);
    abrirNoSuap(servidor, caminho).catch((e) => setErro(String(e)));
  };
  const turmas = disciplinas.filter((d) => d.suap?.diario);

  return (
    <>
      <header className="cabecalho">
        <h1>{t("suap.titulo")}</h1>
      </header>
      <p className="suave">{t("suap.explicacao")}</p>
      {!suapAutomaticoDisponivel() && <p className="pequeno texto-atencao">{t("suap.soNoApp")}</p>}
      {suapAutomaticoDisponivel() && servidor === null && <p className="pequeno texto-atencao">{t("suap.semServidor")}</p>}
      {erro && <p className="aviso">{erro}</p>}

      <section className="cartao">
        <h2>{t("suap.atalhos")}</h2>
        <ul className="lista">
          {ATALHOS.map((a) => (
            <li key={a.id} className="item">
              <div className="item-texto">
                <strong>{t(`suap.paginas.${a.id}.titulo`)}</strong>
                <span className="pequeno suave">{t(`suap.paginas.${a.id}.dica`)}</span>
              </div>
              <button type="button" className="botao" disabled={!disponivel} onClick={() => abrir(a.caminho)}>
                {t("suap.abrir")}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {turmas.length > 0 && (
        <section className="cartao">
          <h2>{t("suap.turmas")}</h2>
          <p className="pequeno suave">{t("suap.turmasDica")}</p>
          <ul className="lista">
            {turmas.map((d) => (
              <li key={d.id} className="item">
                <span className="bolinha" style={{ background: d.cor ?? undefined }} />
                <div className="item-texto">
                  <strong>{d.nome}</strong>
                </div>
                <button type="button" className="botao" disabled={!disponivel} onClick={() => abrir(`/edu/sala_virtual/${encodeURIComponent(d.suap!.diario!)}/`)}>
                  {t("suap.abrir")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
