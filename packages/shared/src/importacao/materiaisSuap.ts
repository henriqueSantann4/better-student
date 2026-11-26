/**
 * Leitor dos "Materiais de Aula" da Turma Virtual do SUAP
 * (/edu/sala_virtual/<diário>/?tab=materiais).
 *
 * Cada linha é um material que o professor vinculou à turma: a descrição
 * ("AULA 8 - EQUAÇÕES..."), a data e o link
 * /edu/registrar_acesso_aluno_material_aula/<diário>/<id>/, que só abre com
 * o login do aluno (por isso o download é feito pela janela do SUAP).
 */
import type { DataIso } from "../tipos.ts";
import { decodificarEntidades, linhasDe, textoDe, trecho } from "./html.ts";

export interface MaterialSuap {
  /** Id do material no SUAP (o último número do link). */
  id: string;
  descricao: string;
  /** Data de vinculação, quando dá para ler. */
  data: DataIso | null;
  /** Caminho do link no SUAP (sem o endereço do servidor). */
  caminho: string;
}

const MESES: Record<string, string> = {
  janeiro: "01", fevereiro: "02", marco: "03", "março": "03", abril: "04", maio: "05", junho: "06",
  julho: "07", agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12",
};

/** "28 de Maio de 2026" (ou "28/05/2026") → "2026-05-28". */
function dataIso(texto: string): DataIso | null {
  const numerica = /(\d{2})\/(\d{2})\/(\d{4})/.exec(texto);
  if (numerica) return `${numerica[3]}-${numerica[2]}-${numerica[1]}`;
  const extenso = /(\d{1,2})\s+de\s+([A-Za-zçÇ]+)\s+de\s+(\d{4})/i.exec(texto);
  const mes = extenso ? MESES[extenso[2]!.toLowerCase()] : undefined;
  return extenso && mes ? `${extenso[3]}-${mes}-${extenso[1]!.padStart(2, "0")}` : null;
}

/** Os materiais da tabela, do mais novo para o mais antigo (como no SUAP). */
export function lerMateriaisSuap(html: string): MaterialSuap[] {
  const corpo = trecho(html, "tbody");
  if (!corpo) return [];
  const materiais: MaterialSuap[] = [];
  const vistos = new Set<string>();
  for (const linha of corpo.split(/<tr\b/i).slice(1)) {
    const link = /href=["']([^"']*\/registrar_acesso_aluno_material_aula\/\d+\/(\d+)\/?[^"']*)["']/i.exec(linha);
    if (!link || vistos.has(link[2]!)) continue;
    vistos.add(link[2]!);
    const celulas = (linhasDe(`<tr${linha}`)[0] ?? []).map((c) => c.texto);
    // A descrição é o texto do link (a coluna "Descrição"); a data é a última coluna.
    const textos = [...linha.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => textoDe(m[1]!)).filter(Boolean);
    const descricao = textos.find((t) => t.toLowerCase() !== "visualizar") ?? celulas[1] ?? "Material";
    let caminho = decodificarEntidades(link[1]!);
    try {
      caminho = new URL(caminho, "https://suap.invalido").pathname;
    } catch {
      // fica como veio
    }
    materiais.push({ id: link[2]!, descricao, data: dataIso(celulas[celulas.length - 1] ?? ""), caminho });
  }
  return materiais;
}
