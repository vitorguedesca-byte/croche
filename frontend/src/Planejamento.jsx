import { useState } from "react";
import { useDadosOperacao, moeda, exportarOperacao } from "./operacao.jsx";
import { comporPrevisao } from "./financeiroDados.js";
import { fmtDate } from "./helpers.js";
import "./rotinas.css";

const periodo = l => fmtDate(l.dia) + "/" + l.dia.slice(0, 4);
const total = (dias, chave) => dias.reduce((s, l) => s + l[chave], 0);
const L = 720, A = 220; // área do gráfico

export function PrevisaoCaixa() {
  const { data, carregando, erro, recarregar } = useDadosOperacao("/api/gestao-financeira/previsao");
  const [opcoes, setOpcoes] = useState({ semConta: true, atrasados: true, estimadas: true });
  if (erro) return <p role="alert">{erro} <button onClick={recarregar}>Tentar novamente</button></p>;
  if (carregando || !data) return <p role="status">Calculando os próximos 90 dias…</p>;
  const { atrasos, contas, semConta, aulasAbertas } = data;
  const estimadas = total(data.linhas, "estimadas");
  const { inicial, linhas } = comporPrevisao(data, opcoes);
  const final = linhas.at(-1).saldo;
  const negativo = linhas.find(l => l.saldo < 0);
  // O aviso não depende de a escola conseguir receber os atrasados.
  const semAtrasados = !negativo && opcoes.atrasados && atrasos.receber > 0 && comporPrevisao(data, { ...opcoes, atrasados: false }).linhas.find(l => l.saldo < 0);
  const comMovimento = linhas.filter(l => l.entradas || l.saidas || l.abertura);
  const opcao = (chave, rotulo, valor, ajuda) => valor > 0 && <label className="previsao-opcao">
    <input type="checkbox" checked={opcoes[chave]} onChange={event => setOpcoes({ ...opcoes, [chave]: event.target.checked })} />
    <span><strong>{rotulo} · {moeda(valor)}</strong><small>{ajuda}</small></span>
  </label>;

  return <section className="op-panel previsao-caixa">
    <div className="rt-linha">
      <h2>Próximos 90 dias</h2>
      <button className="btn sec" onClick={() => exportarOperacao("previsao-90-dias", ["Dia","Entradas (R$)","Saídas (R$)","Aberturas (R$)","Saldo (R$)"], linhas.map(l => [periodo(l), ...[l.entradas, l.saidas, l.abertura, l.saldo].map(v => (v / 100).toFixed(2).replace(".", ","))]))}>Exportar CSV</button>
    </div>
    <p>Começa no saldo de hoje e soma o que já existe para receber e para pagar, de {periodo(linhas[0])} a {periodo(linhas.at(-1))}.</p>

    <h3>Saldo de hoje</h3>
    {contas.length ? <dl className="previsao-conta">
      {contas.map(c => <div key={c.id}><dt>{c.nome}</dt><dd>{moeda(c.saldo)}</dd></div>)}
      {semConta > 0 && opcoes.semConta && <div><dt>Recebido e ainda sem conta</dt><dd>{moeda(semConta)}</dd></div>}
      <div className="previsao-total"><dt>Total</dt><dd>{moeda(inicial)}</dd></div>
    </dl> : <p className="rt-alerta">Nenhuma conta cadastrada. Cadastre a conta e o saldo dela em Operação, Contas, para a previsão partir do valor certo.</p>}

    <h3>O que já existe até lá</h3>
    <dl className="previsao-conta">
      <div><dt>A receber no vencimento</dt><dd>{moeda(total(data.linhas, "entradas"))}</dd></div>
      {atrasos.receber > 0 && opcoes.atrasados && <div><dt>A receber em atraso</dt><dd>{moeda(atrasos.receber)}</dd></div>}
      {estimadas > 0 && opcoes.estimadas && <div><dt>Mensalidades a emitir (estimativa)</dt><dd>{moeda(estimadas)}</dd></div>}
      {total(linhas, "abertura") !== 0 && <div><dt>Contas que abrem no período</dt><dd>{moeda(total(linhas, "abertura"))}</dd></div>}
      <div><dt>A pagar no vencimento{aulasAbertas > 0 && <small>Aulas das instrutoras ainda não fechadas, a vencer ou vencidas: {moeda(aulasAbertas)}</small>}</dt><dd>{moeda(-total(data.linhas, "saidas"))}</dd></div>
      {atrasos.pagar > 0 && <div><dt>A pagar em atraso<small>Sai do saldo hoje</small></dt><dd>{moeda(-atrasos.pagar)}</dd></div>}
      <div className="previsao-total"><dt>Saldo previsto em {periodo(linhas.at(-1))}</dt><dd>{moeda(final)}</dd></div>
    </dl>

    {negativo && <p className="rt-alerta" role="status">O saldo fica negativo em {periodo(negativo)}: {moeda(negativo.saldo)}.</p>}
    {semAtrasados && <p className="rt-alerta" role="status">Se os atrasados não forem pagos, o saldo fica negativo em {periodo(semAtrasados)}: {moeda(semAtrasados.saldo)}.</p>}

    <CurvaSaldo inicial={inicial} linhas={linhas} />

    {(semConta > 0 || atrasos.receber > 0 || estimadas > 0) && <fieldset className="previsao-opcoes"><legend>Contar na previsão</legend>
      {opcao("semConta", "Recebido e ainda sem conta", semConta, "Pagamentos das alunas que ninguém vinculou a uma conta em Operação, Recebimentos.")}
      {opcao("atrasados", "A receber em atraso", atrasos.receber, "Mensalidades e contas vencidas, sem multa e juros. Entram hoje no cálculo.")}
      {opcao("estimadas", "Mensalidades a emitir", estimadas, "Alunas ativas hoje, no valor de cada mês. Matrículas novas e saídas não entram.")}
    </fieldset>}
    <details><summary>Conferir dia a dia</summary>
      {comMovimento.map(l => <div className="rt-item" key={l.dia}>
        <strong>{periodo(l)} · Saldo {moeda(l.saldo)}</strong>
        <p>Entradas {moeda(l.entradas)} · Saídas {moeda(l.saidas)}{l.abertura ? " · Abertura " + moeda(l.abertura) : ""}</p>
      </div>)}
      {!comMovimento.length && <p>Nenhum vencimento previsto.</p>}
    </details>
  </section>;
}

