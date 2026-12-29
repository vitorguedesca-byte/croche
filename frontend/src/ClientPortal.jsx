import { useState, useEffect, useLayoutEffect, useRef } from "react";
// "toast" abaixo é o aviso de erro global — apelidado porque o portal tem um
// estado local com o mesmo nome (que antes escondia esta função e quebrava os
// avisos de erro silenciosamente).
import { toast as toastErro, confirmModal } from "./toast.jsx";
import { api } from "./api.js";
import { WaIcon } from "./icons.jsx";
import PixQR from "./PixQR.jsx";
import Agendamentos from "./Agendamentos.jsx";
import { Recibo } from "./Recibos.jsx";
import { EntrarComChave } from "./Chaves.jsx";
import { ConviteInstalacao, disconnectPush } from "./PwaControls.jsx";
import { CartaoBeneficios } from "./Beneficios.jsx";
import { ConviteAluna } from "./Convites.jsx";
import { AceiteTermos } from "./TermosAluna.jsx";
import { Ano, Frequencia } from "./RotinasPortal.jsx";
import { baixarAula } from "./calendario.js";
import { AvisoInadimplente, MensalidadeInicio, PerfilAluna, ProximaAulaInicio, SECOES_ALUNAS, secaoDoEndereco } from "./PortalAlunas.jsx";
import NavegacaoPortal from "./NavegacaoPortal.jsx";
import { enderecoFotoAluna, useFotoPerfil } from "./FotoPerfil.jsx";
import CabecalhoPortal from "./CabecalhoPortal.jsx";
import { fmtDate, fmtDateLong, todayISO, addDays, waLink, money, faixaHorario, compLabel, PLANOS_MENSALISTA, valorPlanoMeta, temAcrescimo, aulasSeChocam, dowMon, PGTO_PRESENTE } from "./helpers.js";

const CPF_KEY = "fqc_portal_cpf";
// WhatsApp da escola: (31) 98496-6403 — sem o "55", que o waLink já acrescenta
const WA_ESCOLA = "31984966403";
const getStored = () => { try { return localStorage.getItem(CPF_KEY) || ""; } catch { return ""; } };
// Cada sessão usa o ID da ficha da unidade escolhida.
const portalKey = (client) => String(client.id);

// Dias inteiros entre duas datas 'YYYY-MM-DD' (sem fuso atrapalhar a conta)
const diasEntre = (de, ate) =>
  Math.round((new Date(ate + "T12:00:00Z") - new Date(de + "T12:00:00Z")) / 86400000);

// Segunda-feira da semana de uma data — usada apenas no filtro visual da agenda.
const segundaISO = (iso) => addDays(iso, -((new Date(iso + "T00:00").getDay() + 6) % 7));

function statusText(b) {
  if (b.status === "cancelada") return "Cancelada";
  if (b.attendance === "presente") return "Presente ✓";
  if (b.attendance === "falta") return "Faltou";
  return "Agendada";
}

function PortalShell({ children, comAbas }) {
  return <main className={comAbas ? "pt-bg portal-pwa portal-alunas" : "pt-bg"}><div className={comAbas ? "pt-container portal-conteudo" : "pt-container"}>{children}</div></main>;
}

function PinBoxes({ value, onChange, idp }) {
  const digits = Array.from({ length: 4 }, (_, i) => value[i] || "");
  return (
    <div className="pt-pin">
      {digits.map((d, i) => (
        <input key={i} id={`ptpin-${idp}-${i}`} type="password" inputMode="numeric" aria-label={`Dígito ${i + 1} de 4`} maxLength={1} value={d} className="pt-pin-box"
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 1);
            const next = value.split(""); next[i] = v;
            onChange(next.join("").slice(0, 4));
            if (v && i < 3) { const el = document.getElementById(`ptpin-${idp}-${i + 1}`); if (el) el.focus(); }
          }}
          onKeyDown={(e) => { if (e.key === "Backspace" && !d && i > 0) { const el = document.getElementById(`ptpin-${idp}-${i - 1}`); if (el) el.focus(); } }}
        />
      ))}
    </div>
  );
}

// No tablet da sala, o portal desloga sozinho depois desse tempo parado —
// senão a próxima aluna pega o aparelho com os dados da anterior na tela.
const KIOSK_IDLE_MS = 3 * 60 * 1000;

