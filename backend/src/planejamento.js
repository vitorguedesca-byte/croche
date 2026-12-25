import { cicloInstrutoras, dia, exigir, hojeBR, inteiro, rota, texto } from "./operacao.js";
import { competenciaDaAula } from "./aulasMinistradas.js";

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

/* As estimativas (mensalidades que ainda não foram emitidas) saem numa coluna
   própria: a tela mostra e deixa somar, mas elas não são um valor lançado. */
export function projetar(hoje, saldo, lancamentos, faturas, contas, estimativas = []) {
  const linhas = Array.from({ length: 90 }, (_, i) => ({ dia: deslocar(hoje, i), entradas: 0, saidas: 0, abertura: 0, estimadas: 0 }));
  const porDia = new Map(linhas.map(l => [l.dia, l]));
  const atrasos = { pagar: 0, receber: 0 };
  function incluir(vencimento, tipo, restante) {
    if (restante <= 0) return;
    if (vencimento < hoje) atrasos[tipo] += restante;
    else if (porDia.has(vencimento)) porDia.get(vencimento)[tipo === "pagar" ? "saidas" : "entradas"] += restante;
  }
  for (const l of lancamentos) if (!l.cancelado) incluir(l.vencimento, l.tipo, l.centavos - l.liquidado);
  for (const f of faturas) incluir(f.dueDate, "receber", f.amountCents);
  for (const e of estimativas) if (porDia.has(e.dueDate)) porDia.get(e.dueDate).estimadas += e.amountCents;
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

// Aula dada e ainda não fechada já é dívida com a instrutora: vence no dia 10 do ciclo dela.
export function provisaoDasAulas(aulas) {
  return aulas.map(a => ({ tipo: "pagar", vencimento: cicloInstrutoras(competenciaDaAula(a.dia)).vencimento, liquidado: 0, centavos: a.centavos }));
}

export function instalarPlanejamento(router, { prisma, root, recebimentos, estimarMensalidades }) {
  async function semVinculo(de, ate) {
    const [itens, vinculados] = await Promise.all([recebimentos(de, ate), prisma.movimentoFinanceiro.findMany({ where: { origem: { not: null }, estornadoEm: null }, select: { origem: true } })]);
    const comConta = new Set(vinculados.map(m => m.origem));
    return itens.reduce((s, v) => comConta.has(v.origem) ? s : s + v.centavos, 0);
  }
  router.get(root + "/previsao", rota(async (_req, res) => {
    const hoje = hojeBR(), fim = deslocar(hoje, 89);
    const [porConta, contas, lancamentos, faturas, aulas, estimativas] = await Promise.all([
      prisma.movimentoFinanceiro.groupBy({ by: ["contaId"], where: { dia: { lte: hoje }, estornadoEm: null }, _sum: { centavos: true } }),
      prisma.contaFinanceira.findMany({ where: { aberturaEm: { lte: fim } }, select: { id: true, nome: true, aberturaEm: true, saldoInicial: true }, orderBy: { nome: "asc" } }),
      prisma.lancamentoFinanceiro.findMany({ where: { cancelado: false, vencimento: { lte: fim }, liquidado: { lt: prisma.lancamentoFinanceiro.fields.centavos } },
        select: { tipo: true, vencimento: true, liquidado: true, centavos: true } }),
      prisma.invoice.findMany({ where: { status: "pendente", dueDate: { lte: fim } }, select: { amountCents: true, dueDate: true } }),
      prisma.aulaMinistrada.findMany({ where: { lancamentoId: null, centavos: { gt: 0 } }, select: { dia: true, centavos: true } }),
      estimarMensalidades(hoje, fim),
    ]);
    const movimentado = new Map(porConta.map(m => [m.contaId, m._sum.centavos || 0]));
    const abertas = contas.filter(c => c.aberturaEm <= hoje);
    /* Mensalidade recebida que ninguém vinculou a uma conta não aparece em
       saldo nenhum, mas o dinheiro entrou. Só conta a partir da abertura da
       primeira conta: antes disso já está no saldo inicial. */
    const inicio = abertas.map(c => c.aberturaEm).sort()[0];
    const semConta = inicio ? await semVinculo(inicio, hoje) : 0;
    const provisao = provisaoDasAulas(aulas);
    res.json({ ...projetar(hoje, [...movimentado.values()].reduce((s, v) => s + v, 0), [...lancamentos, ...provisao], faturas, contas, estimativas),
      contas: abertas.map(c => ({ id: c.id, nome: c.nome, saldo: c.saldoInicial + (movimentado.get(c.id) || 0) })),
      semConta, aulasAbertas: provisao.reduce((s, a) => s + a.centavos, 0) });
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
