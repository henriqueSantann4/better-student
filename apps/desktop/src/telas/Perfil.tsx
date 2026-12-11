import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { isTauri } from "@tauri-apps/api/core";
import {
  configuracao,
  lerAtividadesGuardadas,
  lerFormaturaGuardada,
  lerPerfilGuardado,
  lerRendimentoGuardado,
  montarCaminho,
  semestreDepois,
  type AtividadesComplementares,
  type FormaturaSuap,
  type PerfilSuap,
  type RendimentoSuap,
} from "@better-student/shared";
import { useApp } from "../contexto";
import { formatarNota } from "../formatos";
import { useIrPara } from "../navegacao";
import { useSincronizacao } from "../sincronizacao";
import { Barra, percentual } from "./Formatura";

const EXEMPLO = !isTauri() && import.meta.env.DEV;

const horas = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;

interface DadosPerfil {
  perfil: PerfilSuap | null;
  rendimento: RendimentoSuap | null;
  formatura: FormaturaSuap | null;
  atividades: AtividadesComplementares | null;
  email: string | null;
}

/** Lê tudo o que o Perfil mostra (já guardado pelas atualizações; nada vem da internet aqui). */
export function usePerfil(): DadosPerfil | null {
  const { banco } = useApp();
  const { versao } = useSincronizacao();
  const [dados, setDados] = useState<DadosPerfil | null>(null);
  useEffect(() => {
    let vivo = true;
    const nada = () => null;
    Promise.all([
      EXEMPLO ? import("../exemplosPerfil").then((m) => m.perfilDeExemplo()) : lerPerfilGuardado(banco).catch(nada),
      lerRendimentoGuardado(banco).catch(nada),
      EXEMPLO ? import("../exemplosFormatura").then((m) => m.formaturaDeExemplo()) : lerFormaturaGuardada(banco).catch(nada),
      lerAtividadesGuardadas(banco).then((a) => a?.dados ?? null).catch(nada),
      configuracao.ler<string>(banco, "emailInstitucional").catch(nada),
    ])
      .then(([perfil, rendimento, formatura, atividades, email]) => {
        if (vivo) setDados({ perfil, rendimento, formatura, atividades, email });
      })
      .catch(console.error);
    return () => {
      vivo = false;
    };
  }, [banco, versao]);
  return dados;
}

/** Iniciais do primeiro e do último nome ("Maria da Silva" → "MS"). */
export function iniciais(nome: string | null | undefined): string {
  const partes = (nome ?? "").split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÀ-Ú]/.test(p));
  if (partes.length === 0) return "";
  const ultima = partes.length > 1 ? partes[partes.length - 1]! : "";
  return (partes[0]!.charAt(0) + ultima.charAt(0)).toUpperCase();
}

/** "Maria da Silva Teste" → "Maria Teste": cabe no rodapé do menu. */
export function nomeCurto(nome: string): string {
  const partes = nome.split(/\s+/);
  return partes.length > 2 ? `${partes[0]} ${partes[partes.length - 1]}` : nome;
}

/**
 * Perfil: quem é o aluno no curso e onde ele está nele. Junta o que as
 * atualizações já guardaram (perfil, I.R.A., formatura, horas complementares)
 * com a faculdade escolhida. Sem foto (decisão do Antonio) e sem dados
 * pessoais como CPF: o app nem busca.
 */
