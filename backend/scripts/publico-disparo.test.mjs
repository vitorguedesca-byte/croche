import test from "node:test";
import assert from "node:assert/strict";
import { foraDoDisparo } from "../../frontend/src/publicoDisparo.js";

const lead = (perdida) => ({ tipo: "lead", perdida });
const ficha = (aba, perdida = true) => ({ tipo: "ficha", aba, perdida });

test("lead perdida sai do disparo, com ou sem ficha", () => {
  assert.equal(foraDoDisparo(lead(true), ""), true);
  assert.equal(foraDoDisparo(ficha("novato"), ""), true);
  assert.equal(foraDoDisparo(ficha("lead"), ""), true);
});

test("lead aberta continua no público", () => {
  assert.equal(foraDoDisparo(lead(false), ""), false);
  assert.equal(foraDoDisparo(lead(undefined), ""), false);
  assert.equal(foraDoDisparo(ficha("lead", false), ""), false);
});

test("aluna e ex-aluna continuam, mesmo com lead perdida no nome delas", () => {
  assert.equal(foraDoDisparo(ficha("cliente"), ""), false);
  assert.equal(foraDoDisparo(ficha("ex-aluno"), ""), false);
});

test("as perdidas só aparecem quando a etapa Perdida é escolhida", () => {
  assert.equal(foraDoDisparo(lead(true), "perdida"), false);
  assert.equal(foraDoDisparo(lead(true), "contato"), true);
});
