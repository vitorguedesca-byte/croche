import { fmtDate, todayISO } from "./helpers.js";
import { Campo, Valor, centavos, moeda } from "./operacao.jsx";
import { GraficoCaixa } from "./RelatoriosFinanceiros.jsx";
import { saldosRegistrados } from "./financeiroDados.js";

function Indicador({ rotulo, valor, tom, onClick }) {
  return <button type="button" className="finance-indicator" data-tom={tom} onClick={onClick}>
    <span>{rotulo} <span className="finance-indicator-arrow" aria-hidden="true">↗</span></span><strong>{moeda(valor)}</strong>
  </button>;
}

export function SaldosPorConta({ dados, periodo, podeEditar, busy, enviar, gerenciar }) {
  const saldos = saldosRegistrados(dados);
  const contas = dados.contas.filter(item => item.aberturaEm <= periodo.ate);
  return <section className="finance-panel finance-saldos">
    <div className="finance-panel-head">
      <h2>Saldo registrado por conta</h2>
      {gerenciar && <button className="finance-text-button" type="button" onClick={gerenciar}>Ver contas <span aria-hidden="true">→</span></button>}
    </div>
    {contas.length ? <ul className="finance-saldos-lista">{contas.map(conta => <li key={conta.id}>
      <span>{conta.nome}</span><strong>{moeda(conta.saldoInicial + (saldos.get(conta.id) || 0))}</strong>
    </li>)}</ul> : <p className="finance-empty">Nenhuma conta aberta até {fmtDate(periodo.ate)}.</p>}
    {podeEditar && <details className="finance-account-form">
      <summary>Cadastrar conta ou caixa</summary>
      <form className="op-form" onSubmit={event => enviar(event, "/contas", dados => ({ ...dados, saldoInicial: centavos(dados.saldo) }), "Conta cadastrada.")}>
        <Campo label="Nome da conta" name="nome" required maxLength={80} />
        <Campo label="Data do saldo inicial" type="date" name="aberturaEm" defaultValue={periodo.de} required />
        <Valor label="Saldo inicial (R$)" name="saldo" defaultValue="0,00" />
        <button className="btn" disabled={busy}>Cadastrar conta</button>
      </form>
    </details>}
  </section>;
}

export default function VisaoFinanceira({ dados, periodo, dias, titulos, aPagar, aReceber, abrirOperacao, abrirRelatorio, go }) {
  const hoje = todayISO();
  const pendencias = [
    { id: "pagar", rotulo: "Pagamentos vencidos ou de hoje", quantidade: titulos.filter(item => item.tipo === "pagar" && item.vencimento <= hoje).length, acao: () => abrirOperacao("pagar", "urgentes") },
    { id: "conciliar", rotulo: "Movimentos a conciliar", quantidade: dados.linhas.filter(item => !item.movimentoId).length, acao: () => abrirOperacao("conciliacao") },
    { id: "pix", rotulo: "Alertas de Pix", quantidade: dados.pendencias.pixPendentes, acao: () => go("financeiro") },
    { id: "aulas", rotulo: "Aulas aguardando fechamento", quantidade: dados.pendencias.aulasPendentes, acao: () => go("aulas-ministradas") },
  ].filter(item => item.quantidade !== null);
  return <>
    <section className="finance-hero" aria-label="Resumo no período">
      <div className="finance-result">
        <span>Resultado de caixa</span><strong>{moeda(dados.caixa.entradas - dados.caixa.saidas)}</strong>
        <small>Entradas menos saídas no período</small>
      </div>
      <div className="finance-indicators">
        <Indicador rotulo="Entradas" valor={dados.caixa.entradas} tom="entrada" onClick={() => abrirRelatorio("caixa")} />
        <Indicador rotulo="Saídas" valor={dados.caixa.saidas} tom="saida" onClick={() => abrirRelatorio("caixa")} />
        <Indicador rotulo="A receber" valor={aReceber} onClick={() => abrirOperacao("receber")} />
        <Indicador rotulo="A pagar" valor={aPagar} onClick={() => abrirOperacao("pagar")} />
      </div>
    </section>
    <div className="finance-overview">
      <GraficoCaixa dias={dias} periodo={periodo} detalhar={() => abrirRelatorio("caixa")} />
      <div className="finance-aside">
        <section className="finance-panel finance-pendencias">
          <h2>Pendências</h2>
          <ul>{pendencias.map(item => <li key={item.id}><button type="button" onClick={item.acao}>
            <strong data-ativo={item.quantidade > 0}>{item.quantidade}</strong><span>{item.rotulo}</span><span aria-hidden="true">›</span>
          </button></li>)}</ul>
        </section>
        <SaldosPorConta dados={dados} periodo={periodo} gerenciar={() => abrirOperacao("contas")} />
      </div>
    </div>
  </>;
}
