// Teste da marcação comum pelo portal (backend/src/regrasAula.js → dadosMarcacaoPortal)
// Caso real: aluna avulsa marcou pelo portal, a reserva nasceu com R$ 0 e sem Pix,
// e a tela "Pagar reserva" ficou sem QR code.
import { dadosMarcacaoPortal, PGTO_PLANO } from "./src/regrasAula.js";

let falhas = 0;
const ok = (cond, nome) => { console.log(`${cond ? "  ok" : "FALHA"}  ${nome}`); if (!cond) falhas++; };

console.log("\n— avulsa —");
const avulsa = dadosMarcacaoPortal({ plan: "avulso" }, { valorAvulsa: 40 });
ok(avulsa.status === "aguardando", "nasce aguardando pagamento");
ok(avulsa.value === 40, "cobra o valor da aula avulsa das Configurações (não R$ 0)");
ok(avulsa.paid === false, "ainda não paga");
ok(avulsa.cobrarPix === true, "pede o Pix da reserva ao Sicredi");
ok(dadosMarcacaoPortal({ plan: "avulso" }, { valorAvulsa: "55" }).value === 55, "valor vindo como texto vira número");
ok(dadosMarcacaoPortal({ plan: "avulso" }, {}).value === 40, "sem valor configurado → R$ 40, como na 1ª aula avulsa");
ok(dadosMarcacaoPortal({ plan: null }, { valorAvulsa: 40 }).value === 40, "ficha sem plano também paga a aula");

console.log("\n— mensalista —");
const mensal = dadosMarcacaoPortal({ plan: "mensalista" }, { valorAvulsa: 40 });
ok(mensal.status === "confirmada", "aula do plano nasce confirmada");
ok(mensal.value === 0, "sem cobrança própria (está na mensalidade)");
ok(mensal.paymentMethod === PGTO_PLANO, "marcada como aula do plano");
ok(mensal.cobrarPix === false, "não gera Pix de reserva");

console.log(falhas ? `\n${falhas} falha(s)` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
