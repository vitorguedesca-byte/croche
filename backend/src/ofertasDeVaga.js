import { hojeBR } from "./operacao.js";
import { bindPortalBookingScope, bookingWhere, phoneKey } from "./portalBookingScope.js";
import { tipoMensalista } from "./regrasAula.js";

const duasHoras = 2 * 60 * 60_000;

// O nome já foi filtrado na consulta. Uma segunda unidade não torna a ficha local ambígua.
export function fichaDaFila(fichas, numero, unidade) {
  if (!numero) return null;
  const mesmas = fichas.filter(c => phoneKey(c.phone) === numero);
  const locais = mesmas.filter(c => c.unit === unidade);
  if (locais.length === 1) return locais[0];
  return mesmas.length === 1 && !mesmas[0].unit ? mesmas[0] : null;
}

export function criarOfertasDeVaga({ prisma, feriadoNoDia, emDia }) {
  let rodando = false;

  async function rodada() {
    if (rodando) return;
    rodando = true;
    try {
      const agora = new Date();
      const hoje = hojeBR();
      const horario = agora.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
      if (horario < "08:00" || horario >= "20:00") return;
      const slots = await prisma.slot.findMany({ where: { date: { gte: hoje }, bloqueada: false, waitlist: { some: { ofertaAte: null } } }, select: { id: true, date: true, time: true, unit: true } });
      for (const slot of slots) {
        if (feriadoNoDia(slot.date, slot.unit) || (slot.date === hoje && slot.time.slice(0, 5) <= horario)) continue;
        await prisma.$transaction(async db => {
          const atual = await db.slot.findUnique({ where: { id: slot.id }, select: { capacity: true, bloqueada: true, unit: true, date: true, time: true,
            _count: { select: { bookings: { where: { status: { not: "cancelada" } } } } } } });
          if (!atual || atual.bloqueada || atual.date !== slot.date || atual.time !== slot.time || atual.unit !== slot.unit || atual._count.bookings >= atual.capacity) return;
          const ativa = await db.waitlist.findFirst({ where: { slotId: slot.id, ofertaAte: { gt: agora } }, select: { id: true } });
          if (ativa) return;
          const fila = await db.waitlist.findMany({ where: { slotId: slot.id, ofertaAte: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
          for (const entrada of fila) {
            const numero = phoneKey(entrada.phone);
            if (!numero) continue;
            const fichas = await db.client.findMany({ where: { name: entrada.name }, select: { id: true, name: true, phone: true, status: true, unit: true, plan: true, mensalistaTipo: true, matriculaStatus: true, pin: true } });
            const client = fichaDaFila(fichas, numero, slot.unit);
            if (!client || client.status !== "ativo" || !client.pin || client.matriculaStatus === "pendente" || (client.plan === "mensalista" && tipoMensalista(client) !== "escala")) continue;
            // Inadimplente não marca aula: a vez passa, e o lugar dela na fila fica.
            if (!(await emDia(client.id, db))) continue;
            await bindPortalBookingScope(db, client);
            const reserva = await db.booking.findFirst({ where: { ...bookingWhere(client), slotId: slot.id, status: { not: "cancelada" } }, select: { id: true } });
            if (reserva) continue;
            const duplicada = await db.waitlist.findFirst({ where: { slotId: slot.id, ofertaClientId: client.id }, select: { id: true } });
            if (duplicada) continue;
            await db.waitlist.update({ where: { id: entrada.id }, data: { ofertaClientId: client.id, ofertaAte: new Date(agora.getTime() + duasHoras) } });
            break;
          }
        }, { isolationLevel: "Serializable" }).catch(error => console.warn("[fila de espera]", error.code || error.name));
      }
    } catch (error) { console.warn("[fila de espera]", error.code || error.name); }
    finally { rodando = false; }
  }

  async function ofertasDaAluna(clientId, disponiveis) {
    if (!disponiveis.length) return [];
    const slots = new Map(disponiveis.map(slot => [slot.id, slot]));
    const ofertas = await prisma.waitlist.findMany({ where: { ofertaClientId: clientId, ofertaAte: { gt: new Date() }, slotId: { in: [...slots.keys()] } }, select: { id: true, slotId: true, ofertaAte: true } });
    return ofertas.map(oferta => ({ id: oferta.id, expiraEm: oferta.ofertaAte, slot: slots.get(oferta.slotId) }));
  }

  return { rodada, ofertasDaAluna };
}
