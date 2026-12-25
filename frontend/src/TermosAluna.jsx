import { useState } from "react";
import { api } from "./api.js";
import "./termos-aluna.css";

const TERMOS = "/termos.html", PRIVACIDADE = "/privacidade.html";

/* A caixa de aceite é a mesma na matrícula pelo site e no portal. Nunca vem
   marcada: o aceite precisa ser um gesto da aluna. */
export function CaixaAceite({ marcado, onChange, disabled }) {
  return <div className="termos-caixa">
    <input id="aceite-termos" type="checkbox" checked={marcado} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <label htmlFor="aceite-termos">Li e concordo com os <a href={TERMOS} target="_blank" rel="noreferrer">Termos de Uso</a> e a{" "}
      <a href={PRIVACIDADE} target="_blank" rel="noreferrer">Política de Privacidade</a>.</label>
  </div>;
}

/* Entrada do portal para quem ainda não confirmou a versão atual: aluna já
   matriculada, cadastro feito pela escola ou pelo WhatsApp. */
export function AceiteTermos({ portalKey, versao, nome, tablet, onAceito, onSair }) {
  const [marcado, marcar] = useState(false);
  const [busy, aguardar] = useState(false);
  const [erro, avisar] = useState("");
  async function confirmar(event) {
    event.preventDefault();
    if (!marcado) return avisar("Marque que leu e concorda para continuar.");
    aguardar(true);
    avisar("");
    try {
      onAceito(await api.operacao("POST", "/api/portal/" + encodeURIComponent(portalKey) + "/termos", { aceito: true, versao, tablet: !!tablet }));
    } catch (e) { avisar(e.message); aguardar(false); }
  }
  return <form className="pt-card termos-portal" onSubmit={confirmar}>
    <h1>Olá, {nome}!</h1>
    <p>Antes de abrir o seu portal, leia e confirme os combinados da escola: planos, faltas, reposições, pagamentos e como cuidamos dos seus dados.</p>
    <div className="termos-links">
      <a className="btn sec" href={TERMOS} target="_blank" rel="noreferrer">Ler os Termos de Uso</a>
      <a className="btn sec" href={PRIVACIDADE} target="_blank" rel="noreferrer">Ler a Política de Privacidade</a>
    </div>
    <CaixaAceite marcado={marcado} onChange={valor => { marcar(valor); avisar(""); }} disabled={busy} />
    {erro && <div className="pt-err" role="alert">{erro}</div>}
    <button className="pt-btn" disabled={busy}>{busy ? "Registrando…" : "Confirmar e entrar"}</button>
    <p className="pt-hint">Você só precisa confirmar de novo se os termos mudarem.</p>
    <button type="button" className="pt-link" onClick={onSair}>Sair da conta</button>
  </form>;
}
