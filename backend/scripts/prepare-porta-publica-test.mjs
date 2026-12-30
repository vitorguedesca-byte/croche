// Banco SQLite descartável em backend/.qa, com todas as tabelas do schema de
// produção. Não lê DATABASE_URL.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = new URL("../.qa/porta-publica-db/", import.meta.url);
mkdirSync(root, { recursive: true });
rmSync(new URL("teste.db", root), { force: true });
const modelos = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8")
  .replace(/^(generator|datasource) \w+ \{[\s\S]*?^\}/gm, "")
  .replace(/@db\.\w+(?:\([^)]*\))?/g, "");
const path = fileURLToPath(new URL("schema.prisma", root));
writeFileSync(path, `generator client {
  provider = "prisma-client-js"
  output = "./client"
}
datasource db {
  provider = "sqlite"
  url = "file:./teste.db?connection_limit=1"
}
${modelos}`);
// O schema engine do Windows precisa do arquivo SQLite existente no primeiro push.
writeFileSync(new URL("teste.db", root), "");
const cli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
for (const args of [["generate", "--schema", path], ["db", "push", "--schema", path, "--skip-generate"]]) {
  const r = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit", env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" } });
  if (r.status !== 0) process.exit(r.status || 1);
}
