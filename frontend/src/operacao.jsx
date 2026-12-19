import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import { todayISO, money } from "./helpers.js";
import { exportCsv } from "./exports.js";
import "./operacao.css";

export function useDadosOperacao(url) {
  const [result, setResult] = useState({});
  const [revision, setRevision] = useState(0);
  const recarregar = useCallback(() => setRevision(current => current + 1), []);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    api.operacao("GET", url, null, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ url, revision, data }); },
      error => { if (!controller.signal.aborted) setResult({ url, revision, error: error.message }); },
    );
    return () => controller.abort();
  }, [url, revision]);
  return { data: result.url === url ? result.data : null, erro: result.url === url ? result.error : null, carregando: !!url && (result.url !== url || result.revision !== revision), recarregar };
}

export function useOperacao(recarregar) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const executar = async (event, action, success) => {
    event?.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      if (success) setMessage({ text: typeof success === "function" ? success(result) : success });
      recarregar?.();
      return true;
    } catch (error) {
      setMessage({ text: error.message, erro: true });
      return false;
    } finally { setBusy(false); }
  };
  return { busy, executar, mensagem: message && <p className="op-message" role={message.erro ? "alert" : "status"}>{message.text}</p> };
}

export function periodoAtual() {
  const [ano, mes] = todayISO().split("-");
  const ultimo = new Date(Date.UTC(Number(ano), Number(mes), 0)).getUTCDate();
  return { de: `${ano}-${mes}-01`, ate: `${ano}-${mes}-${ultimo}` };
}

export function SeletorPeriodo({ value, onChange }) {
  return <div className="op-actions op-periodo">
    <label>De<input type="date" value={value.de} onChange={event => { if (event.target.value) onChange({ ...value, de: event.target.value }); }} /></label>
    <label>Até<input type="date" value={value.ate} onChange={event => { if (event.target.value) onChange({ ...value, ate: event.target.value }); }} /></label>
  </div>;
}

export const moeda = centavos => money(centavos / 100);
export function centavos(value) {
  const decimal = String(value).trim().replace(",", ".");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(decimal)) throw new Error("Informe um valor com até duas casas decimais.");
  return Math.round(Number(decimal) * 100);
}

export const campos = event => Object.fromEntries(new FormData(event.currentTarget));
export const exportarOperacao = (nome, cabecalho, itens) => exportCsv(nome, cabecalho, itens.map(row => row.map(cell => typeof cell === "string" && /^[=+@\-\t\r]/.test(cell) ? `'${cell}` : cell)));

export function Campo({ label, ...props }) {
  return <label>{label}<input {...props} /></label>;
}

export function Valor({ label = "Valor (R$)", name = "valor", ...props }) {
  return <Campo label={label} name={name} type="text" inputMode="decimal" placeholder="0,00" required {...props} />;
}
