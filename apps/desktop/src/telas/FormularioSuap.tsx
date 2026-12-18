import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  camposFaltando,
  formatarDataDigitada,
  valoresIniciais,
  type CampoFormulario,
  type FormularioSuap,
  type ValorCampo,
  type ValoresFormulario,
} from "@better-student/shared";
import { CaixaMarcar } from "./CaixaMarcar";
import { Escolha } from "./Escolha";
import { lerBase64 } from "./Suap";

/** O SUAP aceita anexos de até 5 MB (o mesmo limite da atividade complementar). */
const TAMANHO_MAXIMO_ANEXO = 5 * 1024 * 1024;

type Resultado = { ok: boolean; mensagens: string[] };

/**
 * Formulário do SUAP desenhado pelo app a partir dos campos que a janela
 * escondida leu (ver `shared/importacao/formularioSuap`). O aluno preenche
 * tudo aqui; ao enviar, os valores voltam para a janela do SUAP, que preenche
 * o formulário de lá e salva. O app confere só os obrigatórios: o resto quem
 * diz é o SUAP, e os erros dele aparecem aqui.
 */
export function FormularioSuapView({
  formulario,
  aoEnviar,
  aoTerminar,
}: {
  formulario: FormularioSuap;
  aoEnviar: (valores: ValoresFormulario) => Promise<Resultado>;
  /** Depois de aceito (para atualizar e voltar). */
  aoTerminar: () => void;
}) {
  const { t } = useTranslation();
  const [valores, setValores] = useState<ValoresFormulario>(() => valoresIniciais(formulario));
  const [faltando, setFaltando] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erroAnexo, setErroAnexo] = useState<string | null>(null);

  const mudar = (nome: string, valor: ValorCampo) => setValores((v) => ({ ...v, [nome]: valor }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const falta = camposFaltando(formulario, valores);
    setFaltando(falta);
    if (falta.length) return;
    setEnviando(true);
    setResultado(null);
    try {
      setResultado(await aoEnviar(valores));
    } catch (erro) {
      setResultado({ ok: false, mensagens: [String(erro instanceof Error ? erro.message : erro)] });
    } finally {
      setEnviando(false);
    }
  }

  if (resultado?.ok) {
    return (
      <section className="cartao">
        <h2>{t("estagio.formulario.aceito")}</h2>
        {resultado.mensagens.map((m) => (
          <p key={m}>{m}</p>
        ))}
        <p className="suave">{t("estagio.formulario.aceitoDica")}</p>
        <div className="acoes">
          <button type="button" className="botao primario" onClick={aoTerminar}>
            {t("estagio.formulario.voltar")}
          </button>
        </div>
      </section>
    );
  }

  return (
    <form className="cartao formulario-generico" onSubmit={(e) => void enviar(e)} noValidate>
      <h2>{formulario.titulo}</h2>
      {formulario.campos.some((c) => c.tipo !== "secao" && c.obrigatorio) && (
        <p className="pequeno suave formulario-largo">
          <span className="texto-perigo">*</span> {t("estagio.formulario.obrigatorios")}
        </p>
      )}
      {formulario.avisos.map((a) => (
        <p key={a} className="aviso-suap atencao">
          {a}
        </p>
      ))}
      {formulario.campos.map((c, i) => (
        <Campo
          key={c.tipo === "secao" ? `secao${i}` : c.nome}
          campo={c}
          valor={c.tipo === "secao" ? null : (valores[c.nome] ?? null)}
          faltando={c.tipo !== "secao" && faltando.includes(c.rotulo)}
          aoMudar={mudar}
          aoErroAnexo={setErroAnexo}
        />
      ))}
      {erroAnexo && <p className="texto-perigo">{erroAnexo}</p>}
      {faltando.length > 0 && (
        <p className="texto-perigo" role="alert">
          {t("estagio.formulario.faltando", { campos: faltando.join(", ") })}
        </p>
      )}
      {resultado && !resultado.ok && (
        <div className="aviso-suap perigo" role="alert">
          <strong>{t("estagio.formulario.recusado")}</strong>
          <ul>
            {resultado.mensagens.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="acoes">
        <button type="submit" className="botao primario" disabled={enviando}>
          {enviando ? t("estagio.formulario.enviando") : t("estagio.formulario.enviar")}
        </button>
      </div>
    </form>
  );
}

function Campo({
  campo: c,
  valor,
  faltando,
  aoMudar,
  aoErroAnexo,
}: {
  campo: CampoFormulario;
  valor: ValorCampo;
  faltando: boolean;
  aoMudar: (nome: string, valor: ValorCampo) => void;
  aoErroAnexo: (erro: string | null) => void;
}) {
  const { t } = useTranslation();
  if (c.tipo === "secao") {
    return (
      <div className="formulario-secao formulario-largo">
        <h3>{c.titulo}</h3>
        {c.texto && <p className="suave">{c.texto}</p>}
      </div>
    );
  }
  const rotulo = (
    <span className="formulario-rotulo">
      {c.rotulo}
      {c.obrigatorio && <span className="texto-perigo"> *</span>}
    </span>
  );
  const ajuda = c.ajuda ? <span className="pequeno suave">{c.ajuda}</span> : null;
  // Texto longo e caixas de marcar ocupam a linha toda; os campos curtos vão em duas colunas.
  const largo = c.tipo === "area" || c.tipo === "marcar" || c.tipo === "marcarVarios";
  const classe = `formulario-campo ${largo ? "formulario-largo" : ""} ${faltando ? "faltando" : ""}`;
  const texto = typeof valor === "string" ? valor : "";
  const varios = Array.isArray(valor) ? valor : [];

  switch (c.tipo) {
    case "area":
      return (
        <label className={classe}>
          {rotulo}
          <textarea rows={6} value={texto} maxLength={c.maximo ?? undefined} onChange={(e) => aoMudar(c.nome, e.target.value)} />
          {ajuda}
        </label>
      );
    case "lista":
      return (
        <label className={classe}>
          {rotulo}
          <Escolha valor={texto} aoMudar={(v) => aoMudar(c.nome, v)} opcoes={[{ valor: "", texto: t("estagio.formulario.escolha") }, ...c.opcoes]} />
          {ajuda}
        </label>
      );
    case "opcoes":
      return (
        <fieldset className={classe}>
          <legend>{rotulo}</legend>
          {c.opcoes.map((o) => (
            <label key={o.valor} className="formulario-opcao">
              <input type="radio" name={c.nome} value={o.valor} checked={texto === o.valor} onChange={() => aoMudar(c.nome, o.valor)} />
              {o.texto}
            </label>
          ))}
          {ajuda}
        </fieldset>
      );
    case "marcar":
      return (
        <div className={classe}>
          <label className="formulario-opcao">
            <CaixaMarcar marcada={valor === true} aoMudar={(m) => aoMudar(c.nome, m)} />
            {rotulo}
          </label>
          {ajuda}
        </div>
      );
    case "marcarVarios":
      return (
        <fieldset className={classe}>
          <legend>{rotulo}</legend>
          {c.opcoes.map((o) => (
            <label key={o.valor} className="formulario-opcao">
              <CaixaMarcar
                marcada={varios.includes(o.valor)}
                aoMudar={(m) => aoMudar(c.nome, m ? [...varios, o.valor] : varios.filter((v) => v !== o.valor))}
              />
              {o.texto}
            </label>
          ))}
          {ajuda}
        </fieldset>
      );
    case "arquivo": {
      const nome = valor && typeof valor === "object" && !Array.isArray(valor) ? valor.nome : null;
      return (
        <label className={classe}>
          {rotulo}
          <input
            type="file"
            accept={c.aceita ?? undefined}
            onChange={async (e) => {
              const arquivo = e.target.files?.[0];
              aoErroAnexo(null);
              if (!arquivo) return aoMudar(c.nome, null);
              if (arquivo.size > TAMANHO_MAXIMO_ANEXO) {
                e.target.value = "";
                aoMudar(c.nome, null);
                return aoErroAnexo(t("estagio.formulario.anexoGrande"));
              }
              aoMudar(c.nome, { nome: arquivo.name, tipo: arquivo.type || "application/octet-stream", base64: await lerBase64(arquivo) });
            }}
          />
          {nome && <span className="pequeno suave">{nome}</span>}
          {ajuda}
        </label>
      );
    }
    default:
      return (
        <label className={classe}>
          {rotulo}
          <input
            type={c.tipo === "numero" ? "number" : "text"}
            value={texto}
            // Na data quem limita é a formatação; um limite aqui cortaria uma data colada.
            maxLength={c.tipo === "data" ? undefined : (c.maximo ?? undefined)}
            placeholder={c.tipo === "data" ? "dd/mm/aaaa" : undefined}
            inputMode={c.tipo === "data" ? "numeric" : undefined}
            onChange={(e) => aoMudar(c.nome, c.tipo === "data" ? formatarDataDigitada(e.target.value) : e.target.value)}
          />
          {ajuda}
        </label>
      );
  }
}
