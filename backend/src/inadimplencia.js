/* ===================== INADIMPLÊNCIA (Vitor, 29/12/2026) =====================
   Mensalidade em aberto vencida = aluna inadimplente, já no dia seguinte ao
   vencimento e sem carência. Enquanto durar, ela não tem acesso a nenhum
   benefício: reposição, aula extra, aula de presente, marcação de novas aulas,
   código de promoção, convite e cartão de benefícios.

   As aulas que já estão na agenda e a grade fixa continuam. A volta é
   automática: a conta é refeita a cada consulta, e a baixa do Pix já a muda.

   Vale para o que a ALUNA faz. No painel, a escola continua podendo marcar uma
   cortesia (aula extra, presente) ou prorrogar o vencimento. */
export const INADIMPLENTE =
  "Há mensalidade em atraso, por isso os benefícios estão suspensos. Eles voltam assim que o pagamento for confirmado. 💚";

export function criarInadimplencia({ prisma, hoje }) {
  // `db` é o banco da transação, quando a conferência faz parte de uma.
  const emDia = async (clientId, db = prisma) =>
    !(await db.invoice.count({ where: { clientId, status: "pendente", dueDate: { lt: hoje() } } }));

  // `code` é o que server.js lê; `status`, o que rota() lê nos módulos.
  async function exigirEmDia(clientId, db = prisma) {
    if (!(await emDia(clientId, db)))
      throw Object.assign(new Error(INADIMPLENTE), { code: 403, status: 403, codigo: "atraso" });
  }

  return { emDia, exigirEmDia };
}
