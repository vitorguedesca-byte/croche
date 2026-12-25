import { useState } from "react";
import { fmtDate } from "./helpers.js";
import { variacao } from "./financeiroDados.js";
import { exportarOperacao, moeda, useDadosOperacao } from "./operacao.jsx";
import "./comparativo.css";

const modos = {
  mes: { aba: "Mensal", atual: "Este mês", anterior: "mês passado", completo: "Mês passado completo", seguinte: "Próximo mês", unidade: "meses" },
  semana: { aba: "Semanal", atual: "Esta semana", anterior: "semana passada", completo: "Semana passada completa", seguinte: "Próxima semana", unidade: "semanas" },
  dia: { aba: "Diário", atual: "Hoje", anterior: "ontem", completo: "Ontem", seguinte: "Amanhã", unidade: "dias" },
};
const inteiro = n => n.toLocaleString("pt-BR");
// subirEBom: despesa maior não é uma boa notícia, então ela não ganha o verde.
const indicadores = [
  { chave: "recebido", nome: "Recebimentos", formato: moeda, subirEBom: true },
  { chave: "despesas", nome: "Despesas pagas", formato: moeda, subirEBom: false },
  { chave: "resultado", nome: "Resultado", formato: moeda, subirEBom: true },
  { chave: "matriculas", nome: "Matrículas novas", formato: inteiro, subirEBom: true },
];
const mes = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const curto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const porcento = v => v.toLocaleString("pt-BR", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
const rotuloCurto = (por, p) => por === "mes" ? mes.format(new Date(p.de)).replace(".", "") : fmtDate(p.de);
const rotulo = (por, p) => por === "mes" ? new Date(p.de).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })
  : p.de === p.ate ? new Date(p.de).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" })
    : `${fmtDate(p.de)} a ${fmtDate(p.ate)}`;

function Variacao({ atual, base, item }) {
  const { valor, percentual } = variacao(atual, base);
  const tom = !valor ? "igual" : (valor > 0) === item.subirEBom ? "bom" : "ruim";
  const sinal = valor > 0 ? "+" : "";
  return <span className="comp-variacao" data-tom={tom}><span aria-hidden="true">{valor > 0 ? "▲" : valor < 0 ? "▼" : "="}</span>{" "}
    {valor ? `${sinal}${item.formato(valor)}` : "Sem mudança"}{percentual !== null && valor !== 0 ? ` (${porcento(percentual)})` : ""}</span>;
}

export default function Comparativo() {
  const [por, setPor] = useState("mes");
  const { data, erro, recarregar } = useDadosOperacao("/api/gestao-financeira/comparativo?por=" + por);
  const modo = modos[por];
  return <>
    <div className="op-tabs comp-abas" role="group" aria-label="Comparar por">{Object.entries(modos).map(([id, m]) =>
      <button key={id} type="button" className="btn btn-outline" aria-pressed={por === id} onClick={() => setPor(id)}>{m.aba}</button>)}</div>
    {erro && <p className="op-message" role="alert">{erro} <button className="btn btn-outline" onClick={recarregar}>Tentar novamente</button></p>}
    {!data && !erro && <p className="finance-panel" role="status">Comparando os períodos…</p>}
    {data && <>
      <section className="finance-panel" aria-labelledby="comp-titulo">
        <div className="finance-panel-head"><div><h2 id="comp-titulo">{modo.atual} e {modo.anterior}</h2>
          <p>{por === "dia" ? "O dia de hoje ainda está em andamento. A comparação usa ontem inteiro."
            : `De ${fmtDate(data.atual.de)} a ${fmtDate(data.hoje)}, contra os mesmos dias antes: ${fmtDate(data.mesmoPonto.de)} a ${fmtDate(data.mesmoPonto.ate)}.`}</p></div></div>
        <ul className="comp-cartoes">{indicadores.map(item => {
          const { chave, nome, formato } = item;
          return <li key={chave}>
            <h3>{nome}</h3>
            <strong className="comp-valor">{formato(data.atual[chave])}</strong>
            <Variacao atual={data.atual[chave]} base={data.mesmoPonto[chave]} item={item} />
            <small>Antes: {formato(data.mesmoPonto[chave])}</small>
            {data.previsto && <div className="comp-previsto">
              <span>Previsão para fechar <b>{formato(data.previsto[chave])}</b></span>
              <Variacao atual={data.previsto[chave]} base={data.anterior[chave]} item={item} />
              <small>{modo.completo}: {formato(data.anterior[chave])}</small>
            </div>}
          </li>;
        })}</ul>
      </section>
      <GraficoComparativo data={data} modo={modo} />
      <TabelaPeriodos data={data} modo={modo} />
    </>}
  </>;
}

