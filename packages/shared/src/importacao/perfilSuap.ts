/**
 * Leitor do perfil do aluno no SUAP.
 *
 * Vem dos quadros "Dados Gerais" (página do aluno, `/edu/aluno/<m>/`) e
 * "Dados Acadêmicos" (aba de mesmo nome): tabelas `info` com rótulo e valor
 * lado a lado, várias duplas por linha. A janela do SUAP manda só os campos
 * da lista dela (nome, curso, ingresso...); este leitor também só aceita os
 * campos conhecidos, então uma página inteira, com CPF, não deixa passar nada
 * a mais. Sem foto: decisão do Antonio.
 */
import type { Banco } from "../banco/banco.ts";
import { configuracao } from "../banco/configuracao.ts";
import { normalizar } from "./boletimSuap.ts";
import { linhasDe } from "./html.ts";

export interface PerfilSuap {
  nome: string | null;
  matricula: string | null;
  /** "Matriculado", "Trancado"... */
  situacao: string | null;
  /** Nome do curso, sem o código ("Bacharelado em Sistemas de Informação"). */
  curso: string | null;
  /** Semestre de ingresso, no formato dos semestres do app ("2026.1"). */
  ingresso: string | null;
  /** Período do curso em que o aluno está (o "Período Referência" do SUAP). */
  periodo: number | null;
  /** Quantos períodos o curso tem. */
  totalPeriodos: number | null;
  turno: string | null;
  formaIngresso: string | null;
  /** Ano previsto para a conclusão, segundo o SUAP. */
  previsaoConclusao: number | null;
}

/** Rótulo do SUAP (normalizado, só letras) → campo. Qualquer outro rótulo é ignorado. */
const CAMPOS: Record<string, keyof PerfilSuap> = {
  NOME: "nome",
  MATRICULA: "matricula",
  SITUACAO: "situacao",
  CURSO: "curso",
  INGRESSO: "ingresso",
  PERIODOREFERENCIA: "periodo",
  PERIODODEREFERENCIA: "periodo",
  QTDPERIODOS: "totalPeriodos",
  TURNO: "turno",
  FORMADEINGRESSO: "formaIngresso",
  PREVCONCLUSAO: "previsaoConclusao",
};

const chave = (rotulo: string) => normalizar(rotulo).replace(/[^A-Z]/g, "");
const vazio = (texto: string) => !texto || texto === "-";
const inteiro = (texto: string) => {
  const achado = /\d+/.exec(texto);
  return achado ? Number(achado[0]) : null;
};

const MINUSCULAS = new Set(["a", "as", "o", "os", "e", "de", "da", "das", "do", "dos", "em", "na", "nas", "no", "nos", "para", "com"]);

/** "BACHARELADO EM SISTEMAS DE INFORMAÇÃO" → "Bacharelado em Sistemas de Informação". Texto já com minúsculas fica como está. */
export function nomeProprio(texto: string): string {
  if (texto !== texto.toUpperCase()) return texto;
  return texto
    .toLowerCase()
    .split(" ")
    .map((palavra, i) => (i > 0 && MINUSCULAS.has(palavra) ? palavra : palavra.charAt(0).toUpperCase() + palavra.slice(1)))
    .join(" ");
}

export function lerPerfilSuap(html: string): PerfilSuap {
  const perfil: PerfilSuap = {
    nome: null, matricula: null, situacao: null, curso: null, ingresso: null,
    periodo: null, totalPeriodos: null, turno: null, formaIngresso: null, previsaoConclusao: null,
  };
  const vistos = new Set<keyof PerfilSuap>();
  for (const linha of linhasDe(html)) {
    for (let i = 0; i + 1 < linha.length; i++) {
      const campo = CAMPOS[chave(linha[i]!.texto)];
      if (!campo || vistos.has(campo)) continue;
      const valor = linha[i + 1]!.texto;
      i++;
      if (vazio(valor)) continue;
      vistos.add(campo);
      switch (campo) {
        case "curso":
          // "VTP.BAC.SIN.2021 - BACHARELADO EM ..." → só o nome.
          perfil.curso = nomeProprio(valor.replace(/^\S+\s+-\s+/, "").trim());
          break;
        case "ingresso": {
          const achado = /(\d{4})\s*[./]\s*(\d)/.exec(valor);
          perfil.ingresso = achado ? `${achado[1]}.${achado[2]}` : null;
          break;
        }
        case "periodo":
        case "totalPeriodos":
        case "previsaoConclusao":
          perfil[campo] = inteiro(valor);
          break;
        case "nome":
          perfil.nome = nomeProprio(valor);
          break;
        default:
          perfil[campo] = valor;
      }
    }
  }
  return perfil;
}

const CHAVE = "perfilSuap";

/** Guarda o perfil (substitui o anterior). Página sem nome nem matrícula não apaga o que já se sabia. */
export async function gravarPerfilSuap(banco: Banco, perfil: PerfilSuap): Promise<void> {
  if (!perfil.nome && !perfil.matricula) return;
  await configuracao.gravar(banco, CHAVE, perfil);
}

export async function lerPerfilGuardado(banco: Banco): Promise<PerfilSuap | null> {
  return configuracao.ler<PerfilSuap>(banco, CHAVE);
}
