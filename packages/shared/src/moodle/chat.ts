/**
 * Chat do Moodle: leitores das respostas de `core_message_*`.
 *
 * As conversas não são guardadas no banco: são de duas pessoas, e o Moodle já
 * as guarda. O app só mostra o que acabou de buscar.
 */
import { decodificarEntidades } from "../importacao/html.ts";
import { conferirResposta } from "./moodle.ts";

export interface PessoaChat {
  id: number;
  nome: string;
  /** Ligada ao Moodle agora; `null` = a pessoa não mostra. */
  online: boolean | null;
  /** Endereço da foto no Moodle; `null` = sem foto (a figura padrão). */
  foto: string | null;
}

export interface MensagemChat {
  id: number;
  de: number;
  texto: string;
  /** O HTML, só quando tem formatação (títulos, botões, imagens...); senão, `texto` basta. */
  html: string | null;
  /** ISO 8601. */
  data: string;
}

export interface ConversaChat {
  id: number;
  /** Conversa comum, de grupo, ou as anotações da pessoa para si mesma. */
  tipo: "pessoa" | "grupo" | "eu";
  nome: string;
  pessoas: PessoaChat[];
  naoLidas: number;
  /** O aluno silenciou esta conversa no Moodle. */
  silenciada: boolean;
  ultima: MensagemChat | null;
}

interface PessoaBruta {
  id?: number;
  fullname?: string;
  isonline?: boolean | null;
  profileimageurl?: string;
}
interface MensagemBruta {
  id?: number;
  useridfrom?: number;
  text?: string;
  timecreated?: number;
}

/** O Moodle manda HTML; no app a conversa é texto puro (nada é interpretado). */
export function textoDoChat(html: string): string {
  const semTags = html
    .replace(/\r?\n/g, " ")
    .replace(/<br\s*\/?>[ \t]*/gi, "\n")
    .replace(/<\/(p|div|li|h\d|blockquote)>\s*/gi, "\n")
    .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/gi, "$1")
    .replace(/<[^>]+>/g, "");
  return decodificarEntidades(semTags)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * O HTML a mostrar, ou `null` quando é só texto corrido. Scripts e o que muda
 * a página saem aqui; o resto é mostrado num quadro isolado, sem scripts.
 */
export function formatacaoDoChat(html: string): string | null {
  const limpo = html
    .replace(/<(script|style|iframe|object|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?(script|meta|base|link|iframe|object|embed)\b[^>]*>/gi, "")
    .trim();
  // Carinhas do Moodle são imagens pequenas; o texto alternativo já as mostra.
  const semCarinhas = limpo.replace(/<img\b[^>]*\bemoticon\b[^>]*>/gi, "");
  const simples = /^(p|br|div|span)$/i;
  const rico = [...semCarinhas.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)].some(([, tag, atributos]) => {
    if (tag!.toLowerCase() === "a") {
      // Link que mostra o próprio endereço é texto; com outro texto, é um botão.
      return true;
    }
    return !simples.test(tag!) || /\bstyle\s*=/i.test(atributos!);
  });
  if (!rico) return null;
  // Endereço escrito na mensagem: o Moodle o transforma em link sozinho.
  const soEnderecos = semCarinhas.replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([^<]*)<\/a>/gi, (tudo, href: string, texto: string) =>
    decodificarEntidades(href) === decodificarEntidades(texto).trim() ? texto : tudo,
  );
  return soEnderecos !== semCarinhas && formatacaoDoChat(soEnderecos) === null ? null : limpo;
}

