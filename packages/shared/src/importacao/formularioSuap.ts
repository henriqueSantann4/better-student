/**
 * Formulário do SUAP lido campo a campo (hoje: "Registrar Relatório" do
 * estágio). O app não conhece os campos de antemão: a janela escondida do
 * SUAP abre a página, lê cada campo (rótulo, tipo, opções, se é obrigatório,
 * texto de ajuda) e manda aqui. O app desenha o formulário dele com isso, o
 * aluno preenche tudo no app e os valores voltam para a janela, que preenche
 * o formulário do SUAP pelo `nome` de cada campo e clica em salvar.
 */

export interface OpcaoFormulario {
  valor: string;
  texto: string;
}

export type TipoCampo =
  | "texto"
  | "area"
  | "numero"
  | "data"
  /** Uma escolha numa lista (select). */
  | "lista"
  /** Uma escolha entre botões de opção (radio). */
  | "opcoes"
  /** Uma caixa de marcar sozinha (sim/não). */
  | "marcar"
  /** Várias caixas de marcar com o mesmo nome (ou select múltiplo). */
  | "marcarVarios"
  | "arquivo";

export type CampoFormulario =
  /** Título de uma parte do formulário (com um texto de explicação, às vezes). */
  | { tipo: "secao"; titulo: string; texto: string | null }
  | {
      tipo: TipoCampo;
      nome: string;
      rotulo: string;
      obrigatorio: boolean;
      ajuda: string | null;
      opcoes: OpcaoFormulario[];
      /** O que o SUAP já traz preenchido. */
      inicial: string | string[] | null;
      /** Arquivo: tipos aceitos (atributo `accept`). */
      aceita: string | null;
      /** Texto: tamanho máximo. */
      maximo: number | null;
    };

export interface FormularioSuap {
  titulo: string;
  /** Recados da página (ex.: "o relatório deste período pode ser cadastrado a partir de..."). */
  avisos: string[];
  campos: CampoFormulario[];
}

export interface ArquivoFormulario {
  nome: string;
  tipo: string;
  base64: string;
}

export type ValorCampo = string | string[] | boolean | ArquivoFormulario | null;
export type ValoresFormulario = Record<string, ValorCampo>;

const TIPOS: readonly TipoCampo[] = ["texto", "area", "numero", "data", "lista", "opcoes", "marcar", "marcarVarios", "arquivo"];

const texto = (v: unknown, max = 2000): string | null =>
  typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, max) : null;

function lerOpcao(v: unknown): OpcaoFormulario | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o.valor !== "string" || o.valor.length > 500) return null;
  return { valor: o.valor, texto: texto(o.texto, 500) ?? o.valor };
}

function lerCampo(v: unknown): CampoFormulario | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  if (o.tipo === "secao") {
    const titulo = texto(o.titulo, 300);
    return titulo ? { tipo: "secao", titulo, texto: texto(o.texto) } : null;
  }
  if (!TIPOS.includes(o.tipo as TipoCampo)) return null;
  const nome = typeof o.nome === "string" && /^[\w.\-[\]]{1,120}$/.test(o.nome) ? o.nome : null;
  if (!nome) return null;
  const inicial = Array.isArray(o.inicial)
    ? o.inicial.filter((x): x is string => typeof x === "string").slice(0, 100)
    : typeof o.inicial === "string"
      ? o.inicial.slice(0, 20000)
      : null;
  const rotulo = texto(o.rotulo, 500) ?? nome;
  // Campo de texto chamado "Data ...": é data, mesmo sem o SUAP marcar na classe.
  const data = o.tipo === "data" || (o.tipo === "texto" && /^data\b/i.test(rotulo) && !/\bhora/i.test(rotulo));
  return {
    tipo: data ? "data" : (o.tipo as TipoCampo),
    nome,
    rotulo,
    obrigatorio: o.obrigatorio === true,
    ajuda: texto(o.ajuda),
    opcoes: Array.isArray(o.opcoes) ? o.opcoes.slice(0, 500).map(lerOpcao).filter((x): x is OpcaoFormulario => !!x) : [],
    inicial,
    aceita: texto(o.aceita, 200),
    maximo: typeof o.maximo === "number" && o.maximo > 0 ? Math.floor(o.maximo) : null,
  };
}

/** Confere o que a janela do SUAP mandou. Sem nenhum campo de verdade, `null`. */
export function lerFormularioSuap(dados: unknown): FormularioSuap | null {
  const o = dados as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.campos)) return null;
  const campos = o.campos.slice(0, 300).map(lerCampo).filter((c): c is CampoFormulario => !!c);
  if (!campos.some((c) => c.tipo !== "secao")) return null;
  return {
    titulo: texto(o.titulo, 300) ?? "Formulário do SUAP",
    avisos: Array.isArray(o.avisos) ? o.avisos.slice(0, 20).map((a) => texto(a)).filter((a): a is string => !!a) : [],
    campos,
  };
}

/**
 * Data enquanto o aluno digita: "18122026" vira "18/12/2026", com as barras
 * entrando sozinhas. Quem digita a barra também é atendido ("5/3/2026" vira
 * "05/03/2026"), e uma data colada como "2026-12-18" é convertida. A barra só
 * entra quando há um número depois dela, para dar para apagar sem travar.
 */
export function formatarDataDigitada(digitado: string): string {
  const iso = /^\s*(\d{4})-(\d{2})-(\d{2})/.exec(digitado);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const digitos = digitado
    .replace(/(^|\D)(\d)(?=[/.-])/g, "$10$2")
    .replace(/\D/g, "")
    .slice(0, 8);
  return [digitos.slice(0, 2), digitos.slice(2, 4), digitos.slice(4)].filter(Boolean).join("/");
}

/** Valores iniciais de cada campo (o que o SUAP já trazia preenchido). */
export function valoresIniciais(formulario: FormularioSuap): ValoresFormulario {
  const valores: ValoresFormulario = {};
  for (const c of formulario.campos) {
    if (c.tipo === "secao") continue;
    if (c.tipo === "arquivo") valores[c.nome] = null;
    else if (c.tipo === "marcar") valores[c.nome] = c.inicial === "on" || c.inicial === "true";
    else if (c.tipo === "marcarVarios") valores[c.nome] = Array.isArray(c.inicial) ? c.inicial : [];
    else if (c.tipo === "data") valores[c.nome] = typeof c.inicial === "string" ? formatarDataDigitada(c.inicial) : "";
    else valores[c.nome] = typeof c.inicial === "string" ? c.inicial : Array.isArray(c.inicial) ? (c.inicial[0] ?? "") : "";
  }
  return valores;
}

const vazio = (v: ValorCampo | undefined): boolean =>
  v === undefined || v === null || v === false || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);

/** Rótulos dos campos obrigatórios ainda vazios, na ordem do formulário. */
export function camposFaltando(formulario: FormularioSuap, valores: ValoresFormulario): string[] {
  return formulario.campos.flatMap((c) => (c.tipo !== "secao" && c.obrigatorio && vazio(valores[c.nome]) ? [c.rotulo] : []));
}
