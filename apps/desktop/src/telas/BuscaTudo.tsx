import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { buscar, GRUPOS_BUSCA, prepararBusca, type GrupoBusca } from "@better-student/shared";
import { chatParaBusca, montarItens, pessoasEConversas, procurarNoChat, type DestinoBusca, type ItemApp } from "../busca";
import { useApp } from "../contexto";
import type { Chat } from "../moodle/chat";
import { useSincronizacao } from "../sincronizacao";

/** Quantos de cada grupo aparecem antes do "Ver mais". */
const POR_GRUPO = 5;

/**
 * Busca em tudo (Ctrl+K): matérias, atividades, grade, notas, faltas, arquivos,
 * calendário, mensagens, chat, pessoas, e-mails, horas e configurações.
 */
export function BuscaTudo({ aoIr, aoFechar }: { aoIr: (d: DestinoBusca) => void; aoFechar: () => void }) {
  const { t } = useTranslation();
  const { banco, dados, semestres, semestreAtualId } = useApp();
  const { versao } = useSincronizacao();
  const [texto, setTexto] = useState("");
  const [itens, setItens] = useState<ItemApp[] | null>(null);
  const [doChat, setDoChat] = useState<ItemApp[]>([]);
  const [achadosNoChat, setAchadosNoChat] = useState<ItemApp[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  const [procurando, setProcurando] = useState(false);
  const [inteiros, setInteiros] = useState<Set<GrupoBusca>>(new Set());
  const [atual, setAtual] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const semestre = semestres.find((s) => s.id === semestreAtualId) ?? dados?.semestre ?? null;

  // O banco pode mudar com a busca aberta (uma atualização terminou).
  useEffect(() => {
    if (!semestre) return;
    let vivo = true;
    montarItens(banco, t, semestre, semestres)
      .then((r) => vivo && setItens(r))
      .catch(() => vivo && setItens([]));
    return () => {
      vivo = false;
    };
  }, [banco, versao]); // eslint-disable-line react-hooks/exhaustive-deps

  // O chat depende da internet: chega depois, sem segurar o resto.
  useEffect(() => {
    if (!semestre) return;
    let vivo = true;
    void (async () => {
      const c = await chatParaBusca(banco).catch(() => null);
      if (!vivo || !c) return;
      setChat(c);
      const r = await pessoasEConversas(c, banco, semestre).catch(() => []);
      if (vivo) setDoChat(r);
    })();
    return () => {
      vivo = false;
    };
  }, [banco]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setAchadosNoChat([]);
    const consulta = texto.trim();
    if (!chat || consulta.length < 3) {
      setProcurando(false);
      return;
    }
    let vivo = true;
    setProcurando(true);
    const espera = window.setTimeout(() => {
      void procurarNoChat(chat, consulta)
        .then((r) => vivo && setAchadosNoChat(r))
        .catch(() => undefined)
        .finally(() => vivo && setProcurando(false));
    }, 500);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [texto, chat]);

  const preparados = useMemo(() => prepararBusca([...(itens ?? []), ...doChat]), [itens, doChat]);
  const grupos = useMemo(() => {
    const locais = new Map(buscar(preparados, texto).map((g) => [g.grupo, g.itens]));
    // O que o Moodle achou já foi filtrado por ele: entra sem passar pela busca do app.
    const repetidos = new Set([...locais.values()].flat().map((i) => i.id));
    for (const i of achadosNoChat) {
      if (repetidos.has(i.id)) continue;
      repetidos.add(i.id);
      locais.set(i.grupo, [...(locais.get(i.grupo) ?? []), i]);
    }
    return GRUPOS_BUSCA.flatMap((g) => {
      const todos = locais.get(g);
      return todos ? [{ grupo: g, todos, visiveis: inteiros.has(g) ? todos : todos.slice(0, POR_GRUPO) }] : [];
    });
  }, [preparados, texto, achadosNoChat, inteiros]);
  const visiveis = grupos.flatMap((g) => g.visiveis);
  const marcado = visiveis[Math.min(atual, visiveis.length - 1)];

  useEffect(() => {
    lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [marcado?.id]);

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      aoFechar();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = visiveis.length;
      if (n > 0) setAtual((a) => (Math.min(a, n - 1) + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Enter" && marcado && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      aoIr(marcado.destino);
    }
  }

  return (
    <div className="sobreposto" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <section className="busca-tudo cartao" role="dialog" aria-modal="true" aria-label={t("busca.titulo")} onKeyDown={aoTeclar}>
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-expanded={visiveis.length > 0}
          aria-controls="busca-resultados"
          aria-activedescendant={marcado ? `busca-${marcado.id}` : undefined}
          placeholder={t("busca.campo")}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAtual(0);
            setInteiros(new Set());
          }}
        />
        <div className="busca-resultados" id="busca-resultados" role="listbox" aria-label={t("busca.titulo")} ref={lista}>
          {texto.trim() === "" && <p className="pequeno suave">{t("busca.dica")}</p>}
          {texto.trim() !== "" && itens === null && <p className="pequeno suave">{t("app.carregando")}</p>}
          {grupos.map((g) => (
            <div key={g.grupo} role="group" aria-label={t(`busca.grupos.${g.grupo}`)}>
              <h3 className="pequeno suave">
                {t(`busca.grupos.${g.grupo}`)} <span className="contagem">{g.todos.length}</span>
              </h3>
              {g.visiveis.map((i) => (
                <button
                  key={i.id}
                  id={`busca-${i.id}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={i.id === marcado?.id}
                  className="busca-item"
                  onMouseMove={() => setAtual(visiveis.indexOf(i))}
                  onClick={() => aoIr(i.destino)}
                >
                  <span>{i.titulo}</span>
                  {i.detalhe && <span className="pequeno suave">{i.detalhe}</span>}
                </button>
              ))}
              {g.todos.length > g.visiveis.length && (
                <button type="button" className="link pequeno" onClick={() => setInteiros(new Set([...inteiros, g.grupo]))}>
                  {t("busca.verMais", { count: g.todos.length - g.visiveis.length })}
                </button>
              )}
            </div>
          ))}
          {texto.trim() !== "" && itens !== null && grupos.length === 0 && !procurando && <p className="suave">{t("busca.nada")}</p>}
          {procurando && <p className="pequeno suave">{t("busca.noChat")}</p>}
        </div>
        <p className="pequeno suave busca-teclas">{t("busca.teclas")}</p>
      </section>
    </div>
  );
}
