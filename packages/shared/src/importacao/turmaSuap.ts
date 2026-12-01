/**
 * Leitor da aba "Dados Gerais" da Turma Virtual de uma disciplina
 * (/edu/sala_virtual/<diário>/?tab=dados_gerais).
 *
 * Serve para os semestres ANTERIORES: a aba "Locais e Horários de Aula" do
 * aluno só mostra o período atual, mas a Turma Virtual de cada disciplina,
 * mesmo antiga, guarda o quadro de horários dela e as datas de início e fim
 * do período. A janela do SUAP manda só essas duas caixas ("Horário de Aula"
 * e "Calendário"); o resto da página tem dados dos colegas.
 */
import type { DataIso } from "../tipos.ts";
import { ErroHorariosSuap, lerHorariosSuap, type EncontroSuap } from "./horariosSuap.ts";
import { dataPorExtenso, textoDe } from "./html.ts";

export interface TurmaSuap {
  /** Início e fim das aulas do período (caixa "Calendário"), se a página informar. */
  inicio: DataIso | null;
  fim: DataIso | null;
  /** Aulas da disciplina no quadro "Horário de Aula" (vazio se não houver quadro). */
  encontros: EncontroSuap[];
}

export function lerTurmaSuap(html: string, diario: string | null = null): TurmaSuap {
  const texto = textoDe(html);
  const data = (rotulo: RegExp) => {
    const achado = rotulo.exec(texto);
    return achado ? dataPorExtenso(achado[1]!) : null;
  };
  let encontros: EncontroSuap[] = [];
  try {
    // O quadro tem o mesmo formato do de "Locais e Horários de Aula".
    encontros = lerHorariosSuap(html).encontros.map((e) => ({ ...e, diario: e.diario ?? diario }));
  } catch (erro) {
    if (!(erro instanceof ErroHorariosSuap)) throw erro;
  }
  return {
    inicio: data(/Data de In[ií]cio\s+(\d{1,2} de \S+ de \d{4}|\d{2}\/\d{2}\/\d{4})/i),
    fim: data(/Data de Fim\s+(\d{1,2} de \S+ de \d{4}|\d{2}\/\d{2}\/\d{4})/i),
    encontros,
  };
}
