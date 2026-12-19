import { useEffect, useState } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { api } from "./api.js";
import { confirmModal } from "./toast.jsx";
import "./novidades.css";

const compativel = () => window.isSecureContext && browserSupportsWebAuthn();
function erro(e) {
  if (e.name === "InvalidStateError") return "Esta chave já está cadastrada.";
  if (e.name === "NotAllowedError" || e.name === "AbortError") return "Confirmação cancelada ou expirada.";
  if (e.name === "WebAuthnError" || e instanceof DOMException) return "O aparelho não confirmou a chave. Tente o acesso habitual.";
  return e.message;
}

export function EntrarComChave({ aluna, aoEntrar, disabled }) {
  const [ocupada, aguardar] = useState(false);
  const [mensagem, avisar] = useState("");
  if (!compativel()) return null;
  async function entrar() {
    aguardar(true);
    avisar("");
    try {
      const base = "/api/auth/chaves/" + (aluna ? "aluna" : "equipe");
      const { id, options } = await api.operacao("POST", base + "/iniciar", {});
      const resposta = await startAuthentication({ optionsJSON: options });
      const dados = aluna ? await api.auth.entrarComChave({ id, resposta })
        : await api.operacao("POST", base + "/entrar", { id, resposta });
      await aoEntrar(dados);
    } catch (e) { avisar(erro(e)); }
    finally { aguardar(false); }
  }
  return <div className="chave-entrar">
    <button className="btn sec" type="button" disabled={disabled || ocupada} onClick={entrar}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="8" cy="12" r="5"/><path d="M13 12h9m-2 0v4m-4-4v3"/></svg>
      {ocupada ? "Confirmando…" : "Entrar com chave de acesso"}
    </button>
    {mensagem && <p role="status">{mensagem}</p>}
  </div>;
}

export function Chaves({ portalKey }) {
  const base = (portalKey ? "/api/portal/" + encodeURIComponent(portalKey) : "/api/admin") + "/perfil/chaves";
  const [dados, definir] = useState(null);
  const [aberto, abrir] = useState(false);
  const [confirmacao, digitar] = useState("");
  const [mensagem, avisar] = useState("");
  const [busy, aguardar] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    api.operacao("GET", base, null, { signal: ctrl.signal }).then(definir).catch(e => { if (!ctrl.signal.aborted) avisar(e.message); });
    return () => ctrl.abort();
  }, [base]);
  async function alterar(chave) {
    if (chave && !await confirmModal({ title: "Remover chave de acesso?", message: "Esta chave deixará de abrir sua conta. Você poderá entrar com " + (portalKey ? "seu PIN." : "sua senha."), confirmLabel: "Remover" })) return;
    aguardar(true);
    avisar("");
    try {
      if (chave) await api.operacao("DELETE", base + "/" + chave.id);
      else {
        const { id, options } = await api.operacao("POST", base + "/iniciar", { confirmacao });
        const resposta = await startRegistration({ optionsJSON: options });
        await api.operacao("POST", base + "/salvar", { id, resposta });
      }
      abrir(false);
      definir(await api.operacao("GET", base));
      avisar(chave ? "Chave removida." : "Chave cadastrada. Use-a no próximo acesso.");
    } catch (e) { avisar(erro(e)); }
    finally { digitar(""); aguardar(false); }
  }
  return <section className="chave-perfil portal-painel">
    <h2>Biometria e chave de acesso</h2>
    <p>Use o rosto, a digital ou o desbloqueio do aparelho. Cadastre apenas em um dispositivo pessoal.</p>
    {dados?.chaves.map(c => <div className="chave-item" key={c.id}>
      <span>Chave {c.id} · {new Date(c.criadaEm).toLocaleDateString("pt-BR")}</span>
      <button type="button" className="btn ghost" disabled={busy} onClick={() => alterar(c)}>Remover</button>
    </div>)}
    {dados && (!compativel() || !dados.origens.includes(location.origin) ? <p>Cadastro indisponível neste navegador ou endereço.</p> :
      aberto ? <form onSubmit={e => { e.preventDefault(); alterar(); }}>
        <label>Confirme {portalKey ? "seu PIN" : "sua senha"}
          <input type="password" inputMode={portalKey ? "numeric" : undefined} autoComplete="current-password" maxLength={portalKey ? 4 : undefined} required value={confirmacao} onChange={e => digitar(e.target.value)} />
        </label>
        <button className="btn" disabled={busy}>{busy ? "Confirmando…" : "Confirmar e cadastrar"}</button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => { digitar(""); abrir(false); avisar(""); }}>Cancelar</button>
      </form> : <button className="btn sec" type="button" onClick={() => { abrir(true); avisar(""); }}>Cadastrar chave de acesso</button>)}
    {mensagem && <p role="status">{mensagem}</p>}
  </section>;
}
