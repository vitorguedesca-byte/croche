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
    const r = next(url, context);
    if (url.endsWith("/src/undo.js")) return { ...r, source: String(r.source).replace('"../data"', '"../.qa/porta-publica-db/data"') };
    return r;
  },
});
