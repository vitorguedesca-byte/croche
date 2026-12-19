import PDFDocument from "pdfkit";
import { Router } from "express";
import { cicloInstrutoras, exigir, inteiro, rota } from "./operacao.js";

const dinheiro = cents => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dataBR = d => d ? d.slice(0, 10).split("-").reverse().join("/") : "Sem data registrada";
const mesBR = mes => mes.split("-").reverse().join("/");

export function dadosMensalidade(fatura) {
  exigir(fatura?.status === "pago" && fatura.amountCents > 0, "Recibo indisponível para esta mensalidade.", 404);
  const total = fatura.recebidoCents ?? fatura.amountCents;
  const legado = !fatura.baixaManual && fatura.recebidoCents == null;
  return {
    titulo: "Recibo de mensalidade", codigo: "M-" + fatura.id,
    pessoa: fatura.client.name, rotulo: "Aluna", total, valorLabel: legado ? "Valor original da mensalidade" : "Valor recebido",
    campos: [
      ["Competência", mesBR(fatura.competencia)], ["Pagamento", dataBR(fatura.paidAt)],
      ["Unidade", fatura.client.unit || "Sem unidade registrada"],
      ["Confirmação", fatura.baixaManual ? "Baixa manual pela escola" : fatura.pagoPorTxid ? "Pix confirmado" : "Pagamento registrado"],
    ],
    texto: "Fios que Curam confirma a quitação da mensalidade referente a " + mesBR(fatura.competencia) + ".",
    nota: legado ? "O histórico não informa o valor efetivo recebido. O valor acima é o da mensalidade original, sem eventuais encargos." :
      "Este recibo corresponde à baixa registrada pela escola." + (total > fatura.amountCents ? " Inclui " + dinheiro(total - fatura.amountCents) + " além do valor original." : ""),
  };
}

export function dadosInstrutora(mov, usuario) {
  const l = mov?.lancamento;
  const instrutoraId = l?.aulas[0]?.instrutoraId;
  exigir(instrutoraId && l.chaveFechamento === instrutoraId + ":" + l.competencia &&
    l.aulas.every(a => a.instrutoraId === instrutoraId) && !l.cancelado && l.tipo === "pagar" &&
    !mov.estornadoEm && !mov.referencia && mov.centavos < 0 &&
    (usuario.role === "admin" || (usuario.role === "instrutora" && instrutoraId === usuario.id)), "Comprovante indisponível.", 404);
  const ciclo = cicloInstrutoras(l.competencia);
  return {
    titulo: "Comprovante de pagamento", codigo: "I-" + mov.id, pessoa: l.contato, rotulo: "Instrutora",
    total: -mov.centavos, valorLabel: "Valor deste pagamento",
    campos: [
      ["Ciclo de aulas", dataBR(ciclo.de) + " a " + dataBR(ciclo.ate)], ["Pagamento", dataBR(mov.dia)],
      ["Forma", mov.forma], ["Fechamento", l.aulas.length + (l.aulas.length === 1 ? " aula" : " aulas") + " · " + dinheiro(l.centavos)],
    ],
    texto: "Fios que Curam registrou este pagamento pelas aulas ministradas na competência " + mesBR(l.competencia) + ".",
    nota: "Documento interno da escola. Refere-se somente à baixa indicada acima. O comprovante bancário é emitido pela instituição financeira.",
  };
}

export function gerarPdf(dados, agora = new Date()) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: dados.titulo, Author: "Fios que Curam" } });
    const partes = [];
    doc.on("data", b => partes.push(b));
    doc.on("end", () => resolve(Buffer.concat(partes)));
    doc.on("error", reject);
    const verde = "#173f31", sutil = "#56675e", largura = 483;
    function texto(valor, x, y, tamanho, cor = verde, fonte = "Helvetica", width = largura, align = "left") {
      doc.font(fonte).fontSize(tamanho).fillColor(cor).text(String(valor).replace(/[\r\n\t]/g, " "), x, y, { width, align, lineGap: 3 });
    }
    doc.rect(0, 0, 596, 132).fill(verde);
    doc.save().translate(56, 49).lineWidth(3).lineJoin("round").lineCap("round").strokeColor("#c8e394");
    doc.path("M18 32 C-13 11 5 -8 18 6 C31 -8 49 11 18 32 Z M6 19 L32 10 M10 23 L33 15 M24 8 L32 -4").stroke().restore();
    texto("Fios que Curam", 106, 52, 23, "#fffaf0", "Times-Bold", 270);
    texto("Nº " + dados.codigo, 350, 58, 12, "#eaf4df", "Helvetica-Bold", 188, "right");
    texto(dados.titulo, 56, 173, 30, verde, "Times-Bold");
    texto(dados.rotulo.toUpperCase(), 56, 232, 10, sutil, "Helvetica-Bold");
    const nome = dados.pessoa;
    let tamanho = 19;
    while (doc.font("Helvetica-Bold").fontSize(tamanho).heightOfString(nome, { width: largura, lineGap: 3 }) > 67 && tamanho > 8) tamanho--;
    texto(nome, 56, 252, tamanho, verde, "Helvetica-Bold");
    doc.roundedRect(56, 329, largura, 88, 12).fill("#edf3e5");
    texto(dados.valorLabel, 75, 347, 12, sutil);
    texto(dinheiro(dados.total), 75, 369, 26, verde, "Helvetica-Bold");
    dados.campos.forEach(([nome, valor], i) => {
      const y = 444 + i * 36;
      doc.moveTo(56, y + 23).lineTo(539, y + 23).lineWidth(0.6).stroke("#dcdfd5");
      texto(nome, 56, y, 12, sutil, "Helvetica", 130);
      const tam = Math.min(12, 12 * 335 / Math.max(1, doc.font("Helvetica-Bold").fontSize(12).widthOfString(valor)));
      texto(valor, 200, y, tam, verde, "Helvetica-Bold", 339, "right");
    });
    texto(dados.texto, 56, 610, 14);
    texto(dados.nota, 56, 677, 11, sutil);
    doc.moveTo(56, 762).lineTo(539, 762).stroke("#d0dacf");
    texto("Emitido em " + agora.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) + " · Horário de Brasília", 56, 778, 10, sutil);
    doc.end();
  });
}

async function entregar(res, dados) {
  const pdf = await gerarPdf(dados);
  res.attachment("fios-que-curam-" + dados.codigo + ".pdf").type("application/pdf").send(pdf);
}

export function criarRecibos({ prisma }) {
  const router = Router();
  for (const caminho of ["/api/portal/:key/mensalidades/:id/recibo", "/api/invoices/:id/recibo"]) {
    router.get(caminho, rota(async (req, res) => {
      const fatura = await prisma.invoice.findFirst({
        where: { id: inteiro(req.params.id), ...(req.portalClient ? { clientId: req.portalClient.id } : {}) },
        include: { client: { select: { name: true, unit: true } } },
      });
      await entregar(res, dadosMensalidade(fatura));
    }));
  }
  router.get("/api/aulas-ministradas/pagamentos/:id/comprovante", rota(async (req, res) => {
    const mov = await prisma.movimentoFinanceiro.findUnique({
      where: { id: inteiro(req.params.id) },
      include: { lancamento: { include: { aulas: { select: { instrutoraId: true } } } } },
    });
    await entregar(res, dadosInstrutora(mov, req.admin));
  }));
  return router;
}
