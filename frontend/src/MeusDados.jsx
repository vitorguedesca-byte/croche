import { useState } from "react";
import { api } from "./api.js";
import { fmtDate, formatarCPF, todayISO } from "./helpers.js";
import { campos, useOperacao } from "./operacao.jsx";
import "./termos-aluna.css";

const digitos = valor => String(valor || "").replace(/\D/g, "");
function telefone(valor) {
  let n = digitos(valor);
  if (n.length > 11 && n.startsWith("55")) n = n.slice(2);
  return n.length < 10 ? valor || "" : `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}`;
}

export function MeusDados({ cliente, portalKey, onSalvo }) {
  const [editando, editar] = useState(false);
  const { busy, executar, mensagem } = useOperacao();
  const salvar = async event => {
    const dados = campos(event);
    const url = "/api/portal/" + encodeURIComponent(portalKey) + "/cadastro";
    if (await executar(event, async () => { await api.operacao("PUT", url, dados); await onSalvo(); }, "Cadastro atualizado.")) editar(false);
  };
  return <section className="portal-painel meus-dados" aria-labelledby="meus-dados">
    <h2 id="meus-dados">Meus dados</h2>
    {editando ? <form onSubmit={salvar}>
      <label>Nome completo<input name="name" required minLength={3} maxLength={120} autoComplete="name" defaultValue={cliente.name} /></label>
      <label>WhatsApp com DDD<input name="phone" type="tel" required maxLength={20} autoComplete="tel" defaultValue={telefone(cliente.phone)} /></label>
      <label>E-mail<input name="email" type="email" maxLength={255} autoComplete="email" defaultValue={cliente.email || ""} /></label>
      <label>Data de nascimento<input name="birthday" type="date" max={todayISO()} autoComplete="bday" defaultValue={cliente.birthday || ""} /></label>
      <p className="op-muted">A escola usa este WhatsApp para avisar das aulas e mensalidades.</p>
      {mensagem}
      <div className="meus-dados-acoes">
        <button className="btn" disabled={busy}>{busy ? "Salvando…" : "Salvar"}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => editar(false)}>Cancelar</button>
      </div>
    </form> : <>
      <dl>
        <div><dt>Nome</dt><dd>{cliente.name}</dd></div>
        <div><dt>WhatsApp</dt><dd>{telefone(cliente.phone) || "Não informado"}</dd></div>
        <div><dt>E-mail</dt><dd>{cliente.email || "Não informado"}</dd></div>
        <div><dt>Nascimento</dt><dd>{cliente.birthday ? `${fmtDate(cliente.birthday)}/${cliente.birthday.slice(0, 4)}` : "Não informado"}</dd></div>
        <div><dt>CPF</dt><dd>{cliente.cpf ? formatarCPF(cliente.cpf) : "Não informado"}</dd></div>
        <div><dt>Unidade</dt><dd>{cliente.unit}</dd></div>
      </dl>
      {mensagem}
      <button type="button" className="btn sec" onClick={() => editar(true)}>Atualizar meus dados</button>
      <p>Para mudar o CPF ou a unidade, fale com a escola.</p>
    </>}
  </section>;
}
