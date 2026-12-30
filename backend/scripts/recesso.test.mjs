/* DIA FECHADO SÓ FECHA ELE MESMO (Vitor, 30/12/2026).

   Feriado, ponto facultativo, recesso ou qualquer dia fechado pela escola não
   pode atrapalhar a entrada de aluna nova em outro dia. De 01/09 a 30/12/2026 a
   matrícula do site conferia o feriado de HOJE, e com a escola fechada ninguém
   entrava. Aqui a escola está fechada hoje o tempo todo, e toda porta de entrada
   tem que funcionar. Rode com: npm run test:porta. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { cpf, db, proximoDia, SEGREDO_WA, subirServidor } from "./servidor-teste.mjs";
import { TERMOS_VERSAO } from "../src/cadastroAluna.js";

const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
let servidor, painel;
const fechar = async date => assert.equal((await servidor.post("/api/feriados", { date, nome: "Ponto facultativo", recesso: true }, painel)).status, 200);
const abrir = date => servidor.del(`/api/feriados/${date}`, {}, painel);

before(async () => {
  servidor = await subirServidor(4872, { banco: true, whats: true });
  const conta = { username: "admin", password: "SenhaTeste123" };
  await servidor.post("/api/admin/setup", conta);
  painel = { Authorization: `Bearer ${(await servidor.post("/api/admin/login", conta)).data.token}` };
  await fechar(hoje);
});
after(async () => { if (!servidor) return; await abrir(hoje); await servidor.parar(); });

const turma = (time, date = proximoDia) => db.slot.create({ data: { date, time, unit: "Timóteo", prof: "Equipe", capacity: 4 } });
const pedido = (n, slot, extra) => ({
  clientName: `Aluna Fechado ${"ABCDEFGHIJ"[n]}`, phone: `3199999700${n}`, cpf: cpf(700 + n), email: "teste@example.com", birthday: "1990-01-01",
  unit: slot.unit, slotId: slot.id, firstClass: true, aceiteTermos: TERMOS_VERSAO, ...extra,
});
const plano = (weeklyFreq, mensalistaTipo) => ({ plan: "mensalista", modalidade: "mensal", weeklyFreq, mensalistaTipo });
async function reservar(...a) {
  const r = await servidor.post("/api/bookings", pedido(...a));
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
async function pagar(reserva) {
  const { data: { txid } } = await servidor.post(`/api/bookings/${reserva.id}/invoice`, { chave: reserva.chave });
  assert.ok(txid);
  const r = await servidor.post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave });
  assert.equal(r.status, 200, JSON.stringify(r.data));
}
const ficha = n => db.client.findFirst({ where: { cpf: cpf(700 + n) }, include: { invoices: true } });

test("a lista de horários esconde só o dia fechado", async () => {
  const [fechada, aberta] = [await turma("23:00", hoje), await turma("07:00")];
  const ids = (await servidor.get("/api/slots/available?unit=Tim%C3%B3teo")).data.available.map(s => s.id);
  assert.ok(ids.includes(aberta.id));
  assert.ok(!ids.includes(fechada.id));
});

test("site: aula avulsa, plano em escala e plano fixo entram e são pagos", async () => {
  await pagar(await reservar(0, await turma("08:00"), { plan: "avulso", modalidade: "avulso" }));
  assert.equal((await ficha(0)).status, "ativo");
  for (const [n, tipo, hora] of [[1, "escala", "10:00"], [2, "fixo", "12:00"]]) {
    await pagar(await reservar(n, await turma(hora), plano(1, tipo)));
    const c = await ficha(n);
    assert.equal(c.plan, "mensalista", tipo);
    assert.equal(c.invoices.length, 2, `${tipo}: mês pago e o seguinte`);
  }
});

test("site: a ex-aluna volta", async () => {
  await db.client.create({ data: { name: "Aluna Fechado D", cpf: cpf(703), phone: "31999997003", unit: "Timóteo", status: "cancelado", plan: "mensalista", weeklyFreq: 1, matriculaStatus: "convertida" } });
  await pagar(await reservar(3, await turma("14:00"), plano(1, "fixo")));
  assert.equal((await ficha(3)).status, "ativo");
});

test("recesso cadastrado entre a reserva e o Pix não derruba a matrícula paga", async () => {
  const reserva = await reservar(4, await turma("16:00"), plano(1, "fixo"));
  await fechar(proximoDia);
  try { await pagar(reserva); } finally { await abrir(proximoDia); }
  const c = await ficha(4);
  assert.equal(c.plan, "mensalista");
  assert.equal(c.matriculaStatus, "convertida");
  assert.equal(c.invoices.length, 2);
  assert.ok(await db.booking.count({ where: { clientId: c.id, status: "confirmada" } }) > 40, "a grade das outras semanas existe");
  assert.match(c.notes || "", /a escola não abre/, "a equipe é avisada para remarcar a 1ª aula");
});

test("a avulsa paga num dia que fechou depois também avisa a equipe, uma vez só", async () => {
  const reserva = await reservar(5, await turma("18:00"), { plan: "avulso", modalidade: "avulso" });
  await fechar(proximoDia);
  try { await pagar(reserva); await servidor.post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave }); } finally { await abrir(proximoDia); }
  assert.equal(((await ficha(5)).notes || "").split("a escola não abre").length - 1, 1);
});

test("WhatsApp: o robô oferece os dias abertos e fecha a reserva", async () => {
  const s = await turma("20:00");
  const phone = "5531999997006";
  await db.waConversation.create({ data: { phone, step: "unit", lastInboundAt: new Date() } });
  let i = 0;
  const tocar = async (id, ate) => {
    const antes = servidor.log().length;
    const corpo = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ id: `m${++i}`, from: phone, type: "interactive", interactive: { button_reply: { id, title: id } } }] } }] }] });
    const assinatura = "sha256=" + crypto.createHmac("sha256", SEGREDO_WA).update(corpo).digest("hex");
    await servidor.post("/api/wa/webhook", JSON.parse(corpo), { "x-hub-signature-256": assinatura }).catch(() => {}); // responde "OK", não JSON
    for (let t = 0; t < 50; t++) { const novo = servidor.log().slice(antes); if (ate.test(novo)) return novo; await new Promise(ok => setTimeout(ok, 100)); }
    assert.fail(`o robô não respondeu ${ate}:\n${servidor.log().slice(antes)}`);
  };
  const lista = await tocar("unit:Timóteo", /Horários com vaga/);
  const fechada = await db.slot.findFirst({ where: { date: hoje, time: "23:00" } });
  assert.ok(!lista.includes(`"slot:${fechada.id}"`), "o dia fechado não é oferecido");
  assert.match(lista, /"slot:\d+"/, "os dias abertos são");

  await db.waConversation.update({ where: { phone }, data: { step: "plano", unit: "Timóteo", slotId: s.id, cpf: cpf(706), pendingName: "Aluna Fechado G", pendingPhone: phone, pendingEmail: "teste@example.com", pendingBirthday: "1990-01-01", voucher: "-" } });
  await tocar("plano:1", /PIX-/);
  const c = await ficha(6);
  assert.equal(await db.booking.count({ where: { clientId: c.id, slotId: s.id } }), 1);
});
