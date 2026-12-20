// Mesma aluna com ficha em duas unidades (caso real: Júnia, Ipatinga mensalista + Timóteo avulsa)
import { parabensDoDia } from "./src/aniversarios.js";
import { mensalistaEmOutraFicha } from "./src/clientEnrollment.js";

let falhas = 0;
const ok = (cond, nome) => { console.log(`${cond ? "  ok" : "FALHA"}  ${nome}`); if (!cond) falhas++; };

const hoje = { mmdd: "12-05", ano: "2027" };
const ipatinga = { id: 128, name: "Júnia Mayrink Vieira", cpf: "123.456.789-01", phone: "31983376252", birthday: "1971-12-05", plan: "mensalista", aniversarioMsgAt: "2026-12-05" };
const timoteo = { id: 282, name: "Júnia Mayrink Vieira", cpf: "12345678901", phone: "(31) 98337-6252", birthday: "1971-12-05", plan: "avulso", aniversarioMsgAt: null };

console.log("\n— parabéns —");
let r = parabensDoDia([timoteo, ipatinga], hoje);
ok(r.length === 1, "duas fichas da mesma pessoa → uma mensagem só");
ok(r[0]?.enviar.id === 128, "vai pela ficha de mensalista");
ok(String(r[0]?.ids.sort()) === "128,282", "marca as duas fichas como já parabenizadas");

r = parabensDoDia([{ ...ipatinga, aniversarioMsgAt: "2027-12-05" }, timoteo], hoje);
ok(r.length === 0, "se uma das fichas já recebeu este ano, a outra não repete");

r = parabensDoDia([{ ...timoteo, aniversarioMsgAt: "2026-12-05" }], hoje);
ok(r.length === 1, "parabéns do ano passado não impede o deste ano");

const gemeaA = { id: 1, name: "Ana Souza", cpf: "11111111111", phone: "31999990000", birthday: "2000-12-05", plan: "avulso" };
const gemeaB = { id: 2, name: "Bia Souza", cpf: "22222222222", phone: "31999990000", birthday: "2000-12-05", plan: "avulso" };
ok(parabensDoDia([gemeaA, gemeaB], hoje).length === 2, "pessoas diferentes no mesmo telefone recebem cada uma a sua");

ok(parabensDoDia([{ ...ipatinga, birthday: "1971-12-06" }], hoje).length === 0, "aniversário de outro dia fica de fora");
ok(parabensDoDia([{ ...ipatinga, phone: "" }], hoje).length === 0, "sem telefone não há para onde mandar");

const semCpf1 = { id: 5, name: "Clara Lima", cpf: null, phone: "31988887777", birthday: "1990-12-05", plan: "mensalista" };
const semCpf2 = { ...semCpf1, id: 6, plan: "avulso" };
ok(parabensDoDia([semCpf1, semCpf2], hoje).length === 1, "sem CPF, mesmo nome e telefone → mesma pessoa");

console.log("\n— matrícula pelo portal —");
ok(mensalistaEmOutraFicha([{ ...ipatinga, unit: "Ipatinga" }, { ...timoteo, unit: "Timóteo" }], { ...timoteo, unit: "Timóteo" }) === "Ipatinga",
  "ficha avulsa de quem já é mensalista em outra unidade → devolve a unidade dessa matrícula");
ok(mensalistaEmOutraFicha([{ ...ipatinga, unit: null }, timoteo], timoteo) === "outra unidade", "ficha de mensalista sem unidade → texto genérico");
ok(mensalistaEmOutraFicha([{ ...ipatinga, unit: "Ipatinga" }], { ...ipatinga, unit: "Ipatinga" }) === null, "a própria ficha não conta");
ok(mensalistaEmOutraFicha([{ ...ipatinga, unit: "Ipatinga", status: "cancelado" }, timoteo], timoteo) === null, "mensalista que saiu (ficha cancelada) pode se matricular de novo");
ok(mensalistaEmOutraFicha([{ ...ipatinga, unit: "Ipatinga", plan: "avulso" }, timoteo], timoteo) === null, "duas fichas avulsas → matrícula liberada");
ok(mensalistaEmOutraFicha([], timoteo) === null, "sem outras fichas → liberada");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
