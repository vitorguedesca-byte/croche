/* As rotas de reserva abertas à aluna nova e os limites de login, no servidor
   de verdade (src/server.js) por HTTP, com banco SQLite descartável.
   Rode com: npm run test:porta. Sicredi, WhatsApp e Meta ficam sem configurar. */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import cliente from "../.qa/porta-publica-db/client/index.js";
import { TERMOS_VERSAO } from "../src/cadastroAluna.js";

const db = new cliente.PrismaClient();
const raiz = fileURLToPath(new URL("..", import.meta.url));
const PORT = 4870;
const base = `http://127.0.0.1:${PORT}`;
let servidor, log = "";

before(async () => {
  const hook = pathToFileURL(fileURLToPath(new URL("servidor-teste-hook.mjs", import.meta.url))).href;
  // Ambiente mínimo: nenhuma credencial da máquina chega ao servidor de teste.
  servidor = spawn(process.execPath, ["--import", hook, "src/server.js"], {
    cwd: raiz, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, PORT: String(PORT), DEPO_DIR: fileURLToPath(new URL("../.qa/porta-publica-db/depoimentos", import.meta.url)) },
  });
  for (const saida of [servidor.stdout, servidor.stderr]) saida.on("data", d => { log += d; });
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + "/api/health").then(r => r.ok, () => false)) return;
    await new Promise(ok => setTimeout(ok, 200));
  }
  throw new Error("O servidor de teste não subiu:\n" + log.slice(-3000));
});
after(async () => { servidor?.kill(); await db.$disconnect(); });

const post = async (caminho, corpo = {}, headers = {}) => {
  const r = await fetch(base + caminho, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(corpo) });
  return { status: r.status, data: await r.json() };
};

// CPFs fictícios com dígito verificador válido.
function cpf(n) {
  const d = [...String(100000000 + n)].map(Number);
  for (const inicio of [10, 11]) {
    const resto = (d.reduce((s, x, i) => s + x * (inicio - i), 0) * 10) % 11;
    d.push(resto === 10 ? 0 : resto);
  }
  return d.join("");
}
const amanha = new Date(Date.now() + 36 * 3600_000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
let n = 0;
async function reservar(extra = {}) {
  n++;
  const slot = await db.slot.create({ data: { date: amanha, time: `${String(7 + n).padStart(2, "0")}:00`, unit: "Ipatinga", prof: "Equipe", capacity: 4 } });
  // Feriado na data deixaria a marcação de fora: abre o dia para o teste.
  return post("/api/bookings", {
    clientName: `Aluna Teste ${"ABCDEFGHIJ"[n]}`, phone: `3199999000${n}`, cpf: cpf(n), email: "teste@example.com", birthday: "1990-01-01",
    unit: slot.unit, slotId: slot.id, firstClass: true, aceiteTermos: TERMOS_VERSAO, plan: "avulso", modalidade: "avulso", ...extra,
  });
}

test("o preço da aula avulsa é o da tabela, não o que veio do navegador", async () => {
  await db.settings.update({ where: { id: 1 }, data: { valorAvulsa: 40 } });
  const r = await reservar({ value: 0.01 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await db.booking.findUnique({ where: { id: r.data.id } })).value, 40);
});

test("a tela pública recebe o preço da aula avulsa que o servidor vai cobrar", async () => {
  const { meta } = await fetch(base + "/api/slots/available").then(r => r.json());
  assert.equal(meta.valorAvulsa, 40);
});

test("só quem fez a reserva consegue cancelá-la, pagar ou gerar o Pix dela", async () => {
  const { data: reserva } = await reservar();
  for (const rota of ["cancel-pending", "pay", "invoice"]) {
    for (const corpo of [{}, { chave: "0".repeat(64) }, { chave: [reserva.chave] }, { chave: null }]) {
      assert.equal((await post(`/api/bookings/${reserva.id}/${rota}`, corpo)).status, 403, `${rota} ${JSON.stringify(corpo)}`);
    }
  }
  const viva = await db.booking.findUnique({ where: { id: reserva.id } });
  assert.equal(viva.status, "aguardando");
  assert.ok(!Object.values(viva).includes(reserva.chave), "a chave não fica legível no banco");

  // Com a chave passa do portão: 400 é a resposta de quem não tem Sicredi configurado.
  assert.equal((await post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave })).status, 400);
  assert.equal((await post(`/api/bookings/${reserva.id}/invoice`, { chave: reserva.chave })).status, 400);
  assert.equal((await post(`/api/bookings/${reserva.id}/cancel-pending`, { chave: reserva.chave })).status, 200);
  assert.equal((await db.booking.findUnique({ where: { id: reserva.id } })).status, "cancelada");
});

test("a chave de uma reserva não abre a de outra pessoa", async () => {
  const { data: minha } = await reservar();
  const { data: alheia } = await reservar();
  assert.equal((await post(`/api/bookings/${alheia.id}/cancel-pending`, { chave: minha.chave })).status, 403);
  assert.equal((await db.booking.findUnique({ where: { id: alheia.id } })).status, "aguardando");
});

