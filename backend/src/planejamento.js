import { dia, exigir, hojeBR, inteiro, rota, texto } from "./operacao.js";

const deslocar = (data, dias) => new Date(Date.parse(data + "T12:00:00Z") + dias * 86400000).toISOString().slice(0, 10);

export function mesSeguinte(data, indice) {
  const d = new Date(dia(data) + "T12:00:00Z");
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + indice + 1, 0));
  ultimo.setUTCDate(Math.min(d.getUTCDate(), ultimo.getUTCDate()));
  return ultimo.toISOString().slice(0, 10);
}

export function parcelasMensais(base, parcelas, serie) {
  const n = inteiro(parcelas ?? 1, 1, 60);
  if (n === 1) return [base];
  exigir(base.tipo === "pagar" && /^[a-f0-9-]{36}$/i.test(serie || ""), "Identificador da recorrência inválido.");
  return Array.from({ length: n }, (_, i) => ({ ...base, serie, parcela: i + 1, parcelas: n,
    vencimento: mesSeguinte(base.vencimento, i), competencia: mesSeguinte(base.competencia + "-01", i).slice(0, 7) }));
}

export function projetar(hoje, saldo, lancamentos, faturas, contas) {
  const linhas = Array.from({ length: 90 }, (_, i) => ({ dia: deslocar(hoje, i), entradas: 0, saidas: 0, abertura: 0 }));
  const porDia = new Map(linhas.map(l => [l.dia, l]));
  const atrasos = { pagar: 0, receber: 0 };
  function incluir(vencimento, tipo, restante) {
    if (restante <= 0) return;
    if (vencimento < hoje) atrasos[tipo] += restante;
    else if (porDia.has(vencimento)) porDia.get(vencimento)[tipo === "pagar" ? "saidas" : "entradas"] += restante;
  }
  for (const l of lancamentos) if (!l.cancelado) incluir(l.vencimento, l.tipo, l.centavos - l.liquidado);
  for (const f of faturas) incluir(f.dueDate, "receber", f.amountCents);
  for (const c of contas) {
    if (c.aberturaEm <= hoje) saldo += c.saldoInicial;
    else if (porDia.has(c.aberturaEm)) porDia.get(c.aberturaEm).abertura += c.saldoInicial;
  }
  const inicial = saldo;
  for (const l of linhas) {
    saldo += l.entradas + l.abertura - l.saidas;
    l.saldo = saldo;
  }
  return { inicial, atrasos, linhas };
}

export function instalarPlanejamento(router, prisma, root) {
  router.get(root + "/previsao", rota(async (_req, res) => {
    const hoje = hojeBR(), fim = deslocar(hoje, 89);
    const [saldo, contas, lancamentos, faturas] = await Promise.all([
      prisma.movimentoFinanceiro.aggregate({ where: { dia: { lte: hoje }, estornadoEm: null }, _sum: { centavos: true } }),
      prisma.contaFinanceira.findMany({ where: { aberturaEm: { lte: fim } }, select: { aberturaEm: true, saldoInicial: true } }),
      prisma.lancamentoFinanceiro.findMany({ where: { cancelado: false, vencimento: { lte: fim }, liquidado: { lt: prisma.lancamentoFinanceiro.fields.centavos } },
        select: { tipo: true, vencimento: true, liquidado: true, centavos: true } }),
      prisma.invoice.findMany({ where: { status: "pendente", dueDate: { lte: fim } }, select: { amountCents: true, dueDate: true } }),
    ]);
    res.json(projetar(hoje, saldo._sum.centavos || 0, lancamentos, faturas, contas));
  }));
  router.post(root + "/lancamentos/:id/encerrar-serie", rota(async (req, res) => {
    const id = inteiro(req.params.id);
    texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const item = await db.lancamentoFinanceiro.findUnique({ where: { id } });
      exigir(item?.serie && item.tipo === "pagar" && !item.cancelado && !item.liquidado, "Selecione uma despesa recorrente sem baixa.", 409);
      const resultado = await db.lancamentoFinanceiro.updateMany({
        where: { serie: item.serie, parcela: { gte: item.parcela }, liquidado: 0, cancelado: false },
        data: { cancelado: true, versao: { increment: 1 } },
      });
      exigir(resultado.count, "Esta série já foi encerrada.", 409);
    });
    res.sendStatus(204);
  }));
}
