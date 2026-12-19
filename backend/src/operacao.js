export const hojeBR = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

export function exigir(condicao, mensagem, status = 400) {
  if (!condicao) throw Object.assign(new Error(mensagem), { status });
}

export function rota(handler) {
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { await handler(req, res); } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      if (["P2002", "P2034"].includes(error.code)) return res.status(409).json({ error: "O registro foi alterado ou já existe. Atualize a tela e tente novamente." });
      console.error("[operação]", error.code || error.name);
      res.status(500).json({ error: "Não foi possível concluir a operação." });
    }
  };
}

export function texto(value, max, label, min = 1) {
  const result = typeof value === "string" ? value.trim() : "";
  exigir(result.length >= min && result.length <= max, `${label} inválido.`);
  return result;
}

export function inteiro(value, min = 1, max = 999_999_999) {
  const number = typeof value === "string" && /^-?\d+$/.test(value) ? Number(value) : value;
  exigir(Number.isSafeInteger(number) && number >= min && number <= max, "Número inválido.");
  return number;
}

export function dia(value) {
  const date = new Date(`${value}T12:00:00Z`);
  exigir(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(date) && date.toISOString().slice(0, 10) === value, "Data inválida.");
  return value;
}

export function periodo(query) {
  const de = dia(query.de), ate = dia(query.ate);
  exigir(de <= ate && new Date(ate) - new Date(de) <= 366 * 86_400_000, "Selecione um período de até 12 meses.");
  return { gte: de, lte: ate };
}

export function cicloInstrutoras(competencia) {
  exigir(typeof competencia === "string" && /^\d{4}-\d{2}$/.test(competencia), "Selecione a competência do fechamento.");
  const vencimento = dia(competencia + "-10");
  const anterior = new Date(vencimento + "T12:00:00Z");
  anterior.setUTCMonth(anterior.getUTCMonth() - 1);
  return { de: anterior.toISOString().slice(0, 10), ate: competencia + "-09", vencimento };
}

export const auditoriaOperacao = (db, req, action, target, detail) => db.accessAudit.create({ data: {
  actor: req.admin.username, action, target: String(target), detail: JSON.stringify(detail),
} });
