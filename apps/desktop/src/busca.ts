/**
 * O que a busca em tudo procura: junta o que já está no computador (banco,
 * pasta de materiais e última leitura do Moodle). O chat é perguntado ao
 * Moodle na hora, porque não é guardado.
 */
import type { TFunction } from "i18next";
import {
  calendario,
  casarDisciplinaMoodle,
  configuracao,
  disciplinas as repoDisciplinas,
  emails as repoEmails,
  horarios as repoHorarios,
  iniciaisDaMateria,
  juntarPessoas,
  lerAtividadesGuardadas,
  mensagensSuap,
  PASTA_SEM_DISCIPLINA,
  pastaDaDisciplina,
  subtarefas as repoSubtarefas,
  tarefas as repoTarefas,
  textoDoChat,
  type Banco,
  type Disciplina,
  type Email,
  type ItemBusca,
  type PessoaDaSala,
  type Semestre,
} from "@better-student/shared";
import { formatarData, formatarDataCompleta, formatarDataEmail, formatarNota, formatarPrazo } from "./formatos";
import * as arquivos from "./materiais";
import { lerMensagens } from "./mensagens";
import { estaConectado, lerSiteMoodle } from "./moodle/api";
import { lerCacheMoodle } from "./moodle/cache";
import { abrirChat, chatDeExemplo, type Chat } from "./moodle/chat";
import type { AlvoChat } from "./telas/ChatMoodle";
import type { Aba } from "./telas/Configuracoes";

/** Para onde um resultado leva. */
export interface DestinoBusca {
  secao: "inicio" | "moodle" | "materias" | "materiais" | "mensagens" | "chat" | "email" | "faltas" | "notas" | "agenda" | "grade" | "suap" | "configuracoes";
  /** Matéria, e-mail ou mensagem a abrir. */
  alvo?: string;
  /** Item a pulsar ao chegar. */
  destaque?: string[];
  chat?: AlvoChat;
  /** Aba de Configurações. */
  aba?: Aba;
  /** Dia a abrir na Agenda. */
  dia?: string;
  /** Semestre anterior a mostrar; sem ele, o atual. */
  semestreId?: string;
}

export type ItemApp = ItemBusca<DestinoBusca>;

const TELAS: DestinoBusca["secao"][] = ["inicio", "moodle", "materias", "materiais", "mensagens", "chat", "email", "faltas", "notas", "agenda", "grade", "suap", "configuracoes"];

/** As opções de Configurações, pelos textos que já estão na tela. */
const OPCOES: { aba: Aba; titulo: string; dica?: string }[] = [
  { aba: "geral", titulo: "config.instituicao.titulo", dica: "config.instituicao.dica" },
  { aba: "geral", titulo: "config.contas.titulo", dica: "config.contas.dica" },
  { aba: "geral", titulo: "config.atualizacao.titulo", dica: "config.atualizacao.dica" },
  { aba: "geral", titulo: "config.inicio.titulo", dica: "config.inicio.dica" },
  { aba: "geral", titulo: "config.aparencia.titulo", dica: "config.aparencia.tema" },
  { aba: "notificacoes", titulo: "config.windows.titulo", dica: "config.windows.dica" },
  { aba: "notificacoes", titulo: "config.mensagens.titulo", dica: "config.mensagens.dica" },
  { aba: "notificacoes", titulo: "config.notificacoes.titulo", dica: "config.notificacoes.dica" },
  { aba: "materiais", titulo: "config.materiais.titulo", dica: "config.materiais.dica" },
];

const junto = (...partes: (string | number | null | undefined)[]) => partes.filter((x) => x !== null && x !== undefined && x !== "").join(" · ");
const nomeDia = (dia: number) => new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(new Date(2026, 1, 1 + dia));
const apelidos = (d: Disciplina) => [d.nome, d.sigla, d.suap?.codigo, ...iniciaisDaMateria(d.nome)].filter(Boolean).join(" ");

