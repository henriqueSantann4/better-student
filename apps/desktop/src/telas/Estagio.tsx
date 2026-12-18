import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  acaoDeRelatorio,
  modeloRelatorioEstagio,
  relatoriosPendentes,
  trechoPendente,
  type AbaEstagio,
  type CaixaEstagio,
  type CampoSuap,
  type EstagioSuap,
  type FormularioSuap,
  type PecaSuap,
  type TrechoSuap,
  type ValoresFormulario,
} from "@better-student/shared";
import { useApp } from "../contexto";
import { abrirNoNavegador } from "../moodle/api";
import { useSincronizacao } from "../sincronizacao";
import { abrirFormularioGenerico, enviarFormularioGenerico, fecharFormulario, lerServidorSuap } from "../suap";
import { ESTAGIO_DE_EXEMPLO as EXEMPLO, useEstagios } from "../estagios";
import { Escolha } from "./Escolha";
import { IconeAtencao, IconeBaixar } from "./IconeMenu";
import { FormularioSuapView } from "./FormularioSuap";


/**
 * Estágio: o que o SUAP mostra na página da prática profissional, com as
 * mesmas sub-abas de lá (Dados Gerais, Documentação, Visitas, Relatórios...).
 * O conteúdo de cada sub-aba vem em peças genéricas (campos, tabelas,
 * avisos), então tudo o que o SUAP mostra aparece aqui, mesmo o que o app não
 * conhece. O relatório do estagiário é enviado pelo próprio app.
 */
export function Estagio() {
  const { t } = useTranslation();
  const { atualizar } = useSincronizacao();
  const guardados = useEstagios();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [aba, setAba] = useState<string | null>(null);
  const [relatorio, setRelatorio] = useState<string | null>(null);

  if (guardados === undefined) return <p className="suave">{t("comum.carregando")}</p>;
  const estagios = guardados?.estagios ?? [];
  const estagio = estagios.find((e) => e.id === escolhido) ?? estagios[0];

  return (
    <>
      <header className="cabecalho">
        <h1>{t("estagio.titulo")}</h1>
        <span className="suave">{t("estagio.subtitulo")}</span>
      </header>
      {EXEMPLO && <p className="pequeno texto-atencao">{t("estagio.exemplo")}</p>}

      {!estagio ? (
        <section className="cartao">
          <h2>{guardados ? t("estagio.nenhum") : t("estagio.semDadosTitulo")}</h2>
          <p className="suave">{guardados ? t("estagio.nenhumDica") : t("estagio.semDados")}</p>
        </section>
      ) : relatorio ? (
        <Relatorio
          caminho={relatorio}
          aoVoltar={() => setRelatorio(null)}
          aoEnviado={() => {
            setRelatorio(null);
            void atualizar();
          }}
        />
      ) : (
        <>
          {estagios.length > 1 && (
            <label className="estagio-escolha">
              {t("estagio.qual")}
              <Escolha valor={estagio.id} aoMudar={(id) => { setEscolhido(id); setAba(null); }} opcoes={estagios.map((e) => ({ valor: e.id, texto: e.titulo }))} />
            </label>
          )}
          <PaginaEstagio estagio={estagio} aba={aba} aoMudarAba={setAba} aoRelatorio={setRelatorio} />
        </>
      )}
    </>
  );
}

