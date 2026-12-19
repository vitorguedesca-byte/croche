import { useEffect, useRef, useState } from "react";
import { contemBusca } from "./helpers.js";

const PADRAO = ["agenda", "clientes", "gestao-financeira", "central-relatorios"];

function lerAtalhos(chave) {
  if (!chave) return PADRAO;
  try {
    const valor = JSON.parse(localStorage.getItem(chave));
    return Array.isArray(valor) ? [...new Set(valor.filter(item => typeof item === "string"))] : PADRAO;
  } catch { return PADRAO; }
}

export function useAtalhosPainel(id) {
  const chave = id == null ? null : `fqc_painel_atalhos:${id}`;
  const [estado, setEstado] = useState(() => ({ chave, itens: lerAtalhos(chave) }));
  const fixados = estado.chave === chave ? estado.itens : lerAtalhos(chave);

  function alternar(view) {
    const itens = fixados.includes(view) ? fixados.filter(item => item !== view) : [...fixados, view];
    setEstado({ chave, itens });
    if (chave) {
      try { localStorage.setItem(chave, JSON.stringify(itens)); } catch { /* atalhos permanecem nesta sessão */ }
    }
  }
  return { fixados, alternar };
}

export function AtalhosDoPainel({ itens, onNavegar, onOrganizar }) {
  return <section className="admin-shortcuts" aria-labelledby="admin-atalhos-titulo">
    <div className="admin-area-heading">
      <h2 id="admin-atalhos-titulo">Meus atalhos</h2>
      <button className="admin-text-button" type="button" onClick={onOrganizar}>Organizar atalhos</button>
    </div>
    {itens.length ? <ul className="admin-shortcut-grid">{itens.map(item => <li key={item.id}>
      <button type="button" onClick={() => onNavegar(item.view, item.params)}><span className="admin-shortcut-icon" aria-hidden="true">{item.ic}</span><strong>{item.label}</strong><span aria-hidden="true">↗</span></button>
    </li>)}</ul> : <p className="admin-quiet">Fixe as telas que você mais usa em Organizar atalhos.</p>}
  </section>;
}

export function AtalhosDoTopo({ itens, telaAtual, onNavegar, onOrganizar, onVerTodos }) {
  const visiveis = itens.slice(0, 4);
  const restantes = itens.length - visiveis.length;
  return <nav className="admin-top-favorites" aria-label="Favoritos do painel">
    <span className="admin-top-favorites-label" aria-hidden="true">Favoritos</span>
    {!!visiveis.length && <ul className="admin-top-favorites-list">{visiveis.map(item => <li key={item.id}>
      <button type="button" title={item.label} aria-current={item.view === telaAtual && !item.params ? "page" : undefined} onClick={() => onNavegar(item.view, item.params)}>
        <span className="admin-top-favorite-icon" aria-hidden="true">{item.ic}</span><span className="admin-top-favorite-name">{item.label}</span>
      </button>
    </li>)}</ul>}
    <div className="admin-top-favorites-actions">
      {restantes > 0 && <button type="button" aria-label="Ver todos os favoritos" aria-haspopup="dialog" onClick={onVerTodos}>Mais {restantes}</button>}
      <button type="button" aria-label="Editar favoritos do topo" aria-haspopup="dialog" onClick={onOrganizar}>{visiveis.length ? "Editar" : "Escolher favoritos"}</button>
    </div>
  </nav>;
}

export default function BuscaPainel({ itens, fixados, alternar, onNavegar, pedido, modo }) {
  const dialogo = useRef(null);
  const entrada = useRef(null);
  const [busca, setBusca] = useState("");
  const termo = busca.trim();
  const soFavoritos = modo === "favoritos";
  const resultados = termo ? itens.filter(item => contemBusca([item.label, item.descricao, item.grupo], termo)).sort((a, b) =>
    Number(contemBusca(b.label, termo)) - Number(contemBusca(a.label, termo))) : itens;

  function fechar() { dialogo.current?.close(); }

  useEffect(() => {
    if (!pedido || !dialogo.current) return;
    setBusca("");
    if (!dialogo.current.open) dialogo.current.showModal();
    entrada.current?.focus();
  }, [pedido]);

  function navegar(item) {
    fechar();
    onNavegar(item.view, item.params);
  }

  const renderizar = item => {
    const ativo = fixados.includes(item.id);
    return <li key={item.id} className="admin-finder-row">
      <button type="button" className="admin-finder-item" onClick={() => navegar(item)}>
        <span className="admin-shortcut-icon" aria-hidden="true">{item.ic}</span>
        <span><strong>{item.label}</strong><small>{item.grupo}</small></span><span aria-hidden="true">›</span>
      </button>
      {!soFavoritos && <button type="button" className="admin-pin" aria-label={`${ativo ? "Remover atalho de" : "Fixar atalho para"} ${item.label}`} aria-pressed={ativo}
        title={ativo ? "Remover dos meus atalhos" : "Fixar nos meus atalhos"} onClick={() => alternar(item.id)}>{ativo ? "★" : "☆"}</button>}
    </li>;
  };

  return <dialog ref={dialogo} className="admin-finder" aria-labelledby="admin-busca-titulo">
    <div className="admin-finder-inner">
      <header className="admin-area-heading">
        <h2 id="admin-busca-titulo">{modo === "organizar" ? "Organizar atalhos" : soFavoritos ? "Atalhos favoritos" : "Buscar telas do painel"}</h2>
        <button type="button" className="admin-close" aria-label="Fechar busca" onClick={fechar}>×</button>
      </header>
      <label className="admin-finder-search"><span>{soFavoritos ? "Buscar nos favoritos" : "Buscar por tela ou rotina"}</span>
        <input ref={entrada} type="search" value={busca} placeholder="Ex.: agenda, Pix ou relatórios" onChange={event => setBusca(event.target.value)} onKeyDown={event => {
          if (event.key === "Enter" && resultados.length) { event.preventDefault(); navegar(resultados[0]); }
          if (event.key === "ArrowDown" && resultados.length) {
            event.preventDefault();
            dialogo.current.querySelector(".admin-finder-item")?.focus();
          }
        }} />
      </label>
      {!termo && modo === "organizar" && <p className="admin-quiet">Use a estrela para personalizar seus atalhos neste aparelho.</p>}
      {!resultados.length && <p className="admin-quiet" role="status">{soFavoritos ? "Nenhum favorito encontrado." : "Nenhuma tela encontrada para essa busca."}</p>}
      <ul className="admin-finder-list">{resultados.map(renderizar)}</ul>
    </div>
  </dialog>;
}
