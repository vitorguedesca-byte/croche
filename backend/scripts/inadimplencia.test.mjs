/* Vitor, 29/12/2026: quem não pagou fica inadimplente no dia seguinte ao
   vencimento e não tem acesso a nenhum benefício até regularizar. */
import test from "node:test";
import assert from "node:assert/strict";
import { criarInadimplencia, INADIMPLENTE } from "../src/inadimplencia.js";
import { criarConvites } from "../src/convites.js";
import { contaDoAtraso } from "../src/regrasAula.js";
import { textoMensalidadeAVencer, textoMensalidadeEmAtraso } from "../src/textosEscola.js";

const banco = faturas => ({
  invoice: {
    count: async ({ where }) => faturas.filter(f => f.clientId === where.clientId && f.status === where.status && f.dueDate < where.dueDate.lt).length,
  },
});
const regra = (dia, faturas) => criarInadimplencia({ prisma: banco(faturas), hoje: () => dia });
const fatura = extra => ({ clientId: 1, status: "pendente", dueDate: "2026-12-10", amountCents: 12000, ...extra });

test("fica inadimplente no dia seguinte ao vencimento, e volta ao pagar", async () => {
  assert.equal(await regra("2026-12-10", [fatura()]).emDia(1), true);
  assert.equal(await regra("2026-12-11", [fatura()]).emDia(1), false);
  assert.equal(await regra("2026-12-11", [fatura({ status: "pago" })]).emDia(1), true);
  assert.equal(await regra("2026-12-11", [fatura({ status: "cancelado" })]).emDia(1), true);
  assert.equal(await regra("2026-12-11", [fatura({ clientId: 2 })]).emDia(1), true);
});

test("uma mensalidade antiga em aberto basta, mesmo com a do mês paga", async () => {
  const faturas = [fatura({ dueDate: "2026-11-10" }), fatura({ status: "pago" })];
  assert.equal(await regra("2026-12-11", faturas).emDia(1), false);
});

test("a recusa sai com o motivo, o código e o status que as rotas leem", async () => {
  const { exigirEmDia } = regra("2026-12-11", [fatura()]);
  await assert.rejects(exigirEmDia(1), { code: 403, status: 403, codigo: "atraso", message: INADIMPLENTE });
  await exigirEmDia(2);
});

test("dentro da transação a conferência usa o banco da transação", async () => {
  const { exigirEmDia } = regra("2026-12-11", []);
  await assert.rejects(exigirEmDia(1, banco([fatura()])), { codigo: "atraso" });
});

test("sem multa e juros o atraso continua aparecendo, pelo valor original", () => {
  const sem = contaDoAtraso(fatura(), "2026-12-15", false);
  assert.deepEqual(sem, { dias: 5, multaCents: 0, jurosCents: 0, totalCents: 12000, atrasada: true });
  const com = contaDoAtraso(fatura(), "2026-12-15", true);
  assert.deepEqual([com.atrasada, com.dias, com.multaCents], [true, 5, 500]);
  assert.ok(com.totalCents > 12000);
  assert.equal(contaDoAtraso(fatura(), "2026-12-10", false).atrasada, false);
});

test("a mensagem só fala em multa e juros quando eles são cobrados", () => {
  const dados = { nome: "Ana Lima", mes: "dezembro de 2026", valor: "R$ 120,00", dias: 5, vencimento: "10/12" };
  assert.match(textoMensalidadeEmAtraso({ ...dados, comEncargos: true }), /Total com multa e juros: R\$ 120,00/);
  assert.match(textoMensalidadeAVencer({ ...dados, comEncargos: true }), /não paga multa nem juros/);
  for (const texto of [textoMensalidadeEmAtraso(dados), textoMensalidadeAVencer(dados)]) {
    assert.doesNotMatch(texto, /multa|juros/);
    assert.match(texto, /R\$ 120,00/);
    assert.doesNotMatch(texto, /undefined|\n{3}/);
  }
});

test("inadimplente não gera convite, e o desconto espera a regularização", async () => {
  const dona = { id: 1, name: "Ana Lima", status: "ativo", plan: "mensalista", matriculaStatus: "paga" };
  let emDia = false, gravacoes = 0;
  const convites = criarConvites({
    hoje: () => "2026-12-11", emDia: async () => emDia,
    exigirEmDia: async () => { if (!emDia) throw Object.assign(new Error(INADIMPLENTE), { codigo: "atraso" }); },
    prisma: {
      client: { findUnique: async () => dona },
      voucher: { findFirst: async () => ({ id: 1, ativo: true, convite: true, convitesPorAluna: 1 }) },
      voucherUso: { updateMany: async () => { gravacoes++; return { count: 0 }; } },
      invoice: { findFirst: async () => null },
      monthlyPrice: { findUnique: async () => null },
    },
    somarComp: c => c, valorDaCompetencia: async () => 120,
  });
  await assert.rejects(convites.gerarConvite(dona), { codigo: "atraso" });
  const uso = { id: 7, conviteClientId: 1, voucher: { conviteDescontoCents: 2000 } };
  const espera = await convites.recompensar(uso);
  assert.equal(espera.ok, false);
  assert.match(espera.motivo, /atraso/);
  assert.equal(gravacoes, 0);
  emDia = true;
  assert.equal((await convites.recompensar(uso)).ok, true);
  assert.equal(gravacoes, 1);
});
