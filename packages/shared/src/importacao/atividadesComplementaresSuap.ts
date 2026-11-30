/**
 * Leitor da aba "Atividades Complementares" do aluno no SUAP
 * (/edu/aluno/<matrícula>/atividades-complementares/, o mesmo pedaço que a
 * aba carrega ao ser clicada).
 *
 * Ela tem três caixas:
 * - "Carga Horária": C.H. Prevista (a meta do curso), Cadastrada e Cumprida;
 * - "Quadro Resumo (AACCs)": por tipo de atividade, o mínimo e os máximos
 *   (por período e no curso) e quanto foi cadastrado e contabilizado;
 * - "Lançamentos": cada atividade enviada, com período, tipo, horas, data,
 *   nome, se é curricular, se foi deferida e o motivo do indeferimento.
 *
 * Tudo vem da instituição: o app não pede nenhum desses valores ao aluno.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import type { DataIso } from "../tipos.ts";
import { dataPorExtenso, linhasDe, rotulosDoCabecalho, textoDe, trecho } from "./html.ts";

export type SituacaoAtividade = "deferida" | "indeferida" | "aguardando";

export interface LancamentoAtividade {
  /** Id no SUAP (/edu/atividade_complementar/<id>/). */
  id: string;
  /** "2026.1" */
  periodo: string;
  tipo: string;
  horas: number | null;
  data: DataIso | null;
  /** Nome da atividade (o que o aluno escreveu ao enviar). */
  atividade: string;
  /** Só as curriculares contam para a carga horária do curso. */
  curricular: boolean | null;
  situacao: SituacaoAtividade;
  /** Razão do indeferimento, quando houver. */
  motivo: string | null;
}

export interface TipoAtividade {
  tipo: string;
  minimoCurso: number | null;
  maximoPeriodo: number | null;
  maximoCurso: number | null;
  cadastrada: number | null;
  contabilizada: number | null;
}

export interface AtividadesComplementares {
  /** C.H. Prevista: o que o curso exige. */
  prevista: number | null;
  /** C.H. Cadastrada: tudo o que foi enviado (inclui o que ainda não foi avaliado). */
  cadastrada: number | null;
  /** C.H. Cumprida: o que já conta. */
  cumprida: number | null;
  tipos: TipoAtividade[];
  /** Do mais antigo para o mais novo, como no SUAP. */
  lancamentos: LancamentoAtividade[];
}

/** "150,00 hora(s)", "2,00", "80" → número; "-" ou vazio → null. */
function horas(texto: string | undefined): number | null {
  const achado = /(\d+(?:[.,]\d+)?)/.exec((texto ?? "").replace(/\.(?=\d{3}\b)/g, ""));
  return achado ? Number(achado[1]!.replace(",", ".")) : null;
}

/** HTML da caixa cujo título (<h3>) bate com o padrão, até a próxima caixa. */
function caixa(html: string, titulo: RegExp): string | null {
  for (const m of html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi)) {
    if (!titulo.test(textoDe(m[1]!))) continue;
    const inicio = m.index! + m[0].length;
    const proxima = html.slice(inicio).search(/<h3\b/i);
    return proxima < 0 ? html.slice(inicio) : html.slice(inicio, inicio + proxima);
  }
  return null;
}

