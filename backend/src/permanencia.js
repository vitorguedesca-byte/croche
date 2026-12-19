import { periodoMes } from "./acompanhamento.js";

const matriculada = c => c?.status === "ativo" && !["pendente", "devolvida"].includes(c.matriculaStatus) &&
  (c.plan === "mensalista" || ["paga", "convertida"].includes(c.matriculaStatus));

export function permanencia(fichas, eventos, intervalo) {
  // Reconstrói os dois cortes a partir da situação atual, inclusive após reativações.
  const estado = new Map(fichas.map(c => [c.id, { ...c }]));
  function retroceder(e) {
    if (e.action === "criado") return estado.delete(e.entityId);
    const ficha = estado.get(e.entityId) || {};
    for (const [campo, mudanca] of Object.entries(e.changes)) ficha[campo] = mudanca.before;
    estado.set(e.entityId, ficha);
  }
  const ativas = corte => new Set([...estado].filter(([, c]) => matriculada(c) && (!c.createdAt || c.createdAt < corte)).map(([id]) => id));
  for (const e of eventos) if (e.createdAt >= intervalo.lt) retroceder(e);
  const fim = ativas(intervalo.lt);
  const canceladas = new Set([...estado].filter(([, c]) => c.status === "cancelado").map(([id]) => id));
  for (const e of eventos) if (e.createdAt < intervalo.lt && e.createdAt >= intervalo.gte) retroceder(e);
  const inicio = ativas(intervalo.gte);
  const retidas = [...inicio].filter(id => fim.has(id)).length;
  return { inicio: inicio.size, fim: fim.size, retidas, cancelamentos: [...inicio].filter(id => canceladas.has(id)).length, entradas: fim.size - retidas, saidas: inicio.size - retidas };
}

export async function calcularPermanencia(prisma, mes) {
  const intervalo = periodoMes(mes);
  const [fichas, eventos] = await Promise.all([
    prisma.client.findMany({ select: { id: true, status: true, plan: true, matriculaStatus: true, createdAt: true } }),
    prisma.dataAudit.findMany({ where: { entity: "client", createdAt: { gte: intervalo.gte } },
      select: { entityId: true, action: true, changes: true, createdAt: true }, orderBy: { id: "desc" } }),
  ]);
  return permanencia(fichas, eventos, intervalo);
}