export default function ClientPortal({ onBack, fromSite, kiosk, onSairKiosk }) {
  const [phone, setPhone] = useState("");
  // aparelho compartilhado nunca guarda o CPF de quem usou antes
  const [input, setInput] = useState(kiosk ? "" : getStored);
  const [data, setData] = useState(null);
  const urlFoto = phone && data && !kiosk ? enderecoFotoAluna(phone) : null;
  const { foto, recarregarFoto } = useFotoPerfil(urlFoto);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  // Ex-aluna (ficha inativada): o portal não abre, mas oferece a volta (backend/src/volta.js)
  const [exAluna, setExAluna] = useState(false);
  const [authStep, setAuthStep] = useState("phone"); // phone | unit | create | enter
  const [units, setUnits] = useState([]);
  const [selectedUnit, setSelectedUnit] = useState("");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const sessionEpoch = useRef(0);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [screen, setScreen] = useState("home"); // home | enroll | pay
  const [navegacao, setNavegacao] = useState(() => ({ secao: secaoDoEndereco() }));
  const { secao } = navegacao;
  const rolagemDaSecao = useRef(0);
  const [payBooking, setPayBooking] = useState(null);
  const [absenceFor, setAbsenceFor] = useState(null);
  const [absenceText, setAbsenceText] = useState("");
  // Prévia do "Não poderei ir" aberto: { id, aviso } — se a aula vai virar crédito.
  const [absencePrevia, setAbsencePrevia] = useState(null);
  // Aulas que a aluna acabou de liberar nesta tela. A aula sai da lista na hora,
  // sem depender do recarregamento — se a resposta do servidor demorar (ou vier
  // atrasada), ela não fica olhando para uma aula que já cancelou.
  const [liberadasAgora, setLiberadasAgora] = useState({});
  /* O que ela está escolhendo no calendário:
     "normal" = aula do plano · "repor" = gasta 1 crédito · "extra" = usa a aula
     extra já paga · "presente" = usa a aula de presente da escola. Era um
     booleano ("repondo") e virou modo quando a aula extra passou a ser
     comprada aqui dentro. */
  const [modo, setModo] = useState("normal");
  /* Recorte de "Minhas próximas aulas". A mensalista tem aula marcada semana a
     semana até onde a agenda foi montada — mostrar tudo virava uma parede de
     cartões iguais. Começa no MÊS: é o horizonte que ela realmente planeja, e
     sempre tem algo dentro (a semana pode estar vazia numa sexta à noite). */
  const [periodo, setPeriodo] = useState("mes"); // semana | mes | todas
  const marcarLiberada = (id, campos) => setLiberadasAgora((m) => ({ ...m, [id]: { status: "cancelada", ...campos } }));

  useEffect(() => {
    if (kiosk) return;
    const sincronizar = () => {
      setNavegacao({ secao: secaoDoEndereco(), alvoId: "aluna-titulo-secao" });
      setScreen("home");
      setModo("normal");
    };
    window.addEventListener("hashchange", sincronizar);
    return () => window.removeEventListener("hashchange", sincronizar);
  }, [kiosk]);

  useLayoutEffect(() => {
    if (!navegacao.alvoId) return;
    const alvo = document.getElementById(navegacao.alvoId);
    if (!alvo) return;
    // Posiciona a tela antes de exibir a nova aba, ainda com o foco no destino.
    alvo.focus({ preventScroll: true });
    if (navegacao.alvoId === "pt-agenda") alvo.scrollIntoView({ block: "start", behavior: "instant" });
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [navegacao]);

  const load = async (p) => {
    const epoch = sessionEpoch.current;
    setLoading(true); setErr("");
    try {
      const d = await api.portal.get(p);
      if (epoch !== sessionEpoch.current) return;
      setData(d); setPhone(p);
    } catch (e) { if (epoch === sessionEpoch.current) { setErr(e.message || "Não consegui carregar."); setData(null); } }
    finally { setLoading(false); }
  };

  // Recarga silenciosa: atualiza os dados sem piscar a tela e, se a rede
  // tropeçar, não faz nada. O `load` acima zera `data` quando falha — o que
  // jogaria a aluna de volta para o login no meio de uma atualização de fundo.
  const refreshSilencioso = async (p = phone) => {
    const epoch = sessionEpoch.current;
    try { const updated = await api.portal.get(p); if (epoch === sessionEpoch.current) setData(updated); } catch {}
  };

  const checkCpf = async (cpfExplicit, unit) => {
    const raw = typeof cpfExplicit === "string" ? cpfExplicit : input;
    const cpf = raw.replace(/\D/g, "");
    if (cpf.length !== 11) { setErr("Digite o seu CPF (11 números)."); return; }
    const epoch = sessionEpoch.current;
    setLoading(true); setErr(""); setExAluna(false);
    setSelectedUnit(unit || "");
    try {
      const r = await api.auth.check(cpf, unit);
      if (epoch !== sessionEpoch.current) return;
      if (!r.exists) { setErr("CPF não cadastrado. Toque em “Agendar aula” na página inicial para fazer a sua primeira aula. 💚"); setLoading(false); return; }
      if (!kiosk) { try { localStorage.setItem(CPF_KEY, cpf); } catch {} }
      if (r.units?.length > 1) {
        setUnits(r.units);
        setAuthStep("unit");
      } else {
        setSelectedUnit(r.unit || unit || "");
        setAuthStep(r.hasPin ? "enter" : "create");
      }
    } catch (e) {
      if (epoch !== sessionEpoch.current) return;
      // o CPF fica guardado para a tela da volta já abrir com ele
      if (e.data?.exAluna) { setExAluna(true); if (!kiosk) { try { localStorage.setItem(CPF_KEY, cpf); } catch {} } }
      setErr(e.message);
    } finally {
      if (epoch === sessionEpoch.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!kiosk && !data) {
      try {
        const params = new URLSearchParams(window.location.search);
        const urlCpf = params.get("cpf");
        const initial = (urlCpf || getStored() || "").replace(/\D/g, "");
        if (initial.length === 11) {
          setInput(initial);
          checkCpf(initial);
        }
      } catch {}
    }
  }, []);
  const createPin = async () => {
    if (pin.length !== 4) { setErr("O PIN deve ter 4 números."); return; }
    if (pin !== pinConfirm) { setErr("Os PINs não conferem."); setPinConfirm(""); return; }
    setLoading(true); setErr("");
    const epoch = sessionEpoch.current;
    try { const r = await api.auth.setPin(input.replace(/\D/g, ""), pin, selectedUnit); if (epoch === sessionEpoch.current) await load(portalKey(r.client)); }
    catch (e) { if (epoch === sessionEpoch.current) { setErr(e.message); setLoading(false); } }
  };
  const enterPin = async () => {
    if (pin.length !== 4) { setErr("Digite os 4 números do seu PIN."); return; }
    setLoading(true); setErr("");
    const epoch = sessionEpoch.current;
    try { const r = await api.auth.login(input.replace(/\D/g, ""), pin, selectedUnit); if (epoch === sessionEpoch.current) await load(portalKey(r.client)); }
    catch (e) { if (epoch === sessionEpoch.current) { setErr(e.message); setPin(""); setLoading(false); } }
  };
  const disconnect = (chooseUnit = false) => {
    sessionEpoch.current++;
    if (phone && !kiosk) disconnectPush("/portal", phone).catch(() => {});
    api.auth.logout().catch(() => {});
    if (!chooseUnit) {
      try { localStorage.removeItem(CPF_KEY); } catch {}
      setInput("");
      setUnits([]);
    }
    setPhone(""); setData(null); setScreen("home");
    setAuthStep(chooseUnit ? "unit" : "phone");
    setSelectedUnit(""); setPin(""); setPinConfirm(""); setErr(""); setExAluna(false); setLiberadasAgora({});
    setPayBooking(null); setAbsenceFor(null); setAbsenceText(""); setAbsencePrevia(null);
    setModo("normal"); setBusy(false); setToast("");
    setLoading(false);
  };
  useEffect(() => {
    if (!phone || kiosk) return;
    const refresh = event => { if (event.data?.type === "fqc-refresh") refreshSilencioso(phone); };
    navigator.serviceWorker?.addEventListener("message", refresh);
    return () => navigator.serviceWorker?.removeEventListener("message", refresh);
  }, [phone, kiosk]);
  useEffect(() => {
    const expired = () => { disconnect(); setErr("Sessão encerrada. Entre novamente com seu PIN."); };
    window.addEventListener("fqc-portal-expired", expired);
    return () => window.removeEventListener("fqc-portal-expired", expired);
  }, []);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  // Quiosque: qualquer toque reinicia a contagem; parado demais, cai fora sozinho.
  useEffect(() => {
    if (!kiosk || !data) return;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => { disconnect(); }, KIOSK_IDLE_MS); };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"];
    eventos.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(timer); eventos.forEach((e) => window.removeEventListener(e, reset)); };
  }, [kiosk, data]);

  /* ---------- login (WhatsApp + PIN) ---------- */
  if (!data) {
    return (
      <PortalShell>
        <div className="pt-card pt-connect">
          <img src="/logo-1.PNG" className="pt-logo" alt="Fios que Curam" />
          <h1>Área do aluno(a)</h1>
          {kiosk && <div className="pt-kiosk-tag">🧶 Tablet da sala</div>}
          {authStep === "phone" && (<>
            <p className="pt-sub">Digite o seu CPF para acessar as suas aulas.</p>
            <label className="pt-label" htmlFor="portal-cpf">Seu CPF</label>
            <input id="portal-cpf" className="pt-input" inputMode="numeric" placeholder="000.000.000-00" value={input}
              onChange={(e) => { setInput(e.target.value); if (exAluna) { setExAluna(false); setErr(""); } }} onKeyDown={(e) => e.key === "Enter" && checkCpf()} />
            {/* Ex-aluna: em vez do erro, o convite para voltar. A volta é a tela de
                matrícula em modo volta (só planos, sem taxa) — a ficha volta a ficar
                ativa quando o Pix cai. No tablet da sala a tela não sai do portal. */}
            {err && exAluna && (
              <div className="pt-fc-resume" style={{ textAlign: "left", lineHeight: 1.5, marginBottom: 0 }}>
                {err}
                {kiosk ? (
                  <p className="pt-hint" style={{ marginBottom: 0 }}>
                    Para voltar, abra o portal no seu celular (<b>fiosquecuram.com.br/portal</b>) ou fale com a equipe aqui da sala. 💚
                  </p>
                ) : (
                  <button className="pt-btn" style={{ marginTop: ".9rem" }} onClick={() => { window.location.href = "/agendar?volta=1"; }}>
                    💚 Quero voltar às aulas
                  </button>
                )}
              </div>
            )}
            {err && !exAluna && (
              <div className="pt-err" style={{ textAlign: "left", lineHeight: 1.45 }}>
                {err}
                <div style={{ marginTop: ".65rem" }}>
                  <a
                    className="pt-link"
                    style={{ fontWeight: 600, color: "var(--green-deep, #1c5e33)", textDecoration: "underline" }}
                    href={waLink(WA_ESCOLA, "Olá! Tentei acessar a área da aluna e preciso de ajuda com meu cadastro/pagamento.")}
                    target="_blank"
                    rel="noreferrer"
                  >
                    💬 Falar com a escola no WhatsApp →
                  </a>
                </div>
              </div>
            )}
            {!exAluna && <button className="pt-btn" onClick={checkCpf} disabled={loading}>{loading ? "Verificando…" : "Continuar"}</button>}
            <p className="pt-hint">É a sua primeira vez? Toque em <b>Agendar aula</b> na página inicial. 💚</p>
          </>)}
          {authStep === "unit" && (<>
            <p className="pt-sub">Escolha a unidade que deseja acessar.</p>
            {units.map(unit => (
              <button className="pt-btn" key={unit} onClick={() => checkCpf(input, unit)} disabled={loading}>{unit}</button>
            ))}
            {err && <div className="pt-err" role="alert">{err}</div>}
            {exAluna && !kiosk && (
              <a className="pt-link" href="/agendar?volta=1">Quero voltar às aulas</a>
            )}
            <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={() => disconnect()}>← Voltar ao CPF</button>
          </>)}
          {(authStep === "create" || authStep === "enter") && units.length > 1 && (
            <p className="pt-unit">Unidade selecionada: <b>{selectedUnit}</b></p>
          )}
          {authStep === "create" && (<>
            <p className="pt-sub">Crie um PIN de 4 números para acessar o portal com seu CPF nas próximas vezes.</p>
            <label className="pt-label" style={{ textAlign: "center" }}>Escolha o seu PIN</label>
            <PinBoxes value={pin} onChange={setPin} idp="a" />
            <label className="pt-label" style={{ textAlign: "center", marginTop: "1rem" }}>Confirme o PIN</label>
            <PinBoxes value={pinConfirm} onChange={setPinConfirm} idp="b" />
            {err && <div className="pt-err">{err}</div>}
            <button className="pt-btn" onClick={createPin} disabled={loading}>{loading ? "Salvando…" : "Criar PIN e entrar"}</button>
            <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={() => disconnect(units.length > 1)}>← Voltar</button>
          </>)}
          {authStep === "enter" && (<>
            <p className="pt-sub">Digite o seu PIN de 4 números.</p>
            <PinBoxes value={pin} onChange={setPin} idp="a" />
            {err && <div className="pt-err">{err}</div>}
            <button className="pt-btn" onClick={enterPin} disabled={loading}>{loading ? "Entrando…" : "Entrar"}</button>
            <p className="pt-hint">
              {kiosk ? "Esqueceu o PIN? Peça à administração da escola para redefinir seu acesso." : (
                <a className="pt-link" href={waLink(WA_ESCOLA, "Olá! Esqueci o PIN do Portal da Aluna e gostaria de solicitar a redefinição.")} target="_blank" rel="noreferrer">
                  Esqueci meu PIN. Solicitar redefinição à escola
                </a>
              )}
            </p>
            <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={() => disconnect(units.length > 1)}>{units.length > 1 ? "← Trocar unidade" : "← Voltar ao CPF"}</button>
          </>)}
          {!kiosk && !exAluna && authStep !== "create" && <EntrarComChave aluna disabled={loading} aoEntrar={async r => {
            const cpf = r.client.cpf || "";
            setInput(cpf);
            setUnits([]);
            setSelectedUnit(r.client.unit || "");
            if (cpf) {
              try { localStorage.setItem(CPF_KEY, cpf); } catch {}
              const lista = await api.auth.check(cpf).catch(() => null);
              setUnits(lista?.units || []);
            }
            await load(portalKey(r.client));
          }} />}
          {!kiosk && <a className="pt-link" href="/landing.html" style={{ display: "block", marginTop: "1.2rem" }}>← Voltar ao site</a>}
        </div>
      </PortalShell>
    );
  }

  /* ---------- conectado ---------- */
  if (data.termos && !data.termos.aceitoEm) {
    return (
      <PortalShell>
        <AceiteTermos portalKey={phone} versao={data.termos.versao} nome={(data.client?.name || "").split(" ")[0]} tablet={kiosk}
          onAceito={termos => setData(atual => atual && { ...atual, termos })} onSair={() => disconnect()} />
      </PortalShell>
    );
  }
  const t = todayISO();
  // O que ela liberou agora vale por cima do que veio do servidor, até o
  // recarregamento trazer o mesmo estado.
  const bookings = data.bookings.map((b) => (liberadasAgora[b.id] ? { ...b, ...liberadasAgora[b.id] } : b));
  const ativos = bookings.filter((b) => b.status !== "cancelada");
  const prox = ativos.filter((b) => b.date >= t).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  /* Fim de cada recorte, sempre contando de HOJE para a frente:
     semana = até o domingo desta semana
     mês    = até o último dia do mês corrente */
  const fimDaSemana = addDays(segundaISO(t), 6);
  const fimDoMes = (() => {
    const [y, m] = t.split("-").map(Number);
    return `${y}-${String(m).padStart(2, "0")}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  })();
  const limitePeriodo = periodo === "semana" ? fimDaSemana : periodo === "mes" ? fimDoMes : null;
  const proxFiltradas = limitePeriodo ? prox.filter((b) => b.date <= limitePeriodo) : prox;
  const PERIODOS = [
    ["semana", "Semana", prox.filter((b) => b.date <= fimDaSemana).length],
    ["mes", "Mês", prox.filter((b) => b.date <= fimDoMes).length],
    ["todas", "Todas", prox.length],
  ];
  const passadas = bookings.filter((b) => b.date < t).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  /* Se a aula liberada virou crédito de reposição — e, se não virou, por quê.
     O crédito é achado pela aula de origem; o motivo vem gravado na aula
     (creditoMotivo). Aula liberada antes de 28/10/2026 sem crédito não tem o
     motivo guardado, e aí a tela não diz nada em vez de adivinhar. */
  const creditos = (data.makeup && data.makeup.creditos) || [];
  const creditoDaLiberada = (b) => {
    if (creditos.some((c) => c.originBookingId === b.id))
      return <div className="pt-lib-ok">💚 Gerou 1 crédito de reposição.</div>;
    if (b.creditoMotivo && cliente.plan === "mensalista")
      return <div className="pt-sub2" style={{ marginTop: ".4rem" }}>ℹ️ Sem crédito de reposição. {b.creditoMotivo}</div>;
    return null;
  };
  // Aulas que ela liberou (cancelou ou avisou que não vai): continuam visíveis
  // para ela ter certeza de que o aviso foi registrado.
  const liberadas = bookings
    .filter((b) => b.status === "cancelada" && b.date >= t)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const nome = ((data.client && data.client.name) || "").split(" ")[0] || "aluno(a)";
  const meta = data.meta || {};
  const cliente = data.client || {};
  // Regras do plano, calculadas pelo backend (pacote do mês da escala). O
  // calendário mostra toda vaga livre; o dia é que explica por que não dá.
  const regras = data.regras || {};
  const mensalistaEscala = cliente.plan === "mensalista" && cliente.mensalistaTipo === "escala";
  const podeMarcarAulaNormal = cliente.plan !== "mensalista" || mensalistaEscala;
  // Mensalidade vencida em aberto: nada de benefício nem aula nova até regularizar.
  const inadimplente = !!data.inadimplente;
  const marcaAulaAgora = podeMarcarAulaNormal && !inadimplente;
  const temGradeRegular = ativos.some((b) => b.date >= t && b.paymentMethod === "Mensalista");
  // Depois do Pix a aluna já é mensalista, mas ainda precisa escolher os 1 ou 2
  // padrões que serão reservados por 12 meses. Escala não monta grade: marca
  // cada ocorrência separadamente.
  const precisaMontarGrade = cliente.plan === "mensalista" && cliente.mensalistaTipo !== "escala" && !!cliente.weeklyFreq && !temGradeRegular;
  // Já mensalista em outra unidade (outra ficha): não convida a matricular de novo aqui
  const podeConverter = (cliente.plan !== "mensalista" && cliente.matriculaStatus !== "devolvida" && !data.mensalistaEm) || precisaMontarGrade;

  // Mensagem de retorno ao liberar a aula: diz se virou crédito de reposição ou não.
  const avisoLiberacao = (r, base) => {
    if (r && r.credito) return `${base} Você ganhou 1 crédito de reposição! 💚`;
    if (r && r.devolvido) return `${base} ${r.motivo}`;
    if (r && r.motivo) return `${base} ${r.motivo}`;
    return base;
  };
  /* Com a mensalidade em atraso a liberação não gera crédito, e pagar depois não
     gera para trás. Ela precisa saber ANTES de liberar, não descobrir depois. */
  const emAtrasoRepo = !!(data.makeup && data.makeup.codigo === "atraso");
  const avisoAtrasoRepo = "Sua mensalidade está em atraso: esta aula não vai gerar crédito de reposição, nem depois do pagamento.";
  // Aula de presente não se remarca: ela precisa saber ANTES de liberar.
  const ehPresente = (b) => b.paymentMethod === PGTO_PRESENTE;
  const avisoPresente = "Esta é a sua aula de presente 🎁 — se você liberar, ela não é remarcada.";
  /* O que liberar esta aula vai dar, perguntado ao servidor na hora — é ali que
     moram o teto do mês e o prazo. Sem resposta, ficam os dois avisos que a tela
     já sabe sozinha. */
  const previaLiberacao = async (b) => {
    try {
      const r = await api.portal.liberarPrevia(phone, b.id);
      if (r) return r.credito ? `✓ ${r.aviso}` : r.aviso ? `⚠️ ${r.aviso}` : "";
    } catch { /* cai no aviso local */ }
    return ehPresente(b) ? `⚠️ ${avisoPresente}` : emAtrasoRepo ? `⚠️ ${avisoAtrasoRepo}` : "";
  };
  const abrirAbsence = async (b) => {
    if (absenceFor === b.id) { setAbsenceFor(null); return; }
    setAbsenceFor(b.id); setAbsenceText(""); setAbsencePrevia(null);
    const aviso = await previaLiberacao(b);
    setAbsencePrevia({ id: b.id, aviso });
  };
  const doCancel = async (b) => {
    setBusy(true);
    const previa = await previaLiberacao(b);
    setBusy(false);
    const aviso = previa ? `\n\n${previa}` : "";
    if (!(await confirmModal({ title: "Cancelar aula", message: `Cancelar a sua aula de ${fmtDateLong(b.date)} às ${b.time}?\n\nA vaga ficará livre para outra pessoa.${aviso}`, confirmLabel: "Cancelar aula", cancelLabel: "Voltar", tone: "danger" }))) return;
    setBusy(true);
    try {
      const r = await api.portal.cancel(phone, b.id);
      marcarLiberada(b.id, {});           // sai da lista na hora
      setAbsenceFor((f) => (f === b.id ? null : f));
      flash(avisoLiberacao(r, "Aula cancelada."));
      await load(phone);
    } catch (e) { toastErro(e.message, "error"); } finally { setBusy(false); }
  };
  const doAbsence = async (b) => {
    setBusy(true);
    const motivo = absenceText.trim();
    try {
      const r = await api.portal.absence(phone, b.id, motivo);
      marcarLiberada(b.id, { absenceReason: motivo || "Avisou que não poderá ir" });
      flash(avisoLiberacao(r, "Aviso enviado. Obrigada por avisar! 💚"));
      setAbsenceFor(null); setAbsenceText("");
      await load(phone);
    } catch (e) { toastErro(e.message, "error"); } finally { setBusy(false); }
  };
  const doBook = async (slot, modoEscolhido = modo) => {
    const quando = `${slot.unit}\n${fmtDateLong(slot.date)} às ${slot.time}`;
    const cfg = {
      repor: { title: "Confirmar reposição", message: `Usar 1 crédito de reposição nesta aula?\n\n${quando}`, confirmLabel: "Usar crédito", okMsg: "Reposição marcada! Te espero lá. 💚" },
      // A aula extra já está paga a esta altura — aqui ela só escolhe o horário.
      extra: { title: "Confirmar aula extra", message: `Usar a sua aula extra já paga neste horário?\n\n${quando}`, confirmLabel: "Marcar aula extra", okMsg: "Aula extra marcada! Te espero lá. 💚" },
      presente: {
        title: "Confirmar aula de presente",
        message: `Usar a sua aula de presente 🎁 neste horário?\n\n${quando}\n\nAtenção: se depois você desistir ou não puder ir, a aula de presente não é remarcada.`,
        confirmLabel: "Marcar aula de presente",
        okMsg: "Aula de presente marcada! Te espero lá. 🎁💚",
      },
      normal: {
        title: "Confirmar marcação",
        message: `Marcar somente esta aula em ${quando}?`,
        confirmLabel: "Marcar esta aula",
        okMsg: mensalistaEscala
          ? "Aula marcada! Esta marcação vale somente para a data escolhida. 💚"
          : "Aula marcada! Toque em “Pagar reserva” para confirmar. 💚",
      },
    }[modoEscolhido];
    if (!(await confirmModal({ title: cfg.title, message: cfg.message, confirmLabel: cfg.confirmLabel }))) return;
    const agendar = (reservaAnteriorId) => api.portal.book(phone, slot.id, data.client && data.client.name, modoEscolhido, reservaAnteriorId);
    setBusy(true);
    try {
      try {
        await agendar();
      } catch (e) {
        if (e.data?.codigo !== "confirmar_novo_presente") throw e;
        const confirmou = await confirmModal({
          title: "Usar outro presente nesta turma?",
          message: `${quando}\n\n${e.message}`,
          confirmLabel: "Usar outro presente",
          cancelLabel: "Voltar",
        });
        if (!confirmou) return;
        await agendar(e.data.reservaAnteriorId);
      }
      flash(cfg.okMsg);
      setModo("normal"); setScreen("home"); await load(phone);
    } catch (e) { toastErro(e.message, "error"); } finally { setBusy(false); }
  };
  const trocarSecao = (destino, modoNovo = "normal", alvoId) => {
    if (secao === destino && screen === "home" && modo === modoNovo && !alvoId) return;
    if (!kiosk && secao !== destino) window.history.pushState(null, "", "#" + destino);
    setNavegacao({ secao: kiosk ? secao : destino, alvoId: alvoId || "aluna-titulo-secao" });
    setScreen("home");
    setModo(modoNovo);
  };
  const irParaAgenda = (modoNovo = "normal") => trocarSecao("agenda", modoNovo, "pt-agenda");
  const abrirFluxo = (destino) => {
    rolagemDaSecao.current = window.scrollY;
    setScreen(destino);
    requestAnimationFrame(() => window.scrollTo(0, 0));
  };
  const fecharFluxo = () => {
    setScreen("home");
    requestAnimationFrame(() => window.scrollTo(0, rolagemDaSecao.current));
  };
  const concluirFluxo = async () => { fecharFluxo(); await load(phone); };
  const openPay = (b) => { setPayBooking(b); abrirFluxo("pay"); };
  const suporteHref = waLink(WA_ESCOLA, `Olá! Sou ${cliente.name || ""} e gostaria de falar sobre as minhas aulas. 💚`);
  const proximaAula = prox[0];
  const faturaEmAberto = (data.invoices || []).filter(i => i.status === "pendente")
    .sort((a, b) => a.competencia.localeCompare(b.competencia))[0];

  const ofertasVaga = marcaAulaAgora && (data.ofertas || []).filter(oferta => Date.parse(oferta.expiraEm) > Date.now()).map(({ id, expiraEm, slot }) => (
      <section className="op-panel op-beneficio" key={id}>
        <h2>Vaga da lista de espera</h2>
        <p>{fmtDateLong(slot.date)} às {slot.time} · {slot.unit}</p>
        <p>Confirme até {new Date(expiraEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}, enquanto houver vaga.</p>
        <div><button className="btn" disabled={busy} onClick={() => doBook(slot, "normal")}>Marcar essa aula</button></div>
      </section>
  ));

  const painelAgendamentos = (
    <section className="agendamentos-panel" aria-label="Meus agendamentos">
      <h2>Meus agendamentos</h2>
      <Agendamentos bookings={bookings} duracao={meta.duracaoAulaMin} />
    </section>
  );

  const plano = podeConverter && <ContinuarCard cliente={cliente} meta={meta} montarGrade={precisaMontarGrade} onContinuar={() => abrirFluxo("enroll")} />;

  const mensalidade = (
    <MensalidadeCard
      invoices={data.invoices}
      cliente={cliente}
      meta={meta}
      phone={phone}
      flash={flash}
      kiosk={kiosk}
      inadimplente={inadimplente}
      onPago={refreshSilencioso}
    />
  );

  /* Créditos, aula extra paga e presente das outras fichas dela (mesmo CPF,
     outra unidade). Só se marcam nos horários de lá, então o aviso leva direto
     para a entrada daquela unidade, em vez de parecer que sumiram. */
  const entrarNaUnidade = (unit) => {
    const cpf = (input || cliente.cpf || "").replace(/\D/g, "");
    disconnect(true);
    checkCpf(cpf, unit);
  };
  const avisoOutraUnidade = (data.emOutraUnidade || []).map((b) => {
    const itens = [
      b.creditos ? `${b.creditos} ${b.creditos === 1 ? "crédito" : "créditos"} de reposição` : null,
      b.extra ? "1 aula extra paga" : null,
      b.presentes ? `${b.presentes} ${b.presentes === 1 ? "aula" : "aulas"} de presente` : null,
    ].filter(Boolean);
    const texto = itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}` : itens[0];
    return (
      <section className="op-panel op-beneficio" key={b.unit}>
        <h2>Você tem aulas para marcar em {b.unit}</h2>
        <p>Na sua ficha de {b.unit} há {texto}. Só dá para marcar nos horários de {b.unit}.</p>
        <div><button className="btn" disabled={busy || loading} onClick={() => entrarNaUnidade(b.unit)}>Entrar em {b.unit}</button></div>
      </section>
    );
  });

  const creditosAgenda = (<>
    {avisoOutraUnidade}
    {/* Presente da escola: vem antes de tudo que custa alguma coisa */}
    {data.presentes && !inadimplente && cliente.status !== "cancelado" && (
      <PresenteCard presentes={data.presentes} onEscolherHorario={() => irParaAgenda("presente")} />
    )}

    <RepoCard makeup={data.makeup} onRepor={() => irParaAgenda("repor")} />

    {/* Mensalista compra aula extra aqui. Quem ganhou aula de presente numa
        campanha também vê o cartão, mesmo sem ser mensalista. */}
    {(cliente.plan === "mensalista" || data.extra?.status === "pago") && !inadimplente && cliente.status !== "cancelado" && (
      <AulaExtraCard
        extra={data.extra}
        valor={data.valorAulaExtra}
        phone={phone}
        flash={flash}
        onMudou={refreshSilencioso}
        onEscolherHorario={() => irParaAgenda("extra")}
      />
    )}
  </>);

  const calendario = (
    <MiniAgenda
      cliente={cliente}
      bookings={ativos}
      available={inadimplente ? [] : data.available}
      unit={data.client && data.client.unit}
      meta={meta}
      regras={regras}
      podeMarcarNormal={podeMarcarAulaNormal}
      busy={busy}
      modo={inadimplente ? "normal" : modo}
      presenteAte={data.presentes ? data.presentes.ate : null}
      saldo={(data.makeup && data.makeup.saldo) || 0}
      repoAPartirDe={(data.makeup && data.makeup.reporAPartirDe) || null}
      semSabado={!!(data.makeup && data.makeup.regras && data.makeup.regras.semSabado)}
      onBook={doBook}
      onSairModo={() => setModo("normal")}
    />
  );

  const listaDeAulas = (<>
    <h2 className="pt-h2">Minhas próximas aulas</h2>
    {/* Só aparece quando há mais aula do que cabe no recorte mais curto —
        senão o filtro seria um controle para não fazer nada. */}
    {prox.length > PERIODOS[0][2] && (
      <div className="pt-filtro">
        {PERIODOS.map(([k, label, n]) => (
          <button key={k} className={periodo === k ? "on" : ""} onClick={() => setPeriodo(k)}>
            {label} <span className="pt-filtro-n">{n}</span>
          </button>
        ))}
      </div>
    )}
    {proxFiltradas.length ? proxFiltradas.map((b) => (
      <div className="pt-aula" key={b.id}>
        <div className="pt-when"><b>{fmtDateLong(b.date)}</b><span>{faixaHorario(b.time, meta.duracaoAulaMin)} · {b.unit}</span></div>
        <div className={`pt-status ${b.status}`}>{statusText(b)}</div>
        {ehPresente(b) && <div className="pt-status pt-presente">🎁 Presente</div>}
        {/* A aula não se paga sozinha: ela já está dentro da mensalidade.
            Só a aula de matrícula (1ª mensalidade) e a aula extra têm valor
            próprio — o resto era o R$ 20 fantasma, fora desde 30/08/2026. */}
        {b.status === "aguardando" && b.value > 0 && (
          <button className="pt-pay-cta" onClick={() => openPay(b)}>💳 Pagar reserva · {money(b.value)}</button>
        )}
        {!kiosk && b.status === "confirmada" && !b.attendance && Date.parse(b.date + "T" + b.time.slice(0,5) + ":00-03:00") > Date.now() &&
          <div className="rt-agendar"><button type="button" className="rt-link" onClick={() => baixarAula(b, meta.duracaoAulaMin)}>Adicionar ao calendário</button>
            <small>Abra o arquivo .ics no calendário. Em caso de remarcação, atualize o evento.</small></div>}
        <div className="pt-aula-actions">
          <button className="pt-btn-out" onClick={() => abrirAbsence(b)} disabled={busy}>Não poderei ir</button>
          <button className="pt-btn-danger" onClick={() => doCancel(b)} disabled={busy}>Cancelar</button>
        </div>
        {absenceFor === b.id && (
          <div className="pt-absence">
            <label className="pt-absence-l">Conte rapidinho o motivo (opcional):</label>
            <textarea className="pt-absence-t" value={absenceText} onChange={(e) => setAbsenceText(e.target.value)} placeholder="Ex.: tive um imprevisto, vou ao médico…" />
            {absencePrevia && absencePrevia.id === b.id && absencePrevia.aviso && (
              <div className="pt-sub2" style={{ marginTop: ".4rem" }}>{absencePrevia.aviso}</div>
            )}
            <div className="pt-absence-actions">
              <button className="pt-link" onClick={() => { setAbsenceFor(null); setAbsenceText(""); }}>Voltar</button>
              <button className="pt-btn-out" onClick={() => doAbsence(b)} disabled={busy}>Enviar aviso</button>
            </div>
          </div>
        )}
      </div>
    )) : prox.length ? (
      /* Tem aula marcada, só não neste recorte — dizer "você não tem aulas"
         aqui seria mentira e assustaria à toa. */
      <div className="pt-empty">
        Nenhuma aula {periodo === "semana" ? "no resto desta semana" : "no resto deste mês"}.<br />
        <button className="pt-link" onClick={() => setPeriodo("todas")}>Ver todas as {prox.length} aulas marcadas</button>
      </div>
    ) : <div className="pt-empty">Você não tem aulas marcadas.{marcaAulaAgora && <><br /><button className="pt-link" onClick={() => irParaAgenda()}>Escolher um horário no calendário</button></>}</div>}

    {liberadas.length > 0 && (<>
      <h2 className="pt-h2">Aulas que você liberou</h2>
      {liberadas.map((b) => {
        const avisou = !!(b.absenceReason || "").trim();
        return (
          <div className="pt-aula pt-liberada" key={b.id}>
            <div className="pt-when"><b>{fmtDateLong(b.date)}</b><span>{b.time} · {b.unit}</span></div>
            <div className={`pt-status ${avisou ? "avisou" : "cancelada"}`}>
              {avisou ? "🔔 Você avisou que não poderá ir" : "✕ Aula cancelada por você"}
            </div>
            {avisou && b.absenceReason !== "Avisou que não poderá ir" && (
              <div className="pt-lib-motivo">“{b.absenceReason}”</div>
            )}
            <div className="pt-lib-ok">✓ Registrado — avisamos a escola e a vaga ficou livre.</div>
            {creditoDaLiberada(b)}
          </div>
        );
      })}
    </>)}

    {passadas.length > 0 && (<>
      <h2 className="pt-h2">Aulas anteriores</h2>
      {passadas.slice(0, 6).map((b) => b.status === "cancelada" ? (
        /* A cancelada fica no histórico: sumir com ela deixava só as aulas
           de antes à vista, como "Concluída", e a aluna lia ali a aula que
           tinha liberado (caso da Pitya, 28/10/2026). O texto não diz quem
           cancelou — aqui também caem as que a escola desmarcou. */
        <div className="pt-aula pt-past" key={b.id}>
          <div className="pt-when"><b>{fmtDate(b.date)}</b><span>{b.time} · {b.unit}</span></div>
          <div className="pt-status cancelada">✕ Aula cancelada</div>
          {(b.absenceReason || "").trim() && b.absenceReason !== "Avisou que não poderá ir" && (
            <div className="pt-lib-motivo">“{b.absenceReason}”</div>
          )}
          {creditoDaLiberada(b)}
        </div>
      ) : (
        <div className="pt-aula pt-past" key={b.id}>
          <div className="pt-when"><b>{fmtDate(b.date)}</b><span>{b.time} · {b.unit}</span></div>
          <div className="pt-status">{b.attendance === "presente" ? "✓ Presente" : b.attendance === "falta" ? "Faltou" : "Concluída"}</div>
        </div>
      ))}
    </>)}
  </>);

  const titulo = secao === "inicio" ? `Olá, ${nome}!` : SECOES_ALUNAS.find(item => item.id === secao).titulo;
  return (
    <PortalShell comAbas={!kiosk && screen === "home"}>
      {toast && <div className="pt-toast" role="status">{toast}</div>}
      {kiosk && (
        <header className="pt-head">
          <div>
            <h1 className="pt-hello">Olá, {nome}!</h1>
            <div className="pt-sub2">Bem-vinda(o) ao seu portal de aulas.</div>
            {cliente.unit && <div className="pt-unit">📍 Sua unidade: <b>{cliente.unit}</b></div>}
          </div>
          <div className="pt-head-links">
            <button className="pt-link" onClick={() => load(phone)}>Atualizar</button>
            <button className="pt-btn-terminei" onClick={() => disconnect()}>✓ Terminei</button>
          </div>
        </header>
      )}
      {screen === "enroll" ? (
        <EnrollScreen data={data} phone={phone} busy={busy} setBusy={setBusy} flash={flash} kiosk={kiosk}
          onBack={fecharFluxo} onDone={concluirFluxo} />
      ) : screen === "pay" && payBooking ? (
        <PaymentScreen booking={payBooking} phone={phone} meta={meta} onBack={fecharFluxo} onPago={concluirFluxo} flash={flash} />
      ) : kiosk ? (<>
        <ProximaAulaCard booking={proximaAula} meta={meta} />
        {inadimplente && <AvisoInadimplente />}
        {ofertasVaga}
        {painelAgendamentos}
        <div className="pt-actions">
          {marcaAulaAgora && <button className="pt-big" onClick={() => irParaAgenda()}>📅<span>Marcar nova aula</span></button>}
          <a className="pt-big pt-big-wa" href={suporteHref} target="_blank" rel="noreferrer"><WaIcon size={26} /><span>Falar com a escola</span></a>
        </div>
        {plano}
        {mensalidade}
        {creditosAgenda}
        {calendario}
        {listaDeAulas}
      </>) : (<>
        <CabecalhoPortal portalKey={phone} identidade="Portal da aluna" icone="/pwa/alunas-192.png" titulo={titulo} tituloId="aluna-titulo-secao"
          descricao={secao === "inicio" && cliente.unit ? `Unidade ${cliente.unit}` : null}
          nome={cliente.name} foto={foto} onPerfil={() => trocarSecao("perfil")} />
        <div className="portal-pagina" hidden={secao !== "inicio"}>
          {secao === "inicio" && data.cartaoBeneficios && <CartaoBeneficios portalKey={phone} titular={cliente.name}
            bloqueado={inadimplente} onRegularizar={() => trocarSecao("mensalidade")} />}
          <ConviteInstalacao scope="/portal" visivel={secao === "inicio"} />
          <ProximaAulaInicio booking={proximaAula} duracao={meta.duracaoAulaMin} dias={proximaAula ? diasEntre(t, proximaAula.date) : null}
            onAgenda={() => trocarSecao("agenda")} onPagar={() => openPay(proximaAula)} />
          {ofertasVaga}
          {avisoOutraUnidade}
          {inadimplente && <AvisoInadimplente onAbrir={() => trocarSecao("mensalidade")} />}
          {!inadimplente && faturaEmAberto && diasEntre(t, faturaEmAberto.dueDate) <= 7 && (
            <MensalidadeInicio invoice={faturaEmAberto} onAbrir={() => trocarSecao("mensalidade")} />
          )}
          {secao === "inicio" && !inadimplente && <ConviteAluna portalKey={phone} />}
          {plano}
        </div>
        <div className="portal-pagina" hidden={secao !== "agenda"}>
          {inadimplente && <AvisoInadimplente onAbrir={() => trocarSecao("mensalidade")} />}
          {calendario}
          {creditosAgenda}
          {listaDeAulas}
          {painelAgendamentos}
          <Frequencia bookings={bookings} />
        </div>
        <div className="portal-pagina" hidden={secao !== "mensalidade"}>
          {cliente.plan === "mensalista" || data.invoices?.length ? mensalidade : <p className="pt-empty">Você ainda não tem mensalidades registradas.</p>}
        </div>
        <div className="portal-pagina" hidden={secao !== "perfil"}>
          <PerfilAluna cliente={cliente} portalKey={phone} foto={foto} urlFoto={urlFoto} onEditarFoto={recarregarFoto}
            suporteHref={suporteHref} onDadosSalvos={() => refreshSilencioso(phone)} onAtualizar={() => load(phone)} onSair={() => disconnect()}
            onTrocarUnidade={units.length > 1 ? () => disconnect(true) : null} atualizando={loading} />
        </div>
        <NavegacaoPortal titulo="Navegação da aluna" secoes={SECOES_ALUNAS} secaoAtual={secao} onNavegar={trocarSecao} />
      </>)}
    </PortalShell>
  );
}

