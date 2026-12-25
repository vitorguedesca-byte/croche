/* COMPARATIVO mensal, semanal e diário (24/12/2026).

   O período em andamento é comparado com o anterior ATÉ O MESMO PONTO: dia 24
   contra o mês passado inteiro pareceria queda todo mês. A previsão é simples
   de explicar: o que já entrou mais a média do que costuma entrar daqui até o
   fim, vista nos períodos anteriores. */
import { exigir, hojeBR, rota } from "./operacao.js";

const DIA = 86400000;
const somarDias = (data, n) => new Date(Date.parse(data + "T12:00:00Z") + n * DIA).toISOString().slice(0, 10);
const distancia = (de, ate) => Math.round((Date.parse(ate + "T12:00:00Z") - Date.parse(de + "T12:00:00Z")) / DIA);
const chaves = ["recebido", "despesas", "matriculas"];
const zerado = () => ({ recebido: 0, despesas: 0, matriculas: 0 });
const comResultado = v => ({ ...v, resultado: v.recebido - v.despesas });

const modos = {
  mes: { mostrar: 12, base: 3 },
  semana: { mostrar: 12, base: 4 },
  dia: { mostrar: 14, base: 4 },
};

// `n` períodos para trás (negativo) ou para a frente de hoje.
export function periodoDe(por, hoje, n = 0) {
  if (por === "dia") { const d = somarDias(hoje, n); return { de: d, ate: d }; }
  if (por === "semana") {
    const segunda = somarDias(hoje, -((new Date(hoje + "T12:00:00Z").getUTCDay() + 6) % 7) + 7 * n);
    return { de: segunda, ate: somarDias(segunda, 6) };
  }
  const [ano, mes] = hoje.split("-").map(Number);
  return { de: new Date(Date.UTC(ano, mes - 1 + n, 1)).toISOString().slice(0, 10), ate: new Date(Date.UTC(ano, mes + n, 0)).toISOString().slice(0, 10) };
}

export const inicioDoComparativo = (por, hoje) => periodoDe(por, hoje, por === "dia" ? -34 : 1 - modos[por].mostrar).de;

export function comparar(por, hoje, porDia) {
  const { mostrar, base } = modos[por];
  const somar = (de, ate) => {
    const total = zerado();
    for (const [dia, v] of porDia) if (dia >= de && dia <= ate) for (const k of chaves) total[k] += v[k] || 0;
    return total;
  };
  const media = lista => {
    if (!lista.length) return null;
    const total = zerado();
    for (const v of lista) for (const k of chaves) total[k] += v[k];
    for (const k of chaves) total[k] = Math.round(total[k] / lista.length);
    return total;
  };
  const primeiro = [...porDia.keys()].sort()[0];
  // Antes do primeiro registro não havia sistema: contar zero ali derrubaria a média.
  const comHistorico = p => !!primeiro && p.de >= periodoDe(por, primeiro).de;
  const atual = periodoDe(por, hoje), anterior = periodoDe(por, hoje, -1);
  const corridos = distancia(atual.de, hoje);
  const mesmoPonto = p => { const d = somarDias(p.de, corridos); return d > p.ate ? p.ate : d; };
  const realizado = somar(atual.de, hoje);

  let previsto = null, seguinte = null;
  if (por === "dia") {
    // Cada dia da semana tem a sua agenda: segunda se compara com segunda.
    const mesmoDia = alvo => media(Array.from({ length: base }, (_, i) => periodoDe("dia", alvo, -7 * (i + 1))).filter(comHistorico).map(p => somar(p.de, p.ate)));
    const costuma = mesmoDia(hoje);
    if (costuma) { previsto = zerado(); for (const k of chaves) previsto[k] = Math.max(realizado[k], costuma[k]); }
    seguinte = mesmoDia(somarDias(hoje, 1));
  } else {
    const bases = Array.from({ length: base }, (_, i) => periodoDe(por, hoje, -1 - i)).filter(comHistorico);
    const resto = media(bases.map(p => { const corte = mesmoPonto(p); return corte >= p.ate ? zerado() : somar(somarDias(corte, 1), p.ate); }));
    if (resto) { previsto = zerado(); for (const k of chaves) previsto[k] = realizado[k] + resto[k]; }
    seguinte = media(bases.map(p => somar(p.de, p.ate)));
  }
  const periodos = Array.from({ length: mostrar }, (_, i) => periodoDe(por, hoje, i + 1 - mostrar)).filter(p => comHistorico(p) || p.de >= anterior.de);
  return {
    por, hoje, base,
    periodos: periodos.map(p => ({ ...p, ...comResultado(somar(p.de, p.ate < hoje ? p.ate : hoje)) })),
    atual: { ...atual, ...comResultado(realizado) },
    mesmoPonto: { de: anterior.de, ate: mesmoPonto(anterior), ...comResultado(somar(anterior.de, mesmoPonto(anterior))) },
    anterior: { ...anterior, ...comResultado(somar(anterior.de, anterior.ate)) },
    previsto: previsto && comResultado(previsto),
    seguinte: seguinte && { ...periodoDe(por, hoje, 1), ...comResultado(seguinte) },
  };
}

export function instalarComparativo(router, { prisma, carregarVendas, root }) {
  router.get(root + "/comparativo", rota(async (req, res) => {
    const por = req.query.por ?? "mes";
    exigir(Object.hasOwn(modos, por), "Escolha a comparação mensal, semanal ou diária.");
    const hoje = hojeBR(), de = inicioDoComparativo(por, hoje);
    const [vendas, movimentos] = await Promise.all([
      carregarVendas(de, hoje),
      // O recebimento vinculado a uma conta (origem) já está nas vendas; transferência não é receita nem despesa.
      prisma.movimentoFinanceiro.findMany({ where: { dia: { gte: de, lte: hoje }, estornadoEm: null, referencia: null, origem: null }, select: { dia: true, centavos: true } }),
    ]);
    const porDia = new Map();
    const doDia = dia => { if (!porDia.has(dia)) porDia.set(dia, zerado()); return porDia.get(dia); };
    const matriculas = new Set();
    for (const v of vendas.itens) {
      const linha = doDia(v.data);
      linha.recebido += Math.round(v.valor * 100);
      const chave = v.data + "|" + (v.clientId ?? v.origem);
      if (v.tipo === "matricula" && !matriculas.has(chave)) { matriculas.add(chave); linha.matriculas++; }
    }
    for (const m of movimentos) doDia(m.dia)[m.centavos > 0 ? "recebido" : "despesas"] += Math.abs(m.centavos);
    res.json(comparar(por, hoje, porDia));
  }));
}
