/* Pedidos de 27/12/2026: convite de aluna, cartão bloqueado por atraso e termos. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { allowed } from "../src/accessPolicy.js";
import { TERMOS_VERSAO } from "../src/cadastroAluna.js";
import { criarConvites, mesDoDesconto, podeConvidar, sortearCodigo } from "../src/convites.js";
import { REPO_MAX_MES } from "../src/regrasAula.js";
import { normalizarCodigo } from "../src/vouchers.js";

const hoje = "2026-12-27";
const mes = (comp, extra = {}) => ({ comp, status: null, vencimento: null, pacote: false, centavos: 12000, ...extra });

test("código: nome sem acento, quatro caracteres sem ambiguidade e já normalizado", () => {
  for (const nome of ["Inêz Ferreira", "Maria", "Wilhelminaconstantina Souza", "Zoé"]) {
    const codigo = sortearCodigo(nome);
    assert.match(codigo, /^[A-Z]{1,10}[A-HJKMNP-Z2-9]{4}$/);
    assert.equal(normalizarCodigo(codigo), codigo);
    assert.ok(codigo.length <= 20);
  }
  assert.match(sortearCodigo("  "), /^CONVITE/);
});

test("só mensalista ativa e com matrícula resolvida convida", () => {
  const c = { status: "ativo", plan: "mensalista", matriculaStatus: "paga" };
  assert.equal(podeConvidar(c), true);
  assert.equal(podeConvidar({ ...c, status: "inativo" }), false);
  assert.equal(podeConvidar({ ...c, plan: "avulsa" }), false);
  assert.equal(podeConvidar({ ...c, matriculaStatus: "pendente" }), false);
  assert.equal(podeConvidar(null), false);
});

test("desconto pula mês pago, vencido, de pacote e menor que o desconto", () => {
  assert.equal(mesDoDesconto([mes("2026-12", { status: "pago" }), mes("2027-01")], 2000, hoje).comp, "2027-01");
  assert.equal(mesDoDesconto([mes("2026-12", { status: "pendente", vencimento: "2026-12-10" }), mes("2027-01")], 2000, hoje).comp, "2027-01");
  assert.equal(mesDoDesconto([mes("2026-12", { status: "pendente", vencimento: hoje })], 2000, hoje).comp, "2026-12");
  assert.equal(mesDoDesconto([mes("2027-01", { pacote: true }), mes("2027-02", { centavos: 2000 }), mes("2027-03")], 2000, hoje).comp, "2027-03");
  assert.equal(mesDoDesconto([mes("2027-01", { status: "cancelado" })], 2000, hoje), null);
});

function bancada({ aplicar } = {}) {
  const dona = { id: 1, name: "Ana Lima", cpf: "111", status: "ativo", plan: "mensalista", matriculaStatus: "paga" };
  const uso = { id: 7, nome: "Bia", conviteClientId: 1, status: "confirmado", recompensaEm: null, voucher: { conviteDescontoCents: 2000 } };
  const chamadas = [];
  const prisma = {
    client: { findUnique: async () => dona },
    invoice: { findFirst: async ({ where }) => (where.competencia === "2026-12" ? { status: "pago", amountCents: 12000, dueDate: "2026-12-10" } : null) },
    monthlyPrice: { findUnique: async () => null },
    voucherUso: {
      updateMany: async ({ data }) => { if (uso.recompensaEm) return { count: 0 }; Object.assign(uso, data); return { count: 1 }; },
      update: async ({ data }) => Object.assign(uso, data),
    },
  };
  const convites = criarConvites({
    prisma, hoje: () => hoje, somarComp: (c, n) => { const [a, m] = c.split("-").map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); },
    valorDaCompetencia: async () => 120, anotarNaFicha: async () => {}, conciliarUsos: async () => {}, jaEhAluna: () => false,
    aplicarValorNaCompetencia: async (c, comp, valor) => { chamadas.push([c.id, comp, valor]); return aplicar ? aplicar() : { resultado: "agendado" }; },
    nomeMes: c => c, fmtDia: d => d, moeda: v => `R$ ${v}`, log: { log() {}, warn() {} },
  });
  return { convites, uso, chamadas };
}

test("duas rodadas juntas dão um desconto só", async () => {
  const { convites, uso, chamadas } = bancada();
  await Promise.all([convites.recompensar({ ...uso }), convites.recompensar({ ...uso })]);
  assert.deepEqual(chamadas, [[1, "2027-01", 100]]);
  assert.deepEqual([uso.recompensaComp, uso.recompensaCents], ["2027-01", 2000]);
});

test("falha ao aplicar o desconto solta o convite para a próxima rodada", async () => {
  const falha = bancada({ aplicar: () => { throw new Error("banco fora"); } });
  await assert.rejects(falha.convites.recompensar(falha.uso));
  assert.equal(falha.uso.recompensaEm, null);
  const pago = bancada({ aplicar: () => ({ resultado: "pago" }) });
  assert.equal((await pago.convites.recompensar(pago.uso)).ok, false);
  assert.equal(pago.uso.recompensaEm, null);
});

test("convites: Admin e quem tem o módulo de campanhas; instrutora não", () => {
  const com = nivel => ({ role: "equipe", permissions: JSON.stringify({ campanhas: nivel }), profile: null });
  assert.equal(allowed({ role: "admin" }, "GET", "/api/convites"), true);
  assert.equal(allowed({ role: "instrutora" }, "GET", "/api/convites"), false);
  assert.equal(allowed(com(1), "GET", "/api/convites"), true);
  assert.equal(allowed(com(1), "PUT", "/api/convites/programa"), false);
  assert.equal(allowed(com(2), "PUT", "/api/convites/programa"), true);
});

test("termos dizem o que o sistema faz", () => {
  const termos = readFileSync(new URL("../../frontend/public/termos.html", import.meta.url), "utf8").replace(/\s+/g, " ");
  assert.equal(TERMOS_VERSAO, "2026-12-27");
  assert.match(termos, /27 de dezembro de 2026/);
  assert.doesNotMatch(termos, /Não cobramos multa/);
  assert.match(termos, /multa e juros por atraso/);
  assert.match(termos, /de 1 a 4 aulas por semana/);
  assert.equal(REPO_MAX_MES, 2);
  assert.match(termos, /os mesmos para todos os planos/);
});
