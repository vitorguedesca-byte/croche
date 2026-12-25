import { Router } from "express";
import { imagemMime, receberImagem } from "./imagens.js";
import { exigir, inteiro, rota } from "./operacao.js";
import { clientForPanelBooking } from "./portalBookingScope.js";

function mostrarFoto(res, foto) {
  exigir(foto, "Foto de perfil indisponível.", 404);
  res.type(foto.mime).set("X-Content-Type-Options", "nosniff").send(Buffer.from(foto.dados));
}

export function criarFotosPerfil({ prisma }) {
  const router = Router();
  const upload = receberImagem("foto");
  const acessos = [
    ["/api/portal/:key/perfil/foto", prisma.fotoPerfilAluna, req => ({ clientId: req.portalClient.id })],
    ["/api/admin/perfil/foto", prisma.fotoPerfilEquipe, req => ({ adminId: req.admin.id })],
    // A administração coloca a foto por ela (Usuários e acessos). Só Admin: ver accessPolicy.
    ["/api/admin/users/:userId/foto", prisma.fotoPerfilEquipe, req => ({ adminId: inteiro(req.params.userId) })],
  ];

  for (const [path, tabela, titular] of acessos) {
    router.get(path, rota(async (req, res) => mostrarFoto(res, await tabela.findUnique({ where: titular(req) }))));
    router.put(path, upload, rota(async (req, res) => {
      const dados = req.file?.buffer;
      const mime = imagemMime(dados);
      exigir(mime, "Envie uma foto em PNG, JPEG ou WebP.");
      const where = titular(req);
      if (req.params.userId) exigir(await prisma.adminUser.count({ where: { id: where.adminId } }), "Usuário não encontrado.", 404);
      await tabela.upsert({ where, create: { ...where, dados, mime }, update: { dados, mime } });
      res.sendStatus(204);
    }));
    router.delete(path, rota(async (req, res) => {
      await tabela.deleteMany({ where: titular(req) });
      res.sendStatus(204);
    }));
  }

  router.get("/api/agenda/alunas/:bookingId/foto", rota(async (req, res) => {
    exigir(["admin", "instrutora"].includes(req.admin.role), "Seu perfil não tem acesso a esta consulta.", 403);
    const booking = await prisma.booking.findUnique({
      where: { id: inteiro(req.params.bookingId) },
      select: { clientId: true, unit: true, clientName: true, phone: true },
    });
    const aluna = booking && await clientForPanelBooking(prisma, booking, { exigirTelefone: true });
    exigir(aluna, "Foto de perfil indisponível.", 404);
    mostrarFoto(res, await prisma.fotoPerfilAluna.findUnique({ where: { clientId: aluna.id } }));
  }));

  return router;
}
