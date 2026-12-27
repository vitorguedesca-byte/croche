import { useState, useEffect, useRef } from "react";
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
import Convites from "./Convites.jsx";
import Funil, { LeadForm } from "./Funil.jsx";
import { exportBookingsCsv } from "./exports.js";
import ClientPortal from "./ClientPortal.jsx";
import FirstClassBooking from "./FirstClassBooking.jsx";
import { SinoAvisos, useAvisos } from "./Avisos.jsx";
import { Chaves } from "./Chaves.jsx";
import { Notifications } from "./Notifications.jsx";
import { toast } from "./toast.jsx";
import PwaControls, { ConviteInstalacao, disconnectPush } from "./PwaControls.jsx";
import GestaoFinanceira from "./GestaoFinanceira.jsx";
import AulasMinistradas from "./AulasMinistradas.jsx";
import PortalInstrutora from "./PortalInstrutora.jsx";
import { AdministrarBeneficios } from "./Beneficios.jsx";
import BuscaPainel, { AtalhosDoPainel, AtalhosDoTopo, useAtalhosPainel } from "./AdminAtalhos.jsx";
import CentralRelatorios from "./CentralRelatorios.jsx";
import RelatorioTermos from "./RelatorioTermos.jsx";
import AdminMenu from "./AdminMenu.jsx";
import "./admin-painel.css";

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
  { view: "dashboard", grupoMenu: "operacao", ic: "📊", label: "Painel" },
  { view: "agenda", grupoMenu: "operacao", ic: "📅", label: "Agenda" },
  { view: "aulas-ministradas", grupoMenu: "operacao", ic: "🧶", label: "Aulas ministradas" },
  { view: "marcacoes", grupoMenu: "operacao", ic: "📝", label: "Marcações" },
  { view: "clientes", grupoMenu: "relacionamento", ic: "👩", label: "Alunos" },
  { view: "funil", grupoMenu: "relacionamento", ic: "🎯", label: "Funil de leads" },
  { view: "aniversariantes", grupoMenu: "relacionamento", ic: "🎂", label: "Aniversariantes" },
  { view: "madrinhas", grupoMenu: "relacionamento", ic: "🌟", label: "Madrinhas de turma" },
  { view: "disparo", grupoMenu: "relacionamento", ic: "📣", label: "Disparo WhatsApp" },
  { view: "beneficios", grupoMenu: "relacionamento", ic: "🎫", label: "Cartão de benefícios" },
  { view: "campanhas", grupoMenu: "relacionamento", ic: "🎟️", label: "Campanhas e códigos" },
  { view: "convites", grupoMenu: "relacionamento", ic: "🤝", label: "Convites de alunas" },
  { view: "financeiro", grupoMenu: "financeiro", ic: "💰", label: "Financeiro" },
  { view: "gestao-financeira", grupoMenu: "financeiro", ic: "🧾", label: "Contas e caixa" },
  { view: "central-relatorios", grupoMenu: "relatorios", ic: "📑", label: "Central de relatórios" },
  { view: "rel-vendas", grupoMenu: "relatorios", ic: "📈", label: "Relatório de vendas" },
  { view: "rel-vagas", grupoMenu: "relatorios", ic: "🪑", label: "Relatório de vagas" },
  { view: "rel-presentes", grupoMenu: "relatorios", ic: "🎁", label: "Relatório de presentes" },
  { view: "rel-termos", grupoMenu: "relatorios", ic: "✅", label: "Aceite dos termos" },
  { view: "rel-campanhas", grupoMenu: "relatorios", ic: "🎟️", label: "Relatório de campanhas" },
  { view: "rel-contatos", grupoMenu: "relatorios", ic: "📋", label: "Relatório de Alunos e Leads" },
  { view: "depoimentos", grupoMenu: "site", ic: "⭐", label: "Depoimentos" },
  { view: "perfil", grupoMenu: "sistema", ic: "👤", label: "Perfil" },
  { view: "acessos", grupoMenu: "sistema", ic: "🔐", label: "Usuários e acessos" },
  { view: "config", grupoMenu: "sistema", ic: "⚙️", label: "Configurações" },
];
const NOMES_SECOES = { operacao: "Operação", relacionamento: "Relacionamento", financeiro: "Financeiro", relatorios: "Relatórios", site: "Site", sistema: "Sistema" };
const TITLES = {
  dashboard:    ["Painel",        "Visão geral da operação"],
  agenda:       ["Agenda",        "Horários e ocupação por unidade"],
  "aulas-ministradas": ["Aulas ministradas", "Registro, relatório e fechamento por instrutora"],
  marcacoes:    ["Marcações",     "Novos e alunas com acesso — confirmações e remarcações"],
  clientes:     ["Alunos",        "Alunos, leads e novatos — CRM e contato direto"],
  funil:        ["Funil de leads", "Do primeiro contato até a matrícula — com quem falar e de onde vêm as alunas"],
  "rel-contatos": ["Relatório de Alunos e Leads", "Alunos ativos, ex-alunos e leads em todas as etapas — com extração em Excel"],
  aniversariantes: ["Aniversariantes", "Quem faz aniversário na semana e no mês"],
  madrinhas:    ["Madrinhas de turma", "Quem é madrinha e o presente de 1 aula que cada uma ganha por mês"],
  disparo:      ["Disparo WhatsApp", "Mensagem para várias alunas de uma vez, pelo WhatsApp oficial"],
  financeiro:   ["Financeiro", "Mensalidades, cobranças Pix e métricas"],
  "gestao-financeira": ["Contas e caixa", "Acompanhe contas, baixas, saldos e conciliação bancária"],
  "central-relatorios": ["Central de relatórios", "Consulte os relatórios do financeiro, da agenda e do relacionamento"],
  beneficios: ["Cartão de benefícios", "Arte do cartão, parceiros e usos"],
  mensalistas:  ["Financeiro", "Mensalidades, cobranças e fluxo de caixa"],
  recebimentos: ["Financeiro", "Mensalidades, cobranças e fluxo de caixa"],
  "rel-vendas": ["Relatório de vendas", "O que entrou no período, por unidade e no total"],
  "rel-vagas":  ["Relatório de vagas",  "Capacidade, ocupação e tipos de aluna — por unidade e no total"],
  "rel-presentes": ["Relatório de presentes", "Aulas de presente dadas e o que aconteceu com elas — não é valor a receber"],
  "rel-termos": ["Aceite dos termos", "Quem já confirmou os Termos de Uso e a Política de Privacidade"],
  "rel-campanhas": ["Relatório de campanhas", "Usos dos códigos, desistências, alunas novas, valores e pacote — por campanha"],
  campanhas:    ["Campanhas e códigos", "Vouchers de promoção: isenção, desconto, aula experimental e prêmios"],
  convites:     ["Convites de alunas", "Código de cada aluna, quem veio por convite e o desconto de quem convidou"],
  depoimentos:  ["Depoimentos",   "Gerencie os depoimentos exibidos no site"],
  acessos:      ["Usuários e acessos", "Usuários, perfis, permissões e histórico"],
  perfil:       ["Perfil", "Preferências deste aparelho"],
  config:       ["Configurações", "Padrões do sistema, unidades e profissionais"],
};

