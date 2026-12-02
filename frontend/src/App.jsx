import { useState, useEffect } from "react";
import { api, getToken, setToken, isInstrutora, getNome, canAccess, getSession } from "./api.js";
import Usuarios from "./Usuarios.jsx";
import { canView, canEditView } from "./access.js";
import AdminLogin from "./AdminLogin.jsx";
import { useStore } from "./store.jsx";
import { useModal } from "./ui.jsx";
import { Dashboard, Agenda, Marcacoes, Clientes, Financeiro, Depoimentos, Aniversariantes } from "./views.jsx";
import { RelatorioVendas, RelatorioVagas, RelatorioPresentes, RelatorioAlunosLeads, RelatorioCampanhas } from "./Relatorios.jsx";
import { SlotForm, BookingForm, ClientForm } from "./modals.jsx";
import ClienteApp from "./ClienteApp.jsx";
import Config from "./Config.jsx";
import Disparo from "./Disparo.jsx";
import Madrinhas from "./Madrinhas.jsx";
import Campanhas, { CampanhaForm } from "./Campanhas.jsx";
import Funil, { LeadForm } from "./Funil.jsx";
import { exportBookingsCsv } from "./exports.js";
import ClientPortal from "./ClientPortal.jsx";
import FirstClassBooking from "./FirstClassBooking.jsx";
import { Notifications } from "./Notifications.jsx";
import { toast } from "./toast.jsx";
import { ExportarAlunosLeadsExcel } from "./ExportarAlunosLeadsExcel.jsx";

// O painel se atualiza sozinho a cada 25s e sempre que a aba volta ao foco
// (ver store.jsx) — por isso não há botão de atualizar na barra do topo.

// marca o aparelho como tablet da sala (quiosque), persistindo entre recargas
const KIOSK_KEY = "fqc_kiosk";

/* Endereços das telas públicas. O caminho é o endereço oficial — é ele que vai
   no WhatsApp e na landing, e é por isso que a aluna nunca precisa ver "/admin".
   Os hashes ficam como atalho antigo: link já enviado continua abrindo. */
const ROTAS_PUBLICAS = { "/portal": "portal", "/aluno": "portal", "/agendar": "cliente" };
function rotaPublica() {
  // "/portal/", "/portal", "/aluno/", "/aluno" são a mesma tela
  const p = window.location.pathname.replace(/\/+$/, "") || "/";
  if (ROTAS_PUBLICAS[p]) return ROTAS_PUBLICAS[p];
  const h = window.location.hash;
  return h === "#agendar" ? "cliente" : (h === "#portal" || h === "#aluno") ? "portal" : null;
}

