// node test-outra-unidade.mjs — aviso dos créditos que estão na ficha da outra unidade
import { fichasEmOutraUnidade, beneficiosParaAvisar } from "./src/clientEnrollment.js";

let falhas = 0;
const ok = (cond, msg) => { if (cond) console.log("✓", msg); else { falhas++; console.log("✗", msg); } };

const ipatinga = { id: 128, unit: "Ipatinga", plan: "mensalista" };
const timoteo = { id: 282, unit: "Timóteo", plan: "avulso" };
const semUnidade = { id: 300, unit: null };

ok(JSON.stringify(fichasEmOutraUnidade([ipatinga, timoteo], timoteo).map((c) => c.id)) === "[128]", "da ficha de Timóteo, a outra é a de Ipatinga");
ok(JSON.stringify(fichasEmOutraUnidade([ipatinga, timoteo], ipatinga).map((c) => c.id)) === "[282]", "da ficha de Ipatinga, a outra é a de Timóteo");
ok(fichasEmOutraUnidade([timoteo], timoteo).length === 0, "uma ficha só: nada a avisar");
ok(fichasEmOutraUnidade([timoteo, { id: 290, unit: "Timóteo" }], timoteo).length === 0, "ficha repetida na mesma unidade não entra");
ok(fichasEmOutraUnidade([timoteo, semUnidade], timoteo).length === 0, "ficha sem unidade não entra");
ok(fichasEmOutraUnidade(null, timoteo).length === 0, "sem fichas: lista vazia");

const lista = beneficiosParaAvisar([
  { unit: "Ipatinga", creditos: 2, extra: 1, presentes: 0 },
  { unit: "Fabriciano", creditos: 0, extra: 0, presentes: 0 },
  { unit: "Belo Oriente", creditos: 0, extra: 0, presentes: 1 },
]);
ok(JSON.stringify(lista.map((b) => b.unit)) === '["Ipatinga","Belo Oriente"]', "só avisa a unidade em que sobrou algo para marcar");
ok(beneficiosParaAvisar([]).length === 0, "nada em lugar nenhum: sem aviso");

if (falhas) { console.log(`\n${falhas} falha(s)`); process.exit(1); }
console.log("\nTudo certo.");
