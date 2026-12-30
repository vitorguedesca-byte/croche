// Camada de acesso à API do backend.

// ----- token de sessão do painel admin -----
let TOKEN = null;
let PORTAL_TOKEN = null; // só em memória; não acompanha o CPF salvo no aparelho
let PORTAL_GENERATION = 0;
// Perfil de quem entrou: "admin" (tudo) ou "instrutora" (só a Agenda, e só ver).
// É uma conveniência da tela — quem manda de verdade é o backend, que recusa
// qualquer rota fora da lista da instrutora mesmo sem passar por botão nenhum.
let ROLE = "admin";
let NOME = "";
let SESSION = null;
try {
  TOKEN = localStorage.getItem("fqc_admin_token");
  ROLE = localStorage.getItem("fqc_admin_role") || "admin";
  NOME = localStorage.getItem("fqc_admin_nome") || "";
  SESSION = JSON.parse(localStorage.getItem("fqc_admin_access") || "null");
} catch {}
export function setToken(t, role, nome) {
  TOKEN = t || null;
  ROLE = t ? (role || "admin") : "admin";
  NOME = t ? (nome || "") : "";
  if (!t) SESSION = null;
  try {
    if (t) {
      localStorage.setItem("fqc_admin_token", t);
      localStorage.setItem("fqc_admin_role", ROLE);
      localStorage.setItem("fqc_admin_nome", NOME);
    } else {
      localStorage.removeItem("fqc_admin_token");
      localStorage.removeItem("fqc_admin_role");
      localStorage.removeItem("fqc_admin_nome");
      localStorage.removeItem("fqc_admin_access");
    }
  } catch {}
}
export function getToken() { return TOKEN; }
export function getRole() { return TOKEN ? ROLE : "admin"; }
export function getNome() { return NOME; }
export function isInstrutora() { return getRole() === "instrutora"; }
export function getSession() { return SESSION; }
export function setSession(session) {
  if (session) { const { token, ok, ...identity } = session; session = identity; }
  const changed = JSON.stringify(SESSION) !== JSON.stringify(session);
  SESSION = session;
  const modules = ["dashboard", "agenda", "alunos", "funil", "whatsapp", "financeiro", "relatorios", "campanhas", "depoimentos", "configuracoes"];
  document.documentElement.setAttribute("data-fqc-denied", modules.flatMap(m => [1, 2].filter(level => !canAccess(m, level)).map(level => `${m}:${level}`)).join(" "));
  if (session) { ROLE = session.role; NOME = session.nome || session.username; }
  try {
    localStorage.setItem("fqc_admin_access", JSON.stringify(session));
    localStorage.setItem("fqc_admin_role", ROLE);
    localStorage.setItem("fqc_admin_nome", NOME);
  } catch {}
  if (changed) window.dispatchEvent(new Event("fqc-access"));
}
export function canAccess(module, level = 1) {
  return !!TOKEN && (SESSION?.role === "admin" || (SESSION?.permissions?.[module] || 0) >= level);
}

