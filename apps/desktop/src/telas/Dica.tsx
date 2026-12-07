import type { ReactElement } from "react";
import * as Radix from "@radix-ui/react-tooltip";

/**
 * Dica ao parar o mouse ou chegar pelo Tab (o "Tooltip" do Radix, o mesmo do
 * shadcn/ui), no lugar do `title`, que só aparece com o mouse e no visual do
 * Windows. O filho precisa receber foco (um botão): a dica é presa a ele.
 * Sem texto, mostra só o filho.
 */
export function Dica({ texto, children }: { texto: string | null | undefined; children: ReactElement }) {
  if (!texto) return children;
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{children}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content className="dica" sideOffset={6} collisionPadding={8}>
          {texto}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Vai uma vez em volta do app: a espera antes de mostrar e a troca rápida entre dicas. */
export const ProvedorDicas = Radix.Provider;
