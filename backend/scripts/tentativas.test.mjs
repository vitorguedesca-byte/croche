import test from "node:test";
import assert from "node:assert/strict";
import { ipDoLimite } from "../src/tentativas.js";

const ip = (xff, conexao = "10.0.1.9") => ipDoLimite({ headers: xff === undefined ? {} : { "x-forwarded-for": xff }, ip: conexao });

test("vale o último endereço externo, não o que o visitante inventou", () => {
  assert.equal(ip("198.51.100.7, 10.0.1.5"), "198.51.100.7");
  assert.equal(ip("1.2.3.4, 198.51.100.7, 10.0.1.5"), "198.51.100.7");
  assert.equal(ip("::ffff:198.51.100.7, 172.18.0.3"), "198.51.100.7");
});

test("sem endereço externo, usa o da conexão", () => {
  for (const xff of [undefined, "", "lixo", "10.0.0.2, 192.168.1.4", "fe80::1, ::1"]) assert.equal(ip(xff), "10.0.1.9", String(xff));
});

test("no IPv6 o limite é da faixa /64 da casa", () => {
  assert.equal(ip("2001:db8:1:2:aaaa::1, 10.0.1.5"), "2001:db8:1:2::/64");
  assert.equal(ip("2001:db8:1:2:bbbb:cccc:dddd:eeee"), "2001:db8:1:2::/64");
  assert.equal(ip("2001:db8::1"), "2001:db8:0:0::/64");
  assert.notEqual(ip("2001:db8:1:3::1"), ip("2001:db8:1:2::1"));
});

test("endereço malformado não derruba o login", () => {
  for (const xff of ["2001:db8::1%eth0", "fe80::1%eth0", "[2001:db8::1]:443", ",,,"]) assert.doesNotThrow(() => ip(xff), xff);
});
