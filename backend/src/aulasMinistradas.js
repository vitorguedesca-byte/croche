/* AULAS MINISTRADAS (refeita em 24/12/2026).

   1. A instrutora bate o ponto pela agenda, de 10 min antes a 10 min depois do
      início da aula. Passou disso, só a administração lança.
   2. O valor cai na hora do ponto: é o valor por aula que a administração
      definiu para ela. Mudar o valor depois não altera aula já registrada.
   3. No dia 10 o ciclo (10 a 9) fecha sozinho: vira conta a pagar e a
      instrutora recebe o aviso no app.
   4. A administração vê o ciclo inteiro: turma sem instrutora, valores,
      revisões e avisos enviados. */
import { Router } from "express";
import { auditoriaOperacao, cicloInstrutoras, exigir, hojeBR, inteiro, periodo, rota, texto } from "./operacao.js";

export const JANELA_PONTO_MIN = 10;
/* Primeira competência que fecha sozinha: o ciclo em andamento quando a rotina
   entrou no ar. Os anteriores já foram acertados à mão. */
const PRIMEIRO_FECHAMENTO_AUTOMATICO = "2027-01";

const horaBR = data => data.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false });
const dataBR = dia => dia.slice(8) + "/" + dia.slice(5, 7);
const reais = centavos => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const minutos = hora => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

export function situacaoDoPonto(slot, agora = new Date()) {
  const inicio = Date.parse(`${slot.date}T${slot.time.slice(0, 5)}:00-03:00`);
  const abre = new Date(inicio - JANELA_PONTO_MIN * 60_000), fecha = new Date(inicio + JANELA_PONTO_MIN * 60_000);
  // Conta por minuto cheio: às 09:10:40 o relógio dela ainda mostra 09:10.
  const passou = Math.floor((agora - inicio) / 60_000);
  return { abre: horaBR(abre), fecha: horaBR(fecha),
    estado: passou < -JANELA_PONTO_MIN ? "cedo" : passou > JANELA_PONTO_MIN ? "encerrado" : "aberto" };
}

// Ciclo de 10 a 9: a aula do dia 10 em diante entra na competência seguinte.
export function competenciaDaAula(dia) {
  const mes = new Date(dia.slice(0, 7) + "-01T12:00:00Z");
  if (dia.slice(8) >= "10") mes.setUTCMonth(mes.getUTCMonth() + 1);
  return mes.toISOString().slice(0, 7);
}

// A competência mais recente cujo ciclo já terminou.
export function competenciaEncerrada(hoje) {
  const mes = new Date(hoje.slice(0, 7) + "-01T12:00:00Z");
  if (hoje.slice(8) < "10") mes.setUTCMonth(mes.getUTCMonth() - 1);
  return mes.toISOString().slice(0, 7);
}

async function fecharCiclo(db, { instrutoraId, competencia, autor }) {
  const ciclo = cicloInstrutoras(competencia);
  exigir(hojeBR() > ciclo.ate, "O fechamento fica disponível a partir do dia 10, quando o ciclo termina.");
  const where = { instrutoraId, dia: periodo(ciclo), lancamentoId: null };
  const aulas = await db.aulaMinistrada.findMany({ where, orderBy: { dia: "desc" } });
  exigir(aulas.length, "Nenhuma aula pendente de fechamento nesse período.");
  exigir(aulas.every(aula => aula.centavos > 0), "Há aula sem valor definido. Informe o valor por aula da instrutora antes de fechar.", 409);
  const total = inteiro(aulas.reduce((soma, aula) => soma + aula.centavos, 0));
  const unidades = new Set(aulas.map(aula => aula.unidade));
  const { instrutora } = aulas[0];
  const despesa = await db.lancamentoFinanceiro.create({ data: { tipo: "pagar", descricao: `Aulas ministradas · ${instrutora}`,
    categoria: "Instrutoras", contato: instrutora, unidade: unidades.size === 1 ? aulas[0].unidade : "", competencia, vencimento: ciclo.vencimento,
    centavos: total, criadoPor: autor, chaveFechamento: instrutoraId + ":" + competencia } });
  const vinculadas = await db.aulaMinistrada.updateMany({ where: { ...where, id: { in: aulas.map(aula => aula.id) } }, data: { lancamentoId: despesa.id } });
  exigir(vinculadas.count === aulas.length, "Aulas alteradas por outra sessão. Atualize o período.", 409);
  /* O aviso nasce junto do fechamento, e não na próxima vez que ela abrir o
     app. O push do aparelho usa o mesmo evento, então não duplica (push.js). */
  await db.avisoApp.createMany({ skipDuplicates: true, data: [{ titular: "equipe:" + instrutoraId, evento: "instrutora-fechamento:" + despesa.id,
    mensagem: `Seu fechamento de ${dataBR(ciclo.de)} a ${dataBR(ciclo.ate)} está pronto: ${aulas.length} ${aulas.length === 1 ? "aula" : "aulas"}, ${reais(total)}. Confira em Recebimentos.` }] });
  return despesa;
}

