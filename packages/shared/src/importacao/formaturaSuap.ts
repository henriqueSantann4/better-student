/**
 * Leitores do caminho até a formatura, a partir de três páginas do SUAP:
 *
 * - Aba "Histórico" do aluno (`/edu/aluno/<m>/historico/`): TODAS as matérias
 *   da matriz, com período, carga horária, nota, frequência e situação. As que
 *   ainda faltam vêm com "-" no ano e na situação.
 * - Aba "Requisitos de Conclusão" (`/edu/aluno/<m>/requisitos-conclusao/`):
 *   carga horária prevista, cumprida e pendente de cada requisito
 *   (obrigatórias, prática profissional, horas complementares, TCC...).
 * - Matriz Curricular (`/edu/grade_curricular/<n>/`, no menu Documentos): o
 *   desenho do curso, montado a partir de um JSON com os pré-requisitos de
 *   cada matéria. A janela do SUAP manda só esse JSON.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import { lerNumero, normalizar } from "./boletimSuap.ts";
import { expandirColspan, linhasDe, textoDe, trecho } from "./html.ts";

export type GrupoHistorico = "obrigatorio" | "eletivo" | "optativo" | "extra";

export interface ComponenteHistorico {
  /** Código da matéria, ex.: "SUP.15827" (o mesmo da matriz). */
  codigo: string;
  /** Sigla entre parênteses, ex.: "VTPBDD1". */
  sigla: string | null;
  nome: string;
  /** Período do curso na matriz (1º, 2º...). */
  periodo: number | null;
  /** "2026/1" quando já foi cursada ou está sendo cursada. */
  anoPeriodo: string | null;
  cargaHoraria: number | null;
  nota: number | null;
  /** 0 a 1. */
  frequencia: number | null;
  /** Como o SUAP escreve: "Aprovado", "Cursando", "Reprovado"...; `null` = ainda não cursada. */
  situacao: string | null;
  grupo: GrupoHistorico;
}

export interface RequisitoConclusao {
  nome: string;
  situacao: string | null;
  cumprido: boolean;
  prevista: number | null;
  cumprida: number | null;
  pendente: number | null;
  /** Texto no lugar das horas (ex.: ENADE, colação de grau). */
  observacao: string | null;
}

export interface RequisitosConclusao {
  itens: RequisitoConclusao[];
  total: { prevista: number | null; cumprida: number | null; pendente: number | null } | null;
  /** Progresso no curso que o SUAP mostra (0 a 1). */
  percentual: number | null;
}

export interface ItemMatriz {
  codigo: string;
  sigla: string | null;
  nome: string;
  /** `null` = sem período (as optativas). */
  periodo: number | null;
  cargaHoraria: number | null;
  optativo: boolean;
  /** Códigos das matérias que precisam ser cumpridas antes. */
  prerequisitos: string[];
  /** Códigos das matérias que precisam ser cursadas junto (ou antes). */
  corequisitos: string[];
}

/** "SUP.15827 (VTPBDD1)" → código e sigla. */
export function separarCodigo(texto: string): { codigo: string; sigla: string | null } | null {
  const achado = /^\s*([A-Z0-9]+\.[A-Z0-9.]+)\s*(?:\(([^)]+)\))?\s*$/i.exec(texto);
  return achado ? { codigo: achado[1]!.toUpperCase(), sigla: achado[2]?.trim() || null } : null;
}

const vazio = (texto: string | undefined) => !texto || /^\s*-?\s*$/.test(texto);

function grupoDoTitulo(titulo: string): GrupoHistorico | null {
  const t = normalizar(titulo);
  if (!t.startsWith("COMPONENTES")) return null;
  if (t.includes("ELETIV")) return "eletivo";
  if (t.includes("OPTATIV")) return "optativo";
  if (t.includes("EXTRA")) return "extra";
  return "obrigatorio";
}

/** Aba "Histórico": uma linha por matéria (cursada, em curso ou que falta). */
export function lerHistoricoSuap(html: string): ComponenteHistorico[] {
  const componentes: ComponenteHistorico[] = [];
  // Cada caixa começa num <h3> ("Componentes Curriculares", "Componentes Optativos"...).
  const partes = html.split(/<h3\b[^>]*>/i).slice(1);
  for (const parte of partes) {
    const fim = parte.search(/<\/h3>/i);
    const grupo = grupoDoTitulo(textoDe(parte.slice(0, fim)));
    if (!grupo) continue;
    const corpo = trecho(parte, "tbody") ?? "";
    for (const linha of linhasDe(corpo)) {
      const celulas = expandirColspan(linha);
      // O código ("SUP.15827 (VTPBDD1)") ancora a linha: depois dele vêm nome,
      // C.H., nota, frequência e situação (o diário, antes, pode faltar).
      const i = celulas.findIndex((c) => separarCodigo(c) !== null);
      if (i < 0) continue;
      const codigo = separarCodigo(celulas[i]!)!;
      // Colunas repetidas pelo colspan: pula as cópias do nome.
      let j = i + 1;
      const nome = celulas[j] ?? "";
      while (celulas[j + 1] === nome) j++;
      const [ch, nota, freq, situacao] = celulas.slice(j + 1, j + 5);
      componentes.push({
        ...codigo,
        nome: nome.trim(),
        periodo: lerNumero(celulas[1]),
        anoPeriodo: vazio(celulas[0]) ? null : celulas[0]!.trim(),
        cargaHoraria: lerNumero(ch),
        nota: vazio(nota) ? null : lerNumero(nota),
        frequencia: vazio(freq) ? null : lerNumero(freq?.includes("%") ? freq : `${freq}%`),
        situacao: vazio(situacao) ? null : situacao!.trim(),
        grupo,
      });
    }
  }
  return componentes;
}

