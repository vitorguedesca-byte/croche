import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { StoreProvider } from "./store.jsx";
import { ModalProvider } from "./ui.jsx";
import { ToastHost } from "./toast.jsx";
import "./interface.css";

const emAcessoPublico = /^\/(portal|aluno|agendar)\/?$/.test(location.pathname) ||
  ["#portal", "#aluno", "#agendar", "#tablet"].includes(location.hash);

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <StoreProvider ativo={!emAcessoPublico}>
      <ModalProvider>
        <App />
        <ToastHost />
      </ModalProvider>
    </StoreProvider>
  </React.StrictMode>
);
