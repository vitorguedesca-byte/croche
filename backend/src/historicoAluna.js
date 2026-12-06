/* ===================== LINHA DO TEMPO DA ALUNA (Vitor, 06/12/2026) =====================
   A Inêz abre a ficha e lê, em ordem, o que a aluna fez, o que a escola fez e
   o que o sistema fez — e POR QUÊ. Nasceu do caso da Marise: "cancelei dentro
   das regras e não consigo marcar a reposição". A resposta estava no banco (o
   crédito venceu em 30/11 sem uso), mas só quem roda consulta no servidor via.

   Duas partes:
   1. `criarRegistroEventos` grava em AlunaEvento o que não fica em lugar
      nenhum: tentativa recusada e o texto que ela leu, aula liberada com o
      resultado do crédito, login com PIN errado. Nunca derruba a ação.
   2. `montarHistorico` junta isso com o que já mora nas tabelas de sempre
      (aulas, créditos, presentes, mensalidades, WhatsApp, auditoria) e devolve
      uma lista de eventos prontos para a tela, mais um resumo "como está agora".

   Regra de leitura: o que a tabela não guarda, a tela não inventa. Aula
   liberada antes deste registro não tem a hora do aviso — o evento diz isso em
   vez de chutar uma data. */
import { auditIdentity } from "./dataAudit.js";
import { bookingWhere } from "./portalBookingScope.js";
import { hhmm, PGTO_PLANO, PGTO_REPOSICAO, PGTO_EXTRA, PGTO_PRESENTE } from "./regrasAula.js";

const corta = (s, n) => (s == null || s === "" ? null : String(s).slice(0, n));
const diaBR = (d) => {
  const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(d || "");
};
const diaBRAno = (d) => {
  const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : String(d || "");
};
const aula = (date, time) => `${diaBR(date)}${hhmm(time) ? ` · ${hhmm(time)}` : ""}`;
// DateTime do banco → 'YYYY-MM-DDTHH:MM' no relógio de Brasília
const brt = (d) => new Date(d).toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 16).replace(" ", "T");
const somarDias = (iso, n) => {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * 86400000).toISOString().slice(0, 10);
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesExtenso = (comp) => {
  const [y, m] = String(comp || "").split("-").map(Number);
  return m ? `${MESES[m - 1]}/${String(y).slice(2)}` : comp;
};
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaSemana = (iso) => DIAS[new Date(`${iso}T00:00Z`).getUTCDay()];
const dinheiro = (cents) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const digitos = (s) => String(s || "").replace(/\D/g, "");

/* ---------------------------------------------------------------------------
   1. REGISTRO
   --------------------------------------------------------------------------- */
