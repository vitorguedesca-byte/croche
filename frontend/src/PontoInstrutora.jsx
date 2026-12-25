import { useEffect, useState } from "react";
import { api } from "./api.js";
import { hhmm, todayISO } from "./helpers.js";
import { moeda, useDadosOperacao, useOperacao } from "./operacao.jsx";
import { confirmModal } from "./toast.jsx";

const url = "/api/aulas-ministradas/ponto";
const hora = instante => new Date(instante).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/* O relógio que vale é o do servidor: o celular da instrutora pode estar
   adiantado ou atrasado. A tela só guarda a diferença entre os dois. */
export function usePonto() {
  const { data, erro, recarregar } = useDadosOperacao(url);
  const [relogio, setRelogio] = useState({ diferenca: 0, agora: Date.now() });
  useEffect(() => {
    if (data) setRelogio({ diferenca: Date.parse(data.agora) - Date.now(), agora: Date.now() });
  }, [data]);
  useEffect(() => {
    const tique = setInterval(() => setRelogio(atual => ({ ...atual, agora: Date.now() })), 10_000);
    const voltou = () => { if (document.visibilityState === "visible") recarregar(); };
    document.addEventListener("visibilitychange", voltou);
    return () => { clearInterval(tique); document.removeEventListener("visibilitychange", voltou); };
  }, [recarregar]);
  return { data, erro, recarregar, agora: relogio.agora + relogio.diferenca };
}

const inicioDa = slot => Date.parse(`${slot.date}T${hhmm(slot.time)}:00-03:00`);
// Minuto cheio, como no servidor: às 09:10:40 o relógio dela ainda mostra 09:10.
const minutosDesde = (slot, agora) => Math.floor((agora - inicioDa(slot)) / 60_000);

export const pontoAberto = (slot, { data, agora }) => !!data && slot.date === todayISO() && Math.abs(minutosDesde(slot, agora)) <= data.janelaMin
  && !data.registros.some(item => item.slotId === slot.id);

export function PontoDaTurma({ slot, alunas, ponto }) {
  const { data, erro, recarregar, agora } = ponto;
  const { busy, executar, mensagem } = useOperacao(recarregar);
  if (slot.date !== todayISO()) return null;
  if (erro) return <p className="ponto" data-estado="encerrado">{erro} <button type="button" className="btn ghost sm" onClick={recarregar}>Tentar de novo</button></p>;
  if (!data) return null;

  const registro = data.registros.find(item => item.slotId === slot.id);
  if (registro) return <p className="ponto" data-estado={registro.minha ? "feito" : "outra"} role="status">
    {registro.minha
      ? <><strong>Aula registrada às {hora(registro.registradoEm)}</strong><span>{registro.centavos ? moeda(registro.centavos) + " em Recebimentos" : "A administração ainda vai definir o valor"}</span></>
      : <strong>Aula registrada por {registro.instrutora}</strong>}
  </p>;

  const inicio = inicioDa(slot);
  const margem = data.janelaMin * 60_000;
  const passou = minutosDesde(slot, agora);
  if (!alunas) return null;
  if (passou > data.janelaMin) return <p className="ponto" data-estado="encerrado">Ponto encerrado às {hora(inicio + margem)}. Agora só a administração registra.</p>;
  if (passou < -data.janelaMin) return <p className="ponto" data-estado="cedo"><span>O ponto abre às {hora(inicio - margem)}</span></p>;

  const bater = async () => {
    if (!(await confirmModal({ title: "Registrar esta aula?", message: `${hhmm(slot.time)}, ${slot.unit}. A aula entra nos seus recebimentos agora.`, confirmLabel: "Bater o ponto" }))) return;
    executar(null, () => api.operacao("POST", url, { slotId: slot.id }));
  };
  return <div className="ponto" data-estado="aberto">
    <button type="button" className="btn" disabled={busy} onClick={bater}>{busy ? "Registrando…" : "Bater o ponto"}</button>
    <span>Disponível até {hora(inicio + margem)}</span>
    {mensagem}
  </div>;
}
