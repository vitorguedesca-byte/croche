import { useState, useEffect, useMemo, useCallback } from "react";
import { useStore } from "./store.jsx";
import { useModal, Modal, Select } from "./ui.jsx";
import { api, canAccess } from "./api.js";
import { ClientProfile } from "./modals.jsx";
import { toast, confirmModal } from "./toast.jsx";
import { todayISO, fmtDate, hhmm, contemBusca, agruparAgendamentos, faixaHorario, bookingBelongsToClient } from "./helpers.js";

/* ============================================================
   MADRINHAS DE TURMA (Vitor, 30/11/2026)
   A admin escolhe, entre as alunas cadastradas, quem é madrinha.
   Todo mês o sistema dá 1 aula de presente a cada madrinha ativa
   (regras em backend/src/madrinha.js). Esta tela nomeia, encerra
   e acompanha o que foi dado e o que virou aula.
   ============================================================ */

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (comp) => (comp ? `${MESES[Number(comp.slice(5, 7)) - 1]}/${comp.slice(0, 4)}` : "");

// O que aconteceu com o presente de um mês — mesma leitura do Relatório de presentes.
const DESTINOS = {
  feita: { l: "Virou aula", badge: "b-ok", ic: "✅" },
  marcada: { l: "Aula marcada", badge: "b-info", ic: "📅" },
  aguardando: { l: "Aguardando a aluna", badge: "b-warn", ic: "⏳" },
  faltou: { l: "Faltou / desistiu", badge: "b-danger", ic: "🙅" },
  vencido: { l: "Venceu sem uso", badge: "b-muted", ic: "⌛" },
  recolhido: { l: "Recolhido", badge: "b-muted", ic: "↩️" },
};
function destinoDoEnvio(e, hoje) {
  const p = e.presente;
  if (!p) return "recolhido";
  if (p.situacao === "cancelado") return "recolhido";
  if (p.situacao === "vencido") return "vencido";
  if (p.situacao === "disponivel") return "aguardando";
  const a = e.aula;
  if (!a || a.status === "cancelada" || a.attendance === "falta") return "faltou";
  return a.date > hoje ? "marcada" : "feita";
}

function BadgeEnvio({ e, hoje }) {
  const d = DESTINOS[destinoDoEnvio(e, hoje)];
  return <span className={`badge ${d.badge}`}>{d.ic} {d.l}</span>;
}

