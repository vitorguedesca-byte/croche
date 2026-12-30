import test from "node:test";
import assert from "node:assert/strict";
import { umPorVez } from "../src/umPorVez.js";

const demora = ms => new Promise(ok => setTimeout(ok, ms));

test("a mesma chave roda uma por vez, na ordem de chegada", async () => {
  const passos = [];
  await Promise.all([30, 5, 1].map((ms, i) => umPorVez("a", async () => { passos.push(`entra${i}`); await demora(ms); passos.push(`sai${i}`); })));
  assert.deepEqual(passos, ["entra0", "sai0", "entra1", "sai1", "entra2", "sai2"]);
});

test("chaves diferentes não esperam uma pela outra", async () => {
  const passos = [];
  await Promise.all([umPorVez("a", async () => { await demora(30); passos.push("a"); }), umPorVez("b", async () => { passos.push("b"); })]);
  assert.deepEqual(passos, ["b", "a"]);
});

test("um erro sobe para quem chamou e não tranca a fila", async () => {
  const falha = umPorVez("a", async () => { await demora(5); throw new Error("caiu"); });
  const seguinte = umPorVez("a", async () => "passou");
  await assert.rejects(falha, /caiu/);
  assert.equal(await seguinte, "passou");
});
