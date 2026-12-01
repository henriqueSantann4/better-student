import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  avaliacoes,
  calendario,
  disciplinas,
  faltas,
  horarios,
  lerEscolhaInstituicao,
  resolverEscolha,
  semestres,
  type Avaliacao,
  type Banco,
  type Disciplina,
  type EventoCalendario,
  type Falta,
  type HorarioAula,
  type InstituicaoEscolhida,
  type Semestre,
} from "@better-student/shared";
import { PERFIS } from "./instituicoes";

/** Tudo o que as telas de um semestre precisam, carregado de uma vez. */
export interface DadosSemestre {
  semestre: Semestre;
  /**
   * Semestre anterior, escolhido na caixa de semestre das telas (Notas,
   * Faltas, Grade, Materiais): é só para consulta, então as telas escondem o
   * que serve ao dia a dia (anotar falta, atualizar do SUAP, Moodle...).
   */
  historico: boolean;
  disciplinas: Disciplina[];
  horarios: HorarioAula[];
  faltas: Falta[];
  eventos: EventoCalendario[];
  avaliacoes: Avaliacao[];
}

interface Contexto {
  banco: Banco;
  /** Semestre atual. `undefined` = carregando; `null` = ainda não existe semestre. */
  dados: DadosSemestre | null | undefined;
  /** Todos os semestres, do mais novo para o mais antigo. */
  semestres: Semestre[];
  /**
   * Id do semestre atual. Dentro de `NoSemestreVisto`, `dados` é o semestre
   * escolhido na caixa; este continua dizendo qual é o atual.
   */
  semestreAtualId: string | null;
  /** Semestre escolhido na caixa de semestre das telas; `null` = o atual. */
  semestreVistoId: string | null;
  verSemestre: (id: string | null) => void;
  /** Dados do semestre escolhido (os mesmos de `dados` quando é o atual). */
  vistos: DadosSemestre | null | undefined;
  /**
   * Faculdade e campus escolhidos no primeiro acesso, com os sistemas que
   * valem para eles. `undefined` = carregando; `null` = ainda não escolheu.
   */
  instituicao: InstituicaoEscolhida | null | undefined;
  /**
   * Roda uma alteração no banco e recarrega os dados. Se der erro, mostra a
   * mensagem no topo da tela e devolve `false`.
   */
  acao: (alteracao: () => Promise<unknown>) => Promise<boolean>;
  /** Lê de novo o semestre do banco (ex.: depois de uma atualização em segundo plano da tela). */
  recarregar: () => Promise<void>;
  erro: unknown;
  limparErro: () => void;
}

const ContextoApp = createContext<Contexto | null>(null);

/**
 * Por que recarregar tudo depois de cada alteração? Com SQLite local, ler o
 * semestre inteiro leva poucos milissegundos, e assim a tela nunca mostra
 * algo diferente do que está no banco. Se um dia pesar, dá para otimizar.
 */
async function carregarSemestre(banco: Banco, semestre: Semestre, historico: boolean): Promise<DadosSemestre> {
  const [d, h, f, e, a] = await Promise.all([
    disciplinas.listar(banco, semestre.id),
    horarios.listarDoSemestre(banco, semestre.id),
    faltas.listarDoSemestre(banco, semestre.id),
    calendario.listar(banco, semestre.id),
    avaliacoes.listarDoSemestre(banco, semestre.id),
  ]);
  return { semestre, historico, disciplinas: d, horarios: h, faltas: f, eventos: e, avaliacoes: a };
}

export function ProvedorApp({ banco, children }: { banco: Banco; children: ReactNode }) {
  const [dados, setDados] = useState<DadosSemestre | null | undefined>(undefined);
  const [lista, setLista] = useState<Semestre[]>([]);
  // Ao abrir o app, as telas mostram sempre o semestre atual.
  const [semestreVistoId, setSemestreVistoId] = useState<string | null>(null);
  const [vistos, setVistos] = useState<DadosSemestre | null | undefined>(undefined);
  const vistoRef = useRef<string | null>(null);
  vistoRef.current = semestreVistoId;
  const [instituicao, setInstituicao] = useState<InstituicaoEscolhida | null | undefined>(undefined);
  const [erro, setErro] = useState<unknown>(null);

  const recarregar = useCallback(async () => {
    const escolha = await lerEscolhaInstituicao(banco);
    setInstituicao(escolha ? resolverEscolha(PERFIS, escolha) : null);
    const [semestre, todos] = await Promise.all([semestres.atual(banco), semestres.listar(banco)]);
    setLista(todos);
    if (!semestre) {
      setDados(null);
      setVistos(null);
      return;
    }
    const atual = await carregarSemestre(banco, semestre, false);
    setDados(atual);
    // Semestre escolhido que não existe mais (ou é o atual): volta ao atual.
    const visto = todos.find((s) => s.id === vistoRef.current && s.id !== semestre.id);
    setVistos(visto ? await carregarSemestre(banco, visto, true) : atual);
  }, [banco]);

  useEffect(() => {
    recarregar().catch(setErro);
  }, [recarregar, semestreVistoId]);

  const acao = useCallback(
    async (alteracao: () => Promise<unknown>) => {
      try {
        await alteracao();
        setErro(null);
        return true;
      } catch (e) {
        setErro(e);
        return false;
      } finally {
        await recarregar().catch(setErro);
      }
    },
    [recarregar],
  );

  return (
    <ContextoApp.Provider
      value={{
        banco,
        dados,
        semestres: lista,
        semestreAtualId: dados?.semestre.id ?? null,
        semestreVistoId,
        verSemestre: setSemestreVistoId,
        vistos,
        instituicao,
        acao,
        recarregar,
        erro,
        limparErro: () => setErro(null),
      }}
    >
      {children}
    </ContextoApp.Provider>
  );
}

export function useApp(): Contexto {
  const contexto = useContext(ContextoApp);
  if (!contexto) throw new Error("useApp precisa estar dentro de <ProvedorApp>");
  return contexto;
}

/** Atalho para telas que só aparecem quando já existe semestre. */
export function useSemestre(): DadosSemestre & Omit<Contexto, "dados" | "instituicao"> & { instituicao: InstituicaoEscolhida } {
  const { dados, instituicao, ...resto } = useApp();
  if (!dados || !instituicao) throw new Error("useSemestre usado sem semestre e instituição carregados");
  return { ...dados, ...resto, instituicao };
}

/**
 * Telas com a caixa de semestre (Notas, Faltas, Grade, Materiais): dentro
 * dele, `useSemestre` devolve o semestre escolhido na caixa, não o atual.
 */
export function NoSemestreVisto({ children }: { children: ReactNode }) {
  const contexto = useApp();
  if (!contexto.vistos) return null;
  return <ContextoApp.Provider value={{ ...contexto, dados: contexto.vistos }}>{children}</ContextoApp.Provider>;
}
