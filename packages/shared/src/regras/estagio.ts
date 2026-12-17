/**
 * Relatório de atividades pendente no estágio.
 *
 * O SUAP marca cada período semestral do estágio com um selo; o do período
 * sem relatório diz "Relatório pendente". O aviso sai só desses selos, então
 * quem não tem estágio (ou tem o estágio em dia) nunca vê nada: sem estágio
 * guardado não há selo. Estágio cancelado ou rescindido também não conta.
 */
import type { EstagioSuap, TrechoSuap } from "../importacao/estagioSuap.ts";

export interface RelatorioPendente {
  estagioId: string;
  /** O período do relatório como o SUAP escreve ("De 9 de Setembro... até ..."). */
  periodo: string;
}

const SELO_PENDENTE = /relat[oó]rio[^,;]*pendente|pendente[^,;]*relat[oó]rio/i;
const ESTAGIO_FECHADO = /cancelad|rescindid|desistente/i;

/** Todos os trechos (texto com selos) de uma sub-aba. */
function trechosDaAba(aba: EstagioSuap["abas"][number]): TrechoSuap[] {
  const trechos: TrechoSuap[] = [];
  for (const caixa of aba.caixas) {
    for (const peca of caixa.pecas) {
      if (peca.tipo === "campos") for (const c of peca.campos) trechos.push(...c.valor);
      else if (peca.tipo === "lista") trechos.push(...peca.itens);
      else if (peca.tipo === "tabela") for (const linha of peca.linhas) trechos.push(...linha);
    }
  }
  return trechos;
}

/** Se o estágio está fechado (cancelado, rescindido), pela situação do cabeçalho. */
export function estagioFechado(estagio: EstagioSuap): boolean {
  const situacao = estagio.cabecalho.find((c) => /situa[cç][aã]o/i.test(c.rotulo));
  return !!situacao && situacao.valor.some((v) => ESTAGIO_FECHADO.test(v.texto));
}

/** Os relatórios do estagiário que o SUAP marca como pendentes. */
export function relatoriosPendentes(estagios: readonly EstagioSuap[]): RelatorioPendente[] {
  const pendentes: RelatorioPendente[] = [];
  for (const estagio of estagios) {
    if (estagioFechado(estagio)) continue;
    // Só a sub-aba do estagiário: a do supervisor é cobrança da empresa, não do aluno.
    const aba = estagio.abas.find((a) => a.chave === "relatorios");
    if (!aba) continue;
    for (const trecho of trechosDaAba(aba)) {
      if (trecho.etiquetas?.some((e) => SELO_PENDENTE.test(e.texto))) {
        pendentes.push({ estagioId: estagio.id, periodo: trecho.texto });
      }
    }
  }
  return pendentes;
}

/** Se um trecho tem o selo de relatório pendente (para a tela destacar). */
export function trechoPendente(trecho: TrechoSuap): boolean {
  return !!trecho.etiquetas?.some((e) => SELO_PENDENTE.test(e.texto));
}