export function Perfil() {
  const { t } = useTranslation();
  const { dados, instituicao } = useApp();
  const irPara = useIrPara();
  const info = usePerfil();

  const caminho = useMemo(
    () => (info?.formatura?.historico?.length ? montarCaminho(info.formatura.historico, info.formatura.matriz) : null),
    [info],
  );

  if (!info) return <p className="suave">{t("comum.carregando")}</p>;
  const { perfil, rendimento, formatura, atividades, email } = info;
  const semestreAtual = dados?.semestre.nome ?? null;
  const faltando = caminho?.semestresFaltando ?? null;
  const previsao = faltando !== null && semestreAtual ? semestreDepois(semestreAtual, faltando) : null;
  const requisitos = formatura?.requisitos ?? null;
  const faculdade = instituicao
    ? `${instituicao.perfil.sigla}${instituicao.campus ? ` · ${instituicao.campus.nome}` : ""}`
    : null;

  return (
    <>
      <header className="cabecalho perfil-cabecalho">
        <span className="perfil-avatar grande" aria-hidden="true">
          {iniciais(perfil?.nome) || <IconePessoa />}
        </span>
        <div>
          <h1>{perfil?.nome ?? t("perfil.titulo")}</h1>
          <span className="suave">
            {[perfil?.matricula, perfil?.curso].filter(Boolean).join(" · ") || t("perfil.semDadosCurto")}
          </span>
        </div>
      </header>
      {EXEMPLO && <p className="pequeno texto-atencao">{t("perfil.exemplo")}</p>}
      {!perfil && (
        <p className="aviso">{t("perfil.semDados")}</p>
      )}

      <section className="cartao">
        <h2>{t("perfil.matricula")}</h2>
        <dl className="perfil-campos">
          <Campo rotulo={t("perfil.campos.situacao")} valor={perfil?.situacao} />
          <Campo rotulo={t("perfil.campos.faculdade")} valor={faculdade} />
          <Campo rotulo={t("perfil.campos.curso")} valor={perfil?.curso} />
          <Campo rotulo={t("perfil.campos.turno")} valor={perfil?.turno} />
          <Campo rotulo={t("perfil.campos.ingresso")} valor={perfil?.ingresso} />
          <Campo rotulo={t("perfil.campos.formaIngresso")} valor={perfil?.formaIngresso} />
          <Campo rotulo={t("perfil.campos.email")} valor={email} />
        </dl>
      </section>

      <section className="cartao">
        <h2>{t("perfil.andamento")}</h2>
        <dl className="perfil-campos">
          <Campo rotulo={t("perfil.campos.semestre")} valor={semestreAtual} />
          <Campo
            rotulo={t("perfil.campos.periodo")}
            valor={
              perfil?.periodo
                ? perfil.totalPeriodos
                  ? t("perfil.periodoDe", { periodo: perfil.periodo, total: perfil.totalPeriodos })
                  : t("perfil.periodoSo", { periodo: perfil.periodo })
                : null
            }
          />
          <Campo rotulo={t("perfil.campos.ira")} valor={rendimento?.geral != null ? formatarNota(rendimento.geral) : null} />
          <Campo
            rotulo={t("perfil.campos.materias")}
            valor={
              caminho
                ? t("perfil.materiasDe", {
                    feitas: caminho.obrigatorias.cumpridas,
                    total: caminho.obrigatorias.total,
                    cursando: caminho.obrigatorias.cursando,
                  })
                : null
            }
          />
          <Campo
            rotulo={t("perfil.campos.previsao")}
            valor={
              faltando === 0
                ? t("formatura.esteSemestre")
                : previsao ?? (perfil?.previsaoConclusao ? String(perfil.previsaoConclusao) : null)
            }
            dica={perfil?.previsaoConclusao ? t("perfil.previsaoSuap", { ano: perfil.previsaoConclusao }) : undefined}
          />
        </dl>
        {requisitos?.total?.prevista != null && (
          <div className="perfil-progresso">
            <span>
              {t("perfil.progresso")} <strong>{percentual(requisitos.percentual, requisitos.total)}</strong>
            </span>
            <Barra cumprida={requisitos.total.cumprida ?? 0} prevista={requisitos.total.prevista} />
            <span className="suave pequeno">
              {t("formatura.horasDe", { feito: horas(requisitos.total.cumprida ?? 0), total: horas(requisitos.total.prevista) })}
            </span>
          </div>
        )}
        {atividades?.prevista != null && (
          <div className="perfil-progresso">
            <span>
              {t("perfil.complementares")} <strong>{horas(atividades.cumprida ?? 0)}</strong>
            </span>
            <Barra cumprida={atividades.cumprida ?? 0} prevista={atividades.prevista} />
            <span className="suave pequeno">
              {t("formatura.horasDe", { feito: horas(atividades.cumprida ?? 0), total: horas(atividades.prevista) })}
            </span>
          </div>
        )}
        <div className="acoes">
          <button type="button" className="botao" onClick={() => irPara("formatura")}>
            {t("perfil.verFormatura")}
          </button>
          <button type="button" className="botao" onClick={() => irPara("configuracoes")}>
            {t("perfil.contas")}
          </button>
        </div>
      </section>
    </>
  );
}

function Campo({ rotulo, valor, dica }: { rotulo: string; valor: string | null | undefined; dica?: string }) {
  return (
    <div>
      <dt className="suave pequeno">{rotulo}</dt>
      <dd title={dica}>{valor || <span className="suave">-</span>}</dd>
    </div>
  );
}

export function IconePessoa() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
