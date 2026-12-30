/* Carregado com --import pelo teste da porta pública. O servidor é o de
   produção, sem alteração; só o banco (SQLite descartável em backend/.qa) e a
   pasta do histórico de desfazer são trocados. */
import { registerHooks } from "node:module";

const cliente = new URL("../.qa/porta-publica-db/client/index.js", import.meta.url).href;

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@prisma/client" && context.parentURL?.endsWith("/src/prismaClient.js")) return { url: "teste:prisma", shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === "teste:prisma") return { format: "module", shortCircuit: true, source: `
      import cliente from ${JSON.stringify(cliente)};
      // O SQLite não tem skipDuplicates: grava uma a uma e pula a repetida, como o MySQL.
      const semSkip = async ({ args: { skipDuplicates, ...args }, query }) => {
        if (!skipDuplicates) return query(args);
        let count = 0;
        for (const data of [args.data].flat()) {
          try { count += (await query({ data: [data] })).count; } catch (e) { if (e.code !== "P2002") throw e; }
        }
        return { count };
      };
      export class PrismaClient { constructor() { return new cliente.PrismaClient().$extends({ query: { $allModels: { createMany: semSkip } } }); } }` };
    // Sicredi de mentira: toda cobrança já está paga, e cada consulta demora um pouco.
    if (process.env.TESTE_BANCO && url.endsWith("/src/sicredi.js")) return { format: "module", shortCircuit: true, source: `
      const demora = v => new Promise(ok => setTimeout(() => ok(v), 60));
      export const sicrediConfigured = () => true, sicrediMissing = () => [], pixKey = () => "teste";
      export const createCharge = ({ txid }) => demora({ txid, pixCopiaECola: "PIX-" + txid });
      export const getCharge = txid => demora({ txid, status: "CONCLUIDA" });
      export const cancelCharge = () => demora({});
      export const isPaidStatus = s => s === "CONCLUIDA", extractPix = cob => cob?.pixCopiaECola || null;
      export async function* listarPixRecebidos() {}` };
    const r = next(url, context);
    // WhatsApp de mentira: nada sai para a Meta; o que o robô mandaria vai para o log.
    if (process.env.WA_TOKEN && url.endsWith("/src/wa.js")) return { ...r, source: String(r.source).replace("function graph(",
      `const graph = async (_m, _p, corpo) => { console.log("[wa teste] " + JSON.stringify(corpo)); return { messages: [{ id: "teste-" + Math.random() }] }; };
function graphDaMeta(`) };
    if (url.endsWith("/src/undo.js")) return { ...r, source: String(r.source).replace('"../data"', '"../.qa/porta-publica-db/data"') };
    return r;
  },
});