function PaginaEstagio({
  estagio,
  aba,
  aoMudarAba,
  aoRelatorio,
}: {
  estagio: EstagioSuap;
  aba: string | null;
  aoMudarAba: (aba: string) => void;
  aoRelatorio: (caminho: string) => void;
}) {
  const { t } = useTranslation();
  // O cabeçalho do SUAP (situação, estagiário, curso, concedente, orientador)
  // vai para o começo de Dados Gerais, em vez de um quadro acima das abas
  // (pedido do Antonio): a tela começa direto pelas abas, como no SUAP.
  const resumo: CaixaEstagio | null = estagio.cabecalho.length
    ? { titulo: t("estagio.resumo"), pecas: [{ tipo: "campos", campos: estagio.cabecalho }] }
    : null;
  const geral = estagio.abas.find((a) => a.chave === "informacoes") ?? estagio.abas[0];
  const abas: AbaEstagio[] = resumo
    ? geral
      ? estagio.abas.map((a) => (a === geral ? { ...a, caixas: [resumo, ...a.caixas] } : a))
      : [{ chave: "informacoes", titulo: t("estagio.dadosGerais"), caixas: [resumo] }]
    : estagio.abas;
  // Abre na sub-aba dos relatórios, se houver (é onde o aluno tem o que fazer); senão, na primeira.
  const atual = abas.find((a) => a.chave === aba) ?? abas.find((a) => a.chave === "relatorios") ?? abas[0];
  const pendentes = relatoriosPendentes([estagio]);
  const acao = acaoDeRelatorio(estagio);
  const dica = `${t("estagio.pendente.titulo")} ${t("estagio.pendente.porque")}`;

  return (
    <>
      {pendentes.length > 0 && (
        <section className="estagio-pendente" role="alert">
          <IconeAtencao dica={dica} className="grande" />
          <div>
            <strong>{t("estagio.pendente.titulo")}</strong>
            <p>{t("estagio.pendente.porque")}</p>
            <ul>
              {pendentes.map((p) => (
                <li key={p.periodo}>{p.periodo}</li>
              ))}
            </ul>
          </div>
          <div className="acoes">
            <BaixarModelo />
            {acao && (
              <button type="button" className="botao primario" onClick={() => aoRelatorio(acao.caminho)}>
                {acao.texto}
              </button>
            )}
          </div>
        </section>
      )}
      {abas.length > 0 && (
        <nav className="abas-config estagio-abas" role="tablist" aria-label={estagio.titulo}>
          {abas.map((a) => (
            <button
              key={a.chave}
              type="button"
              role="tab"
              aria-selected={a === atual}
              className={a === atual ? "ativo" : ""}
              onClick={() => aoMudarAba(a.chave)}
            >
              {a.titulo}
              {a.chave === "relatorios" && pendentes.length > 0 && <IconeAtencao dica={dica} className="na-aba" />}
            </button>
          ))}
        </nav>
      )}

      {atual && (
        <div role="tabpanel" aria-label={atual.titulo}>
          {atual.caixas.length === 0 ? (
            <section className="cartao">
              <p className="suave">{t("estagio.abaVazia")}</p>
            </section>
          ) : (
            atual.caixas.map((caixa, i) => (
              <section key={i} className="cartao">
                {caixa.titulo && <h2>{caixa.titulo}</h2>}
                {caixa.pecas.map((peca, j) => (
                  <Peca key={j} peca={peca} aoRelatorio={aoRelatorio} />
                ))}
              </section>
            ))
          )}
        </div>
      )}
    </>
  );
}

/** Abre um caminho do SUAP no navegador do aluno (precisa estar logado lá). */
async function abrirNoSuap(caminho: string, banco: Parameters<typeof lerServidorSuap>[0]) {
  const servidor = await lerServidorSuap(banco);
  if (servidor) await abrirNoNavegador(new URL(caminho, servidor).toString());
}

function Trecho({ trecho }: { trecho: TrechoSuap }) {
  const { t } = useTranslation();
  const { banco } = useApp();
  return (
    <span className="estagio-trecho">
      {trecho.caminho ? (
        <button type="button" className="link" title={t("estagio.abrirNoSuap")} onClick={() => void abrirNoSuap(trecho.caminho!, banco)}>
          {trecho.texto || t("estagio.abrirNoSuap")}
        </button>
      ) : (
        trecho.texto && <span>{trecho.texto}</span>
      )}
      {trechoPendente(trecho) && <IconeAtencao dica={`${t("estagio.pendente.titulo")} ${t("estagio.pendente.porque")}`} />}
      {trecho.etiquetas?.map((e) => (
        <span key={e.texto} className={`etiqueta-suap ${e.nivel}`}>
          {e.texto}
        </span>
      ))}
    </span>
  );
}