function CurvaSaldo({ inicial, linhas }) {
  const [foco, setFoco] = useState(null);
  const valores = [0, inicial, ...linhas.map(l => l.saldo)];
  const min = Math.min(...valores), max = Math.max(...valores);
  const x = i => i / (linhas.length - 1) * L;
  const y = n => A - 8 - (n - min) / Math.max(1, max - min) * (A - 16);
  const i = foco ?? linhas.length - 1;
  const atual = linhas[i];
  const apontar = event => {
    const area = event.currentTarget.getBoundingClientRect();
    setFoco(Math.max(0, Math.min(linhas.length - 1, Math.round((event.clientX - area.left) / area.width * (linhas.length - 1)))));
  };
  const mover = event => {
    const passo = { ArrowLeft: -1, ArrowRight: 1, PageDown: -7, PageUp: 7 }[event.key];
    if (!passo) return;
    event.preventDefault();
    setFoco(Math.max(0, Math.min(linhas.length - 1, i + passo)));
  };
  return <figure className="rt-curva">
    <figcaption className="rt-linha"><span>Saldo em {periodo(atual)}<b>{moeda(atual.saldo)}</b></span>
      <small>{atual.entradas || atual.saidas ? `Entram ${moeda(atual.entradas)}, saem ${moeda(atual.saidas)}` : "Sem vencimentos neste dia"}</small></figcaption>
    <div className="previsao-grafico" tabIndex={0} role="slider" aria-label="Dia da previsão" aria-valuemin={1} aria-valuemax={linhas.length} aria-valuenow={i + 1}
      aria-valuetext={`${periodo(atual)}, saldo ${moeda(atual.saldo)}`} onKeyDown={mover} onPointerMove={apontar} onPointerDown={apontar} onPointerLeave={() => setFoco(null)}>
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1={y(0)} x2={L} y2={y(0)} stroke="#cfc8b8" vectorEffect="non-scaling-stroke" />
        <polyline points={linhas.map((l, n) => x(n) + "," + y(l.saldo)).join(" ")} fill="none" stroke="#246945" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <line x1={x(i)} y1="0" x2={x(i)} y2={A} stroke="#8f8a7b" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="previsao-ponto" style={{ insetInlineStart: `${x(i) / L * 100}%`, insetBlockStart: `${y(atual.saldo) / A * 100}%` }} />
      <span className="previsao-zero" style={{ insetBlockStart: `${y(0) / A * 100}%` }}>R$ 0</span>
    </div>
    <div className="rt-linha">{[29, 59, 89].map(n => <span key={n}>{n + 1} dias<b>{moeda(linhas[n].saldo)}</b></span>)}</div>
  </figure>;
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