function GraficoComparativo({ data, modo }) {
  const { por } = data;
  const colunas = data.periodos.map((p, i) => ({ ...p, previsto: i === data.periodos.length - 1 ? data.previsto : null }));
  if (data.seguinte) colunas.push({ de: data.seguinte.de, ate: data.seguinte.ate, recebido: 0, despesas: 0, previsto: data.seguinte, futuro: true });
  const [foco, setFoco] = useState(null);
  const atual = colunas.find(c => c.de === foco) || colunas.find(c => c.de === data.atual.de);
  const pico = Math.max(...colunas.flatMap(c => [c.recebido, c.despesas, c.previsto?.recebido || 0, c.previsto?.despesas || 0]));
  // Topo que se divide em quatro sem quebrar: 1, 2, 4 ou 8 mil, e não 1,1 mil.
  const base = pico > 0 ? 10 ** Math.floor(Math.log10(pico)) : 1;
  const teto = [1, 2, 4, 8, 10].find(n => n * base >= pico) * base;
  const barra = (c, chave, serie) => {
    const extra = Math.max(0, (c.previsto?.[chave] || 0) - c[chave]);
    return <span className="comp-barra" data-serie={serie} aria-hidden="true">
      {extra > 0 && <span data-previsto style={{ height: `${extra / teto * 100}%` }} />}
      {c[chave] > 0 && <span style={{ height: `${c[chave] / teto * 100}%` }} />}
    </span>;
  };
  return <section className="finance-panel comp-grafico" aria-labelledby="comp-grafico">
    <div className="finance-panel-head"><div><h2 id="comp-grafico">Recebimentos e despesas</h2>
      <p>{data.previsto ? `${por === "dia" ? `A previsão usa a média deste dia da semana nas últimas ${data.base} semanas` : `A previsão soma ao que já aconteceu a média do que costuma entrar e sair até o fim do período, vista em até ${data.base} ${modo.unidade} anteriores`}.` : "Ainda não há histórico suficiente para prever."}</p></div></div>
    {pico === 0 ? <div className="finance-empty">Nenhum valor registrado nestes {modo.unidade}.</div> : <>
      <div className="finance-legend"><span data-serie="entrada">Recebimentos</span><span data-serie="saida">Despesas pagas</span>{data.previsto && <span data-serie="previsto">Previsão</span>}</div>
      <div className="finance-plot">
        <div className="finance-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map(f => <span key={f}>R$ {curto.format(f * teto / 100)}</span>)}</div>
        <div className="finance-plot-data" style={{ "--finance-pontos": colunas.length }}>
          <div className="finance-plot-grid" aria-hidden="true" />
          <div className="finance-plot-buttons" role="group" aria-label="Períodos do gráfico">{colunas.map(c => <button type="button" key={c.de} className="finance-plot-point" aria-pressed={atual === c}
            aria-label={`${rotulo(por, c)}${c.futuro ? ", previsão" : ""}: recebimentos ${moeda(c.futuro ? c.previsto.recebido : c.recebido)}, despesas ${moeda(c.futuro ? c.previsto.despesas : c.despesas)}`}
            onClick={() => setFoco(c.de)} onPointerEnter={event => { if (event.pointerType === "mouse") setFoco(c.de); }}>
            {barra(c, "recebido", "entrada")}{barra(c, "despesas", "saida")}
          </button>)}</div>
          <div className="finance-plot-labels" aria-hidden="true">{colunas.map((c, i) => <span key={c.de}>{(colunas.length - 1 - i) % (por === "mes" ? 1 : 3) === 0 || colunas.length <= 7 ? rotuloCurto(por, c) : ""}</span>)}</div>
        </div>
      </div>
      <div className="finance-chart-detail" aria-live="polite">
        <strong>{atual.futuro ? `${modo.seguinte}, previsão` : rotulo(por, atual)}</strong>
        <dl>{indicadores.slice(0, 3).map(({ chave, nome }) => <div key={chave}><dt>{nome}</dt><dd>{moeda(atual.futuro ? atual.previsto[chave] : atual[chave])}</dd>
          {!atual.futuro && atual.previsto && <dt>Previsto {moeda(atual.previsto[chave])}</dt>}</div>)}</dl>
      </div>
    </>}
  </section>;
}

function TabelaPeriodos({ data, modo }) {
  const { por } = data;
  const linhas = data.periodos.map((p, i) => ({ ...p, antes: data.periodos[i - 1], emAndamento: i === data.periodos.length - 1 })).reverse();
  const texto = (l, chave) => {
    // O período em andamento usa o mesmo ponto do anterior, como nos cartões.
    const base = l.emAndamento ? data.mesmoPonto : l.antes;
    const v = base && variacao(l[chave], base[chave]).percentual;
    return v === null || v === undefined ? "–" : porcento(v);
  };
  const exportar = () => exportarOperacao("comparativo-" + por, ["De", "Até", ...indicadores.flatMap(i => [i.nome, "Variação"])],
    linhas.map(l => [l.de, l.emAndamento ? data.hoje : l.ate, ...indicadores.flatMap(({ chave }) => [chave === "matriculas" ? l[chave] : (l[chave] / 100).toFixed(2).replace(".", ","), texto(l, chave)])]));
  return <section className="finance-panel" aria-labelledby="comp-tabela">
    <div className="finance-panel-head"><div><h2 id="comp-tabela">Período a período</h2><p>O percentual compara cada linha com o período anterior.</p></div>
      <button type="button" className="btn btn-outline" onClick={exportar}>Exportar CSV</button></div>
    <ul className="finance-report-list">{linhas.map(l => <li key={l.de}><strong>{rotulo(por, l)}{l.emAndamento && <small>{por === "dia" ? "Hoje, em andamento" : `Em andamento, até ${fmtDate(data.hoje)}`}</small>}</strong>
      <dl className="comp-linha">{indicadores.map(({ chave, nome, formato }) => <div key={chave}><dt>{nome}</dt><dd>{formato(l[chave])} <small>{texto(l, chave)}</small></dd></div>)}</dl></li>)}
      {data.seguinte && <li><strong>{modo.seguinte}<small>Previsão</small></strong><dl className="comp-linha">{indicadores.map(({ chave, nome, formato }) => <div key={chave}><dt>{nome}</dt><dd>{formato(data.seguinte[chave])}</dd></div>)}</dl></li>}
    </ul>
  </section>;
}
