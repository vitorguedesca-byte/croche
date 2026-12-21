import { phoneKey } from "./portalBookingScope.js";

const duplicate = () => Object.assign(new Error("Já existe um cadastro dessa aluna nesta unidade. Abra a ficha existente para editar ou reativar."), { status: 409 });

// O índice auxilia a leitura serializável, inclusive quando o CPF ainda não
// existe. Cadastros legados com CPF repetido permanecem como foram gravados.
export async function withEnrollment(prisma, action) {
  for (let retry = 0; ; retry++) {
    try {
      return await prisma.$transaction(action, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error.code !== "P2034" || retry >= 3) throw error;
    }
  }
}

export async function findEnrollment(db, { cpf, name, phone, unit, id }) {
  const where = {
    OR: [{ unit }, { unit: null }, { unit: "" }],
    ...(id == null ? {} : { id: { not: id } }),
  };
  if (cpf) {
    const byCpf = await db.client.findFirst({ where: { ...where, cpf }, orderBy: { id: "asc" } });
    if (byCpf) return byCpf;
  }

  const key = phoneKey(phone);
  if (!name || !key) return null;
  const byName = await db.client.findMany({ where: { ...where, name, ...(cpf ? { cpf: null } : {}) }, orderBy: { id: "asc" } });
  return byName.find(client => phoneKey(client.phone) === key) || null;
}

export async function createEnrollment(db, data) {
  if (await findEnrollment(db, data)) throw duplicate();
  return db.client.create({ data });
}

export async function checkEnrollmentChange(db, before, changes) {
  const after = { ...before, ...changes };
  if (["cpf", "unit", "name", "phone"].every(field => (before[field] || "") === (after[field] || ""))) return;
  if (await findEnrollment(db, after)) throw duplicate();
}

export async function portalEnrollments(prisma, cpfRaw) {
  const cpf = typeof cpfRaw === "string" ? cpfRaw.replace(/\D/g, "") : "";
  if (cpf.length !== 11) return [];
  return prisma.client.findMany({ where: { cpf }, orderBy: { id: "asc" } });
}

/* A aluna já é mensalista em outra unidade? Devolve o nome dessa unidade (ou
   "outra unidade"), ou null. Serve para o portal não convidar a ficha avulsa
   dela a se matricular de novo — taxa e 1ª mensalidade cobradas outra vez.
   `fichas` são as fichas do mesmo CPF (portalEnrollments). */
export function mensalistaEmOutraFicha(fichas, client) {
  const outra = (fichas || []).find((c) => c.id !== client?.id && c.plan === "mensalista" && c.status !== "cancelado");
  return outra ? outra.unit || "outra unidade" : null;
}

/* As outras fichas da aluna (mesmo CPF) em OUTRA unidade. Crédito de
   reposição, aula extra paga e aula de presente só se marcam na unidade da
   ficha onde nasceram; o portal usa esta lista para avisar o que ela tem lá. */
export function fichasEmOutraUnidade(fichas, client) {
  return (fichas || []).filter((c) => c.id !== client?.id && c.unit && c.unit !== client?.unit);
}

/* Só entra no aviso a unidade em que sobrou alguma coisa para marcar. */
export function beneficiosParaAvisar(lista) {
  return (lista || []).filter((b) => b.creditos > 0 || b.extra > 0 || b.presentes > 0);
}

export function selectPortalEnrollment(clients, unit) {
  if (unit) return clients.find(client => client.unit === unit) || null;
  if (new Set(clients.map(client => client.unit)).size > 1) {
    throw Object.assign(new Error("Escolha a unidade que deseja acessar."), { status: 409 });
  }
  return clients[0] || null;
}
