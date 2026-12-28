import test from "node:test";
import assert from "node:assert/strict";
import { dadosMensalidade, dadosInstrutora, gerarPdf } from "../src/recibos.js";
import { periodoMes } from "../src/acompanhamento.js";
import { allowed } from "../src/accessPolicy.js";
import express from "express";
import { once } from "node:events";
import { criarBeneficios, temCartao } from "../src/beneficios.js";

const pago = { id: 14, client: { name: "Joana", unit: "Timóteo" }, competencia: "2026-12", paidAt: "2026-12-11", status: "pago", amountCents: 12000 };
const instrutora = { id: 7, role: "instrutora", active: true };
const lancamento = { tipo: "pagar", contato: "Mariana", chaveFechamento: "7:2026-12", competencia: "2026-12", centavos: 30000, aulas: [{ instrutoraId: 7 }] };
const baixa = { id: 20, lancamento, dia: "2026-12-10", forma: "Pix", centavos: -15000 };

test("recibo em PDF usa o valor cobrado e informa a limitação dos registros antigos", async () => {
  const dados = dadosMensalidade({ ...pago, recebidoCents: 12350, pagoPorTxid: "pix" });
  assert.equal(dados.total, 12350);
  assert.match(dadosMensalidade(pago).valorLabel, /original/);
  assert.equal((await gerarPdf(dados)).subarray(0, 5).toString(), "%PDF-");
  for (const patch of [{ status: "pendente" }, { status: "cancelado" }, { amountCents: 0 }]) {
    assert.throws(() => dadosMensalidade({ ...pago, ...patch }), { status: 404 });
  }
});

test("comprovante se limita à baixa individual da própria instrutora e recusa estorno", async () => {
  const dados = dadosInstrutora(baixa, instrutora);
  assert.equal(dados.total, 15000);
  assert.equal(dadosInstrutora(baixa, { role: "admin" }).total, 15000);
  assert.equal((await gerarPdf(dados)).subarray(0, 5).toString(), "%PDF-");
  for (const patch of [{ estornadoEm: new Date() }, { lancamento: { ...lancamento, cancelado: true } }, { centavos: 1 }, { lancamento: null }]) {
    assert.throws(() => dadosInstrutora({ ...baixa, ...patch }, instrutora), { status: 404 });
  }
  assert.throws(() => dadosInstrutora(baixa, { ...instrutora, id: 8 }), { status: 404 });
});

test("administração mantém metas, respostas e usos fora do acesso da instrutora", () => {
  for (const path of ["/api/admin/metas/2026-11", "/api/admin/satisfacao", "/api/beneficios/usos", "/api/invoices/1/recibo"]) {
    assert.equal(allowed(instrutora, "GET", path), false);
  }
  assert.equal(allowed(instrutora, "GET", "/api/aulas-ministradas/pagamentos/12/comprovante"), true);
  assert.equal(allowed(instrutora, "POST", "/api/aulas-ministradas/pagamentos/12/comprovante"), false);
});

test("histórico mensal usa o horário de Brasília na virada do ano", () => {
  const intervalo = periodoMes("2026-12");
  assert.equal(intervalo.gte.toISOString(), "2026-12-01T03:00:00.000Z");
  assert.equal(intervalo.lt.toISOString(), "2027-01-01T03:00:00.000Z");
  assert.throws(() => periodoMes("2026-13"));
});

test("portal só mostra o cartão a quem tem direito, mesmo em atraso", async () => {
  let clube = { ativo: true };
  const prisma = { clubeBeneficios: { findUnique: async () => clube } };
  const mostra = (dados = {}) => temCartao(prisma, { status: "ativo", plan: "mensalista", matriculaStatus: "nao_aplica", ...dados });
  assert.equal(await mostra(), true);
  assert.equal(await mostra({ plan: "avulso", matriculaStatus: "paga" }), true);
  assert.equal(await mostra({ plan: "avulso" }), false);
  assert.equal(await mostra({ matriculaStatus: "pendente" }), false);
  assert.equal(await mostra({ matriculaStatus: "devolvida" }), false);
  assert.equal(await mostra({ status: "cancelado" }), false);
  clube = { ativo: false };
  assert.equal(await mostra(), false);
  clube = null;
  assert.equal(await mostra(), false);
});

test("consulta do cartão não conta como uso e confirmação exige matrícula e condições atuais", async t => {
  const client = { id: 4, name: "Joana", status: "ativo", plan: "mensalista", unit: "Ipatinga" };
  const parceiro = { id: 8, nome: "Loja A", beneficio: "10%", regras: "À vista" };
  const usos = new Map();
  let emDia = true;
  const prisma = {
    client: { findUnique: async () => client },
    clubeBeneficios: { findUnique: async () => ({ ativo: true }) },
    parceiroBeneficio: { findMany: async () => [parceiro], findFirst: async () => parceiro },
    usoBeneficio: {
      createMany: async ({ data: [item], skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        if (!usos.has(item.consulta)) usos.set(item.consulta, item);
      },
      findUnique: async ({ where }) => usos.get(where.consulta),
    },
    $transaction: fn => fn(prisma),
  };
  const app = express();
  app.use(express.json(), (req, res, next) => { req.portalClient = client; next(); }, criarBeneficios({ prisma, emDia: async () => emDia }));
  const http = app.listen(0, "127.0.0.1");
  await once(http, "listening");
  t.after(() => http.close());
  const path = "http://127.0.0.1:" + http.address().port + "/api/portal/4/beneficios";
  const cartao = await (await fetch(path)).json();
  assert.equal(usos.size, 0);
  const registrar = (conferidoEm = cartao.conferidoEm) => fetch(path + "/parceiros/8/uso", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conferidoEm, consulta: cartao.parceiros[0].consulta }),
  });
  assert.equal((await registrar("2000-01-01")).status, 409);
  assert.equal((await registrar()).status, 200);
  assert.equal((await registrar()).status, 200);
  assert.equal(usos.size, 1);
  parceiro.beneficio = "15%";
  assert.equal((await registrar()).status, 409);
  assert.equal([...usos.values()][0].beneficio, "10%");
  // Mensalidade vencida: o cartão bloqueia na consulta e no uso, e volta com o pagamento.
  parceiro.beneficio = "10%";
  emDia = false;
  assert.deepEqual(await (await fetch(path)).json(), { ativo: false, bloqueado: true });
  const recusa = await registrar();
  assert.equal(recusa.status, 403);
  assert.match((await recusa.json()).error, /bloqueado por atraso/);
  emDia = true;
  assert.equal((await (await fetch(path)).json()).ativo, true);
  client.status = "cancelado";
  assert.equal((await registrar()).status, 403);
});
