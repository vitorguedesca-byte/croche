/* Apoio dos testes que rodam o servidor de verdade (src/server.js) por HTTP,
   com o banco SQLite descartável de prepare-porta-publica-test.mjs. */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import cliente from "../.qa/porta-publica-db/client/index.js";
import { anosDoCalendario, calendarioFeriados, feriadoDe } from "../src/feriados.js";

export const db = new cliente.PrismaClient();

export const SEGREDO_WA = "segredo-de-teste";

/* `banco`: liga o Sicredi de mentira (servidor-teste-hook.mjs), em que toda
   cobrança está paga. `whats`: liga o robô com o envio de mentira. Nenhum teste
   fala com o banco nem com a Meta de verdade. */
export async function subirServidor(porta, { banco = false, whats = false } = {}) {
  const base = `http://127.0.0.1:${porta}`;
  let log = "";
  // Ambiente mínimo: nenhuma credencial da máquina chega ao servidor de teste.
  const servidor = spawn(process.execPath, ["--import", new URL("servidor-teste-hook.mjs", import.meta.url).href, "src/server.js"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, PORT: String(porta),
      DEPO_DIR: fileURLToPath(new URL("../.qa/porta-publica-db/depoimentos", import.meta.url)),
      ...(banco ? { TESTE_BANCO: "1" } : {}),
      ...(whats ? { WA_TOKEN: "teste", WA_PHONE_ID: "1", WA_APP_SECRET: SEGREDO_WA } : {}),
    },
  });
  for (const saida of [servidor.stdout, servidor.stderr]) saida.on("data", d => { log += d; });
  const parar = async () => { servidor.kill(); await db.$disconnect(); };
  const chamar = metodo => async (caminho, corpo, headers = {}) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { "Content-Type": "application/json", ...headers }, body: metodo === "GET" ? undefined : JSON.stringify(corpo || {}) });
    return { status: r.status, data: await r.json() };
  };
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + "/api/health").then(r => r.ok, () => false)) return { get: chamar("GET"), post: chamar("POST"), del: chamar("DELETE"), parar, log: () => log };
    await new Promise(ok => setTimeout(ok, 200));
  }
  await parar();
  throw new Error("O servidor de teste não subiu:\n" + log.slice(-3000));
}

// CPFs fictícios com dígito verificador válido.
export function cpf(n) {
  const d = [...String(100000000 + n)].map(Number);
  for (const inicio of [10, 11]) {
    const resto = (d.reduce((s, x, i) => s + x * (inicio - i), 0) * 10) % 11;
    d.push(resto === 10 ? 0 : resto);
  }
  return d.join("");
}

// Próximo dia com aula: em feriado a escola não abre e a marcação é recusada.
export const proximoDia = (() => {
  const dia = n => new Date(Date.now() + n * 86400_000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const feriados = calendarioFeriados(anosDoCalendario(dia(0)), [], "Ipatinga");
  for (let n = 2; ; n++) if (!feriadoDe(feriados, dia(n))) return dia(n);
})();
