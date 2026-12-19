import { Router } from "express";
import { auditoriaOperacao, dia, exigir, hojeBR, inteiro, rota, texto } from "./operacao.js";
import { clientForPanelBooking } from "./portalBookingScope.js";

const horario = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hourCycle: "h23" }).slice(0, 5);

export function validarChamada(b, feriadoNoDia, hoje = hojeBR(), hora = horario()) {
  exigir(b && ["confirmada", "concluida"].includes(b.status) && b.slot && !b.slot.bloqueada &&
    b.date === b.slot.date && b.time === b.slot.time && b.unit === b.slot.unit && !feriadoNoDia(b.date, b.unit),
    "A aula não está disponível para chamada.", 409);
  exigir(b.date < hoje || (b.date === hoje && b.time.slice(0, 5) <= hora), "Aguarde o início da aula.", 409);
}

export function criarAprendizado({ prisma, feriadoNoDia }) {
  const router = Router();
  const turma = "/api/agenda/alunas/:bookingId";
  const equipe = req => exigir(["admin", "instrutora"].includes(req.admin?.role), "Somente a administração e as instrutoras têm acesso.", 403);

  router.put(turma + "/chamada", rota(async (req, res) => {
    equipe(req);
    const id = inteiro(req.params.bookingId);
    const { presenca, anterior } = req.body;
    exigir(["presente", "falta", ""].includes(presenca), "Selecione a presença ou a falta.");
    await prisma.$transaction(async db => {
      const b = await db.booking.findUnique({ where: { id }, include: { slot: true } });
      validarChamada(b, feriadoNoDia);
      exigir(b.attendance === anterior, "A chamada mudou. Atualize a agenda.", 409);
      if (anterior === presenca) return;
      const status = presenca === "presente" ? "concluida" : "confirmada";
      const r = await db.booking.updateMany({ where: { id, attendance: anterior, status: b.status }, data: { attendance: presenca, status } });
      exigir(r.count === 1, "Atualize a agenda antes de continuar.", 409);
      await auditoriaOperacao(db, req, "agenda.chamada", id, { anterior, presenca, turma: b.slotId });
    });
    res.sendStatus(204);
  }));

  for (const base of [turma + "/evolucao", "/api/portal/:key/evolucao"]) {
    const portal = base.includes("/portal/");
    async function identificar(req) {
      if (portal) return req.portalClient;
      equipe(req);
      const b = await prisma.booking.findUnique({ where: { id: inteiro(req.params.bookingId) },
        select: { clientId: true, unit: true, clientName: true, phone: true, status: true } });
      const aluna = b && b.status !== "cancelada" && await clientForPanelBooking(prisma, b, { exigirTelefone: true });
      exigir(aluna, "Não foi possível identificar a matrícula desta turma.", 404);
      return aluna;
    }
    const escopo = (req, aluna) => portal ? { clientId: aluna.id, tipo: "projeto", autorId: null }
      : { clientId: aluna.id, autorId: req.admin.id, tipo: "observacao" };
    router.get(base, rota(async (req, res) => {
      const aluna = await identificar(req);
      const registros = await prisma.registroCroche.findMany({
        where: { clientId: aluna.id, OR: [{ tipo: "projeto" }, escopo(req, aluna)] },
        select: { id: true, titulo: true, dia: true, tipo: true, detalhe: true },
        orderBy: [{ dia: "desc" }, { id: "desc" }],
      });
      res.json({ registros, nivel: aluna.level || "" });
    }));
    const salvar = rota(async (req, res) => {
      const aluna = await identificar(req);
      const data = { titulo: texto(req.body.titulo, 100, "Título"), detalhe: texto(req.body.detalhe ?? "", 600, "Detalhes", 0), dia: dia(req.body.dia) };
      exigir(data.dia <= hojeBR(), "Escolha uma data até hoje.");
      const dono = escopo(req, aluna);
      if (req.params.id) {
        const alterado = await prisma.registroCroche.updateMany({ where: { id: inteiro(req.params.id), ...dono }, data });
        exigir(alterado.count, "Registro indisponível.", 404);
      } else {
        await prisma.registroCroche.create({ data: { ...data, ...dono, autor: portal ? "Aluna" : req.admin.username } });
      }
      res.sendStatus(204);
    });
    router.post(base, salvar);
    router.put(base + "/:id", salvar);
    router.delete(base + "/:id", rota(async (req, res) => {
      const aluna = await identificar(req);
      const apagado = await prisma.registroCroche.deleteMany({ where: { id: inteiro(req.params.id), ...escopo(req, aluna) } });
      exigir(apagado.count, "Registro indisponível.", 404);
      res.sendStatus(204);
    }));
  }

  router.get("/api/aulas-ministradas/rendimentos", rota(async (req, res) => {
    exigir(req.admin?.role === "instrutora", "Acesso exclusivo da instrutora.", 403);
    const ano = inteiro(req.query.ano, 2000, 2099);
    const pagamentos = await prisma.movimentoFinanceiro.findMany({
      where: { dia: { gte: ano + "-01-01", lte: ano + "-12-31" }, estornadoEm: null, centavos: { lt: 0 }, referencia: null,
        lancamento: { tipo: "pagar", chaveFechamento: { startsWith: req.admin.id + ":" }, cancelado: false,
          aulas: { some: { instrutoraId: req.admin.id }, every: { instrutoraId: req.admin.id } } } },
      select: { id: true, dia: true, centavos: true, lancamento: { select: { competencia: true } } },
      orderBy: [{ dia: "desc" }, { id: "desc" }],
    });
    res.json({ pagamentos });
  }));
  return router;
}
