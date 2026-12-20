import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { exigir, inteiro, rota } from "./operacao.js";

const hash = texto => createHash("sha256").update(texto).digest("hex");
const dono = req => req.portalClient ? "aluna:" + req.portalClient.id : "equipe:" + req.admin.id;
const versao = pessoa => hash(pessoa.pass ? pessoa.pass + ":" + pessoa.sessionVersion : pessoa.pin);
const identificador = titular => Buffer.from(hash("fqc:" + titular), "hex");
const erro = "Chave indisponível. Entre com seu PIN ou senha e confira o Perfil.";

export function criarChaves({ prisma, access, portalAuth }) {
  const router = Router();
  // O site abre com e sem www; cada endereço guarda as próprias chaves.
  const origens = new Set((process.env.PASSKEY_ORIGINS || "https://fiosquecuram.com.br,https://www.fiosquecuram.com.br").split(",").map(s => s.trim()).filter(Boolean));
  const pendentes = new Map(), tentativas = new Map();
  function origem(req) {
    const origin = req.headers.origin;
    exigir(origens.has(origin), "As chaves de acesso não estão configuradas neste endereço.", 403);
    const url = new URL(origin);
    exigir(url.protocol === "https:" || url.hostname === "localhost", erro, 403);
    return { expectedOrigin: origin, expectedRPID: url.hostname };
  }
  function iniciar(req, res, options, titular) {
    const { expectedOrigin } = origem(req);
    for (const [id, dado] of pendentes) if (dado.ate < Date.now()) pendentes.delete(id);
    exigir(pendentes.size < 3000, "Tente de novo em instantes.", 429);
    const id = randomBytes(24).toString("hex");
    pendentes.set(id, { titular, expectedOrigin, challenge: options.challenge, ate: Date.now() + 120000 });
    res.json({ id, options });
  }
  function consumir(req, titular) {
    const config = origem(req);
    const entrada = pendentes.get(req.body.id);
    pendentes.delete(req.body.id);
    exigir(entrada && entrada.ate >= Date.now() && entrada.titular === titular && entrada.expectedOrigin === config.expectedOrigin, "Solicitação expirada. Tente novamente.", 400);
    return { ...config, response: req.body.resposta, expectedChallenge: entrada.challenge, requireUserVerification: true };
  }

  for (const base of ["/api/admin/perfil/chaves", "/api/portal/:key/perfil/chaves"]) {
    router.get(base, rota(async (req, res) => {
      const where = { titular: dono(req), versao: versao(req.portalClient || req.admin) };
      const chaves = await prisma.chaveAcesso.findMany({ where, select: { id: true, criadaEm: true, usadaEm: true }, orderBy: { id: "desc" } });
      res.json({ chaves, origens: [...origens] });
    }));
    router.delete(base + "/:id", rota(async (req, res) => {
      await prisma.chaveAcesso.deleteMany({ where: { titular: dono(req), id: inteiro(req.params.id) } });
      res.sendStatus(204);
    }));
    router.post(base + "/iniciar", rota(async (req, res) => {
      const { expectedRPID: rpID } = origem(req);
      const titular = dono(req), pessoa = req.portalClient || req.admin;
      const senha = pessoa.pass || pessoa.pin;
      const limite = tentativas.get(titular);
      const tentativa = limite && limite.ate > Date.now() ? limite : { n: 0, ate: Date.now() + 900000 };
      exigir(tentativa.n < 5, "Aguarde 15 minutos antes de tentar novamente.", 429);
      tentativa.n++;
      tentativas.set(titular, tentativa);
      exigir(typeof req.body.confirmacao === "string" && await bcrypt.compare(req.body.confirmacao, senha), "Confirme o PIN ou a senha atual.", 400);
      tentativas.delete(titular);
      const chaves = await prisma.chaveAcesso.findMany({ where: { titular, versao: versao(pessoa) } });
      const nome = req.portalClient ? pessoa.name + " · " + (pessoa.unit || "Aluna") : pessoa.username + " · Equipe";
      const options = await generateRegistrationOptions({
        rpName: "Fios que Curam", rpID, userID: identificador(titular), userName: nome, timeout: 90000,
        attestationType: "none", excludeCredentials: chaves.map(c => ({ id: c.credencial })),
        authenticatorSelection: { residentKey: "required", userVerification: "required", authenticatorAttachment: "platform" },
      });
      iniciar(req, res, options, titular + ":" + versao(pessoa));
    }));
    router.post(base + "/salvar", rota(async (req, res) => {
      const titular = dono(req), atual = versao(req.portalClient || req.admin);
      const config = consumir(req, titular + ":" + atual);
      const resultado = await verifyRegistrationResponse(config).catch(() => null);
      exigir(resultado?.verified, "Não foi possível validar a chave.");
      const { id, publicKey, counter } = resultado.registrationInfo.credential;
      await prisma.chaveAcesso.create({ data: { titular, referencia: hash(id), credencial: id, publica: Buffer.from(publicKey), contador: counter, versao: atual } });
      res.sendStatus(204);
    }));
  }
  for (const tipo of ["aluna", "equipe"]) {
    const base = "/api/auth/chaves/" + tipo;
    router.post(base + "/iniciar", rota(async (req, res) => {
      const options = await generateAuthenticationOptions({ rpID: origem(req).expectedRPID, userVerification: "required", timeout: 90000 });
      iniciar(req, res, options, tipo);
    }));
    router.post(base + "/entrar", rota(async (req, res) => {
      const config = consumir(req, tipo);
      const id = config.response?.id;
      exigir(typeof id === "string" && id.length <= 2048, erro, 401);
      const chave = await prisma.chaveAcesso.findUnique({ where: { referencia: hash(id) } });
      exigir(chave && chave.titular.startsWith(tipo + ":") && config.response.response?.userHandle === identificador(chave.titular).toString("base64url"), erro, 401);
      const resultado = await verifyAuthenticationResponse({
        ...config, credential: { id, publicKey: new Uint8Array(chave.publica), counter: Number(chave.contador) },
      }).catch(() => null);
      exigir(resultado?.verified, erro, 401);
      const where = { id: Number(chave.titular.split(":")[1]) };
      const pessoa = tipo === "aluna" ? await prisma.client.findUnique({ where })
        : await prisma.adminUser.findUnique({ where, include: { profile: true } });
      exigir((tipo === "aluna" ? pessoa?.pin : pessoa?.active) && versao(pessoa) === chave.versao, erro, 401);
      const salvo = await prisma.chaveAcesso.updateMany({ where: { id: chave.id, contador: chave.contador },
        data: { contador: resultado.authenticationInfo.newCounter, usadaEm: new Date() } });
      exigir(salvo.count, erro, 401);
      if (tipo === "aluna") return res.json(portalAuth.entrarComChave(pessoa));
      await prisma.adminUser.update({ where, data: { lastLoginAt: new Date() } });
      res.json(access.issue(pessoa));
    }));
  }
  return router;
}