/** Tudo o que dá para achar sem internet. Uma fonte que falhar não derruba as outras. */
export async function montarItens(banco: Banco, t: TFunction, atual: Semestre, semestres: readonly Semestre[]): Promise<ItemApp[]> {
  const lista = await repoDisciplinas.listar(banco, atual.id);
  const porId = new Map(lista.map((d) => [d.id, d]));
  const fontes: Promise<ItemApp[]>[] = [
    Promise.resolve(telas(t)),
    Promise.resolve(lista.flatMap((d) => daMateria(t, d))),
    daGrade(banco, t, atual, porId),
    dasTarefas(banco, t, porId),
    doMoodle(banco, lista),
    daPasta(banco, t, lista),
    doCalendario(banco, t, atual),
    dasMensagens(banco),
    dosEmails(banco),
    dasHoras(banco, t),
    ...semestres.filter((s) => s.id !== atual.id).map((s) => doAnterior(banco, t, s)),
  ];
  const prontas = await Promise.allSettled(fontes);
  return prontas.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

function telas(t: TFunction): ItemApp[] {
  return [
    ...TELAS.map((secao): ItemApp => ({ id: `tela:${secao}`, grupo: "telas", titulo: t(`menu.${secao}`), destino: { secao } })),
    ...OPCOES.map(
      (o): ItemApp => ({ id: `opcao:${o.titulo}`, grupo: "telas", titulo: t(o.titulo), detalhe: t("menu.configuracoes"), texto: o.dica ? t(o.dica) : "", destino: { secao: "configuracoes", aba: o.aba } }),
    ),
  ];
}

/** A matéria e o que está nela: telas, avaliações, faltas e materiais do SUAP. */
function daMateria(t: TFunction, d: Disciplina): ItemApp[] {
  const materia = apelidos(d);
  const destaque = [`disciplina:${d.id}`];
  const criterios = d.criterios.editados ?? d.criterios.suap ?? "";
  const media = d.suap?.mfd ?? d.suap?.media ?? null;
  // Dias com falta, só os que já aconteceram (o app conta em dias).
  const faltou = (d.suap?.aulas ?? []).filter((a) => !a.prevista && a.faltas > 0);
  return [
    { id: `m:${d.id}`, grupo: "materias", titulo: d.nome, detalhe: junto(d.suap?.codigo, d.professor), materia, texto: criterios, destino: { secao: "materias", alvo: d.id } },
    { id: `ma:${d.id}`, grupo: "materias", titulo: t("busca.atividadesDe", { nome: d.nome }), materia, destino: { secao: "moodle", alvo: d.id } },
    { id: `mm:${d.id}`, grupo: "materiais", titulo: t("busca.materiaisDe", { nome: d.nome }), materia, destino: { secao: "materiais", alvo: d.id, destaque: [`pasta:${d.id}`] } },
    { id: `mn:${d.id}`, grupo: "notas", titulo: t("busca.notasDe", { nome: d.nome }), detalhe: junto(media !== null ? t("busca.media", { nota: formatarNota(media) }) : null, d.suap?.situacao), materia, destino: { secao: "notas", destaque } },
    { id: `mf:${d.id}`, grupo: "faltas", titulo: t("busca.faltasDe", { nome: d.nome }), detalhe: d.suap?.aulas ? t("busca.diasDeFalta", { count: faltou.length }) : undefined, materia, destino: { secao: "faltas", destaque } },
    ...faltou.map((a): ItemApp => ({ id: `f:${d.id}:${a.data}`, grupo: "faltas", titulo: t("busca.faltou", { data: formatarDataCompleta(a.data) }), detalhe: d.nome, materia, destino: { secao: "faltas", destaque } })),
    ...(d.suap?.detalhe?.etapas ?? []).flatMap((e) =>
      e.avaliacoes.map(
        (a, i): ItemApp => ({
          id: `a:${d.id}:${e.numero}:${i}`,
          grupo: "notas",
          titulo: junto(a.sigla, a.descricao || a.tipo),
          detalhe: junto(d.nome, a.data ? formatarData(a.data) : null, a.nota !== null ? t("busca.nota", { nota: formatarNota(a.nota) }) : t("busca.semNota")),
          texto: a.tipo ?? "",
          materia,
          destino: { secao: "notas", destaque },
        }),
      ),
    ),
    ...(d.suap?.materiais ?? []).map(
      (m): ItemApp => ({
        id: `ms:${d.id}:${m.id}`,
        grupo: "materiais",
        titulo: m.descricao,
        detalhe: junto(d.nome, "SUAP", m.data ? formatarData(m.data) : null),
        materia,
        destino: { secao: "materiais", alvo: d.id, destaque: [`material:${m.descricao}`, `pasta:${d.id}`] },
      }),
    ),
  ];
}

async function daGrade(banco: Banco, t: TFunction, semestre: Semestre, porId: ReadonlyMap<string, Disciplina>): Promise<ItemApp[]> {
  return (await repoHorarios.listarDoSemestre(banco, semestre.id)).flatMap((h) => {
    const d = porId.get(h.disciplinaId);
    if (!d) return [];
    return [
      {
        id: `h:${h.id}`,
        grupo: "grade",
        titulo: `${nomeDia(h.diaSemana)}, ${h.inicio}–${h.fim}`,
        detalhe: junto(d.nome, h.sala),
        texto: `${t("menu.grade")} ${d.professor ?? ""}`,
        materia: apelidos(d),
        destino: { secao: "grade", destaque: [`horario:${h.id}`] },
      },
    ];
  });
}

async function dasTarefas(banco: Banco, t: TFunction, porId: ReadonlyMap<string, Disciplina>): Promise<ItemApp[]> {
  const [tarefas, subs] = await Promise.all([repoTarefas.listar(banco), repoSubtarefas.listar(banco)]);
  return tarefas.map((x) => {
    const d = x.disciplinaId ? porId.get(x.disciplinaId) : undefined;
    const origem = x.origem === "moodle" ? "Moodle" : x.suapChave ? "SUAP" : null;
    return {
      id: `t:${x.id}`,
      grupo: x.concluidaEm ? "concluidas" : "pendentes",
      titulo: x.titulo,
      detalhe: junto(t(`agenda.tipos.${x.tipo}`), d?.nome, x.prazo ? formatarPrazo(x.prazo, new Date()) : null, origem),
      texto: [x.descricao ?? "", ...subs.filter((s) => s.tarefaId === x.id).map((s) => s.titulo)].join(" "),
      materia: d ? apelidos(d) : undefined,
      // Pendente aparece em Atividades; concluída, só na Agenda, no dia dela.
      destino: x.concluidaEm
        ? { secao: "agenda", dia: x.prazo ? diaLocal(x.prazo) : undefined, destaque: [`titulo:${x.titulo}`] }
        : { secao: "moodle", destaque: [`tarefa:${x.id}`] },
    };
  });
}

function diaLocal(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function doMoodle(banco: Banco, lista: readonly Disciplina[]): Promise<ItemApp[]> {
  const cache = await lerCacheMoodle(banco);
  return (cache?.salas ?? []).flatMap((sala) => {
    const d = casarDisciplinaMoodle(sala, lista);
    const materia = `${d ? apelidos(d) : ""} ${sala.nome} ${sala.sigla}`;
    const nome = d?.nome ?? sala.nome;
    return [
      ...(d ? [] : [{ id: `s:${sala.id}`, grupo: "materias", titulo: sala.nome, detalhe: "Moodle", materia, destino: { secao: "moodle" } } satisfies ItemApp]),
      ...(cache!.arquivos[sala.id] ?? []).map(
        (a): ItemApp => ({
          id: `am:${sala.id}:${a.url}:${a.nome}`,
          grupo: "materiais",
          titulo: a.nome,
          detalhe: junto(nome, "Moodle", a.secao),
          texto: a.recurso,
          materia,
          destino: d ? { secao: "materiais", alvo: d.id, destaque: [`material:${a.nome}`, `pasta:${d.id}`] } : { secao: "moodle" },
        }),
      ),
      ...(cache!.notas[sala.id] ?? []).map(
        (n): ItemApp => ({
          id: `nm:${sala.id}:${n.id}`,
          grupo: "notas",
          titulo: n.nome,
          detalhe: junto(nome, "Moodle", n.nota !== null ? `${formatarNota(n.nota)}${n.maxima !== null ? ` / ${formatarNota(n.maxima)}` : ""}` : null),
          materia,
          destino: d ? { secao: "notas", destaque: [`disciplina:${d.id}`] } : { secao: "moodle" },
        }),
      ),
    ];
  });
}

/** Os arquivos que já estão na pasta de materiais. */
async function daPasta(banco: Banco, t: TFunction, lista: readonly Disciplina[]): Promise<ItemApp[]> {
  const nomes = [...lista.map((d) => pastaDaDisciplina(d.nome)), PASTA_SEM_DISCIPLINA];
  const pastas = arquivos.materiaisDisponivel()
    ? await arquivos.listar(await arquivos.lerPastaMateriais(banco), nomes)
    : import.meta.env.DEV
      ? (await import("./exemplosMateriais")).pastasDeExemplo(nomes)
      : [];
  return pastas.flatMap((p) => {
    const d = lista.find((x) => pastaDaDisciplina(x.nome) === p.pasta);
    return p.arquivos.map(
      (a): ItemApp => ({
        id: `ar:${p.pasta}:${a.nome}`,
        grupo: "materiais",
        titulo: a.nome,
        detalhe: junto(d?.nome ?? t("materiais.semDisciplina"), t("busca.noComputador")),
        materia: d ? apelidos(d) : undefined,
        destino: { secao: "materiais", alvo: d?.id, destaque: [`material:${a.nome}`] },
      }),
    );
  });
}

async function doCalendario(banco: Banco, t: TFunction, semestre: Semestre): Promise<ItemApp[]> {
  return (await calendario.listar(banco, semestre.id)).map((e) => ({
    id: `e:${e.id}`,
    grupo: "calendario",
    titulo: e.titulo,
    detalhe: e.dataInicio === e.dataFim ? formatarDataCompleta(e.dataInicio) : t("semestre.periodo", { inicio: formatarDataCompleta(e.dataInicio), fim: formatarDataCompleta(e.dataFim) }),
    destino: { secao: "agenda", dia: e.dataInicio },
  }));
}

async function dasMensagens(banco: Banco): Promise<ItemApp[]> {
  const [lista, textos] = await Promise.all([lerMensagens(banco), mensagensSuap.textos(banco)]);
  return lista.map((m) => ({
    id: `sm:${m.id}`,
    grupo: "mensagens",
    titulo: m.assunto,
    detalhe: junto(m.remetente, m.data ? formatarDataEmail(m.data) : null),
    texto: textoDoChat(textos.get(m.id) ?? ""),
    destino: { secao: "mensagens", alvo: m.id },
  }));
}

async function dosEmails(banco: Banco): Promise<ItemApp[]> {
  const conta = await configuracao.ler<string>(banco, "emailInstitucional");
  const lista: Email[] = arquivos.materiaisDisponivel()
    ? conta
      ? await repoEmails.listar(banco, conta)
      : []
    : import.meta.env.DEV
      ? (await import("./email/exemplos")).emailsDeExemplo()
      : [];
  return lista.map((e) => ({
    id: `em:${e.id}`,
    grupo: "emails",
    titulo: e.assunto,
    detalhe: junto(e.de.nome, formatarDataEmail(e.data)),
    texto: `${e.de.email} ${e.corpo}`,
    destino: { secao: "email", alvo: e.id },
  }));
}

async function dasHoras(banco: Banco, t: TFunction): Promise<ItemApp[]> {
  const guardadas = await lerAtividadesGuardadas(banco);
  return (guardadas?.dados.lancamentos ?? []).map((l) => ({
    id: `hc:${l.id}`,
    grupo: "horas",
    titulo: l.atividade,
    detalhe: junto(l.tipo, l.periodo, l.horas !== null ? t("busca.horas", { horas: formatarNota(l.horas) }) : null),
    texto: `${t("menu.suap")} ${l.motivo ?? ""}`,
    destino: { secao: "suap", destaque: [`horas:${l.id}`] },
  }));
}

/** Semestre anterior: as matérias e os materiais do SUAP. */
async function doAnterior(banco: Banco, t: TFunction, s: Semestre): Promise<ItemApp[]> {
  return (await repoDisciplinas.listar(banco, s.id)).flatMap((d) => {
    const media = d.suap?.mfd ?? d.suap?.media ?? null;
    const materia = apelidos(d);
    return [
      {
        id: `ant:${d.id}`,
        grupo: "anteriores",
        titulo: d.nome,
        detalhe: junto(s.nome, d.professor, media !== null ? t("busca.media", { nota: formatarNota(media) }) : null, d.suap?.situacao),
        materia,
        destino: { secao: "materias", semestreId: s.id, alvo: d.id },
      },
      ...(d.suap?.materiais ?? []).map(
        (m): ItemApp => ({
          id: `antm:${d.id}:${m.id}`,
          grupo: "anteriores",
          titulo: m.descricao,
          detalhe: junto(s.nome, d.nome, "SUAP"),
          materia,
          destino: { secao: "materiais", semestreId: s.id, alvo: d.id, destaque: [`material:${m.descricao}`] },
        }),
      ),
    ] satisfies ItemApp[];
  });
}

// ---------- Chat do Moodle: perguntado na hora ----------

interface PessoaBuscada {
  id: number;
  nome: string;
  foto: string | null;
}

/** Abre o chat para a busca; `null` = Moodle não conectado. */
export async function chatParaBusca(banco: Banco): Promise<Chat | null> {
  if (chatDeExemplo) return abrirChat("exemplo");
  const site = await lerSiteMoodle(banco);
  return site && (await estaConectado(site)) ? abrirChat(site) : null;
}

/** Conversas e pessoas das salas, uma vez por abertura da busca. */
export async function pessoasEConversas(chat: Chat, banco: Banco, semestre: Semestre): Promise<ItemApp[]> {
  const conversas = await chat.conversas();
  const com = new Map(conversas.flatMap((c) => (c.tipo === "pessoa" ? c.pessoas.filter((p) => p.id !== chat.euId).map((p) => [p.id, c.id] as const) : [])));
  const [salas, lista] = await Promise.all([chat.salas(), repoDisciplinas.listar(banco, semestre.id)]);
  const porSala = new Map<number, PessoaDaSala[]>();
  await Promise.all(
    salas.map(async (s) => {
      const p = await chat.participantes(s.id).catch(() => null);
      if (p) porSala.set(s.id, p);
    }),
  );
  const nomeDaSala = (id: number) => {
    const s = salas.find((x) => x.id === id);
    return s ? (casarDisciplinaMoodle(s, lista)?.nome ?? s.nome) : "";
  };
  return [
    ...conversas.map(
      (c): ItemApp => ({
        id: `c:${c.id}`,
        grupo: "conversas",
        titulo: c.nome,
        detalhe: c.ultima?.texto.slice(0, 90),
        destino: { secao: "chat", chat: { nome: c.nome, foto: c.pessoas.find((p) => p.id !== chat.euId)?.foto ?? null, conversaId: c.id } },
      }),
    ),
    ...juntarPessoas(porSala, chat.euId)
      .filter((p) => !p.contas.some((id) => com.has(id)))
      .map((p) => itemPessoa(p, p.salas.map(nomeDaSala).join(", "))),
  ];
}

function itemPessoa(p: PessoaBuscada, detalhe?: string): ItemApp {
  return { id: `p:${p.id}`, grupo: "pessoas", titulo: p.nome, detalhe, destino: { secao: "chat", chat: { nome: p.nome, foto: p.foto, pessoaId: p.id } } };
}

/** Texto das mensagens e pessoas de fora das salas: a busca do próprio Moodle. */
export async function procurarNoChat(chat: Chat, consulta: string): Promise<ItemApp[]> {
  const [mensagens, pessoas] = await Promise.all([chat.procurarMensagens(consulta).catch(() => []), chat.procurar(consulta).catch(() => [])]);
  return [
    ...mensagens.map(
      (m): ItemApp => ({ id: `cm:${m.id}`, grupo: "chat", titulo: m.texto.slice(0, 120), detalhe: m.nome, destino: { secao: "chat", chat: { nome: m.nome, foto: null, conversaId: m.conversaId } } }),
    ),
    ...pessoas.filter((p) => !p.conversaId).map((p) => itemPessoa(p)),
  ];
}
