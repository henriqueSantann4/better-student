import * as Radix from "@radix-ui/react-select";

/** Uma opção da lista. `valor` vazio ("") vale, ao contrário do Radix puro. */
export interface OpcaoEscolha {
  valor: string;
  texto: string;
}

// O Radix reserva o valor "" para "nada escolhido"; por dentro, "" vira este.
const VAZIO = "\u0000vazio";
const dentro = (v: string) => (v === "" ? VAZIO : v);
const fora = (v: string) => (v === VAZIO ? "" : v);

/**
 * Lista de escolha (o "Select" do Radix, o mesmo do shadcn/ui), no lugar do
 * `<select>` do navegador: segue o tema, anda com as setas, acha a opção
 * digitando o começo do nome e abre logo abaixo do botão.
 *
 * Dentro de um `<label>`, o texto do rótulo dá o nome para o leitor de tela;
 * sem rótulo visível, passe `rotulo`.
 */
export function Escolha({
  valor,
  aoMudar,
  opcoes,
  rotulo,
  className,
  disabled,
}: {
  valor: string;
  aoMudar: (valor: string) => void;
  opcoes: readonly OpcaoEscolha[];
  rotulo?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Radix.Root value={dentro(valor)} onValueChange={(v) => aoMudar(fora(v))} disabled={disabled}>
      <Radix.Trigger className={`escolha ${className ?? ""}`} aria-label={rotulo}>
        <Radix.Value />
        {/* Sem filho, o Radix desenha um "▼" de texto; a seta é feita no CSS. */}
        <Radix.Icon asChild>
          <span className="escolha-seta" aria-hidden="true" />
        </Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content className="escolha-lista" position="popper" sideOffset={4} collisionPadding={8}>
          <Radix.ScrollUpButton className="escolha-rolar">
            <span className="escolha-seta para-cima" aria-hidden="true" />
          </Radix.ScrollUpButton>
          <Radix.Viewport className="escolha-opcoes">
            {opcoes.map((o) => (
              <Radix.Item key={o.valor} value={dentro(o.valor)} className="escolha-opcao">
                <Radix.ItemText>{o.texto}</Radix.ItemText>
                <Radix.ItemIndicator className="escolha-marca" aria-hidden="true" />
              </Radix.Item>
            ))}
          </Radix.Viewport>
          <Radix.ScrollDownButton className="escolha-rolar">
            <span className="escolha-seta" aria-hidden="true" />
          </Radix.ScrollDownButton>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
