import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./estilos/index.css";
import { App } from "./App";
import { Atualizador } from "./atualizacao";
import { aplicarDestaque, aplicarTema, destaqueSalvo, temaSalvo } from "./tema";

aplicarTema(temaSalvo(), false);
aplicarDestaque(destaqueSalvo(), false);

const raiz = document.getElementById("root");
if (!raiz) throw new Error("Elemento #root não encontrado");

createRoot(raiz).render(
  <StrictMode>
    <Atualizador>
      <App />
    </Atualizador>
  </StrictMode>,
);