export function criarRegistroEventos(prisma) {
  async function registrar(clientId, ev) {
    if (!clientId || !ev?.titulo) return;
    try {
      const who = auditIdentity();
      const origem = ev.origem || who.source || "sistema";
      await prisma.alunaEvento.create({
        data: {
          clientId,
          origem: corta(origem, 20),
          quem: corta(ev.quem !== undefined ? ev.quem : origem === "painel" ? who.actorName || who.actor : null, 120),
          tipo: corta(ev.tipo || "acao", 40),
          ok: ev.ok !== false,
          titulo: corta(ev.titulo, 300),
          motivo: corta(ev.motivo, 600),
          bookingId: Number.isSafeInteger(ev.bookingId) ? ev.bookingId : null,
          refDate: corta(ev.refDate, 10),
          refTime: ev.refTime ? corta(hhmm(ev.refTime), 5) : null,
        },
      });
    } catch (e) {
      console.error(`[linha do tempo] não registrou "${ev.tipo}" da ficha ${clientId}: ${e.message}`);
    }
  }

  /* Ações do portal e do painel que terminam numa resposta HTTP. O sucesso de
     liberar aula não passa por aqui: liberarAula() registra sozinho, porque é
     chamado também pelo WhatsApp e pelo lote da escola. */
  const ROTAS = [
    { re: /^\/api\/portal\/[^/]+\/book$/, portal: true, acao: "book" },
    { re: /^\/api\/portal\/[^/]+\/(cancel|absence)\/(\d+)$/, portal: true, acao: "liberar", soFalha: true },
    { re: /^\/api\/portal\/[^/]+\/enroll$/, portal: true, acao: "enroll" },
    { re: /^\/api\/portal\/[^/]+\/invoice\/\d+\/pix$/, portal: true, acao: "pix", soFalha: true },
    { re: /^\/api\/portal\/[^/]+\/extra\/checkout$/, portal: true, acao: "extra_checkout" },
    { re: /^\/api\/portal\/[^/]+\/extra\/cancelar$/, portal: true, acao: "extra_cancelar" },
    { re: /^\/api\/portal\/[^/]+\/voucher$/, portal: true, acao: "voucher" },
    { re: /^\/api\/clients\/(\d+)\/makeup-book$/, acao: "painel_reposicao" },
    { re: /^\/api\/clients\/(\d+)\/extra-book$/, acao: "painel_extra" },
    { re: /^\/api\/clients\/(\d+)\/presente-book$/, acao: "painel_presente" },
    { re: /^\/api\/clients\/(\d+)\/batch-book$/, acao: "painel_lote" },
    { re: /^\/api\/clients\/(\d+)\/batch-unbook$/, acao: "painel_tirar_lote" },
  ];

  async function refDoSlot(slotId) {
    const id = Number(slotId);
    if (!Number.isSafeInteger(id) || id < 1) return {};
    const s = await prisma.slot.findUnique({ where: { id }, select: { date: true, time: true } }).catch(() => null);
    return s ? { refDate: s.date, refTime: s.time } : {};
  }
  async function refDaAula(bookingId) {
    const id = Number(bookingId);
    if (!Number.isSafeInteger(id) || id < 1) return {};
    const b = await prisma.booking.findUnique({ where: { id }, select: { id: true, date: true, time: true } }).catch(() => null);
    return b ? { bookingId: b.id, refDate: b.date, refTime: b.time } : {};
  }

  async function registrarRota(rota, m, req, status, body) {
    const ok = status < 400;
    if (rota.soFalha && ok) return;
    // 401/403 de sessão vencida não é ação da aluna — é o portal pedindo login de novo.
    if (status === 401) return;
    const clientId = rota.portal ? req.portalClient?.id : Number(m[1]);
    if (!clientId) return;
    const erro = typeof body?.error === "string" ? body.error : null;
    const corpo = req.body || {};
    const bkId = body?.id ?? body?.booking?.id;
    const p = (txt) => (ok ? txt : `Tentou ${txt.charAt(0).toLowerCase()}${txt.slice(1)}`);

    switch (rota.acao) {
      case "book": {
        const ref = await refDoSlot(corpo.slotId);
        const quando = ref.refDate ? ` para ${aula(ref.refDate, ref.refTime)}` : "";
        const [tipo, nome] = corpo.reposicao ? ["reposicao", "Marcar reposição"]
          : corpo.extra ? ["aula_extra", "Marcar aula extra"]
          : corpo.presente ? ["presente", "Marcar aula de presente"]
          : ["aula", "Marcar aula"];
        const titulo = ok ? `${nome.replace("Marcar", "Marcou")}${quando}` : `Tentou ${nome.toLowerCase()}${quando}`;
        return registrar(clientId, { tipo, ok, titulo, motivo: erro, bookingId: ok ? bkId : undefined, ...ref });
      }
      case "liberar": {
        const ref = await refDaAula(m[2]);
        return registrar(clientId, {
          tipo: "liberar", ok: false,
          titulo: `Tentou liberar a aula${ref.refDate ? ` de ${aula(ref.refDate, ref.refTime)}` : ""}`,
          motivo: erro, ...ref, bookingId: undefined,
        });
      }
      case "enroll":
        return registrar(clientId, { tipo: "matricula", ok, titulo: p("Fez a matrícula pelo portal"), motivo: erro });
      case "pix":
        return registrar(clientId, { tipo: "pix", ok, titulo: "Tentou gerar o Pix da mensalidade", motivo: erro });
      case "extra_checkout":
        return registrar(clientId, { tipo: "aula_extra", ok, titulo: p("Começou a compra de uma aula extra"), motivo: erro });
      case "extra_cancelar":
        return registrar(clientId, { tipo: "aula_extra", ok, titulo: p("Desistiu da compra da aula extra"), motivo: erro });
      case "voucher":
        return registrar(clientId, {
          tipo: "voucher", ok,
          titulo: ok ? `Usou o código de promoção${corpo.codigo ? ` ${String(corpo.codigo).toUpperCase()}` : ""}` : `Tentou usar o código${corpo.codigo ? ` ${String(corpo.codigo).toUpperCase()}` : ""}`,
          motivo: erro,
        });
      case "painel_reposicao":
      case "painel_extra":
      case "painel_presente": {
        const ref = await refDoSlot(corpo.slotId);
        const nome = { painel_reposicao: "reposição", painel_extra: "aula extra", painel_presente: "aula de presente" }[rota.acao];
        const quando = ref.refDate ? ` para ${aula(ref.refDate, ref.refTime)}` : "";
        const motivo = [corpo.excecao ? "Exceção autorizada ao limite do mês" : null, corpo.motivo, erro].filter(Boolean).join(" — ");
        return registrar(clientId, {
          tipo: rota.acao.replace("painel_", ""), ok,
          titulo: ok ? `Marcou ${nome}${quando}` : `Tentou marcar ${nome}${quando}`,
          motivo: motivo || null, bookingId: ok ? bkId : undefined, ...ref,
        });
      }
      case "painel_lote":
        return registrar(clientId, { tipo: "lote", ok, titulo: ok ? "Agendou aulas em lote" : "Tentou agendar aulas em lote", motivo: erro });
      case "painel_tirar_lote":
        return registrar(clientId, { tipo: "lote", ok, titulo: ok ? "Tirou aulas em lote" : "Tentou tirar aulas em lote", motivo: erro });
    }
  }

  // Express: entra depois da sessão do portal e do controle de acesso.
  function middleware(req, res, next) {
    if (req.method !== "POST") return next();
    const path = req.path.replace(/\/+$/, "");
    const rota = ROTAS.find((r) => r.re.test(path));
    if (!rota) return next();
    if (!rota.portal && !req.admin) return next();
    const m = path.match(rota.re);
    let corpo;
    const json = res.json.bind(res);
    res.json = (body) => { corpo = body; return json(body); };
    res.on("finish", () => {
      // depois da resposta: a aluna não espera pelo registro
      registrarRota(rota, m, req, res.statusCode, corpo).catch((e) =>
        console.error(`[linha do tempo] ${path}: ${e.message}`));
    });
    next();
  }

  return { registrar, middleware };
}

