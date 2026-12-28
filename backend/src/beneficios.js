import { Router } from "express";
import { createHmac, randomBytes } from "node:crypto";
import { periodoMes } from "./acompanhamento.js";
import { exigir, hojeBR, inteiro, rota, texto } from "./operacao.js";
import { imagemMime, receberImagem } from "./imagens.js";

const prazoMs = 2 * 60_000;
const metaSelect = { ativo: true, titulo: true, mime: true };
const parceiroPortal = { id: true, nome: true, beneficio: true, regras: true, instagram: true, site: true, whatsapp: true, logoMime: true };
const parceiroAdmin = { ...parceiroPortal, ativo: true };
const elegivel = client => client?.status === "ativo" && !["pendente", "devolvida"].includes(client.matriculaStatus) &&
  (client.plan === "mensalista" || ["paga", "convertida"].includes(client.matriculaStatus));

/* O portal só mostra o cartão a quem pode usá-lo. O atraso não entra aqui: a
   aluna com mensalidade vencida continua vendo o cartão, bloqueado. */
export const temCartao = async (prisma, client) => elegivel(client) &&
  !!(await prisma.clubeBeneficios.findUnique({ where: { id: 1 }, select: { ativo: true } }))?.ativo;

function urlPublica(value, max, label) {
  const url = texto(value, max, label, 0);
  if (!url) return "";
  let parsed;
  try { parsed = new URL(url); } catch {}
  exigir(parsed?.protocol === "https:" && !parsed.username && !parsed.password, `Informe um endereço HTTPS válido para ${label}.`);
  return url;
}

const BLOQUEADO = "Cartão bloqueado por atraso na mensalidade.";

