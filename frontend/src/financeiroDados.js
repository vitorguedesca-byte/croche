const DIA_MS = 86_400_000;
const iso = data => data.toISOString().slice(0, 10);

export function deslocarData(dia, dias) {
  return iso(new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS));
}

export function cicloMensal(dia, deslocamento = 0) {
  const primeiroDia = new Date(`${dia.slice(0, 7)}-01T00:00:00Z`);
  primeiroDia.setUTCMonth(primeiroDia.getUTCMonth() + deslocamento);
  const de = iso(primeiroDia);
  primeiroDia.setUTCMonth(primeiroDia.getUTCMonth() + 1, 0);
  return { de, ate: iso(primeiroDia) };
}

export function fluxoPorDia({ recebimentos, movimentos }) {
  const dias = new Map();
  const registrar = (data, centavos) => {
    const item = dias.get(data) || { dia: data, entradas: 0, saidas: 0 };
    if (centavos > 0) item.entradas += centavos;
    else item.saidas -= centavos;
    dias.set(data, item);
  };
  for (const venda of recebimentos) registrar(venda.data, venda.centavos);
  for (const mov of movimentosDeCaixa(movimentos)) registrar(mov.dia, mov.centavos);
  return [...dias.values()].sort((a, b) => a.dia.localeCompare(b.dia));
}

export function movimentosDeCaixa(movimentos) {
  return movimentos.filter(mov => !mov.origem && !mov.estornadoEm && !mov.referencia);
}

export function saldosRegistrados({ saldoAnterior, movimentos }) {
  const saldos = new Map(saldoAnterior.map(item => [item.contaId, item._sum.centavos || 0]));
  for (const mov of movimentos) {
    if (!mov.estornadoEm) saldos.set(mov.contaId, (saldos.get(mov.contaId) || 0) + mov.centavos);
  }
  return saldos;
}

export function agruparFluxo(dias, periodo) {
  const fimDoPeriodo = Date.parse(periodo.ate);
  const duracao = (fimDoPeriodo - Date.parse(periodo.de)) / DIA_MS + 1;
  const passo = duracao <= 14 ? 1 : duracao <= 105 ? 7 : 0;
  const grupos = [];
  let indice = 0;
  for (let de = periodo.de; de <= periodo.ate;) {
    const diasRestantes = (fimDoPeriodo - Date.parse(de)) / DIA_MS;
    const fim = passo ? deslocarData(de, Math.min(passo - 1, diasRestantes)) : cicloMensal(de).ate;
    const ate = fim < periodo.ate ? fim : periodo.ate;
    const grupo = { de, ate, entradas: 0, saidas: 0 };
    while (indice < dias.length && dias[indice].dia <= ate) {
      const dia = dias[indice++];
      if (dia.dia >= de) {
        grupo.entradas += dia.entradas;
        grupo.saidas += dia.saidas;
      }
    }
    grupos.push(grupo);
    if (ate === periodo.ate) break;
    de = deslocarData(ate, 1);
  }
  return { grupos, escala: passo === 1 ? "Por dia" : passo === 7 ? "Em blocos de 7 dias" : "Por mês" };
}

export function titulosEmAberto({ lancamentos, faturas }) {
  const titulos = lancamentos.filter(item => !item.cancelado && item.liquidado < item.centavos).map(item => ({
    chave: `lancamento:${item.id}`, nome: item.descricao, vencimento: item.vencimento, unidade: item.unidade,
    tipo: item.tipo, categoria: item.categoria, valor: item.centavos - item.liquidado,
  }));
  for (const fatura of faturas) {
    titulos.push({ chave: `fatura:${fatura.id}`, nome: fatura.client.name, vencimento: fatura.dueDate,
      unidade: fatura.client.unit, tipo: "receber", categoria: "Mensalidade", valor: fatura.amountCents });
  }
  return titulos.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

/* Saldo dia a dia da previsão. O que venceu e a escola ainda deve sai hoje; o
   resto entra conforme o que ela escolheu contar. */
export function comporPrevisao(previsao, { atrasados, semConta, estimadas }) {
  const inicial = previsao.inicial + (semConta ? previsao.semConta : 0);
  let saldo = inicial;
  const linhas = previsao.linhas.map((l, i) => {
    const entradas = l.entradas + (estimadas ? l.estimadas : 0) + (i === 0 && atrasados ? previsao.atrasos.receber : 0);
    const saidas = l.saidas + (i === 0 ? previsao.atrasos.pagar : 0);
    saldo += entradas + l.abertura - saidas;
    return { dia: l.dia, entradas, saidas, abertura: l.abertura, saldo };
  });
  return { inicial, linhas };
}

// Variação em relação ao período de comparação. Sem base não existe percentual.
export function variacao(atual, base) {
  return { valor: atual - base, percentual: base ? (atual - base) / Math.abs(base) : null };
}