export default function Madrinhas({ somenteLeitura }) {
  const { data, reload } = useStore();
  const { open } = useModal();
  const [res, setRes] = useState(null);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState("ativas");
  const [busca, setBusca] = useState("");
  const [busy, setBusy] = useState(0);
  const hoje = todayISO();
  const podeEditar = !somenteLeitura && canAccess("alunos", 2);

  const carregar = useCallback(async () => {
    try { setRes(await api.madrinhas.list()); setErro(""); }
    catch (e) { setErro(e.message || "Não foi possível carregar as madrinhas."); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  // depois de nomear/encerrar: a lista daqui e o estado do painel (presentes, ficha)
  const atualizar = useCallback(async () => { await Promise.all([carregar(), reload()]); }, [carregar, reload]);

  const madrinhas = res?.madrinhas || [];
  const mes = res?.mes || hoje.slice(0, 7);
  const ativas = madrinhas.filter((m) => m.ativa);
  const encerradas = madrinhas.filter((m) => !m.ativa);
  const entreguesMes = ativas.filter((m) => m.doMes).length;
  const pendentes = ativas.filter((m) => !m.doMes);
  const todosEnvios = madrinhas.flatMap((m) => m.envios.map((e) => ({ ...e, m })));
  const viraramAula = todosEnvios.filter((e) => ["feita", "marcada"].includes(destinoDoEnvio(e, hoje))).length;
  const clientes = useMemo(() => new Map((data?.clients || []).map((c) => [c.id, c])), [data]);

  const lista = (aba === "ativas" ? ativas : encerradas)
    .filter((m) => contemBusca([m.nome, m.turma, m.unit, m.obs], busca));

  const abrirFicha = (clientId) => {
    const c = clientes.get(clientId);
    if (c) open(<ClientProfile client={c} initialTab="presentes" />);
  };

  const nova = () => open(<MadrinhaForm madrinhas={madrinhas} onSalvo={atualizar} />);
  const editar = (m) => open(<MadrinhaForm madrinha={m} madrinhas={madrinhas} onSalvo={atualizar} />);

  const encerrar = async (m) => {
    if (!(await confirmModal({
      title: "Encerrar madrinha",
      message: `${m.nome} deixa de ser madrinha de turma?\n\n• Não recebe mais o presente mensal.\n• O presente já dado continua valendo até vencer.\n• Dá para reativar depois.`,
      confirmLabel: "Encerrar",
    }))) return;
    setBusy(m.id);
    try { await api.madrinhas.encerrar(m.id); toast(`${m.nome.split(" ")[0]} não é mais madrinha.`, "success"); await atualizar(); }
    catch (e) { toast(e.message, "error"); }
    finally { setBusy(0); }
  };

  const reativar = async (m) => {
    if (!(await confirmModal({
      title: "Reativar madrinha",
      message: `${m.nome} volta a ser madrinha de turma?\n\nEla ganha já o presente de ${nomeMes(mes)} (se ainda não ganhou este mês) e segue recebendo 1 aula por mês.`,
      confirmLabel: "Reativar",
    }))) return;
    setBusy(m.id);
    try {
      const r = await api.madrinhas.criar({ clientId: m.clientId, turma: m.turma || "", obs: m.obs || "" });
      avisarPresente(m.nome, r.presente);
      await atualizar();
    } catch (e) { toast(e.message, "error"); }
    finally { setBusy(0); }
  };

  const tentarAgora = async (m) => {
    setBusy(m.id);
    try { await api.madrinhas.presentear(m.id); toast(`🎁 Presente de ${nomeMes(mes)} dado a ${m.nome.split(" ")[0]}.`, "success"); await atualizar(); }
    catch (e) { toast(e.message, "error"); }
    finally { setBusy(0); }
  };

  if (erro && !res) return (
    <div className="panel"><div className="empty"><div className="ic">🔌</div><p>{erro}</p>
      <button className="btn" onClick={carregar}>Tentar novamente</button></div></div>
  );
  if (!res) return <div className="panel"><div className="empty"><div className="ic">🌟</div><p>Carregando…</p></div></div>;

  return (
    <>
      <div className="panel">
        <div className="seg-hint">
          🌟 Cada madrinha ativa ganha <b>1 aula de presente por mês</b>, automaticamente no dia 1 (e na hora em que vira madrinha).
          O presente cai no portal dela, vale 30 dias e segue as regras de qualquer aula de presente.
        </div>
        <div className="grid stats">
          <div className="card stat">
            <div className="lbl">🌟 Madrinhas ativas</div>
            <div className="val terra">{ativas.length}</div>
            <div className="foot">{encerradas.length} encerrada(s)</div>
          </div>
          <div className="card stat">
            <div className="lbl">🎁 Presente de {nomeMes(mes)}</div>
            <div className="val">{entreguesMes}<span className="muted-note"> / {ativas.length}</span></div>
            <div className="foot">madrinhas que já receberam este mês</div>
          </div>
          <div className="card stat">
            <div className="lbl">⚠️ Pendentes no mês</div>
            <div className={`val ${pendentes.length ? "warn" : ""}`}>{pendentes.length}</div>
            <div className="foot">{pendentes.length ? "veja o motivo na lista" : "todas receberam"}</div>
          </div>
          <div className="card stat">
            <div className="lbl">✅ Viraram aula</div>
            <div className="val">{viraramAula}</div>
            <div className="foot">de {todosEnvios.length} presente(s) de madrinha dados</div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-h">
          <h2>🌟 Madrinhas de turma</h2>
          {podeEditar && <button className="btn sm" onClick={nova}>＋ Nova madrinha</button>}
        </div>
        <div className="seg seg-tabs" style={{ marginBottom: "1rem" }}>
          <button className={aba === "ativas" ? "on" : ""} onClick={() => setAba("ativas")}>Ativas <span className="seg-count">{ativas.length}</span></button>
          <button className={aba === "encerradas" ? "on" : ""} onClick={() => setAba("encerradas")}>Encerradas <span className="seg-count">{encerradas.length}</span></button>
        </div>
        <div className="filters" style={{ display: "flex", flexWrap: "wrap", gap: ".5rem", alignItems: "center", marginBottom: "1rem" }}>
          <input className="grow" placeholder="🔍 Buscar por aluna, turma, unidade ou observação..." value={busca} onChange={(e) => setBusca(e.target.value)} />
          {busca && <button className="btn ghost sm" onClick={() => setBusca("")}>Limpar busca</button>}
          <span className="count">{lista.length} madrinha(s)</span>
        </div>
        {lista.length ? (
          <table>
            <thead><tr><th>Aluna</th><th>Turma</th><th>{aba === "ativas" ? "Desde" : "Período"}</th><th>Presente de {nomeMes(mes)}</th><th>Histórico</th>{podeEditar && <th></th>}</tr></thead>
            <tbody>
              {lista.map((m) => {
                const feitas = m.envios.filter((e) => destinoDoEnvio(e, hoje) === "feita").length;
                return (
                  <tr key={m.id}>
                    <td className="cli-name c-main">
                      <span className="row-click" onClick={() => abrirFicha(m.clientId)}>{m.nome}</span>
                      <div className="cli-sub">{m.unit || "Sem unidade"}{m.obs ? ` · ${m.obs}` : ""}</div>
                    </td>
                    <td data-l="Turma">{m.turma || <span className="cli-sub">—</span>}</td>
                    <td data-l={aba === "ativas" ? "Desde" : "Período"}>
                      {fmtDate(m.desde)}/{m.desde.slice(0, 4)}
                      {m.encerradaEm && <div className="cli-sub">até {fmtDate(m.encerradaEm)}/{m.encerradaEm.slice(0, 4)}</div>}
                      {m.criadoPor && <div className="cli-sub">por {m.criadoPor}</div>}
                    </td>
                    <td data-l={`Presente de ${nomeMes(mes)}`}>
                      {m.doMes ? (
                        <>
                          <BadgeEnvio e={m.doMes} hoje={hoje} />
                          <div className="cli-sub">
                            {m.doMes.aula ? `${fmtDate(m.doMes.aula.date)} · ${hhmm(m.doMes.aula.time)}` : m.doMes.presente ? `vale até ${fmtDate(m.doMes.presente.expiresOn)}` : ""}
                          </div>
                        </>
                      ) : m.ativa ? (
                        <>
                          <span className="badge b-warn">⚠️ Pendente</span>
                          <div className="cli-sub">{m.pendenteMotivo}</div>
                        </>
                      ) : <span className="cli-sub">—</span>}
                    </td>
                    <td data-l="Histórico">
                      <b>{m.envios.length}</b> presente(s)
                      <div className="cli-sub">{feitas} virou(aram) aula</div>
                    </td>
                    {podeEditar && (
                      <td data-l="" style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                        {m.ativa && !m.doMes && <button className="btn sm" disabled={busy === m.id} onClick={() => tentarAgora(m)} title="Tentar dar o presente do mês agora">🎁 Dar agora</button>}{" "}
                        {m.ativa && <button className="btn ghost sm" disabled={busy === m.id} onClick={() => editar(m)}>Editar</button>}{" "}
                        {m.ativa
                          ? <button className="btn ghost sm" disabled={busy === m.id} onClick={() => encerrar(m)}>Encerrar</button>
                          : <button className="btn sec sm" disabled={busy === m.id} onClick={() => reativar(m)}>Reativar</button>}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <div className="ic">🌟</div>
            <p>{busca ? "Nenhuma madrinha para esta busca." : aba === "ativas" ? "Nenhuma madrinha ativa ainda." : "Nenhuma madrinha encerrada."}</p>
            {podeEditar && aba === "ativas" && !busca && <button className="btn" onClick={nova}>＋ Escolher a primeira madrinha</button>}
          </div>
        )}
      </div>

      <HistoricoEnvios envios={todosEnvios} hoje={hoje} abrirFicha={abrirFicha} />
    </>
  );
}

// Um presente de madrinha por linha, do mês mais novo ao mais velho.
function HistoricoEnvios({ envios, hoje, abrirFicha }) {
  const meses = [...new Set(envios.map((e) => e.competencia))].sort().reverse();
  const [mes, setMes] = useState("");
  const lista = envios
    .filter((e) => !mes || e.competencia === mes)
    .sort((a, b) => b.competencia.localeCompare(a.competencia) || a.m.nome.localeCompare(b.m.nome));
  if (!envios.length) return null;
  return (
    <div className="panel">
      <div className="panel-h">
        <h2>📋 Presentes enviados <span className="muted-note">· {mes ? nomeMes(mes) : "todos os meses"}</span></h2>
        <div style={{ minWidth: 200 }}>
          <Select compact value={mes} onChange={setMes} defaultOption={{ label: "Todos os meses", icon: "📅" }}
            options={meses.map((c) => ({ value: c, label: nomeMes(c) }))} />
        </div>
      </div>
      <table>
        <thead><tr><th>Mês</th><th>Madrinha</th><th>Dado em</th><th>Situação</th><th>Aula</th></tr></thead>
        <tbody>
          {lista.map((e) => (
            <tr key={e.id}>
              <td data-l="Mês">{nomeMes(e.competencia)}</td>
              <td className="cli-name c-main"><span className="row-click" onClick={() => abrirFicha(e.m.clientId)}>{e.m.nome}</span></td>
              <td data-l="Dado em">{fmtDate(e.dadoEm)}{e.presente && <div className="cli-sub">vale até {fmtDate(e.presente.expiresOn)}</div>}</td>
              <td data-l="Situação"><BadgeEnvio e={e} hoje={hoje} /></td>
              <td data-l="Aula">
                {e.aula ? (
                  <>
                    {fmtDate(e.aula.date)} · {hhmm(e.aula.time)}
                    <div className="cli-sub">{e.aula.status === "cancelada" ? "cancelada" : e.aula.attendance || e.aula.unit}</div>
                  </>
                ) : <span className="cli-sub">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const avisarPresente = (nome, r) => {
  const primeiro = nome.split(" ")[0];
  if (r?.ok) toast(`🌟 ${primeiro} é madrinha${r.jaTinha ? " — o presente deste mês ela já tinha." : " e já ganhou o presente deste mês. 🎁"}`, "success");
  else toast(`🌟 ${primeiro} é madrinha, mas o presente do mês ficou pendente: ${r?.motivo || "tente de novo mais tarde."}`, "info");
};

/* Nomear (ou editar) uma madrinha. A aluna vem do cadastro; a turma é texto
   livre, com as turmas em que ela já está marcada como sugestão. */
export function MadrinhaForm({ madrinha, madrinhas = [], onSalvo }) {
  const { data } = useStore();
  const { close } = useModal();
  const editando = !!madrinha;
  const [clientId, setClientId] = useState(madrinha?.clientId || "");
  const [turma, setTurma] = useState(madrinha?.turma || "");
  const [obs, setObs] = useState(madrinha?.obs || "");
  const [busy, setBusy] = useState(false);
  const duracao = Number(data.meta?.duracaoAulaMin) || 120;

  const jaSao = new Set(madrinhas.filter((m) => m.ativa).map((m) => m.clientId));
  const opcoes = (data.clients || [])
    .filter((c) => c.status !== "cancelado" && c.status !== "lead" && !jaSao.has(c.id))
    .map((c) => ({ value: c.id, label: c.name, hint: [c.unit, c.plan === "mensalista" ? "mensalista" : "avulsa"].filter(Boolean).join(" · "), icon: "👩" }));

  // turmas futuras da aluna, como sugestão para o campo "Turma"
  const sugestoes = useMemo(() => {
    const id = Number(clientId);
    if (!id) return [];
    const client = (data.clients || []).find(c => c.id === id);
    if (!client) return [];
    const dela = (data.bookings || []).filter((b) => b.status !== "cancelada" && bookingBelongsToClient(b, client));
    return agruparAgendamentos(dela).map((t) => `${t.dia} ${faixaHorario(t.time, duracao)}${t.unit ? ` · ${t.unit}` : ""}`);
  }, [clientId, data, duracao]);

  const salvar = async () => {
    if (!clientId) { toast("Escolha a aluna.", "info"); return; }
    setBusy(true);
    try {
      if (editando) {
        await api.madrinhas.editar(madrinha.id, { turma, obs });
        toast("Madrinha atualizada.", "success");
      } else {
        const c = (data.clients || []).find((x) => x.id === Number(clientId));
        if (!(await confirmModal({
          title: "Nova madrinha de turma",
          message: `${c?.name} vira madrinha${turma.trim() ? ` da turma ${turma.trim()}` : ""}?\n\n` +
            `• Ganha agora 1 aula de presente (a deste mês).\n` +
            `• Todo dia 1 o sistema dá mais 1 aula de presente, enquanto ela for madrinha.\n` +
            `• Cada presente vale 30 dias e ela escolhe o horário no portal.`,
          confirmLabel: "Confirmar",
        }))) { setBusy(false); return; }
        const r = await api.madrinhas.criar({ clientId: Number(clientId), turma, obs });
        avisarPresente(c?.name || "Ela", r.presente);
      }
      close();
      await onSalvo?.();
    } catch (e) { toast(e.message || "Não foi possível salvar.", "error"); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={editando ? `🌟 Editar madrinha — ${madrinha.nome.split(" ")[0]}` : "🌟 Nova madrinha de turma"} footer={<>
      <button className="btn ghost" onClick={close}>Cancelar</button>
      <div style={{ flex: 1 }} />
      <button className="btn" onClick={salvar} disabled={busy || !clientId}>{busy ? "Salvando…" : editando ? "Salvar" : "Tornar madrinha"}</button>
    </>}>
      <div className="help">
        A madrinha ganha <b>1 aula de presente por mês</b> — a primeira na hora, as seguintes todo dia 1.
        O presente aparece no portal dela e vale 30 dias.
      </div>
      <div className="field" style={{ marginTop: "1rem" }}>
        <label>Aluna</label>
        {editando
          ? <input value={madrinha.nome} disabled />
          : <Select value={clientId} onChange={(v) => { setClientId(v); setTurma(""); }} options={opcoes} searchable placeholder="Escolha no cadastro de alunas" />}
      </div>
      <div className="field">
        <label>Turma que ela apadrinha (opcional)</label>
        <input value={turma} maxLength={120} list="madrinha-turmas" onChange={(e) => setTurma(e.target.value)} placeholder="Ex.: Terça 14:00 · Ipatinga" />
        <datalist id="madrinha-turmas">{sugestoes.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      <div className="field">
        <label>Observação (opcional — só o painel vê)</label>
        <input value={obs} maxLength={200} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: recebe as alunas novas da turma" />
      </div>
    </Modal>
  );
}
MadrinhaForm.accessModule = "alunos";
