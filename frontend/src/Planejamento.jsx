import { useDadosOperacao, moeda, exportarOperacao } from "./operacao.jsx";
import { fmtDate } from "./helpers.js";
import "./rotinas.css";

const periodo = l => fmtDate(l.dia) + "/" + l.dia.slice(0, 4);
const total = (dias, chave) => dias.reduce((s, l) => s + l[chave], 0);
export function PrevisaoCaixa() {
  const { data, carregando, erro, recarregar } = useDadosOperacao("/api/gestao-financeira/previsao");
  if (erro) return <p role="alert">{erro} <button onClick={recarregar}>Tentar novamente</button></p>;
  if (carregando || !data) return <p role="status">Calculando os próximos 90 dias…</p>;
  const { linhas, inicial, atrasos } = data;
  const valores = [0, inicial, ...linhas.map(l => l.saldo)];
  const min = Math.min(...valores), max = Math.max(...valores);
  const y = n => 116 - (n - min) / Math.max(1, max - min) * 108;
  const pontos = [inicial, ...linhas.map(l => l.saldo)].map((n, i) => i * 6 + "," + y(n)).join(" ");
  const negativo = linhas.find(l => l.saldo < 0);
  return <section className="op-panel previsao-caixa">
    <div className="rt-linha">
      <h2>Próximos 90 dias</h2>
      <button className="btn sec" onClick={() => exportarOperacao("previsao-90-dias", ["Dia","Entradas (R$)","Saídas (R$)","Aberturas (R$)","Saldo (R$)"], linhas.map(l => [periodo(l), ...[l.entradas, l.saidas, l.abertura, l.saldo].map(v => (v / 100).toFixed(2).replace(".", ","))]))}>Exportar CSV</button>
    </div>
    <p>De {periodo(linhas[0])} a {periodo(linhas.at(-1))}. Partimos do saldo registrado nas contas e aplicamos os valores em aberto nas datas de vencimento.</p>
    <div className="rt-numeros">
      <div>Saldo inicial<b>{moeda(inicial)}</b></div>
      <div>Entradas previstas<b>{moeda(total(linhas,"entradas"))}</b></div>
      <div>Saídas previstas<b>{moeda(total(linhas,"saidas"))}</b></div>
      <div>Saldo final<b>{moeda(linhas.at(-1).saldo)}</b></div>
    </div>
    {total(linhas,"abertura") !== 0 && <p>Saldos de contas que abrem no período · {moeda(total(linhas,"abertura"))}</p>}
    <figure className="rt-curva">
      <figcaption>Saldo projetado</figcaption>
      <svg viewBox="0 0 540 126" preserveAspectRatio="none" role="img" aria-label="Evolução diária do saldo durante 90 dias">
        <line x1="0" y1={y(0)} x2="540" y2={y(0)} stroke="#9eaa96" strokeDasharray="5 4" />
        <polyline points={pontos} fill="none" stroke="#246945" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <div className="rt-linha">{[29,59,89].map(i => <span key={i}>{i+1} dias<b>{moeda(linhas[i].saldo)}</b></span>)}</div>
    </figure>
    {negativo && <p className="rt-alerta">Primeiro saldo negativo previsto em {periodo(negativo)} · {moeda(negativo.saldo)}</p>}
    <p>Fora da previsão ficam os valores vencidos ({moeda(atrasos.receber)} a receber e {moeda(atrasos.pagar)} a pagar), as cobranças ainda não emitidas e os recebimentos sem vínculo com uma conta.</p>
    <details><summary>Conferir vencimentos por dia</summary>
      {linhas.filter(l => l.entradas || l.saidas || l.abertura).map(l => <div className="rt-item" key={l.dia}>
        <strong>{periodo(l)} · Saldo {moeda(l.saldo)}</strong>
        <p>Entradas {moeda(l.entradas)} · Saídas {moeda(l.saidas)}{l.abertura ? " · Abertura " + moeda(l.abertura) : ""}</p>
      </div>)}
      {!linhas.some(l => l.entradas || l.saidas || l.abertura) && <p>Nenhum vencimento previsto.</p>}
    </details>
  </section>;
}

export function Permanencia({ dados }) {
  if (!dados) return null;
  const { inicio, fim, entradas, saidas, retidas, cancelamentos } = dados;
  const taxa = n => inicio ? (n / inicio).toLocaleString("pt-BR", { style:"percent", maximumFractionDigits:1 }) : "Sem base inicial";
  return <section className="rt-grupo">
    <h3>Matrículas e permanência</h3>
    <div className="rt-numeros">
      <div>Ativas no início<b>{inicio}</b></div><div>Entradas e retornos<b>{entradas}</b></div>
      <div>Saídas<b>{saidas}</b><small>Por cancelamento · {cancelamentos}</small></div><div>Ativas no fim<b>{fim}</b></div>
    </div>
    <div className="rt-linha"><strong>Retenção · {taxa(retidas)}</strong><strong>Evasão · {taxa(saidas)}</strong></div>
    <p>Comparamos as matrículas ativas no início e no fim do período. As saídas incluem cancelamentos e encerramentos. Uma aluna que saiu e voltou no mesmo mês permanece na base se estiver ativa nas duas datas.</p>
    <small>O cálculo usa as fichas e alterações registradas. Períodos anteriores à auditoria podem ter dados incompletos.</small>
  </section>;
}
