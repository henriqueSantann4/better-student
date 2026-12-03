import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { casarDisciplinaMoodle, filtrarPessoas, juntarPessoas, type DisciplinaMoodle, type PessoaAchada, type PessoaConhecida, type PessoaDaSala } from "@better-student/shared";
import { useSemestre } from "../contexto";
import type { Chat } from "../moodle/chat";
import { Avatar } from "./AvatarChat";

/** Quantas pessoas aparecem de cada vez (as fotos só são buscadas para elas). */
const POR_VEZ = 30;

interface Escolhida {
  id: number;
  nome: string;
  foto: string | null;
  conversaId: number | null;
}

/**
 * Professores e colegas das salas do aluno, sem precisar saber o nome inteiro.
 * Quem não está nas salas aparece embaixo, pela busca do próprio Moodle.
 */
export function PessoasChat({ chat, conversaCom, aoEscolher }: { chat: Chat; conversaCom: (pessoaId: number) => number | null; aoEscolher: (p: Escolhida) => void }) {
  const { t } = useTranslation();
  const { disciplinas } = useSemestre();
  const [salas, setSalas] = useState<DisciplinaMoodle[] | null>(null);
  const [porSala, setPorSala] = useState<Map<number, PessoaDaSala[]>>(new Map());
  const [falharam, setFalharam] = useState(0);
  const [prontas, setProntas] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState("");
  const [busca, setBusca] = useState("");
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [outras, setOutras] = useState<PessoaAchada[] | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const lista = await chat.salas();
        if (!vivo) return;
        setSalas(lista);
        // Uma sala que não deixa ver os participantes não segura as outras.
        await Promise.all(
          lista.map(async (sala) => {
            const pessoas = await chat.participantes(sala.id).catch(() => null);
            if (!vivo) return;
            if (pessoas) setPorSala((atual) => new Map(atual).set(sala.id, pessoas));
            else setFalharam((n) => n + 1);
            setProntas((n) => n + 1);
          }),
        );
      } catch (e) {
        if (vivo) setErro(String(e));
      }
    })();
    return () => {
      vivo = false;
    };
  }, [chat]);

  // Fora das salas: a busca do Moodle, com uma pausa para não pedir a cada letra.
  useEffect(() => {
    const nome = busca.trim();
    setOutras(null);
    if (nome.length < 3) return;
    let vivo = true;
    const espera = window.setTimeout(() => {
      chat
        .procurar(nome)
        .then((lista) => vivo && setOutras(lista))
        .catch(() => vivo && setOutras([]));
    }, 400);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [busca, chat]);

  const nomeDaSala = (id: number) => {
    const sala = salas?.find((s) => s.id === id);
    return sala ? (casarDisciplinaMoodle(sala, disciplinas)?.nome ?? sala.nome) : "";
  };
  const todas = useMemo(() => juntarPessoas(porSala, chat.euId), [porSala, chat]);
  const filtradas = filtrarPessoas(todas, busca, filtro ? Number(filtro) : null);
  const conhecidas = new Set(todas.flatMap((p) => p.contas));
  const deFora = (outras ?? []).filter((p) => !conhecidas.has(p.id) && p.id !== chat.euId);
  const carregando = !erro && (salas === null || prontas < salas.length);

  // Com mais de uma conta, continua a conversa que já existe; senão, a conta mais usada.
  const escolher = (p: PessoaConhecida) => {
    const id = p.contas.find((c) => conversaCom(c) !== null) ?? p.id;
    aoEscolher({ id, nome: p.nome, foto: p.foto, conversaId: conversaCom(id) });
  };

  return (
    <>
      <input
        type="search"
        className="email-busca"
        placeholder={t("chat.pessoas.procurar")}
        aria-label={t("chat.pessoas.procurar")}
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value);
          setMostrar(POR_VEZ);
        }}
      />
      <select
        className="chat-sala"
        aria-label={t("chat.pessoas.materia")}
        value={filtro}
        onChange={(e) => {
          setFiltro(e.target.value);
          setMostrar(POR_VEZ);
        }}
      >
        <option value="">{t("chat.pessoas.todas")}</option>
        {(salas ?? []).map((s) => (
          <option key={s.id} value={s.id}>
            {nomeDaSala(s.id)}
          </option>
        ))}
      </select>
      {erro && <p className="pequeno texto-perigo">{t("chat.erro", { mensagem: erro })}</p>}
      {carregando && <p className="pequeno suave">{t("chat.pessoas.carregando")}</p>}
      {!carregando && falharam > 0 && <p className="pequeno texto-atencao">{t("chat.pessoas.semAcesso", { count: falharam })}</p>}
      {!carregando && !erro && filtradas.length === 0 && deFora.length === 0 && <p className="pequeno suave">{t("chat.ninguem")}</p>}
      <ul>
        {filtradas.slice(0, mostrar).map((p) => (
          <li key={p.id}>
            <button type="button" className="chat-conversa" onClick={() => escolher(p)}>
              <Avatar chat={chat} nome={p.nome} foto={p.foto} online={null} />
              <span className="item-texto">
                <strong>{p.nome}</strong>
                <span className="pequeno suave chat-previa">
                  {p.professor && <span className="etiqueta">{t("chat.pessoas.professor")}</span>} {p.salas.map(nomeDaSala).join(", ")}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {filtradas.length > mostrar && (
        <button type="button" className="link pequeno" onClick={() => setMostrar(mostrar + POR_VEZ)}>
          {t("chat.pessoas.mais", { count: filtradas.length - mostrar })}
        </button>
      )}
      {deFora.length > 0 && !filtro && (
        <>
          <p className="pequeno suave">{t("chat.pessoas.fora")}</p>
          <ul>
            {deFora.map((p) => (
              <li key={p.id}>
                <button type="button" className="chat-conversa" onClick={() => aoEscolher({ ...p, conversaId: p.conversaId ?? conversaCom(p.id) })}>
                  <Avatar chat={chat} nome={p.nome} foto={p.foto} online={p.online} />
                  <span className="item-texto">
                    <strong>{p.nome}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