async function req(method, url, body, { raw = false, signal, publico = false } = {}) {
  const upload = body instanceof FormData;
  const headers = upload ? {} : { "Content-Type": "application/json" };
  const portalRequest = url.startsWith("/api/portal/");
  const studentRequest = portalRequest || url.startsWith("/api/auth/");
  const sentPortalToken = PORTAL_TOKEN;
  if (TOKEN && !studentRequest && !publico) headers.Authorization = `Bearer ${TOKEN}`;
  if (PORTAL_TOKEN && studentRequest) headers["X-Portal-Token"] = PORTAL_TOKEN;
  const res = await fetch(url, {
    method,
    headers,
    // sem cache: depois de cancelar/marcar uma aula, a tela precisa ler o estado
    // novo do servidor, nunca uma resposta guardada pelo navegador
    cache: "no-store",
    signal,
    body: upload ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = "Erro na requisição";
    let corpo = null;
    try { corpo = await res.json(); msg = corpo.error || msg; } catch {}
    if (res.status === 400 && corpo?.code === "AUDIT_REASON_REQUIRED") {
      const { promptModal, toast } = await import("./toast.jsx");
      let motivo;
      do {
        motivo = await promptModal({
          title: "Motivo da alteração",
          message: "Explique o motivo. Ele ficará no histórico junto com seu usuário e a data da alteração.",
          label: "Motivo", placeholder: "Ex.: novo prazo combinado com a aluna",
          required: true, minLength: 3, maxLength: 500, confirmLabel: "Salvar alteração",
        });
        if (motivo === null) throw new Error("Alteração cancelada. Nenhum dado foi salvo nesta solicitação.");
        if (motivo.trim().length < 3 || motivo.trim().length > 500) toast("Informe um motivo de 3 a 500 caracteres.", "error");
      } while (motivo.trim().length < 3 || motivo.trim().length > 500);
      return req(method, url, { ...body, motivo: motivo.trim() }, { raw, signal });
    }
    const err = new Error(msg);
    if (res.status === 401 && portalRequest && sentPortalToken && sentPortalToken === PORTAL_TOKEN) {
      PORTAL_TOKEN = null;
      PORTAL_GENERATION++;
      window.dispatchEvent(new Event("fqc-portal-expired"));
    }
    if (res.status === 401 && TOKEN && !studentRequest && !publico && !url.startsWith("/api/admin/login")) {
      setToken(null);
      window.dispatchEvent(new Event("fqc-access"));
    }
    err.status = res.status;
    err.data = corpo; // ex.: o funil devolve o `leadId` de quem já está lá
    throw err;
  }
  return raw ? res : res.status === 204 ? null : res.json();
}

async function portalLogin(path, body) {
  const generation = ++PORTAL_GENERATION;
  const result = await req("POST", path, body);
  if (generation !== PORTAL_GENERATION) throw new Error("Acesso cancelado. Entre novamente.");
  PORTAL_TOKEN = result.portalToken;
  return result;
}

export const api = {
  pwa: { push: (method, url, data) => req(method, url, data) },
  operacao: (method, url, data, options) => req(method, url, data, options),
  getState: () => req("GET", "/api/state"),
  getDataAudit: (clientId, before, filters = {}) => {
    const query = new URLSearchParams();
    if (before) query.set("before", before);
    if (filters.search) query.set("search", filters.search);
    if (filters.entity) query.set("entity", filters.entity);
    return req("GET", `${clientId ? `/api/clients/${clientId}/audit` : "/api/data-audit"}${query.size ? `?${query}` : ""}`);
  },

  createSlot: (data) => req("POST", "/api/slots", data),
  // `lote` (padrão do painel): a alteração alcança as ocorrências futuras
  // equivalentes da turma — mesma unidade, hora e dia da semana. Sem ele, muda
  // só esta aula. Mudança de data nunca vai em lote (o backend recusa).
  updateSlotCapacity: (id, capacity, lote) => req("PATCH", `/api/slots/${id}${lote ? "?match=1" : ""}`, { capacity }),
  updateSlot: (id, data, lote) => req("PATCH", `/api/slots/${id}${lote ? "?match=1" : ""}`, data),
  // repete a turma inteira (horário + alunas) nas próximas `weeks` semanas
  replicateSlot: (id, weeks, alunas = true) => req("POST", `/api/slots/${id}/replicate`, { weeks, alunas }),
  replicateAgenda: (data) => req("POST", "/api/agenda/replicate", data),
  // mode: falsy = só este · "series" = mesmos da série · "match" = todos os
  // futuros equivalentes (mesma unidade/hora/dia da semana), pega-tudo
  deleteSlot: (id, mode) => req("DELETE", `/api/slots/${id}${mode === "match" ? "?match=1" : mode ? "?series=1" : ""}`),
  deleteDay: (data) => req("POST", "/api/slots/delete-day", data),
  // Só a ADMIN, só esta aula: tira todas as alunas (com crédito) e tranca a turma
  liberarTurma: (id, motivo) => req("POST", `/api/slots/${id}/liberar-turma`, { motivo }),
  desbloquearTurma: (id) => req("POST", `/api/slots/${id}/desbloquear`),

  createBooking: (data) => req("POST", "/api/bookings", data),
  updateBooking: (id, data) => req("PATCH", `/api/bookings/${id}`, data),
  deleteBooking: (id, series) => req("DELETE", `/api/bookings/${id}${series ? "?series=1" : ""}`),
  payBooking: (id, data) => req("POST", `/api/bookings/${id}/pay`, data),
  createInvoice: (id, data) => req("POST", `/api/bookings/${id}/invoice`, data),

  createClient: (data) => req("POST", "/api/clients", data),
  updateClient: (id, data) => req("PATCH", `/api/clients/${id}`, data),
  deleteClient: (id) => req("DELETE", `/api/clients/${id}`),
  reativarClient: (id) => req("POST", `/api/clients/${id}/reativar`),
  baixarLead: (id, data = {}) => req("POST", `/api/clients/${id}/baixa-lead`, data),
  // valor da campanha na baixa (ex.: PACOTEVERAO pago por fora), antes de confirmar
  baixarLeadPrevia: (id, data = {}) => req("POST", `/api/clients/${id}/baixa-lead/previa`, data),
  undo: () => req("POST", "/api/undo"),
  getUndoStatus: () => req("GET", "/api/undo/status"),

  // mensalidades (mensalistas)
  batchBook: (clientId, data) => req("POST", `/api/clients/${clientId}/batch-book`, data),
  // Tira o aluno de várias aulas futuras da mesma turma. `credito: true` libera
  // a vaga como no portal (gera reposição onde couber); false apaga a aula.
  batchUnbook: (clientId, data) => req("POST", `/api/clients/${clientId}/batch-unbook`, data),
  // Linha do tempo da ficha (o que a aluna fez, o que o sistema fez e por quê)
  getHistorico: (clientId, desde) => req("GET", `/api/clients/${clientId}/historico${desde ? `?desde=${desde}` : ""}`),
  getMakeup: (clientId, horarios = false) => req("GET", `/api/clients/${clientId}/makeup${horarios ? `?horarios=${horarios === "excecao" ? "excecao" : "1"}` : ""}`),
  getMakeupAtLimit: () => req("GET", "/api/makeup/limite"),
  makeupBook: (clientId, slotId, motivo) => req("POST", `/api/clients/${clientId}/makeup-book`, { slotId, ...(motivo !== undefined && { excecao: true, motivo }) }),
  // `forcar` = a Inêz viu o aviso ("sábado não faz parte do plano dela") e
  // decidiu marcar assim mesmo. O portal da aluna nunca manda esse campo.
  extraBook: (clientId, slotId, forcar) => req("POST", `/api/clients/${clientId}/extra-book`, { slotId, forcar: !!forcar }),
  // Aula de presente (fora de toda conta): dar na ficha, recolher a não usada
  // e marcar o horário pela aluna. Ela também marca sozinha pelo portal.
  presentes: {
    dar: (clientId, quantidade, motivo) => req("POST", `/api/clients/${clientId}/presentes`, { quantidade, motivo: motivo || "" }),
    recolher: (id) => req("POST", `/api/presentes/${id}/cancelar`, {}),
    marcar: (clientId, slotId, forcar) => req("POST", `/api/clients/${clientId}/presente-book`, { slotId, forcar: !!forcar }),
  },
  // Madrinha de turma: 1 aula de presente por mês, dada pelo sistema
  madrinhas: {
    list: () => req("GET", "/api/madrinhas"),
    criar: (data) => req("POST", "/api/madrinhas", data),
    editar: (id, data) => req("PATCH", `/api/madrinhas/${id}`, data),
    encerrar: (id) => req("POST", `/api/madrinhas/${id}/encerrar`, {}),
    presentear: (id) => req("POST", `/api/madrinhas/${id}/presentear`, {}),
  },
  enroll: (clientId, data) => req("POST", `/api/clients/${clientId}/enroll`, data),
  // aluna nova / da avulsa: reserva de matrícula com cobrança (taxa + 1ª mensalidade)
  abrirMatricula: (clientId, data) => req("POST", `/api/clients/${clientId}/matricula`, data),
  refundMatricula: (clientId) => req("POST", `/api/clients/${clientId}/matricula/refund`, {}),
  releaseBooking: (id, reason) => req("POST", `/api/bookings/${id}/release`, { reason: reason || "" }),
  gerarMensalidade: (clientId, competencia) => req("POST", `/api/clients/${clientId}/invoice`, competencia ? { competencia } : {}),
  gerarMensalidadesMes: () => req("POST", "/api/invoices/gerar-mes"),
  // Baixa manual: marca paga E suprime o Pix da mensalidade seguinte (a aluna
  // acerta por fora). `manual: false` só para conciliação, sem essa consequência.
  payInvoice: (id, opts = {}) => req("POST", `/api/invoices/${id}/pay`, opts),
  cancelInvoice: (id) => req("POST", `/api/invoices/${id}/cancel`),
  updateInvoice: (id, data) => req("PATCH", `/api/invoices/${id}`, data),

  /* Alterar o valor da mensalidade. `data.escopo` diz o alcance:
     recorrente (para sempre) | mes_atual | proximo_mes | competencias (meses
     escolhidos) | promocao (N meses seguidos) | limpar (volta ao recorrente). */
  alterarMensalidade: (clientId, data) => req("POST", `/api/clients/${clientId}/mensalidade-valor`, data),
  // Reemite o Pix da mensalidade (o QR some quando o valor muda)
  reemitirPix: (invoiceId) => req("POST", `/api/invoices/${invoiceId}/pix`),
  // Pix que caiu sem destino (pago em dobro, turma lotada…): tira das notificações
  resolverPixAlerta: (id) => req("POST", `/api/pix-alertas/${id}/resolver`),
  reajustePreview: (data) => req("POST", "/api/mensalidades/reajuste/preview", data),
  reajuste: (data) => req("POST", "/api/mensalidades/reajuste", data),

  addWaitlist: (slotId, data) => req("POST", `/api/slots/${slotId}/waitlist`, data),
  removeWaitlist: (id) => req("DELETE", `/api/waitlist/${id}`),
  promoteWaitlist: (id) => req("POST", `/api/waitlist/${id}/promote`),

  updateSettings: (data) => req("PUT", "/api/settings", data),

  /* Disparo em massa no WhatsApp. `opcoes` sincroniza com a Meta — templates
     (aprovados E os que ainda esperam aprovação) e a janela de 24h de cada
     aluna; `enviar` devolve o id e o envio segue no servidor; `status`
     acompanha envio e entrega, e continua valendo depois de recarregar a tela
     porque o disparo fica gravado. */
  disparo: {
    // `sync` fura o cache de 5 min e pergunta na hora para a Meta (botão da tela)
    opcoes: (sync) => req("GET", `/api/wa/disparo/opcoes${sync ? "?sync=1" : ""}`),
    enviar: (data) => req("POST", "/api/wa/disparo", data),
    status: (id) => req("GET", `/api/wa/disparo/${encodeURIComponent(id)}`),
    historico: () => req("GET", "/api/wa/disparos"),
    // gasto real na Meta (por dia/categoria) + estimativa por disparo; datas 'YYYY-MM-DD'
    gasto: (de, ate) => req("GET", `/api/wa/gasto?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`),
    /* Template novo, escrito no painel. `conferirTemplate` só confere as regras
       da Meta (nada é gravado — a tela chama enquanto a Inêz digita);
       `criarTemplate` confere de novo e submete para aprovação. */
    conferirTemplate: (data) => req("POST", "/api/wa/templates/conferir", data),
    criarTemplate: (data) => req("POST", "/api/wa/templates", data),
    /* Imagem/vídeo/PDF do cabeçalho do template: fica guardado no servidor e
       volta { id, nome, mime, tipo } — o id vai na criação e no disparo. */
    subirMidia: async (file) => {
      const fd = new FormData();
      fd.append("arquivo", file);
      const res = await fetch("/api/wa/midia", { method: "POST", body: fd, headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {} });
      if (!res.ok) { let msg = "Não consegui enviar o arquivo."; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
      return res.json();
    },
    // endereço local (blob:) do arquivo guardado, para a prévia — a rota pede login
    midiaUrl: async (id) => {
      const res = await req("GET", `/api/wa/midia/${id}`, undefined, { raw: true });
      return URL.createObjectURL(await res.blob());
    },
  },

  /* Feriados: em feriado a escola não abre. `list` traz o calendário já
     resolvido (nacionais + o que a Inêz cadastrou) e só as datas manuais, que
     são as editáveis. `save` devolve as aulas já marcadas naquele dia — quem
     decide cancelar é a Inêz, por `cancelarAulas`. */
  feriados: {
    list: () => req("GET", "/api/feriados"),
    save: (data) => req("POST", "/api/feriados", data),
    /* `fim` e `unit` são opcionais: com `fim` vale o período inteiro (recesso
       de fim de ano); `unit` '' é a linha geral, de todas as unidades. */
    remove: (date, { unit, fim } = {}) => {
      const q = new URLSearchParams();
      if (unit !== undefined) q.set("unit", unit || "");
      if (fim) q.set("fim", fim);
      return req("DELETE", `/api/feriados/${date}${q.toString() ? `?${q}` : ""}`);
    },
    aulas: (date, { unit, fim } = {}) => {
      const q = new URLSearchParams();
      if (unit) q.set("unit", unit);
      if (fim) q.set("fim", fim);
      return req("GET", `/api/feriados/${date}/aulas${q.toString() ? `?${q}` : ""}`);
    },
    cancelarAulas: (date, unit, fim) => req("POST", `/api/feriados/${date}/cancelar-aulas`, { unit, fim }),
    dia: (date, unit) => req("GET", `/api/feriados-dia?date=${encodeURIComponent(date)}&unit=${encodeURIComponent(unit)}`),
    definirAulas: (date, unit, hasClasses) => req("POST", "/api/feriados-dia", { date, unit, hasClasses }),
  },

  /* Campanhas com código (voucher). `validar` é a prévia pública da tela de
     matrícula — só confere, não ocupa vaga na campanha. Quem ocupa é a criação
     da reserva, com `voucher` no corpo de createBooking. */
  // Funil de leads: do primeiro contato até a matrícula
  funil: {
    list: () => req("GET", "/api/funil"),
    get: (id) => req("GET", `/api/funil/${id}`),
    create: (data) => req("POST", "/api/funil", data),
    update: (id, data) => req("PATCH", `/api/funil/${id}`, data),
    evento: (id, data) => req("POST", `/api/funil/${id}/eventos`, data),
    perder: (id, motivo, texto) => req("POST", `/api/funil/${id}/perder`, { motivo, texto }),
    reabrir: (id) => req("POST", `/api/funil/${id}/reabrir`, {}),
    // onde as visitas ao /agendar param, no período (contagem anônima)
    site: (de, ate) => req("GET", `/api/funil/site?de=${de}&ate=${ate}`),
  },

  // /agendar (público): o passo a que a visita chegou, e o nome + WhatsApp do passo "Seus dados"
  agendar: {
    passo: (data) => req("POST", "/api/agendar/passo", data),
    contato: (data) => req("POST", "/api/agendar/contato", data),
    /* Sempre como visitante, mesmo num navegador logado no painel: com o login
       junto, o servidor trataria a reserva e a consulta do Pix como operação da
       escola. `chave` vem na criação e prova que a reserva é de quem está na tela. */
    reservar: (data) => req("POST", "/api/bookings", data, { publico: true }),
    gerarPix: (id, data) => req("POST", `/api/bookings/${id}/invoice`, data, { publico: true }),
    conferirPix: (id, chave) => req("POST", `/api/bookings/${id}/pay`, { chave }, { publico: true }),
    cancelar: (id, chave) => req("POST", `/api/bookings/${id}/cancel-pending`, { chave }, { publico: true }),
  },

  vouchers: {
    list: () => req("GET", "/api/vouchers"),
    create: (data) => req("POST", "/api/vouchers", data),
    update: (id, data) => req("PATCH", `/api/vouchers/${id}`, data),
    remove: (id) => req("DELETE", `/api/vouchers/${id}`),
    usos: (id) => req("GET", `/api/vouchers/${id}/usos`),
    cancelarUso: (usoId) => req("POST", `/api/vouchers/usos/${usoId}/cancelar`),
    premio: (usoId, entregue) => req("POST", `/api/vouchers/usos/${usoId}/premio`, { entregue }),
    // aula avulsa de presente: para uma aluna da campanha, ou para todas de uma vez
    darAula: (usoId, quantidade = 1) => req("POST", `/api/vouchers/usos/${usoId}/aula`, { quantidade }),
    darAulaTodas: (voucherId, quantidade = 1) => req("POST", `/api/vouchers/${voucherId}/aula-todas`, { quantidade }),
    // a escola aplica o código na mensalidade da aluna (ela mandou pelo WhatsApp)
    // pagoPorFora: { data, forma } — pacote pago por fora, a mensalidade dele nasce quitada
    aplicarNaAluna: (clientId, codigo, pagoPorFora = null) => req("POST", `/api/clients/${clientId}/voucher`, { codigo, pagoPorFora }),
    previaNaAluna: (clientId, codigo, pagoPorFora = null) => req("POST", `/api/clients/${clientId}/voucher/previa`, { codigo, pagoPorFora }),
    validar: (data) => req("POST", "/api/vouchers/validar", data),
  },

  // Financeiro › Vendas: o que entrou no período, linha a linha (a tela soma por unidade)
  relatorioVendas: (de, ate) => req("GET", `/api/relatorios/vendas?de=${de}&ate=${ate}`),
  relatorioCampanhas: (de, ate) => req("GET", `/api/relatorios/campanhas?de=${de}&ate=${ate}`),
  // a planilha é montada no servidor (aba de resumo + aba com cada uso)
  relatorioCampanhasExcel: async (de, ate) => {
    const res = await req("GET", `/api/relatorios/campanhas/excel?de=${de}&ate=${ate}`, undefined, { raw: true });
    const blob = await res.blob();
    if (!blob.size) throw new Error("O servidor não retornou a planilha. Tente novamente.");
    return { blob, nome: `fios-relatorio-campanhas-${de}-a-${ate}.xlsx` };
  },

  // Relatório geral: alunos ativos, ex-alunos e leads em todas as etapas (dados e extração Excel)
  relatorioAlunosLeads: () => req("GET", "/api/relatorios/alunos-leads"),
  prepararAlunosLeadsExcel: async (signal) => {
    const res = await req("GET", "/api/relatorios/alunos-leads/excel", undefined, { raw: true, signal });
    const blob = await res.blob();
    if (!blob.size || blob.type !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
      throw new Error("O servidor não retornou uma planilha válida. Tente novamente.");
    }
    const nome = res.headers.get("Content-Disposition")?.match(/filename="(fios-relatorio-alunos-e-leads-\d{4}-\d{2}-\d{2}\.xlsx)"/i)?.[1];
    return { blob, nome: nome || "fios-relatorio-alunos-e-leads.xlsx" };
  },

  availableSlots: (unit) => req("GET", `/api/slots/available${unit ? `?unit=${encodeURIComponent(unit)}` : ""}`),

  resetPin: (clientId) => req("DELETE", `/api/clients/${clientId}/pin`),

  testimonials: {
    list:   ()         => req("GET",   "/api/testimonials"),
    create: (data)     => req("POST",  "/api/testimonials", data),
    update: (id, data) => req("PATCH", `/api/testimonials/${id}`, data),
    remove: (id)       => req("DELETE",`/api/testimonials/${id}`),
    uploadPhoto: async (id, file) => {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await fetch(`/api/testimonials/${id}/photo`, { method: "POST", body: fd, headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {} });
      if (!res.ok) { let msg = "Erro"; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
      return res.json();
    },
  },

  auth: {
    entrarComChave: dados => portalLogin("/api/auth/chaves/aluna/entrar", dados),
    check:  (cpf, unit) => req("POST", "/api/auth/check", { cpf, unit }),
    setPin: (cpf, pin, unit) => portalLogin("/api/auth/set-pin", { cpf, pin, unit }),
    login:  (cpf, pin, unit) => portalLogin("/api/auth/login", { cpf, pin, unit }),
    logout: () => { const pending = req("POST", "/api/auth/logout"); PORTAL_TOKEN = null; PORTAL_GENERATION++; return pending; },
  },

  // Login do painel administrativo
  admin: {
    exists:  ()                   => req("GET",  "/api/admin/exists"),
    setup:   (username, password) => req("POST", "/api/admin/setup", { username, password }),
    register:(username, password) => req("POST", "/api/admin/register", { username, password }),
    login:   (username, password) => req("POST", "/api/admin/login", { username, password }),
    logout:  ()                   => req("POST", "/api/admin/logout"),
    users:   ()                   => req("GET",  "/api/admin/users"),
    me: () => req("GET", "/api/admin/me"),
    addUser: (data) => req("POST", "/api/admin/users", data),
    updateUser: (id, data) => req("PATCH", `/api/admin/users/${id}`, data),
    revoke: (id) => req("POST", `/api/admin/users/${id}/revoke`),
    catalog: () => req("GET", "/api/admin/access-catalog"),
    profiles: () => req("GET", "/api/admin/profiles"),
    createProfile: (data) => req("POST", "/api/admin/profiles", data),
    updateProfile: (id, data) => req("PATCH", `/api/admin/profiles/${id}`, data),
    deleteProfile: (id) => req("DELETE", `/api/admin/profiles/${id}`),
    audit: () => req("GET", "/api/admin/access-audit"),
  },

  portal: {
    get: (phone) => req("GET", `/api/portal/${encodeURIComponent(phone)}`),
    book: (phone, slotId, name, modo, reservaAnteriorId) => req("POST", `/api/portal/${encodeURIComponent(phone)}/book`, {
      slotId, name, reposicao: modo === "repor", extra: modo === "extra", presente: modo === "presente", reservaAnteriorId,
    }),
    enroll: (phone, data) => req("POST", `/api/portal/${encodeURIComponent(phone)}/enroll`, data),
    // Aula extra: ela compra primeiro (Pix) e só escolhe o horário depois que cai
    extraCheckout: (phone) => req("POST", `/api/portal/${encodeURIComponent(phone)}/extra/checkout`, {}),
    extraStatus: (phone) => req("GET", `/api/portal/${encodeURIComponent(phone)}/extra/status`),
    extraCancelar: (phone) => req("POST", `/api/portal/${encodeURIComponent(phone)}/extra/cancelar`, {}),
    cancel: (phone, bookingId) => req("POST", `/api/portal/${encodeURIComponent(phone)}/cancel/${bookingId}`),
    liberarPrevia: (phone, bookingId) => req("GET", `/api/portal/${encodeURIComponent(phone)}/liberar-previa/${bookingId}`),
    absence: (phone, bookingId, reason) => req("POST", `/api/portal/${encodeURIComponent(phone)}/absence/${bookingId}`, { reason }),
    // Pix da mensalidade: devolve o código atual ou reemite, se já tinha vencido
    invoicePix: (phone, invoiceId) => req("POST", `/api/portal/${encodeURIComponent(phone)}/invoice/${invoiceId}/pix`),
    // Consultar na API Pix do Sicredi se a reserva ou a mensalidade foi paga
    checkBookingPay: (phone, bookingId) => req("POST", `/api/portal/${encodeURIComponent(phone)}/booking/${bookingId}/check-pay`),
    checkInvoicePay: (phone, invoiceId) => req("POST", `/api/portal/${encodeURIComponent(phone)}/invoice/${invoiceId}/check-pay`),
    // código de promoção na mensalidade (aluna que já estuda)
    voucher: (phone, codigo) => req("POST", `/api/portal/${encodeURIComponent(phone)}/voucher`, { codigo }),
    // confere o código e mostra o que ele faz (o valor do pacote), sem aplicar
    voucherPrevia: (phone, codigo) => req("POST", `/api/portal/${encodeURIComponent(phone)}/voucher/previa`, { codigo }),
  },
};
