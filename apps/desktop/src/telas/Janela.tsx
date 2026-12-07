import { useState, type KeyboardEvent, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";

/**
 * Janela por cima da tela (o "Dialog" do Radix, a mesma peça que o shadcn/ui
 * usa). O Radix cuida do que é fácil de errar à mão: prende o foco do teclado
 * dentro da janela, devolve o foco ao botão que abriu, fecha com Esc e com um
 * clique fora, e avisa o leitor de tela que é uma janela.
 *
 * O fundo escuro (`.sobreposto`) envolve a janela para ela poder rolar quando
 * é mais alta que a tela (o "scrollable overlay" da documentação do Radix).
 * Toda janela precisa de um `<TituloJanela>`: é o nome dela para o leitor de tela.
 */
export function Janela({
  aoFechar,
  className,
  obrigatoria = false,
  onKeyDown,
  children,
}: {
  aoFechar: () => void;
  /** Classes da caixa, além de `cartao` (ex.: "janela-notas"). */
  className?: string;
  /** Só fecha pelos botões de dentro: sem Esc e sem clique fora. */
  obrigatoria?: boolean;
  /** Teclas tratadas pela própria janela (ex.: setas na Busca). */
  onKeyDown?: (e: KeyboardEvent) => void;
  children: ReactNode;
}) {
  const impedir = (e: Event) => e.preventDefault();
  // Quem tinha o foco ao abrir (ex.: o botão "Detalhes"). O Radix só devolve o
  // foco ao próprio botão de abrir (`Dialog.Trigger`), e aqui as janelas são
  // abertas pelo estado da tela; então a devolução é feita à mão, ao fechar.
  const [anterior] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  return (
    <Dialog.Root open onOpenChange={(aberta) => !aberta && aoFechar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="sobreposto">
          <Dialog.Content
            className={`cartao janela ${className ?? ""}`}
            // Sem descrição obrigatória: o texto da janela já explica.
            aria-describedby={undefined}
            onEscapeKeyDown={obrigatoria ? impedir : undefined}
            onPointerDownOutside={obrigatoria ? impedir : undefined}
            onInteractOutside={obrigatoria ? impedir : undefined}
            onKeyDown={onKeyDown}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (anterior?.isConnected) anterior.focus();
            }}
          >
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Título da janela (use `asChild` para manter o `<h2>`). */
export const TituloJanela = Dialog.Title;
