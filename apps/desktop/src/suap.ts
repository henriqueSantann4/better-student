import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  configuracao,
  lerBoletimSuap,
  lerCalendarioSuap,
  lerDetalheNotasSuap,
  lerHorariosSuap,
  lerCriteriosAvaliacao,
  lerAulasMinistradas,
  lerMateriaisSuap,
  lerTurmaSuap,
  lerFormularioSuap,
  CAMINHO_RELATORIO_ESTAGIO,
  type FormularioSuap,
  type ValoresFormulario,
  type AnteriorSuap,
  type Banco,
  type BoletimSuap,
  type ExtrasSuap,
} from "@better-student/shared";

/** O modo automático depende da janela do SUAP, que só existe no app Tauri. */
export const suapAutomaticoDisponivel = isTauri;

/**
 * Endereço do SUAP, que vem do perfil da instituição escolhida (e pode ser
 * trocado em Configurações). `null` = a instituição não usa SUAP.
 */
export async function lerServidorSuap(banco: Banco): Promise<string | null> {
  return configuracao.ler<string>(banco, "suapServidor");
}

export async function gravarServidorSuap(banco: Banco, servidor: string | null): Promise<void> {
  await configuracao.gravar(banco, "suapServidor", servidor);
}

/** O que a janela do SUAP entrega: boletim e, se achou, horários de aula e calendário acadêmico. */
export interface PacoteSuap {
  boletim: string;
  horarios: string | null;
  calendario: string | null;
  /** "Detalhar" de cada disciplina, com o número do diário. */
  detalhes: { diario: string; html: string }[];
  /** Seção dos critérios de avaliação de cada turma virtual (só na busca completa). */
  turmas?: { diario: string; html: string }[];
  /** Tabela "Aulas Ministradas" de cada turma virtual (em toda busca). */
  aulas?: { diario: string; html: string }[];
  /** Tabela "Materiais de Aula" de cada turma virtual (em toda busca). */
  materiais?: { diario: string; html: string }[];
  /** Aba "Atividades Complementares" do aluno (em toda busca). */
  atividades?: string | null;
  /** Semestres anteriores que o app ainda não tinha por inteiro (só na atualização automática). */
  anteriores?: PeriodoPacoteSuap[];
  /** I.R.A. geral e de cada período (aba "Dados Acadêmicos"). */
  rendimento?: string | null;
  /** Perfil: só os campos liberados de "Dados Gerais" e "Dados Acadêmicos" (em toda busca). */
  perfil?: string | null;
  /** Estágios: JSON com o cabeçalho e as sub-abas de cada um, já em peças (em toda busca). */
  estagios?: string | null;
  /** Caixa de mensagens: as listas de cada página (em toda busca). */
  mensagens?: string[];
  /** Aba "Histórico": as caixas das matérias (em toda busca). */
  historico?: string | null;
  /** Aba "Requisitos de Conclusão": a tabela do progresso (em toda busca). */
  requisitos?: string | null;
  /** JSON da Matriz Curricular (só na busca completa). */
  matriz?: string | null;
}

/** Um semestre anterior: o boletim do período e as páginas de cada disciplina. */
export interface PeriodoPacoteSuap {
  boletim: string;
  detalhes?: { diario: string; html: string }[];
  turmas?: { diario: string; html: string }[];
  /** Caixas "Horário de Aula" e "Calendário" dos Dados Gerais de cada turma. */
  dados?: { diario: string; html: string }[];
  aulas?: { diario: string; html: string }[];
  materiais?: { diario: string; html: string }[];
}

/** Por que a janela visível do SUAP terminou sem o boletim. */
export type FalhaSuap =
  /** O aluno fechou a janela antes de terminar. */
  | { tipo: "fechada" }
  /** A busca deu erro (a janela mostrou o erro e se fechou sozinha). */
  | { tipo: "erro"; mensagem: string };