const NAV = [
  { sep: "Operação" },
  { view: "dashboard", ic: "📊", label: "Painel" },
  { view: "agenda", ic: "📅", label: "Agenda" },
  { view: "marcacoes", ic: "📝", label: "Marcações" },
  { sep: "Relacionamento" },
  { view: "clientes", ic: "👩", label: "Alunos" },
  { view: "funil", ic: "🎯", label: "Funil de leads" },
  { view: "rel-contatos", ic: "📋", label: "Relatório de Alunos e Leads" },
  { view: "aniversariantes", ic: "🎂", label: "Aniversariantes" },
  { view: "madrinhas", ic: "🌟", label: "Madrinhas de turma" },
  { view: "disparo", ic: "📣", label: "Disparo WhatsApp" },
  { sep: "Financeiro" },
  { view: "financeiro", ic: "💰", label: "Financeiro" },
  { view: "rel-vendas", ic: "📈", label: "Relatório de vendas" },
  { view: "rel-vagas", ic: "🪑", label: "Relatório de vagas" },
  { view: "rel-presentes", ic: "🎁", label: "Relatório de presentes" },
  { view: "rel-campanhas", ic: "🎟️", label: "Relatório de campanhas" },
  { view: "campanhas", ic: "🎟️", label: "Campanhas e códigos" },
  { sep: "Site" },
  { view: "depoimentos", ic: "⭐", label: "Depoimentos" },
  { sep: "Sistema" },
  { view: "acessos", ic: "🔐", label: "Usuários e acessos" },
  { view: "config", ic: "⚙️", label: "Configurações" },
];
const TITLES = {
  dashboard:    ["Painel",        "Visão geral da operação"],
  agenda:       ["Agenda",        "Horários e ocupação por unidade"],
  marcacoes:    ["Marcações",     "Novos e alunas com acesso — confirmações e remarcações"],
  clientes:     ["Alunos",        "Alunos, leads e novatos — CRM e contato direto"],
  funil:        ["Funil de leads", "Do primeiro contato até a matrícula — com quem falar e de onde vêm as alunas"],
  "rel-contatos": ["Relatório de Alunos e Leads", "Alunos ativos, ex-alunos e leads em todas as etapas — com extração em Excel"],
  aniversariantes: ["Aniversariantes", "Quem faz aniversário na semana e no mês"],
  madrinhas:    ["Madrinhas de turma", "Quem é madrinha e o presente de 1 aula que cada uma ganha por mês"],
  disparo:      ["Disparo WhatsApp", "Mensagem para várias alunas de uma vez, pelo WhatsApp oficial"],
  financeiro:   ["Financeiro",    "Mensalidades, cobranças e fluxo de caixa"],
  mensalistas:  ["Financeiro",    "Mensalidades, cobranças e fluxo de caixa"],
  recebimentos: ["Financeiro",    "Mensalidades, cobranças e fluxo de caixa"],
  "rel-vendas": ["Relatório de vendas", "O que entrou no período, por unidade e no total"],
  "rel-vagas":  ["Relatório de vagas",  "Capacidade, ocupação e tipos de aluna — por unidade e no total"],
  "rel-presentes": ["Relatório de presentes", "Aulas de presente dadas e o que aconteceu com elas — não é valor a receber"],
  "rel-campanhas": ["Relatório de campanhas", "Usos dos códigos, desistências, alunas novas, valores e pacote — por campanha"],
  campanhas:    ["Campanhas e códigos", "Vouchers de promoção: isenção, desconto, aula experimental e prêmios"],
  depoimentos:  ["Depoimentos",   "Gerencie os depoimentos exibidos no site"],
  acessos:      ["Usuários e acessos", "Usuários, perfis, permissões e histórico"],
  config:       ["Configurações", "Padrões do sistema, unidades e profissionais"],
};

const SIDEBAR_ACTION_ICONS = {
  preview: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  download: "M12 3v12m-4-4 4 4 4-4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4",
  logout: "M10 17l5-5-5-5m5 5H3m11-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5",
};

function SidebarActionLabel({ icon, format, children }) {
  return (
    <>
      <svg className="side-action-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={SIDEBAR_ACTION_ICONS[icon]} />
      </svg>
      <span className="side-action-label">{children}</span>
      {format && <span className="side-action-format">{format}</span>}
    </>
  );
}

