import { useState } from "react";
import { api } from "./api.js";
import { useDadosOperacao } from "./operacao.jsx";

const agora = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
const dataHora = valor => new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export function RegistrarUso({ url, parceiro, conferidoEm, aoRegistrar }) {
  const [etapa, mudar] = useState("inicial");
  const [erro, avisar] = useState("");
  async function confirmar() {
    mudar("salvando");
    avisar("");
    try {
      await api.operacao("POST", url + "/parceiros/" + parceiro.id + "/uso", { conferidoEm, consulta: parceiro.consulta });
      mudar("pronto");
      aoRegistrar();
    } catch (e) { avisar(e.message); mudar("inicial"); }
  }
  return <div className="op-extra beneficio-uso">
    {etapa === "pronto" ? <p role="status">Uso registrado no seu histórico.</p> :
      etapa === "inicial" ? <button type="button" className="btn sec" onClick={() => mudar("confirmar")}>Já usei este benefício</button> :
      <><p>Você recebeu o benefício em {parceiro.nome}? Confirme somente após a compra.</p>
        <div className="op-actions">
          <button type="button" className="btn" disabled={etapa === "salvando"} onClick={confirmar}>Confirmar uso</button>
          <button type="button" className="btn ghost" disabled={etapa === "salvando"} onClick={() => mudar("inicial")}>Cancelar</button>
        </div></>}
    {erro && <p role="alert">{erro}</p>}
  </div>;
}

export function HistoricoUsos({ url, admin = false, revisao = 0 }) {
  const [mes, definirMes] = useState(agora);
  const [filtro, filtrar] = useState("");
  const [limite, ampliar] = useState(10);
  const { data, erro, recarregar, carregando } = useDadosOperacao(mes ? url + "/usos?mes=" + mes + "&v=" + revisao : null);
  const usos = data?.usos || [];
  const lista = usos.filter(u => [u.parceiro, u.unidade, u.aluna].join(" ").toLocaleLowerCase("pt-BR").includes(filtro.trim().toLocaleLowerCase("pt-BR")));
  return <section className={admin ? "op-panel historico-usos" : "historico-usos"}>
    <h3>{admin ? "Histórico de benefícios" : "Meus benefícios utilizados"}</h3>
    <p>Usos informados {admin ? "pelas alunas" : "por você"} após a compra.</p>
    <div className="op-actions">
      <label>Mês de uso<input type="month" value={mes} min="2000-01" max={agora()} onChange={e => { definirMes(e.target.value); ampliar(10); }} /></label>
      {admin && <label>Buscar<input type="search" value={filtro} placeholder="Parceiro, aluna ou unidade" onChange={e => filtrar(e.target.value)} /></label>}
    </div>
    {erro ? <p role="alert">{erro} <button className="btn sec" onClick={recarregar}>Tentar novamente</button></p> :
      carregando ? <p>Consultando…</p> : mes ? <p>{lista.length ? lista.length + (lista.length === 1 ? " uso registrado" : " usos registrados") : "Nenhum uso registrado neste período."}</p> : <p>Escolha um mês.</p>}
    {lista.slice(0, limite).map(u => <article key={u.id}>
      <strong>{u.parceiro}</strong>
      <p>{u.beneficio}</p>
      <small>{[u.aluna, u.unidade, dataHora(u.criadoEm)].filter(Boolean).join(" · ")}</small>
      {u.regras && <details><summary>Condições na data de uso</summary><p>{u.regras}</p></details>}
    </article>)}
    {lista.length > limite && <button className="btn ghost" onClick={() => ampliar(limite + 10)}>Ver mais</button>}
  </section>;
}
