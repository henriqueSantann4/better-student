import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "../contexto";
import { useSincronizacao } from "../sincronizacao";
import {
  abrirFormularioAtividade,
  enviarAtividade,
  fecharFormulario,
  lerServidorSuap,
  suapAutomaticoDisponivel,
  type FormularioAtividade,
} from "../suap";

/** O SUAP aceita anexo de até 5 MB, em pdf, png ou jpg. */
const TAMANHO_MAXIMO = 5 * 1024 * 1024;
const TIPOS_ANEXO = ".pdf,.png,.jpg,.jpeg";

type Estado =
  | { fase: "esperando" }
  | { fase: "carregando" }
  | { fase: "login" }
  | { fase: "erro"; mensagem: string }
  | { fase: "pronto"; opcoes: FormularioAtividade }
  | { fase: "enviado"; mensagens: string[] };

/** "2026-08-05" → "05/08/2026" (o formato do SUAP). */
const dataSuap = (iso: string) => iso.split("-").reverse().join("/");

function lerBase64(arquivo: File): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result).replace(/^data:[^,]*,/, ""));
    leitor.onerror = () => rejeitar(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

/** Só no modo navegador de desenvolvimento: opções inventadas, para ver a tela. */
const OPCOES_EXEMPLO: FormularioAtividade = {
  anos: [{ valor: "1", texto: "2026" }, { valor: "2", texto: "2025" }],
  periodos: ["1", "2"].map((p) => ({ valor: p, texto: p })),
  vinculacoes: [{ valor: "1", texto: "Curricular" }, { valor: "0", texto: "Não curricular" }],
  tipos: [{ valor: "1", texto: "Participação em evento (exemplo)" }, { valor: "2", texto: "Curso de extensão (exemplo)" }],
  ajudaAnexo: "Tipos de arquivos aceitados: pdf, png ou jpg. Tamanho Máximo: 5Mb",
};

/**
 * Enviar atividade complementar pelo próprio app. O formulário é do app, com
 * TODOS os campos para o aluno preencher (nada vem preenchido). As opções
 * (anos, períodos, tipos) são as do SUAP, lidas de uma janela escondida do
 * SUAP com o login do aluno; ao enviar, o app passa o que ele escreveu para
 * o formulário do SUAP, que salva. A resposta do SUAP aparece aqui.
 */
export function Suap() {
  const { t } = useTranslation();
  const { banco } = useApp();
  const { buscando, entrarNoSuap, fontes } = useSincronizacao();
  // O aluno clicou em "Entrar no SUAP": quando a entrada terminar, o formulário abre sozinho.
  const [aguardandoEntrada, setAguardandoEntrada] = useState(false);
  const [estado, setEstado] = useState<Estado>({ fase: "esperando" });
  const noApp = suapAutomaticoDisponivel();
  // Um pedido por vez (o React, em desenvolvimento, roda os efeitos duas vezes).
  const abrindo = useRef(false);

  const abrir = useCallback(async () => {
    if (abrindo.current) return;
    abrindo.current = true;
    try {
      await abrirAgora();
    } finally {
      abrindo.current = false;
    }
  }, [banco, noApp, t]); // eslint-disable-line react-hooks/exhaustive-deps

  async function abrirAgora() {
    if (!noApp) {
      if (import.meta.env.DEV) setEstado({ fase: "pronto", opcoes: OPCOES_EXEMPLO });
      else setEstado({ fase: "erro", mensagem: t("suap.soNoApp") });
      return;
    }
    const servidor = await lerServidorSuap(banco);
    if (!servidor) return setEstado({ fase: "erro", mensagem: t("suap.semServidor") });
    setEstado({ fase: "carregando" });
    try {
      // A janela recém-criada às vezes ainda não tem a sessão pronta: tenta mais uma vez antes de pedir login.
      let r = await abrirFormularioAtividade(servidor);
      if ("falha" in r) {
        await new Promise((resolver) => window.setTimeout(resolver, 1500));
        r = await abrirFormularioAtividade(servidor);
      }
      if (!("falha" in r)) setEstado({ fase: "pronto", opcoes: r });
      else if (r.falha === "login") setEstado({ fase: "login" });
      else setEstado({ fase: "erro", mensagem: t("suap.paginaInesperada", { motivo: r.falha }) });
    } catch (e) {
      setEstado({ fase: "erro", mensagem: String(e) });
    }
  }

  // Espera a atualização do SUAP terminar (as duas usam a mesma janela) e abre.
  useEffect(() => {
    if (estado.fase === "esperando" && !buscando) void abrir();
  }, [estado.fase, buscando, abrir]);

  // Depois de entrar no SUAP pela janela visível, abre o formulário sem precisar de "Tentar de novo".
  // Só conta a entrada que começou depois do clique: o SUAP passa por "buscando" e volta a "ok".
  const viuBuscando = useRef(false);
  useEffect(() => {
    if (!aguardandoEntrada) return;
    if (fontes.suap.estado === "buscando") viuBuscando.current = true;
    else if (fontes.suap.estado === "ok" && viuBuscando.current) {
      viuBuscando.current = false;
      setAguardandoEntrada(false);
      setEstado({ fase: "esperando" });
    }
  }, [aguardandoEntrada, fontes.suap.estado]);

  // Ao sair da aba, fecha o formulário escondido.
  useEffect(() => () => void fecharFormulario().catch(() => undefined), []);

  return (
    <>
      <header className="cabecalho">
        <h1>{t("suap.titulo")}</h1>
      </header>
      <section className="cartao formulario-suap">
        <h2>{t("suap.atividade.titulo")}</h2>
        <p className="pequeno suave">{t("suap.atividade.explicacao")}</p>
        {!noApp && import.meta.env.DEV && <p className="pequeno texto-atencao">{t("suap.exemplo")}</p>}

        {(estado.fase === "esperando" || estado.fase === "carregando") && (
          <p className="suave">{buscando ? t("suap.esperandoAtualizacao") : t("suap.carregando")}</p>
        )}
        {estado.fase === "login" && aguardandoEntrada && <p className="pequeno suave">{t("suap.aguardandoEntrada")}</p>}
        {estado.fase === "login" && (
          <div className="acoes">
            <p className="texto-atencao">{t("suap.precisaEntrar")}</p>
            <button
              type="button"
              className="botao primario"
              onClick={() => {
                viuBuscando.current = false;
                setAguardandoEntrada(true);
                void entrarNoSuap();
              }}
            >
              {t("atualizar.entrarSuap")}
            </button>
            <button type="button" className="botao" onClick={() => setEstado({ fase: "esperando" })}>
              {t("suap.tentarDeNovo")}
            </button>
          </div>
        )}
        {estado.fase === "erro" && (
          <div className="acoes">
            <p className="aviso">{estado.mensagem}</p>
            {noApp && (
              <button type="button" className="botao" onClick={() => setEstado({ fase: "esperando" })}>
                {t("suap.tentarDeNovo")}
              </button>
            )}
          </div>
        )}
        {estado.fase === "enviado" && (
          <>
            <p className="sucesso">{t("suap.atividade.enviada")}</p>
            {estado.mensagens.map((m) => (
              <p key={m} className="pequeno suave">
                {m}
              </p>
            ))}
            <button type="button" className="botao" onClick={() => setEstado({ fase: "esperando" })}>
              {t("suap.atividade.outra")}
            </button>
          </>
        )}
        {estado.fase === "pronto" && (
          <FormularioAtividadeComplementar
            opcoes={estado.opcoes}
            podeEnviar={noApp}
            aoEnviado={(mensagens) => setEstado({ fase: "enviado", mensagens })}
          />
        )}
      </section>
    </>
  );
}

function FormularioAtividadeComplementar({
  opcoes,
  podeEnviar,
  aoEnviado,
}: {
  opcoes: FormularioAtividade;
  podeEnviar: boolean;
  aoEnviado: (mensagens: string[]) => void;
}) {
  const { t } = useTranslation();
  // Tudo começa vazio: quem preenche é o aluno.
  const [ano, setAno] = useState("");
  const [periodo, setPeriodo] = useState("");
  const [vinculacao, setVinculacao] = useState("");
  const [tipo, setTipo] = useState("");
  const [atividade, setAtividade] = useState("");
  const [cargaHoraria, setCargaHoraria] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [informacoes, setInformacoes] = useState("");
  const [anexo, setAnexo] = useState<File | null>(null);
  const [problemas, setProblemas] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);

  function conferir(): string[] {
    const faltando: string[] = [];
    const obrigatorio = (valor: string, campo: string) => !valor.trim() && faltando.push(t("suap.atividade.obrigatorio", { campo: t(`suap.atividade.campos.${campo}`) }));
    obrigatorio(ano, "ano");
    obrigatorio(periodo, "periodo");
    obrigatorio(vinculacao, "vinculacao");
    obrigatorio(tipo, "tipo");
    obrigatorio(atividade, "atividade");
    obrigatorio(cargaHoraria, "cargaHoraria");
    obrigatorio(inicio, "inicio");
    obrigatorio(fim, "fim");
    if (!anexo) faltando.push(t("suap.atividade.obrigatorio", { campo: t("suap.atividade.campos.anexo") }));
    if (inicio && fim && fim < inicio) faltando.push(t("suap.atividade.datasInvertidas"));
    if (anexo && anexo.size > TAMANHO_MAXIMO) faltando.push(t("suap.atividade.anexoGrande"));
    return faltando;
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const faltando = conferir();
    setProblemas(faltando);
    if (faltando.length > 0 || !anexo || !podeEnviar) return;
    setEnviando(true);
    try {
      const resposta = await enviarAtividade({
        ano,
        anoTexto: opcoes.anos.find((a) => a.valor === ano)?.texto ?? ano,
        periodo,
        vinculacao,
        tipo,
        atividade: atividade.trim(),
        cargaHoraria,
        dataInicio: dataSuap(inicio),
        dataFim: dataSuap(fim),
        informacoes: informacoes.trim(),
        anexo: { nome: anexo.name, tipo: anexo.type || "application/octet-stream", base64: await lerBase64(anexo) },
      });
      if (resposta.ok) aoEnviado(resposta.mensagens);
      else setProblemas(resposta.mensagens);
    } catch (erro) {
      setProblemas([String(erro)]);
    } finally {
      setEnviando(false);
    }
  }

  const selecionar = (valor: string, mudar: (v: string) => void, lista: { valor: string; texto: string }[]) => (
    <select value={valor} onChange={(e) => mudar(e.target.value)}>
      <option value="">{t("suap.atividade.escolha")}</option>
      {lista.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.texto}
        </option>
      ))}
    </select>
  );

  return (
    <form className="formulario" onSubmit={enviar}>
      <div className="linha">
        <label>
          {t("suap.atividade.campos.ano")}
          {selecionar(ano, setAno, opcoes.anos)}
        </label>
        <label>
          {t("suap.atividade.campos.periodo")}
          {selecionar(periodo, setPeriodo, opcoes.periodos)}
        </label>
      </div>
      {opcoes.anos.length === 0 && (
        <p className="aviso">{t("suap.atividade.semAnos", { motivo: opcoes.anosErro || "?" })}</p>
      )}
      <fieldset className="grupo-radio">
        <legend>{t("suap.atividade.campos.vinculacao")}</legend>
        {/* Escolher errado faz as horas não contarem para o curso: o aviso vem antes das opções. */}
        <p className="destaque-vinculacao">{t("suap.atividade.vinculacaoDica")}</p>
        {opcoes.vinculacoes.map((v) => (
          <label key={v.valor} className="linha-marcar">
            <input type="radio" name="vinculacao" value={v.valor} checked={vinculacao === v.valor} onChange={() => setVinculacao(v.valor)} />
            {v.texto}
          </label>
        ))}
      </fieldset>
      <label>
        {t("suap.atividade.campos.tipo")}
        {selecionar(tipo, setTipo, opcoes.tipos)}
      </label>
      <label>
        {t("suap.atividade.campos.atividade")}
        <input value={atividade} maxLength={100} onChange={(e) => setAtividade(e.target.value)} />
        <span className="pequeno suave">{t("suap.atividade.atividadeDica")}</span>
      </label>
      <div className="linha">
        <label>
          {t("suap.atividade.campos.cargaHoraria")}
          <input type="number" min={1} inputMode="numeric" value={cargaHoraria} onChange={(e) => setCargaHoraria(e.target.value)} />
        </label>
        <label>
          {t("suap.atividade.campos.inicio")}
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label>
          {t("suap.atividade.campos.fim")}
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
      </div>
      <label>
        <span>
          {t("suap.atividade.campos.informacoes")} <span className="suave">({t("comum.opcional")})</span>
        </span>
        <textarea rows={4} value={informacoes} onChange={(e) => setInformacoes(e.target.value)} />
      </label>
      <label>
        {t("suap.atividade.campos.anexo")}
        <input type="file" accept={TIPOS_ANEXO} onChange={(e) => setAnexo(e.target.files?.[0] ?? null)} />
        <span className="pequeno suave">{opcoes.ajudaAnexo || t("suap.atividade.anexoDica")}</span>
      </label>

      {problemas.length > 0 && (
        <ul className="aviso lista-problemas">
          {problemas.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className="acoes">
        <button type="submit" className="botao primario" disabled={enviando || !podeEnviar}>
          {enviando ? t("suap.atividade.enviando") : t("suap.atividade.enviar")}
        </button>
      </div>
    </form>
  );
}
