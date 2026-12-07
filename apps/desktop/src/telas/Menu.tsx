import type { ComponentProps, ReactNode } from "react";
import * as Radix from "@radix-ui/react-dropdown-menu";

/**
 * Menus que abrem por cima da tela (o "DropdownMenu" do Radix, o mesmo do
 * shadcn/ui). O Radix cuida das setas do teclado, do Esc, do clique fora, de
 * não sair da janela e de avisar o leitor de tela que é um menu.
 *
 * Uso com botão:
 *   <Menu><BotaoMenu asChild><button>...</button></BotaoMenu>
 *     <ConteudoMenu><ItemMenu onSelect={...}>Trocar</ItemMenu></ConteudoMenu></Menu>
 */
export const Menu = Radix.Root;
export const BotaoMenu = Radix.Trigger;

export function ConteudoMenu({ className, ...props }: ComponentProps<typeof Radix.Content>) {
  return (
    <Radix.Portal>
      <Radix.Content sideOffset={4} align="start" collisionPadding={8} className={`menu-flutuante ${className ?? ""}`} {...props} />
    </Radix.Portal>
  );
}

/** Item do menu. `onSelect` (e não `onClick`) vale para mouse e teclado. */
export function ItemMenu({ perigo = false, className, ...props }: ComponentProps<typeof Radix.Item> & { perigo?: boolean }) {
  return <Radix.Item className={`menu-flutuante-item ${perigo ? "perigo" : ""} ${className ?? ""}`} {...props} />;
}

/**
 * Menu aberto num ponto da janela, como o do botão direito. Um botão
 * invisível fica no ponto e serve de âncora; assim o mesmo menu abre pelo
 * botão direito no balão e também de dentro de um quadro isolado (iframe),
 * que só informa a posição.
 */
export function MenuNoPonto({
  ponto,
  aoFechar,
  aoDevolverFoco,
  rotulo,
  children,
}: {
  ponto: { x: number; y: number } | null;
  aoFechar: () => void;
  /** Para onde vai o foco do teclado ao fechar (ex.: o balão da mensagem). */
  aoDevolverFoco?: () => void;
  rotulo: string;
  children: ReactNode;
}) {
  return (
    <Radix.Root open={ponto !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <Radix.Trigger asChild>
        <span
          aria-hidden="true"
          style={{ position: "fixed", left: ponto?.x ?? 0, top: ponto?.y ?? 0, width: 0, height: 0, pointerEvents: "none" }}
        />
      </Radix.Trigger>
      <ConteudoMenu
        aria-label={rotulo}
        sideOffset={0}
        onCloseAutoFocus={(e) => {
          if (!aoDevolverFoco) return;
          e.preventDefault();
          aoDevolverFoco();
        }}
      >
        {children}
      </ConteudoMenu>
    </Radix.Root>
  );
}
