/**
 * Estágios do SUAP ("Prática Profissional", `/estagios/pratica_profissional/<id>/`).
 *
 * A página tem um cabeçalho (situação, concedente, orientador...) e sub-abas
 * (Dados Gerais, Documentação e Aditivos, Visitas do Orientador, Relatórios...)
 * que o SUAP monta só quando se clica nelas. O conteúdo de cada uma muda de
 * estágio para estágio, então o app não espera campos fixos: a janela do SUAP
 * lê cada sub-aba com o DOM do navegador e manda um JSON já em peças
 * genéricas (caixas com campos, tabelas, avisos, listas e ações). Aqui o JSON
 * é conferido e limpo, sem confiar em nada: o que não tiver a forma esperada
 * fica de fora, e textos e quantidades têm limite.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";

export type NivelEtiqueta = "info" | "ok" | "atencao" | "perigo";

/** Selo colorido do SUAP ("Relatório pendente", "Deferido"...). */
export interface Etiqueta {
  texto: string;
  nivel: NivelEtiqueta;
}

/** Um pedaço de texto, com link e selos opcionais. */
export interface TrechoSuap {
  texto: string;
  /** Caminho no SUAP (começa com "/"), quando o trecho é um link. */
  caminho?: string;
  etiquetas?: Etiqueta[];
}

export interface CampoSuap {
  rotulo: string;
  /** Um trecho, ou vários quando o valor é uma lista (ex.: os períodos semestrais). */
  valor: TrechoSuap[];
}

export type PecaSuap =
  | { tipo: "campos"; campos: CampoSuap[] }
  | { tipo: "tabela"; colunas: string[]; linhas: TrechoSuap[][] }
  | { tipo: "aviso"; texto: string; nivel: NivelEtiqueta }
  | { tipo: "lista"; itens: TrechoSuap[] }
  | { tipo: "texto"; texto: string }
  /** Botões do SUAP ("Registrar Relatório"). */
  | { tipo: "acoes"; acoes: { texto: string; caminho: string }[] };

export interface CaixaEstagio {
  titulo: string | null;
  pecas: PecaSuap[];
}

export interface AbaEstagio {
  /** O nome interno da sub-aba no SUAP ("relatorios"). */
  chave: string;
  titulo: string;
  caixas: CaixaEstagio[];
}

export interface EstagioSuap {
  /** Número da prática profissional no SUAP. */
  id: string;
  titulo: string;
  cabecalho: CampoSuap[];
  abas: AbaEstagio[];
}

/** Caminho do formulário "Registrar Relatório" (o único que o app abre para enviar). */
export const CAMINHO_RELATORIO_ESTAGIO = /^\/estagios\/submeter_relatorio_semestral\/\d+\/$/;

const MAX_TEXTO = 2000;
const MAX_ITENS = 200;

const texto = (v: unknown, max = MAX_TEXTO): string | null =>
  typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, max) : null;

const lista = <T>(v: unknown, ler: (x: unknown) => T | null, max = MAX_ITENS): T[] =>
  Array.isArray(v) ? v.slice(0, max).map(ler).filter((x): x is T => x !== null) : [];

const NIVEIS: readonly NivelEtiqueta[] = ["info", "ok", "atencao", "perigo"];
const nivel = (v: unknown): NivelEtiqueta => (NIVEIS.includes(v as NivelEtiqueta) ? (v as NivelEtiqueta) : "info");

/** Só caminhos do próprio SUAP: "/algo", sem "//" (outro site) nem esquema. */
export function caminhoSuap(v: unknown): string | null {
  return typeof v === "string" && /^\/(?!\/)[\x21-\x7e]{0,400}$/.test(v) && !v.includes("\\") ? v : null;
}

function lerEtiqueta(v: unknown): Etiqueta | null {
  const o = v as Record<string, unknown> | null;
  const t = texto(o?.texto, 200);
  return t ? { texto: t, nivel: nivel(o?.nivel) } : null;
}

function lerTrecho(v: unknown): TrechoSuap | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  const etiquetas = lista(o.etiquetas, lerEtiqueta, 10);
  const t = texto(o.texto) ?? "";
  if (!t && etiquetas.length === 0) return null;
  const trecho: TrechoSuap = { texto: t };
  const caminho = caminhoSuap(o.caminho);
  if (caminho) trecho.caminho = caminho;
  if (etiquetas.length) trecho.etiquetas = etiquetas;
  return trecho;
}

