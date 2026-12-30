/* A janela "Dar baixa" abre com reservas de outras alunas no sistema.

   De 11/12 a 29/12/2026 ela quebrava assim que houvesse a reserva de outra
   pessoa: usava uma variável que tinha saído do código. O build não acusa isso,
   então aqui o componente é desenhado de verdade.

   Rode com: node frontend/test-dar-baixa.mjs                                 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const src = fileURLToPath(new URL("./src/", import.meta.url));
globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = globalThis;
globalThis.document = { addEventListener() {}, body: {}, documentElement: {} };

const { outputFiles } = await build({
  stdin: { resolveDir: src, loader: "jsx", contents: `
    import { renderToStaticMarkup } from "react-dom/server";
    import { BaixarLeadModal } from "./modals.jsx";
    import { ModalProvider } from "./ui.jsx";
    export const desenhar = client => renderToStaticMarkup(<ModalProvider><BaixarLeadModal client={client} /></ModalProvider>);` },
  bundle: true, write: false, loader: { ".css": "empty" }, platform: "node", format: "cjs", jsx: "automatic", logLevel: "error", define: { "import.meta.env": "{}" },
  plugins: [{ name: "dados", setup(b) {
    b.onLoad({ filter: /src[\\/]store\.jsx$/ }, () => ({ contents: "export const useStore = () => ({ data: globalThis.dados, run: async () => {} });", loader: "jsx" }));
  } }],
});
const modulo = { exports: {} };
new Function("module", "exports", "require", outputFiles[0].text)(modulo, modulo.exports, createRequire(import.meta.url));

const aluna = { id: 1, name: "Ana Teste", phone: "31999990000", unit: "Ipatinga", status: "lead", matriculaStatus: "nao_aplica" };
const reserva = (id, clientId, value) => ({ id, clientId, clientName: "x", phone: aluna.phone, unit: "Ipatinga", date: "2026-12-30", time: "09:00", value });
const abrir = bookings => { globalThis.dados = { bookings, clients: [aluna], invoices: [], meta: { units: ["Ipatinga"], valorAvulsa: 40 } }; return modulo.exports.desenhar(aluna); };

assert.match(abrir([reserva(2, 2, 77)]), /value="40"/, "sem reserva dela, sugere o preço da tabela e não o da outra aluna");
assert.match(abrir([reserva(2, 2, 77), reserva(1, 1, 55)]), /value="55"/, "sugere o valor da reserva dela");
console.log("  ok  a janela Dar baixa abre e usa só as reservas da própria aluna");
