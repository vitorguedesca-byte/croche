import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.js";

export function useAvisos(portalKey) {
  const base = (portalKey ? "/api/portal/" + encodeURIComponent(portalKey) : "/api/admin") + "/perfil/avisos";
  const [estado, definir] = useState({});
  const [erro, avisar] = useState("");
  const sequencia = useRef(0);
  const carregar = useCallback(async () => {
    const atual = ++sequencia.current;
    try {
      const dados = await api.operacao("GET", base);
      if (atual === sequencia.current) { definir({ ...dados, base }); avisar(""); }
    } catch { if (atual === sequencia.current) avisar("Não foi possível consultar os avisos."); }
  }, [base]);
  useEffect(() => {
    const atualizar = () => { if (document.visibilityState === "visible") carregar(); };
    const retorno = e => { if (e.data?.type === "fqc-refresh") atualizar(); };
    carregar();
    const timer = setInterval(atualizar, 300000);
    document.addEventListener("visibilitychange", atualizar);
    navigator.serviceWorker?.addEventListener("message", retorno);
    return () => {
      sequencia.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", atualizar);
      navigator.serviceWorker?.removeEventListener("message", retorno);
    };
  }, [carregar]);
  const itens = estado.base === base ? estado.itens : [];
  const pendentes = itens.filter(item => !item.lidoEm);
  async function ler(ids = pendentes.map(item => item.id)) {
    if (!ids.length) return;
    try {
      await api.operacao("POST", base + "/ler", { ids });
      sequencia.current++;
      definir(prev => prev.base !== base ? prev : { ...prev, itens: prev.itens.map(i => ids.includes(i.id) ? { ...i, lidoEm: true } : i) });
      avisar("");
    } catch { avisar("Não foi possível marcar a leitura."); }
  }
  return { itens, pendentes, ler, carregar, erro, carregando: estado.base !== base && !erro, hoje: estado.hoje };
}

export function HistoricoAvisos({ avisos, compacto }) {
  const { itens, ler, pendentes, erro, carregar, carregando } = avisos;
  const [limite, mostrar] = useState(10);
  return <section className="avisos-lista">
    <div className="avisos-acoes">
      <span>{compacto ? "Histórico do app" : "Últimos 90 dias"}</span>
      {!compacto && pendentes.length > 0 && <button type="button" onClick={() => ler()}>Marcar todos como lidos</button>}
    </div>
    {erro && <p role="status">{erro} <button onClick={carregar}>Tentar de novo</button></p>}
    {carregando && <p>Consultando avisos…</p>}
    {!itens.length && !erro && !carregando && <p>Você ainda não tem avisos.</p>}
    {itens.slice(0, limite).map(item => <article key={item.id} className={item.lidoEm ? "" : "aviso-novo"}>
      <small>{!item.lidoEm && <b>Não lido · </b>}{new Date(item.criadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}</small>
      <p>{item.mensagem}</p>
      {!item.lidoEm && <button type="button" onClick={() => ler([item.id])}>Marcar como lido</button>}
    </article>)}
    {limite < itens.length && <button type="button" onClick={() => mostrar(n => n + 10)}>Ver mais avisos</button>}
  </section>;
}

export function SinoAvisos({ avisos }) {
  const dialogo = useRef(null);
  const total = avisos.pendentes.length;
  return <>
    <button type="button" className="avisos-sino" aria-label={"Avisos, " + total + " não lidos"} onClick={() => { dialogo.current.showModal(); avisos.carregar(); }}>
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M5.5 10a6.5 6.5 0 1 1 13 0c0 5 2 5 2 7H3.5c0-2 2-2 2-7ZM10 20a2.5 2.5 0 0 0 4 0M12 2v1"/>
      </svg>
      {!!total && <span>{total > 9 ? "9+" : total}</span>}
    </button>
    <dialog ref={dialogo} aria-label="Central de avisos" className="avisos-dialogo" onClick={e => { if (e.target === dialogo.current) dialogo.current.close(); }}>
      <div>
        <div className="avisos-topo"><h2>Meus avisos</h2><button type="button" aria-label="Fechar avisos" onClick={() => dialogo.current.close()}>×</button></div>
        <HistoricoAvisos avisos={avisos} />
      </div>
    </dialog>
  </>;
}
