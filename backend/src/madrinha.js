/* ===================== MADRINHA DE TURMA (Vitor, 30/11/2026) =====================
   A admin escolhe, entre as alunas cadastradas, quem é madrinha de turma.
   Todo mês cada madrinha ATIVA ganha 1 aula de presente — uma AulaPresente
   comum, com as mesmas regras e validade da que se dá na ficha (regrasAula.js).

   • O mês em que ela vira madrinha já conta: o presente sai na hora.
   • Depois disso a rodada (de hora em hora, no server.js) entrega o do mês
     novo logo no dia 1.
   • "1 por mês" é garantido pela chave única (aluna, mês) de MadrinhaEnvio —
     duas rodadas ao mesmo tempo (deploy) não dão dois presentes.
   • Ficha que não pode receber presente (inscrição cancelada, portal fechado)
     fica PENDENTE no mês: a rodada tenta de novo a cada hora até o mês acabar.
     Mês que passou sem entrega não é dado retroativamente.
   • Encerrar a madrinha não recolhe o presente já dado: ele vale até vencer.

   As dependências chegam de fora (o server.js passa as dele) para o teste
   rodar com um banco de mentira — ver test-madrinha.mjs. */

export const MADRINHA_DADO_POR = "Sistema · madrinha";
const MESES_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const nomeDoMes = (comp) => `${MESES_PT[Number(comp.slice(5, 7)) - 1]}/${comp.slice(0, 4)}`;

export function criarMadrinhas({ prisma, todayISO, motivoNaoPresentear, validadePresente, anotarNaFicha, fmtDiaBR, resumoPresente, log = console }) {
  // Dá o presente do mês para UMA madrinha. Devolve o que aconteceu, sem lançar
  // erro de regra: a tela e a rodada só precisam saber o resultado.
  async function presentearMadrinha(m, { hoje = todayISO() } = {}) {
    const comp = hoje.slice(0, 7);
    if (!m.ativa) return { ok: false, motivo: "Madrinha encerrada." };
    const ja = await prisma.madrinhaEnvio.findUnique({ where: { clientId_competencia: { clientId: m.clientId, competencia: comp } } });
    if (ja) return { ok: true, jaTinha: true, envio: ja };
    const client = await prisma.client.findUnique({ where: { id: m.clientId } });
    const recusa = motivoNaoPresentear(client);
    if (recusa) return { ok: false, motivo: recusa };
    const expiresOn = validadePresente(hoje);
    const motivo = `Madrinha de turma — presente de ${nomeDoMes(comp)}${m.turma ? ` (${m.turma})` : ""}`.slice(0, 200);
    let envio;
    try {
      envio = await prisma.$transaction(async (db) => {
        // o envio primeiro: se outra rodada já gravou este mês, a chave única
        // para tudo aqui e nenhum presente é criado
        const e = await db.madrinhaEnvio.create({ data: { madrinhaId: m.id, clientId: m.clientId, competencia: comp } });
        const p = await db.aulaPresente.create({ data: { clientId: m.clientId, expiresOn, motivo, dadoPor: MADRINHA_DADO_POR } });
        return db.madrinhaEnvio.update({ where: { id: e.id }, data: { presenteId: p.id } });
      });
    } catch (e) {
      if (e.code === "P2002") return { ok: true, jaTinha: true }; // outra rodada chegou antes
      throw e;
    }
    await anotarNaFicha(m.clientId,
      `🎁 ${fmtDiaBR(hoje)}: 1 aula de presente de madrinha de turma (${nomeDoMes(comp)}), válida até ${fmtDiaBR(expiresOn)}. Ela escolhe o horário no portal.`);
    log.log(`[madrinha] ${client.name}: presente de ${comp} até ${expiresOn}.`);
    return { ok: true, envio };
  }

  let rodando = false;
  async function rodadaMadrinhas({ hoje = todayISO() } = {}) {
    if (rodando) return { dados: 0, pendentes: 0 };
    rodando = true;
    let dados = 0, pendentes = 0;
    try {
      const comp = hoje.slice(0, 7);
      const ativas = await prisma.madrinha.findMany({ where: { ativa: true, envios: { none: { competencia: comp } } } });
      for (const m of ativas) {
        try {
          const r = await presentearMadrinha(m, { hoje });
          if (r.ok && !r.jaTinha) dados++;
          if (!r.ok) { pendentes++; log.warn(`[madrinha] cliente #${m.clientId} sem presente de ${comp}: ${r.motivo}`); }
        } catch (e) {
          pendentes++;
          log.warn(`[madrinha] falha no presente de cliente #${m.clientId}:`, e.message);
        }
      }
    } finally {
      rodando = false;
    }
    return { dados, pendentes };
  }

  // O que o menu "Madrinhas de turma" mostra de cada madrinha.
  async function resumoMadrinhas({ hoje = todayISO() } = {}) {
    const comp = hoje.slice(0, 7);
    const madrinhas = await prisma.madrinha.findMany({
      include: { client: true, envios: { orderBy: { competencia: "desc" } } },
      orderBy: [{ ativa: "desc" }, { createdAt: "asc" }],
    });
    const ids = madrinhas.flatMap((m) => m.envios.map((e) => e.presenteId)).filter(Boolean);
    const presentes = new Map((ids.length ? await prisma.aulaPresente.findMany({ where: { id: { in: ids } } }) : []).map((p) => [p.id, p]));
    const bookingIds = [...presentes.values()].map((p) => p.usedBookingId).filter(Boolean);
    const aulas = new Map((bookingIds.length ? await prisma.booking.findMany({ where: { id: { in: bookingIds } } }) : []).map((b) => [b.id, b]));
    return {
      mes: comp,
      madrinhas: madrinhas.map((m) => {
        const envios = m.envios.map((e) => {
          const p = e.presenteId ? presentes.get(e.presenteId) : null;
          const aula = p?.usedBookingId ? aulas.get(p.usedBookingId) : null;
          return {
            id: e.id,
            competencia: e.competencia,
            // dia de Brasília: depois das 21h o UTC já está no dia seguinte
            dadoEm: new Date(e.createdAt).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }),
            presente: p ? resumoPresente(p, hoje) : null,
            aula: aula ? { id: aula.id, date: aula.date, time: aula.time, unit: aula.unit, status: aula.status, attendance: aula.attendance } : null,
          };
        });
        const doMes = envios.find((e) => e.competencia === comp) || null;
        return {
          id: m.id,
          clientId: m.clientId,
          nome: m.client.name,
          unit: m.client.unit,
          turma: m.turma,
          obs: m.obs,
          ativa: m.ativa,
          desde: m.desde,
          encerradaEm: m.encerradaEm,
          criadoPor: m.criadoPor,
          envios,
          doMes,
          // por que o presente do mês ainda não saiu (só para madrinha ativa)
          pendenteMotivo: m.ativa && !doMes ? (motivoNaoPresentear(m.client) || "Sai na próxima rodada automática (de hora em hora).") : null,
        };
      }),
    };
  }

  return { presentearMadrinha, rodadaMadrinhas, resumoMadrinhas };
}