function PaymentScreen({ booking, phone, meta, onBack, onPago, flash }) {
  const [verificando, setVerificando] = useState(false);

  const copyPix = async () => {
    try { await navigator.clipboard.writeText(meta.pixKey); flash("Chave Pix copiada! 📋"); }
    catch { flash("Não consegui copiar. Anote a chave."); }
  };

  const verificarPix = async (silencioso = false) => {
    if (!booking?.id) return;
    if (!silencioso) setVerificando(true);
    try {
      const r = await api.portal.checkBookingPay(phone, booking.id);
      if (r?.pago) {
        flash("Pagamento aprovado pelo banco! Sua vaga está confirmada. 💚");
        onPago && onPago();
      }
    } catch (e) {
      if (!silencioso) {
        flash(e.message || "Pagamento ainda não identificado no banco. Se já pagou, aguarde alguns instantes e tente novamente.");
      }
    } finally {
      if (!silencioso) setVerificando(false);
    }
  };

  // Polling suave enquanto o Pix estiver na tela
  useEffect(() => {
    if (!booking?.id || !booking.pixCode) return;
    let vivo = true;
    const t = setInterval(async () => {
      if (!vivo) return;
      try {
        const r = await api.portal.checkBookingPay(phone, booking.id);
        if (vivo && r?.pago) {
          flash("Pagamento aprovado pelo banco! Sua vaga está confirmada. 💚");
          onPago && onPago();
        }
      } catch {
        // silencioso
      }
    }, 5000);
    return () => { vivo = false; clearInterval(t); };
  }, [booking?.id, booking?.pixCode, phone]);

  return (<>
    <button className="pt-link" onClick={onBack}>← Voltar para minhas aulas</button>
    <h2 className="pt-h2">Pagar reserva</h2>
    <div className="pt-pay">
      <div className="pt-pay-top">
        <div><b>{fmtDateLong(booking.date)}</b><div className="pt-sub2">{booking.time} · {booking.unit}</div></div>
        <div className="pt-pay-val">{money(booking.value)}</div>
      </div>
      <div className="pt-sub2">Escolha como deseja pagar a sua reserva:</div>
    </div>

    <div className="pt-pay">
      <div className="pt-pay-opt-h">💠 Pagar com Pix</div>
      {booking.pixCode ? (<>
        <PixQR code={booking.pixCode} size={220} legenda="Aponte a câmera do seu celular para pagar" />
        <details className="pt-pix-det">
          <summary>Prefiro copiar o código</summary>
          <div className="pt-pix-code">{booking.pixCode}</div>
          <button className="pt-pix-copy" onClick={() => navigator.clipboard?.writeText(booking.pixCode)}>📋 Copiar código Pix</button>
        </details>
        <button className="pt-btn" onClick={() => verificarPix(false)} disabled={verificando} style={{ marginTop: ".8rem" }}>
          {verificando ? "Consultando banco… ⏳" : "🔍 Já fiz o Pix — verificar pagamento"}
        </button>
        <a className="pt-btn pt-btn-wa" style={{ marginTop: ".5rem" }} href={waLink(WA_ESCOLA, `Olá! Fiz o Pix da reserva da minha aula de ${fmtDate(booking.date)} às ${booking.time} (${booking.unit}), no valor de ${money(booking.value)}. Segue o comprovante 👇`)} target="_blank" rel="noreferrer">📲 Enviar comprovante no WhatsApp</a>
      </>) : meta.pixKey ? (<>
        <div className="pt-pix">
          <div className="pt-pix-row"><span>Chave Pix</span><b>{meta.pixKey}</b></div>
          {meta.pixName ? <div className="pt-pix-row"><span>Recebedor</span><b>{meta.pixName}</b></div> : null}
          <button className="pt-pix-copy" onClick={copyPix}>📋 Copiar chave Pix</button>
        </div>
        <a className="pt-btn pt-btn-wa" href={waLink(WA_ESCOLA, `Olá! Fiz o Pix da reserva da minha aula de ${fmtDate(booking.date)} às ${booking.time} (${booking.unit}), no valor de ${money(booking.value)}. Segue o comprovante 👇`)} target="_blank" rel="noreferrer">📲 Já paguei — enviar comprovante</a>
      </>) : <div className="pt-empty" style={{ fontSize: "1rem" }}>A chave Pix ainda não foi cadastrada. Chame a gente no WhatsApp.</div>}
    </div>

    <div className="pt-pay">
      <div className="pt-pay-opt-h">💳 Pagar com cartão</div>
      <div className="pt-sub2" style={{ marginBottom: ".9rem" }}>Para pagar no cartão, chame a gente no WhatsApp que enviamos o link de pagamento. 💚</div>
      <a className="pt-btn" href={waLink(WA_ESCOLA, `Olá! Quero pagar no cartão a reserva da minha aula de ${fmtDate(booking.date)} às ${booking.time} (${booking.unit}), no valor de ${money(booking.value)}.`)} target="_blank" rel="noreferrer"><WaIcon /> Quero o link de pagamento no cartão</a>
    </div>

    <div className="pt-pay-note">🔒 Sua vaga é confirmada assim que o pagamento cair no banco.</div>
  </>);
}