export default function App() {
  const { data, error, reload, refreshing } = useStore();
  const { open } = useModal();
  const [, accessChanged] = useState(0);
  const instrutora = isInstrutora();
  useEffect(() => {
    const update = () => accessChanged(n => n + 1);
    const sync = e => { if (e.key?.startsWith("fqc_admin_")) window.location.reload(); };
    window.addEventListener("fqc-access", update);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("fqc-access", update); window.removeEventListener("storage", sync); };
  }, []);
  const [view, setView] = useState(instrutora ? "agenda" : "dashboard");
  const [viewParams, setViewParams] = useState({});
  // Modo tablet (quiosque da sala): fica gravado para sobreviver a recarga do
  // aparelho. Entra com #tablet e sai com #sairtablet.
  const [kiosk, setKiosk] = useState(() => {
    const h = window.location.hash;
    if (h === "#sairtablet") { try { localStorage.removeItem(KIOSK_KEY); } catch {} return false; }
    if (h === "#tablet") { try { localStorage.setItem(KIOSK_KEY, "1"); } catch {} return true; }
    try { return localStorage.getItem(KIOSK_KEY) === "1"; } catch { return false; }
  });
  /* Rota das telas públicas. O endereço bonito é o caminho — /portal e
     /agendar — que é o que a aluna recebe por WhatsApp; ninguém precisa ver
     "/admin" para entrar no portal. Os hashes antigos (/admin/#portal) seguem
     valendo para não quebrar link já enviado. */
  const [mode, setMode] = useState(() => rotaPublica() || "admin");
  const fromSite = useState(() => !!rotaPublica())[0];
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (["#agendar", "#portal", "#aluno", "#tablet", "#sairtablet"].includes(window.location.hash)) {
      // Tira só o hash: o caminho (/portal, /aluno, /agendar) é o endereço da tela e fica.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  // Atalho global Ctrl+Z / Cmd+Z para desfazer inativação ou exclusão acidental no painel
  useEffect(() => {
    if (mode !== "admin" || getSession()?.role !== "admin") return;
    const handleKeyDown = async (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const active = document.activeElement;
        const tag = (active?.tagName || "").toLowerCase();
        if (tag === "input" || tag === "textarea" || active?.isContentEditable) {
          return;
        }
        e.preventDefault();
        try {
          const res = await api.undo();
          if (res?.ok && res?.undone) {
            toast(res.message || "Ação desfeita com sucesso! ↩️", "success");
            await reload();
          } else {
            toast(res?.message || "Nenhuma ação recente para desfazer.", "info");
          }
        } catch (err) {
          toast("Não foi possível desfazer: " + (err.message || "tente novamente"), "error");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode, reload]);

  // No tablet da sala o portal é a única tela: sem volta para o painel admin.
  if (kiosk) return <ClientPortal kiosk onSairKiosk={() => { try { localStorage.removeItem(KIOSK_KEY); } catch {} setKiosk(false); }} />;
  if (mode === "portal") return <ClientPortal onBack={fromSite ? () => window.history.back() : () => setMode("admin")} fromSite={fromSite} />;
  if (mode === "cliente") return <FirstClassBooking onBack={fromSite ? () => window.history.back() : () => setMode("admin")} fromSite={fromSite} />;

  // Painel admin exige login (usuário + senha)
  if (mode === "admin" && !getToken()) return <AdminLogin />;
  // Token inválido/expirado (ex.: servidor reiniciado) → volta ao login
  if (mode === "admin" && error && /restrito|faça login/i.test(error)) { setToken(null); return <AdminLogin />; }

  if (error) return (
    <div className="empty" style={{ padding: "4rem" }}>
      <div className="ic" aria-hidden="true">🔌</div>
      <p role="status">{refreshing ? "Carregando o painel…" : "Não foi possível carregar o painel."}</p>
      <button type="button" className="btn" onClick={reload} disabled={refreshing}>Tentar novamente</button>
    </div>
  );
  if (!data) return <div className="empty" style={{ padding: "4rem" }}><div className="ic">🧶</div><p>Carregando…</p></div>;

  const go = (v, params = {}) => {

    if (v === "mensalistas") { v = "financeiro"; params = { tab: "operacao", ...params }; }
    if (v === "recebimentos") { v = "financeiro"; params = { tab: "metricas", ...params }; }
    if (!canView(v)) { toast("Seu perfil não tem acesso a esta tela.", "info"); return; }
    setView(v); setViewParams(params); setSidebarOpen(false);
  };
  const currentView = canView(view) ? view : NAV.find(n => n.view && canView(n.view))?.view;
  const somenteLeitura = !canEditView(currentView);
  const actions = {
    agenda: <button className="btn" onClick={() => open(<SlotForm />)}>＋ Novo horário</button>,
    marcacoes: <button className="btn" onClick={() => open(<BookingForm />)}>＋ Nova marcação</button>,
    clientes: <button className="btn" onClick={() => open(<ClientForm />)}>＋ Novo aluno</button>,
    funil: <button className="btn" onClick={() => open(<LeadForm />)}>＋ Nova lead</button>,
    campanhas: <button className="btn" onClick={() => open(<CampanhaForm />)}>＋ Nova campanha</button>,
  };
  const Body = {
    acessos: Usuarios,
    dashboard: Dashboard,
    agenda: Agenda,
    marcacoes: Marcacoes,
    clientes: Clientes,
    funil: Funil,
    aniversariantes: Aniversariantes,
    madrinhas: Madrinhas,
    disparo: Disparo,
    financeiro: Financeiro,
    mensalistas: Financeiro,
    recebimentos: Financeiro,
    "rel-vendas": RelatorioVendas,
    "rel-vagas": RelatorioVagas,
    "rel-presentes": RelatorioPresentes,
    "rel-campanhas": RelatorioCampanhas,
    "rel-contatos": RelatorioAlunosLeads,
    campanhas: Campanhas,
    depoimentos: Depoimentos,
    config: Config,
  }[currentView];
  const [tituloAtual, subtituloAtual] = TITLES[currentView] || ["Acesso ao painel", "Nenhum módulo liberado. Solicite um perfil à Admin."];
  const nav = NAV.filter((n, i) => n.view ? canView(n.view) : NAV.slice(i + 1, NAV.findIndex((m, j) => j > i && m.sep) < 0 ? undefined : NAV.findIndex((m, j) => j > i && m.sep)).some(m => m.view && canView(m.view)));
  const podeExportarMarcacoes = canAccess("relatorios");
  const podeExportarAlunosLeads = podeExportarMarcacoes || canAccess("alunos") || canAccess("funil");

  return (
    <div className="app">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand">
          <img src="/logo-1.PNG" alt="Fios que Curam" />
          <div><b>Fios que Curam</b><span>{instrutora ? "Instrutoras · consulta" : "Gestão · Fios que Curam"}</span></div>
        </div>
        {nav.map((n, i) => n.sep
          ? <div key={i} className="nav-sep">{n.sep}</div>
          : <button key={i} className={`nav-item ${currentView === n.view ? "active" : ""}`} onClick={() => go(n.view)}><span className="ic">{n.ic}</span> {n.label}</button>)}
        <div className="spacer" />
        <div className="side-foot">
          {instrutora && <p className="side-foot-note">Acesso somente para consulta</p>}
          {getSession()?.role === "admin" && (
            <button type="button" className="side-action side-action-preview" onClick={() => setMode("cliente")}>
              <SidebarActionLabel icon="preview">Ver como aluno</SidebarActionLabel>
            </button>
          )}
          {podeExportarAlunosLeads && (
            <section aria-labelledby="side-exports-title">
              <h2 id="side-exports-title" className="side-exports-title">Exportações</h2>
              <div className="side-exports">
                <ExportarAlunosLeadsExcel
                  className="side-action"
                  title="Baixar planilha Excel (.xlsx) com alunos ativos, ex-alunos e leads"
                  preparingLabel={<SidebarActionLabel icon="download" format="Excel">Gerando…</SidebarActionLabel>}
                  downloadLabel={<SidebarActionLabel icon="download" format="Excel">Baixar planilha</SidebarActionLabel>}
                >
                  <SidebarActionLabel icon="download" format="Excel">Alunos e leads</SidebarActionLabel>
                </ExportarAlunosLeadsExcel>
                {podeExportarMarcacoes && (
                  <button type="button" className="side-action" onClick={() => exportBookingsCsv(data)}>
                    <SidebarActionLabel icon="download" format="CSV">Marcações</SidebarActionLabel>
                  </button>
                )}
              </div>
            </section>
          )}
          <button type="button" className="side-action side-action-logout" onClick={async () => { try { await api.admin.logout(); } catch {} setToken(null); window.location.reload(); }}>
            <SidebarActionLabel icon="logout">Sair da conta</SidebarActionLabel>
          </button>
        </div>
      </aside>

      <div className="main">
        <div className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: ".8rem" }}>
            <button className="menu-btn" onClick={() => setSidebarOpen((o) => !o)}>☰</button>
            <div><h1>{tituloAtual}</h1><div className="sub">{subtituloAtual}</div></div>
          </div>
          <div className="topbar-right">{canEditView(currentView) && actions[currentView]}{getSession()?.role === "admin" && <Notifications go={go} />}</div>
        </div>
        <div className="content">
          {somenteLeitura && currentView && !["dashboard", "rel-vendas", "rel-vagas", "rel-presentes", "rel-contatos"].includes(currentView) && <p className="access-readonly-banner">Seu perfil permite somente consulta neste módulo.</p>}
          {Body ? <fieldset className="access-fieldset" disabled={currentView === "config" && somenteLeitura}><Body key={currentView} go={go} params={viewParams} somenteLeitura={somenteLeitura} /></fieldset> : <p>Nenhum módulo liberado. Solicite a revisão do seu perfil à Admin.</p>}
        </div>
      </div>
    </div>
  );
}
