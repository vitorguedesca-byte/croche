// node test-ja-aluna.mjs — ficha de quem já é aluna em outra unidade não conta como aluna nova
import { alunaEmOutraUnidade, FORA_DAS_CONTAS, MOTIVOS_PERDA } from "./src/funil.js";

let falhas = 0;
const ok = (cond, msg) => { if (cond) console.log("✓", msg); else { falhas++; console.log("✗", msg); } };

const CPF = "12345678909";
const ipatinga = { id: 128, unit: "Ipatinga", plan: "mensalista", status: "ativo", cpf: CPF, phone: "(31) 98888-7777", name: "Júnia Teste", createdAt: "2026-03-01T12:00:00Z" };
const timoteo = { id: 282, unit: "Timóteo", plan: "avulso", status: "ativo", firstClass: true, cpf: CPF, phone: "31988887777", name: "Junia Teste", createdAt: "2026-12-12T12:00:00Z" };

ok(alunaEmOutraUnidade(timoteo, [ipatinga, timoteo])?.id === 128, "a ficha nova de Timóteo é de quem já é aluna em Ipatinga");
ok(alunaEmOutraUnidade(ipatinga, [ipatinga, timoteo]) === null, "a ficha de Ipatinga continua sendo a aluna (a mais antiga vale)");
ok(alunaEmOutraUnidade(timoteo, [{ ...ipatinga, plan: "avulso", matriculaStatus: null }]) === null, "a outra ficha também é só avulsa: as duas são leads");
ok(alunaEmOutraUnidade(timoteo, [{ ...ipatinga, plan: "avulso", matriculaStatus: "paga" }])?.id === 128, "matrícula paga na outra unidade também conta");
ok(alunaEmOutraUnidade(timoteo, [{ ...ipatinga, status: "inativo" }]) === null, "ex-aluna de outra unidade que volta é lead nova");
ok(alunaEmOutraUnidade(timoteo, [{ ...ipatinga, cpf: "98765432100" }]) === null, "CPF diferente: outra pessoa, mesmo com o mesmo telefone");
ok(alunaEmOutraUnidade(timoteo, [{ ...ipatinga, unit: "Timóteo" }]) === null, "ficha na mesma unidade não entra nessa regra");
ok(alunaEmOutraUnidade({ ...timoteo, cpf: null }, [{ ...ipatinga, cpf: null }])?.id === 128, "sem CPF: mesmo telefone e mesmo nome (sem acento) é a mesma pessoa");
ok(alunaEmOutraUnidade({ ...timoteo, cpf: null, name: "Maria Teste" }, [{ ...ipatinga, cpf: null }]) === null, "sem CPF: mãe e filha no mesmo telefone são pessoas diferentes");
ok(alunaEmOutraUnidade(timoteo, []) === null && alunaEmOutraUnidade(null, [ipatinga]) === null, "sem fichas ou sem ficha: null");
ok(FORA_DAS_CONTAS.includes("ja_aluna") && FORA_DAS_CONTAS.includes("nao_lead"), "\"já é aluna\" sai das contas como \"não era lead\"");
ok(MOTIVOS_PERDA.ja_aluna === "Já é aluna em outra unidade", "o motivo tem texto para o painel");

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log("\nTudo certo.");
