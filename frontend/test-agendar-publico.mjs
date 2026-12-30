/* A tela pública de matrícula nunca usa a sessão do painel.

   Aberta num navegador logado no painel, ela mandava o login junto: o servidor
   lia a consulta do Pix como baixa manual e confirmava a aula sem pagamento.

   Rode com: node frontend/test-agendar-publico.mjs                           */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.localStorage = { getItem: (k) => (k === "fqc_admin_token" ? "sessao-do-painel" : null), setItem() {}, removeItem() {} };
const chamadas = [];
globalThis.fetch = async (url, o) => { chamadas.push({ url, ...o }); return { ok: true, status: 200, json: async () => ({}) }; };
const { api } = await import("./src/api.js");

await api.agendar.reservar({ clientName: "Ana" });
await api.agendar.gerarPix(7, { chave: "k", cpf: "1" });
await api.agendar.conferirPix(7, "k");
await api.agendar.cancelar(7, "k");
assert.deepEqual(chamadas.map((c) => c.url), ["/api/bookings", "/api/bookings/7/invoice", "/api/bookings/7/pay", "/api/bookings/7/cancel-pending"]);
for (const c of chamadas) assert.equal(c.headers.Authorization, undefined, c.url);
for (const c of chamadas.slice(1)) assert.equal(JSON.parse(c.body).chave, "k", c.url);

// O painel continua assinando as chamadas dele.
await api.payBooking(7, { paymentMethod: "Pix" });
assert.equal(chamadas.at(-1).headers.Authorization, "Bearer sessao-do-painel");

// E a tela só reserva e consulta por essas quatro.
const tela = readFileSync(new URL("./src/FirstClassBooking.jsx", import.meta.url), "utf8");
assert.doesNotMatch(tela, /api\.(createBooking|payBooking|createInvoice|cancelPendingBooking)\b/);
console.log("  ok  a tela de matrícula não usa a sessão do painel");
