import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { indicadores, mesesDoRelatorio } from "../src/relatorioMensal.js";
import { criarPush } from "../src/push.js";
import { criarChaves } from "../src/chaves.js";
import { hojeBR } from "../src/operacao.js";
import { allowed } from "../src/accessPolicy.js";

test("relatório compara janeiro com dezembro e considera fevereiro bissexto", () => {
  assert.deepEqual(mesesDoRelatorio("2026-01", "2026-01-09"), [
    { de: "2026-01-01", ate: "2026-01-09" }, { de: "2025-12-01", ate: "2025-12-31" },
  ]);
  assert.equal(mesesDoRelatorio("2024-03", "2026-01-09")[1].ate, "2024-02-29");
  for (const valor of ["2026-02", "2025-00", "2025-13", null]) assert.throws(() => mesesDoRelatorio(valor, "2026-01-09"));
});

test("faturamento soma taxa e matrícula uma vez e atraso exclui o dia de hoje", () => {
  const hoje = "2026-12-12";
  const [periodo] = mesesDoRelatorio("2026-12", hoje);
  const resultado = indicadores(periodo, [
    { data: hoje, tipo: "matricula", clientId: 1, valor: 180 },
    { data: hoje, tipo: "taxa", clientId: 1, valor: 20 },
    { data: "2026-11-30", tipo: "matricula", clientId: 2, valor: 130 },
  ], [{ dia: hoje, centavos: -5000 }], [
    { dueDate: "2026-12-10", status: "pendente", amountCents: 5000 },
    { dueDate: "2026-12-10", status: "pago", amountCents: 15000 },
    { dueDate: hoje, status: "pendente", amountCents: 9000 },
  ], hoje);
  assert.deepEqual(resultado, { ...periodo, faturamento: 20000, despesas: 5000, resultado: 15000, matriculas: 1, vencidas: 1, atraso: 5000, inadimplencia: 25 });
  assert.equal(indicadores(periodo, [], [], [], hoje).inadimplencia, null);
  assert.equal(allowed({ role: "instrutora", active: true }, "GET", "/api/admin/relatorio-mensal"), false);
});

