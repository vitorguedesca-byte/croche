import multer from "multer";

const imagens = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 12 } });

export function receberImagem(campo) {
  const upload = imagens.single(campo);
  return (req, res, next) => upload(req, res, error => {
    if (error) return res.status(400).json({ error: "Envie uma imagem de até 2 MB." });
    next();
  });
}

export function imagemMime(buffer) {
  if (!buffer) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}