/**
 * Abre a janela do SUAP e espera o boletim. O núcleo Rust manda o pacote pelo
 * evento "suap:boletim" quando o script da janela consegue buscá-lo (depois
 * que o usuário entra no SUAP). Se a busca falhar ou o aluno fechar a janela,
 * chama `aoFalhar`, para o app não ficar esperando para sempre. Devolve uma
 * função para desistir da espera.
 */
export async function buscarBoletimNoSuap(
  servidor: string,
  aoReceber: (pacote: PacoteSuap) => void,
  completo = true,
  /** Semestres anteriores que o app já tem; sem a lista, nenhum anterior é buscado. */
  conhecidos: string[] | null = null,
  aoFalhar: (falha: FalhaSuap) => void = () => undefined,
): Promise<UnlistenFn> {
  const paradas: UnlistenFn[] = [];
  let terminou = false;
  const parar = () => {
    terminou = true;
    paradas.forEach((p) => p());
  };
  // Uma coisa só termina a espera: o boletim, o erro ou a janela fechada.
  const terminar = (fazer: () => void) => {
    if (terminou) return;
    parar();
    fazer();
  };
  paradas.push(await listen<PacoteSuap>("suap:boletim", (e) => terminar(() => aoReceber(e.payload))));
  paradas.push(
    await listen<string>("suap:sem_sessao", (e) => terminar(() => aoFalhar({ tipo: "erro", mensagem: String(e.payload) }))),
  );
  // A janela visível toma o lugar da escondida: um formulário aberto se perde.
  formularioAberto = false;
  paradas.push(await listen("suap:fechada", () => terminar(() => aoFalhar({ tipo: "fechada" }))));
  try {
    await invoke("abrir_suap", { servidor, completo, conhecidos });
  } catch (erro) {
    parar();
    throw erro;
  }
  return parar;
}

/** Executa um leitor; se ele falhar, devolve `null`. */
function tentar<T>(ler: () => T): T | null {
  try {
    return ler();
  } catch {
    return null;
  }
}

/**
 * Lê as páginas que a janela do SUAP entregou. O boletim é obrigatório (lança
 * `ErroBoletim` se não der para ler); horários, calendário e detalhamento são
 * bônus: o que não der para ler fica de fora.
 */
export function lerPacoteSuap(pacote: PacoteSuap): { boletim: BoletimSuap; extras: ExtrasSuap } {
  const boletim = lerBoletimSuap(pacote.boletim);
  return {
    boletim,
    extras: {
      ...lerPaginasDasTurmas(pacote),
      horarios: pacote.horarios ? tentar(() => lerHorariosSuap(pacote.horarios!)) : null,
      calendario: pacote.calendario ? tentar(() => lerCalendarioSuap(pacote.calendario!)) : null,
    },
  };
}

/** Semestres anteriores do pacote. Um período cujo boletim não dá para ler fica de fora. */
export function lerAnteriores(pacote: PacoteSuap): AnteriorSuap[] {
  return (pacote.anteriores ?? []).flatMap((periodo) => {
    const boletim = tentar(() => lerBoletimSuap(periodo.boletim));
    if (!boletim) return [];
    return [{
      boletim,
      extras: { ...lerPaginasDasTurmas(periodo), horarios: null, calendario: null },
      turmas: (periodo.dados ?? []).map(({ diario, html }) => ({ diario, turma: lerTurmaSuap(html, diario) })),
    }];
  });
}

