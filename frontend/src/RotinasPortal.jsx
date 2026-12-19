import { useState } from "react";
import { api } from "./api.js";
import { compLabel, todayISO } from "./helpers.js";
import { campos, moeda, useDadosOperacao, useOperacao } from "./operacao.jsx";
import { Comprovantes } from "./Recibos.jsx";
import { useStore } from "./store.jsx";
import "./rotinas.css";

const dataBR = dia => dia.split("-").reverse().join("/");

export function Ano({ valor, mudar, anos, rotulo, todos = true }) {
  return <label className="rt-ano">{rotulo}
    <select value={valor} onChange={e => mudar(e.target.value)}>
      {todos && <option value="">Todos os anos</option>}
      {[...new Set(anos)].sort().reverse().map(a => <option key={a}>{a}</option>)}
    </select>
  </label>;
}

export function Frequencia({ bookings }) {
  const [ano, setAno] = useState("");
  const hoje = todayISO();
  const historico = bookings.filter(b => b.status !== "cancelada" && ["presente","falta"].includes(b.attendance) && b.date <= hoje);
  const aulas = historico.filter(b => b.date.startsWith(ano)).reverse();
  const presencas = aulas.filter(b => b.attendance === "presente").length;
  return <section className="rt-card">
    <div className="rt-linha"><h2>Minha frequência</h2>
      {historico.length > 0 && <Ano valor={ano} mudar={setAno} anos={historico.map(b => b.date.slice(0,4))} rotulo="Ano das aulas" />}</div>
    {aulas.length ? <>
      <div className="rt-numeros">
        <div>Presenças<b>{presencas}</b></div><div>Faltas<b>{aulas.length - presencas}</b></div>
        <div>Frequência<b>{Math.round(presencas * 100 / aulas.length)}%</b></div>
      </div>
      <details><summary>Ver chamadas ({aulas.length})</summary>
        {aulas.map(b => <div className="rt-linha rt-item" key={b.id}><span>{dataBR(b.date)} · {b.time}</span>
          <strong className={b.attendance === "falta" ? "rt-alerta" : ""}>{b.attendance === "presente" ? "Presente" : "Falta"}</strong></div>)}
      </details>
    </> : <p>Quando a instrutora fizer a chamada, você verá suas presenças e faltas aqui.</p>}
  </section>;
}

export function Evolucao({ portalKey, bookingId }) {
  const projeto = !bookingId;
  const base = (projeto ? "/api/portal/" + encodeURIComponent(portalKey) : "/api/agenda/alunas/" + bookingId) + "/evolucao";
  const { data, erro, recarregar } = useDadosOperacao(base);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const [edicao, editar] = useState(null);
  const [excluir, confirmar] = useState(null);
  const salvar = async e => {
    const dados = campos(e);
    if (await executar(e, () => api.operacao(edicao.id ? "PUT" : "POST", edicao.id ? base + "/" + edicao.id : base, dados),
      projeto ? "Projeto salvo." : "Observação salva.")) editar(null);
  };
  return <section className="rt-card">
    <div className="rt-linha"><h2>{projeto ? "Meus projetos" : "Evolução no crochê"}</h2>{data?.nivel && <strong>{data.nivel}</strong>}</div>
    <p>{projeto ? "Registre as peças que concluiu. Suas instrutoras poderão acompanhar os projetos pela agenda." : "Só você vê as suas observações. Os projetos são registrados pela aluna."}</p>
    {erro && <p role="alert">{erro} <button type="button" onClick={recarregar}>Tentar novamente</button></p>}
    {mensagem}
    {data && !edicao && <button type="button" className="rt-btn" disabled={busy} onClick={() => { confirmar(null); editar({}); }}>{projeto ? "Registrar projeto" : "Nova observação"}</button>}
    {edicao && <form className="rt-form" onSubmit={salvar} key={edicao.id || "novo"}>
      <label>{projeto ? "Nome da peça" : "Título"}<input name="titulo" required maxLength={100} defaultValue={edicao.titulo} /></label>
      <label>{projeto ? "Conclusão" : "Data"}<input name="dia" type="date" required defaultValue={edicao.dia || todayISO()} max={todayISO()} /></label>
      <label>Detalhes<textarea name="detalhe" maxLength={600} defaultValue={edicao.detalhe} rows={3} /></label>
      <div className="rt-linha"><button className="rt-btn" disabled={busy}>Salvar</button>
        <button type="button" className="rt-link" disabled={busy} onClick={() => editar(null)}>Cancelar</button></div>
    </form>}
    {data?.registros.map(r => <article className="rt-item" key={r.id}>
      <small>{r.tipo === "projeto" ? "Projeto concluído" : "Observação privada"} · {dataBR(r.dia)}</small>
      <h3>{r.titulo}</h3>{r.detalhe && <p>{r.detalhe}</p>}
      {!edicao && (projeto ? r.tipo === "projeto" : r.tipo === "observacao") &&
        <div className="rt-linha">
          {excluir === r.id ? <>
            <button type="button" className="rt-link rt-alerta" disabled={busy} onClick={async () => {
              if (await executar(null, () => api.operacao("DELETE", base + "/" + r.id), "Registro excluído.")) confirmar(null);
            }}>Confirmar exclusão</button>
            <button type="button" className="rt-link" disabled={busy} onClick={() => confirmar(null)}>Cancelar</button>
          </> : <>
            <button type="button" className="rt-link" disabled={busy} onClick={() => { confirmar(null); editar(r); }}>Editar</button>
            <button type="button" className="rt-link rt-alerta" disabled={busy} onClick={() => confirmar(r.id)}>Excluir</button>
          </>}
        </div>}
    </article>)}
  </section>;
}

