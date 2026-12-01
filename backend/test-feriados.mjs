// Teste do calendário de feriados (backend/src/feriados.js)
//
// Em feriado a escola não abre. As datas fixas qualquer um confere de cabeça; o
// que precisa de teste são as MÓVEIS — Sexta-feira da Paixão e Corpus
// Christi andam com a Páscoa, e uma conta errada aqui fecha a escola no dia
// errado (ou a mantém aberta num feriado). Os valores abaixo são as datas reais
// desses anos, conferidas fora do sistema.
import {
  domingoDePascoa, feriadosNacionais, feriadosMunicipais, calendarioFeriados,
  anosDoCalendario, feriadoDe, ehFeriado, recessoDe, diasDoPeriodo, PERIODO_MAX_DIAS, retornoDoRecesso,
} from "./src/feriados.js";

let falhas = 0;
const ok = (cond, nome) => { console.log(`${cond ? "  ok" : "FALHA"}  ${nome}`); if (!cond) falhas++; };

console.log("\n— Páscoa (âncora dos móveis) —");
const PASCOA = { 2024: "2024-03-31", 2025: "2025-04-20", 2026: "2026-04-05", 2027: "2027-03-28", 2028: "2028-04-16" };
for (const [ano, esperado] of Object.entries(PASCOA))
  ok(domingoDePascoa(Number(ano)) === esperado, `Páscoa de ${ano} = ${esperado}`);

console.log("\n— nacionais de 2026 —");
const c26 = feriadosNacionais(2026);
ok(!c26["2026-02-17"], "Carnaval não é feriado nacional");
ok(!c26["2026-06-04"], "Corpus Christi não é feriado nacional");

console.log("\n— municipais por unidade —");
const ipa26 = feriadosMunicipais(2026, "Ipatinga");
const tim26 = feriadosMunicipais(2026, "Timóteo");
ok(ipa26["2026-04-03"] === "Sexta-feira da Paixão", "Ipatinga: Sexta-feira da Paixão");
ok(ipa26["2026-06-04"] === "Corpus Christi", "Ipatinga: Corpus Christi");
ok(ipa26["2026-04-29"] === "Emancipação de Ipatinga", "Ipatinga: 29 de abril");
ok(tim26["2026-04-29"] === "Aniversário de Timóteo", "Timóteo: 29 de abril");
ok(tim26["2026-08-15"] === "Assunção de Nossa Senhora", "Timóteo: 15 de agosto");

console.log("\n— fixos —");
ok(c26["2026-12-25"] === "Natal", "Natal");
ok(c26["2026-09-07"] === "Independência do Brasil", "7 de setembro");
ok(c26["2026-05-01"] === "Dia do Trabalho", "1º de maio");

/* Consciência Negra virou feriado NACIONAL pela Lei 14.759/2023. Antes disso
   era feriado só em parte dos municípios — o calendário de anos anteriores não
   pode sair errado no histórico. */
console.log("\n— Consciência Negra: nacional a partir de 2024 —");
ok(!!feriadosNacionais(2024)["2024-11-20"], "2024: é feriado nacional");
ok(!feriadosNacionais(2023)["2023-11-20"], "2023: ainda não era");

console.log("\n— lista manual da escola —");
const cal = calendarioFeriados([2026], [
  { date: "2026-04-28", nome: "Aniversário de Ipatinga", remove: false },
  { date: "2026-11-20", nome: "Abrimos normalmente", remove: true },
  { date: "não é data", nome: "lixo" },
]);
ok(feriadoDe(cal, "2026-04-28") === "Aniversário de Ipatinga", "municipal cadastrado entra");
ok(ehFeriado(cal, "2026-11-20") === false, "manual DESMARCA um nacional (a escola abre)");
ok(ehFeriado(cal, "2026-12-25") === true, "o resto do calendário nacional continua valendo");
ok(ehFeriado(cal, "2026-09-02") === false, "dia comum não é feriado");
ok(Object.keys(cal).every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)), "entrada inválida é ignorada");

/* O calendário precisa atravessar a virada do ano: a replicação de turma vai
   até 52 semanas à frente, e uma turma replicada em dezembro cai em janeiro. */