export function criarAulasMinistradas({ prisma, feriadoNoDia, duracaoAulaMin = () => 60, agora = () => new Date() }) {
  const router = Router();
  const root = "/api/aulas-ministradas";
  const ativa = { status: { not: "cancelada" } };
  const slotSelect = { id: true, date: true, time: true, unit: true, prof: true, bloqueada: true, bookings: { where: ativa, select: { attendance: true } } };
  const resumirTurma = ({ bookings, ...slot }) => ({ ...slot, alunas: bookings.length, presencas: bookings.filter(b => b.attendance === "presente").length });
  const jaComecou = slot => slot.date < hojeBR() || (slot.date === hojeBR() && slot.time.slice(0, 5) <= horaBR(agora()));
  const soAdmin = req => exigir(req.admin.role === "admin", "Só a administração pode fazer isso.", 403);
  const nomeDe = pessoa => pessoa.nome || pessoa.username;

  router.get(root, rota(async (req, res) => {
    const range = periodo(req.query);
    const competencia = range.lte.slice(0, 7);
    const admin = req.admin.role === "admin";
    const [aulas, turmas, instrutoras, revisoes] = await Promise.all([
      prisma.aulaMinistrada.findMany({ where: { dia: range, ...(admin ? {} : { instrutoraId: req.admin.id }) }, include: { lancamento: { select: { id: true, centavos: true, liquidado: true, vencimento: true, movimentos: { where: { estornadoEm: null, referencia: null }, select: { id: true, dia: true, centavos: true }, orderBy: { dia: "desc" } } } } }, orderBy: [{ dia: "desc" }, { hora: "desc" }] }),
      admin ? prisma.slot.findMany({ where: { date: range, bloqueada: false }, select: slotSelect, orderBy: [{ date: "desc" }, { time: "desc" }] }) : [],
      admin ? prisma.adminUser.findMany({ where: { role: "instrutora", active: true }, select: { id: true, nome: true, username: true, valorAulaCentavos: true, fotoPerfil: { select: { adminId: true } } }, orderBy: { nome: "asc" } }) : [],
      prisma.revisaoRecebimentoInstrutora.findMany({
        where: admin ? { OR: [{ competencia }, { concluidaEm: null }] } : { instrutoraId: req.admin.id, competencia },
        select: { id: true, instrutoraId: true, instrutora: true, competencia: true, pedido: true, resposta: true, criadoEm: true, concluidaEm: true },
        orderBy: [{ concluidaEm: "asc" }, { criadoEm: "desc" }, { id: "desc" }],
      }),
    ]);
    const avisos = admin && instrutoras.length ? await prisma.avisoApp.findMany({
      where: { titular: { in: instrutoras.map(i => "equipe:" + i.id) }, evento: { startsWith: "instrutora-" } },
      select: { id: true, titular: true, mensagem: true, criadoEm: true, lidoEm: true }, orderBy: { id: "desc" }, take: 30,
    }) : [];
    const registradas = new Set(aulas.map(aula => aula.slotId));
    const iniciadas = turmas.filter(slot => !feriadoNoDia(slot.date, slot.unit) && jaComecou(slot)).map(resumirTurma);
    // O extrato individual exibe a situação do fechamento, sem detalhes do contas a pagar.
    const fechamentos = new Map();
    const itens = aulas.map(({ lancamento, ...aula }) => {
      const situacao = !lancamento ? "A conferir" : lancamento.liquidado === lancamento.centavos ? "Pago" : lancamento.liquidado > 0 ? "Pago em parte" : "A pagar";
      const ultimaBaixa = lancamento?.movimentos[0]?.dia || null;
      if (lancamento && !fechamentos.has(lancamento.id)) {
        const { id, centavos, liquidado, vencimento } = lancamento;
        fechamentos.set(id, { id, centavos, liquidado, vencimento, situacao, ultimaBaixa, instrutoraId: aula.instrutoraId,
          instrutora: aula.instrutora, pagamentos: lancamento.movimentos.filter(m => m.centavos < 0) });
      }
      return { ...aula, situacao, podeCorrigir: !lancamento?.liquidado, vencimento: lancamento?.vencimento || null, ultimaBaixa };
    });
    const nomes = new Map(instrutoras.map(i => ["equipe:" + i.id, nomeDe(i)]));
    res.json({ aulas: itens, revisoes, fechamentos: [...fechamentos.values()],
      ...(admin ? {
        turmas: iniciadas.map(slot => ({ ...slot, registrada: registradas.has(slot.id) })),
        // Turma vazia não é aula dada; a que ainda está na janela espera o ponto dela.
        semInstrutora: iniciadas.filter(slot => !registradas.has(slot.id) && slot.alunas > 0 && situacaoDoPonto(slot, agora()).estado === "encerrado"),
        instrutoras: instrutoras.map(({ fotoPerfil, ...i }) => ({ ...i, temFoto: !!fotoPerfil })),
        avisos: avisos.map(({ titular, ...aviso }) => ({ ...aviso, instrutora: nomes.get(titular) })),
      } : {}) });
  }));

  // ----- ponto da instrutora -----
  router.get(`${root}/ponto`, rota(async (req, res) => {
    exigir(req.admin.role === "instrutora", "O ponto é da instrutora.", 403);
    const aulas = await prisma.aulaMinistrada.findMany({ where: { dia: hojeBR() }, select: { slotId: true, instrutoraId: true, instrutora: true, centavos: true, registradoEm: true, origem: true } });
    res.json({ agora: agora().toISOString(), janelaMin: JANELA_PONTO_MIN, dia: hojeBR(),
      registros: aulas.map(({ instrutoraId, centavos, ...aula }) => ({ ...aula, minha: instrutoraId === req.admin.id, ...(instrutoraId === req.admin.id ? { centavos } : {}) })) });
  }));

  router.post(`${root}/ponto`, rota(async (req, res) => {
    exigir(req.admin.role === "instrutora", "O ponto é da instrutora. Pela administração, use Registrar aula.", 403);
    const slotId = inteiro(req.body.slotId);
    const aula = await prisma.$transaction(async db => {
      const slot = await db.slot.findUnique({ where: { id: slotId }, select: slotSelect });
      exigir(slot && !slot.bloqueada && !feriadoNoDia(slot.date, slot.unit), "Esta turma não está disponível.", 409);
      const { estado, abre, fecha } = situacaoDoPonto(slot, agora());
      exigir(estado !== "cedo", `O ponto desta aula abre às ${abre}.`, 409);
      exigir(estado !== "encerrado", `O prazo desta aula terminou às ${fecha}. Peça para a administração registrar.`, 409);
      exigir(slot.bookings.length, "Esta turma não tem alunas marcadas. Se a aula aconteceu, peça para a administração registrar.", 409);
      const doDia = await db.aulaMinistrada.findMany({ where: { dia: slot.date, OR: [{ slotId }, { instrutoraId: req.admin.id }] }, select: { slotId: true, instrutoraId: true, instrutora: true, hora: true, unidade: true } });
      const daTurma = doDia.find(a => a.slotId === slotId);
      exigir(!daTurma, daTurma?.instrutoraId === req.admin.id ? "Você já registrou esta aula." : `Esta aula já foi registrada por ${daTurma?.instrutora}. Fale com a administração se estiver errado.`, 409);
      const choque = doDia.find(a => Math.abs(minutos(a.hora) - minutos(slot.time)) < duracaoAulaMin());
      exigir(!choque, `Você já registrou a aula das ${choque?.hora} em ${choque?.unidade}, no mesmo horário.`, 409);
      const { valorAulaCentavos } = await db.adminUser.findUnique({ where: { id: req.admin.id }, select: { valorAulaCentavos: true } });
      return db.aulaMinistrada.create({ data: { slotId, instrutoraId: req.admin.id, instrutora: nomeDe(req.admin), dia: slot.date, hora: slot.time.slice(0, 5),
        unidade: slot.unit, centavos: valorAulaCentavos || 0, origem: "ponto", registradoPor: req.admin.username } });
    }, { isolationLevel: "Serializable" });
    res.status(201).json({ id: aula.id, centavos: aula.centavos });
  }));

  // ----- valor por aula -----
  router.put(`${root}/valores/:instrutoraId`, rota(async (req, res) => {
    soAdmin(req);
    const instrutoraId = inteiro(req.params.instrutoraId), centavos = inteiro(req.body.centavos, 1, 10_000_000);
    const atualizadas = await prisma.$transaction(async db => {
      const pessoa = await db.adminUser.findUnique({ where: { id: instrutoraId }, select: { role: true, username: true, valorAulaCentavos: true } });
      exigir(pessoa?.role === "instrutora", "Selecione uma instrutora.", 404);
      await db.adminUser.update({ where: { id: instrutoraId }, data: { valorAulaCentavos: centavos } });
      // Só as que ficaram esperando valor; o que já tinha valor continua como foi combinado no dia.
      const { count } = await db.aulaMinistrada.updateMany({ where: { instrutoraId, centavos: 0, lancamentoId: null }, data: { centavos } });
      await auditoriaOperacao(db, req, "instrutora.valor-aula", pessoa.username, { anterior: pessoa.valorAulaCentavos, atual: centavos, aulasPreenchidas: count });
      return count;
    });
    res.json({ atualizadas });
  }));

  router.post(`${root}/revisoes`, rota(async (req, res) => {
    exigir(req.admin.role === "instrutora", "O pedido deve ser enviado pela instrutora.", 403);
    const { competencia } = req.body;
    const ciclo = cicloInstrutoras(competencia);
    exigir(ciclo.de <= hojeBR(), "Este ciclo ainda não começou.");
    const pedido = texto(req.body.pedido, 500, "Descrição da divergência", 5);
    const revisao = await prisma.revisaoRecebimentoInstrutora.create({ data: {
      instrutoraId: req.admin.id, instrutora: nomeDe(req.admin),
      competencia, pedido, chaveAberta: `${req.admin.id}:${competencia}`,
    }, select: { id: true } }).catch(error => {
      if (error.code === "P2002") exigir(false, "Já existe uma revisão aberta para esta competência.", 409);
      throw error;
    });
    res.status(201).json(revisao);
  }));

  router.post(`${root}/revisoes/:id/concluir`, rota(async (req, res) => {
    soAdmin(req);
    const id = inteiro(req.params.id);
    const resposta = texto(req.body.resposta, 500, "Resposta", 5);
    await prisma.$transaction(async db => {
      const revisao = await db.revisaoRecebimentoInstrutora.findUnique({ where: { id }, select: { instrutoraId: true } });
      const concluida = await db.revisaoRecebimentoInstrutora.updateMany({
        where: { id, concluidaEm: null }, data: { resposta, concluidaEm: new Date(), chaveAberta: null },
      });
      exigir(concluida.count === 1, "Este pedido já foi concluído ou está indisponível.", 409);
      await db.avisoApp.createMany({ skipDuplicates: true, data: [{ titular: "equipe:" + revisao.instrutoraId, evento: "instrutora-revisao:" + id,
        mensagem: "A administração respondeu o seu pedido de revisão. Confira em Recebimentos." }] });
      await auditoriaOperacao(db, req, "instrutora.concluir-revisao", id, {});
    });
    res.sendStatus(204);
  }));

  // ----- lançamento pela administração -----
  router.post(root, rota(async (req, res) => {
    soAdmin(req);
    const slotId = inteiro(req.body.slotId), instrutoraId = inteiro(req.body.instrutoraId);
    const anotacao = texto(req.body.anotacao ?? "", 250, "Observação", 0);
    const informado = req.body.centavos == null ? null : inteiro(req.body.centavos);
    const aula = await prisma.$transaction(async db => {
      const [slot, instrutora] = await Promise.all([
        db.slot.findUnique({ where: { id: slotId }, select: slotSelect }),
        db.adminUser.findUnique({ where: { id: instrutoraId }, select: { nome: true, username: true, role: true, active: true, valorAulaCentavos: true } }),
      ]);
      exigir(slot && !slot.bloqueada && !feriadoNoDia(slot.date, slot.unit) && jaComecou(slot), "Selecione um horário disponível cuja aula já começou.");
      exigir(instrutora?.role === "instrutora" && instrutora.active, "Selecione uma instrutora ativa.");
      const centavos = informado ?? instrutora.valorAulaCentavos;
      exigir(centavos, `Defina o valor por aula de ${nomeDe(instrutora)} ou informe o valor desta aula.`);
      /* Aula esquecida num ciclo que já fechou entra na mesma conta a pagar
         enquanto ela não recebeu baixa. Depois do pagamento, só estornando. */
      const fechamento = await db.lancamentoFinanceiro.findUnique({ where: { chaveFechamento: instrutoraId + ":" + competenciaDaAula(slot.date) }, select: { id: true } });
      if (fechamento) {
        const somado = await db.lancamentoFinanceiro.updateMany({ where: { id: fechamento.id, cancelado: false, liquidado: 0 }, data: { centavos: { increment: centavos }, versao: { increment: 1 } } });
        exigir(somado.count, "O fechamento deste ciclo já teve pagamento. Estorne a baixa em Contas a pagar ou lance a diferença por lá.", 409);
      }
      const criada = await db.aulaMinistrada.create({ data: { slotId, instrutoraId, instrutora: nomeDe(instrutora), dia: slot.date, hora: slot.time.slice(0, 5), unidade: slot.unit,
        centavos, anotacao, origem: "admin", registradoPor: req.admin.username, lancamentoId: fechamento?.id ?? null } });
      return { ...criada, noFechamento: !!fechamento };
    }, { isolationLevel: "Serializable" });
    res.status(201).json(aula);
  }));

  router.post(`${root}/:id/corrigir`, rota(async (req, res) => {
    soAdmin(req);
    const id = inteiro(req.params.id);
    const motivo = texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const aula = await db.aulaMinistrada.findUnique({ where: { id } });
      exigir(aula, "Registro não encontrado.", 404);
      const excluida = await db.aulaMinistrada.deleteMany({ where: { id, lancamentoId: aula.lancamentoId } });
      exigir(excluida.count, "O registro mudou. Atualize a tela.", 409);
      if (aula.lancamentoId) {
        const restantes = await db.aulaMinistrada.count({ where: { lancamentoId: aula.lancamentoId } });
        const ajustado = await db.lancamentoFinanceiro.updateMany({ where: { id: aula.lancamentoId, cancelado: false, liquidado: 0 },
          data: { versao: { increment: 1 }, ...(restantes ? { centavos: { decrement: aula.centavos } } : { cancelado: true, chaveFechamento: null }) } });
        exigir(ajustado.count, "O fechamento desta aula já teve pagamento. Estorne a baixa em Contas a pagar antes de corrigir.", 409);
      }
      await auditoriaOperacao(db, req, "instrutora.corrigir-aula", id, { slotId: aula.slotId, instrutoraId: aula.instrutoraId, centavos: aula.centavos, motivo });
    }, { isolationLevel: "Serializable" });
    res.sendStatus(204);
  }));

  router.post(`${root}/fechamentos`, rota(async (req, res) => {
    soAdmin(req);
    const instrutoraId = inteiro(req.body.instrutoraId);
    const lancamento = await prisma.$transaction(db => fecharCiclo(db, { instrutoraId, competencia: req.body.competencia, autor: req.admin.username }), { isolationLevel: "Serializable" });
    res.status(201).json(lancamento);
  }));

  /* Rodada do dia 10. Fecha cada instrutora uma única vez por competência; quem
     tem aula sem valor fica de fora e entra na rodada seguinte à correção. */
  async function fecharAutomaticamente() {
    const competencia = competenciaEncerrada(hojeBR());
    if (competencia < PRIMEIRO_FECHAMENTO_AUTOMATICO) return;
    const { de: gte, ate: lte } = cicloInstrutoras(competencia);
    const pendentes = await prisma.aulaMinistrada.groupBy({ by: ["instrutoraId"], where: { dia: { gte, lte }, lancamentoId: null }, _min: { centavos: true } });
    for (const { instrutoraId, _min } of pendentes) {
      if (!_min.centavos) continue;
      const chave = { competencia, instrutoraId };
      if (await prisma.fechamentoAutomatico.findUnique({ where: { competencia_instrutoraId: chave } })) continue;
      try {
        await prisma.$transaction(async db => {
          await db.fechamentoAutomatico.create({ data: chave });
          await fecharCiclo(db, { instrutoraId, competencia, autor: "sistema" });
        }, { isolationLevel: "Serializable" });
      } catch (error) { console.warn("[fechamento instrutoras]", instrutoraId, competencia, error.code || error.message); }
    }
  }

  return { router, fecharAutomaticamente };
}