const ROTINAS = [
  { id: "mensalidades-pix", view: "financeiro", params: { tab: "operacao" }, ic: "💰", label: "Mensalidades e Pix", descricao: "Cobranças, baixas de mensalidades e alertas de Pix" },
  { id: "contas-a-pagar", view: "gestao-financeira", params: { aba: "pagar" }, ic: "🧾", label: "Contas a pagar", descricao: "Despesas, vencimentos e pagamentos das instrutoras" },
  { id: "contas-a-receber", view: "gestao-financeira", params: { aba: "receber" }, ic: "🧾", label: "Contas a receber", descricao: "Receitas da escola e mensalidades em aberto" },
  { id: "conciliacao", view: "gestao-financeira", params: { aba: "conciliacao" }, ic: "🧾", label: "Conciliação bancária", descricao: "Extratos OFX e movimentos a conciliar" },
];

function SinoEquipe() {
  const avisos = useAvisos();
  return <SinoAvisos avisos={avisos} />;
}

function PerfilEquipe() {
  return <section className="fqc-pwa-preferencias">
    <h2>Aplicativo e notificações</h2>
    <PwaControls scope="/admin" />
    <Chaves />
  </section>;
}

export default function App() {
  const { data, error, reload, refreshing } = useStore();
  const { open } = useModal();
  const [, accessChanged] = useState(0);
  const instrutora = isInstrutora();
  useEffect(() => {
    const update = () => accessChanged(n => n + 1);
    window.addEventListener("fqc-access", update);
    return () => window.removeEventListener("fqc-access", update);
  }, []);
  const [view, setView] = useState("dashboard");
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
  const [buscaPainel, setBuscaPainel] = useState(null);
  const identidade = getSession()?.id ?? getSession()?.username;
  const { fixados, alternar } = useAtalhosPainel(identidade);
  const painelAtivo = mode === "admin" && !kiosk && !instrutora && !!getToken() && !!data && !error;
  const menuRef = useRef(null);
  const sidebarRef = useRef(null);
  const viewTitleRef = useRef(null);

  useEffect(() => {
    if (!painelAtivo) return;
    const abrirBusca = event => {
      if (event.repeat || event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      if (document.querySelector("dialog[open], .overlay")) return;
      event.preventDefault();
      setBuscaPainel({ modo: "buscar" });
    };
    window.addEventListener("keydown", abrirBusca);
    return () => window.removeEventListener("keydown", abrirBusca);
  }, [painelAtivo]);

  const closeMenu = () => {
    setSidebarOpen(false);
    menuRef.current?.focus();
  };
  useEffect(() => {
    if (!sidebarOpen) return;
    const sidebar = sidebarRef.current;
    (sidebar?.querySelector(".nav-item.active") || sidebar?.querySelector(".nav-item"))?.focus();
    const escape = event => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setSidebarOpen(false);
        menuRef.current?.focus();
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [sidebarOpen]);

  useEffect(() => {
    if (mode !== "admin" || kiosk) return;
    const sync = event => { if (event.key?.startsWith("fqc_admin_")) window.location.reload(); };
    const refresh = event => { if (event.data?.type === "fqc-refresh" && getToken()) reload(); };
    window.addEventListener("storage", sync);
    navigator.serviceWorker?.addEventListener("message", refresh);
    return () => {
      window.removeEventListener("storage", sync);
      navigator.serviceWorker?.removeEventListener("message", refresh);
    };
  }, [mode, kiosk, reload]);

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

  const sair = async () => {
    await disconnectPush("/admin").catch(() => {});
    try { await api.admin.logout(); } catch {}
    setToken(null);
    window.location.reload();
  };
  if (instrutora) return <PortalInstrutora nome={getNome()} onSair={sair} />;

  const go = (v, params = {}) => {

    if (v === "mensalistas") { v = "financeiro"; params = { tab: "operacao", ...params }; }
    if (v === "recebimentos") { v = "financeiro"; params = { tab: "metricas", ...params }; }
    if (!canView(v)) { toast("Seu perfil não tem acesso a esta tela.", "info"); return; }
    setView(v); setViewParams({ ...params }); setSidebarOpen(false);
    if (sidebarOpen || v !== currentView) requestAnimationFrame(() => {
      if (v !== currentView) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      if (sidebarOpen) viewTitleRef.current?.focus({ preventScroll: true });
    });
  };
  const primeiraTela = NAV.find(n => n.view && canView(n.view))?.view;
  const currentView = canView(view) ? view : primeiraTela;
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
    "aulas-ministradas": AulasMinistradas,
    marcacoes: Marcacoes,
    clientes: Clientes,
    funil: Funil,
    aniversariantes: Aniversariantes,
    madrinhas: Madrinhas,
    disparo: Disparo,
    financeiro: Financeiro,
    "gestao-financeira": GestaoFinanceira,
    "central-relatorios": CentralRelatorios,
    beneficios: AdministrarBeneficios,
    mensalistas: Financeiro,
    recebimentos: Financeiro,
    "rel-vendas": RelatorioVendas,
    "rel-vagas": RelatorioVagas,
    "rel-presentes": RelatorioPresentes,
    "rel-termos": RelatorioTermos,
    "rel-campanhas": RelatorioCampanhas,
    "rel-contatos": RelatorioAlunosLeads,
    campanhas: Campanhas,
    convites: Convites,
    depoimentos: Depoimentos,
    config: Config,
    perfil: PerfilEquipe,
  }[currentView];
  const [tituloAtual, subtituloAtual] = TITLES[currentView] || ["Acesso ao painel", "Nenhum módulo liberado. Solicite um perfil à Admin."];
  const telas = NAV.filter(item => canView(item.view)).map(item => ({ ...item, id: item.view, grupo: NOMES_SECOES[item.grupoMenu], descricao: TITLES[item.view]?.[1] }));
  const destinos = [...telas, ...ROTINAS.filter(item => canView(item.view)).map(item => ({ ...item, grupo: "Financeiro" }))];
  const atalhos = fixados.map(id => destinos.find(item => item.id === id)).filter(Boolean);
  const podeExportarMarcacoes = canAccess("relatorios");
  const podeExportarAlunosLeads = podeExportarMarcacoes || canAccess("alunos") || canAccess("funil");
  const acaoAtual = canEditView(currentView) ? actions[currentView] : null;
  const organizarAtalhos = () => setBuscaPainel({ modo: "organizar" });
  const navegarPorAtalho = (view, params) => {
    go(view, params);
    requestAnimationFrame(() => viewTitleRef.current?.focus({ preventScroll: true }));
  };

  return (
    <div className="app admin-app">
      {sidebarOpen && <button type="button" className="sidebar-backdrop" aria-label="Ocultar navegação" onClick={closeMenu} />}
      <AdminMenu raiz={sidebarRef} aberto={sidebarOpen} telas={telas} selecionada={currentView}
        navegar={go} sair={sair} exportarAlunos={podeExportarAlunosLeads}
        exportarMarcacoes={podeExportarMarcacoes ? () => exportBookingsCsv(data) : null}
        verComoAluno={getSession()?.role === "admin" ? () => { setSidebarOpen(false); setMode("cliente"); } : null} />

      <div className="main">
        <header className={`topbar${acaoAtual ? " has-action" : ""}`}>
          <div className="topbar-heading">
            <button ref={menuRef} type="button" className="menu-btn" aria-label="Menu do painel" aria-expanded={sidebarOpen} aria-controls="navegacao-painel" onClick={() => sidebarOpen ? closeMenu() : setSidebarOpen(true)}>☰</button>
            <div><h1 ref={viewTitleRef} id="titulo-painel" tabIndex={-1}>{tituloAtual}</h1><div className="sub">{subtituloAtual}</div></div>
          </div>
          <div className="topbar-right">
            {acaoAtual && <div className="admin-topbar-action">{acaoAtual}</div>}
            <div className="admin-topbar-controls">
              <button type="button" className="admin-search-trigger" aria-label="Buscar telas" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setBuscaPainel({ modo: "buscar" })}>
                <span className="admin-search-icon" aria-hidden="true" /><span className="admin-search-label">Buscar telas</span>
              </button>
              {getSession()?.role === "admin" ? <Notifications go={go} /> : <SinoEquipe />}
            </div>
          </div>
        </header>
        {Body && <AtalhosDoTopo itens={atalhos} telaAtual={currentView} onNavegar={navegarPorAtalho}
          onOrganizar={organizarAtalhos} onVerTodos={() => setBuscaPainel({ modo: "favoritos" })} />}
        <main className="content" aria-labelledby="titulo-painel">
          <ConviteInstalacao scope="/admin" visivel={currentView === primeiraTela && currentView !== "perfil"} />
          {somenteLeitura && currentView && !["dashboard", "central-relatorios", "aulas-ministradas", "rel-vendas", "rel-vagas", "rel-presentes", "rel-contatos", "perfil"].includes(currentView) && <p className="access-readonly-banner">Seu perfil permite somente consulta neste módulo.</p>}
          {Body ? <fieldset className="access-fieldset admin-workspace" data-view={currentView} disabled={currentView === "config" && somenteLeitura}>
            <Body key={currentView} go={go} params={viewParams} somenteLeitura={somenteLeitura} atalhos={currentView === "dashboard" && <AtalhosDoPainel itens={atalhos} onNavegar={navegarPorAtalho} onOrganizar={organizarAtalhos} />} />
          </fieldset> : <p>Nenhum módulo liberado. Solicite a revisão do seu perfil à Admin.</p>}
        </main>
      </div>
      <BuscaPainel itens={buscaPainel?.modo === "favoritos" ? atalhos : destinos} fixados={fixados} alternar={alternar}
        pedido={buscaPainel} modo={buscaPainel?.modo} onNavegar={navegarPorAtalho} />
    </div>
  );
}
