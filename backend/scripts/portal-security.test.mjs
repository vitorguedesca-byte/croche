import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { createPortalAuth } from "../src/portalAuth.js";
import { createAccessControl } from "../src/accessControl.js";
import { waWebhookJson } from "../src/waWebhookAuth.js";
import { memoryPrisma } from "./access-fixture.mjs";
import { bindPortalBookingScope, bookingWhere, ownsPortalBooking } from "../src/portalBookingScope.js";
import { portalEnrollments, selectPortalEnrollment, createEnrollment, checkEnrollmentChange } from "../src/clientEnrollment.js";

async function listen(t, app) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("webhook rejeita falsificação antes de todos os efeitos; aceita bytes assinados e preserva GET", async t => {
  const app = express();
  let effects = 0;
  const secret = "segredo-apenas-do-teste";
  app.post("/api/wa/webhook", ...waWebhookJson({ secret }));
  app.use(express.json());
  app.get("/api/wa/webhook", (req, res) => res.send(req.query["hub.challenge"]));
  app.post("/api/wa/webhook", (_req, res) => { effects++; res.sendStatus(200); });
  const base = await listen(t, app);
  const body = '{ "entry": [], "nome": "In\\u00eas" }';
  const signature = raw => "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const post = (raw, header, type = "application/json") => fetch(base + "/api/wa/webhook", { method: "POST", headers: { "Content-Type": type, ...(header ? { "X-Hub-Signature-256": header } : {}) }, body: raw });
  for (const header of [undefined, "sha256=00", "sha256=" + "0".repeat(64), signature(body) + "," + signature(body), "sha1=" + "a".repeat(40)]) {
    assert.equal((await post(body, header)).status, 401);
  }
  assert.equal((await post(JSON.stringify(JSON.parse(body)), signature(body))).status, 401, "JSON equivalente não tem os mesmos bytes");
  assert.equal((await post(body, signature(body), "text/plain")).status, 401);
  assert.equal(effects, 0, "mensagens, status, CRM e cache não podem ser processados");
  assert.equal((await post(body, signature(body))).status, 200);
  assert.equal(effects, 1);
  assert.equal(await (await fetch(base + "/api/wa/webhook?hub.challenge=teste123")).text(), "teste123");
});