/* ---------------------------------------------------------------------------
   2. LEITURA
   --------------------------------------------------------------------------- */
const AVISO_WA = {
  lembrete_mensalidade: "Lembrete de mensalidade a vencer",
  mensalidade_a_vencer: "Lembrete de mensalidade a vencer",
  cobranca_mensalidade_1: "Cobrança de mensalidade em atraso (1º aviso)",
  cobranca_mensalidade_2: "Cobrança de mensalidade em atraso (2º aviso)",
  mensalidade_em_atraso: "Cobrança de mensalidade em atraso",
  pagamento_confirmado: "Confirmação de pagamento",
  pagamento: "Confirmação de pagamento",
  aniversario: "Mensagem de aniversário",
  matricula: "Mensagem de matrícula",
  material: "Lista de material",
  material_primeira_aula: "Lista de material da 1ª aula",
  pix: "Pix",
  livre: "Mensagem da escola",
  lembrete_aula: "Lembrete da aula de amanhã",
};
const nomeAviso = (k) => {
  if (String(k).startsWith("disparo:")) return `Campanha "${String(k).slice(8).replace(/_/g, " ")}"`;
  return AVISO_WA[k] || String(k || "mensagem").replace(/_/g, " ");
};
const STATUS_WA = { enviado: "enviada", entregue: "entregue", lido: "lida", erro: "não chegou", falhou: "não chegou", failed: "não chegou" };

const ORIGEM_QUEM = { portal: "aluna", site: "aluna", painel: "escola", whatsapp: "whatsapp", sicredi: "sistema", sistema: "sistema" };

const CAMPOS_CLIENTE = {
  name: "Nome", unit: "Unidade", plan: "Plano", status: "Situação", weeklyFreq: "Aulas por semana",
  mensalistaTipo: "Tipo do plano", monthlyValue: "Valor individual", billingDay: "Dia de vencimento",
  matriculaStatus: "Matrícula",
};
const VALORES = { ativo: "ativa", cancelado: "cancelada", lead: "lead", mensalista: "mensalista", avulso: "avulsa", fixo: "fixo", escala: "escala" };