/** Sem acento e em minúsculas, para comparar rótulos. */
function chave(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function situacaoDe(texto: string): SituacaoAtividade {
  const t = chave(texto);
  if (t === "sim") return "deferida";
  if (t === "nao") return "indeferida";
  return "aguardando";
}

function simNao(texto: string | undefined): boolean | null {
  const t = chave(texto ?? "");
  return t === "sim" ? true : t === "nao" ? false : null;
}

export function lerAtividadesComplementares(html: string): AtividadesComplementares {
  const resultado: AtividadesComplementares = { prevista: null, cadastrada: null, cumprida: null, tipos: [], lancamentos: [] };

  // Carga Horária: pares "rótulo:" / valor na mesma linha.
  const carga = caixa(html, /Carga Hor/i);
  if (carga) {
    for (const linha of linhasDe(carga)) {
      for (let i = 0; i + 1 < linha.length; i++) {
        const rotulo = chave(linha[i]!.texto);
        const valor = horas(linha[i + 1]!.texto);
        if (rotulo.includes("prevista")) resultado.prevista = valor;
        else if (rotulo.includes("cadastrada")) resultado.cadastrada = valor;
        else if (rotulo.includes("cumprida")) resultado.cumprida = valor;
      }
    }
  }

  // Quadro Resumo: uma linha por tipo, colunas pelo cabeçalho.
  const quadro = caixa(html, /Quadro Resumo/i);
  if (quadro) {
    const colunas = rotulosDoCabecalho(linhasDe(trecho(quadro, "thead") ?? "")).map(chave);
    const indice = (...partes: string[]) => colunas.findIndex((c) => partes.every((p) => c.includes(p)));
    const iTipo = indice("tipo");
    const iMin = indice("min");
    const iMaxPeriodo = indice("max", "periodo");
    const iMaxCurso = indice("max", "curso");
    const iCadastrada = indice("cadastrada");
    const iContabilizada = indice("contabilizada");
    for (const linha of linhasDe(trecho(quadro, "tbody") ?? "")) {
      const celula = (i: number) => (i >= 0 ? linha[i]?.texto : undefined);
      const tipo = celula(iTipo);
      if (!tipo) continue;
      resultado.tipos.push({
        tipo,
        minimoCurso: horas(celula(iMin)),
        maximoPeriodo: horas(celula(iMaxPeriodo)),
        maximoCurso: horas(celula(iMaxCurso)),
        cadastrada: horas(celula(iCadastrada)),
        contabilizada: horas(celula(iContabilizada)),
      });
    }
  }

  // Lançamentos: uma linha por atividade enviada.
  const lancamentos = caixa(html, /Lan[çc]amentos/i);
  if (lancamentos) {
    const colunas = rotulosDoCabecalho(linhasDe(trecho(lancamentos, "thead") ?? "")).map(chave);
    const indice = (parte: string) => colunas.findIndex((c) => c.includes(parte));
    const iPeriodo = indice("periodo");
    const iTipo = indice("tipo");
    const iData = indice("data");
    const iCurricular = indice("curricular");
    const iDeferida = indice("deferida");
    const iRazao = indice("razao");
    const corpo = trecho(lancamentos, "tbody") ?? "";
    for (const pedaco of corpo.split(/<tr\b/i).slice(1)) {
      const linha = linhasDe(`<tr${pedaco}`)[0] ?? [];
      const celula = (i: number) => (i >= 0 ? (linha[i]?.texto ?? "") : "");
      const id = /atividade_complementar\/(\d+)/.exec(pedaco)?.[1];
      if (!id) continue;
      // "Tipo/Carga Horária": "Participação como ouvinte em palestra/2,00".
      const tipoHoras = celula(iTipo);
      const barra = tipoHoras.lastIndexOf("/");
      // "Data / Atividade": "28 de Maio de 2026 : Nome da atividade".
      const dataAtividade = celula(iData);
      const doisPontos = dataAtividade.indexOf(" : ");
      const motivo = celula(iRazao);
      resultado.lancamentos.push({
        id,
        periodo: celula(iPeriodo),
        tipo: barra >= 0 ? tipoHoras.slice(0, barra).trim() : tipoHoras,
        horas: barra >= 0 ? horas(tipoHoras.slice(barra + 1)) : null,
        data: dataPorExtenso(doisPontos >= 0 ? dataAtividade.slice(0, doisPontos) : dataAtividade),
        atividade: (doisPontos >= 0 ? dataAtividade.slice(doisPontos + 3) : dataAtividade).trim(),
        curricular: simNao(celula(iCurricular)),
        situacao: situacaoDe(celula(iDeferida)),
        motivo: motivo && motivo !== "-" ? motivo : null,
      });
    }
  }
  return resultado;
}

/** Quanto ainda falta para a meta do curso (nunca negativo); `null` sem a meta. */
export function horasQueFaltam(a: AtividadesComplementares): number | null {
  if (a.prevista === null) return null;
  return Math.max(0, a.prevista - (a.cumprida ?? 0));
}

/** Horas enviadas que ainda esperam avaliação. */
export function horasAguardando(a: AtividadesComplementares): number {
  return a.lancamentos.filter((l) => l.situacao === "aguardando").reduce((soma, l) => soma + (l.horas ?? 0), 0);
}

/**
 * Atividades que foram avaliadas desde a busca anterior (estavam aguardando e
 * agora estão deferidas ou indeferidas). Na primeira busca, nada é novidade.
 */
export function atividadesAvaliadas(
  antes: AtividadesComplementares | null,
  depois: AtividadesComplementares,
): LancamentoAtividade[] {
  if (!antes) return [];
  const anteriores = new Map(antes.lancamentos.map((l) => [l.id, l.situacao]));
  return depois.lancamentos.filter((l) => {
    const antiga = anteriores.get(l.id);
    return l.situacao !== "aguardando" && antiga !== l.situacao && (antiga === "aguardando" || antiga === undefined);
  });
}

/** O que fica guardado: a última leitura e quando ela foi feita. */
export interface AtividadesGuardadas {
  atualizadoEm: string;
  dados: AtividadesComplementares;
}

export async function lerAtividadesGuardadas(banco: Banco): Promise<AtividadesGuardadas | null> {
  return configuracao.ler<AtividadesGuardadas>(banco, "atividadesComplementares");
}

/**
 * Guarda a leitura nova e devolve as atividades avaliadas desde a anterior
 * (para virarem novidade). Página sem nada (não carregou) não apaga o que já
 * se sabia.
 */
export async function gravarAtividadesComplementares(
  banco: Banco,
  dados: AtividadesComplementares,
  agora: Date = new Date(),
): Promise<LancamentoAtividade[]> {
  if (dados.prevista === null && dados.lancamentos.length === 0 && dados.tipos.length === 0) return [];
  const antes = await lerAtividadesGuardadas(banco);
  await configuracao.gravar(banco, "atividadesComplementares", { atualizadoEm: agora.toISOString(), dados });
  return atividadesAvaliadas(antes?.dados ?? null, dados);
}