/* Calendário do portal: consulta e marcação no mesmo lugar.
   Cada dia mostra se ela tem aula e se sobrou vaga; ao tocar no dia, aparecem
   as aulas dela e os horários livres para marcar. */
function MiniAgenda({ cliente, bookings, available, unit, meta, regras, podeMarcarNormal, busy, modo, presenteAte, saldo, repoAPartirDe, semSabado, onBook, onSairModo }) {
  const t = todayISO();
  const [off, setOff] = useState(0);
  const [dia, setDia] = useState(null);
  const repondo = modo === "repor";
  const extrando = modo === "extra";
  const presenteando = modo === "presente";
  const foraDoPlano = repondo || extrando || presenteando;
  // O presente vale até uma data: depois dela o dia não oferece vaga.
  const passouDoPresente = (date) => presenteando && !!presenteAte && date > presenteAte;
  // O servidor libera sábado para a fixa com sábado na grade ou aula a partir das 18h.
  const sabadoFechado = (date) => repondo && semSabado && dowMon(date) === 5;
  // Reposição só depois da aula liberada: antes disso o dia não oferece vaga (o servidor também barra).
  const antesDaLiberada = (date) => repondo && !!repoAPartirDe && date < repoAPartirDe;

  const aulasPorDia = {};
  bookings.forEach((b) => { (aulasPorDia[b.date] = aulasPorDia[b.date] || []).push(b); });

  const gradeJaReservada = !foraDoPlano && !podeMarcarNormal;
  const vagasPorDia = {};
  (available || []).forEach((s) => { (vagasPorDia[s.date] = vagasPorDia[s.date] || []).push(s); });
  Object.values(vagasPorDia).forEach((a) => a.sort((x, y) => x.time.localeCompare(y.time)));
  Object.values(aulasPorDia).forEach((a) => a.sort((x, y) => x.time.localeCompare(y.time)));

  const base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + off);
  const y = base.getFullYear(), m = base.getMonth();
  const firstISO = new Date(y, m, 1).toISOString().slice(0, 10);
  const startDow = (new Date(firstISO + "T00:00").getDay() + 6) % 7;
  const gridStart = addDays(firstISO, -startDow);
  const dows = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const date = addDays(gridStart, i);
    const dd = new Date(date + "T00:00");
    const out = dd.getMonth() !== m;
    // dias de outro mês ficam só de enfeite na grade: sem marca e sem clique
    const minhas = out ? null : aulasPorDia[date];
    const vagas = !out && date >= t && !passouDoPresente(date) && !sabadoFechado(date) && !antesDaLiberada(date) ? vagasPorDia[date] : null;
    const clicavel = !!(minhas || vagas);
    const titulo = [
      minhas ? `Sua aula: ${minhas.map((b) => b.time).join(", ")}` : "",
      vagas ? `${vagas.length} horário(s) com vaga` : "",
    ].filter(Boolean).join(" · ");
    cells.push(
      <div
        className={`mini-cell ${out ? "out" : ""} ${date === t ? "today" : ""} ${clicavel ? "clicavel" : ""} ${dia === date ? "sel" : ""}`}
        key={i} title={titulo}
        role={clicavel ? "button" : undefined} tabIndex={clicavel ? 0 : undefined}
        onClick={clicavel ? () => setDia(dia === date ? null : date) : undefined}
        onKeyDown={clicavel ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDia(dia === date ? null : date); } } : undefined}
      >
        <span>{dd.getDate()}</span>
        <span className="mini-marks">
          {minhas ? <span className={`mini-dot ${date >= t ? "up" : "past"}`} /> : null}
          {vagas ? <span className="mini-dot livre" /> : null}
        </span>
      </div>
    );
  }
  const label = base.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const minhasDoDia = dia ? aulasPorDia[dia] || [] : [];
  const possoUsarOutroPresente = (b) => presenteando && b.date >= t && !passouDoPresente(b.date)
    && b.paymentMethod === PGTO_PRESENTE && b.status === "confirmada" && !b.attendance;
  const vagasDoDia = dia && dia >= t && !passouDoPresente(dia) && !sabadoFechado(dia) && !antesDaLiberada(dia)
    ? (vagasPorDia[dia] || []).filter(s => !minhasDoDia.some(b => b.slotId === s.id && possoUsarOutroPresente(b)))
    : [];

  const escala = !foraDoPlano && regras?.tipo === "escala";
  const ciclos = regras?.ciclosEscala || [];
  const cicloDoDia = dia && ciclos.find(ciclo => dia >= ciclo.inicio && dia <= ciclo.fim);
  const cicloVisivel = cicloDoDia || ciclos.find(ciclo => ciclo.fim >= t);
  let bloqueioDoDia = "";
  if (dia && escala) {
    if (cicloDoDia) bloqueioDoDia = cicloDoDia.bloqueio;
    else if (ciclos.some(ciclo => dia === ciclo.vencimento || dia === ciclo.vencimentoSeguinte))
      bloqueioDoDia = "A marcação de aulas do plano Escala fica fechada no dia do vencimento.";
    else bloqueioDoDia = "As marcações do plano Escala abrem a cada ciclo, após o vencimento e a quitação da mensalidade.";
  } else if (dia && gradeJaReservada) {
    bloqueioDoDia = "Sua grade regular já está reservada por 12 meses. Cancelamentos, reposições e aulas extras são feitos uma aula por vez.";
  }

  return (
    <div className="mini-agenda" id="pt-agenda" tabIndex={-1}>
      <div className="mini-head">
        <button className="mini-nav" onClick={() => { setOff(off - 1); setDia(null); }} aria-label="Mês anterior">←</button>
        <b>Minha agenda{unit ? ` · ${unit}` : ""} — {label.charAt(0).toUpperCase() + label.slice(1)}</b>
        <button className="mini-nav" onClick={() => { setOff(off + 1); setDia(null); }} aria-label="Próximo mês">→</button>
      </div>

      {escala && cicloVisivel && (
        <div className="mini-dica" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: ".5rem", marginBottom: ".5rem" }}>
          <span><b>Plano Escala</b> · {fmtDate(cicloVisivel.inicio)} a {fmtDate(cicloVisivel.fim)} · {cicloVisivel.marcadas} de {cicloVisivel.limite} aulas usadas</span>
          {cicloVisivel.atingido && <span style={{ color: "var(--warn)", fontWeight: 600 }}>Limite do ciclo atingido</span>}
          {!dia && cicloVisivel.bloqueio && !cicloVisivel.atingido && <span>{cicloVisivel.bloqueio}</span>}
        </div>
      )}

      {repondo && (
        <div className="mini-repo-aviso">
          🔁 Escolhendo a sua <b>aula de reposição</b> — você tem {saldo} crédito{saldo === 1 ? "" : "s"}.
          {repoAPartirDe && repoAPartirDe > t && <> Escolha um dia a partir de <b>{fmtDate(repoAPartirDe)}</b>, depois da aula que você liberou.</>}
          {semSabado && <> Como seus horários regulares são durante a semana antes das 18h, a reposição é de <b>segunda a sexta</b>.</>}
          <button className="pt-link" onClick={onSairModo}>Deixar para depois</button>
        </div>
      )}

      {extrando && (
        <div className="mini-repo-aviso" style={{ borderLeftColor: "var(--green-mid)" }}>
          ➕ Escolhendo o horário da sua <b>aula extra já paga</b> — ela não ocupa vaga das aulas do seu plano.
          <button className="pt-link" onClick={onSairModo}>Deixar para depois</button>
        </div>
      )}

      {presenteando && (
        <div className="mini-repo-aviso" style={{ borderLeftColor: "var(--warn)" }}>
          🎁 Escolhendo o horário da sua <b>aula de presente</b>{presenteAte ? <> — escolha um dia até <b>{fmtDate(presenteAte)}</b></> : null}.
          Ela não ocupa vaga das aulas do seu plano.
          <button className="pt-link" onClick={onSairModo}>Deixar para depois</button>
        </div>
      )}

      {gradeJaReservada && (
        <div className="mini-dica">
          Sua grade regular foi reservada por <b>12 meses</b>. Para alterar uma data, cancele somente aquela aula e use a reposição individual.
        </div>
      )}

      <div className="mini-grid">
        {dows.map((d, i) => <div className="mini-dow" key={i}>{d}</div>)}
        {cells}
      </div>
      <div className="mini-legend">
        <span><span className="mini-dot up" /> Sua aula</span>
        <span><span className="mini-dot past" /> Aula realizada</span>
        <span><span className="mini-dot livre" /> Tem vaga</span>
      </div>

      {dia ? (
        <div className="mini-dia">
          <div className="mini-dia-h">{fmtDateLong(dia)}</div>
          {minhasDoDia.length > 0 && (
            <div className="mini-dia-bloco">
              <div className="mini-dia-t">Sua aula neste dia</div>
              {minhasDoDia.map((b) => (
                <div className="mini-minha" key={b.id}>
                  <b>{faixaHorario(b.time, meta.duracaoAulaMin)}</b>
                  <span>{b.unit} · {statusText(b)}</span>
                  {possoUsarOutroPresente(b) && (
                    <button className="pt-link" disabled={busy} onClick={() => onBook({ id: b.slotId, date: b.date, time: b.time, unit: b.unit })}>
                      Usar outro presente nesta turma
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="mini-dia-bloco">
            <div className="mini-dia-t">{vagasDoDia.length ? "Horários com vaga" : "Sem vaga livre neste dia"}</div>
            {vagasDoDia.length ? (
              <>
                <div className="mini-vagas">
                  {vagasDoDia.map((s) => (
                    <button className="pt-time" key={s.id} onClick={() => onBook(s)} disabled={busy || !!bloqueioDoDia}
                      title={bloqueioDoDia || undefined}>
                      {faixaHorario(s.time, meta.duracaoAulaMin)}
                      <small>{s.unit} · {s.free} vaga{s.free === 1 ? "" : "s"}</small>
                    </button>
                  ))}
                </div>
                {bloqueioDoDia && <div className="pt-sub2" style={{ marginTop: ".5rem" }}>{bloqueioDoDia}</div>}
              </>
            ) : passouDoPresente(dia) ? (
              <div className="pt-sub2">A sua aula de presente vale até {fmtDate(presenteAte)}. Escolha um dia até lá. 🎁</div>
            ) : (
              <div className="pt-sub2">Toque em outro dia marcado com o ponto verde ou chame a gente no WhatsApp. 💚</div>
            )}
          </div>
          <button className="pt-link" onClick={() => setDia(null)}>Fechar o dia</button>
        </div>
      ) : (
        <div className="mini-dica">Toque em um dia do calendário para ver a sua aula e os horários com vaga.</div>
      )}
    </div>
  );
}

/* Convite para continuar no curso, mostrado a quem já fez a 1ª aula. */
function ContinuarCard({ cliente, meta, montarGrade = false, onContinuar }) {
  const jaPagou = cliente.matriculaStatus === "paga";
  return (
    <div className="pt-repo" style={{ borderLeftColor: "var(--terracota)" }}>
      <div className="pt-repo-top">
        <div>
          <div className="pt-repo-t">🧵 {montarGrade ? "Montar minha grade" : "Continuar com a gente"}</div>
          <div className="pt-sub2">
            {montarGrade
              ? `Escolha ${cliente.weeklyFreq} horário${cliente.weeklyFreq > 1 ? "s" : ""} semanal${cliente.weeklyFreq > 1 ? "is" : ""}. As aulas serão reservadas automaticamente por 12 meses.`
              : "Pronta para continuar? Escolha o seu plano e a sua grade de 12 meses, e pague a matrícula (1ª mensalidade + taxa de matrícula)."}
          </div>
          {jaPagou && <div className="pt-sub2" style={{ marginTop: ".4rem" }}>✅ A sua primeira mensalidade já está paga — não cobramos de novo.</div>}
        </div>
      </div>
      <button className="pt-btn" style={{ marginTop: ".8rem" }} onClick={onContinuar}>{montarGrade ? "Escolher meus horários" : "Quero continuar"}</button>
    </div>
  );
}

/* Escolha do plano → 1ª aula oficial → 1ª mensalidade. É o fluxo do tablet da sala. */
function EnrollScreen({ data, phone, busy, setBusy, flash, kiosk, onBack, onDone }) {
  const meta = data.meta || {};
  const gradeDoPlanoPago = data.client?.plan === "mensalista" && !!data.client?.weeklyFreq;
  const [freq, setFreq] = useState(gradeDoPlanoPago ? Number(data.client.weeklyFreq) : null);
  const [slotsEscolhidos, setSlotsEscolhidos] = useState([]); // 1 a 4 padrões semanais
  const [resultado, setResultado] = useState(null);
  /* Aluna que ainda não pagou matrícula (veio da avulsa): o servidor abre a
     reserva de matrícula e devolve o Pix do VALOR CHEIO — taxa + 1ª
     mensalidade (Vitor, 08/10/2026). Ela só vira mensalista quando cai. */
  const [cobranca, setCobranca] = useState(null);
  const [cobrancaPaga, setCobrancaPaga] = useState(false);
  const t = todayISO();

  // Enquanto o Pix está na tela, confere sozinho a cada 5s se já caiu
  useEffect(() => {
    if (!cobranca?.booking?.id || cobrancaPaga) return;
    let vivo = true;
    const timer = setInterval(async () => {
      try {
        const r = await api.portal.checkBookingPay(phone, cobranca.booking.id);
        if (vivo && r?.pago) setCobrancaPaga(true);
      } catch { /* ainda não caiu */ }
    }, 5000);
    return () => { vivo = false; clearInterval(timer); };
  }, [cobranca?.booking?.id, cobrancaPaga, phone]);

  const jaPaguei = async () => {
    setBusy(true);
    try {
      const r = await api.portal.checkBookingPay(phone, cobranca.booking.id);
      if (r?.pago) setCobrancaPaga(true);
    } catch (e) { flash(e.message || "Pagamento ainda não identificado. Aguarde alguns instantes. 💚"); }
    finally { setBusy(false); }
  };

  /* 1x a 4x (3x e 4x desde 23/09/2026). A matrícula por aqui é sempre de
     horário FIXO — a grade de 12 meses — então os quatro planos valem. */
  const planos = PLANOS_MENSALISTA.map((p) => ({
    freq: p.freq, valor: valorPlanoMeta(meta, p.freq), titulo: `${p.freq}x por semana`, detalhe: `${p.aulasMes} aulas no mês`,
  }));
  /* Cada horário escolhido vira um padrão semanal (dia da semana + hora). Dois
     padrões no mesmo dia da semana que se cruzam dariam 12 meses de aulas
     encavaladas — o servidor recusa, e a tela avisa já no toque. */
  const diaDaSemana = (iso) => new Date(iso + "T00:00Z").getUTCDay();
  const conflitoCom = (s, escolhidos) => escolhidos.find((x) =>
    x.unit === s.unit && diaDaSemana(x.date) === diaDaSemana(s.date) &&
    aulasSeChocam(x.time, s.time, meta.duracaoAulaMin));
  const byDay = {};
  (data.available || [])
    .filter((s) => s.date >= t)
    /* Toda turma futura entra. Havia aqui um filtro que escondia o sábado, para
       a aluna não escolher uma data que levaria erro na confirmação — as duas
       regras de data (sábado e 18h) saíram do plano em 30/08 e 26/08/2026, e a
       1ª aula oficial pode cair em qualquer turma da grade. */
    .forEach((s) => { (byDay[s.date] = byDay[s.date] || []).push(s); });
  const days = Object.keys(byDay).sort();

  const confirmar = async () => {
    if (slotsEscolhidos.length !== freq) return flash(`Escolha ${freq} horário${freq > 1 ? "s" : ""} semanal${freq > 1 ? "is" : ""}.`);
    const resumo = slotsEscolhidos
      .map((s) => `• ${fmtDateLong(s.date)} às ${s.time}, em ${s.unit}`)
      .join("\n");
    const mensal = planos.find((p) => p.freq === freq).valor;
    const taxa = Math.max(0, Number(meta.taxaMatricula) || 0);
    if (!(await confirmModal({
      title: "Confirmar matrícula",
      message: `Plano de ${freq}x por semana — ${money(mensal)} por mês.\n\n` +
        `Sua grade semanal:\n${resumo}\n\n` +
        (gradeDoPlanoPago ? "" :
          `Para entrar no plano você paga agora, por Pix:\n` +
          `• 1ª mensalidade: ${money(mensal)}\n` +
          (taxa ? `• Taxa de matrícula (uma vez só): ${money(taxa)}\n` : "") +
          `Total: ${money(mensal + taxa)}\n\n` +
          `A grade é confirmada assim que o Pix cair. `) +
        `Esses horários serão reservados automaticamente por 12 meses. Em feriado a escola não abre, ` +
        `então esses dias ficam de fora da grade — eles não geram crédito de reposição.`,
      confirmLabel: gradeDoPlanoPago ? "Confirmar" : "Confirmar e pagar",
    }))) return;
    setBusy(true);
    try {
      const r = await api.portal.enroll(phone, { weeklyFreq: freq, slotIds: slotsEscolhidos.map((s) => s.id) });
      if (r?.cobranca) setCobranca(r.cobranca);
      else setResultado(r);
    } catch (e) { flash(e.message || "Não consegui concluir."); }
    finally { setBusy(false); }
  };

  if (cobranca && cobrancaPaga) {
    return (<>
      <h2 className="pt-h2">🎉 Bem-vinda oficialmente!</h2>
      <div className="pt-pay">
        <div className="pt-pay-top">
          <div>
            <b className="pt-no-caps">Plano de {freq}x por semana</b>
            <div className="pt-sub2">Pagamento confirmado pelo banco ✅</div>
          </div>
          <div className="pt-pay-val">{money(cobranca.mensalidade)}/mês</div>
        </div>
      </div>
      <div className="pt-fc-resume">
        📅 A sua grade foi reservada para os próximos 12 meses. A próxima mensalidade vence no mês que vem, no mesmo dia de hoje. 💚
      </div>
      <button className="pt-btn" onClick={onDone}>Ir para as minhas aulas</button>
    </>);
  }

  if (cobranca) {
    return (<>
      <h2 className="pt-h2">💠 Pague para confirmar a matrícula</h2>
      <div className="pt-pay">
        <div className="pt-pay-top">
          <div>
            <b className="pt-no-caps">Plano de {freq}x por semana</b>
            <div className="pt-sub2">
              1ª mensalidade {money(cobranca.mensalidade)}
              {cobranca.taxa > 0 ? <> + taxa de matrícula {money(cobranca.taxa)}</> : null}
            </div>
          </div>
          <div className="pt-pay-val">{money(cobranca.valor)}</div>
        </div>
        {cobranca.pixCode ? (<>
          <PixQR code={cobranca.pixCode} size={kiosk ? 300 : 220} legenda="Aponte a câmera do seu celular para pagar" />
          <details className="pt-pix-det">
            <summary>Prefiro copiar o código</summary>
            <div className="pt-pix-code">{cobranca.pixCode}</div>
            <button className="pt-pix-copy" onClick={() => navigator.clipboard?.writeText(cobranca.pixCode)}>📋 Copiar código Pix</button>
          </details>
          <p className="pt-hint">Assim que o Pix cair, a tela confirma sozinha. A taxa de matrícula é cobrada uma vez só. 💚</p>
        </>) : (
          <p className="pt-hint">
            Não consegui gerar o Pix agora{cobranca.pixErro ? ` (${cobranca.pixErro})` : ""}. Os seus horários estão guardados —
            chame a professora para registrar o pagamento de {money(cobranca.valor)}. 💚
          </p>
        )}
      </div>
      {cobranca.pixCode && <button className="pt-btn" onClick={jaPaguei} disabled={busy}>{busy ? "Conferindo…" : "Já paguei"}</button>}
      <button className="pt-link" onClick={onBack}>← Voltar</button>
    </>);
  }

  if (resultado) {
    const inv = resultado.invoice;
    return (<>
      <h2 className="pt-h2">🎉 Bem-vinda oficialmente!</h2>
      <div className="pt-pay">
        <div className="pt-pay-top">
          <div>
            <b className="pt-no-caps">Plano de {freq}x por semana</b>
            <div className="pt-sub2">{planos.find((p) => p.freq === freq).detalhe}</div>
          </div>
          <div className="pt-pay-val">{money(resultado.valorMensal)}/mês</div>
        </div>
      </div>
      {resultado.grade?.total > 0 && (
        <div className="pt-fc-resume">
          📅 <b>{resultado.grade.total} aulas regulares reservadas</b> para os próximos 12 meses.
          {resultado.grade.feriados?.length ? <> {resultado.grade.feriados.length} data(s) de feriado ficaram sem aula — nesses dias a escola não abre.</> : null}
        </div>
      )}
      <div className="pt-pay">
        <div className="pt-pay-opt-h">💠 Primeira mensalidade · {money(resultado.valorMensal)}</div>
        {inv?.pixCode ? (<>
          <PixQR code={inv.pixCode} size={kiosk ? 300 : 220}
            legenda="Aponte a câmera do seu celular para pagar" />
          <details className="pt-pix-det">
            <summary>Prefiro copiar o código</summary>
            <div className="pt-pix-code">{inv.pixCode}</div>
            <button className="pt-pix-copy" onClick={() => navigator.clipboard?.writeText(inv.pixCode)}>📋 Copiar código Pix</button>
          </details>
        </>) : (<div className="pt-pix">
          <div className="pt-pix-row"><span>Chave Pix</span><b>{meta.pixKey || "—"}</b></div>
          {meta.pixName ? <div className="pt-pix-row"><span>Recebedor</span><b>{meta.pixName}</b></div> : null}
          <div className="pt-pix-row"><span>Valor</span><b>{money(resultado.valorMensal)}</b></div>
        </div>)}
        <p className="pt-hint">As próximas mensalidades chegam automaticamente todo mês, com vencimento no dia {meta.vencimentoDia || 10}. 💚</p>
      </div>
      <button className="pt-btn" onClick={onDone}>Ir para as minhas aulas</button>
    </>);
  }

  return (<>
    <button className="pt-link" onClick={onBack}>← Voltar</button>
    <h2 className="pt-h2">{gradeDoPlanoPago ? "Escolha os horários da sua grade" : "Escolha o seu plano"}</h2>
    {gradeDoPlanoPago ? (
      <div className="pt-fc-resume">Seu plano já está confirmado: <b>{freq}x por semana</b> · {money(planos.find((p) => p.freq === freq).valor)}/mês.</div>
    ) : (
      <div className="pt-unit-pick">
        {planos.map((p) => (
          <button key={p.freq} className={`pt-unit-card ${freq === p.freq ? "on" : ""}`} onClick={() => { setFreq(p.freq); setSlotsEscolhidos([]); }}>
            <div className="ic">🧶</div><b>{p.titulo}</b>
            <span>{p.detalhe}</span>
            <span className="pt-plano-val">{money(p.valor)}/mês</span>
          </button>
        ))}
      </div>
    )}

    {freq && (<>
      <h2 className="pt-h2">Monte a sua grade semanal</h2>
      <p className="pt-sub2" style={{ marginBottom: "1rem" }}>
        Escolha {freq} horário{freq > 1 ? "s" : ""}. A grade será repetida automaticamente por <b>12 meses</b>.
      </p>
      {days.length ? days.map((d) => (
        <div className="pt-day" key={d}>
          <div className="pt-day-h">{fmtDateLong(d)}</div>
          {byDay[d].map((s) => (
            <button key={s.id} className={`pt-slot ${slotsEscolhidos.some((x) => x.id === s.id) ? "on" : ""}`} onClick={() => {
              if (slotsEscolhidos.some((x) => x.id === s.id)) return setSlotsEscolhidos((atuais) => atuais.filter((x) => x.id !== s.id));
              // ao trocar (plano cheio), o mais antigo sai — ele não conta no conflito
              const base = slotsEscolhidos.length >= freq ? slotsEscolhidos.slice(1) : slotsEscolhidos;
              const choque = conflitoCom(s, base);
              if (choque) return flash(`Esse horário cruza com o de ${new Date(choque.date + "T00:00").toLocaleDateString("pt-BR", { weekday: "long" })} às ${choque.time}, que você já escolheu. Escolha outro dia ou horário.`);
              setSlotsEscolhidos([...base, s]);
            }}>
              <div><b>{faixaHorario(s.time, meta.duracaoAulaMin)}</b><span> · {s.unit}</span></div>
              <span className="pt-vagas">{s.free} vaga{s.free === 1 ? "" : "s"}</span>
            </button>
          ))}
        </div>
      )) : <div className="pt-empty">Não há horários livres no momento.<br />Chame a gente no WhatsApp. 💚</div>}
    </>)}

    {freq && slotsEscolhidos.length === freq && (
      <button className="pt-btn" onClick={confirmar} disabled={busy}>
        {busy ? "Confirmando…" : gradeDoPlanoPago ? `Confirmar plano ${freq}x e grade de 12 meses →` : `Continuar para o pagamento →`}
      </button>
    )}
  </>);
}

/* Contagem para a próxima aula — o primeiro cartão que ela vê ao entrar. */
function ProximaAulaCard({ booking, meta }) {
  if (!booking) {
    return (
      <div className="pt-next pt-next-off">
        <div className="pt-next-l">Nenhuma aula marcada</div>
        <div className="pt-next-d">Escolha um dia no calendário abaixo e garanta a sua vaga. 🧶</div>
      </div>
    );
  }
  const dias = diasEntre(todayISO(), booking.date);
  const chamada = dias <= 0 ? "É hoje!" : dias === 1 ? "É amanhã!" : `Faltam ${dias} dias`;
  const complemento = dias <= 0 ? "Te espero lá! 💚" : dias === 1 ? "Já pode separar o material. 💚" : "Se programe! 💚";
  return (
    <div className="pt-next">
      <div className="pt-next-n">{dias <= 0 ? "hoje" : dias}</div>
      <div>
        <div className="pt-next-l">{chamada} para a sua próxima aula</div>
        <div className="pt-next-d">
          <b>{fmtDateLong(booking.date)}</b> · {faixaHorario(booking.time, meta.duracaoAulaMin)}
          {booking.unit ? <> · 📍 {booking.unit}</> : null}
        </div>
        <div className="pt-next-s">{complemento}</div>
      </div>
    </div>
  );
}

/* Mensalidade: onde a aluna encontra o Pix do mês.
   As cobranças nascem sozinhas alguns dias antes do vencimento (ver
   rodadaMensalidades no server) — este cartão é a vitrine delas, mais o botão de
   gerar um código novo quando o anterior expirou no vencimento. */
function MensalidadeCard({ invoices, cliente, meta, phone, flash, kiosk, onPago, inadimplente }) {
  const [pixNovo, setPixNovo] = useState({}); // { [invoiceId]: pixCode } reemitidos nesta tela
  const [gerando, setGerando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [erro, setErro] = useState("");
  const [anoRecibo, setAnoRecibo] = useState("");
  const [verHistorico, setVerHistorico] = useState(false);
  // código de promoção da escola, aplicado na mensalidade
  const [codigo, setCodigo] = useState("");
  const [aplicando, setAplicando] = useState(false);
  const [erroCodigo, setErroCodigo] = useState("");
  // pacote: ela vê o valor e os meses ANTES de aplicar, e confirma
  const [previa, setPrevia] = useState(null);

  const t = todayISO();
  const lista = invoices || [];
  // A mais antiga em aberto é a que ela precisa pagar primeiro.
  const abertas = lista
    .filter((i) => i.status === "pendente")
    .sort((a, b) => a.competencia.localeCompare(b.competencia));
  const atual = abertas[0];
  const pagas = lista.filter((i) => i.status === "pago");

  const verificarPix = async (silencioso = false) => {
    if (!atual?.id) return;
    if (!silencioso) setVerificando(true);
    try {
      const r = await api.portal.checkInvoicePay(phone, atual.id);
      if (r?.pago) {
        flash("Pagamento da mensalidade confirmado pelo banco! 💚");
        onPago && onPago();
      }
    } catch (e) {
      if (!silencioso) {
        flash(e.message || "Pagamento Pix ainda não identificado pelo banco. Aguarde alguns instantes e tente novamente.");
      }
    } finally {
      if (!silencioso) setVerificando(false);
    }
  };

  // Mensalidade antiga não tem pixExpiresOn: nela a validade era o vencimento.
  const validoAte = (i) => i.pixExpiresOn || i.dueDate;
  /* Só mostramos o QR guardado se ele ainda vale E se cobra o valor certo. Um QR
     emitido antes de a multa entrar cobraria menos do que a conta mostrada logo
     acima dele — melhor pedir um novo (`pixAtualizado` vem do backend). */
  const pixGuardadoServe = (i) => i.pixCode && validoAte(i) >= t && i.pixAtualizado !== false;
  const pixCode = atual ? pixNovo[atual.id] || (pixGuardadoServe(atual) ? atual.pixCode : null) : null;

  // Com o QR na tela a confirmação chega sozinha pelo webhook do Sicredi.
  // Recarregar de tempos em tempos faz o "pago ✓" aparecer sem ela tocar em nada.
  useEffect(() => {
    if (!pixCode) return;
    let voltas = 0;
    const id = setInterval(() => {
      if (++voltas > 30) { clearInterval(id); return; } // ~10 min e desiste
      onPago();
    }, 20000);
    return () => clearInterval(id);
  }, [pixCode]);

  // Aluna avulsa que nunca teve mensalidade não precisa ver o assunto.
  if (cliente.plan !== "mensalista" && !lista.length) return null;

  const gerarPix = async () => {
    setGerando(true); setErro("");
    try {
      const inv = await api.portal.invoicePix(phone, atual.id);
      if (inv.pixCode) {
        setPixNovo((m) => ({ ...m, [atual.id]: inv.pixCode }));
        flash("Código Pix atualizado! 💚");
        onPago && onPago(); // recarrega a mensalidade para a conta bater com o QR
      }
      else setErro("Não consegui gerar o código agora. Chame a gente no WhatsApp. 💚");
    } catch (e) {
      setErro(e.message || "Não consegui gerar o código agora.");
    } finally { setGerando(false); }
  };

  /* O valor muda no servidor (e o QR antigo deixa de valer): descarta o Pix
     reemitido nesta tela e recarrega, para a conta e o QR saírem do valor novo. */
  const aplicarCodigo = async (confirmado = false) => {
    if (!codigo.trim()) return;
    setAplicando(true); setErroCodigo("");
    try {
      /* Pacote muda o que ela paga nos próximos meses: primeiro mostra o valor,
         e só aplica quando ela confirma. Os outros códigos seguem direto. */
      if (!confirmado) {
        const p = await api.portal.voucherPrevia(phone, codigo.trim());
        if (p.pacote) { setPrevia(p); return; }
      }
      const r = await api.portal.voucher(phone, codigo.trim());
      setPixNovo({});
      setCodigo("");
      setPrevia(null);
      flash(r.pacote
        ? `Pacote confirmado! 🎟️ O Pix de ${money(r.pacote.valor)} já está aqui, na mensalidade de ${r.pacote.texto.cobranca}.`
        : `Código aplicado! 🎟️ ${(r.beneficios || []).join(" · ")}`);
      onPago && onPago();
    } catch (e) {
      setErroCodigo(e.message || "Não consegui aplicar o código.");
    } finally { setAplicando(false); }
  };

  const atrasada = !!atual && atual.dueDate < t;
  const diasAtraso = atrasada ? diasEntre(atual.dueDate, t) : 0;
  const original = atual ? atual.amountCents / 100 : 0;
  /* Em atraso, o que se paga é o total COM multa e juros — e é esse valor que o
     Pix cobra. O backend manda a conta pronta em `encargos`; sem ela (resposta
     antiga em cache) cai no valor original, em vez de mostrar número errado. */
  const enc = atual && atual.encargos;
  const valor = enc ? enc.total : original;
  const msgComprovante = atual
    ? `Olá! Fiz o Pix da mensalidade de ${compLabel(atual.competencia)}, no valor de ${money(valor)}. Segue o comprovante 👇`
    : "";

  return (
    <div className="pt-repo" style={{ borderLeftColor: atrasada ? "var(--danger)" : atual ? "var(--warn)" : "var(--green-mid)" }}>
      <div className="pt-repo-top">
        <div>
          <div className="pt-repo-t">💠 Minha mensalidade</div>
          {atual ? (
            <div className="pt-sub2">
              <b className="pt-no-caps">{compLabel(atual.competencia)}</b> · vence em <b>{fmtDate(atual.dueDate)}</b>
              {atual.descricao && <div style={{ marginTop: ".2rem" }}>{atual.descricao}</div>}
            </div>
          ) : (
            <div className="pt-sub2">
              Você está em dia — nenhuma mensalidade em aberto. 💚
              {cliente.plan === "mensalista" && <> A próxima chega aqui sozinha, com vencimento no dia {meta.vencimentoDia || 10}.</>}
            </div>
          )}
        </div>
        {atual && <div className="pt-mens-val">{money(valor)}</div>}
      </div>

      {atual && (
        <div className={`pt-mens-status ${atrasada ? "atraso" : "aberta"}`}>
          {atrasada
            ? `⚠️ Em atraso há ${diasAtraso} ${diasAtraso === 1 ? "dia" : "dias"}`
            : atual.dueDate === t
              ? "Vence hoje"
              : `Em aberto — faltam ${diasEntre(t, atual.dueDate)} dia(s) para o vencimento`}
        </div>
      )}

      {/* A conta aberta: ninguém deve descobrir o acréscimo só ao abrir o QR. */}
      {temAcrescimo(atual) && (
        <div className="pt-pix" style={{ marginTop: ".7rem" }}>
          <div className="pt-pix-row"><span>Mensalidade</span><b>{money(original)}</b></div>
          <div className="pt-pix-row"><span>Multa por atraso</span><b>{money(enc.multa)}</b></div>
          <div className="pt-pix-row"><span>Juros ({enc.dias} {enc.dias === 1 ? "dia" : "dias"})</span><b>{money(enc.juros)}</b></div>
          <div className="pt-pix-row" style={{ borderTop: "1px solid var(--line)", paddingTop: ".5rem", marginTop: ".2rem" }}>
            <span><b>Total a pagar</b></span><b style={{ color: "var(--danger)" }}>{money(enc.total)}</b>
          </div>
        </div>
      )}

      {abertas.length > 1 && (
        <div className="pt-sub2" style={{ marginTop: ".5rem" }}>
          Você tem <b>{abertas.length} mensalidades em aberto</b>. Comece por esta, a mais antiga.
        </div>
      )}

      {cliente.plan === "mensalista" && !kiosk && !inadimplente && (
        <details className="pt-pix-det" open={!!erroCodigo || !!previa}>
          <summary>🎟️ Tenho um código de promoção</summary>
          <div style={{ display: "flex", gap: ".5rem", marginTop: ".5rem" }}>
            <input className="pt-input" style={{ textAlign: "left", fontSize: "1rem", textTransform: "uppercase", margin: 0 }}
              value={codigo} onChange={(e) => { setCodigo(e.target.value); setPrevia(null); }} placeholder="Digite o código"
              onKeyDown={(e) => { if (e.key === "Enter") aplicarCodigo(); }} />
            <button type="button" className="pt-btn pt-btn-out" style={{ width: "auto", margin: 0, padding: "0 1rem" }}
              onClick={() => aplicarCodigo()} disabled={aplicando || !codigo.trim() || !!previa}>
              {aplicando && !previa ? "…" : "Aplicar"}
            </button>
          </div>
          {erroCodigo && <div className="pt-err" style={{ marginTop: ".5rem" }}>{erroCodigo}</div>}
          {previa?.pacote && (
            <div className="pt-pix" style={{ marginTop: ".7rem" }}>
              <div style={{ fontWeight: 700, marginBottom: ".4rem" }}>🎁 Pacote {previa.codigo}</div>
              {previa.descricao && <div className="pt-sub2" style={{ marginBottom: ".4rem" }}>{previa.descricao}</div>}
              {previa.pacote.gratis.length > 0 && (
                <div className="pt-pix-row"><span>Grátis</span><b className="pt-no-caps">{previa.pacote.texto.gratis}</b></div>
              )}
              <div className="pt-pix-row"><span>Pagos juntos</span><b className="pt-no-caps">{previa.pacote.texto.pagos}</b></div>
              <div className="pt-pix-row"><span>Vencimento do Pix</span><b>{fmtDate(previa.pacote.vencimento)}</b></div>
              <div className="pt-pix-row" style={{ borderTop: "1px solid var(--line)", paddingTop: ".5rem", marginTop: ".2rem" }}>
                <span><b>Valor do pacote</b></span><b>{money(previa.pacote.valor)}</b>
              </div>
              <p className="pt-hint" style={{ marginTop: ".5rem" }}>
                Em {previa.pacote.texto.volta} a mensalidade volta a ser cobrada normalmente.
                As regras de sempre (vencimento, multa, reposição) continuam valendo.
                Se você cancelar durante o pacote, o valor pago não é devolvido.
              </p>
              <button type="button" className="pt-btn" onClick={() => aplicarCodigo(true)} disabled={aplicando} style={{ marginBottom: ".4rem" }}>
                {aplicando ? "Confirmando…" : "Quero o pacote"}
              </button>
              <button type="button" className="pt-link" onClick={() => setPrevia(null)} disabled={aplicando}>Agora não</button>
            </div>
          )}
          <p className="pt-hint" style={{ marginTop: ".4rem" }}>
            O desconto entra na mensalidade em aberto{atual ? "" : " (ou na próxima)"} e nos meses da promoção. Cada código vale uma vez por aluna.
          </p>
        </details>
      )}

      {atual && (pixCode ? (<>
        <PixQR code={pixCode} size={kiosk ? 300 : 230} legenda="Aponte a câmera do seu celular para pagar" />
        <details className="pt-pix-det">
          <summary>Prefiro copiar o código</summary>
          <div className="pt-pix-code">{pixCode}</div>
          <button className="pt-pix-copy" onClick={async () => {
            try { await navigator.clipboard.writeText(pixCode); flash("Código Pix copiado! 📋"); }
            catch { flash("Não consegui copiar. Use o QR Code."); }
          }}>📋 Copiar código Pix</button>
        </details>
        <p className="pt-hint">A baixa é automática: assim que o Pix for confirmado pelo banco, esta tela mostra “pago”. 💚</p>
        <button className="pt-btn" onClick={() => verificarPix(false)} disabled={verificando} style={{ marginBottom: ".6rem" }}>
          {verificando ? "Consultando banco… ⏳" : "🔍 Já fiz o Pix — verificar pagamento"}
        </button>
        <a className="pt-btn pt-btn-wa" href={waLink(WA_ESCOLA, msgComprovante)} target="_blank" rel="noreferrer">
          <WaIcon size={20} /> Enviar comprovante no WhatsApp
        </a>
      </>) : (<>
        {/* O Sicredi expira a cobrança no fim do dia do vencimento, então quem
            atrasa precisa de um código novo — é este botão. */}
        <p className="pt-hint" style={{ marginTop: ".8rem" }}>
          {!atual.pixCode
            ? "O código Pix ainda não foi gerado para esta mensalidade."
            : temAcrescimo(atual)
              ? "O código Pix precisa ser atualizado com a multa e os juros. Gere um novo para pagar o valor certo."
              : "O código Pix desta mensalidade expirou no vencimento. Gere um novo para pagar agora."}
        </p>
        {erro && <div className="pt-err">{erro}</div>}
        <button className="pt-btn" onClick={gerarPix} disabled={gerando}>
          {gerando ? "Gerando…" : "💠 Gerar código Pix"}
        </button>
        {meta.pixKey && (
          <details className="pt-pix-det">
            <summary>Prefiro pagar na chave Pix</summary>
            <div className="pt-pix">
              <div className="pt-pix-row"><span>Chave Pix</span><b>{meta.pixKey}</b></div>
              {meta.pixName ? <div className="pt-pix-row"><span>Recebedor</span><b>{meta.pixName}</b></div> : null}
              <div className="pt-pix-row"><span>Valor</span><b>{money(valor)}</b></div>
            </div>
            <a className="pt-btn pt-btn-wa" href={waLink(WA_ESCOLA, msgComprovante)} target="_blank" rel="noreferrer">
              <WaIcon size={20} /> Enviar comprovante
            </a>
          </details>
        )}
      </>))}

      {pagas.length > 0 && (<>
        <button className="pt-link" style={{ marginTop: ".8rem" }} onClick={() => setVerHistorico(!verHistorico)}>
          {verHistorico ? "Ocultar o histórico" : `Ver pagamentos e recibos (${pagas.length})`}
        </button>
        {verHistorico && (
          <div className="pt-mens-hist">
            <Ano valor={anoRecibo} mudar={setAnoRecibo} rotulo="Ano de referência" anos={pagas.map(i => i.competencia.slice(0,4))} />
            {pagas.filter(i => i.competencia.startsWith(anoRecibo)).map((i) => (
              <div className="pt-mens-linha" key={i.id}>
                <span className="pt-no-caps">{compLabel(i.competencia)}{i.descricao && i.amountCents === 0 ? " · pacote" : ""}</span>
                <b>{money((i.recebidoCents ?? i.amountCents) / 100)}</b>
                {/* paidAt aceita data ou timestamp completo — o corte garante 'YYYY-MM-DD' */}
                <span className="pt-mens-ok">✓ pago{i.paidAt ? ` em ${fmtDate(String(i.paidAt).slice(0, 10))}` : ""}</span>
                {!kiosk && <Recibo fatura={i} portalKey={phone} />}
              </div>
            ))}
          </div>
        )}
      </>)}
    </div>
  );
}

/* Saldo e regras de reposição — só aparece para quem é mensalista. */
/* ===================== Aula extra (comprada no portal) =====================
   A aluna paga o Pix primeiro e só depois escolhe o horário — o calendário só
   abre quando o Sicredi confirma. Enquanto espera, a tela consulta o status a
   cada 5s; o webhook é o caminho normal, mas a consulta também pergunta ao
   banco, então um webhook atrasado não deixa ninguém preso aqui. */
const EXTRA_POLL_MS = 5000;

function AulaExtraCard({ extra, valor, phone, flash, onMudou, onEscolherHorario }) {
  const [busy, setBusy] = useState(false);
  const [pass, setPass] = useState(extra || null);
  useEffect(() => { setPass(extra || null); }, [extra]);

  const pendente = pass && pass.status === "pendente";
  const pago = pass && pass.status === "pago";

  // Enquanto o Pix não cai, pergunta de tempos em tempos. Para sozinho quando
  // confirma (ou quando o card sai da tela).
  useEffect(() => {
    if (!pendente) return;
    let vivo = true;
    const id = setInterval(async () => {
      try {
        const r = await api.portal.extraStatus(phone);
        if (!vivo) return;
        if (r && r.status !== "pendente") {
          setPass(r.status === "nenhum" ? null : r);
          if (r.status === "pago") flash("Pagamento confirmado! Agora é só escolher o horário. 💚");
          onMudou && onMudou();
        }
      } catch { /* rede instável: tenta de novo no próximo tique */ }
    }, EXTRA_POLL_MS);
    return () => { vivo = false; clearInterval(id); };
  }, [pendente, phone]);

  const comprar = async () => {
    if (!(await confirmModal({
      title: "Comprar aula extra",
      message: `Aula extra por ${money(valor || 0)}.\n\n` +
        "Antes de continuar, dois avisos:\n" +
        "• A aula extra NÃO gera crédito de reposição — se você não puder ir, ela não é reposta.\n" +
        "• O valor NÃO é devolvido.\n\n" +
        "Depois de pagar o Pix, você escolhe o dia e o horário.",
      confirmLabel: "Gerar o Pix",
    }))) return;
    setBusy(true);
    try {
      const r = await api.portal.extraCheckout(phone);
      setPass(r);
      if (r.jaPago) flash("Você já tem uma aula extra paga esperando horário. 💚");
      onMudou && onMudou();
    } catch (e) { toastErro(e.message, "error"); } finally { setBusy(false); }
  };

  const desistir = async () => {
    if (!(await confirmModal({
      title: "Cancelar a compra",
      message: "Cancelar esta cobrança de aula extra?\n\nSe você já pagou o Pix, não cancele — chame a gente no WhatsApp.",
      confirmLabel: "Cancelar a cobrança", cancelLabel: "Voltar", tone: "danger",
    }))) return;
    setBusy(true);
    try { await api.portal.extraCancelar(phone); setPass(null); onMudou && onMudou(); }
    catch (e) { toastErro(e.message, "error"); } finally { setBusy(false); }
  };

  return (
    <div className="pt-repo" style={{ borderLeftColor: "var(--green-mid)" }}>
      <div className="pt-repo-top">
        <div>
          <div className="pt-repo-t">{pago && pass.presente ? "🎁 Aula de presente" : "➕ Aula extra"}</div>
          <div className="pt-sub2">
            {pago && pass.presente ? "Você ganhou uma aula avulsa de presente! Escolha o dia e o horário."
              : pago ? "Sua aula extra está paga! Escolha o dia e o horário."
              : pendente ? "Assim que o seu Pix cair, o calendário abre para você escolher o horário."
              : "Quer praticar mais, além das aulas do seu plano? Compre uma aula extra por aqui."}
          </div>
        </div>
        {!pendente && !(pago && pass.presente) && <div className="pt-pay-val">{money(valor || 0)}</div>}
      </div>

      {pago ? (
        <button className="pt-btn" style={{ marginTop: ".8rem" }} onClick={onEscolherHorario}>
          📅 Escolher o horário da minha {pass.presente ? "aula de presente" : "aula extra"}
        </button>
      ) : pendente ? (<>
        {pass.pixCode ? (<>
          <PixQR code={pass.pixCode} size={220} legenda="Aponte a câmera do seu celular para pagar" />
          <details className="pt-pix-det">
            <summary>Prefiro copiar o código</summary>
            <div className="pt-pix-code">{pass.pixCode}</div>
            <button className="pt-pix-copy" onClick={() => navigator.clipboard?.writeText(pass.pixCode)}>📋 Copiar código Pix</button>
          </details>
        </>) : (
          <div className="pt-sub2" style={{ marginTop: ".8rem" }}>Gerando o seu Pix…</div>
        )}
        <div className="pt-sub2" style={{ marginTop: ".8rem" }}>
          ⏳ Aguardando a confirmação do pagamento… Esta tela se atualiza sozinha, pode deixar aberta.
        </div>
        <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={desistir} disabled={busy}>
          Cancelar esta cobrança
        </button>
      </>) : (<>
        <div className="pt-sub2" style={{ marginTop: ".8rem" }}>
          ⚠️ A aula extra <b>não gera crédito de reposição</b> e o <b>valor não é devolvido</b>.
        </div>
        <button className="pt-btn" style={{ marginTop: ".8rem" }} onClick={comprar} disabled={busy}>
          {busy ? "Gerando o Pix…" : `Comprar aula extra · ${money(valor || 0)}`}
        </button>
        <a className="pt-link" style={{ display: "block", marginTop: ".6rem", textAlign: "center" }} target="_blank" rel="noreferrer"
          href={waLink(WA_ESCOLA, "Olá! Tenho uma dúvida sobre a aula extra. 💚")}>
          Prefiro falar com a escola antes
        </a>
      </>)}
    </div>
  );
}

/* ===================== Aula de presente (dada pela escola) =====================
   A escola dá na ficha; aqui ela só escolhe o horário. Fica fora do plano e da
   reposição, vale até a data que vem do servidor e não é remarcada se ela
   desistir — as três coisas estão escritas no cartão, antes do botão. */
function PresenteCard({ presentes, onEscolherHorario }) {
  const [abrir, setAbrir] = useState(false);
  if (!presentes || !presentes.quantidade) return null;
  const n = presentes.quantidade;
  // a que vence primeiro é a que ela precisa enxergar
  const primeira = (presentes.validades || []).slice().sort()[0] || presentes.ate;
  return (
    <div className="pt-repo" style={{ borderLeftColor: "var(--warn)" }}>
      <div className="pt-repo-top">
        <div>
          <div className="pt-repo-t">🎁 Presente</div>
          <div className="pt-sub2">
            {n === 1 ? "Você ganhou uma aula de presente da escola! 💚" : `Você ganhou ${n} aulas de presente da escola! 💚`}
          </div>
          <div className="pt-sub2">Use até <b>{fmtDate(primeira)}</b>.</div>
        </div>
        <div className="pt-repo-n on" style={{ background: "var(--warn)" }}>{n}</div>
      </div>
      <button className="pt-btn" style={{ marginTop: ".8rem" }} onClick={onEscolherHorario}>
        📅 Escolher o horário do meu presente
      </button>
      <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={() => setAbrir(!abrir)}>
        {abrir ? "Ocultar as regras" : "Como funciona o presente?"}
      </button>
      {abrir && (
        <ul className="pt-repo-regras">
          <li>É um presente da escola: <b>não ocupa</b> vaga das aulas do seu plano e não tem custo.</li>
          <li>Você escolhe o dia e o horário entre as turmas com vaga.</li>
          <li>A aula precisa acontecer até <b>{fmtDate(presentes.ate)}</b>{n > 1 && primeira !== presentes.ate ? <> (a primeira vence em {fmtDate(primeira)})</> : null}.</li>
          <li><b>Não há remarcação:</b> se você desistir ou não puder ir, a aula de presente se encerra.</li>
        </ul>
      )}
    </div>
  );
}

function RepoCard({ makeup, onRepor }) {
  const [abrir, setAbrir] = useState(false);
  if (!makeup) return null;
  // aluna avulsa não tem reposição: não polui o portal dela com o assunto
  if (!makeup.elegivel && /mensalistas/.test(makeup.motivo || "")) return null;

  const { saldo, elegivel, motivo, regras } = makeup;
  const disponiveis = (makeup.creditos || []).filter((c) => c.situacao === "disponivel");
  const proximo = disponiveis.map((c) => c.expiresOn).sort()[0];
  // O crédito vale na hora, mas a reposição só pode cair depois da aula liberada.
  const aPartirDe = makeup.reporAPartirDe && makeup.reporAPartirDe > todayISO() ? makeup.reporAPartirDe : null;
  // Mesmo com crédito na mão, são no máximo 2 reposições dentro do mesmo mês.
  const mes = makeup.mes || {};
  const noLimite = (mes.restantes ?? regras.maxPorMes) <= 0;

  return (
    <div className="pt-repo">
      <div className="pt-repo-top">
        <div>
          <div className="pt-repo-t">🔁 Reposição</div>
          <div className="pt-sub2">
            {elegivel
              ? saldo > 0
                ? <>Você tem <b>{saldo}</b> {saldo === 1 ? "crédito disponível" : "créditos disponíveis"}.</>
                : "Você não tem créditos no momento."
              : motivo}
          </div>
          {elegivel && proximo && <div className="pt-sub2">Usar até <b>{fmtDate(proximo)}</b>.</div>}
          {elegivel && saldo > 0 && aPartirDe && (
            <div className="pt-sub2">Já dá para marcar: escolha uma aula a partir de <b>{fmtDate(aPartirDe)}</b>, depois da aula que você liberou.</div>
          )}
          {elegivel && saldo > 0 && noLimite && (
            <div className="pt-sub2">Você já marcou as <b>{regras.maxPorMes} reposições deste mês</b>. Guarde o crédito para o mês que vem ou chame a gente no WhatsApp. 💚</div>
          )}
        </div>
        <div className={`pt-repo-n ${saldo > 0 && elegivel ? "on" : ""}`}>{elegivel ? saldo : "—"}</div>
      </div>

      {elegivel && saldo > 0 && !noLimite && (
        <button className="pt-btn" style={{ marginTop: ".8rem" }} onClick={onRepor}>Marcar aula de reposição</button>
      )}

      <button className="pt-link" style={{ marginTop: ".6rem" }} onClick={() => setAbrir(!abrir)}>
        {abrir ? "Ocultar as regras" : "Como funciona a reposição?"}
      </button>
      {abrir && (
        <ul className="pt-repo-regras">
          <li>A reposição não é obrigatória e não temos vagas reservadas para ela.</li>
          <li>A vaga só existe quando outra aluna libera a aula dela com antecedência.</li>
          <li>Para o seu aviso virar crédito: avise com no mínimo <b>{regras.horasMin} horas</b> de antecedência. Se a aula for de manhã (antes das {regras.manhaAte}), avise até <b>23:59 do dia anterior</b>.</li>
          <li>São até <b>{regras.maxPorMes} reposições por mês</b>: no máximo {regras.maxPorMes} créditos por mês e no máximo {regras.maxPorMes} aulas de reposição marcadas dentro do mesmo mês.</li>
          <li>O crédito vale até o <b>fim do mês seguinte</b> ao da aula que você liberou.</li>
          {regras.semSabado && <li>Como seus horários regulares são durante a semana antes das 18h, a reposição é de <b>segunda a sexta</b>, sem marcação no sábado.</li>}
          <li>Você já pode marcar a reposição assim que libera a aula, mas ela precisa ser <b>em uma data depois da aula liberada</b>: repor é remarcar uma aula que deixou de acontecer, não adiantar a próxima.</li>
          <li><b>Não se repõe a reposição:</b> se você liberar a sua aula de reposição, o crédito se encerra ali.</li>
          <li>Vale só com a <b>mensalidade em dia</b>: aula liberada com mensalidade em atraso não gera crédito, <b>nem depois do pagamento</b>.</li>
          <li>A aula de reposição <b>não ocupa</b> vaga das aulas do seu plano na semana.</li>
          <li>É preciso estar com a inscrição ativa.</li>
        </ul>
      )}
    </div>
  );
}

/* A antiga tela de lista de horários saiu: a marcação passou a acontecer no
   próprio calendário (MiniAgenda), sem trocar de tela — assim o "voltar" nunca
   tira a aluna do portal. */