test("webhook sem segredo falha fechado", async t => {
  const app = express();
  app.post("/api/wa/webhook", ...waWebhookJson({ secret: "" }), () => assert.fail("Não deve processar"));
  const base = await listen(t, app);
  const response = await fetch(base + "/api/wa/webhook", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  assert.equal(response.status, 503);
});

async function fixture(t) {
  let clock = Date.now();
  const clients = new Map([
    [1, { id: 1, name: "Aluna A", cpf: "12345678901", phone: "31987654321", status: "ativo", pin: null }],
    [2, { id: 2, name: "Aluna B", cpf: "98765432100", phone: "31912345678", status: "ativo", pin: await bcrypt.hash("5678", 10) }],
    [3, { id: 3, name: "Ex aluna", cpf: "11122233344", phone: "31911112222", status: "cancelado", pin: await bcrypt.hash("5678", 10) }],
  ]);
  const prisma = memoryPrisma();
  prisma.client = {
    async findMany({ where }) { return [...clients.values()].filter(c => Object.entries(where).every(([key, value]) => c[key] === value)).map(c => ({ ...c })); },
    async findUnique({ where }) { const value = clients.get(where.id); return value ? { ...value } : null; },
    async update({ where, data }) { Object.assign(clients.get(where.id), data); return { ...clients.get(where.id) }; },
    async updateMany({ where, data }) {
      const value = clients.get(where.id);
      if (!value || value.pin !== where.pin) return { count: 0 };
      Object.assign(value, data); return { count: 1 };
    },
  };
  prisma.booking = { async findMany() { return []; } };
  const clientByCpf = async (cpf, unit) => selectPortalEnrollment(await portalEnrollments(prisma, cpf), unit);
  const app = express(); app.use(express.json());
  const access = createAccessControl({ prisma, now: () => clock, isPublicApi: req => /^\/api\/(auth\/|portal\/|admin\/(setup|login|exists|register)$)/.test(req.path) });
  app.use(access.middleware); app.use(access.router);
  const portal = createPortalAuth({ prisma, clientByCpf, now: () => clock, canEnter: client => ({ ok: !!client && client.status === "ativo", motivo: "Matrícula inativa." }), safeClient: ({ pin, ...client }) => ({ ...client, hasPin: !!pin }) });
  app.use(portal.router);
  app.use("/api/portal/:key", portal.requireSession);
  let mutations = 0;
  app.get("/api/portal/:key", (req, res) => res.json({ id: req.portalClient.id }));
  app.post("/api/portal/:key/:action/:id?", (req, res) => { mutations++; res.json({ id: req.portalClient.id }); });
  // Caminhos legados são cobertos pelo mesmo limite, independentemente do nome do parâmetro.
  app.post("/api/portal/:phone/legacy/:id/action", (req, res) => { mutations++; res.json({ ok: true }); });
  app.use((e, _req, res, _next) => res.status(e.status || 500).json({ error: e.message }));
  const base = await listen(t, app);
  const request = async (method, path, body, token, admin) => {
    const response = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(token ? { "X-Portal-Token": token } : {}), ...(admin ? { Authorization: `Bearer ${admin}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json() };
  };
  const setup = await request("POST", "/api/admin/setup", { username: "admin", password: "SenhaTeste123" });
  const admin = setup.data.token;
  return { request, clients, prisma, admin, advance: ms => { clock += ms; }, mutations: () => mutations };
}

test("cadastro elegível sem PIN pode criar PIN pelo CPF e entrar", async t => {
  const f = await fixture(t);
  assert.equal((await f.request("POST", "/api/auth/set-pin", { cpf: "00000000000", pin: "1234" })).status, 404);
  assert.equal((await f.request("POST", "/api/auth/set-pin", { cpf: "11122233344", pin: "1234" })).status, 403);
  assert.equal((await f.request("POST", "/api/auth/set-pin", { cpf: "12345678901", pin: "123" })).status, 400);
  assert.equal(f.clients.get(1).pin, null);
  const created = await f.request("POST", "/api/auth/set-pin", { cpf: "123.456.789-01", pin: "0123" });
  assert.equal(created.status, 200);
  assert.equal(created.data.client.pin, undefined);
  assert.equal(await bcrypt.compare("0123", f.clients.get(1).pin), true);
  assert.equal((await f.request("GET", "/api/portal/12345678901", null, created.data.portalToken)).status, 200);
  assert.equal((await f.request("POST", "/api/auth/set-pin", { cpf: "12345678901", pin: "0000" })).status, 409);
  assert.equal((await f.request("POST", "/api/auth/login", { cpf: "12345678901", pin: "0123" })).status, 200);
});

test("sessão vincula conta em todos os aliases e operações; logout revoga", async t => {
  const f = await fixture(t);
  for (const key of ["98765432100", "31912345678", "2"]) {
    assert.equal((await f.request("GET", `/api/portal/${key}`)).status, 401);
    for (const action of ["book", "cancel/1", "absence/1", "extra", "legacy/1/action"]) {
      assert.equal((await f.request("POST", `/api/portal/${key}/${action}`, {})).status, 401);
    }
  }
  assert.equal(f.mutations(), 0);
  const login = await f.request("POST", "/api/auth/login", { cpf: "98765432100", pin: "5678" });
  assert.equal(login.status, 200); const token = login.data.portalToken;
  for (const key of ["98765432100", "31912345678", "2"]) {
    assert.equal((await f.request("GET", `/api/portal/${key}`, null, token)).data.id, 2);
    assert.equal((await f.request("POST", `/api/portal/${key}/book`, {}, token)).status, 200);
  }
  assert.equal((await f.request("GET", "/api/portal/12345678901", null, token)).status, 403);
  assert.equal((await f.request("POST", "/api/portal/1/cancel/1", {}, token)).status, 403);
  assert.equal((await f.request("GET", "/api/portal/2", null, token.slice(1))).status, 401);
  await f.request("POST", "/api/auth/logout", null, token);
  assert.equal((await f.request("GET", "/api/portal/2", null, token)).status, 401);
});

test("somente equipe autorizada redefine PIN; reset revoga sessões e libera nova criação", async t => {
  const f = await fixture(t);
  assert.equal((await f.request("DELETE", "/api/clients/2/pin")).status, 401);
  const user = await f.request("POST", "/api/admin/users", { username: "instrutora", password: "SenhaTeste123", role: "instrutora" }, null, f.admin);
  assert.equal(user.status, 201);
  const instructor = await f.request("POST", "/api/admin/login", { username: "instrutora", password: "SenhaTeste123" });
  assert.equal((await f.request("DELETE", "/api/clients/2/pin", null, null, instructor.data.token)).status, 403);

  const login = await f.request("POST", "/api/auth/login", { cpf: "98765432100", pin: "5678" });
  assert.equal(login.status, 200);
  const reset = await f.request("DELETE", "/api/clients/2/pin", null, null, f.admin);
  assert.deepEqual(reset, { status: 200, data: { ok: true } });
  assert.equal(f.clients.get(2).pin, null);
  assert.equal((await f.request("GET", "/api/portal/2", null, login.data.portalToken)).status, 401);
  assert.equal((await f.request("POST", "/api/auth/login", { cpf: "98765432100", pin: "5678" })).status, 401);
  const created = await f.request("POST", "/api/auth/set-pin", { cpf: "98765432100", pin: "1234" });
  assert.equal(created.status, 200);
  assert.equal((await f.request("GET", "/api/portal/2", null, created.data.portalToken)).status, 200);
  f.advance(12 * 60 * 60 * 1000);
  assert.equal((await f.request("GET", "/api/portal/2", null, created.data.portalToken)).status, 401);
});

test("tentativas de PIN são limitadas pela conta, inclusive com CPF formatado", async t => {
  const f = await fixture(t);
  for (let i = 0; i < 5; i++) {
    assert.equal((await f.request("POST", "/api/auth/login", { cpf: i % 2 ? "987.654.321-00" : "98765432100", pin: "0000" })).status, 401);
  }
  assert.equal((await f.request("POST", "/api/auth/login", { cpf: "98765432100", pin: "5678" })).status, 429);
  f.advance(15 * 60 * 1000);
  assert.equal((await f.request("POST", "/api/auth/login", { cpf: "98765432100", pin: "5678" })).status, 200);
  assert.equal((await f.request("POST", "/api/auth/login", { cpf: "11122233344", pin: "5678" })).status, 403);
});

test("cadastros simultâneos não sobrescrevem o PIN", async t => {
  const f = await fixture(t);
  const results = await Promise.all(["1234", "9876"].map(pin => f.request("POST", "/api/auth/set-pin", { cpf: "12345678901", pin })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winner = results.findIndex(r => r.status === 200);
  assert.equal(await bcrypt.compare(["1234", "9876"][winner], f.clients.get(1).pin), true);
});

test("reset iniciado durante a criação revoga a sessão recém-emitida", { timeout: 5000 }, async t => {
  const f = await fixture(t);
  let signalCreationReady, resumeCreation, signalResetReady;
  const creationReady = new Promise(resolve => { signalCreationReady = resolve; });
  const creationPaused = new Promise(resolve => { resumeCreation = resolve; });
  const resetReady = new Promise(resolve => { signalResetReady = resolve; });
  const { findUnique, updateMany } = f.prisma.client;
  f.prisma.client.updateMany = async args => {
    signalCreationReady();
    await creationPaused;
    return updateMany(args);
  };
  const creation = f.request("POST", "/api/auth/set-pin", { cpf: "12345678901", pin: "1234" });
  await creationReady;
  f.prisma.client.findUnique = async args => {
    signalResetReady();
    return findUnique(args);
  };
  const reset = f.request("DELETE", "/api/clients/1/pin", null, null, f.admin);
  await resetReady;
  resumeCreation();

  const [created, resetResult] = await Promise.all([creation, reset]);
  assert.equal(created.status, 200);
  assert.equal(resetResult.status, 200);
  assert.equal(f.clients.get(1).pin, null);
  assert.equal((await f.request("GET", "/api/portal/1", null, created.data.portalToken)).status, 401);
});

test("integração do servidor cobre todas as rotas antes de webhook e portal", () => {
  const source = readFileSync(new URL("../src/server.js", import.meta.url), "utf8");
  assert.ok(source.indexOf('app.post("/api/wa/webhook", ...waWebhookJson())') < source.indexOf('app.use(express.json())'));
  assert.ok(source.indexOf('app.use("/api/portal/:key", portalAuth.requireSession)') < source.indexOf('app.post("/api/portal/'));
  assert.ok(source.indexOf('app.use(access.middleware)') < source.indexOf('app.use(portalAuth.router)'));
  assert.equal(source.includes("clientByPortalKey"), false, "a rota usa a identidade da sessão, sem nova resolução ambígua");
  assert.equal((source.match(/app\.post\("\/api\/auth\/(set-pin|login)"/g) || []).length, 0, "nenhum caminho antigo contorna a autenticação");
});

test("homônimas não compartilham aulas; formatação do telefone é preservada", async () => {
  const client = { id: 1, name: "Maria Silva", phone: "(31) 98765-4321" };
  const own = { clientName: client.name, phone: "+55 (31) 98765-4321" };
  const foreign = { clientName: client.name, phone: "31911112222" };
  const noPhone = { clientName: client.name, phone: null };
  const peers = [{ ...client }, { id: 2, name: client.name, phone: foreign.phone }];
  const prisma = { client: { async findMany() { return peers; } }, booking: { async findMany() { return [own, foreign, noPhone]; } } };
  await bindPortalBookingScope(prisma, client);
  assert.equal(ownsPortalBooking(client, own), true);
  assert.equal(ownsPortalBooking(client, foreign), false);
  assert.equal(ownsPortalBooking(client, noPhone), false);
  const where = bookingWhere(client).OR[1];
  assert.equal(where.phone.in.includes(own.phone), true);
  assert.equal(where.phone.in.includes(foreign.phone), false);
  assert.equal(where.phone.in.includes(null), false);
  peers.push({ id: 3, name: client.name, phone: "5531987654321" });
  await assert.rejects(bindPortalBookingScope(prisma, client), { status: 403 });
  await assert.rejects(bindPortalBookingScope(prisma, { id: 4, name: "Sem telefone", phone: null }), { status: 403 });
});

test("troca de conta ignora login atrasado e 401 de sessão anterior", async t => {
  const originalFetch = globalThis.fetch, originalWindow = globalThis.window;
  const events = new EventTarget();
  globalThis.window = events;
  t.after(() => { globalThis.fetch = originalFetch; globalThis.window = originalWindow; });
  const { api } = await import(new URL(`../../frontend/src/api.js?test=${crypto.randomUUID()}`, import.meta.url));
  let releaseA, releaseGet;
  let expired = 0;
  events.addEventListener("fqc-portal-expired", () => expired++);
  const sent = [];
  globalThis.fetch = async (url, options) => {
    sent.push({ url, headers: options.headers });
    if (url.endsWith("/login")) {
      const { cpf } = JSON.parse(options.body);
      if (cpf === "A") return new Promise(resolve => { releaseA = () => resolve(Response.json({ portalToken: "token-A", client: { id: 1 } })); });
      return Response.json({ portalToken: "token-B", client: { id: 2 } });
    }
    if (url === "/api/portal/A") return new Promise(resolve => { releaseGet = () => resolve(Response.json({ error: "expirada" }, { status: 401 })); });
    return Response.json({ ok: true });
  };
  const pendingLogin = api.auth.login("A", "1234");
  const staleLogin = assert.rejects(pendingLogin, /Acesso cancelado/);
  await api.auth.logout();
  await api.auth.login("B", "5678");
  releaseA(); await staleLogin;
  await api.portal.get("B");
  assert.equal(sent.at(-1).headers["X-Portal-Token"], "token-B");
  const oldGet = api.portal.get("A");
  const staleGet = assert.rejects(oldGet, /expirada/);
  await api.auth.logout();
  // Outro login deve emitir outro token, inclusive para a mesma conta.
  globalThis.fetch = async (url, options) => {
    sent.push({ url, headers: options.headers });
    return url.endsWith("/login") ? Response.json({ portalToken: "token-B-novo", client: { id: 2 } }) : Response.json({ ok: true });
  };
  await api.auth.login("B", "5678");
  releaseGet(); await staleGet;
  assert.equal(expired, 0);
  await api.portal.get("B");
  assert.equal(sent.at(-1).headers["X-Portal-Token"], "token-B-novo");
});

test("cada unidade do mesmo CPF exige seu PIN e abre sua própria sessão", async t => {
  const f = await fixture(t);
  const first = f.clients.get(2);
  first.unit = "Ipatinga";
  f.clients.set(4, { ...first, id: 4, unit: "Timóteo", pin: null });
  const login = (pin, unit) => f.request("POST", "/api/auth/login", { cpf: first.cpf, pin, unit });
  const setup = unit => f.request("POST", "/api/auth/set-pin", { cpf: first.cpf, pin: "9132", unit });
  assert.equal((await login("5678")).status, 409);
  assert.equal((await setup()).status, 409);
  assert.equal((await login("5678", "Timóteo")).status, 401);
  const second = await setup("Timóteo");
  assert.equal(second.status, 200);
  assert.equal(second.data.client.id, 4);
  const original = await login("5678", "Ipatinga");
  assert.equal(original.status, 200);
  assert.equal(original.data.client.id, 2);
  assert.equal((await login("9132", "Ipatinga")).status, 401);
  const path = "/api/portal/" + first.cpf;
  assert.equal((await f.request("GET", path, null, original.data.portalToken)).data.id, 2);
  assert.equal((await f.request("GET", path, null, second.data.portalToken)).data.id, 4);
  assert.equal((await f.request("GET", "/api/portal/4", null, original.data.portalToken)).status, 403);
});

test("reservas com CPF e telefone compartilhados são separadas pelo ID ou unidade", async () => {
  const first = { id: 1, name: "Aluna Teste", unit: "Ipatinga", phone: "31911112222" };
  const second = { ...first, id: 2, unit: "Timóteo" };
  const legacy = { clientId: null, clientName: first.name, phone: first.phone, unit: first.unit };
  const prisma = {
    client: { async findMany({ where }) { return [first, second].filter(c => c.unit === where.unit); } },
    booking: { async findMany({ where }) { return [{ ...legacy, unit: where.unit }]; } },
  };
  await bindPortalBookingScope(prisma, first);
  await bindPortalBookingScope(prisma, second);
  assert.deepEqual(bookingWhere(first).OR[0], { clientId: 1 });
  assert.equal(ownsPortalBooking(first, legacy), true);
  assert.equal(ownsPortalBooking(second, legacy), false);
  const viaId = { ...legacy, clientId: 2 };
  assert.equal(ownsPortalBooking(first, viaId), false);
  assert.equal(ownsPortalBooking(second, viaId), true);
});

test("criação e transferência recusam cadastro repetido na mesma unidade", async () => {
  const first = { id: 1, cpf: "12345678901", name: "Aluna Teste", phone: "31911112222", unit: "Ipatinga" };
  const records = [{ ...first }];
  const whereMatches = (c, where) => where.OR.some(({ unit }) => c.unit === unit) &&
    (!where.id || c.id !== where.id.not) && (where.cpf === undefined || where.cpf === c.cpf) &&
    (!where.name || where.name === c.name);
  const db = { client: {
    async findFirst({ where }) { return records.find(c => whereMatches(c, where)); },
    async findMany({ where }) { return records.filter(c => whereMatches(c, where)); },
    async create({ data }) { const created = { ...data, id: records.length + 1, pin: null }; records.push(created); return created; },
  } };
  const { id, ...data } = first;
  await assert.rejects(createEnrollment(db, data), { status: 409 });
  const second = await createEnrollment(db, { ...data, unit: "Timóteo" });
  assert.equal(second.id, 2);
  assert.equal(second.pin, null);
  assert.deepEqual(records[0], first);
  await assert.rejects(createEnrollment(db, { ...data, unit: "Timóteo" }), { status: 409 });
  await assert.rejects(checkEnrollmentChange(db, second, { unit: "Ipatinga" }), { status: 409 });
});