export async function montarHistorico({
  prisma, client, resumo, verValores, travaAtraso, feriadoNoDia = () => "", hoje, agora, desde,
}) {
  const where = bookingWhere(client);
  const fone8 = digitos(client.phone).slice(-8);
  const desdeDT = new Date(`${desde}T00:00:00-03:00`);

  const [bookings, creditos, presentes, extras, invoices, registros, enviadas, recebidas, auditoria] = await Promise.all([
    prisma.booking.findMany({
      where,
      select: { id: true, date: true, time: true, unit: true, status: true, attendance: true, absenceReason: true, creditoMotivo: true, liberada: true, paymentMethod: true, seriesId: true, paid: true, createdAt: true },
    }),
    prisma.makeupCredit.findMany({ where: { clientId: client.id } }),
    prisma.aulaPresente.findMany({ where: { clientId: client.id } }),
    prisma.extraPass.findMany({ where: { clientId: client.id, status: { in: ["pago", "usado"] } } }),
    prisma.invoice.findMany({ where: { clientId: client.id } }),
    prisma.alunaEvento.findMany({ where: { clientId: client.id }, orderBy: { id: "desc" }, take: 2000 }),
    fone8.length === 8
      ? prisma.waMessage.findMany({ where: { phone: { endsWith: fone8 }, sentAt: { gte: desdeDT } }, select: { kind: true, status: true, errorMsg: true, sentAt: true } })
      : [],
    prisma.waRecebida.findMany({
      where: { OR: [{ clientId: client.id }, ...(fone8.length === 8 ? [{ phone: { endsWith: fone8 } }] : [])], createdAt: { gte: desdeDT } },
      select: { tipo: true, texto: true, createdAt: true },
    }),
    prisma.dataAudit.findMany({ where: { clientId: client.id, entity: { in: ["client", "invoice", "makeupException"] } }, orderBy: { id: "asc" } }),
  ]);

  const ev = [];
  const add = (e) => ev.push(e);
  const porId = new Map(bookings.map((b) => [b.id, b]));
  const credPorOrigem = new Map(creditos.filter((c) => c.originBookingId).map((c) => [c.originBookingId, c]));
  const credPorUso = new Map(creditos.filter((c) => c.usedBookingId).map((c) => [c.usedBookingId, c]));
  const presPorUso = new Map(presentes.filter((p) => p.usedBookingId).map((p) => [p.usedBookingId, p]));
  const situacaoCred = new Map((resumo?.creditos || []).map((c) => [c.id, c.situacao]));
  // o que o registro novo já conta, a leitura das tabelas não repete
  const liberacaoRegistrada = new Set(registros.filter((r) => r.tipo === "liberar" && r.ok && r.bookingId).map((r) => r.bookingId));
  const criacaoRegistrada = new Set(registros.filter((r) => r.tipo !== "liberar" && r.ok && r.bookingId).map((r) => r.bookingId));

  /* ---- Cadastro ---- */
  const origemCad = { whatsapp: "pela conversa do WhatsApp", portal: "pelo portal", site: "pelo site" }[client.origem];
  add({
    at: brt(client.createdAt), quem: client.origem ? "aluna" : "escola", area: "cadastro", tom: "info", icone: "🪪",
    titulo: `Cadastro criado${origemCad ? ` ${origemCad}` : ""}`,
  });

  /* ---- Grade (aulas criadas juntas) ---- */
  /* Grade antiga não tem seriesId: cada aula foi gravada solta, mas todas no
     mesmo minuto. Sem esse agrupamento a tela mostrava 50 "aula marcada". */
  const series = new Map();
  for (const b of bookings) {
    if (b.paymentMethod !== PGTO_PLANO) continue;
    const chave = b.seriesId || `minuto:${brt(b.createdAt)}`;
    if (!series.has(chave)) series.set(chave, []);
    series.get(chave).push(b);
  }
  const emSerie = new Set();
  for (const lista of series.values()) {
    if (lista.length < 2) continue;
    lista.forEach((b) => emSerie.add(b.id));
    lista.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const criada = lista.reduce((min, b) => (b.createdAt < min ? b.createdAt : min), lista[0].createdAt);
    const horarios = [...new Set(lista.map((b) => `${diaSemana(b.date)} às ${hhmm(b.time)}`))].slice(0, 4).join(", ");
    add({
      at: brt(criada), quem: "agenda", area: "aulas", tom: "info", icone: "🗓️",
      titulo: `Grade montada: ${lista.length} aulas (${horarios})`,
      porque: `De ${diaBRAno(lista[0].date)} a ${diaBRAno(lista[lista.length - 1].date)} · ${lista[0].unit}`,
    });
  }

  /* ---- Aulas uma a uma ---- */
  for (const b of bookings) {
    const pm = b.paymentMethod || "";
    /* A grade contínua (gradeContinua.js) acrescenta, todo dia, a aula de daqui
       a 12 meses. Não é ação de ninguém sobre a aluna — mostrar viraria uma
       linha "aula marcada" por semana. Aula do plano gravada mais de 6 meses
       antes da data dela é essa extensão. */
    const extensaoAutomatica = pm === PGTO_PLANO && b.date > somarDias(brt(b.createdAt).slice(0, 10), 180);
    // criação de aula avulsa (não veio da grade)
    if (!emSerie.has(b.id) && !criacaoRegistrada.has(b.id) && !extensaoAutomatica) {
      let titulo, porque = null, icone = "📅", area = "aulas";
      if (pm === PGTO_REPOSICAO) {
        const c = credPorUso.get(b.id);
        titulo = `Reposição marcada para ${aula(b.date, b.time)}`;
        porque = c ? `Usou o crédito da aula de ${aula(c.originDate, c.originTime)}` : null;
        icone = "🔁"; area = "reposicao";
      } else if (pm === PGTO_EXTRA) {
        titulo = `Aula extra marcada para ${aula(b.date, b.time)}`; icone = "➕";
      } else if (pm === PGTO_PRESENTE) {
        const p = presPorUso.get(b.id);
        titulo = `Aula de presente marcada para ${aula(b.date, b.time)}`; icone = "🎁";
        porque = p?.dadoPor ? `Presente dado por ${p.dadoPor}` : null;
      } else if (pm === PGTO_PLANO) {
        titulo = `Aula do plano marcada para ${aula(b.date, b.time)}`;
      } else {
        titulo = `Aula marcada para ${aula(b.date, b.time)}`;
        porque = b.paid ? "Paga" : "Ainda sem pagamento confirmado";
      }
      add({ at: brt(b.createdAt), quem: "agenda", area, tom: "info", icone, titulo, porque });
    }

    // cancelamento / liberação
    if (b.status === "cancelada" && !liberacaoRegistrada.has(b.id)) {
      const c = credPorOrigem.get(b.id);
      const avisou = b.liberada || !!b.absenceReason;
      const feriado = feriadoNoDia(b.date, b.unit);
      const partes = [];
      if (b.absenceReason && !/^Aula desmarcada em lote/.test(b.absenceReason)) partes.push(`Motivo dela: "${b.absenceReason}"`);
      if (c?.porEscola) {
        add({
          at: brt(c.createdAt), quem: "escola", area: "reposicao", tom: "info", icone: "🚪",
          titulo: `Turma de ${aula(b.date, b.time)} fechada pela escola`,
          porque: `Ela ganhou 1 crédito garantido, válido até ${diaBRAno(c.expiresOn)}`,
        });
      } else if (c) {
        partes.push(`Gerou 1 crédito de reposição, válido até ${diaBRAno(c.expiresOn)}`);
        add({
          at: brt(c.createdAt), quem: "agenda", area: "reposicao", tom: "ok", icone: "✋",
          titulo: `Aula de ${aula(b.date, b.time)} liberada`, porque: partes.join(" · "),
        });
      } else if (avisou) {
        if (pm === PGTO_REPOSICAO) partes.push("Era aula de reposição — não se repõe a reposição");
        else if (pm === PGTO_PRESENTE) partes.push("Era aula de presente — o presente se encerra");
        else if (pm === PGTO_EXTRA) partes.push("Era aula extra — o valor não volta");
        else partes.push(b.creditoMotivo ? `Não gerou crédito: ${b.creditoMotivo}` : "Não gerou crédito de reposição");
        add({
          at: `${b.date}T${hhmm(b.time) || "00:00"}`, soData: true, quem: "agenda", area: "reposicao", tom: "aviso", icone: "✋",
          titulo: `Aula de ${aula(b.date, b.time)} liberada`,
          porque: `${partes.join(" · ")} · (o dia do aviso não ficou registrado)`,
        });
      } else {
        add({
          at: `${b.date}T${hhmm(b.time) || "00:00"}`, soData: true, quem: "escola", area: "aulas", tom: "info", icone: "🚫",
          titulo: `Aula de ${aula(b.date, b.time)} cancelada`,
          porque: feriado ? `${feriado} — feriado não gera crédito` : b.absenceReason || "Tirada da agenda pela escola",
        });
      }
    }

    // presença
    if (b.status !== "cancelada" && b.date < hoje && (b.attendance === "presente" || b.attendance === "falta")) {
      add({
        at: `${b.date}T${hhmm(b.time) || "00:00"}`, quem: "escola", area: "aulas",
        tom: b.attendance === "falta" ? "aviso" : "info", icone: b.attendance === "falta" ? "❌" : "✅",
        titulo: b.attendance === "falta" ? `Faltou na aula de ${aula(b.date, b.time)}` : `Presente na aula de ${aula(b.date, b.time)}`,
      });
    }
  }

  /* ---- Créditos sem a aula de origem / vencidos ---- */
  for (const c of creditos) {
    if (!porId.has(c.originBookingId) && !c.porEscola) {
      add({
        at: brt(c.createdAt), quem: "sistema", area: "reposicao", tom: "ok", icone: "🎟️",
        titulo: `Ganhou 1 crédito de reposição (aula de ${aula(c.originDate, c.originTime)})`,
        porque: `Válido até ${diaBRAno(c.expiresOn)}`,
      });
    }
    if (c.usedBookingId && !porId.has(c.usedBookingId)) {
      add({ at: `${c.usedAt}T12:00`, soData: true, quem: "sistema", area: "reposicao", tom: "info", icone: "🔁", titulo: `Usou o crédito da aula de ${aula(c.originDate, c.originTime)}`, porque: "A aula de reposição foi excluída depois" });
    }
    const sit = situacaoCred.get(c.id) || (c.usedBookingId ? "usado" : c.expiresOn < hoje ? "expirado" : "disponivel");
    if (sit === "expirado") {
      add({
        at: `${somarDias(c.expiresOn, 1)}T00:00`, quem: "sistema", area: "reposicao", tom: "erro", icone: "⌛",
        titulo: "Crédito de reposição venceu sem ser usado",
        porque: `Era da aula de ${aula(c.originDate, c.originTime)}. Valia até ${diaBRAno(c.expiresOn)} (último dia do mês seguinte ao da aula liberada). Nenhuma reposição foi marcada com ele.`,
      });
    }
  }

  /* ---- Presentes ---- */
  const lotesPresente = new Map();
  for (const p of presentes) {
    const k = `${brt(p.createdAt)}|${p.dadoPor || ""}`;
    lotesPresente.set(k, [...(lotesPresente.get(k) || []), p]);
  }
  for (const [k, lista] of lotesPresente) {
    const p = lista[0];
    add({
      at: k.split("|")[0], quem: "escola", quemNome: p.dadoPor || null, area: "aulas", tom: "ok", icone: "🎁",
      titulo: `Ganhou ${lista.length} aula${lista.length > 1 ? "s" : ""} de presente`,
      porque: [p.motivo, `Válida até ${diaBRAno(p.expiresOn)}`].filter(Boolean).join(" · "),
    });
  }
  for (const p of presentes) {
    if (p.status === "disponivel" && p.expiresOn < hoje)
      add({ at: `${somarDias(p.expiresOn, 1)}T00:00`, quem: "sistema", area: "aulas", tom: "aviso", icone: "⌛", titulo: "Aula de presente venceu sem ser usada", porque: `Valia até ${diaBRAno(p.expiresOn)}` });
  }

  /* ---- Aulas extras compradas ---- */
  for (const x of extras) {
    if (!x.paidAt) continue;
    add({
      at: `${x.paidAt}T12:00`, soData: true, quem: "aluna", area: "mensalidade", tom: "ok", icone: "🛒",
      titulo: x.voucherUsoId ? "Ganhou aula extra de uma campanha" : "Comprou uma aula extra",
      porque: verValores && x.amountCents ? dinheiro(x.amountCents) : null,
    });
  }

  /* ---- Mensalidades ---- */
  const auditInvoice = new Map();
  for (const a of auditoria) if (a.entity === "invoice") auditInvoice.set(a.entityId, [...(auditInvoice.get(a.entityId) || []), a]);
  for (const i of invoices) {
    const audits = auditInvoice.get(i.id) || [];
    const comp = mesExtenso(i.competencia);
    if (verValores) {
      add({
        at: brt(i.createdAt), quem: "sistema", area: "mensalidade", tom: "info", icone: "🧾",
        titulo: `Mensalidade de ${comp} gerada`, porque: `${dinheiro(i.amountCents)} · vence ${diaBRAno(i.dueDate)}`,
      });
    }
    const pagouAtrasado = i.paidAt && i.paidAt > i.dueDate;
    const emAtraso = i.status === "pendente" && i.dueDate < hoje;
    if (pagouAtrasado || emAtraso) {
      add({
        at: `${somarDias(i.dueDate, 1)}T00:00`, quem: "sistema", area: "mensalidade", tom: "aviso", icone: "⚠️",
        titulo: `Mensalidade de ${comp} venceu sem pagamento`,
        porque: travaAtraso
          ? "Enquanto estiver em atraso, a reposição fica bloqueada e aula liberada não gera crédito."
          : `Venceu em ${diaBRAno(i.dueDate)}.`,
      });
    }
    if (i.status === "pago" && i.paidAt) {
      const baixa = audits.find((a) => a.changes?.status?.after === "pago");
      const quemBaixa = baixa?.source === "painel" ? baixa.actorName || baixa.actor : null;
      add({
        at: baixa ? brt(baixa.createdAt) : `${i.paidAt}T12:00`, soData: !baixa,
        quem: i.baixaManual ? "escola" : "sistema", quemNome: quemBaixa, area: "mensalidade", tom: "ok", icone: "💚",
        titulo: `Mensalidade de ${comp} paga${pagouAtrasado ? ` (${diaBRAno(i.paidAt)}, com atraso)` : ""}`,
        porque: [
          i.baixaManual ? `Baixa manual${baixa?.reason ? `: ${baixa.reason}` : ""}` : "Pix confirmado pelo banco",
          verValores ? dinheiro(i.amountCents) : null,
          pagouAtrasado && travaAtraso ? "A reposição voltou a ficar liberada" : null,
        ].filter(Boolean).join(" · "),
      });
    }
    if (i.status === "cancelado") {
      const canc = audits.find((a) => a.changes?.status?.after === "cancelado");
      if (canc)
        add({
          at: brt(canc.createdAt), quem: ORIGEM_QUEM[canc.source] || "sistema", quemNome: canc.source === "painel" ? canc.actorName || canc.actor : null,
          area: "mensalidade", tom: "info", icone: "🧾", titulo: `Mensalidade de ${comp} cancelada`, porque: canc.reason || null,
        });
    }
  }

  /* ---- Alterações de cadastro (auditoria) ---- */
  for (const a of auditoria) {
    if (a.entity !== "client" || a.action !== "alterado") continue;
    const mudancas = Object.entries(a.changes || {})
      .filter(([k]) => CAMPOS_CLIENTE[k] && (verValores || k !== "monthlyValue"))
      .map(([k, v]) => `${CAMPOS_CLIENTE[k]}: ${VALORES[v.before] || v.before || "—"} → ${VALORES[v.after] || v.after || "—"}`);
    if (!mudancas.length) continue;
    add({
      at: brt(a.createdAt), quem: ORIGEM_QUEM[a.source] || "sistema", quemNome: a.source === "painel" ? a.actorName || a.actor : null,
      area: "cadastro", tom: "info", icone: "✏️", titulo: "Cadastro alterado",
      porque: [mudancas.join(" · "), a.reason ? `Motivo: ${a.reason}` : null].filter(Boolean).join(" — "),
    });
  }

  /* ---- WhatsApp ---- */
  for (const w of enviadas) {
    const falhou = STATUS_WA[w.status] === "não chegou";
    add({
      at: brt(w.sentAt), quem: "whatsapp", area: "whatsapp", tom: falhou ? "erro" : "info", icone: "💬",
      titulo: `WhatsApp: ${nomeAviso(w.kind)}`,
      porque: falhou ? `Não chegou${w.errorMsg ? ` — ${w.errorMsg}` : ""}` : `Mensagem ${STATUS_WA[w.status] || w.status}`,
    });
  }
  for (const r of recebidas) {
    add({
      at: brt(r.createdAt), quem: "aluna", area: "whatsapp", tom: "info", icone: "📩",
      titulo: "Mandou mensagem no WhatsApp da escola",
      porque: r.texto ? `"${String(r.texto).slice(0, 240)}"` : r.tipo !== "texto" ? `(${r.tipo})` : null,
    });
  }

  /* ---- O que foi registrado na hora (portal, painel, WhatsApp) ---- */
  for (const r of registros) {
    add({
      at: brt(r.createdAt), quem: ORIGEM_QUEM[r.origem] || "sistema", quemNome: r.quem || null,
      area: ["reposicao", "liberar"].includes(r.tipo) ? "reposicao"
        : ["login", "pin", "matricula", "voucher"].includes(r.tipo) ? "portal"
        : ["pix"].includes(r.tipo) ? "mensalidade" : "aulas",
      tom: r.ok ? (r.tipo === "liberar" && /não gerou|não gera/i.test(r.motivo || "") ? "aviso" : r.tipo === "login" ? "info" : "ok") : "erro",
      icone: !r.ok ? "⛔" : { reposicao: "🔁", liberar: "✋", login: "🔑", pin: "🔑", aula_extra: "➕", presente: "🎁", voucher: "🏷️", matricula: "📝", lote: "🗓️" }[r.tipo] || "•",
      titulo: r.titulo, porque: r.motivo || null, registrado: true,
    });
  }

  // só o passado, do mais novo para o mais antigo, dentro da janela pedida
  const ate = agora.slice(0, 16);
  const eventos = ev
    .filter((e) => e.at <= ate && e.at.slice(0, 10) >= desde)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((e, i) => ({ id: i + 1, ...e }));

  const temMaisAntigo = ev.some((e) => e.at.slice(0, 10) < desde);
  return { eventos, temMaisAntigo, agora: situacaoAgora({ client, resumo, bookings, invoices, registros, hoje, travaAtraso }) };
}