async function servidor(t, router) {
  const app = express();
  app.use(express.json(), router);
  const http = app.listen(0, "127.0.0.1");
  await once(http, "listening");
  t.after(() => http.close());
  return (path, body, origin) => fetch("http://127.0.0.1:" + http.address().port + path, {
    method: body ? "POST" : "GET", headers: { "content-type": "application/json", origin: origin || "http://localhost" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("a leitura fica na ficha autenticada e aniversários não se repetem por aparelho", async t => {
  const avisos = new Map();
  const prisma = {
    avisoApp: {
      createMany: async ({ data, skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        for (const a of data) avisos.set(a.titular + a.evento, a);
      },
      findMany: async ({ where }) => [...avisos.values()].filter(a => a.titular === where.titular),
      updateMany: async ({ where }) => { assert.equal(where.titular, "aluna:31"); assert.deepEqual(where.id.in, [1]); },
    },
    ...Object.fromEntries(["invoice", "booking", "waitlist", "alunaEvento"].map(tabela => [tabela, { findMany: async () => [] }])),
  };
  const router = express.Router();
  router.use((req, res, next) => {
    req.portalClient = { id: 31, status: "ativo", pin: "configurado", birthday: "2000" + hojeBR().slice(4), name: "Marina Souza" };
    next();
  });
  router.use(criarPush({ prisma }).router);
  const req = await servidor(t, router);
  const path = "/api/portal/31/perfil/avisos";
  await req(path);
  const { itens } = await (await req(path)).json();
  assert.equal(itens.length, 1);
  assert.match(itens[0].mensagem, /Feliz aniversário, Marina!/);
  assert.equal((await req(path + "/ler", { ids: [1] })).status, 204);
});

test("sem chaves no ambiente o servidor cria um par uma vez e reaproveita o do banco", async t => {
  const antes = { publica: process.env.PUSH_PUBLIC_KEY, privada: process.env.PUSH_PRIVATE_KEY };
  delete process.env.PUSH_PUBLIC_KEY;
  delete process.env.PUSH_PRIVATE_KEY;
  t.after(() => {
    if (antes.publica !== undefined) process.env.PUSH_PUBLIC_KEY = antes.publica;
    if (antes.privada !== undefined) process.env.PUSH_PRIVATE_KEY = antes.privada;
  });
  let guardada = null, criadas = 0, outroProcesso = null;
  const chavePush = {
    findUnique: async ({ where }) => { assert.equal(where.id, 1); return guardada; },
    create: async ({ data }) => {
      criadas++;
      if (outroProcesso) { guardada = outroProcesso; throw Object.assign(new Error("duplicada"), { code: "P2002" }); }
      return (guardada = data);
    },
  };
  const publica = async router => (await (await servidor(t, router))("/api/push")).json();

  const primeira = await publica(criarPush({ prisma: { chavePush } }).router);
  assert.match(primeira.publicKey, /^[\w-]{87}$/);
  assert.equal(guardada.id, 1);
  assert.match(guardada.privateKey, /^[\w-]{43}$/);
  assert.deepEqual(await publica(criarPush({ prisma: { chavePush } }).router), primeira);
  assert.equal(criadas, 1);

  // Dois containers no mesmo deploy: quem perde a corrida usa o par do outro.
  guardada = null;
  outroProcesso = { id: 1, publicKey: primeira.publicKey, privateKey: "x".repeat(43) };
  assert.deepEqual(await publica(criarPush({ prisma: { chavePush } }).router), primeira);

  // Falha no banco não derruba o app: segue sem notificações e tenta de novo depois.
  let falhas = 1;
  const instavel = { ...chavePush, findUnique: async () => { if (falhas-- > 0) throw new Error("fora do ar"); return guardada; } };
  const router = criarPush({ prisma: { chavePush: instavel } }).router;
  const req = await servidor(t, router);
  assert.equal((await (await req("/api/push")).json()).publicKey, null);
  assert.equal((await (await req("/api/push")).json()).publicKey, primeira.publicKey);
});

test("chaves de acesso valem no endereço da escola mesmo sem configuração", async t => {
  const antes = process.env.PASSKEY_ORIGINS;
  delete process.env.PASSKEY_ORIGINS;
  const router = criarChaves({ prisma: { chaveAcesso: { findUnique: async () => null } } });
  if (antes !== undefined) process.env.PASSKEY_ORIGINS = antes;
  const req = await servidor(t, router);
  const base = "/api/auth/chaves/aluna/iniciar";
  for (const origem of ["https://fiosquecuram.com.br", "https://www.fiosquecuram.com.br"]) {
    assert.equal((await req(base, {}, origem)).status, 200, origem);
  }
  assert.equal((await req(base, {}, "https://outro-site.com.br")).status, 403);
});

test("chaves exigem origem configurada, verificação local e desafio de uso único", async t => {
  const antes = process.env.PASSKEY_ORIGINS;
  process.env.PASSKEY_ORIGINS = "http://localhost";
  const router = criarChaves({ prisma: { chaveAcesso: { findUnique: async () => null } } });
  if (antes === undefined) delete process.env.PASSKEY_ORIGINS;
  else process.env.PASSKEY_ORIGINS = antes;
  const req = await servidor(t, router);
  const base = "/api/auth/chaves/aluna/";
  assert.equal((await req(base + "iniciar", {}, "http://localhost:8080")).status, 403);
  const { id, options } = await (await req(base + "iniciar", {})).json();
  assert.equal(options.userVerification, "required");
  const dados = { id, resposta: { id: "desconhecida" } };
  assert.equal((await req(base + "entrar", dados)).status, 401);
  assert.equal((await req(base + "entrar", dados)).status, 400);
});
