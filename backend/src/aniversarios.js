import { chaveTelefone } from "./waFluxo.js";

/* Quem recebe parabéns hoje.

   A mesma pessoa pode ter uma ficha por unidade (ex.: mensalista em Ipatinga e
   avulsa em Timóteo), com o mesmo telefone. Cada ficha tem o seu
   `aniversarioMsgAt`, então antes saíam dois parabéns iguais no mesmo dia.
   Agora as fichas da mesma pessoa (mesmo telefone + mesmo CPF, ou mesmo nome
   quando falta CPF) viram uma mensagem só; se qualquer uma já recebeu este ano,
   nenhuma repete. Pessoas diferentes no mesmo telefone (mãe e filha) continuam
   recebendo cada uma a sua.

   Devolve [{ enviar: ficha, ids: [fichas a marcar como parabenizadas] }]. */
export function parabensDoDia(clients, { mmdd, ano }) {
  const grupos = new Map();
  for (const c of clients) {
    if (!c?.birthday || c.birthday.slice(5) !== mmdd) continue;
    const tel = chaveTelefone(c.phone);
    if (!tel) continue;
    const cpf = String(c.cpf || "").replace(/\D/g, "");
    const pessoa = cpf.length === 11 ? cpf : String(c.name || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const k = `${tel}|${pessoa}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(c);
  }
  const lista = [];
  for (const fichas of grupos.values()) {
    if (fichas.some((c) => String(c.aniversarioMsgAt || "").startsWith(ano))) continue;
    // A ficha de mensalista é a "principal" da aluna; empate fica com a mais antiga.
    const ordem = [...fichas].sort((a, b) => (b.plan === "mensalista") - (a.plan === "mensalista") || a.id - b.id);
    lista.push({ enviar: ordem[0], ids: fichas.map((c) => c.id) });
  }
  return lista;
}