/* "Como está agora": as perguntas que a Inêz ouve no WhatsApp, respondidas
   pelo mesmo cálculo que o portal usa (resumoReposicao). */
function situacaoAgora({ client, resumo, bookings, invoices, registros, hoje, travaAtraso }) {
  const itens = [];
  const mensalista = client.plan === "mensalista" && client.status !== "cancelado";

  if (client.status === "cancelado") {
    itens.push({ k: "situacao", tom: "erro", titulo: "Inscrição cancelada", detalhe: "Não tem acesso a reposição nem a aulas do plano." });
  }

  if (mensalista && resumo) {
    const creditos = resumo.creditos || [];
    const disp = creditos.filter((c) => c.situacao === "disponivel");
    const ultimo = creditos.slice().sort((a, b) => String(b.originDate).localeCompare(String(a.originDate)))[0];
    let detalhe;
    if (!resumo.elegivel) {
      itens.push({ k: "reposicao", tom: "erro", titulo: "Não pode marcar reposição agora", detalhe: resumo.motivo });
    } else if (!disp.length) {
      if (!ultimo) detalhe = "Ela ainda não liberou nenhuma aula com direito a crédito.";
      else if (ultimo.situacao === "expirado") detalhe = `O último crédito (aula de ${aula(ultimo.originDate, ultimo.originTime)}) venceu em ${diaBRAno(ultimo.expiresOn)} sem ser usado.`;
      else if (ultimo.situacao === "usado") detalhe = `O último crédito (aula de ${aula(ultimo.originDate, ultimo.originTime)}) já foi usado${ultimo.usedAt ? ` em ${diaBRAno(ultimo.usedAt)}` : ""}.`;
      else if (ultimo.situacao === "revogado") detalhe = `O último crédito foi cancelado porque a aula de ${aula(ultimo.originDate, ultimo.originTime)} voltou para a agenda dela.`;
      itens.push({ k: "reposicao", tom: "erro", titulo: "Sem crédito de reposição — não consegue marcar", detalhe });
    } else {
      const vence = disp.map((c) => c.expiresOn).sort()[0];
      const partes = [
        `Vale${disp.length > 1 ? " o primeiro" : ""} até ${diaBRAno(vence)}.`,
        resumo.reporAPartirDe && resumo.reporAPartirDe > hoje ? `Pode repor a partir de ${diaBRAno(resumo.reporAPartirDe)}.` : null,
        resumo.regras?.semSabado ? "Só de segunda a sexta (sem sábado)." : null,
        `Reposições marcadas em ${mesExtenso(resumo.mes.competencia)}: ${resumo.mes.marcadas} de ${resumo.regras?.maxPorMes ?? 2}.`,
      ].filter(Boolean);
      const noTeto = resumo.mes.restantes === 0;
      itens.push({
        k: "reposicao", tom: noTeto ? "aviso" : "ok",
        titulo: `Tem ${disp.length} crédito${disp.length > 1 ? "s" : ""} de reposição${noTeto ? " — mas já usou o limite deste mês" : " — pode marcar"}`,
        detalhe: partes.join(" "),
      });
    }
  }

  if (client.plan === "mensalista") {
    const atrasadas = invoices.filter((i) => i.status === "pendente" && i.dueDate < hoje).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const aberta = invoices.filter((i) => i.status === "pendente" && i.dueDate >= hoje).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
    if (atrasadas.length)
      itens.push({
        k: "mensalidade", tom: "erro",
        titulo: `Mensalidade em atraso (${atrasadas.map((i) => mesExtenso(i.competencia)).join(", ")})`,
        detalhe: `Venceu em ${diaBRAno(atrasadas[0].dueDate)}.${travaAtraso ? " Por isso a reposição está bloqueada." : ""}`,
      });
    else
      itens.push({ k: "mensalidade", tom: "ok", titulo: "Mensalidade em dia", detalhe: aberta ? `Próxima vence em ${diaBRAno(aberta.dueDate)}.` : null });
  }

  const prox = bookings
    .filter((b) => b.status !== "cancelada" && b.date >= hoje)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  itens.push(prox
    ? { k: "aula", tom: "info", titulo: `Próxima aula: ${diaSemana(prox.date)}, ${aula(prox.date, prox.time)}`, detalhe: prox.unit }
    : { k: "aula", tom: "aviso", titulo: "Nenhuma aula marcada daqui para a frente", detalhe: null });

  const login = registros.find((r) => r.tipo === "login" && r.ok);
  const loginFalho = registros.find((r) => r.tipo === "login" && !r.ok);
  itens.push({
    k: "portal", tom: client.pin ? "info" : "aviso",
    titulo: client.pin ? "Portal: PIN cadastrado" : "Portal: ainda sem PIN",
    detalhe: [
      login ? `Último acesso em ${diaBRAno(brt(login.createdAt))} às ${brt(login.createdAt).slice(11)}.` : null,
      loginFalho && (!login || loginFalho.id > login.id) ? `Última tentativa falhou em ${diaBRAno(brt(loginFalho.createdAt))}: ${loginFalho.motivo || loginFalho.titulo}.` : null,
    ].filter(Boolean).join(" ") || null,
  });
  return itens;
}