function Campos({ campos }: { campos: CampoSuap[] }) {
  return (
    <dl className="estagio-campos">
      {campos.map((c, i) => (
        <div key={`${c.rotulo}${i}`}>
          <dt className="suave pequeno">{c.rotulo}</dt>
          <dd>
            {c.valor.length === 0 ? (
              <span className="suave">-</span>
            ) : c.valor.length === 1 ? (
              <Trecho trecho={c.valor[0]!} />
            ) : (
              <ul className="estagio-lista">
                {c.valor.map((v, j) => (
                  <li key={j}>
                    <Trecho trecho={v} />
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Peca({ peca, aoRelatorio }: { peca: PecaSuap; aoRelatorio: (caminho: string) => void }) {
  const { banco } = useApp();
  switch (peca.tipo) {
    case "campos":
      return <Campos campos={peca.campos} />;
    case "aviso":
      return <p className={`aviso-suap ${peca.nivel}`}>{peca.texto}</p>;
    case "texto":
      return <p>{peca.texto}</p>;
    case "lista":
      return (
        <ul className="estagio-lista">
          {peca.itens.map((item, i) => (
            <li key={i}>
              <Trecho trecho={item} />
            </li>
          ))}
        </ul>
      );
    case "tabela":
      return (
        <div className="tabela-rolagem">
          <table className="tabela">
            {peca.colunas.length > 0 && (
              <thead>
                <tr>
                  {peca.colunas.map((c, i) => (
                    <th key={i}>{c}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {peca.linhas.map((linha, i) => (
                <tr key={i}>
                  {linha.map((celula, j) => (
                    <td key={j}>
                      <Trecho trecho={celula} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "acoes":
      return (
        <div className="acoes estagio-acoes">
          {peca.acoes.map((a) => (
            <button
              key={a.caminho}
              type="button"
              className="botao"
              // O relatório é preenchido no app; as outras ações abrem no SUAP.
              onClick={() => (/\/submeter_relatorio_semestral\//.test(a.caminho) ? aoRelatorio(a.caminho) : void abrirNoSuap(a.caminho, banco))}
            >
              {a.texto}
            </button>
          ))}
        </div>
      );
  }
}

/**
 * Baixa o modelo do relatório pelo navegador, direto do site da faculdade: o
 * endereço vem do perfil da instituição, e assim o arquivo é sempre o atual.
 * Sem modelo conhecido para o campus, o botão não aparece.
 */
function BaixarModelo() {
  const { t } = useTranslation();
  const { instituicao } = useApp();
  const endereco = instituicao ? modeloRelatorioEstagio(instituicao.perfil, instituicao.campus) : null;
  if (!endereco) return null;
  return (
    <button type="button" className="botao baixar" title={t("estagio.modeloDica")} onClick={() => void abrirNoNavegador(endereco)}>
      <IconeBaixar />
      {t("estagio.modelo")}
    </button>
  );
}

/** Formulário "Registrar Relatório", lido do SUAP na hora e enviado pelo app. */
function Relatorio({ caminho, aoVoltar, aoEnviado }: { caminho: string; aoVoltar: () => void; aoEnviado: () => void }) {
  const { t } = useTranslation();
  const { banco } = useApp();
  const { entrarNoSuap } = useSincronizacao();
  const [formulario, setFormulario] = useState<FormularioSuap | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    let aberto = false;
    const cancelar = new AbortController();
    setFalha(null);
    setFormulario(null);
    void (async () => {
      if (EXEMPLO) {
        const m = await import("../exemplosEstagio");
        if (vivo) setFormulario(m.formularioDeExemplo());
        return;
      }
      const servidor = await lerServidorSuap(banco);
      if (!servidor) return vivo && setFalha(t("estagio.formulario.semSuap"));
      // Saiu antes de abrir. No desenvolvimento, o StrictMode monta a tela duas
      // vezes: sem isto, a primeira abria a janela e a segunda a achava ocupada.
      if (!vivo) return;
      const r = await abrirFormularioGenerico(servidor, caminho, cancelar.signal).catch((e: unknown) => ({ falha: String(e instanceof Error ? e.message : e) }));
      if (!vivo) return;
      if ("falha" in r) setFalha(r.falha);
      else {
        aberto = true;
        setFormulario(r);
      }
    })();
    return () => {
      vivo = false;
      cancelar.abort();
      // Só fecha a janela que é deste formulário, não a de uma atualização em andamento.
      if (aberto) void fecharFormulario().catch(() => undefined);
    };
  }, [banco, caminho, t, tentativa]);

  const enviar = async (valores: ValoresFormulario) => {
    if (EXEMPLO) return { ok: false, mensagens: [t("estagio.formulario.exemploSemEnvio")] };
    const r = await enviarFormularioGenerico(valores);
    // Aceito: libera a janela para a atualização que vem em seguida.
    if (r.ok) await fecharFormulario().catch(() => undefined);
    return r;
  };

  return (
    <>
      <div className="acoes estagio-voltar">
        <button type="button" className="botao" onClick={aoVoltar}>
          {t("estagio.formulario.voltar")}
        </button>
        <BaixarModelo />
      </div>
      {falha ? (
        <section className="cartao">
          <h2>{t("estagio.formulario.naoAbriu")}</h2>
          <p className="suave">
            {falha === "login"
              ? t("estagio.formulario.entrar")
              : falha === "sem_formulario" || falha === "sem_permissao"
                ? t(`estagio.formulario.${falha}`)
                : t("estagio.formulario.erro", { motivo: falha })}
          </p>
          <div className="acoes">
            {falha === "login" && (
              <button type="button" className="botao primario" onClick={() => void entrarNoSuap()}>
                {t("atualizar.entrarSuap")}
              </button>
            )}
            <button type="button" className="botao" onClick={() => setTentativa((n) => n + 1)}>
              {t("atualizar.tentarDeNovo")}
            </button>
            {falha !== "login" && (
              <button type="button" className="botao" onClick={() => void abrirNoSuap(caminho, banco)}>
                {t("estagio.abrirNoSuap")}
              </button>
            )}
          </div>
          <p className="pequeno suave">{t("estagio.formulario.dicaNavegador")}</p>
        </section>
      ) : !formulario ? (
        <section className="cartao">
          <p className="suave">{t("estagio.formulario.abrindo")}</p>
        </section>
      ) : (
        <FormularioSuapView formulario={formulario} aoEnviar={enviar} aoTerminar={aoEnviado} />
      )}
    </>
  );
}
