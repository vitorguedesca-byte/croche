// Reservas novas guardam o ID da ficha. Reservas antigas sem vínculo usam
// nome, unidade e, no portal, telefone confirmado durante o acesso.
const SCOPE = Symbol("portalBookingScope");
export const phoneKey = value => {
  let valueDigits = typeof value === "string" ? value.replace(/\D/g, "") : "";
  if (valueDigits.startsWith("55") && valueDigits.length > 11) valueDigits = valueDigits.slice(2);
  return /^\d{10,11}$/.test(valueDigits) ? valueDigits : "";
};

const legacyWhere = client => ({
  clientId: null,
  clientName: client.name,
  ...(client.unit ? { unit: client.unit } : {}),
});
const conflict = (status, message) => Object.assign(new Error(message), { status });

export async function bindPortalBookingScope(prisma, client, { allowUniqueName = false } = {}) {
  const phone = phoneKey(client.phone);
  if (!phone && !allowUniqueName) throw conflict(403, "Peça à escola para conferir o telefone do seu cadastro antes de acessar o portal.");
  const legacy = legacyWhere(client);
  const peers = await prisma.client.findMany({
    where: { name: client.name, ...(client.unit ? { unit: client.unit } : {}) },
    select: { id: true, phone: true },
  });
  const bookings = await prisma.booking.findMany({ where: legacy, select: { phone: true } });
  const ambiguous = peers.some(other => other.id !== client.id && (!phone || phoneKey(other.phone) === phone));
  if (!bookings.length) { client[SCOPE] = null; return; }
  if (ambiguous) throw conflict(403, "Há cadastros com os mesmos dados nesta unidade. Peça à escola para conferir seu cadastro.");
  const phones = phone
    ? [...new Set([client.phone, ...bookings.filter(b => phoneKey(b.phone) === phone).map(b => b.phone)])]
    : undefined;
  client[SCOPE] = { ...legacy, ...(phones ? { phone: { in: phones } } : {}) };
}

export function resolveBookingClient(booking, candidates) {
  if (!booking) return null;
  if (booking.clientId != null) return candidates.find(client => client.id === booking.clientId) || null;
  const local = candidates.filter(client => client.name === booking.clientName && (!client.unit || client.unit === booking.unit));
  if (local.length <= 1) return local[0] || null;
  const phone = phoneKey(booking.phone);
  const matches = local.filter(client => phone && phoneKey(client.phone) === phone);
  return matches.length === 1 ? matches[0] : null;
}

export async function clientForPanelBooking(prisma, booking, { exigirTelefone = false } = {}) {
  if (!booking) return null;
  if (booking.clientId != null) return prisma.client.findUnique({ where: { id: booking.clientId } });
  const candidates = await prisma.client.findMany({ where: { name: booking.clientName } });
  const client = resolveBookingClient(booking, candidates);
  if (exigirTelefone && (!phoneKey(booking.phone) || phoneKey(client?.phone) !== phoneKey(booking.phone))) return null;
  return client;
}

export function bookingWhere(client) {
  if (typeof client === "string") return { clientName: client };
  const legacy = SCOPE in client ? client[SCOPE] : legacyWhere(client);
  return legacy ? { OR: [{ clientId: client.id }, legacy] } : { clientId: client.id };
}

export function ownsPortalBooking(client, booking) {
  if (!booking) return false;
  if (booking.clientId != null) return booking.clientId === client.id;
  const legacy = client[SCOPE];
  return !!legacy && (!legacy.unit || booking.unit === legacy.unit) &&
    booking.clientName === client.name && legacy.phone?.in.includes(booking.phone);
}