console.log("\n— cobertura de anos —");
const anos = anosDoCalendario("2026-12-30");
ok(anos.includes(2027) && anos.includes(2026), "inclui o ano seguinte");
const cal2 = calendarioFeriados(anosDoCalendario("2026-12-30"), [], "Ipatinga");
ok(ehFeriado(cal2, "2027-01-01") === true, "1º de janeiro do ano que vem já é feriado");
ok(ehFeriado(cal2, "2027-03-26") === true, "Sexta-feira da Paixão de 2027 também");

/* Recesso: a escola fecha por decisão própria, e a aula vira crédito. */
console.log("\n— recesso por período e unidade —");
const dias = diasDoPeriodo("2026-12-21", "2027-01-03");
ok(dias.length === 14 && dias[0] === "2026-12-21" && dias.at(-1) === "2027-01-03", "período atravessa a virada do ano, inclusive");
ok(diasDoPeriodo("2026-12-21").length === 1, "sem data final = um dia só");
ok(diasDoPeriodo("2026-12-21", "2026-12-20").length === 0, "fim antes do início = nada");
ok(diasDoPeriodo("2026-01-01", "2062-01-01").length === PERIODO_MAX_DIAS + 1, "período absurdo para no teto (a rota recusa)");
const rec = [
  { date: "2026-12-22", unit: "", nome: "Recesso", recesso: true },
  { date: "2026-12-23", unit: "Ipatinga", nome: "Recesso", recesso: true },
  { date: "2026-12-24", unit: "", nome: "Recesso", recesso: true },
  { date: "2026-12-24", unit: "Timóteo", nome: "Emenda", recesso: false },
  { date: "2026-12-26", unit: "", nome: "Ponto facultativo", recesso: false },
];
ok(recessoDe(rec, "2026-12-22", "Ipatinga") && recessoDe(rec, "2026-12-22", "Timóteo"), "recesso geral vale para as duas unidades");
ok(recessoDe(rec, "2026-12-23", "Ipatinga") && !recessoDe(rec, "2026-12-23", "Timóteo"), "recesso de Ipatinga não alcança Timóteo");
ok(recessoDe(rec, "2026-12-24", "Ipatinga") && !recessoDe(rec, "2026-12-24", "Timóteo"), "linha da própria unidade vence a geral");
ok(!recessoDe(rec, "2026-12-26", "Ipatinga"), "feriado cadastrado sem recesso não gera crédito");
const oficiaisIpa = calendarioFeriados([2026], [], "Ipatinga");
const natal = [{ date: "2026-12-25", unit: "", nome: "Recesso", recesso: true }];
ok(!recessoDe(natal, "2026-12-25", "Ipatinga", oficiaisIpa), "Natal dentro do recesso continua feriado: sem crédito");
ok(recessoDe(rec, "2026-12-22", "Ipatinga", oficiaisIpa), "dia comum do recesso continua gerando crédito");
const calRec = calendarioFeriados([2026], rec, "Timóteo");
ok(!calRec["2026-12-23"] && calRec["2026-12-22"] === "Recesso", "calendário de Timóteo: fecha no geral, abre no de Ipatinga");

// A validade do recesso conta da volta (01/12/2026)
const fimDeAno = diasDoPeriodo("2026-12-21", "2027-01-20")
  .filter((d) => d !== "2026-12-25" && d !== "2027-01-01")
  .map((date) => ({ date, unit: "", nome: "Recesso", recesso: true }));
const calFim = calendarioFeriados([2026, 2027], fimDeAno, "Ipatinga");
ok(retornoDoRecesso(calFim, "2026-12-22") === "2027-01-21", "aula de 22/12: a escola volta em 21/01");
ok(retornoDoRecesso(calFim, "2026-12-24") === "2027-01-21", "Natal no meio não encerra o recesso");
ok(retornoDoRecesso(calFim, "2027-01-20") === "2027-01-21", "último dia do recesso: volta no dia seguinte");
const umDia = calendarioFeriados([2026], [{ date: "2026-10-16", unit: "", nome: "Folga", recesso: true }], "Ipatinga");
ok(retornoDoRecesso(umDia, "2026-10-16") === "2026-10-17", "recesso de um dia: volta no dia seguinte");

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTodos os casos passaram.");
process.exit(falhas ? 1 : 0);