/** O contrário: o que a pessoa digitou, para o Moodle não ler "<" como tag. */
export function textoParaEnviar(texto: string): string {
  return texto.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function lerPessoa(p: PessoaBruta): PessoaChat {
  const foto = p.profileimageurl ?? "";
  return {
    id: p.id ?? 0,
    nome: textoDoChat(p.fullname ?? ""),
    online: p.isonline ?? null,
    // As figuras padrão vêm do tema; só fotos enviadas têm endereço de arquivo.
    foto: /\/pluginfile\.php\//.test(foto) ? foto : null,
  };
}

function lerMensagem(m: MensagemBruta): MensagemChat {
  return {
    id: m.id ?? 0,
    de: m.useridfrom ?? 0,
    texto: textoDoChat(m.text ?? ""),
    html: formatacaoDoChat(m.text ?? ""),
    data: new Date((m.timecreated ?? 0) * 1000).toISOString(),
  };
}

/** `core_message_get_conversations`, das mais recentes para as mais antigas. */
export function lerConversas(resposta: unknown, euId: number): ConversaChat[] {
  const r = conferirResposta<{
    conversations?: {
      id?: number;
      name?: string;
      type?: number;
      unreadcount?: number | null;
      ismuted?: boolean;
      members?: PessoaBruta[];
      messages?: MensagemBruta[];
    }[];
  }>(resposta);
  return (r?.conversations ?? [])
    .map((c): ConversaChat => {
      const pessoas = (c.members ?? []).map(lerPessoa);
      const tipo = c.type === 2 ? "grupo" : c.type === 3 ? "eu" : "pessoa";
      const outra = pessoas.find((p) => p.id !== euId) ?? pessoas[0];
      const mensagens = (c.messages ?? []).map(lerMensagem).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
      return {
        id: c.id ?? 0,
        tipo,
        nome: tipo === "grupo" ? textoDoChat(c.name ?? "") : (outra?.nome ?? ""),
        pessoas,
        naoLidas: c.unreadcount ?? 0,
        silenciada: !!c.ismuted,
        ultima: mensagens[0] ?? null,
      };
    })
    .filter((c) => c.id > 0)
    .sort((a, b) => (b.ultima?.data ?? "").localeCompare(a.ultima?.data ?? ""));
}

/** `core_message_get_conversation_messages`, na ordem em que foram escritas. */
export function lerMensagensChat(resposta: unknown): { mensagens: MensagemChat[]; pessoas: PessoaChat[] } {
  const r = conferirResposta<{ messages?: MensagemBruta[]; members?: PessoaBruta[] }>(resposta);
  return {
    mensagens: (r?.messages ?? []).map(lerMensagem).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id),
    pessoas: (r?.members ?? []).map(lerPessoa),
  };
}

/** Junta mensagens já na tela com as que chegaram, sem repetir. */
export function juntarMensagens(atuais: readonly MensagemChat[], novas: readonly MensagemChat[]): MensagemChat[] {
  const porId = new Map([...atuais, ...novas].map((m) => [m.id, m]));
  return [...porId.values()].sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
}

/** Pessoa achada na busca, com a conversa que já existe com ela (se existir). */
export interface PessoaAchada extends PessoaChat {
  conversaId: number | null;
}

/** `core_message_message_search_users`: contatos primeiro. */
export function lerPessoasAchadas(resposta: unknown): PessoaAchada[] {
  type Bruta = PessoaBruta & { conversations?: { id?: number; type?: number }[] };
  const r = conferirResposta<{ contacts?: Bruta[]; noncontacts?: Bruta[] }>(resposta);
  return [...(r?.contacts ?? []), ...(r?.noncontacts ?? [])].map((p) => ({
    ...lerPessoa(p),
    conversaId: p.conversations?.find((c) => c.type === 1)?.id ?? null,
  }));
}

/** A última mensagem já avisada de cada conversa (só números; o texto não é guardado). */
export type ChatVisto = Record<string, number>;

/**
 * Conversas com mensagem nova de outra pessoa desde a última vez. Na primeira
 * (`visto` nulo) nada é novo: seria avisar de mensagens antigas.
 */
export function novasDoChat(conversas: readonly ConversaChat[], euId: number, visto: ChatVisto | null): { novas: ConversaChat[]; visto: ChatVisto } {
  const depois: ChatVisto = { ...visto };
  const novas: ConversaChat[] = [];
  for (const c of conversas) {
    if (!c.ultima) continue;
    const antes = visto?.[c.id] ?? 0;
    depois[c.id] = Math.max(antes, c.ultima.id);
    if (visto && c.ultima.id > antes && c.ultima.de !== euId && c.naoLidas > 0 && !c.silenciada) novas.push(c);
  }
  return { novas, visto: depois };
}

/** Uma mensagem achada pela busca do Moodle. */
export interface MensagemAchada {
  id: number;
  conversaId: number;
  nome: string;
  texto: string;
}

/** `core_message_data_for_messagearea_search_messages`. */
export function lerMensagensAchadas(resposta: unknown): MensagemAchada[] {
  const r = conferirResposta<{ contacts?: { messageid?: number | null; conversationid?: number | null; fullname?: string; lastmessage?: string | null }[] }>(resposta);
  return (r?.contacts ?? []).flatMap((c) =>
    c.conversationid ? [{ id: c.messageid ?? 0, conversaId: c.conversationid, nome: textoDoChat(c.fullname ?? ""), texto: textoDoChat(c.lastmessage ?? "") }] : [],
  );
}

