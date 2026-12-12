/* GRADE CONTÍNUA DA MENSALISTA FIXA (Vitor, 06/12/2026).

   A grade da aluna fixa não tem mais fim. Antes ela nascia com 12 meses (ou 52
   semanas, na replicação da turma) e simplesmente acabava: na semana 53 a aluna
   sumia da agenda sem ninguém ter tirado. Agora uma rodada diária mantém sempre
   HORIZONTE_MESES de aulas à frente — a grade "anda" junto com o calendário.

   As aulas continuam sendo linhas de Booking, uma por data, de propósito: todas
   as regras do sistema (feriado, turma fechada, lotação, aula liberada,
   reposição, pacote, presença) já trabalham em cima delas. A rodada só estende o
   que JÁ existe e aplica as mesmas regras da grade inicial:

   · só mensalista FIXA e não cancelada (escala marca aula por aula);
   · só o padrão VIVO: unidade + dia da semana + horário com pelo menos uma aula
     de plano de pé daqui para frente. Tirou a aluna de todas as aulas futuras
     daquele horário (troca de horário, saída) → o padrão para de andar;
   · continua a partir da ÚLTIMA data do padrão, inclusive a liberada — aula que
     ela liberou não volta;
   · feriado fechado é pulado sem criar aula; turma fechada, lotada ou com choque
     de horário vira pulo (log), como na grade inicial;
   · se a aluna tiver mais padrões vivos do que o plano dela (1x com dois
     horários fixos), nada é estendido: é erro de cadastro, e multiplicá-lo
     para sempre seria pior. Fica no log para a escola arrumar. */

export const HORIZONTE_MESES = 12;

export function criarGradeContinua(d) {
  const diaSemana = (iso) => new Date(iso + "T00:00Z").getUTCDay();

  async function estenderAluna(client, hoje, fim) {
    const futuras = await d.prisma.booking.findMany({
      where: { ...d.bookingWhere(client), paymentMethod: d.PGTO_PLANO, date: { gte: hoje } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    });
    const padroes = new Map();
    for (const b of futuras) {
      const time = d.hhmm(b.time);
      if (!time || !b.date) continue;
      const k = `${b.unit}|${diaSemana(b.date)}|${time}`;
      const p = padroes.get(k) || { unit: b.unit, time, ultima: null, viva: false, itens: [] };
      if (!p.ultima || b.date >= p.ultima.date) p.ultima = b;
      if (b.status !== "cancelada") p.viva = true;
      p.itens.push(b);
      padroes.set(k, p);
    }
    const vivos = [...padroes.values()].filter((p) => p.viva);
    const r = { criadas: 0, pulos: [] };
    if (!vivos.length) return r;
    if (client.weeklyFreq && vivos.length > client.weeklyFreq) {
      console.warn(`[grade contínua] ${client.name}: ${vivos.length} horários fixos para um plano de ${client.weeklyFreq}x — não estendi. Confira a grade dela.`);
      return r;
    }

    for (const p of vivos) {
      const ult = p.ultima;
      let inicio = d.addDays(ult.date, 7);
      if (inicio >= fim) continue;

      const slotBase = await d.prisma.slot.findUnique({ where: { id: ult.slotId } });
      let slotSeriesId = slotBase?.seriesId || null;
      if (slotBase && !slotSeriesId) {
        slotSeriesId = d.uuid();
        await d.prisma.slot.update({ where: { id: slotBase.id }, data: { seriesId: slotSeriesId } });
      }
      /* Aulas antigas sem série ganham uma agora, junto com as novas: assim o
         painel enxerga tudo como UMA grade (notificação única, "excluir os
         demais desta série" alcança as datas que a rodada criou). */
      let bookingSeriesId = ult.seriesId || null;
      if (!bookingSeriesId) {
        bookingSeriesId = d.uuid();
        const semSerie = p.itens.filter((b) => !b.seriesId).map((b) => b.id);
        if (semSerie.length) await d.prisma.booking.updateMany({ where: { id: { in: semSerie } }, data: { seriesId: bookingSeriesId } });
      }

      for (let date = inicio; date < fim; date = d.addDays(date, 7)) {
        const pulo = (motivo) => r.pulos.push({ client: client.name, date, time: p.time, unit: p.unit, motivo });
        if (d.feriadoNoDia(date, p.unit)) continue;
        const doDia = await d.prisma.slot.findMany({ where: { date, unit: p.unit } });
        let alvo = doDia.find((s) => d.hhmm(s.time) === p.time);
        if (!alvo) {
          const choque = doDia.find((s) => d.haChoque(d.hhmm(s.time), p.time));
          if (choque) { pulo(`conflito com ${d.hhmm(choque.time)}`); continue; }
          alvo = await d.prisma.slot.create({
            data: {
              date,
              time: p.time,
              unit: p.unit,
              prof: slotBase?.prof || ult.prof || null,
              capacity: slotBase?.capacity || d.capacidadePadrao(),
              seriesId: slotSeriesId,
            },
          });
        }
        const sit = await d.situacaoNaTurma(alvo.id, client);
        if (sit?.tipo === "ativa") continue;
        if (sit?.tipo === "liberada") { pulo(sit.motivo); continue; }
        if (d.turmaFechada(alvo)) { pulo("turma fechada pela escola"); continue; }
        if ((await d.occupancy(alvo.id)) >= (alvo.capacity || 1)) { pulo("turma lotada"); continue; }
        await d.prisma.booking.create({
          data: {
            clientId: client.id,
            clientName: client.name,
            phone: client.phone || "",
            unit: alvo.unit,
            date: alvo.date,
            time: alvo.time,
            prof: alvo.prof || d.profFor(alvo.unit),
            slotId: alvo.id,
            seriesId: bookingSeriesId,
            status: "confirmada",
            value: 0,
            paid: false,
            paymentMethod: d.PGTO_PLANO,
          },
        });
        r.criadas++;
      }
    }
    return r;
  }

  /* Estende a grade de todas as fixas. `hoje` só para teste. */
  async function estenderGrades({ hoje = d.todayISO() } = {}) {
    const fim = d.addMonthsISO(hoje, HORIZONTE_MESES); // exclusivo
    const alunas = await d.prisma.client.findMany({
      where: { plan: "mensalista", status: { not: "cancelado" } },
    });
    let criadas = 0;
    const pulos = [];
    for (const c of alunas) {
      if (!d.podeReplicarMensalista(c)) continue;
      try {
        const r = await estenderAluna(c, hoje, fim);
        criadas += r.criadas;
        pulos.push(...r.pulos);
      } catch (e) {
        console.warn(`[grade contínua] ${c.name}: ${e.message}`);
      }
    }
    if (criadas) console.log(`[grade contínua] ${criadas} aula(s) acrescentada(s) para manter ${HORIZONTE_MESES} meses de grade.`);
    for (const p of pulos) console.log(`[grade contínua] pulei ${p.client} em ${p.date} ${p.time} (${p.unit}): ${p.motivo}.`);
    return { criadas, pulos };
  }

  return { estenderGrades, estenderAluna };
}