/** Aba "Requisitos de Conclusão": a tabela do progresso no curso. */
export function lerRequisitosSuap(html: string): RequisitosConclusao | null {
  const tabela = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(html)?.[1];
  if (!tabela) return null;
  const itens: RequisitoConclusao[] = [];
  for (const linha of linhasDe(trecho(tabela, "tbody") ?? "")) {
    // Sem expandir o colspan: o nome ocupa duas colunas, e o texto do ENADE, três.
    const celulas = linha.map((c) => c.texto);
    if (celulas.length < 2 || !celulas[0]) continue;
    const situacao = celulas[1] || null;
    const numeros = celulas.slice(2);
    const comHoras = numeros.length >= 3 && numeros.every((n) => lerNumero(n) !== null);
    itens.push({
      nome: celulas[0],
      situacao,
      // "Cumprido", "Dispensado"...; "Não-cumprido" e "Aguardando..." não.
      cumprido: situacao !== null && /^(CUMPRID|DISPENSAD|CONCLUID|REALIZAD)/.test(normalizar(situacao)),
      prevista: comHoras ? lerNumero(numeros[0]) : null,
      cumprida: comHoras ? lerNumero(numeros[1]) : null,
      pendente: comHoras ? lerNumero(numeros[2]) : null,
      observacao: comHoras ? null : numeros.join(" ").trim() || null,
    });
  }
  const rodape = linhasDe(trecho(tabela, "tfoot") ?? "")[0]?.map((c) => c.texto) ?? [];
  const total =
    rodape.length >= 4 && /TOTAL/i.test(rodape[0] ?? "")
      ? { prevista: lerNumero(rodape[1]), cumprida: lerNumero(rodape[2]), pendente: lerNumero(rodape[3]) }
      : null;
  const progresso = /class="progress"[\s\S]*?<p>\s*([\d.,]+\s*%)\s*<\/p>/i.exec(html)?.[1];
  if (itens.length === 0 && !total) return null;
  return { itens, total, percentual: progresso ? lerNumero(progresso) : null };
}

interface ItemMatrizSuap {
  componente?: string;
  id?: string | number;
  periodo?: string | number;
  prerequisitos?: { id?: string | number }[];
  corequisitos?: { id?: string | number }[];
  ch_hora_relogio?: string | number;
  sigla?: string;
  optativo?: boolean;
}

/** O JSON da Matriz Curricular (o que a página passa ao desenho). */
export function lerMatrizSuap(json: string): ItemMatriz[] {
  let dados: { matriz?: ItemMatrizSuap[] };
  try {
    dados = JSON.parse(json) as { matriz?: ItemMatrizSuap[] };
  } catch {
    return [];
  }
  const itens = Array.isArray(dados?.matriz) ? dados.matriz : [];
  // Os pré-requisitos apontam para o id interno da matriz: troca pelo código da matéria.
  const codigoPorId = new Map<string, string>();
  for (const item of itens) {
    const codigo = separarCodigo(item.sigla ?? "");
    if (codigo && item.id != null) codigoPorId.set(String(item.id), codigo.codigo);
  }
  const codigos = (lista: { id?: string | number }[] | undefined) =>
    (lista ?? []).map((r) => codigoPorId.get(String(r.id))).filter((c): c is string => !!c);
  const resultado: ItemMatriz[] = [];
  for (const item of itens) {
    const codigo = separarCodigo(item.sigla ?? "");
    if (!codigo) continue;
    const periodo = Number(item.periodo);
    resultado.push({
      ...codigo,
      nome: String(item.componente ?? "").trim(),
      periodo: Number.isFinite(periodo) && periodo > 0 ? periodo : null,
      cargaHoraria: lerNumero(String(item.ch_hora_relogio ?? "")),
      optativo: item.optativo === true,
      prerequisitos: codigos(item.prerequisitos),
      corequisitos: codigos(item.corequisitos),
    });
  }
  return resultado;
}

/** O que o app guarda do caminho até a formatura (cada parte pode faltar). */
export interface FormaturaSuap {
  historico: ComponenteHistorico[] | null;
  requisitos: RequisitosConclusao | null;
  matriz: ItemMatriz[] | null;
}

const CHAVE = "formaturaSuap";

export async function lerFormaturaGuardada(banco: Banco): Promise<FormaturaSuap> {
  return (await configuracao.ler<FormaturaSuap>(banco, CHAVE)) ?? { historico: null, requisitos: null, matriz: null };
}

/**
 * Grava o que veio do SUAP. Parte que não veio (ou veio vazia, ex.: a matriz
 * só vem na busca completa) mantém a que já estava.
 */
export async function gravarFormaturaSuap(banco: Banco, nova: Partial<FormaturaSuap>): Promise<void> {
  const antiga = await lerFormaturaGuardada(banco);
  const juntar = <T>(novo: T[] | null | undefined, velho: T[] | null) => (novo && novo.length > 0 ? novo : velho);
  const final: FormaturaSuap = {
    historico: juntar(nova.historico, antiga.historico),
    requisitos: nova.requisitos ?? antiga.requisitos,
    matriz: juntar(nova.matriz, antiga.matriz),
  };
  await configuracao.gravar(banco, CHAVE, final);
}
