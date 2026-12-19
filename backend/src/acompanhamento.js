import { Router } from "express";
import { auditoriaOperacao, exigir, hojeBR, inteiro, rota, texto } from "./operacao.js";

export function validarMes(valor) {
  exigir(typeof valor === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(valor), "Selecione um mês válido.");
  return valor;
}

export function periodoMes(mes) {
  const gte = new Date(validarMes(mes) + "-01T03:00:00.000Z");
  const lt = new Date(gte);
  lt.setUTCMonth(lt.getUTCMonth() + 1);
  return { gte, lt };
}

export function criarAcompanhamento({ prisma }) {
  const router = Router();
  const metas = "/api/admin/metas/:mes";
  router.get(metas, rota(async (req, res) => {
    const mes = validarMes(req.params.mes);
    res.json({ meta: await prisma.metaMensal.findUnique({ where: { mes } }) });
  }));
  router.put(metas, rota(async (req, res) => {
    const mes = validarMes(req.params.mes);
    const dados = { faturamento: inteiro(req.body.faturamento), despesas: req.body.despesas == null ? null : inteiro(req.body.despesas, 0) };
    await prisma.$transaction(async db => {
      await db.metaMensal.upsert({ where: { mes }, create: { mes, ...dados }, update: dados });
      await auditoriaOperacao(db, req, "metas.salvar", mes, dados);
    });
    res.sendStatus(204);
  }));
  router.delete(metas, rota(async (req, res) => {
    const mes = validarMes(req.params.mes);
    await prisma.$transaction(async db => {
      await db.metaMensal.deleteMany({ where: { mes } });
      await auditoriaOperacao(db, req, "metas.remover", mes, {});
    });
    res.sendStatus(204);
  }));

  const pesquisa = "/api/portal/:key/satisfacao";
  router.get(pesquisa, rota(async (req, res) => {
    const clientId = req.portalClient.id, mes = hojeBR().slice(0, 7);
    const resposta = await prisma.satisfacaoAluna.findUnique({ where: { clientId_mes: { clientId, mes } }, select: { nota: true, comentario: true } });
    res.json({ mes, resposta });
  }));
  router.put(pesquisa, rota(async (req, res) => {
    const { id: clientId, unit, status } = req.portalClient;
    const mes = hojeBR().slice(0, 7);
    exigir(status === "ativo", "Pesquisa disponível para alunas ativas.", 403);
    exigir(req.body.mes === mes, "O mês mudou. Atualize o portal antes de responder.", 409);
    const dados = { nota: inteiro(req.body.nota, 1, 5), comentario: texto(req.body.comentario ?? "", 500, "Comentário", 0) };
    await prisma.satisfacaoAluna.upsert({ where: { clientId_mes: { clientId, mes } },
      create: { clientId, unidade: unit || "", mes, ...dados }, update: dados });
    res.sendStatus(204);
  }));
  router.get("/api/admin/satisfacao", rota(async (req, res) => {
    const mes = validarMes(req.query.mes);
    const respostas = await prisma.satisfacaoAluna.findMany({ where: { mes },
      select: { id: true, nota: true, comentario: true, unidade: true, atualizadoEm: true }, orderBy: { atualizadoEm: "desc" } });
    res.json({ respostas });
  }));
  return router;
}
