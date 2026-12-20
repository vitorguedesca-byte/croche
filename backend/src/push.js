import { Router } from "express";
import { createHash, ECDH } from "node:crypto";
import { sendNotification, generateRequestDetails, generateVAPIDKeys } from "web-push";
import { can } from "./accessPolicy.js";
import { bindPortalBookingScope, bookingWhere } from "./portalBookingScope.js";
import { exigir, hojeBR, rota, texto } from "./operacao.js";

const hash = value => createHash("sha256").update(value).digest("hex");
const somarDias = (data, dias) => new Date(Date.parse(`${data}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

function endpointValido(value) {
  const endpoint = texto(value, 2048, "Dispositivo");
  let url;
  try { url = new URL(endpoint); } catch {}
  exigir(url?.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash, "Endereço de notificações inválido.");
  const host = url.hostname;
  exigir(["fcm.googleapis.com", "updates.push.services.mozilla.com"].includes(host) || host.endsWith(".push.apple.com") || host.endsWith(".notify.windows.com"), "Serviço de notificações incompatível.");
  return url.href;
}

const titular = alvo => alvo.clientId ? "aluna:" + alvo.clientId : "equipe:" + alvo.adminId;
export function mensagemAniversario(client) {
  const nome = client.name.trim().split(/\s+/)[0];
  return "Feliz aniversário, " + nome + "! Que seu novo ano tenha tempo para criar, boas conversas e muitos pontos de alegria. Com carinho, Inez e equipe Fios que Curam. 💚";
}

function vapidValido(vapidDetails) {
  try {
    generateRequestDetails({ endpoint: "https://fcm.googleapis.com/" }, null, { vapidDetails });
    return vapidDetails;
  } catch {
    console.warn("[push] configuração VAPID inválida");
    return null;
  }
}

export function criarPush({ prisma, feriadoNoDia }) {
  const router = Router();
  const subject = process.env.PUSH_SUBJECT || "mailto:contato@fiosquecuram.com.br";
  const { PUSH_PUBLIC_KEY: publicKey, PUSH_PRIVATE_KEY: privateKey } = process.env;
  /* Sem chaves no ambiente, o servidor cria o par uma única vez e o guarda no
     banco: as inscrições dos aparelhos continuam valendo entre deploys. Se um
     dia as chaves forem para o ambiente, elas passam a valer e os aparelhos já
     inscritos precisam ativar os avisos de novo. */
  let vapidDetails = null, carregando = null;
  async function chavesDoBanco() {
    const guardada = await prisma.chavePush.findUnique({ where: { id: 1 } });
    if (guardada) return guardada;
    try {
      return await prisma.chavePush.create({ data: { id: 1, ...generateVAPIDKeys() } });
    } catch (error) {
      // Outro container do mesmo deploy criou o par primeiro.
      if (error.code === "P2002") return prisma.chavePush.findUnique({ where: { id: 1 } });
      throw error;
    }
  }
  function obterVapid() {
    carregando ||= (async () => {
      if (publicKey && privateKey) return vapidValido({ subject, publicKey, privateKey });
      const chaves = await chavesDoBanco();
      return vapidValido({ subject, publicKey: chaves.publicKey, privateKey: chaves.privateKey });
    })().then(
      valor => (vapidDetails = valor),
      error => {
        carregando = null;
        console.warn("[push] chaves indisponíveis", error.code || error.name);
        return null;
      },
    );
    return carregando;
  }

  const identidade = req => req.portalClient ? { clientId: req.portalClient.id, adminId: null, sessionVersion: null } : { adminId: req.admin.id, clientId: null, sessionVersion: req.admin.sessionVersion };
  for (const path of ["/api/push", "/api/portal/:key/push"]) {
    router.get(path, rota(async (_req, res) => res.json({ publicKey: (await obterVapid())?.publicKey || null })));
    router.post(`${path}/status`, rota(async (req, res) => {
      const endpointHash = hash(endpointValido(req.body.endpoint));
      const active = !!await prisma.pushDevice.findFirst({ where: { endpointHash, ...identidade(req) }, select: { id: true } });
      res.json({ active });
    }));
    router.post(path, rota(async (req, res) => {
      exigir(await obterVapid(), "As notificações ainda não foram configuradas.", 503);
      const endpoint = endpointValido(req.body.endpoint);
      const chave = texto(req.body.keys?.p256dh, 90, "Chave do dispositivo");
      const auth = texto(req.body.keys?.auth, 24, "Autorização do dispositivo");
      exigir(/^[\w-]{87}$/.test(chave) && /^[\w-]{22}$/.test(auth), "Dados de notificação inválidos.");
      try { ECDH.convertKey(Buffer.from(chave, "base64url"), "prime256v1"); } catch { exigir(false, "Chave do dispositivo inválida."); }
      const owner = identidade(req);
      const endpointHash = hash(endpoint);
      const data = { ...owner, endpoint, publicKey: chave, auth };
      await prisma.$transaction(async db => {
        const atual = await db.pushDevice.findUnique({ where: { endpointHash } });
        if (atual && (atual.clientId !== owner.clientId || atual.adminId !== owner.adminId || atual.sessionVersion !== owner.sessionVersion)) {
          await db.pushDelivery.deleteMany({ where: { deviceId: atual.id } });
        }
        await db.pushDevice.upsert({ where: { endpointHash }, create: { endpointHash, ...data }, update: data });
      });
      res.sendStatus(204);
    }));
    router.delete(path, rota(async (req, res) => {
      await prisma.pushDevice.deleteMany({ where: { endpointHash: hash(endpointValido(req.body.endpoint)), ...identidade(req) } });
      res.sendStatus(204);
    }));
  }

  async function enviar(device, event, body, destino = {}) {
    await prisma.avisoApp.createMany({ data: [{ titular: titular(device), evento: event, mensagem: body }], skipDuplicates: true });
    if (!device.endpoint) return;
    const claim = await prisma.pushDelivery.createMany({ data: [{ deviceId: device.id, event }], skipDuplicates: true });
    if (!claim.count) return;
    try {
      const atual = await prisma.pushDevice.findFirst({ where: { id: device.id, clientId: device.clientId, adminId: device.adminId, sessionVersion: device.sessionVersion }, select: { id: true } });
      if (!atual) return;
      await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.publicKey, auth: device.auth } }, JSON.stringify({ body, tag: event, ...destino }), { vapidDetails, TTL: 3600, timeout: 8000 });
    } catch (error) {
      await prisma.pushDelivery.deleteMany({ where: { deviceId: device.id, event } });
      if ([404, 410].includes(error.statusCode)) await prisma.pushDevice.deleteMany({ where: { id: device.id, clientId: device.clientId, adminId: device.adminId, sessionVersion: device.sessionVersion } });
      else console.warn("[push] falha na entrega", error.statusCode || error.code || error.name);
    }
  }

  async function avisarRecebimentos(device, inicio) {
    const baixasRecentes = { criadoEm: { gte: inicio }, estornadoEm: null };
    const lancamentos = await prisma.lancamentoFinanceiro.findMany({
      where: {
        tipo: "pagar",
        cancelado: false,
        chaveFechamento: { startsWith: `${device.adminId}:` },
        OR: [{ criadoEm: { gte: inicio } }, { movimentos: { some: baixasRecentes } }],
      },
      select: { id: true, criadoEm: true, competencia: true, movimentos: { where: baixasRecentes, select: { id: true } } },
    });
    for (const lancamento of lancamentos) {
      const destino = { aba: "recebimentos", competencia: lancamento.competencia };
      if (lancamento.criadoEm >= inicio) {
        await enviar(device, `instrutora-fechamento:${lancamento.id}`, "O fechamento das suas aulas está disponível em Recebimentos.", destino);
      }
      for (const movimento of lancamento.movimentos) {
        await enviar(device, `instrutora-baixa:${movimento.id}`, "Foi registrado um pagamento das suas aulas. Confira em Recebimentos.", destino);
      }
    }
  }

  async function gerarAvisos(device, { hoje, amanha, desdeOntem, agendaHoje, avisarEquipe }) {
    if (device.adminId) {
      const user = device.user || await prisma.adminUser.findUnique({ where: { id: device.adminId }, include: { profile: true } });
      if (!user?.active || user.sessionVersion !== device.sessionVersion) return;
      if (agendaHoje && can(user, "agenda")) await enviar(device, `agenda:${hoje}`, "Consulte a agenda de hoje no app da equipe.");
      if (avisarEquipe && can(user, "financeiro")) await enviar(device, `pix-alerta:${hoje}`, "Há um alerta de recebimento para revisar no painel.");
      if (user.role === "instrutora") await avisarRecebimentos(device, desdeOntem);
      return;
    }
    const client = device.client || await prisma.client.findUnique({ where: { id: device.clientId } });
    if (client?.status !== "ativo" || !client.pin || client.matriculaStatus === "pendente") return;
    const clientId = client.id;
    if (client.birthday?.slice(5) === hoje.slice(5)) {
      await enviar(device, "aniversario:" + hoje, mensagemAniversario(client));
    }
    const [pendentes, pagas] = await Promise.all([
      prisma.invoice.findMany({ where: { clientId, status: "pendente", dueDate: { gte: hoje, lte: somarDias(hoje, 3) } }, select: { id: true, dueDate: true } }),
      prisma.invoice.findMany({ where: { clientId, status: "pago", paidAt: { startsWith: hoje }, amountCents: { gt: 0 } }, select: { id: true } }),
    ]);
    for (const invoice of pendentes) await enviar(device, `vence:${invoice.id}:${invoice.dueDate}`, "Você tem uma mensalidade próxima do vencimento. Confira no portal.");
    for (const invoice of pagas) await enviar(device, `paga:${invoice.id}`, "Sua mensalidade foi confirmada. Confira no portal.");
    const ofertas = await prisma.waitlist.findMany({ where: { ofertaClientId: clientId, ofertaAte: { gt: new Date() }, slot: { bloqueada: false } }, select: { id: true } });
    for (const oferta of ofertas) await enviar(device, `vaga:${oferta.id}`, "Surgiu uma vaga na lista de espera. Confira o prazo no portal.");
    const alteracoes = await prisma.alunaEvento.findMany({ where: { clientId, origem: "painel", ok: true, tipo: { in: ["reposicao", "extra", "presente", "lote"] }, createdAt: { gte: desdeOntem } }, orderBy: { id: "desc" }, take: 1, select: { id: true } });
    for (const evento of alteracoes) await enviar(device, `agenda-alterada:${evento.id}`, "A escola atualizou suas aulas. Consulte seus agendamentos no portal.");
    if (!device.client) await bindPortalBookingScope(prisma, client);
    const aulas = await prisma.booking.findMany({ where: { ...bookingWhere(client), date: amanha, status: "confirmada", attendance: "" }, select: { date: true, unit: true, slot: { select: { bloqueada: true } } } });
    if (aulas.some(aula => !aula.slot.bloqueada && !feriadoNoDia(aula.date, aula.unit))) await enviar(device, `aula:${amanha}`, "Você tem aula amanhã. Confira o horário no portal.");
  }

  for (const path of ["/api/admin/perfil/avisos", "/api/portal/:key/perfil/avisos"]) {
    router.get(path, rota(async (req, res) => {
      const alvo = identidade(req);
      const hoje = hojeBR();
      const [agendaHoje, avisarEquipe] = req.portalClient ? [0, 0] : await Promise.all([
        prisma.slot.count({ where: { date: hoje, bloqueada: false } }),
        can(req.admin, "financeiro") ? prisma.pixAlerta.count({ where: { resolvidoAt: null } }) : 0,
      ]);
      await gerarAvisos({ ...alvo, user: req.admin, client: req.portalClient }, {
        hoje, amanha: somarDias(hoje, 1), desdeOntem: new Date(Date.now() - 86400000), agendaHoje, avisarEquipe,
      });
      const ocultos = [];
      if (req.admin && !req.portalClient) {
        if (!can(req.admin, "financeiro")) ocultos.push("pix-alerta:");
        if (!can(req.admin, "agenda")) ocultos.push("agenda:");
        if (req.admin.role !== "instrutora") ocultos.push("instrutora-");
      }
      const where = { titular: titular(alvo), criadoEm: { gte: new Date(Date.now() - 90 * 86400000) },
        NOT: ocultos.map(prefixo => ({ evento: { startsWith: prefixo } })) };
      const itens = await prisma.avisoApp.findMany({ where, orderBy: { id: "desc" },
        select: { id: true, mensagem: true, criadoEm: true, lidoEm: true, evento: true } });
      res.json({ itens, hoje });
    }));
    router.post(path + "/ler", rota(async (req, res) => {
      const { ids } = req.body;
      exigir(Array.isArray(ids) && ids.length && ids.length <= 5000 && ids.every(Number.isSafeInteger), "Selecione avisos válidos.");
      await prisma.avisoApp.updateMany({ where: { titular: titular(identidade(req)), id: { in: ids }, lidoEm: null }, data: { lidoEm: new Date() } });
      res.sendStatus(204);
    }));
  }

  let ultimoDia;
  let rodando = false;
  async function rodada() {
    if (rodando) return;
    rodando = true;
    try {
      const hoje = hojeBR(), amanha = somarDias(hoje, 1);
      const hora = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });
      if (hora < "08:00" || hora >= "20:00") return;
      if (ultimoDia !== hoje) {
        const alunas = await prisma.client.findMany({
          where: { status: "ativo", matriculaStatus: { not: "pendente" }, birthday: { endsWith: hoje.slice(4) }, pin: { not: null } },
          select: { id: true, name: true },
        });
        if (alunas.length) await prisma.avisoApp.createMany({ data: alunas.map(c => ({
          titular: titular({ clientId: c.id }), evento: "aniversario:" + hoje, mensagem: mensagemAniversario(c),
        })), skipDuplicates: true });
        await prisma.avisoApp.deleteMany({ where: { criadoEm: { lt: new Date(Date.now() - 90 * 86400000) } } });
        ultimoDia = hoje;
      }
      if (!await obterVapid()) return;
      const desdeOntem = new Date(Date.now() - 24 * 60 * 60_000);
      const avisarEquipe = await prisma.pixAlerta.count({ where: { resolvidoAt: null } });
      const agendaHoje = await prisma.slot.count({ where: { date: hoje, bloqueada: false } });
      let cursor = 0;
      let devices;
      do {
        devices = await prisma.pushDevice.findMany({ where: { id: { gt: cursor } }, orderBy: { id: "asc" }, take: 30 });
        for (let i = 0; i < devices.length; i += 5) await Promise.allSettled(devices.slice(i, i + 5).map(async device => {
          await gerarAvisos(device, { hoje, amanha, desdeOntem, agendaHoje, avisarEquipe });
        }));
        cursor = devices.at(-1)?.id || cursor;
      } while (devices.length === 30);
      await prisma.pushDelivery.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 45 * 86_400_000) } } });
    } catch (error) { console.warn("[push] rodada", error.code || error.name); }
    finally { rodando = false; }
  }

  return { router, rodada };
}
