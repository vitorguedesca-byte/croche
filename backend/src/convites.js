/* ===================== CONVITE DE ALUNA (Inêz, 27/12/2026) =====================
   Cada aluna mensalista tem um código só dela. Quem recebe o código marca uma
   aula experimental pelo site ou pelo WhatsApp; se a pessoa se matricular, a
   aluna que convidou ganha um desconto na mensalidade.

   O convite é UMA campanha da tabela Voucher (convite = true) e não um caminho
   novo: reserva, Pix, prazo e "uma vez por pessoa" são os de vouchers.js. O que
   muda é o código, que aponta para a aluna (ConviteAluna), e o uso, que guarda
   quem convidou (VoucherUso.conviteClientId).

   • `fim` limita o dia de USAR o código. A aula pode ser marcada para depois.
   • O desconto sai uma vez por matrícula, no primeiro mês que ainda dá para
     mudar: não paga, não vencida e fora de pacote.
   • Matrícula é mensalista ativa com mensalidade paga, por qualquer porta (site,
     tablet, painel). Por isso a conferência é uma rodada, e não um gancho.

   As dependências chegam de fora, como em madrinha.js, para o teste rodar com
   um banco de mentira (scripts/convites.test.mjs). */
import { randomInt } from "node:crypto";
import { Router } from "express";
import { dia, exigir, inteiro, rota } from "./operacao.js";
import { normalizarCodigo, situacaoCampanha, STATUS_QUE_CONTAM } from "./vouchers.js";

export const CODIGO_PROGRAMA = "CONVITE-DE-ALUNA";
// O que a tela sugere antes da primeira gravação. Fim: véspera do carnaval de 2027.
const PADRAO = { ativo: false, fim: "2027-02-08", valorExperimental: 0, conviteDescontoCents: 2000, convitesPorAluna: 1 };
const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I/L, que se confundem ao digitar
const MESES_A_FRENTE = 14;

export const primeiroNome = nome => String(nome || "").trim().split(/\s+/)[0] || "";
export const podeConvidar = c => c?.status === "ativo" && c.plan === "mensalista" && c.matriculaStatus !== "pendente";
export const sortearCodigo = nome => (normalizarCodigo(primeiroNome(nome)).replace(/[^A-Z]/g, "").slice(0, 10) || "CONVITE") +
  Array.from({ length: 4 }, () => LETRAS[randomInt(LETRAS.length)]).join("");

// O primeiro mês em que o desconto cabe inteiro. `meses` em ordem.
export const mesDoDesconto = (meses, centavos, hoje) => meses.find(m =>
  (!m.status || (m.status === "pendente" && m.vencimento >= hoje)) && !m.pacote && m.centavos > centavos) || null;

const erro = (mensagem, code = 409) => Object.assign(new Error(mensagem), { code });

