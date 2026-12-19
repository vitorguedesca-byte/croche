import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "./api.js";
import "./pwa-controls.css";

const registrations = new Map();
const observadores = new Set();
const convitesVistos = new Set();
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const dispositivoMovel = ios || window.matchMedia("(pointer: coarse)").matches || navigator.userAgentData?.mobile === true;
let instalacao = { convite: null, instalada: window.matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: window-controls-overlay)").matches || navigator.standalone === true };

function atualizarInstalacao(proxima) {
  instalacao = proxima;
  observadores.forEach(observador => observador());
}
function observarInstalacao(observador) {
  observadores.add(observador);
  return () => observadores.delete(observador);
}
const lerInstalacao = () => instalacao;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  atualizarInstalacao({ ...instalacao, convite: event });
});
window.addEventListener("appinstalled", () => {
  atualizarInstalacao({ convite: null, instalada: true });
});

const rotaDoAplicativo = scope => location.pathname.replace(/\/$/, "") === scope;
const chaveConvite = scope => `fqc_install_offer_v1:${scope}`;

function conviteVisto(scope) {
  if (convitesVistos.has(scope)) return true;
  try { return localStorage.getItem(chaveConvite(scope)) === "1"; } catch { return false; }
}
function registrarConvite(scope) {
  convitesVistos.add(scope);
  try { localStorage.setItem(chaveConvite(scope), "1"); } catch {}
}

async function solicitarInstalacao(scope) {
  registrarConvite(scope);
  const { convite } = instalacao;
  if (!convite) return "manual";
  atualizarInstalacao({ ...instalacao, convite: null });
  try {
    await convite.prompt();
    const { outcome } = await convite.userChoice;
    if (outcome === "accepted") atualizarInstalacao({ convite: null, instalada: true });
    return outcome;
  } catch { return "manual"; }
}

function InstrucoesInstalacao() {
  return <p className="fqc-instrucao-instalacao">{ios
    ? <>No Safari, abra <b>Compartilhar</b> e toque em <b>Adicionar à Tela de Início</b>. Se aparecer a opção <b>Abrir como App da Web</b>, deixe-a ativada e toque em <b>Adicionar</b>.</>
    : <>Abra o menu do navegador e escolha <b>Instalar aplicativo</b> ou <b>Adicionar à tela inicial</b>, se disponível.</>}</p>;
}

export function ConviteInstalacao({ scope, visivel }) {
  const { convite, instalada } = useSyncExternalStore(observarInstalacao, lerInstalacao);
  const [estado, setEstado] = useState("aguardando");
  const disponivel = rotaDoAplicativo(scope) && window.isSecureContext && !instalada && dispositivoMovel && (ios || !!convite);

  useEffect(() => {
    if (rotaDoAplicativo(scope)) registerPwa(scope).catch(() => {});
  }, [scope]);

  useEffect(() => {
    if (!visivel) {
      if (estado !== "aguardando") setEstado("encerrado");
      return;
    }
    if (estado === "aguardando" && disponivel && !conviteVisto(scope)) {
      registrarConvite(scope);
      setEstado("convite");
    }
  }, [disponivel, estado, scope, visivel]);

  if (!visivel || instalada || estado === "aguardando" || estado === "encerrado") return null;

  const ajuda = estado === "ajuda";
  return <aside className="fqc-convite-instalacao" aria-label="Instalação do aplicativo">
    <img width="44" height="44" src={scope === "/portal" ? "/pwa/alunas-192.png" : "/pwa/equipe-192.png"} alt="" />
    <div className="fqc-convite-conteudo">
      <strong>Fios que Curam na tela inicial</strong>
      {ajuda ? <InstrucoesInstalacao /> : <p>Abra o portal direto pelo ícone no celular.</p>}
      <div className="fqc-pwa-controls">
        {!ajuda && <button type="button" className="btn btn-outline" disabled={estado === "instalando"} onClick={async () => {
          setEstado("instalando");
          setEstado((await solicitarInstalacao(scope)) === "manual" ? "ajuda" : "encerrado");
        }}>{estado === "instalando" || convite ? "Instalar aplicativo" : "Como instalar"}</button>}
        <button type="button" className="btn ghost" onClick={() => setEstado("encerrado")}>{ajuda ? "Entendi" : "Agora não"}</button>
      </div>
    </div>
  </aside>;
}