test("reserva aberta pela escola ou pelo WhatsApp não tem porta pública", async () => {
  const slot = await db.slot.create({ data: { date: amanha, time: "20:00", unit: "Ipatinga", capacity: 4 } });
  const b = await db.booking.create({ data: { clientName: "Aluna Escola", unit: "Ipatinga", date: amanha, time: "20:00", slotId: slot.id, paymentMethod: "Aula Avulsa", status: "aguardando" } });
  assert.equal((await post(`/api/bookings/${b.id}/cancel-pending`)).status, 403);
  assert.equal((await db.booking.findUnique({ where: { id: b.id } })).status, "aguardando");
});

test("erros de login de outras pessoas não trancam o portal de quem acerta", async () => {
  const ip = x => ({ "X-Forwarded-For": x });
  for (let i = 0; i < 30; i++) assert.equal((await post("/api/auth/login", { cpf: cpf(900 + i), pin: "0000" }, ip(`203.0.113.${i}`))).status, 401);
  assert.equal((await post("/api/auth/login", { cpf: cpf(990), pin: "0000" }, ip("198.51.100.7"))).status, 401, "outro endereço ainda pode tentar");
});

test("um endereço só tem o limite dele, mesmo inventando o cabeçalho", async () => {
  // Traefik e nginx acrescentam o endereço real à direita do que o cliente mandou.
  const real = i => ({ "X-Forwarded-For": `10.9.8.${i}, 1.2.3.${i}, 198.51.100.50, 10.0.1.5` });
  for (let i = 0; i < 30; i++) assert.equal((await post("/api/auth/login", { cpf: cpf(800 + i), pin: "0000" }, real(i))).status, 401);
  assert.equal((await post("/api/auth/login", { cpf: cpf(890), pin: "0000" }, real(99))).status, 429);
});

test("o painel limita as tentativas de senha", async () => {
  const atacante = { "X-Forwarded-For": "198.51.100.60" }, escola = { "X-Forwarded-For": "198.51.100.61" };
  assert.equal((await post("/api/admin/setup", { username: "admin", password: "SenhaTeste123" })).status, 201);
  const respostas = [];
  for (let i = 0; i < 12; i++) respostas.push((await post("/api/admin/login", { username: "admin", password: "errada" + i }, atacante)).status);
  assert.equal(respostas.at(-1), 429);
  assert.equal((await post("/api/admin/login", { username: "admin", password: "SenhaTeste123" }, escola)).status, 200, "o ataque não tranca a escola");
});

test("a baixa do painel exige a forma de pagamento: consulta de Pix não confirma aula", async () => {
  const { data: reserva } = await reservar();
  const { data: { token } } = await post("/api/admin/login", { username: "admin", password: "SenhaTeste123" }, { "X-Forwarded-For": "198.51.100.61" });
  const painel = { Authorization: `Bearer ${token}` };
  // O que a tela de matrícula manda a cada 5 s, num navegador logado no painel.
  for (const corpo of [{}, { chave: reserva.chave }]) assert.equal((await post(`/api/bookings/${reserva.id}/pay`, corpo, painel)).status, 400);
  assert.equal((await db.booking.findUnique({ where: { id: reserva.id } })).paid, false);

  assert.equal((await post(`/api/bookings/${reserva.id}/pay`, { paymentMethod: "Dinheiro" }, painel)).status, 200);
  assert.equal((await db.booking.findUnique({ where: { id: reserva.id } })).paid, true);
});

test("a tela de quem reservou fica sabendo do pagamento que o banco avisou antes", async () => {
  const { data: reserva } = await reservar();
  // "Dinheiro": a baixa do painel troca a marca da avulsa, e a tela tem que avançar igual.
  await db.booking.update({ where: { id: reserva.id }, data: { paid: true, status: "confirmada", paymentMethod: "Dinheiro" } });
  const r = await post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave });
  assert.equal(r.status, 200);
  assert.equal(r.data.pago, true);
  assert.equal((await post(`/api/bookings/${reserva.id}/pay`)).status, 403, "sem a chave, ninguém consulta");
  for (const rota of ["invoice", "cancel-pending"]) assert.equal((await post(`/api/bookings/${reserva.id}/${rota}`, { chave: reserva.chave })).status, 403, `${rota} não mexe em reserva paga`);
});

test("pagamento que caiu com a turma já lotada não vira vaga garantida na tela", async () => {
  const { data: reserva } = await reservar();
  await db.booking.update({ where: { id: reserva.id }, data: { paid: true, status: "cancelada" } });
  const r = await post(`/api/bookings/${reserva.id}/pay`, { chave: reserva.chave });
  assert.equal(r.status, 409);
  assert.notEqual(r.data.pago, true);
  assert.match(r.data.error, /recebemos o seu pagamento/i);
});
