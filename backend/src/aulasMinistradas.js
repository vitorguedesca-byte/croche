import { Router } from "express";
import { auditoriaOperacao, cicloInstrutoras, exigir, hojeBR, inteiro, periodo, rota, texto } from "./operacao.js";

export function criarAulasMinistradas({ prisma, feriadoNoDia }) {
  const router = Router();
  const root = "/api/aulas-ministradas";
  const slotSelect = { id: true, date: true, time: true, unit: true, prof: true, bloqueada: true,
    _count: { select: { bookings: { where: { attendance: "presente", status: { not: "cancelada" } } } } } };
  const horarioJaIniciado = slot => {
    const agora = new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });
    return slot.date < hojeBR() || (slot.date === hojeBR() && slot.time.slice(0, 5) <= agora);
  };

  router.get(root, rota(async (req, res) => {
    const range = periodo(req.query);
    const competencia = range.lte.slice(0, 7);
    const dataFechamento = competencia + "-09";
    const admin = req.admin.role === "admin";
    const [aulas, turmas, instrutoras, revisoes] = await Promise.all([
      prisma.aulaMinistrada.findMany({ where: { dia: range, ...(admin ? {} : { instrutoraId: req.admin.id }) }, include: { lancamento: { select: { id: true, centavos: true, liquidado: true, vencimento: true, movimentos: { where: { estornadoEm: null, referencia: null }, select: { id: true, dia: true, centavos: true }, orderBy: { dia: "desc" } } } } }, orderBy: [{ dia: "desc" }, { hora: "desc" }] }),
      admin ? prisma.slot.findMany({ where: { date: range, bloqueada: false }, select: slotSelect, orderBy: [{ date: "desc" }, { time: "desc" }] }) : [],
      admin ? prisma.adminUser.findMany({ where: { role: "instrutora", active: true }, select: { id: true, nome: true, username: true }, orderBy: { nome: "asc" } }) : [],
      prisma.revisaoRecebimentoInstrutora.findMany({
        where: admin ? { OR: [{ competencia }, { concluidaEm: null }] } : { instrutoraId: req.admin.id, competencia },
        select: { id: true, instrutoraId: true, instrutora: true, competencia: true, pedido: true, resposta: true, criadoEm: true, concluidaEm: true },
        orderBy: [{ concluidaEm: "asc" }, { criadoEm: "desc" }, { id: "desc" }],
      }),
    ]);
    const turmasDisponiveis = turmas.filter(slot => !feriadoNoDia(slot.date, slot.unit));
    const turmasRegistradas = new Set(aulas.map(aula => aula.slotId));
    const turmasSemRegistro = turmasDisponiveis
      .filter(slot => slot.date === dataFechamento && !turmasRegistradas.has(slot.id))
      .map(slot => ({ ...slot, horarioIniciado: horarioJaIniciado(slot) }))
      .reverse();
    // O extrato individual exibe a situação do fechamento, sem detalhes do contas a pagar.
    const fechamentos = new Map();
    const itens = aulas.map(({ lancamento, ...aula }) => {
      const situacao = !lancamento ? "A conferir" : lancamento.liquidado === lancamento.centavos ? "Pago" : lancamento.liquidado > 0 ? "Pago em parte" : "A pagar";
      const ultimaBaixa = lancamento?.movimentos[0]?.dia || null;
      if (lancamento && !fechamentos.has(lancamento.id)) {
        const { id, centavos, liquidado, vencimento } = lancamento;
        fechamentos.set(id, { id, centavos, liquidado, vencimento, situacao, ultimaBaixa,
          instrutora: aula.instrutora, pagamentos: lancamento.movimentos.filter(m => m.centavos < 0) });
      }
      return { ...aula, situacao, vencimento: lancamento?.vencimento || null, ultimaBaixa };
    });
    res.json({ aulas: itens, turmas: turmasDisponiveis.filter(horarioJaIniciado), instrutoras, revisoes,
      ...(admin ? { turmasSemRegistro } : {}), fechamentos: [...fechamentos.values()] });
  }));

  router.post(`${root}/revisoes`, rota(async (req, res) => {
    exigir(req.admin.role === "instrutora", "O pedido deve ser enviado pela instrutora.", 403);
    const { competencia } = req.body;
    const ciclo = cicloInstrutoras(competencia);
    exigir(ciclo.de <= hojeBR(), "Este ciclo ainda não começou.");
    const pedido = texto(req.body.pedido, 500, "Descrição da divergência", 5);
    const revisao = await prisma.revisaoRecebimentoInstrutora.create({ data: {
      instrutoraId: req.admin.id, instrutora: req.admin.nome || req.admin.username,
      competencia, pedido, chaveAberta: `${req.admin.id}:${competencia}`,
    }, select: { id: true } }).catch(error => {
      if (error.code === "P2002") exigir(false, "Já existe uma revisão aberta para esta competência.", 409);
      throw error;
    });
    res.status(201).json(revisao);
  }));

  router.post(`${root}/revisoes/:id/concluir`, rota(async (req, res) => {
    exigir(req.admin.role === "admin", "Só a administração pode concluir a revisão.", 403);
    const id = inteiro(req.params.id);
    const resposta = texto(req.body.resposta, 500, "Resposta", 5);
    await prisma.$transaction(async db => {
      const concluida = await db.revisaoRecebimentoInstrutora.updateMany({
        where: { id, concluidaEm: null }, data: { resposta, concluidaEm: new Date(), chaveAberta: null },
      });
      exigir(concluida.count === 1, "Este pedido já foi concluído ou está indisponível.", 409);
      await auditoriaOperacao(db, req, "instrutora.concluir-revisao", id, {});
    });
    res.sendStatus(204);
  }));

  router.post(root, rota(async (req, res) => {
    const slotId = inteiro(req.body.slotId), instrutoraId = inteiro(req.body.instrutoraId);
    const centavos = inteiro(req.body.centavos);
    const anotacao = texto(req.body.anotacao, 250, "Observação", 0);
    const aula = await prisma.$transaction(async db => {
      const [slot, instrutora] = await Promise.all([
        db.slot.findUnique({ where: { id: slotId }, select: slotSelect }),
        db.adminUser.findUnique({ where: { id: instrutoraId }, select: { nome: true, username: true, role: true, active: true } }),
      ]);
      exigir(slot && !slot.bloqueada && !feriadoNoDia(slot.date, slot.unit) && horarioJaIniciado(slot), "Selecione um horário disponível cuja aula já começou.");
      exigir(instrutora?.role === "instrutora" && instrutora.active, "Selecione uma instrutora ativa.");
      const mes = new Date(slot.date + "T12:00:00Z");
      if (slot.date.slice(8) >= "10") { mes.setUTCDate(1); mes.setUTCMonth(mes.getUTCMonth() + 1); }
      const fechamento = await db.lancamentoFinanceiro.findUnique({ where: { chaveFechamento: instrutoraId + ":" + mes.toISOString().slice(0, 7) }, select: { id: true } });
      exigir(!fechamento, "A instrutora já tem fechamento neste ciclo. Reabra o lançamento antes de incluir aulas.", 409);
      return db.aulaMinistrada.create({ data: { slotId, instrutoraId, instrutora: instrutora.nome || instrutora.username, dia: slot.date, hora: slot.time.slice(0, 5), unidade: slot.unit, centavos, anotacao, registradoPor: req.admin.username } });
    }, { isolationLevel: "Serializable" });
    res.status(201).json(aula);
  }));

  router.post(`${root}/:id/corrigir`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const motivo = texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const aula = await db.aulaMinistrada.findUnique({ where: { id } });
      exigir(aula && !aula.lancamentoId, "Cancele o lançamento financeiro aberto para corrigir a aula.", 409);
      const excluida = await db.aulaMinistrada.deleteMany({ where: { id, lancamentoId: null } });
      exigir(excluida.count, "A aula já foi incluída num fechamento.", 409);
      await auditoriaOperacao(db, req, "instrutora.corrigir-aula", id, { slotId: aula.slotId, instrutoraId: aula.instrutoraId, centavos: aula.centavos, motivo });
    });
    res.sendStatus(204);
  }));

  router.post(`${root}/fechamentos`, rota(async (req, res) => {
    const instrutoraId = inteiro(req.body.instrutoraId);
    const competencia = req.body.competencia;
    const ciclo = cicloInstrutoras(competencia);
    exigir(hojeBR() >= ciclo.ate, "O fechamento fica disponível a partir do dia 9.");
    const range = periodo(ciclo);
    const lancamento = await prisma.$transaction(async db => {
      const where = { instrutoraId, dia: range, lancamentoId: null };
      const aulas = await db.aulaMinistrada.findMany({ where, orderBy: { dia: "desc" } });
      exigir(aulas.length, "Nenhuma aula pendente de fechamento nesse período.");
      const total = inteiro(aulas.reduce((soma, aula) => soma + aula.centavos, 0));
      const unidades = new Set(aulas.map(aula => aula.unidade));
      const despesa = await db.lancamentoFinanceiro.create({ data: { tipo: "pagar", descricao: `Aulas ministradas · ${aulas[0].instrutora}`,
        categoria: "Instrutoras", contato: aulas[0].instrutora, unidade: unidades.size === 1 ? aulas[0].unidade : "", competencia, vencimento: ciclo.vencimento, centavos: total, criadoPor: req.admin.username, chaveFechamento: instrutoraId + ":" + competencia } });
      const vinculadas = await db.aulaMinistrada.updateMany({ where: { ...where, id: { in: aulas.map(aula => aula.id) } }, data: { lancamentoId: despesa.id } });
      exigir(vinculadas.count === aulas.length, "Aulas alteradas por outra sessão. Atualize o período.", 409);
      return despesa;
    }, { isolationLevel: "Serializable" });
    res.status(201).json(lancamento);
  }));

  return router;
}