export function registerPwa(scope) {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  if (!registrations.has(scope)) {
    registrations.set(scope, navigator.serviceWorker.register("/fqc-sw.js", { scope }).catch(error => {
      registrations.delete(scope);
      throw error;
    }));
  }
  return registrations.get(scope);
}

const supported = () => "PushManager" in window && "Notification" in window && "serviceWorker" in navigator;
const endpointFor = portalKey => portalKey ? `/api/portal/${encodeURIComponent(portalKey)}/push` : "/api/push";

export async function disconnectPush(scope, portalKey) {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const unregister = api.pwa.push("DELETE", endpointFor(portalKey), { endpoint: subscription.endpoint });
  await Promise.allSettled([unregister, subscription.unsubscribe()]);
}

export default function PwaControls({ scope, portalKey }) {
  const { convite, instalada } = useSyncExternalStore(observarInstalacao, lerInstalacao);
  const [message, setMessage] = useState("");
  const [subscription, setSubscription] = useState(null);
  const [anterior, setAnterior] = useState(null);
  const [pushRegistration, setPushRegistration] = useState(null);
  const [pushKey, setPushKey] = useState(null);
  const [showHelp, setShowHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [instalando, setInstalando] = useState(false);
  const rotaAlternativa = !rotaDoAplicativo(scope);

  useEffect(() => {
    if (rotaAlternativa) return;
    let current = true;
    registerPwa(scope).then(async registration => {
      if (!supported() || !registration) return;
      const [worker, { publicKey }] = await Promise.all([
        navigator.serviceWorker.ready,
        api.pwa.push("GET", endpointFor(portalKey)),
      ]);
      if (!current) return;
      setPushRegistration(worker);
      setPushKey(publicKey);
      const saved = await worker.pushManager.getSubscription();
      if (current && saved) {
        const status = await api.pwa.push("POST", `${endpointFor(portalKey)}/status`, { endpoint: saved.endpoint });
        if (!current) return;
        const bytes = saved.options?.applicationServerKey;
        const usada = bytes && btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
        if (publicKey && usada && usada !== publicKey) {
          setAnterior(saved);
          setMessage("A configuração mudou. Reative os avisos neste aparelho.");
        } else if (status.active) setSubscription(saved);
      }
    }).catch(() => {});
    return () => { current = false; };
  }, [scope, rotaAlternativa, portalKey]);

  async function install() {
    setInstalando(true);
    const resultado = await solicitarInstalacao(scope);
    setShowHelp(visivel => resultado === "manual" && !visivel);
    setInstalando(false);
  }

  async function changePush() {
    setBusy(true);
    setMessage("");
    try {
      const url = endpointFor(portalKey);
      if (subscription) {
        await api.pwa.push("DELETE", url, { endpoint: subscription.endpoint });
        await subscription.unsubscribe().catch(() => {});
        setSubscription(null);
        setMessage("Notificações desativadas neste aparelho.");
        return;
      }
      if (Notification.permission === "denied") throw new Error("Libere as notificações nas configurações do aparelho ou navegador.");
      if (!pushRegistration || !pushKey) throw new Error("As notificações ainda não estão disponíveis neste acesso.");
      const decoded = pushKey.replace(/-/g, "+").replace(/_/g, "/");
      const applicationServerKey = Uint8Array.from(atob(decoded), character => character.charCodeAt(0));
      if (anterior) {
        await api.pwa.push("DELETE", url, { endpoint: anterior.endpoint });
        await anterior.unsubscribe();
        setAnterior(null);
      }
      // A primeira inscrição começa no próprio clique para conservar a permissão no Safari.
      const saved = await pushRegistration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      await api.pwa.push("POST", url, saved.toJSON());
      setSubscription(saved);
      setMessage("Notificações ativadas neste aparelho.");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  if (rotaAlternativa) return <a className="btn btn-outline" href={scope}>Abrir endereço do aplicativo</a>;
  if (instalada && !supported()) return <p>Aplicativo instalado neste aparelho.</p>;
  return (
    <div className="fqc-pwa-controls">
      {!instalada && <button type="button" className="btn btn-outline" disabled={instalando} aria-expanded={convite || instalando ? undefined : showHelp} onClick={install}>{convite || instalando ? "Instalar aplicativo" : "Como instalar"}</button>}
      {supported() && <button type="button" className="btn btn-outline" disabled={busy} onClick={changePush}>{subscription ? "Desativar notificações" : anterior ? "Reativar notificações" : "Ativar notificações"}</button>}
      {!instalada && showHelp && <InstrucoesInstalacao />}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