/** `core_message_send_instant_messages`: a conversa nova, ou o motivo da recusa. */
export function lerEnvio(resposta: unknown): { conversaId: number } | { erro: string } {
  const r = conferirResposta<{ msgid?: number; conversationid?: number; errormessage?: string }[]>(resposta);
  const [envio] = Array.isArray(r) ? r : [];
  if (!envio || (envio.msgid ?? -1) < 0 || !envio.conversationid) return { erro: textoDoChat(envio?.errormessage ?? "") };
  return { conversaId: envio.conversationid };
}

/** O limite de uma mensagem no Moodle. */
export const TAMANHO_MAXIMO_CHAT = 4096;

/** Cores dos botões, todas com letra branca legível. */
export const CORES_BOTAO = ["#3b5bdb", "#2b8a3e", "#c92a2a", "#a61e4d", "#5f3dc4", "#495057"] as const;

/** Algo além do texto. Tudo já está na internet: o chat do Moodle não recebe arquivos. */
export type AnexoChat =
  | { tipo: "botao"; rotulo: string; endereco: string; cor: string }
  | { tipo: "arquivo"; rotulo: string; endereco: string }
  | { tipo: "imagem" | "video" | "audio"; endereco: string };

/** Endereço `https` completo; `null` = não serve. Sem "https://", o app põe. */
export function enderecoSeguro(digitado: string): string | null {
  const limpo = digitado.trim();
  if (!limpo || /\s/.test(limpo)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(limpo) ? limpo : `https://${limpo}`);
    // Usuário e senha no endereço servem para disfarçar o site de verdade.
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const paraAtributo = (texto: string) => textoParaEnviar(texto).replace(/"/g, "&quot;");

/** Nome do arquivo no fim do endereço; "" = o endereço não tem um. */
export function nomeDoArquivo(endereco: string): string {
  try {
    const ultimo = decodeURIComponent(new URL(endereco).pathname.split("/").at(-1) ?? "");
    return /\.[a-z0-9]{2,5}$/i.test(ultimo) ? ultimo.slice(0, 60) : "";
  } catch {
    return "";
  }
}

/**
 * Marcas de formatação: `**negrito**`, linha com "# " (título) e linhas com
 * "- " (lista). O negrito precisa estar solto, para um `a**b**c` de código não
 * virar negrito. `rico: false` = não tem marca, vai como texto comum.
 */
export function formatarTexto(texto: string): { html: string; rico: boolean } {
  let rico = false;
  const linha = (l: string) =>
    textoParaEnviar(l).replace(/(^|[^\w*])\*\*(\S(?:[^*\n]*\S)?)\*\*(?![\w*])/g, (_, antes: string, dentro: string) => {
      rico = true;
      return `${antes}<strong>${dentro}</strong>`;
    });
  const partes: string[] = [];
  let paragrafo: string[] = [];
  let itens: string[] = [];
  const fechar = () => {
    if (paragrafo.length) partes.push(`<p>${paragrafo.join("<br>")}</p>`);
    if (itens.length) partes.push(`<ul>${itens.map((x) => `<li>${x}</li>`).join("")}</ul>`);
    paragrafo = [];
    itens = [];
  };
  for (const l of texto.trim().split(/\r?\n/)) {
    const titulo = /^# +(\S.*)$/.exec(l);
    const item = /^- +(\S.*)$/.exec(l);
    if (titulo) {
      fechar();
      rico = true;
      partes.push(`<h3>${linha(titulo[1]!)}</h3>`);
    } else if (item) {
      if (paragrafo.length) fechar();
      rico = true;
      itens.push(linha(item[1]!));
    } else {
      if (itens.length) fechar();
      paragrafo.push(linha(l));
    }
  }
  fechar();
  return rico ? { html: partes.join(""), rico } : { html: textoParaEnviar(texto), rico };
}

/** O que vai para o Moodle: o texto e, se houver, o anexo. "" = nada a enviar. */
export function montarMensagem(texto: string, anexo: AnexoChat | null): string {
  const { html, rico } = formatarTexto(texto);
  if (!anexo) return html;
  const antes = !html ? "" : rico ? html : `<p>${html.replace(/\r?\n/g, "<br>")}</p>`;
  const url = paraAtributo(anexo.endereco);
  switch (anexo.tipo) {
    case "imagem":
      return `${antes}<img src="${url}" alt="Imagem" style="max-width:100%;">`;
    case "video":
      // O link de dentro aparece onde o vídeo não puder tocar (e na prévia da conversa).
      return `${antes}<video src="${url}" controls="controls" preload="metadata" width="320"><a href="${url}">Vídeo</a></video>`;
    case "audio":
      return `${antes}<audio src="${url}" controls="controls" preload="metadata"><a href="${url}">Áudio</a></audio>`;
    case "arquivo":
      return `${antes}<a href="${url}" style="display:inline-block;border:1px solid #868e96;padding:8px 14px;border-radius:6px;text-decoration:none;">Arquivo: ${textoParaEnviar(anexo.rotulo)}</a>`;
    case "botao": {
      const cor = (CORES_BOTAO as readonly string[]).includes(anexo.cor) ? anexo.cor : CORES_BOTAO[0];
      return `${antes}<a href="${url}" style="display:inline-block;background:${cor};color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:bold;">${textoParaEnviar(anexo.rotulo)}</a>`;
    }
  }
}

/** Alguém de uma sala do Moodle. */
export interface PessoaDaSala {
  id: number;
  nome: string;
  foto: string | null;
  professor: boolean;
  /** Último uso do Moodle, em segundos; 0 = o Moodle não mostra. */
  ultimoAcesso: number;
}

/** Pessoa das salas do aluno, com as salas em comum. */
export interface PessoaConhecida extends PessoaDaSala {
  salas: number[];
  /** Todas as contas dela no Moodle; a primeira (igual a `id`) é a mais usada. */
  contas: number[];
}

/** `core_enrol_get_enrolled_users`: só o que a lista mostra (nada de e-mail ou telefone). */
export function lerParticipantes(resposta: unknown): PessoaDaSala[] {
  const r = conferirResposta<(PessoaBruta & { roles?: { shortname?: string }[]; lastaccess?: number })[]>(resposta);
  return (Array.isArray(r) ? r : []).map((p) => {
    const { id, nome, foto } = lerPessoa(p);
    // "editingteacher" e "teacher" são os papéis de professor do Moodle.
    return { id, nome, foto, professor: (p.roles ?? []).some((x) => /teacher$/.test(x.shortname ?? "")), ultimoAcesso: Number(p.lastaccess) || 0 };
  });
}

/** Junta as salas: cada pessoa uma vez, sem o próprio aluno; professores primeiro. */
export function juntarPessoas(porSala: ReadonlyMap<number, readonly PessoaDaSala[]>, euId: number): PessoaConhecida[] {
  const porId = new Map<number, PessoaConhecida>();
  for (const [sala, pessoas] of porSala) {
    for (const p of pessoas) {
      if (p.id === euId || !p.nome) continue;
      const ja = porId.get(p.id);
      if (ja) {
        ja.salas.push(sala);
        ja.professor ||= p.professor;
      } else porId.set(p.id, { ...p, salas: [sala], contas: [p.id] });
    }
  }
  return juntarContas([...porId.values()]).sort((a, b) => Number(b.professor) - Number(a.professor) || a.nome.localeCompare(b.nome, "pt-BR"));
}

/**
 * Há quem tenha duas contas no Moodle, cada uma em algumas salas. Junta quando o
 * nome completo é igual (três palavras ou mais, sem contar "de", "da"...) e as
 * contas não dividem sala: na mesma sala, podem ser duas pessoas de mesmo nome.
 */
function juntarContas(pessoas: readonly PessoaConhecida[]): PessoaConhecida[] {
  // Primeiro a conta usada por último; sem essa data, a que está em mais salas.
  const ordem = [...pessoas].sort((a, b) => b.ultimoAcesso - a.ultimoAcesso || b.salas.length - a.salas.length);
  const saida: PessoaConhecida[] = [];
  for (const p of ordem) {
    const palavras = semAcento(p.nome).split(/\s+/).filter(Boolean);
    const nome = palavras.join(" ");
    const ja =
      palavras.filter((x) => x.length > 2).length >= 3
        ? saida.find((o) => semAcento(o.nome).trim().replace(/\s+/g, " ") === nome && !o.salas.some((s) => p.salas.includes(s)))
        : undefined;
    if (!ja) {
      saida.push({ ...p });
      continue;
    }
    ja.salas = [...ja.salas, ...p.salas];
    ja.contas = [...ja.contas, ...p.contas];
    ja.professor ||= p.professor;
    ja.foto ??= p.foto;
  }
  return saida;
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Cada pedaço digitado começa uma palavra do nome: "jo si" acha "João da Silva". */
export function filtrarPessoas(pessoas: readonly PessoaConhecida[], busca: string, sala: number | null): PessoaConhecida[] {
  const pedacos = semAcento(busca).split(/\s+/).filter(Boolean);
  return pessoas.filter((p) => {
    if (sala !== null && !p.salas.includes(sala)) return false;
    const palavras = semAcento(p.nome).split(/\s+/);
    return pedacos.every((x) => palavras.some((w) => w.startsWith(x)));
  });
}
