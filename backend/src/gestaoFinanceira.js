import { parcelasMensais, instalarPlanejamento } from "./planejamento.js";
import { instalarComparativo } from "./comparativo.js";
import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import multer from "multer";
import { auditoriaOperacao, dia, exigir, hojeBR, inteiro, periodo, rota, texto } from "./operacao.js";

function fonteDeVendas(vendas) {
  const recebimentos = new Map();
  for (const { origem, data, unidade, aluna, tipo, valor } of vendas) {
    const cents = Math.round(valor * 100);
    const atual = recebimentos.get(origem);
    const porTipo = { ...atual?.porTipo, [tipo]: (atual?.porTipo[tipo] || 0) + cents };
    recebimentos.set(origem, { origem, data, unidade, descricao: aluna, tipo: atual?.tipo || tipo, centavos: (atual?.centavos || 0) + cents, porTipo });
  }
  return [...recebimentos.values()].filter(v => v.centavos > 0);
}

const tag = (block, name) => block.match(new RegExp(`<${name}>\\s*([^<\\r\\n]+)`, "i"))?.[1].trim() || "";
const anexar = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single("comprovante");
const tipoComprovante = bytes => {
  const header = bytes?.subarray(0, 8).toString("hex") || "";
  if (header.startsWith("255044462d")) return "application/pdf";
  if (header.startsWith("89504e470d0a1a0a")) return "image/png";
  if (header.startsWith("ffd8ff")) return "image/jpeg";
  return null;
};

export function lerExtratoOfx(conteudo) {
  exigir(typeof conteudo === "string" && conteudo.length <= 2_000_000, "Arquivo OFX inválido ou maior que 2 MB.");
  const blocos = [...conteudo.matchAll(/<(?:STMTRS|CCSTMTRS)>([\s\S]*?)<\/(?:STMTRS|CCSTMTRS)>/gi)];
  exigir(blocos.length === 1, "Importe um extrato OFX com uma única conta.");
  const extrato = blocos[0][1];
  exigir(tag(extrato, "CURDEF").toUpperCase() === "BRL", "Importe um extrato em reais.");
  const conta = tag(extrato, "ACCTID");
  exigir(conta, "O extrato precisa identificar a conta de origem.");
  const hash = value => createHash("sha256").update(value).digest("hex");
  const linhas = new Map();
  for (const [, bloco] of extrato.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)) {
    const data = tag(bloco, "DTPOSTED").match(/^(\d{4})(\d{2})(\d{2})/);
    const valor = tag(bloco, "TRNAMT");
    const fitid = tag(bloco, "FITID");
    exigir(data && fitid && /^[+-]?\d+(?:[.,]\d{1,2})?$/.test(valor), "O extrato contém uma linha sem data, valor ou identificador válido.");
    const centavos = inteiro(Math.round(Number(valor.replace(",", ".")) * 100), -999_999_999);
    if (!centavos) continue;
    const chave = hash(fitid);
    const linha = { chave, dia: dia(data.slice(1).join("-")), centavos, descricao: (tag(bloco, "MEMO") || tag(bloco, "NAME") || tag(bloco, "TRNTYPE") || "Movimento bancário").slice(0, 250) };
    exigir(!linhas.has(chave) || JSON.stringify(linhas.get(chave)) === JSON.stringify(linha), "O extrato contém movimentos diferentes com o mesmo identificador.");
    linhas.set(chave, linha);
  }
  exigir(linhas.size > 0 && linhas.size <= 5000, "O extrato precisa ter de 1 a 5.000 movimentos com valor.");
  return { identificador: hash([tag(extrato, "BANKID"), tag(extrato, "BRANCHID"), conta].join("|")), linhas: [...linhas.values()] };
}

