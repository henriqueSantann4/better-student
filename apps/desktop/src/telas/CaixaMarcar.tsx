import type { MouseEvent } from "react";
import * as Radix from "@radix-ui/react-checkbox";

/**
 * Caixa de marcar (o "Checkbox" do Radix, o mesmo do shadcn/ui), no lugar do
 * `<input type="checkbox">`: segue o tema e a cor de destaque. Dentro de um
 * `<label>`, clicar no texto também marca.
 */
export function CaixaMarcar({
  marcada,
  aoMudar,
  disabled,
  className,
  onClick,
  ...aria
}: {
  marcada: boolean;
  aoMudar: (marcada: boolean) => void;
  disabled?: boolean;
  className?: string;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  "aria-label"?: string;
}) {
  return (
    <Radix.Root
      className={`caixa ${className ?? ""}`}
      checked={marcada}
      onCheckedChange={(v) => aoMudar(v === true)}
      disabled={disabled}
      onClick={onClick}
      {...aria}
    >
      <Radix.Indicator className="caixa-marca" />
    </Radix.Root>
  );
}