export function criarConvites({ prisma, hoje, somarComp, valorDaCompetencia, aplicarValorNaCompetencia, anotarNaFicha, conciliarUsos, jaEhAluna, nomeMes, fmtDia, moeda, log = console }) {
  const digitos = value => String(value || "").replace(/\D/g, "");
  const programa = (db = prisma) => db.voucher.findFirst({ where: { convite: true } });
  const situacao = v => (v ? situacaoCampanha(v, { hoje: hoje() }) : { codigo: "pausada", texto: "Desligado" });
  const usados = (clientId, db = prisma) => db.voucherUso.count({ where: { conviteClientId: clientId, status: { in: STATUS_QUE_CONTAM } } });

  /* O código de uma aluna vira a campanha do convite, com o código dela no
     lugar do interno. É o que o site, o robô e o painel já sabem usar. */
  async function voucherDoConvite(codigo) {
    const convite = await prisma.conviteAluna.findUnique({ where: { codigo }, include: { client: true } });
    const v = convite && (await programa());
    if (!v) return null;
    return { ...v, codigo: convite.codigo, descricao: `Convite de ${primeiroNome(convite.client.name)}`, conviteDe: convite.client };
  }

  // As recusas que só existem no convite. Roda também dentro da transação da reserva.
  async function conferirConvite(v, { clientId, cpf }, db = prisma) {
    if (!v.conviteDe) return;
    const dona = await db.client.findUnique({ where: { id: v.conviteDe.id } });
    if (!podeConvidar(dona)) throw erro("Este convite não está mais valendo. Fale com a gente no WhatsApp. 💚");
    if (await usados(dona.id, db) >= v.convitesPorAluna) throw erro("Este convite já foi usado. Peça outro a quem convidou você ou fale com a gente. 💚");
    const doc = digitos(cpf);
    if (dona.id === clientId || (doc && doc === digitos(dona.cpf))) throw erro("Este é o seu próprio convite: ele é para outra pessoa. 💚");
    if (doc.length !== 11) return;
    const fichas = await db.client.findMany({ where: { cpf: { in: [doc, doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")] } } });
    if (fichas.some(jaEhAluna)) throw erro("O convite é para quem ainda não foi aluna da escola. 💚");
  }

  async function garantirCodigo(client) {
    const atual = await prisma.conviteAluna.findUnique({ where: { clientId: client.id } });
    if (atual) return atual.codigo;
    for (let i = 0; i < 6; i++) {
      const codigo = sortearCodigo(client.name);
      if (await prisma.voucher.findUnique({ where: { codigo } })) continue;
      try {
        return (await prisma.conviteAluna.create({ data: { clientId: client.id, codigo } })).codigo;
      } catch (e) {
        if (e.code !== "P2002") throw e;
        // outra aba criou o dela primeiro, ou o código já existe
        const criado = await prisma.conviteAluna.findUnique({ where: { clientId: client.id } });
        if (criado) return criado.codigo;
      }
    }
    throw erro("Não consegui criar o código do convite. Tente de novo.", 503);
  }

  // A pessoa convidada já é mensalista com mensalidade paga, nesta ou em outra unidade?
  async function matriculaDe(uso) {
    const quem = [...(uso.clientId ? [{ id: uso.clientId }] : []), ...(uso.cpf ? [{ cpf: uso.cpf }] : [])];
    if (!quem.length) return null;
    return prisma.client.findFirst({
      where: { OR: quem, plan: "mensalista", status: "ativo", invoices: { some: { status: "pago", amountCents: { gt: 0 } } } },
    });
  }

  async function mesesDe(client) {
    const inicio = hoje().slice(0, 7), meses = [];
    for (let i = 0; i < MESES_A_FRENTE; i++) {
      const comp = somarComp(inicio, i);
      const [inv, preco] = await Promise.all([
        prisma.invoice.findFirst({ where: { clientId: client.id, competencia: comp } }),
        prisma.monthlyPrice.findUnique({ where: { clientId_competencia: { clientId: client.id, competencia: comp } } }),
      ]);
      meses.push({
        comp, status: inv?.status || null, vencimento: inv?.dueDate || null,
        pacote: preco?.origem === "pacote" || !!inv?.descricao,
        centavos: inv ? inv.amountCents : Math.round((await valorDaCompetencia(client, comp)) * 100),
      });
    }
    return meses;
  }

  /* Dá o desconto a quem convidou. Devolve { ok } ou { motivo }, sem lançar erro
     de regra. O uso é marcado ANTES de mexer no preço: duas rodadas ao mesmo
     tempo (deploy) não dão dois descontos. */
  async function recompensar(uso) {
    const dona = await prisma.client.findUnique({ where: { id: uso.conviteClientId } });
    if (!podeConvidar(dona)) return { ok: false, motivo: "Quem convidou não está como mensalista ativa." };
    const centavos = uso.voucher.conviteDescontoCents;
    if (!centavos) return { ok: false, motivo: "O desconto está em R$ 0,00 na configuração do convite." };
    const mes = mesDoDesconto(await mesesDe(dona), centavos, hoje());
    if (!mes) return { ok: false, motivo: "Nenhuma mensalidade em que o desconto caiba." };
    const marcado = await prisma.voucherUso.updateMany({
      where: { id: uso.id, status: "confirmado", recompensaEm: null },
      data: { recompensaEm: hoje(), recompensaComp: mes.comp, recompensaCents: centavos },
    });
    if (!marcado.count) return { ok: true, jaTinha: true };
    const desfazer = () => prisma.voucherUso.update({ where: { id: uso.id }, data: { recompensaEm: null, recompensaComp: null, recompensaCents: null } });
    let r;
    try {
      r = await aplicarValorNaCompetencia(dona, mes.comp, (mes.centavos - centavos) / 100, {
        origem: "convite", motivo: `Convite: ${uso.nome} se matriculou (${moeda(centavos / 100)} de desconto)`.slice(0, 200),
      });
    } catch (e) { await desfazer(); throw e; }
    // Pagou neste instante: a próxima rodada escolhe o mês seguinte.
    if (r.resultado === "pago") { await desfazer(); return { ok: false, motivo: "A mensalidade acabou de ser paga. O desconto vai para a próxima." }; }
    await anotarNaFicha(dona.id, `🤝 ${fmtDia(hoje())}: ${uso.nome}, que veio pelo convite desta aluna, se matriculou. Desconto de ${moeda(centavos / 100)} na mensalidade de ${nomeMes(mes.comp)}.`);
    log.log(`[convite] ficha ${dona.id}: desconto de ${centavos} centavos em ${mes.comp} (uso ${uso.id}).`);
    return { ok: true, comp: mes.comp };
  }

  let rodando = false;
  async function rodada() {
    if (rodando) return;
    rodando = true;
    try {
      const usos = await prisma.voucherUso.findMany({
        where: { conviteClientId: { not: null }, status: "confirmado", recompensaEm: null }, include: { voucher: true },
      });
      for (const uso of usos) {
        try { if (await matriculaDe(uso)) await recompensar(uso); }
        catch (e) { log.warn(`[convite] uso ${uso.id}: ${e.message}`); }
      }
    } finally { rodando = false; }
  }

  // O andamento de um convite, em uma frase. `paraAluna` esconde o que é interno.
  async function andamento(uso, aula, { paraAluna = false } = {}) {
    if (uso.recompensaEm) return { etapa: "matriculada", texto: `Matrícula feita. Desconto de ${moeda(uso.recompensaCents / 100)} na mensalidade de ${nomeMes(uso.recompensaComp)}` };
    if (uso.status === "reservado") return { etapa: "pagamento", texto: "Aguardando o pagamento da aula" };
    if (uso.status !== "confirmado") return { etapa: "perdido", texto: uso.status === "cancelado" ? "Convite liberado de novo" : "Não concluiu a marcação" };
    if (await matriculaDe(uso)) {
      if (paraAluna) return { etapa: "matriculada", texto: "Matrícula feita. O seu desconto está sendo preparado" };
      const dona = await prisma.client.findUnique({ where: { id: uso.conviteClientId } });
      return { etapa: "matriculada", texto: podeConvidar(dona) ? "Matrícula feita. O desconto entra na próxima conferência" : "Matrícula feita, mas quem convidou não está como mensalista ativa" };
    }
    if (!aula || aula.status === "cancelada") return { etapa: "aula", texto: "Aula experimental desmarcada" };
    if (aula.attendance === "falta") return { etapa: "aula", texto: `Faltou à aula de ${fmtDia(aula.date)}` };
    if (aula.date >= hoje() && aula.attendance !== "presente") return { etapa: "aula", texto: `Aula experimental em ${fmtDia(aula.date)}` };
    return { etapa: "fez-aula", texto: `Fez a aula em ${fmtDia(aula.date)} e ainda não se matriculou` };
  }
  const aulasDos = async usos => new Map((await prisma.booking.findMany({ where: { id: { in: usos.map(u => u.bookingId).filter(Boolean) } } })).map(b => [b.id, b]));

  const publico = v => ({
    ativo: v.ativo, fim: v.fim, valorExperimental: v.valorExperimental, descontoCents: v.conviteDescontoCents, convitesPorAluna: v.convitesPorAluna,
  });

  const router = Router();

  router.get("/api/convites", rota(async (_req, res) => {
    const v = await programa();
    if (v) { await conciliarUsos(v.id); await rodada(); }
    const [codigos, usos] = await Promise.all([
      prisma.conviteAluna.findMany({ include: { client: { select: { id: true, name: true, unit: true, status: true, plan: true, matriculaStatus: true } } } }),
      prisma.voucherUso.findMany({ where: { conviteClientId: { not: null } }, orderBy: { id: "desc" } }),
    ]);
    const aulas = await aulasDos(usos);
    const donas = new Map(codigos.map(c => [c.clientId, c]));
    res.json({
      programa: { ...publico(v || PADRAO), criado: !!v, situacao: situacao(v) },
      convites: await Promise.all(usos.map(async u => ({
        id: u.id, clientId: u.clientId, nome: u.nome, unidade: aulas.get(u.bookingId)?.unit || null, criadoEm: u.createdAt, status: u.status,
        convidadaPor: donas.get(u.conviteClientId)?.client.name || "Ficha removida", conviteClientId: u.conviteClientId,
        descontoCents: u.recompensaCents, ...(await andamento(u, aulas.get(u.bookingId))),
      }))),
      codigos: codigos.map(c => ({ clientId: c.clientId, nome: c.client.name, unidade: c.client.unit, codigo: c.codigo, vale: podeConvidar(c.client) }))
        .sort((a, b) => a.nome.localeCompare(b.nome)),
    });
  }));

  router.put("/api/convites/programa", rota(async (req, res) => {
    const b = req.body || {};
    exigir(typeof b.ativo === "boolean", "Informe se o convite está ligado.");
    const data = {
      ativo: b.ativo, fim: b.fim ? dia(b.fim) : null,
      conviteDescontoCents: inteiro(b.descontoCents, 0, 100_000), convitesPorAluna: inteiro(b.convitesPorAluna, 1, 20),
      valorExperimental: inteiro(b.experimentalCents, 0, 100_000) / 100,
    };
    exigir(!data.ativo || data.conviteDescontoCents > 0, "Informe o desconto de quem convida antes de ligar.");
    exigir(!data.ativo || !data.fim || data.fim >= hoje(), "A data final já passou.");
    const atual = await programa();
    const v = atual ? await prisma.voucher.update({ where: { id: atual.id }, data })
      : await prisma.voucher.create({ data: {
        ...data, codigo: CODIGO_PROGRAMA, nome: "Convite de aluna", publico: "novas", convite: true, aulaExperimental: true, criadoPor: req.admin?.username || null,
      } });
    res.json({ ...publico(v), criado: true, situacao: situacao(v) });
  }));

  // Para quem não usa o portal: a escola pega o código e manda pelo WhatsApp.
  router.post("/api/convites/codigo", rota(async (req, res) => {
    const client = await prisma.client.findUnique({ where: { id: inteiro(req.body?.clientId) } });
    exigir(client, "Aluna não encontrada.", 404);
    exigir(podeConvidar(client), "O convite é das alunas mensalistas ativas.", 409);
    res.json({ codigo: await garantirCodigo(client), nome: client.name });
  }));

  router.get("/api/portal/:key/convite", rota(async (req, res) => {
    const client = req.portalClient;
    const v = await programa();
    if (!podeConvidar(client) || situacao(v).codigo !== "ativa") return res.json({ ativo: false });
    await conciliarUsos(v.id);
    const usos = await prisma.voucherUso.findMany({ where: { conviteClientId: client.id, status: { in: STATUS_QUE_CONTAM } }, orderBy: { id: "desc" } });
    const aulas = await aulasDos(usos);
    res.json({
      ...publico(v), codigo: await garantirCodigo(client), restantes: Math.max(0, v.convitesPorAluna - usos.length),
      convidadas: await Promise.all(usos.map(async u => ({ id: u.id, nome: primeiroNome(u.nome), ...(await andamento(u, aulas.get(u.bookingId), { paraAluna: true })) }))),
    });
  }));

  return { router, rodada, voucherDoConvite, conferirConvite, recompensar };
}
