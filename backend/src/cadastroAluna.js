/* O que a própria aluna resolve no portal sobre a ficha dela: confirmar os
   Termos de Uso e manter nome, telefone, e-mail e nascimento em dia.

   CPF e unidade ficam de fora de propósito: o CPF é o login e a unidade decide
   grade, créditos e cobrança. Os dois continuam com a escola. */
import { Router } from "express";
import { checkEnrollmentChange, withEnrollment } from "./clientEnrollment.js";
import { padronizarNome } from "./nomes.js";
import { bindPortalBookingScope, bookingWhere, phoneKey } from "./portalBookingScope.js";
import { dia, exigir, hojeBR, rota, texto } from "./operacao.js";

/* Data da última atualização entre termos.html (27/12) e privacidade.html (21/09).
   Mudou o texto? Troque aqui: todas as alunas confirmam a versão nova no
   próximo acesso, e o aceite anterior continua guardado. */
export const TERMOS_VERSAO = "2026-12-27";

const digitos = value => String(value || "").replace(/\D/g, "");
// Atrás do proxy, req.ip é o endereço dele; o da aluna vem no cabeçalho.
export const ipDaVisita = req => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip;
const cortar = (value, max) => (value ? String(value).slice(0, max) : null);

// Quem tem ficha em duas unidades aceita uma vez só: vale o aceite do mesmo CPF.
export async function aceiteAtual(db, client) {
  const cpf = digitos(client.cpf);
  const aceite = await db.aceiteTermos.findFirst({
    where: { versao: TERMOS_VERSAO, OR: [{ clientId: client.id }, ...(cpf ? [{ cpf }] : [])] },
    orderBy: { aceitoEm: "asc" }, select: { aceitoEm: true, origem: true },
  });
  return { versao: TERMOS_VERSAO, aceitoEm: aceite?.aceitoEm || null, origem: aceite?.origem || null };
}

export async function registrarAceite(db, client, { origem, ip, navegador }) {
  await db.aceiteTermos.createMany({
    data: [{
      clientId: client.id, versao: TERMOS_VERSAO, nome: String(client.name).slice(0, 191), cpf: digitos(client.cpf) || null,
      origem, ip: cortar(ip, 64), navegador: cortar(navegador, 300),
    }],
    skipDuplicates: true, // tocar duas vezes não troca a data do primeiro aceite
  });
}

export function validarCadastro(body, hoje = hojeBR()) {
  const name = padronizarNome(texto(body?.name, 120, "Nome", 3));
  exigir(name.split(" ").length >= 2, "Informe o seu nome completo.");
  exigir(phoneKey(body.phone), "Informe o WhatsApp com DDD, só os números.");
  const email = texto(body.email, 255, "E-mail", 0);
  exigir(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Confira o seu e-mail.");
  const birthday = body.birthday ? dia(body.birthday) : null;
  exigir(!birthday || (birthday < hoje && birthday >= "1900-01-01"), "Confira a data de nascimento.");
  return { name, phone: phoneKey(body.phone), email: email || null, birthday };
}

const ROTULOS = { name: "nome", phone: "WhatsApp", email: "e-mail", birthday: "data de nascimento" };

export function criarCadastroAluna({ prisma, registrarEvento = async () => {} }) {
  const router = Router();

  router.post("/api/portal/:key/termos", rota(async (req, res) => {
    exigir(req.body?.aceito === true, "Marque que leu e concorda para continuar.");
    exigir(req.body.versao === TERMOS_VERSAO, "Os termos foram atualizados. Recarregue o portal para ler a versão nova.", 409);
    const client = req.portalClient;
    await registrarAceite(prisma, client, {
      origem: req.body.tablet === true ? "tablet" : "portal", ip: ipDaVisita(req), navegador: req.get("user-agent"),
    });
    await registrarEvento(client.id, { origem: "portal", tipo: "termos", titulo: "Aceitou os Termos de Uso e a Política de Privacidade" });
    res.json(await aceiteAtual(prisma, client));
  }));

  router.put("/api/portal/:key/cadastro", rota(async (req, res) => {
    const novo = validarCadastro(req.body);
    const antes = req.portalClient;
    // Telefone que só mudou de formatação não é alteração.
    if (phoneKey(antes.phone) === novo.phone) novo.phone = antes.phone;
    const mudou = Object.keys(ROTULOS).filter(campo => (antes[campo] || "") !== (novo[campo] || ""));
    if (mudou.length) {
      const data = Object.fromEntries(mudou.map(campo => [campo, novo[campo]]));
      await withEnrollment(prisma, async db => {
        await checkEnrollmentChange(db, antes, data);
        if (data.name || data.phone) {
          /* Aula antiga é ligada à ficha por nome e telefone. Antes de trocar um
             dos dois, as aulas dela passam a apontar para a ficha pelo número. */
          await bindPortalBookingScope(db, antes);
          await db.booking.updateMany({
            where: bookingWhere(antes),
            data: { clientId: antes.id, ...(data.name ? { clientName: data.name } : {}) },
          });
          // Os avisos de aula saem pelo telefone gravado na reserva.
          if (data.phone) await db.booking.updateMany({ where: { clientId: antes.id, date: { gte: hojeBR() } }, data: { phone: data.phone } });
          await db.waitlist.updateMany({
            where: { name: antes.name, phone: antes.phone || "", ...(antes.unit ? { slot: { unit: antes.unit } } : {}) },
            data: { ...(data.name ? { name: data.name } : {}), ...(data.phone ? { phone: data.phone } : {}) },
          });
        }
        await db.client.update({ where: { id: antes.id }, data });
      });
      await registrarEvento(antes.id, { origem: "portal", tipo: "cadastro", titulo: `Atualizou o cadastro pelo portal: ${mudou.map(campo => ROTULOS[campo]).join(", ")}` });
    }
    res.json({ alterados: mudou });
  }));

  /* Quem já aceitou e quem falta, para a escola conferir. Lead e ex-aluna não
     entram: ainda não têm (ou já não têm) acesso ao portal. */
  router.get("/api/termos/aceites", rota(async (_req, res) => {
    const [clientes, aceites] = await Promise.all([
      prisma.client.findMany({
        where: { status: "ativo" }, orderBy: { name: "asc" },
        select: { id: true, name: true, cpf: true, unit: true, phone: true, plan: true, createdAt: true, pin: true },
      }),
      prisma.aceiteTermos.findMany({ orderBy: { aceitoEm: "desc" } }),
    ]);
    const porFicha = new Map(), porCpf = new Map();
    for (const aceite of aceites) {
      if (!porFicha.has(aceite.clientId)) porFicha.set(aceite.clientId, aceite);
      if (aceite.cpf && !porCpf.has(aceite.cpf)) porCpf.set(aceite.cpf, aceite);
    }
    res.json({
      versao: TERMOS_VERSAO,
      alunas: clientes.map(({ cpf, pin, ...c }) => {
        // O mais recente entre o desta ficha e o da mesma pessoa em outra unidade.
        const [aceite = null] = [porFicha.get(c.id), porCpf.get(digitos(cpf))].filter(Boolean).sort((a, b) => b.aceitoEm - a.aceitoEm);
        return {
          ...c, temAcesso: !!pin,
          situacao: !aceite ? "pendente" : aceite.versao === TERMOS_VERSAO ? "aceito" : "versao_antiga",
          aceite: aceite && { versao: aceite.versao, aceitoEm: aceite.aceitoEm, origem: aceite.origem, nome: aceite.nome, ip: aceite.ip },
        };
      }),
    });
  }));

  return router;
}
