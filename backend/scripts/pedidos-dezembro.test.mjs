/* Regras de 24/12/2026: ponto das instrutoras, ciclo de fechamento, previsão de
   caixa, comparativo, cadastro pelo portal e o que cada perfil alcança. */
import assert from "node:assert/strict";
import test from "node:test";
import { allowed, FULL_ACCESS } from "../src/accessPolicy.js";
import { competenciaDaAula, competenciaEncerrada, situacaoDoPonto } from "../src/aulasMinistradas.js";
import { validarCadastro } from "../src/cadastroAluna.js";
import { comparar, periodoDe } from "../src/comparativo.js";
import { projetar, provisaoDasAulas } from "../src/planejamento.js";
import { comporPrevisao, variacao } from "../../frontend/src/financeiroDados.js";

test("ponto abre 10 min antes e fecha 10 min depois do início", () => {
  const slot = { date: "2026-12-24", time: "09:00" };
  const as = hora => situacaoDoPonto(slot, new Date(`2026-12-24T${hora}-03:00`)).estado;
  assert.equal(as("08:49:59"), "cedo");
  assert.equal(as("08:50:00"), "aberto");
  assert.equal(as("09:10:59"), "aberto");
  assert.equal(as("09:11:00"), "encerrado");
  const { abre, fecha } = situacaoDoPonto(slot);
  assert.deepEqual([abre, fecha], ["08:50", "09:10"]);
});

test("ciclo de 10 a 9, inclusive na virada do ano", () => {
  assert.equal(competenciaDaAula("2026-12-09"), "2026-12");
  assert.equal(competenciaDaAula("2026-12-10"), "2027-01");
  assert.equal(competenciaDaAula("2027-01-09"), "2027-01");
  assert.equal(competenciaEncerrada("2027-01-09"), "2026-12");
  assert.equal(competenciaEncerrada("2027-01-10"), "2027-01");
});

test("previsão parte do saldo e soma só o que já existe", () => {
  const aula = provisaoDasAulas([{ dia: "2026-12-20", centavos: 4500 }])[0];
  assert.equal(aula.vencimento, "2027-01-10");
  const p = projetar("2026-12-24", 0, [
    { tipo: "pagar", vencimento: "2026-12-20", centavos: 1000, liquidado: 0 },
    { tipo: "receber", vencimento: "2026-12-26", centavos: 5000, liquidado: 2000 }, aula,
  ], [{ dueDate: "2026-12-10", amountCents: 700 }], [{ aberturaEm: "2026-01-01", saldoInicial: 10000 }], [{ dueDate: "2027-02-10", amountCents: 900 }]);
  const previsao = { ...p, semConta: 300 };
  const tudo = comporPrevisao(previsao, { atrasados: true, semConta: true, estimadas: true });
  assert.equal(tudo.inicial, 10300);
  assert.equal(tudo.linhas[0].saldo, 10300 + 700 - 1000);
  assert.equal(tudo.linhas.at(-1).saldo, 10300 + 700 - 1000 + 3000 - 4500 + 900);
  // Desmarcar as opções tira a receita incerta, nunca a dívida vencida.
  const certo = comporPrevisao(previsao, { atrasados: false, semConta: false, estimadas: false });
  assert.equal(certo.linhas.at(-1).saldo, 10000 - 1000 + 3000 - 4500);
});

test("comparativo usa o mesmo ponto do período anterior", () => {
  assert.deepEqual(periodoDe("semana", "2026-12-27"), { de: "2026-12-21", ate: "2026-12-27" });
  assert.deepEqual(periodoDe("mes", "2026-01-15", -1), { de: "2025-12-01", ate: "2025-12-31" });
  const v = recebido => ({ recebido, despesas: 0, matriculas: 0 });
  const r = comparar("mes", "2026-12-15", new Map([
    ["2026-10-05", v(1000)], ["2026-10-20", v(400)], ["2026-11-05", v(1000)], ["2026-11-20", v(600)], ["2026-12-05", v(1500)],
  ]));
  assert.equal(r.atual.recebido, 1500);
  assert.equal(r.mesmoPonto.recebido, 1000);
  assert.equal(r.anterior.recebido, 1600);
  assert.equal(r.previsto.recebido, 1500 + 500); // só os dois meses com histórico entram na média
  assert.equal(r.seguinte.recebido, 1500);
  // Dia 31 contra um mês de 30 dias não invade o mês seguinte.
  assert.equal(comparar("mes", "2026-12-31", new Map([["2026-11-30", v(10)]])).mesmoPonto.ate, "2026-11-30");
  // Sem histórico anterior não há previsão inventada.
  assert.equal(comparar("mes", "2026-12-15", new Map([["2026-12-05", v(10)]])).previsto, null);
});

test("percentual não existe sem base e respeita resultado negativo", () => {
  assert.deepEqual(variacao(150, 100), { valor: 50, percentual: 0.5 });
  assert.deepEqual(variacao(50, 0), { valor: 50, percentual: null });
  assert.deepEqual(variacao(-50, -100), { valor: 50, percentual: 0.5 });
});

test("cadastro pelo portal valida e nunca devolve CPF nem unidade", () => {
  const ok = { name: "ana maria souza", phone: "(31) 98888-1234", email: "", birthday: "1980-05-14", cpf: "1", unit: "Outra" };
  assert.deepEqual(Object.keys(validarCadastro(ok, "2026-12-24")).sort(), ["birthday", "email", "name", "phone"]);
  assert.equal(validarCadastro(ok, "2026-12-24").name, "Ana Maria Souza");
  for (const ruim of [{ name: "Ana" }, { phone: "123" }, { email: "ana@" }, { birthday: "2027-01-01" }])
    assert.throws(() => validarCadastro({ ...ok, ...ruim }, "2026-12-24"));
});

test("instrutora bate o ponto, mas não mexe em valores nem em configurações", () => {
  const instrutora = { role: "instrutora", permissions: { agenda: 1 } };
  assert.ok(allowed(instrutora, "POST", "/api/aulas-ministradas/ponto"));
  assert.ok(!allowed(instrutora, "POST", "/api/aulas-ministradas"));
  assert.ok(!allowed(instrutora, "PUT", "/api/aulas-ministradas/valores/1"));
  assert.ok(!allowed(instrutora, "PUT", "/api/settings"));
  // Nem um perfil personalizado com todos os módulos altera as configurações.
  const completo = { role: "equipe", permissions: FULL_ACCESS };
  assert.ok(!allowed(completo, "PUT", "/api/settings"));
  assert.ok(allowed({ role: "admin", permissions: FULL_ACCESS }, "PUT", "/api/settings"));
});
