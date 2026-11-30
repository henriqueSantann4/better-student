import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useApp } from "../contexto";
import { responderInicio } from "../inicioWindows";

/**
 * Pergunta, uma vez só (na primeira abertura depois de instalar ou
 * atualizar), se o app deve abrir junto com o Windows. Nada é ligado sem o
 * aluno dizer que sim; a escolha pode ser trocada em Configurações.
 */
export function PerguntaInicioWindows({ aoResponder }: { aoResponder: () => void }) {
  const { t } = useTranslation();
  const { banco } = useApp();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function responder(ligar: boolean) {
    setSalvando(true);
    setErro(null);
    try {
      await responderInicio(banco, ligar);
      aoResponder();
    } catch (e) {
      setErro(t("inicioWindows.falhou", { erro: String(e) }));
      setSalvando(false);
    }
  }

  return (
    <div className="sobreposto" role="presentation">
      <section className="caixa-novidades cartao" role="dialog" aria-modal="true" aria-labelledby="titulo-inicio-windows">
        <h2 id="titulo-inicio-windows">{t("inicioWindows.titulo")}</h2>
        <p>{t("inicioWindows.texto")}</p>
        <p className="pequeno suave">{t("inicioWindows.dica")}</p>
        {erro && <p className="aviso">{erro}</p>}
        <div className="acoes">
          <button type="button" className="botao primario" disabled={salvando} onClick={() => void responder(true)}>
            {t("inicioWindows.sim")}
          </button>
          <button type="button" className="botao" disabled={salvando} onClick={() => void responder(false)}>
            {t("inicioWindows.nao")}
          </button>
        </div>
      </section>
    </div>
  );
}