/** O que vem de cada disciplina: "Detalhar", critérios, faltas por dia e materiais. */
function lerPaginasDasTurmas(pacote: Omit<PeriodoPacoteSuap, "boletim">): Omit<ExtrasSuap, "horarios" | "calendario"> {
  return {
      detalhes: (pacote.detalhes ?? []).flatMap(({ diario, html }) => {
        const detalhe = tentar(() => lerDetalheNotasSuap(html));
        return detalhe && detalhe.etapas.length > 0 ? [{ diario, detalhe }] : [];
      }),
      // Página sem a seção = o professor não preencheu: guarda vazio, para não buscar de novo.
      criterios: (pacote.turmas ?? []).map(({ diario, html }) => ({ diario, texto: lerCriteriosAvaliacao(html) ?? "" })),
      aulas: (pacote.aulas ?? []).map(({ diario, html }) => ({ diario, aulas: tentar(() => lerAulasMinistradas(html)) ?? [] })),
      materiais: (pacote.materiais ?? []).map(({ diario, html }) => ({ diario, materiais: tentar(() => lerMateriaisSuap(html)) ?? [] })),
  };
}

/**
 * Só existe uma janela do SUAP: a atualização e a leitura de uma mensagem
 * esperam a vez, para uma não derrubar a outra.
 */
let fila: Promise<unknown> = Promise.resolve();
function naFila<T>(fazer: () => Promise<T>): Promise<T> {
  const vez = fila.then(fazer, fazer);
  fila = vez.catch(() => undefined);
  return vez;
}

/** Resultado da busca escondida: o pacote, ou o motivo de não ter dado. */
export type RespostaSuapEscondido = { pacote: PacoteSuap } | { semSessao: string };

/** Tempo máximo esperando a janela escondida (o SUAP às vezes é lento). */
const ESPERA_ESCONDIDO_MS = 180_000;

/**
 * Atualiza sem aparecer: abre a janela do SUAP escondida, que aproveita a
 * sessão ainda aberta do site. Se o SUAP pedir login (sessão expirou),
 * devolve `{ semSessao: "login" }` e o app mostra o botão para entrar.
 */
export function buscarSuapEscondido(servidor: string, completo: boolean, conhecidos: string[]): Promise<RespostaSuapEscondido> {
  return naFila(() => buscarEscondido(servidor, completo, conhecidos));
}

function buscarEscondido(servidor: string, completo: boolean, conhecidos: string[]): Promise<RespostaSuapEscondido> {
  return new Promise((resolver, rejeitar) => {
    const paradas: UnlistenFn[] = [];
    let terminou = false;
    const terminar = (fazer: () => void) => {
      if (terminou) return;
      terminou = true;
      window.clearTimeout(relogio);
      paradas.forEach((parar) => parar());
      fazer();
    };
    const relogio = window.setTimeout(() => {
      void invoke("fechar_suap_escondido").catch(() => undefined);
      terminar(() => rejeitar(new Error("o SUAP demorou demais para responder")));
    }, ESPERA_ESCONDIDO_MS);

    void (async () => {
      try {
        paradas.push(await listen<PacoteSuap>("suap:boletim", (e) => terminar(() => resolver({ pacote: e.payload }))));
        paradas.push(await listen<string>("suap:sem_sessao", (e) => terminar(() => resolver({ semSessao: e.payload }))));
        await invoke("abrir_suap", { servidor, silencioso: true, completo, conhecidos });
      } catch (erro) {
        terminar(() => rejeitar(erro));
      }
    })();
  });
}

/** Opções do formulário de atividade complementar, lidas do próprio SUAP. */
export interface Opcao {
  valor: string;
  texto: string;
}
export interface FormularioAtividade {
  anos: Opcao[];
  /** Por que a lista de anos veio vazia (para mostrar ao aluno), ou "". */
  anosErro?: string;
  periodos: Opcao[];
  vinculacoes: Opcao[];
  tipos: Opcao[];
  /** Texto de ajuda do anexo, do SUAP ("pdf, png ou jpg. Tamanho máximo: 5Mb"). */
  ajudaAnexo: string;
}

/** O que o aluno preencheu no app, do jeito que o formulário do SUAP espera. */
export interface EnvioAtividade {
  ano: string;
  anoTexto: string;
  periodo: string;
  vinculacao: string;
  tipo: string;
  atividade: string;
  cargaHoraria: string;
  /** dd/mm/aaaa */
  dataInicio: string;
  dataFim: string;
  informacoes: string;
  anexo: { nome: string; tipo: string; base64: string };
}

