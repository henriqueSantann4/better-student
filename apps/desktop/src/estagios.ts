/**
 * Estágios guardados do SUAP (ou os de exemplo, no modo navegador), relidos a
 * cada atualização. Usado pela aba Estágio, pelo menu e pelos avisos do Início.
 */
import { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { lerEstagiosGuardados, type EstagiosGuardados } from "@better-student/shared";
import { useApp } from "./contexto";
import { useSincronizacao } from "./sincronizacao";

export const ESTAGIO_DE_EXEMPLO = !isTauri() && import.meta.env.DEV;

/** `undefined` enquanto lê; `null` = o SUAP ainda não mandou nada. */
export function useEstagios(): EstagiosGuardados | null | undefined {
  const { banco } = useApp();
  const { versao } = useSincronizacao();
  const [guardados, setGuardados] = useState<EstagiosGuardados | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    (ESTAGIO_DE_EXEMPLO ? import("./exemplosEstagio").then((m) => m.estagiosDeExemplo()) : lerEstagiosGuardados(banco))
      .then((g) => vivo && setGuardados(g))
      .catch(() => vivo && setGuardados(null));
    return () => {
      vivo = false;
    };
  }, [banco, versao]);
  return guardados;
}
