/* Dois cliques, o aviso do banco junto com a consulta da tela, a rodada
   automática junto com o painel: cada pagamento e cada passe vale uma vez só.
   Rode com: npm run test:porta. O Sicredi é de mentira. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { cpf, db, proximoDia, subirServidor } from "./servidor-teste.mjs";
import { TERMOS_VERSAO } from "../src/cadastroAluna.js";

let servidor, painel;
before(async () => {
  servidor = await subirServidor(4871, { banco: true });
  const conta = { username: "admin", password: "SenhaTeste123" };
  await servidor.post("/api/admin/setup", conta);
  painel = { Authorization: `Bearer ${(await servidor.post("/api/admin/login", conta)).data.token}` };
});
after(() => servidor?.parar());

const turma = (time, unit = "Ipatinga") => db.slot.create({ data: { date: proximoDia, time, unit, prof: "Equipe", capacity: 4 } });
const quantas = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));

test("uma aula extra paga vira uma aula só, mesmo com dois cliques", async () => {
  const aluna = await db.client.create({ data: { name: "Aluna Extra", cpf: cpf(501), phone: "31999995001", unit: "Ipatinga", status: "ativo", plan: "avulso", matriculaStatus: "nao_aplica", pin: await bcrypt.hash("1234", 4) } });
  await db.extraPass.create({ data: { clientId: aluna.id, amountCents: 4000, status: "pago" } });
  const turmas = [await turma("08:15"), await turma("13:15")];
  const { data: { portalToken } } = await servidor.post("/api/auth/login", { cpf: aluna.cpf, pin: "1234" });
  const r = await quantas(2, i => servidor.post(`/api/portal/${aluna.cpf}/book`, { extra: true, slotId: turmas[i].id }, { "X-Portal-Token": portalToken }));
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409], JSON.stringify(r.map(x => x.data)));
  assert.equal(await db.booking.count({ where: { clientId: aluna.id } }), 1);
});

test("a mensalidade do mês nasce uma vez só, mesmo pedida ao mesmo tempo", async () => {
  const aluna = await db.client.create({ data: { name: "Aluna Mensal", cpf: cpf(502), phone: "31999995002", unit: "Ipatinga", status: "ativo", plan: "mensalista", weeklyFreq: 1, mensalistaTipo: "escala", billingDay: 10 } });
  const r = await quantas(3, () => servidor.post(`/api/clients/${aluna.id}/invoice`, { competencia: "2027-03" }, painel));
  assert.deepEqual(r.map(x => x.status), [200, 200, 200], JSON.stringify(r.map(x => x.data)));
  assert.equal(new Set(r.map(x => x.data.id)).size, 1);
  assert.equal(await db.invoice.count({ where: { clientId: aluna.id, competencia: "2027-03" } }), 1);
});

test("a matrícula é registrada uma vez, com o aviso do banco e a consulta da tela juntos", async () => {
  const s = await turma("18:15");
  const { data: reserva } = await servidor.post("/api/bookings", {
    clientName: "Aluna Matricula", phone: "31999995003", cpf: cpf(503), email: "teste@example.com", birthday: "1990-01-01",
    unit: s.unit, slotId: s.id, firstClass: true, aceiteTermos: TERMOS_VERSAO, plan: "mensalista", modalidade: "mensal", weeklyFreq: 1, mensalistaTipo: "fixo",
  });
  const { data: { txid } } = await servidor.post(`/api/bookings/${reserva.id}/invoice`, { chave: reserva.chave });
  assert.ok(txid);
  await Promise.all([
    servidor.post("/api/sicredi/webhook/pix", { pix: [{ txid }] }),
    servidor.post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave }),
    servidor.post("/api/sicredi/webhook/pix", { pix: [{ txid }] }),
    servidor.get("/api/state", null, painel),
  ]);
  const aluna = await db.client.findFirst({ where: { cpf: cpf(503) }, include: { invoices: true } });
  assert.equal(aluna.plan, "mensalista");
  const meses = aluna.invoices.map(i => i.competencia);
  assert.equal(meses.length, 2, `mês pago e o seguinte: ${meses}`);
  assert.equal(new Set(meses).size, 2);
  const aulas = await db.booking.findMany({ where: { clientId: aluna.id, status: { not: "cancelada" } } });
  assert.ok(aulas.length > 40, `grade de 12 meses: ${aulas.length}`);
  assert.equal(new Set(aulas.map(b => b.slotId)).size, aulas.length, "nenhuma aula em dobro");
  assert.equal(servidor.log().split(`pagamento confirmado — reserva ${reserva.id}`).length - 1, 1, "uma confirmação só");
});
