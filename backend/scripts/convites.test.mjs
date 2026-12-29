/* Pedidos de 27/12/2026: convite de aluna, cartão bloqueado por atraso e termos. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { allowed } from "../src/accessPolicy.js";
import { TERMOS_VERSAO } from "../src/cadastroAluna.js";
import { criarConvites, DIAS_DO_CODIGO, mesDoDesconto, podeConvidar, situacaoDoConvite, sortearCodigo } from "../src/convites.js";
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

test("convite do mês: vale 15 dias, uma indicação, e o próximo só no mês seguinte", () => {
  const convite = { codigo: "ANA2345", mes: "2026-12", validoAte: "2027-01-12" };
  const ver = (extra = {}) => situacaoDoConvite({ convite, usos: 0, limite: 1, fim: null, hoje, ...extra });
  assert.equal(DIAS_DO_CODIGO, 15);
  assert.equal(ver({ convite: null }).etapa, "gerar");
  assert.equal(ver({ convite: { codigo: "ANA2345", mes: null, validoAte: null } }).etapa, "gerar", "código antigo, sem prazo");
  assert.deepEqual(ver(), { etapa: "valendo", codigo: "ANA2345", validoAte: "2027-01-12", restantes: 1 });
  assert.deepEqual(ver({ usos: 1 }), { etapa: "usado", validoAte: "2027-01-12", proximoEm: "2027-01-01" });
  assert.equal(ver({ usos: 1, limite: 2 }).restantes, 1);
  // virou o mês: o código em aberto continua valendo até o último dia; usado ou vencido, libera o novo
  assert.equal(ver({ hoje: "2027-01-12" }).etapa, "valendo");
  assert.equal(ver({ hoje: "2027-01-13" }).etapa, "gerar");
  assert.equal(ver({ hoje: "2027-01-01", usos: 1 }).etapa, "gerar");
  const cedo = { codigo: "ANA2345", mes: "2027-01", validoAte: "2027-01-17" };
  assert.deepEqual(ver({ convite: cedo, hoje: "2027-01-18" }), { etapa: "vencido", validoAte: "2027-01-17", proximoEm: "2027-02-01" });
});

test("fim da campanha encurta o prazo do código e não promete um próximo", () => {
  const convite = { codigo: "ANA2345", mes: "2027-02", validoAte: "2027-02-16" };
  const ver = extra => situacaoDoConvite({ convite, usos: 0, limite: 1, fim: "2027-02-08", hoje: "2027-02-05", ...extra });
  assert.equal(ver().validoAte, "2027-02-08");
  assert.equal(ver({ usos: 1 }).proximoEm, null);
});

const regular = { emDia: async () => true, exigirEmDia: async () => {} };
function bancadaDoCodigo({ dia = hoje, linha = null, usos = [], ativo = true } = {}) {
  const estado = { dia, linha };
  const cliente = { id: 1, name: "Ana Lima", cpf: "11111111111", status: "ativo", plan: "mensalista", matriculaStatus: "paga" };
  const prisma = {
    client: { findUnique: async () => cliente, findMany: async () => [] },
    voucher: { findFirst: async () => ({ id: 1, ativo, fim: null, convite: true, convitesPorAluna: 1 }), findUnique: async () => null },
    voucherUso: { count: async ({ where }) => usos.filter(c => c === where.conviteCodigo).length },
    conviteAluna: {
      findUnique: async () => (estado.linha ? { ...estado.linha, client: cliente } : null),
      updateMany: async ({ where, data }) => {
        if (!estado.linha || estado.linha.mes === where.OR[1].mes.not) return { count: 0 };
        Object.assign(estado.linha, data); return { count: 1 };
      },
      create: async ({ data }) => { if (estado.linha) throw Object.assign(new Error("repetido"), { code: "P2002" }); estado.linha = { ...data }; },
    },
  };
  const convites = criarConvites({ ...regular,
    prisma, hoje: () => estado.dia, somarDias: (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), fmtDia: d => d, jaEhAluna: () => false,
  });
  return { convites, estado, cliente, usos };
}

test("dois toques no botão geram um código só, com 15 dias", async () => {
  const { convites, estado, cliente } = bancadaDoCodigo();
  const [a, b] = await Promise.all([convites.gerarConvite(cliente), convites.gerarConvite(cliente)]);
  assert.equal(a.codigo, b.codigo);
  assert.deepEqual([estado.linha.mes, estado.linha.validoAte], ["2026-12", "2027-01-11"]);
});

test("usado ou vencido no mês não gera outro; no mês seguinte gera", async () => {
  const { convites, estado, cliente, usos } = bancadaDoCodigo({ dia: "2027-01-02" });
  const primeiro = await convites.gerarConvite(cliente);
  estado.dia = "2027-01-20";
  await assert.rejects(convites.gerarConvite(cliente), /já venceu.*2027-02-01/);
  await assert.rejects(convites.gerarConvite(cliente), { status: 409, code: 409 }); // rota() e server.js leem campos diferentes
  estado.dia = "2027-01-10"; usos.push(primeiro.codigo);
  await assert.rejects(convites.gerarConvite(cliente), /já foi usado.*2027-02-01/);
  estado.dia = "2027-02-01";
  assert.notEqual((await convites.gerarConvite(cliente)).codigo, primeiro.codigo);
});

test("desligado não gera; código vencido, sem prazo ou já usado é recusado", async () => {
  const desligado = bancadaDoCodigo({ ativo: false });
  await assert.rejects(desligado.convites.gerarConvite(desligado.cliente), /não estão ligados/);
  const convida = { clientId: 9, cpf: "22222222222" };
  const tentar = async (linha, usos) => {
    const { convites } = bancadaDoCodigo({ linha, usos });
    return convites.conferirConvite(await convites.voucherDoConvite(linha.codigo), convida);
  };
  await tentar({ codigo: "ANA2345", mes: "2026-12", validoAte: hoje });
  await assert.rejects(tentar({ codigo: "ANA2345", mes: "2026-12", validoAte: "2026-12-26" }), /venceu em 2026-12-26/);
  await assert.rejects(tentar({ codigo: "ANA2345", mes: null, validoAte: null }), /venceu/);
  await assert.rejects(tentar({ codigo: "ANA2345", mes: "2026-12", validoAte: hoje }, ["ANA2345"]), /já foi usado/);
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
  const convites = criarConvites({ ...regular,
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
