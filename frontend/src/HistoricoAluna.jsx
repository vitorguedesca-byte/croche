import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";
import "./HistoricoAluna.css";

/* Linha do tempo da ficha (Vitor, 06/12/2026). A Inêz lê aqui, em ordem, o
   que a aluna fez, o que a escola fez e o que o sistema fez — e por quê. No
   topo, "Como está agora" responde de cara as perguntas de sempre: pode marcar
   reposição? a mensalidade está em dia? quando é a próxima aula?
   Os eventos vêm prontos do backend (historicoAluna.js); aqui é só leitura. */

const QUEM = {
  aluna: { label: "Aluna", ic: "👩" },
  escola: { label: "Escola", ic: "🏫" },
  sistema: { label: "Sistema", ic: "⚙️" },
  whatsapp: { label: "WhatsApp automático", ic: "💬" },
  agenda: { label: "Agenda", ic: "🗓️" },
};

const FILTROS = [
  ["tudo", "Tudo"],
  ["problemas", "⛔ Recusas e avisos"],
  ["reposicao", "🔁 Reposição"],
  ["aulas", "📅 Aulas"],
  ["mensalidade", "🧾 Mensalidades"],
  ["whatsapp", "💬 WhatsApp"],
  ["portal", "🔑 Portal"],
  ["cadastro", "🪪 Cadastro"],
];

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const mesTitulo = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
const diaCurto = (iso) => {
  const d = new Date(`${iso}T00:00Z`);
  return { n: iso.slice(8, 10), s: SEMANA[d.getUTCDay()] };
};
const menosDias = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - n * 86400000).toISOString().slice(0, 10);
};

// "Entrou no portal" três vezes no mesmo dia vira uma linha só
function agrupar(eventos) {
  const out = [];
  for (const e of eventos) {
    const ant = out[out.length - 1];
    if (ant && ant.titulo === e.titulo && ant.at.slice(0, 10) === e.at.slice(0, 10) && ant.quem === e.quem && (ant.porque || "") === (e.porque || "")) {
      ant.vezes = (ant.vezes || 1) + 1;
      continue;
    }
    out.push({ ...e });
  }
  return out;
}