export const CAMINHO_ATIVIDADE_COMPLEMENTAR = "/edu/solicitar_atividade_complementar/";

/**
 * Um formulário está aberto na janela escondida, esperando o aluno preencher.
 * Enquanto isso, a atualização automática do SUAP espera: só há uma janela.
 */
let formularioAberto = false;
export const temFormularioAberto = () => formularioAberto;

/**
 * Espera um evento do Rust com tempo máximo; desiste fechando a janela
 * escondida. `sinal` cancela a espera (o aluno saiu da tela antes).
 */
function esperar<T>(
  eventos: Record<string, (dado: unknown) => T>,
  iniciar: () => Promise<unknown>,
  limiteMs: number,
  sinal?: AbortSignal,
): Promise<T> {
  return new Promise((resolver, rejeitar) => {
    const paradas: UnlistenFn[] = [];
    let terminou = false;
    const terminar = (fazer: () => void) => {
      if (terminou) return;
      terminou = true;
      window.clearTimeout(relogio);
      paradas.forEach((p) => p());
      sinal?.removeEventListener("abort", cancelar);
      fazer();
    };
    const desistir = (motivo: string) => {
      if (terminou) return;
      // Só responde com a janela já fechada, para a próxima busca poder abrir a dela.
      const fim = () => terminar(() => rejeitar(new Error(motivo)));
      fecharFormulario().then(fim, fim);
    };
    const cancelar = () => desistir("cancelado");
    sinal?.addEventListener("abort", cancelar);
    const relogio = window.setTimeout(() => desistir("o SUAP demorou demais para responder"), limiteMs);
    void (async () => {
      try {
        for (const [nome, converter] of Object.entries(eventos)) {
          paradas.push(await listen(nome, (e) => terminar(() => resolver(converter(e.payload)))));
        }
        await iniciar();
      } catch (erro) {
        terminar(() => rejeitar(erro));
      }
    })();
  });
}

/**
 * Abre o formulário de atividade complementar do SUAP numa janela escondida
 * (com a sessão do aluno) e lê as opções de cada campo. `{ falha: "login" }`
 * = o SUAP pediu para entrar; outra falha traz o motivo.
 */
export function abrirFormularioAtividade(servidor: string): Promise<FormularioAtividade | { falha: string }> {
  return esperar<FormularioAtividade | { falha: string }>(
    {
      "suap:formulario": (dado) => {
        formularioAberto = true;
        return dado as FormularioAtividade;
      },
      // "login" = o SUAP pediu para entrar; outro texto = a página não veio como esperado.
      "suap:sem_sessao": (motivo) => ({ falha: String(motivo) }),
    },
    () => invoke("abrir_suap", { servidor, caminho: CAMINHO_ATIVIDADE_COMPLEMENTAR }),
    60_000,
  );
}

/** Manda o que o aluno preencheu; o SUAP responde se aceitou ou quais campos recusou. */
export function enviarAtividade(dados: EnvioAtividade): Promise<{ ok: boolean; mensagens: string[] }> {
  return esperar(
    { "suap:envio": (dado) => dado as { ok: boolean; mensagens: string[] } },
    () => invoke("suap_formulario_enviar", { dados }),
    120_000,
  );
}

/**
 * Abre escondido um formulário do SUAP que o app lê campo a campo (hoje, o
 * "Registrar Relatório" do estágio). Só aceita os caminhos conhecidos.
 * `{ falha: "login" }` = o SUAP pediu para entrar; outra falha traz o motivo.
 * `sinal` cancela: na fila, nem abre a janela; abrindo, fecha. Depois de
 * receber o formulário, quem chamou fecha com `fecharFormulario`.
 */