export function criarGestaoFinanceira({ prisma, carregarVendas, estimarMensalidades }) {
  const router = Router();
  const root = "/api/gestao-financeira";
  instalarPlanejamento(router, { prisma, root, estimarMensalidades,
    recebimentos: async (de, ate) => fonteDeVendas((await carregarVendas(de, ate)).itens) });
  instalarComparativo(router, { prisma, carregarVendas, root });
  const contaSelect = { id: true, nome: true, aberturaEm: true, saldoInicial: true };
  const buscarConta = async (db, id, data) => {
    const conta = await db.contaFinanceira.findUnique({ where: { id: inteiro(id) }, select: contaSelect });
    exigir(conta && conta.aberturaEm <= data, "Selecione uma conta aberta na data informada.");
    return conta;
  };
  const limiteMovimento = async (db, body, lancamento) => {
    const centavos = inteiro(body.centavos);
    const pagoEm = dia(body.dia);
    exigir(pagoEm <= hojeBR(), "A data da baixa não pode estar no futuro.");
    const conta = await buscarConta(db, body.contaId, pagoEm);
    const forma = texto(body.forma, 40, "Forma de pagamento");
    const versao = inteiro(body.versao, 0);
    const atualizado = await db.lancamentoFinanceiro.updateMany({ where: { id: lancamento.id, versao, cancelado: false, liquidado: { lte: lancamento.centavos - centavos } }, data: { liquidado: { increment: centavos }, versao: { increment: 1 } } });
    exigir(atualizado.count, "Saldo insuficiente no lançamento ou baixa efetuada ao mesmo tempo.", 409);
    return { contaId: conta.id, dia: pagoEm, forma, centavos: lancamento.tipo === "pagar" ? -centavos : centavos, lancamentoId: lancamento.id };
  };

  router.get(root, rota(async (req, res) => {
    const range = periodo(req.query);
    const [contas, lancamentos, movimentos, saldoAnterior, linhas, faturas, vendas, turmas, custoAulas, pixPendentes, aulasPendentes] = await Promise.all([
      prisma.contaFinanceira.findMany({ select: contaSelect, orderBy: { nome: "asc" } }),
      prisma.lancamentoFinanceiro.findMany({ where: { OR: [{ vencimento: range }, { cancelado: false, vencimento: { lt: range.gte }, liquidado: { lt: prisma.lancamentoFinanceiro.fields.centavos } }] }, orderBy: [{ vencimento: "asc" }, { id: "desc" }] }),
      prisma.movimentoFinanceiro.findMany({ where: { dia: range }, include: { extrato: { select: { id: true } }, comprovante: { select: { movimentoId: true } }, lancamento: { select: { descricao: true, unidade: true, categoria: true } } }, orderBy: [{ dia: "desc" }, { id: "desc" }] }),
      prisma.movimentoFinanceiro.groupBy({ by: ["contaId"], where: { dia: { lt: range.gte }, estornadoEm: null }, _sum: { centavos: true } }),
      prisma.linhaExtrato.findMany({ where: { dia: range }, orderBy: [{ dia: "desc" }, { id: "desc" }] }),
      prisma.invoice.findMany({ where: { status: "pendente", dueDate: { lte: range.lte }, amountCents: { gt: 0 } }, select: { id: true, competencia: true, amountCents: true, dueDate: true, client: { select: { name: true, unit: true } } }, orderBy: { dueDate: "asc" } }),
      carregarVendas(range.gte, range.lte),
      prisma.slot.findMany({ where: { date: range, bloqueada: false }, select: { unit: true, capacity: true, _count: { select: { bookings: { where: { status: { in: ["confirmada", "concluida"] } } } } } } }),
      prisma.aulaMinistrada.groupBy({ by: ["unidade"], where: { dia: range }, _sum: { centavos: true } }),
      prisma.pixAlerta.count({ where: { resolvidoAt: null } }),
      req.admin.role === "admin" ? prisma.aulaMinistrada.count({ where: { lancamentoId: null } }) : null,
    ]);
    const matriculas = fonteDeVendas(vendas.itens);
    const vinculados = matriculas.length ? await prisma.movimentoFinanceiro.findMany({
      where: { origem: { in: matriculas.map(m => m.origem) }, estornadoEm: null },
      select: { origem: true, contaId: true },
    }) : [];
    const contasPorOrigem = new Map(vinculados.map(m => [m.origem, m.contaId]));
    const recebimentos = matriculas.map(m => ({ ...m, registrado: contasPorOrigem.has(m.origem), contaId: contasPorOrigem.get(m.origem) ?? null }));
    const caixa = movimentos.filter(m => !m.estornadoEm && !m.referencia);
    const unidades = new Map();
    const indicador = unidade => {
      const nome = unidade || "Sem unidade";
      if (!unidades.has(nome)) unidades.set(nome, { unidade: nome, vagas: 0, reservas: 0, receita: 0, custoAulas: 0 });
      return unidades.get(nome);
    };
    for (const turma of turmas) {
      const unidade = indicador(turma.unit);
      unidade.vagas += turma.capacity;
      unidade.reservas += turma._count.bookings;
    }
    for (const v of recebimentos) indicador(v.unidade).receita += v.centavos;
    for (const m of caixa.filter(m => m.centavos > 0 && !m.origem)) indicador(m.lancamento?.unidade).receita += m.centavos;
    for (const a of custoAulas) indicador(a.unidade).custoAulas += a._sum.centavos || 0;
    res.json({ contas, lancamentos, movimentos, saldoAnterior, linhas, faturas, recebimentos,
      indicadores: [...unidades.values()].sort((a, b) => a.unidade.localeCompare(b.unidade)),
      pendencias: { pixPendentes, aulasPendentes },
      caixa: {
      entradas: matriculas.reduce((sum, m) => sum + m.centavos, 0) + caixa.filter(m => m.centavos > 0 && !m.origem).reduce((sum, m) => sum + m.centavos, 0),
      saidas: -caixa.filter(m => m.centavos < 0).reduce((sum, m) => sum + m.centavos, 0),
    } });
  }));

  router.post(`${root}/contas`, rota(async (req, res) => {
    const { nome, aberturaEm, saldoInicial } = req.body;
    res.status(201).json(await prisma.contaFinanceira.create({ data: {
      nome: texto(nome, 80, "Nome da conta"), aberturaEm: dia(aberturaEm), saldoInicial: inteiro(saldoInicial, -999_999_999),
    }, select: contaSelect }));
  }));

  router.post(`${root}/lancamentos`, rota(async (req, res) => {
    const { tipo, descricao, contato, categoria, unidade, vencimento, competencia, centavos } = req.body;
    exigir(["pagar", "receber"].includes(tipo), "Selecione contas a pagar ou a receber.");
    const parcelas = parcelasMensais({ tipo,
      descricao: texto(descricao, 180, "Descrição"), contato: texto(contato, 120, "Contato", 0), categoria: texto(categoria, 70, "Categoria"),
      unidade: texto(unidade, 100, "Unidade", 0), vencimento: dia(vencimento), competencia: dia(`${competencia}-01`).slice(0, 7),
      centavos: inteiro(centavos), criadoPor: req.admin.username,
    }, req.body.parcelas, req.body.serie);
    const primeiro = await prisma.$transaction(async db => {
      let inicial;
      for (const data of parcelas) {
        const item = await db.lancamentoFinanceiro.create({ data });
        inicial ??= item;
      }
      return inicial;
    }, { timeout: 15000 });
    res.status(201).json(primeiro);
  }));

  router.post(`${root}/lancamentos/:id/cancelar`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const motivo = texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const result = await db.lancamentoFinanceiro.updateMany({ where: { id, cancelado: false, liquidado: 0 }, data: { cancelado: true, versao: { increment: 1 }, chaveFechamento: null } });
      exigir(result.count, "Somente lançamentos abertos e sem baixas podem ser cancelados.", 409);
      await db.aulaMinistrada.updateMany({ where: { lancamentoId: id }, data: { lancamentoId: null } });
      await auditoriaOperacao(db, req, "financeiro.cancelar", id, { motivo });
    });
    res.sendStatus(204);
  }));

  router.post(`${root}/lancamentos/:id/baixar`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const movimento = await prisma.$transaction(async db => {
      const lancamento = await db.lancamentoFinanceiro.findUnique({ where: { id } });
      exigir(lancamento && !lancamento.cancelado, "Lançamento indisponível.", 404);
      const dados = await limiteMovimento(db, req.body, lancamento);
      return db.movimentoFinanceiro.create({ data: { ...dados, criadoPor: req.admin.username } });
    });
    res.status(201).json(movimento);
  }));

  router.post(`${root}/movimentos/:id/comprovante`, (req, res, next) => anexar(req, res, error => {
    if (error) return res.status(400).json({ error: "Envie um comprovante de até 2 MB." });
    next();
  }), rota(async (req, res) => {
    const movimentoId = inteiro(req.params.id);
    const arquivo = req.file?.buffer;
    const mime = tipoComprovante(arquivo);
    exigir(mime, "Envie um comprovante em PDF, PNG ou JPEG.");
    await prisma.$transaction(async db => {
      const movimento = await db.movimentoFinanceiro.findUnique({ where: { id: movimentoId }, select: { estornadoEm: true } });
      exigir(movimento && !movimento.estornadoEm, "Movimento indisponível.", 404);
      const dados = { mime, arquivo, enviadoPor: req.admin.username };
      await db.comprovanteFinanceiro.upsert({ where: { movimentoId }, create: { movimentoId, ...dados }, update: { ...dados, enviadoEm: new Date() } });
      await auditoriaOperacao(db, req, "financeiro.anexar", movimentoId, { mime });
    }, { isolationLevel: "Serializable" });
    res.sendStatus(204);
  }));

  router.get(`${root}/movimentos/:id/comprovante`, rota(async (req, res) => {
    const anexo = await prisma.comprovanteFinanceiro.findUnique({ where: { movimentoId: inteiro(req.params.id) } });
    exigir(anexo, "Comprovante não encontrado.", 404);
    const extensao = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" }[anexo.mime];
    res.type(anexo.mime).attachment(`comprovante-${anexo.movimentoId}.${extensao}`).set("X-Content-Type-Options", "nosniff").send(Buffer.from(anexo.arquivo));
  }));

  router.post(`${root}/recebimentos`, rota(async (req, res) => {
    const origem = texto(req.body.origem, 60, "Recebimento");
    const data = dia(req.body.dataOrigem);
    const [{ itens }, conta] = await Promise.all([carregarVendas(data, data), buscarConta(prisma, req.body.contaId, data)]);
    const venda = fonteDeVendas(itens).find(v => v.origem === origem);
    exigir(venda, "Recebimento não encontrado.", 404);
    await prisma.movimentoFinanceiro.create({ data: { origem, contaId: conta.id, centavos: venda.centavos, dia: data, forma: "Recebimento escolar", criadoPor: req.admin.username } });
    res.sendStatus(204);
  }));

  router.post(`${root}/movimentos/:id/estornar`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const motivo = texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const mov = await db.movimentoFinanceiro.findUnique({ where: { id }, include: { extrato: true } });
      exigir(mov && !mov.estornadoEm && !mov.extrato, "Este movimento não pode ser estornado. Confira se há conciliação vinculada.", 409);
      if (mov.origem) {
        await db.movimentoFinanceiro.delete({ where: { id } });
        await auditoriaOperacao(db, req, "financeiro.desvincular-venda", id, { origem: mov.origem, contaId: mov.contaId, motivo });
        return;
      }
      const where = mov.referencia ? { referencia: mov.referencia } : { id };
      const ids = await db.movimentoFinanceiro.findMany({ where, select: { id: true, extrato: { select: { id: true } } } });
      exigir(!ids.some(row => row.extrato), "Desfaça a conciliação dos dois lados antes de estornar a transferência.", 409);
      const result = await db.movimentoFinanceiro.updateMany({ where: { ...where, estornadoEm: null, extrato: null }, data: { estornadoEm: new Date(), estornadoPor: req.admin.username, motivoEstorno: motivo } });
      exigir(result.count === ids.length, "Outro usuário alterou o movimento. Atualize a tela.", 409);
      if (mov.lancamentoId) await db.lancamentoFinanceiro.update({ where: { id: mov.lancamentoId }, data: { liquidado: { decrement: Math.abs(mov.centavos) }, versao: { increment: 1 } } });
    }, { isolationLevel: "Serializable" });
    res.sendStatus(204);
  }));

  router.post(`${root}/transferencias`, rota(async (req, res) => {
    const { origem, destino, dia: data, centavos: valor } = req.body;
    const centavos = inteiro(valor);
    const pagoEm = dia(data);
    exigir(pagoEm <= hojeBR(), "A data da transferência não pode estar no futuro.");
    const [de, para] = await Promise.all([buscarConta(prisma, origem, pagoEm), buscarConta(prisma, destino, pagoEm)]);
    exigir(de.id !== para.id, "Selecione duas contas diferentes.");
    const dados = { dia: pagoEm, forma: "Transferência entre contas", criadoPor: req.admin.username, referencia: randomUUID() };
    await prisma.$transaction(async db => {
      await db.movimentoFinanceiro.create({ data: { ...dados, centavos: -centavos, contaId: de.id } });
      await db.movimentoFinanceiro.create({ data: { ...dados, centavos, contaId: para.id } });
    });
    res.sendStatus(204);
  }));

  router.post(`${root}/extrato`, rota(async (req, res) => {
    const { identificador, linhas } = lerExtratoOfx(req.body.ofx);
    const contaId = inteiro(req.body.contaId);
    const result = await prisma.$transaction(async db => {
      const conta = await buscarConta(db, contaId, linhas.reduce((menor, m) => menor < m.dia ? menor : m.dia, linhas[0].dia));
      const vinculo = await db.contaFinanceira.updateMany({ where: { id: conta.id, OR: [{ extratoIdentificador: null }, { extratoIdentificador: identificador }] }, data: { extratoIdentificador: identificador } });
      exigir(vinculo.count, "O arquivo pertence a outra conta bancária.", 409);
      const existentes = await db.linhaExtrato.findMany({ where: { contaId, chave: { in: linhas.map(linha => linha.chave) } }, select: { chave: true, dia: true, centavos: true } });
      const doArquivo = new Map(linhas.map(linha => [linha.chave, linha]));
      exigir(existentes.every(linha => linha.dia === doArquivo.get(linha.chave).dia && linha.centavos === doArquivo.get(linha.chave).centavos), "O extrato traz valores ou datas divergentes para movimentos já importados.", 409);
      return db.linhaExtrato.createMany({ data: linhas.map(linha => ({ ...linha, contaId, importadoPor: req.admin.username })), skipDuplicates: true });
    });
    res.status(201).json({ importados: result.count, repetidos: linhas.length - result.count });
  }));

  router.post(`${root}/extrato/:id/conciliar`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    await prisma.$transaction(async db => {
      const linha = await db.linhaExtrato.findUnique({ where: { id } });
      exigir(linha && !linha.movimentoId, "Linha já conciliada ou indisponível.", 409);
      let movimento;
      if (req.body.origem) {
        const origem = texto(req.body.origem, 60, "Recebimento");
        const { itens } = await carregarVendas(dia(req.body.dataOrigem), req.body.dataOrigem, db);
        const venda = fonteDeVendas(itens).find(v => v.origem === origem);
        exigir(venda && venda.centavos === linha.centavos, "O valor da venda precisa coincidir com o extrato.", 409);
        movimento = await db.movimentoFinanceiro.create({ data: { origem, origemImportada: true, contaId: linha.contaId, centavos: linha.centavos, dia: linha.dia, forma: "Recebimento escolar", criadoPor: req.admin.username } });
      } else {
        movimento = await db.movimentoFinanceiro.findUnique({ where: { id: inteiro(req.body.movimentoId) } });
        exigir(movimento && !movimento.estornadoEm && movimento.contaId === linha.contaId && movimento.centavos === linha.centavos, "Selecione uma baixa de mesmo valor e conta.", 409);
      }
      const result = await db.linhaExtrato.updateMany({ where: { id, movimentoId: null }, data: { movimentoId: movimento.id, conciliadoEm: new Date(), conciliadoPor: req.admin.username } });
      exigir(result.count, "Linha conciliada em outra sessão. Atualize a tela.", 409);
      await auditoriaOperacao(db, req, "financeiro.conciliar", id, { movimentoId: movimento.id });
    }, { isolationLevel: "Serializable" });
    res.sendStatus(204);
  }));

  router.post(`${root}/extrato/:id/desconciliar`, rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const motivo = texto(req.body.motivo, 250, "Motivo", 3);
    await prisma.$transaction(async db => {
      const linha = await db.linhaExtrato.findUnique({ where: { id }, include: { movimento: true } });
      exigir(linha?.movimento, "Linha sem conciliação.", 409);
      const result = await db.linhaExtrato.updateMany({ where: { id, movimentoId: linha.movimentoId }, data: { movimentoId: null, conciliadoPor: null, conciliadoEm: null } });
      exigir(result.count, "Conciliação alterada. Atualize a tela.", 409);
      if (linha.movimento.origemImportada) await db.movimentoFinanceiro.delete({ where: { id: linha.movimentoId } });
      await auditoriaOperacao(db, req, "financeiro.desconciliar", id, { movimentoId: linha.movimentoId, motivo });
    });
    res.sendStatus(204);
  }));

  return router;
}
