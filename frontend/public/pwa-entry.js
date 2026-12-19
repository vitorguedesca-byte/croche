(() => {
  const path = location.pathname.replace(/\/+$/, "");
  const app = path === "/portal" ? "alunas" : path === "/admin" && !["#portal", "#aluno", "#agendar", "#tablet"].includes(location.hash) ? "equipe" : null;
  if (!app) return;

  // Decidir antes de montar o React. A prévia não consome a abertura do app instalado.
  const previa = new URLSearchParams(location.search).get("abertura") === "1";
  const instalado = navigator.standalone === true ||
    matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)").matches;
  if (previa || instalado) {
    const chave = "fqc:abertura:" + app;
    let exibir = true;
    if (!previa) {
      try {
        exibir = sessionStorage.getItem(chave) !== "1";
        if (exibir) sessionStorage.setItem(chave, "1");
      } catch { /* Acesso ao armazenamento pode estar bloqueado no aparelho. */ }
    }
    if (exibir) {
      document.documentElement.dataset.abertura = app;
      const imagem = document.createElement("link");
      imagem.rel = "preload";
      imagem.as = "image";
      imagem.href = matchMedia("(prefers-color-scheme: dark)").matches ? "/abertura/escuro.png" : "/abertura/claro.png";
      document.head.append(imagem);
    }
  }

  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.crossOrigin = "use-credentials";
  manifest.href = `/pwa/${app}.webmanifest`;
  document.head.append(manifest);
  for (const rel of ["icon", "apple-touch-icon"]) {
    document.querySelector(`link[rel="${rel}"]`).href = `/pwa/${app}-192.png?v=2`;
  }
  const theme = document.createElement("meta");
  theme.name = "theme-color";
  theme.content = app === "alunas" ? "#eaf1de" : "#225646";
  document.head.append(theme);
  document.title = `Fios que Curam · ${app === "alunas" ? "Alunas" : "Equipe"}`;
})();