export function Chamada({ reserva }) {
  const { reload } = useStore();
  const { busy, executar, mensagem } = useOperacao();
  const inicio = Date.parse(reserva.date + "T" + reserva.time.slice(0,5) + ":00-03:00");
  if (!["confirmada","concluida"].includes(reserva.status) || inicio > Date.now()) return null;
  const anterior = reserva.attendance || "";
  function marcar(presenca) {
    executar(null, async () => {
      try { await api.operacao("PUT", "/api/agenda/alunas/" + reserva.id + "/chamada", { presenca, anterior }); }
      finally { await reload(); }
    });
  }
  return <div className="rt-chamada" role="group" aria-label={"Chamada de " + reserva.clientName}>
    {[["presente","Presente"],["falta","Faltou"]].map(([valor, nome]) =>
      <button type="button" key={valor} disabled={busy || anterior === valor} aria-pressed={anterior === valor} onClick={() => marcar(valor)}>{nome}</button>)}
    {anterior && <button type="button" disabled={busy} onClick={() => marcar("")}>Desfazer</button>}
    {mensagem}
  </div>;
}

export function Rendimentos() {
  const atual = todayISO().slice(0,4);
  const [ano, setAno] = useState(atual);
  const { data, erro, recarregar } = useDadosOperacao("/api/aulas-ministradas/rendimentos?ano=" + ano);
  const pagamentos = data?.pagamentos || [];
  const somar = lista => lista.reduce((s,p) => s - p.centavos, 0);
  const total = somar(pagamentos);
  return <section className="rt-card">
    <div className="rt-linha"><h2>Rendimentos anuais</h2>
      <Ano valor={ano} mudar={setAno} rotulo="Ano" anos={Array.from({length: Number(atual) - 1999}, (_, i) => String(atual - i))} todos={false} /></div>
    <p>Pagamentos das suas aulas por data de recebimento, sem os estornos.</p>
    {erro && <p role="alert">{erro} <button onClick={recarregar}>Tentar novamente</button></p>}
    {data && (total ? <>
      <h3>Recebido em {ano} · {moeda(total)}</h3>
      {[...new Set(pagamentos.map(p => p.dia.slice(0,7)))].map(mes => {
        const lista = pagamentos.filter(p => p.dia.startsWith(mes));
        return <details key={mes} className="rt-item"><summary>{compLabel(mes)} · {moeda(somar(lista))}</summary>
          <Comprovantes fechamento={{pagamentos: lista}} />
        </details>;
      })}
    </> : <p>Nenhum pagamento registrado em {ano}.</p>)}
  </section>;
}
