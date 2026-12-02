import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { iniciais } from "@better-student/shared";
import type { Chat } from "../moodle/chat";

/** A foto da pessoa no Moodle ou, sem foto, as iniciais. */
export function Avatar({ chat, nome, foto, online }: { chat: Chat; nome: string; foto: string | null; online: boolean | null }) {
  const { t } = useTranslation();
  const [imagem, setImagem] = useState<string | null>(null);
  useEffect(() => {
    setImagem(null);
    if (!foto) return;
    let vivo = true;
    void chat.foto(foto).then((x) => vivo && setImagem(x));
    return () => {
      vivo = false;
    };
  }, [chat, foto]);
  return (
    <span className="avatar chat-avatar">
      {imagem ? <img src={imagem} alt="" /> : iniciais(nome)}
      {online && <span className="chat-online" title={t("chat.online")} />}
    </span>
  );
}