// `emDia(clientId)`: sem mensalidade vencida em aberto (a mesma conta da reposição).
export function criarBeneficios({ prisma, emDia }) {
  const router = Router();
  const segredo = randomBytes(32);
  const assinatura = (clientId, instante, p) => createHmac("sha256", segredo)
    .update(JSON.stringify([clientId, instante, p.id, p.nome, p.beneficio, p.regras])).digest("hex");
  const root = "/api/beneficios";
  const portal = "/api/portal/:key/beneficios";
  const config = db => db.clubeBeneficios.findUnique({ where: { id: 1 }, select: metaSelect });

  const mostrarArte = isPortal => rota(async (req, res) => {
    const clube = await prisma.clubeBeneficios.findUnique({ where: { id: 1 } });
    exigir(clube?.arte && (!isPortal || clube.ativo && elegivel(req.portalClient)), "Arte do cartão indisponível.", 404);
    res.type(clube.mime).set("X-Content-Type-Options", "nosniff").send(Buffer.from(clube.arte));
  });

  const mostrarLogo = isPortal => rota(async (req, res) => {
    if (isPortal) {
      exigir(elegivel(req.portalClient) && (await config(prisma))?.ativo, "Logo indisponível.", 404);
    }
    const parceiro = await prisma.parceiroBeneficio.findFirst({
      where: { id: inteiro(req.params.id), ...(isPortal ? { ativo: true } : {}) },
      select: { logo: true, logoMime: true },
    });
    exigir(parceiro?.logo && parceiro.logoMime, "Logo indisponível.", 404);
    res.type(parceiro.logoMime).set("X-Content-Type-Options", "nosniff").send(Buffer.from(parceiro.logo));
  });

  router.get(root, rota(async (_req, res) => {
    const [clube, parceiros] = await Promise.all([
      config(prisma),
      prisma.parceiroBeneficio.findMany({ select: parceiroAdmin, orderBy: { nome: "asc" } }),
    ]);
    res.json({ clube, parceiros });
  }));

  router.put(root, rota(async (req, res) => {
    const titulo = texto(req.body.titulo, 90, "Título");
    exigir(typeof req.body.ativo === "boolean", "Informe se o cartão está ativo.");
    const ativo = req.body.ativo;
    if (ativo) exigir((await config(prisma))?.mime, "Envie a arte do cartão antes de ativá-lo.");
    res.json(await prisma.clubeBeneficios.upsert({ where: { id: 1 }, create: { id: 1, titulo, ativo }, update: { titulo, ativo }, select: metaSelect }));
  }));

  router.get(`${root}/arte`, mostrarArte(false));
  router.post(`${root}/arte`, receberImagem("arte"), rota(async (req, res) => {
    const arte = req.file?.buffer;
    const mime = imagemMime(arte);
    exigir(mime, "Envie uma imagem PNG, JPEG ou WebP.");
    await prisma.clubeBeneficios.upsert({ where: { id: 1 }, create: { id: 1, arte, mime }, update: { arte, mime } });
    res.sendStatus(204);
  }));

  const salvarParceiro = rota(async (req, res) => {
    const { ativo: ativoEnviado, removerLogo } = req.body;
    const multipart = req.is("multipart/form-data");
    const ativo = multipart && ["true", "false"].includes(ativoEnviado) ? ativoEnviado === "true" : ativoEnviado;
    exigir(typeof ativo === "boolean", "Informe se o parceiro está ativo.");
    const remover = multipart && removerLogo === "true";
    const logo = req.file?.buffer;
    const logoMime = imagemMime(logo);
    exigir(!logo || logoMime, "Envie um logo em PNG, JPEG ou WebP.");
    exigir(!(remover && logo), "Escolha entre remover o logo ou enviar uma nova imagem.");
    const whatsapp = texto(req.body.whatsapp, 25, "WhatsApp", 0).replace(/\D/g, "");
    exigir(!whatsapp || /^\d{10,15}$/.test(whatsapp), "Informe o WhatsApp com DDD e código do país.");
    const data = {
      ativo, nome: texto(req.body.nome, 90, "Nome"), beneficio: texto(req.body.beneficio, 250, "Benefício"), regras: texto(req.body.regras, 500, "Regras", 0),
      instagram: urlPublica(req.body.instagram, 120, "Instagram"), site: urlPublica(req.body.site, 250, "site"), whatsapp,
      ...(logo ? { logo, logoMime } : remover ? { logo: null, logoMime: null } : {}),
    };
    if (req.params.id) {
      const id = inteiro(req.params.id);
      const salvo = await prisma.parceiroBeneficio.updateMany({ where: { id }, data });
      exigir(salvo.count, "Parceiro não encontrado.", 404);
      return res.json({ id });
    }
    res.status(201).json(await prisma.parceiroBeneficio.create({ data, select: parceiroAdmin }));
  });
  const receberLogo = receberImagem("logo");
  router.post(`${root}/parceiros`, receberLogo, salvarParceiro);
  router.put(`${root}/parceiros/:id`, receberLogo, salvarParceiro);
  router.get(`${root}/parceiros/:id/logo`, mostrarLogo(false));

  router.post(portal + "/parceiros/:id/uso", rota(async (req, res) => {
    const id = inteiro(req.params.id);
    const clientId = req.portalClient.id;
    const { conferidoEm, consulta } = req.body;
    const idade = Date.now() - Date.parse(conferidoEm);
    exigir(idade >= 0 && idade < prazoMs, "Atualize a validade do cartão para registrar o uso.", 409);
    const registro = await prisma.$transaction(async db => {
      const [aluna, clube, parceiro] = await Promise.all([
        db.client.findUnique({ where: { id: clientId }, select: { status: true, plan: true, matriculaStatus: true, unit: true } }),
        config(db),
        db.parceiroBeneficio.findFirst({ where: { id, ativo: true }, select: parceiroPortal }),
      ]);
      exigir(elegivel(aluna) && clube?.ativo && parceiro, "O benefício não está disponível.", 403);
      exigir(await emDia(clientId, db), BLOQUEADO, 403);
      exigir(consulta === assinatura(clientId, conferidoEm, parceiro), "As condições mudaram. Atualize o cartão antes de confirmar.", 409);
      const dados = { clientId, parceiroId: id, parceiro: parceiro.nome, unidade: aluna.unit || "", beneficio: parceiro.beneficio, regras: parceiro.regras, consulta };
      await db.usoBeneficio.createMany({ data: [dados], skipDuplicates: true });
      return db.usoBeneficio.findUnique({ where: { consulta }, select: { id: true, criadoEm: true } });
    });
    res.json(registro);
  }));

  for (const base of [portal, root]) {
    router.get(base + "/usos", rota(async (req, res) => {
      const admin = base === root;
      if (admin) exigir(req.admin?.role === "admin", "Acesso restrito à administração.", 403);
      const mes = req.query.mes || hojeBR().slice(0, 7);
      const usos = await prisma.usoBeneficio.findMany({
        where: { criadoEm: periodoMes(mes), ...(admin ? {} : { clientId: req.portalClient.id }) },
        orderBy: { id: "desc" },
        select: { id: true, clientId: admin, unidade: true, parceiro: true, beneficio: true, regras: true, criadoEm: true },
      });
      if (!admin || !usos.length) return res.json({ usos });
      const alunas = await prisma.client.findMany({ where: { id: { in: [...new Set(usos.map(u => u.clientId))] } }, select: { id: true, name: true } });
      const nomes = new Map(alunas.map(c => [c.id, c.name]));
      res.json({ usos: usos.map(({ clientId, ...uso }) => ({ ...uso, aluna: nomes.get(clientId) || "Ficha removida" })) });
    }));
  }

  router.get(portal, rota(async (req, res) => {
    const clube = await config(prisma);
    if (!clube?.ativo || !elegivel(req.portalClient)) return res.json({ ativo: false });
    // Volta sozinho: a conta é refeita a cada consulta, e a baixa do Pix já a muda.
    if (!(await emDia(req.portalClient.id))) return res.json({ ativo: false, bloqueado: true });
    const parceiros = await prisma.parceiroBeneficio.findMany({ where: { ativo: true }, select: parceiroPortal, orderBy: { nome: "asc" } });
    const agora = new Date();
    const conferidoEm = agora.toISOString();
    const validade = agora.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
    res.json({ ativo: true, clube, parceiros: parceiros.map(p => ({ ...p, consulta: assinatura(req.portalClient.id, conferidoEm, p) })), titular: req.portalClient.name, conferidoEm, validade, validadeEmSegundos: prazoMs / 1000 });
  }));
  router.get(`${portal}/arte`, mostrarArte(true));
  router.get(`${portal}/parceiros/:id/logo`, mostrarLogo(true));

  return router;
}