export function abrirFormularioGenerico(servidor: string, caminho: string, sinal: AbortSignal): Promise<FormularioSuap | { falha: string }> {
  if (!CAMINHO_RELATORIO_ESTAGIO.test(caminho)) return Promise.resolve({ falha: "formulário desconhecido" });
  return naFila(async () => {
    if (sinal.aborted) return { falha: "cancelado" };
    const resposta = await esperar<FormularioSuap | { falha: string }>(
      {
        "suap:formulario": (dado) => lerFormularioSuap(dado) ?? { falha: "sem_formulario" },
        "suap:sem_sessao": (motivo) => ({ falha: String(motivo) }),
      },
      () => invoke("abrir_suap", { servidor, caminho }),
      60_000,
      sinal,
    );
    // Sem formulário (ou se o aluno já saiu), a janela não pode ficar aberta segurando a vez.
    if ("falha" in resposta || sinal.aborted) await fecharFormulario().catch(() => undefined);
    else formularioAberto = true;
    return resposta;
  });
}

/** Manda o que o aluno preencheu no formulário genérico; o SUAP diz se aceitou. */
export function enviarFormularioGenerico(valores: ValoresFormulario): Promise<{ ok: boolean; mensagens: string[] }> {
  return esperar(
    { "suap:envio": (dado) => dado as { ok: boolean; mensagens: string[] } },
    () => invoke("suap_formulario_enviar", { dados: { generico: true, valores } }),
    120_000,
  );
}

/** Fecha o formulário escondido (ao sair da aba). */
export function fecharFormulario(): Promise<void> {
  formularioAberto = false;
  return invoke("fechar_suap_escondido");
}

/** Resultado de cada material pedido ao SUAP. */
export interface MaterialBaixado {
  indice: number;
  ok: boolean;
  /** Nome com que ficou na pasta. */
  arquivo?: string;
  /** "externo"/"pagina" = é um link ou página do SUAP (abrir no navegador); ou o motivo. */
  erro?: string;
}

/**
 * Baixa Materiais de Aula direto para a pasta da disciplina. Quem baixa é o
 * núcleo, com a sessão do SUAP que já está no app (o aluno entrou pela janela
 * do SUAP). `itens` traz o caminho do SUAP e o nome (sem extensão) com que o
 * arquivo fica na pasta. Termina com `null`, ou com "login" se o SUAP pediu
 * para entrar de novo.
 */
export async function baixarMateriaisSuap(
  servidor: string,
  raiz: string,
  pasta: string,
  itens: { caminho: string; nome: string }[],
  aoMaterial: (resultado: MaterialBaixado) => void,
): Promise<string | null> {
  const parar = await listen<MaterialBaixado>("suap:material", (e) => aoMaterial(e.payload));
  try {
    // A mesma identificação da webview em que o aluno entrou no SUAP (ver materiais_suap.rs).
    return await invoke<string | null>("suap_baixar_materiais", { servidor, raiz, pasta, itens, navegador: navigator.userAgent });
  } finally {
    parar();
  }
}

/**
 * O texto de uma mensagem, lido na janela escondida do SUAP. Só quando o
 * aluno abre a mensagem: a página pode marcá-la como lida no SUAP.
 * `{ falha: "login" }` = o SUAP pediu para entrar de novo.
 */
export function buscarMensagemSuap(servidor: string, id: string): Promise<{ texto: string } | { falha: string }> {
  return naFila(async () => {
    try {
      return await esperar<{ texto: string } | { falha: string }>(
        {
          "suap:formulario": (dado) => ({ texto: String((dado as { mensagem?: string }).mensagem ?? "") }),
          "suap:sem_sessao": (motivo) => ({ falha: String(motivo) }),
        },
        () => invoke("abrir_suap", { servidor, caminho: `/-/comunicacao/comunicador/mensagem/${id}/` }),
        60_000,
      );
    } finally {
      await fecharFormulario().catch(() => undefined);
    }
  });
}