export function HistoricoAluna({ clientId }) {
  const [dados, setDados] = useState(null);
  const [desde, setDesde] = useState(null);
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const [filtro, setFiltro] = useState("tudo");
  const [busca, setBusca] = useState("");
  const geracao = useRef(0);

  const carregar = async (novoDesde) => {
    const g = ++geracao.current;
    setBusy(true); setErro("");
    try {
      const r = await api.getHistorico(clientId, novoDesde);
      if (g !== geracao.current) return;
      setDados(r); setDesde(r.desde);
    } catch (e) {
      if (g === geracao.current) setErro(e.message);
    } finally {
      if (g === geracao.current) setBusy(false);
    }
  };
  useEffect(() => { setDados(null); setFiltro("tudo"); setBusca(""); carregar(); return () => { geracao.current++; }; }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps

  const visiveis = useMemo(() => {
    if (!dados) return [];
    const q = busca.trim().toLowerCase();
    return agrupar(dados.eventos.filter((e) => {
      if (filtro === "problemas" && !["erro", "aviso"].includes(e.tom)) return false;
      if (!["tudo", "problemas"].includes(filtro) && e.area !== filtro) return false;
      if (q && !`${e.titulo} ${e.porque || ""} ${e.quemNome || ""}`.toLowerCase().includes(q)) return false;
      return true;
    }));
  }, [dados, filtro, busca]);

  const contagem = useMemo(() => {
    const c = {};
    for (const e of dados?.eventos || []) {
      c[e.area] = (c[e.area] || 0) + 1;
      if (["erro", "aviso"].includes(e.tom)) c.problemas = (c.problemas || 0) + 1;
    }
    c.tudo = dados?.eventos.length || 0;
    return c;
  }, [dados]);

  // mês → dia → eventos
  const porMes = useMemo(() => {
    const meses = [];
    for (const e of visiveis) {
      const mes = e.at.slice(0, 7), dia = e.at.slice(0, 10);
      let M = meses[meses.length - 1];
      if (!M || M.mes !== mes) meses.push(M = { mes, dias: [] });
      let D = M.dias[M.dias.length - 1];
      if (!D || D.dia !== dia) M.dias.push(D = { dia, eventos: [] });
      D.eventos.push(e);
    }
    return meses;
  }, [visiveis]);

  if (!dados) {
    return (
      <div className="lt">
        <p className="cli-sub" role="status">{erro || "Montando a linha do tempo…"}</p>
        {erro && <button className="btn ghost sm" onClick={() => carregar()}>Tentar novamente</button>}
      </div>
    );
  }

  return (
    <section className="lt" aria-label="Linha do tempo da aluna">
      <div className="lt-agora">
        <div className="lt-agora-h">
          <b>Como está agora</b>
          <button className="btn ghost sm" disabled={busy} onClick={() => carregar(desde)}>{busy ? "Atualizando…" : "Atualizar"}</button>
        </div>
        {dados.agora.map((it) => (
          <div key={it.k} className={`lt-agora-it tom-${it.tom}`}>
            <span className="lt-dot" aria-hidden="true" />
            <div>
              <div className="lt-agora-t">{it.titulo}</div>
              {it.detalhe && <div className="lt-agora-d">{it.detalhe}</div>}
            </div>
          </div>
        ))}
      </div>

      <div className="lt-ctrl">
        <div className="lt-chips" role="group" aria-label="Filtrar eventos">
          {FILTROS.filter(([k]) => k === "tudo" || contagem[k]).map(([k, label]) => (
            <button key={k} className={`lt-chip${filtro === k ? " on" : ""}${k === "problemas" ? " prob" : ""}`} onClick={() => setFiltro(k)} aria-pressed={filtro === k}>
              {label} <span>{contagem[k] || 0}</span>
            </button>
          ))}
        </div>
        <input className="lt-busca" placeholder="Buscar (ex.: 23/10, crédito, PIN)" value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={60} aria-label="Buscar na linha do tempo" />
      </div>

      <div className="lt-legenda" aria-hidden="true">
        {Object.entries(QUEM).map(([k, q]) => <span key={k} className={`lt-quem q-${k}`}>{q.ic} {q.label}</span>)}
      </div>

      {erro && <p role="alert" className="lt-erro">{erro}</p>}

      {!visiveis.length && <div className="prof-empty">Nada {filtro === "tudo" && !busca ? "registrado" : "com esse filtro"} desde {desde.split("-").reverse().join("/")}.</div>}

      {porMes.map((M) => (
        <div key={M.mes} className="lt-mes">
          <h5>{mesTitulo(M.mes)}</h5>
          {M.dias.map((D) => {
            const d = diaCurto(D.dia);
            return (
              <div key={D.dia} className="lt-dia">
                <div className="lt-data"><b>{d.n}</b><span>{d.s}</span></div>
                <div className="lt-evs">
                  {D.eventos.map((e) => {
                    const q = QUEM[e.quem] || QUEM.sistema;
                    return (
                      <article key={e.id} className={`lt-ev tom-${e.tom}`}>
                        <span className="lt-ic" aria-hidden="true">{e.icone}</span>
                        <div className="lt-corpo">
                          <div className="lt-t">{e.titulo}{e.vezes > 1 && <span className="lt-vezes"> · {e.vezes}x</span>}</div>
                          {e.porque && (
                            <div className="lt-pq">
                              {["erro", "aviso"].includes(e.tom) && <b>Por quê: </b>}{e.porque}
                            </div>
                          )}
                          <div className="lt-meta">
                            <span className={`lt-quem q-${e.quem}`}>{q.ic} {e.quemNome ? `${q.label} · ${e.quemNome}` : q.label}</span>
                            <span>{e.soData ? "dia" : e.at.slice(11, 16)}</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      <div className="lt-mais">
        {dados.temMaisAntigo
          ? <button className="btn sec sm" disabled={busy} onClick={() => carregar(menosDias(desde, 90))}>{busy ? "Carregando…" : "Ver os 3 meses anteriores"}</button>
          : <span className="cli-sub">Início do histórico desta aluna.</span>}
        <p className="cli-sub">Desde {desde.split("-").reverse().join("/")}. Tentativas recusadas e acessos ao portal aparecem a partir de 06/12/2026; antes disso, só o que ficou gravado nas aulas, créditos, mensalidades e WhatsApp.</p>
      </div>
    </section>
  );
}