function lerCampo(v: unknown): CampoSuap | null {
  const o = v as Record<string, unknown> | null;
  const rotulo = texto(o?.rotulo, 200)?.replace(/:$/, "");
  return rotulo ? { rotulo, valor: lista(o?.valor, lerTrecho) } : null;
}

function lerPeca(v: unknown): PecaSuap | null {
  const o = v as Record<string, unknown> | null;
  switch (o?.tipo) {
    case "campos": {
      const campos = lista(o.campos, lerCampo);
      return campos.length ? { tipo: "campos", campos } : null;
    }
    case "tabela": {
      const colunas = lista(o.colunas, (c) => texto(c, 200) ?? "", 30);
      const linhas = lista(o.linhas, (l) => (Array.isArray(l) ? lista(l, (c) => lerTrecho(c) ?? { texto: "" }, 30) : null), 500);
      return linhas.length ? { tipo: "tabela", colunas, linhas } : null;
    }
    case "aviso": {
      const t = texto(o.texto);
      return t ? { tipo: "aviso", texto: t, nivel: nivel(o.nivel) } : null;
    }
    case "lista": {
      const itens = lista(o.itens, lerTrecho);
      return itens.length ? { tipo: "lista", itens } : null;
    }
    case "texto": {
      const t = texto(o.texto, 5000);
      return t ? { tipo: "texto", texto: t } : null;
    }
    case "acoes": {
      const acoes = lista(
        o.acoes,
        (a) => {
          const x = a as Record<string, unknown> | null;
          const t = texto(x?.texto, 200);
          const caminho = caminhoSuap(x?.caminho);
          return t && caminho ? { texto: t, caminho } : null;
        },
        20,
      );
      return acoes.length ? { tipo: "acoes", acoes } : null;
    }
    default:
      return null;
  }
}

function lerCaixa(v: unknown): CaixaEstagio | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  const pecas = lista(o.pecas, lerPeca, 100);
  const titulo = texto(o.titulo, 300);
  return pecas.length || titulo ? { titulo, pecas } : null;
}

function lerAba(v: unknown): AbaEstagio | null {
  const o = v as Record<string, unknown> | null;
  const chave = typeof o?.chave === "string" && /^[\w-]{1,60}$/.test(o.chave) ? o.chave : null;
  const titulo = texto(o?.titulo, 200);
  return chave && titulo ? { chave, titulo, caixas: lista(o?.caixas, lerCaixa, 50) } : null;
}

function lerEstagio(v: unknown): EstagioSuap | null {
  const o = v as Record<string, unknown> | null;
  const id = typeof o?.id === "string" && /^\d{1,12}$/.test(o.id) ? o.id : null;
  if (!id) return null;
  return {
    id,
    titulo: texto(o?.titulo, 400) ?? "Estágio",
    cabecalho: lista(o?.cabecalho, lerCampo, 50),
    abas: lista(o?.abas, lerAba, 20),
  };
}

/** Lê o JSON que a janela do SUAP mandou. JSON inválido = lista vazia. */
export function lerEstagiosSuap(json: string): EstagioSuap[] {
  try {
    return lista(JSON.parse(json), lerEstagio, 10);
  } catch {
    return [];
  }
}

/** A ação "Registrar Relatório" de um estágio, se o SUAP mostra (o caminho do formulário). */
export function acaoDeRelatorio(estagio: EstagioSuap): { texto: string; caminho: string } | null {
  for (const aba of estagio.abas) {
    for (const caixa of aba.caixas) {
      for (const peca of caixa.pecas) {
        if (peca.tipo !== "acoes") continue;
        const acao = peca.acoes.find((a) => CAMINHO_RELATORIO_ESTAGIO.test(a.caminho));
        if (acao) return acao;
      }
    }
  }
  return null;
}

const CHAVE = "estagiosSuap";

export interface EstagiosGuardados {
  atualizadoEm: string;
  estagios: EstagioSuap[];
}

/**
 * Guarda os estágios (substitui os anteriores). `null` = a busca não deu
 * (fica o que já se sabia); lista vazia = o SUAP diz que não há estágio.
 */
export async function gravarEstagiosSuap(banco: Banco, estagios: EstagioSuap[] | null, agora = new Date()): Promise<void> {
  if (estagios === null) return;
  await configuracao.gravar(banco, CHAVE, { atualizadoEm: agora.toISOString(), estagios } satisfies EstagiosGuardados);
}

export async function lerEstagiosGuardados(banco: Banco): Promise<EstagiosGuardados | null> {
  return configuracao.ler<EstagiosGuardados>(banco, CHAVE);
}
