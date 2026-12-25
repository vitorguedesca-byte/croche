import { useState } from "react";
import { capitalize, waLink } from "./helpers.js";
import { exportarOperacao, useDadosOperacao } from "./operacao.jsx";

const situacoes = { pendente: "Ainda não aceitou", aceito: "Aceitou", versao_antiga: "Aceitou a versão anterior" };
const origens = { site: "na matrícula pelo site", portal: "no portal", tablet: "no tablet da escola" };
const dataHora = v => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const semAcento = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function RelatorioTermos() {
  const { data, erro, carregando, recarregar } = useDadosOperacao("/api/termos/aceites");
  const [situacao, setSituacao] = useState("");
  const [unidade, setUnidade] = useState("");
  const [busca, setBusca] = useState("");
  if (erro) return <p className="op-message" role="alert">{erro} <button className="btn btn-outline" onClick={recarregar}>Tentar novamente</button></p>;
  if (carregando && !data) return <p role="status">Carregando os aceites…</p>;
  const { alunas } = data;
  const contar = s => alunas.filter(a => a.situacao === s).length;
  const lista = alunas.filter(a => (!situacao || a.situacao === situacao) && (!unidade || a.unit === unidade) && semAcento(a.name).includes(semAcento(busca)));
  const convite = a => `Olá, ${a.name.split(" ")[0]}! Os Termos de Uso da Fios que Curam estão no seu portal. Entre em ${window.location.origin} para ler e confirmar.`;
  return <div className="op-page">
    <section className="op-panel">
      <div className="op-metrics">
        <div><span>Aceitaram</span><strong>{contar("aceito")}</strong></div>
        <div><span>Faltam aceitar</span><strong>{contar("pendente") + contar("versao_antiga")}</strong></div>
        <div><span>Sem senha do portal</span><strong>{alunas.filter(a => a.situacao !== "aceito" && !a.temAcesso).length}</strong></div>
      </div>
      <p className="op-muted">Quem se matricula pelo site aceita na hora. As alunas já matriculadas confirmam uma vez, ao entrar no portal, e só então abrem a agenda. O sistema guarda nome, data, versão e endereço de internet de cada aceite.</p>
      <div className="op-actions"><a className="btn btn-outline" href="/termos.html" target="_blank" rel="noreferrer">Ler os Termos de Uso</a><a className="btn btn-outline" href="/privacidade.html" target="_blank" rel="noreferrer">Ler a Política de Privacidade</a></div>
    </section>
    <section className="op-panel">
      <div className="op-form" role="group" aria-label="Filtros">
        <label>Buscar aluna<input type="search" value={busca} onChange={e => setBusca(e.target.value)} /></label>
        <label>Situação<select value={situacao} onChange={e => setSituacao(e.target.value)}><option value="">Todas</option>{Object.entries(situacoes).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}</select></label>
        <label>Unidade<select value={unidade} onChange={e => setUnidade(e.target.value)}><option value="">Todas</option>{[...new Set(alunas.map(a => a.unit))].sort().map(u => <option key={u}>{u}</option>)}</select></label>
      </div>
      {!lista.length && <p>Nenhuma aluna com esses filtros.</p>}
      <ul className="op-list">{lista.map(a => <li className="op-row" key={a.id}>
        <div><strong>{a.name}</strong><br /><small>{[a.unit, a.plan && capitalize(a.plan), a.temAcesso ? null : "Ainda sem senha do portal"].filter(Boolean).join(" · ")}</small></div>
        <div>{situacoes[a.situacao]}</div>
        {a.aceite && <small className="op-extra">Em {dataHora(a.aceite.aceitoEm)}, {origens[a.aceite.origem] || a.aceite.origem}. Versão {a.aceite.versao.split("-").reverse().join("/")}.</small>}
        {a.situacao !== "aceito" && a.phone && <div className="op-extra"><a className="btn btn-outline" href={waLink(a.phone, convite(a))} target="_blank" rel="noreferrer">Pedir pelo WhatsApp</a></div>}
      </li>)}</ul>
      {lista.length > 0 && <div><button type="button" className="btn btn-outline" onClick={() => exportarOperacao("aceite-dos-termos", ["Aluna", "Unidade", "Plano", "Situação", "Aceito em", "Origem", "Versão", "Endereço IP"],
        lista.map(a => [a.name, a.unit, a.plan, situacoes[a.situacao], a.aceite ? dataHora(a.aceite.aceitoEm) : "", a.aceite?.origem || "", a.aceite?.versao || "", a.aceite?.ip || ""]))}>Exportar CSV</button></div>}
    </section>
  </div>;
}
