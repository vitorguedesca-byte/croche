import { calcularPermanencia } from "./permanencia.js";
import { dia, exigir, hojeBR, rota } from "./operacao.js";

export function mesesDoRelatorio(mes, hoje = hojeBR()) {
  exigir(typeof mes === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(mes) && mes <= hoje.slice(0, 7), "Escolha um mês até o mês atual.");
  const inicio = new Date(dia(mes + "-01") + "T12:00:00Z");
  return [0, -1].map(delta => {
    const fim = new Date(inicio);
    fim.setUTCMonth(fim.getUTCMonth() + delta + 1, 0);
    const ultimo = fim.toISOString().slice(0, 10);
    return { de: ultimo.slice(0, 7) + "-01", ate: ultimo > hoje ? hoje : ultimo };
  });
}

export function indicadores({ de, ate }, vendas, despesas, faturas, hoje) {
  const periodo = vendas.filter(item => item.data >= de && item.data <= ate);
  const faturamento = periodo.reduce((s, item) => s + Math.round(item.valor * 100), 0);
  const saidas = despesas.reduce((s, mov) => mov.dia >= de && mov.dia <= ate ? s - mov.centavos : s, 0);
  const vencidas = faturas.filter(f => f.dueDate >= de && f.dueDate <= ate && f.dueDate < hoje);
  const soma = itens => itens.reduce((s, f) => s + f.amountCents, 0);
  const abertas = vencidas.filter(f => f.status === "pendente");
  const total = soma(vencidas), atraso = soma(abertas);
  return { de, ate, faturamento, despesas: saidas, resultado: faturamento - saidas,
    atraso, vencidas: abertas.length, inadimplencia: total ? 100 * atraso / total : null,
    matriculas: new Set(periodo.filter(item => item.tipo === "matricula").map(item => item.clientId ?? item.origem)).size };
}

export function relatorioMensal({ prisma, carregarVendas }) {
  return rota(async (req, res) => {
    exigir(req.admin?.role === "admin", "Acesso restrito à administração.", 403);
    const hoje = hojeBR();
    const [atual, anterior] = mesesDoRelatorio(req.query.mes, hoje);
    const periodo = { gte: anterior.de, lte: atual.ate };
    const [vendas, despesas, faturas, permanencia] = await Promise.all([
      carregarVendas(anterior.de, atual.ate),
      prisma.movimentoFinanceiro.findMany({ where: { dia: periodo, estornadoEm: null, referencia: null, centavos: { lt: 0 } }, select: { dia: true, centavos: true } }),
      prisma.invoice.findMany({ where: { dueDate: periodo, status: { in: ["pendente", "pago"] }, amountCents: { gt: 0 } }, select: { dueDate: true, amountCents: true, status: true } }),
      calcularPermanencia(prisma, req.query.mes),
    ]);
    const resumo = p => indicadores(p, vendas.itens, despesas, faturas, hoje);
    res.json({ hoje, permanencia, atual: resumo(atual), anterior: resumo(anterior) });
  });
}
