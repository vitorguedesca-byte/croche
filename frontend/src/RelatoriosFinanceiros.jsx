import { useState } from "react";
import { fmtDate, todayISO } from "./helpers.js";
import { exportarOperacao, moeda } from "./operacao.jsx";
import { agruparFluxo, deslocarData, fluxoPorDia, movimentosDeCaixa, saldosRegistrados } from "./financeiroDados.js";

const numeroCurto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const mesCurto = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" });
const formatoMes = dia => mesCurto.format(new Date(dia)).replace(".", "");
const total = itens => itens.reduce((soma, item) => soma + item.valor, 0);
const semUnidade = "Sem unidade";
const semCategoria = "Sem categoria";
const semConta = "sem-conta";
const categoriasReceita = { matricula: "Matrícula", taxa: "Taxa de matrícula", avulsa: "Aula avulsa", mensalidade: "Mensalidade", extra: "Aula extra" };
const dimensoes = {
  unidade: ["Unidade", "Todas as unidades"],
  categoria: ["Categoria", "Todas as categorias"],
  conta: ["Conta", "Todas as contas"],
};

function opcoesTexto(valores) {
  return [...new Set(valores)].sort((a, b) => a.localeCompare(b, "pt-BR")).map(valor => [valor, valor]);
}

function corresponde(filtro, valor) {
  return !filtro || filtro === valor;
}

function valorDoFiltro(opcoes, valor) {
  return opcoes.some(([id]) => id === valor) ? valor : "";
}

function FiltrosRelatorio({ opcoes, filtros, aplicar }) {
  return <section className="finance-panel finance-report-filters" aria-label="Filtros do relatório">
    {Object.entries(opcoes).map(([campo, itens]) => {
      const [rotulo, todos] = dimensoes[campo];
      const valor = valorDoFiltro(itens, filtros[campo]);
      return <label key={campo}>{rotulo}<select aria-label={rotulo} value={valor} onChange={event => aplicar({ ...filtros, [campo]: event.target.value })}>
        <option value="">{todos}</option>
        {itens.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
      </select></label>;
    })}
    {Object.keys(opcoes).some(campo => filtros[campo]) && <button type="button" className="btn btn-outline" onClick={() => aplicar({})}>Limpar filtros</button>}
  </section>;
}

function rotuloFaixa(grupo) {
  return grupo.de === grupo.ate ? fmtDate(grupo.de) : `${fmtDate(grupo.de)} a ${fmtDate(grupo.ate)}`;
}

export function GraficoCaixa({ dias, periodo, detalhar }) {
  const { grupos, escala } = agruparFluxo(dias, periodo);
  const [foco, setFoco] = useState(null);
  const ultimoDia = dias.at(-1)?.dia;
  const atual = grupos.find(item => item.de === foco) || grupos.find(item => item.de <= ultimoDia && item.ate >= ultimoDia) || grupos[0];
  const pico = grupos.reduce((maior, item) => Math.max(maior, item.entradas, item.saidas), 0);
  const base = pico > 0 ? 10 ** Math.floor(Math.log10(pico)) : 1;
  const teto = Math.ceil(pico / (base / 2)) * (base / 2);
  const rotulo = (item, indice) => {
    if (grupos.length > 8 && indice % 2 !== 0) return "";
    return escala === "Por mês" ? formatoMes(item.de) : fmtDate(item.de);
  };
  return <section className="finance-panel finance-chart" aria-labelledby="finance-grafico-titulo">
    <div className="finance-panel-head">
      <div><h2 id="finance-grafico-titulo">Fluxo de caixa</h2><p>{escala} · {fmtDate(periodo.de)} a {fmtDate(periodo.ate)}</p></div>
      {detalhar && <button className="finance-text-button" type="button" onClick={detalhar}>Ver relatório <span aria-hidden="true">→</span></button>}
    </div>
    {pico === 0 ? <div className="finance-empty">Nenhuma entrada ou saída registrada neste período.</div> : <>
      <div className="finance-legend"><span data-serie="entrada">Entradas</span><span data-serie="saida">Saídas</span></div>
      <div className="finance-plot">
        <div className="finance-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map(fracao => <span key={fracao}>R$ {numeroCurto.format(fracao * teto / 100)}</span>)}</div>
        <div className="finance-plot-data" style={{ "--finance-pontos": grupos.length }}>
          <div className="finance-plot-grid" aria-hidden="true" />
          <div className="finance-plot-buttons" role="group" aria-label="Intervalos do fluxo de caixa">
            {grupos.map(item => <button type="button" key={item.de} className="finance-plot-point" aria-pressed={atual === item}
              aria-label={`${rotuloFaixa(item)}, entradas ${moeda(item.entradas)}, saídas ${moeda(item.saidas)}`}
              title={rotuloFaixa(item)} onClick={() => setFoco(item.de)}>
              <span aria-hidden="true" className="finance-plot-bar" data-serie="entrada" style={{ "--finance-altura": `${item.entradas / teto * 100}%` }} />
              <span aria-hidden="true" className="finance-plot-bar" data-serie="saida" style={{ "--finance-altura": `${item.saidas / teto * 100}%` }} />
            </button>)}
          </div>
          <div className="finance-plot-labels" aria-hidden="true">{grupos.map((item, indice) => <span key={item.de}>{rotulo(item, indice)}</span>)}</div>
        </div>
      </div>
      {grupos.length > 8 && <label className="finance-plot-period">Consultar intervalo<select value={atual.de} onChange={event => setFoco(event.target.value)}>
        {grupos.map(item => <option value={item.de} key={item.de}>{rotuloFaixa(item)}</option>)}
      </select></label>}
      <div className="finance-chart-detail" aria-live="polite">
        <strong>{rotuloFaixa(atual)}</strong>
        <dl><div><dt>Entradas</dt><dd>{moeda(atual.entradas)}</dd></div><div><dt>Saídas</dt><dd>{moeda(atual.saidas)}</dd></div><div><dt>Resultado</dt><dd>{moeda(atual.entradas - atual.saidas)}</dd></div></dl>
      </div>
    </>}
  </section>;
}

function RelatorioCaixa({ dados, dias, periodo, aPagar, aReceber, conta }) {
  const realizado = dias.reduce((soma, item) => soma + item.entradas - item.saidas, 0);
  const contaSelecionada = dados.contas.find(item => String(item.id) === conta);
  return <>
    <GraficoCaixa dias={dias} periodo={periodo} />
    <section className="finance-panel">
      {conta ? <>
        <div className="finance-panel-head"><div><h2>Resultado até {fmtDate(periodo.ate)}</h2><p>Os títulos em aberto passam a ter conta vinculada na baixa.</p></div></div>
        <dl className="finance-report-totals">
          <div><dt>Resultado do fluxo no recorte</dt><dd>{moeda(realizado)}</dd></div>
          {contaSelecionada && <div><dt>Saldo integral da conta</dt><dd>{moeda(contaSelecionada.saldoInicial + (saldosRegistrados(dados).get(contaSelecionada.id) || 0))}</dd></div>}
        </dl>
        {contaSelecionada && <p>O fluxo usa a data do recebimento escolar. O saldo considera os movimentos registrados na conta.</p>}
      </> : <>
        <div className="finance-panel-head"><div><h2>Projeção até {fmtDate(periodo.ate)}</h2><p>Resultado registrado mais recebimentos em aberto, menos pagamentos em aberto.</p></div></div>
        <dl className="finance-report-totals">
          <div><dt>Resultado registrado</dt><dd>{moeda(realizado)}</dd></div><div><dt>A receber</dt><dd>{moeda(aReceber)}</dd></div>
          <div><dt>A pagar</dt><dd>{moeda(aPagar)}</dd></div><div><dt>Resultado projetado</dt><dd>{moeda(realizado + aReceber - aPagar)}</dd></div>
        </dl>
      </>}
    </section>
    <section className="finance-panel">
      <div className="finance-panel-head"><h2>Movimentação diária</h2>{dias.length > 0 && <button className="btn btn-outline" type="button" onClick={() => exportarOperacao("fluxo-de-caixa", ["Data", "Entradas (R$)", "Saídas (R$)", "Resultado (R$)"], dias.map(item => [item.dia, item.entradas / 100, item.saidas / 100, (item.entradas - item.saidas) / 100]))}>Exportar CSV</button>}</div>
      {dias.length === 0 ? <p className="finance-empty">Sem movimentos no período.</p> : <ul className="finance-report-list">
        {dias.map(item => <li key={item.dia}><strong>{fmtDate(item.dia)}</strong><dl>
          <div><dt>Entradas</dt><dd>{moeda(item.entradas)}</dd></div><div><dt>Saídas</dt><dd>{moeda(item.saidas)}</dd></div><div><dt>Resultado</dt><dd>{moeda(item.entradas - item.saidas)}</dd></div>
        </dl></li>)}
      </ul>}
    </section>
  </>;
}

function Barra({ valor, maximo, serie }) {
  return <span className="finance-progress" aria-hidden="true"><span data-serie={serie} style={{ width: `${maximo ? Math.min(100, valor / maximo * 100) : 0}%` }} /></span>;
}

function Vencimentos({ titulos, periodo }) {
  const hoje = todayISO();
  const limite = deslocarData(hoje, 7);
  const faixa = vencimento => vencimento < hoje ? "Vencidos" : vencimento === hoje ? "Hoje" : vencimento <= limite ? "Próximos 7 dias" : "Depois de 7 dias";
  const faixas = ["Vencidos", "Hoje", "Próximos 7 dias", "Depois de 7 dias"];
  return <>
    <section className="finance-panel">
      <div className="finance-panel-head"><div><h2>Vencimentos em aberto</h2><p>Vencimentos até {fmtDate(periodo.ate)}. Inclui saldos de meses anteriores.</p></div>
        {titulos.length > 0 && <button className="btn btn-outline" type="button" onClick={() => exportarOperacao("vencimentos-em-aberto", ["Tipo", "Vencimento", "Faixa", "Descrição", "Unidade", "Categoria", "Em aberto (R$)"], titulos.map(item => [item.tipo === "pagar" ? "A pagar" : "A receber", item.vencimento, faixa(item.vencimento), item.nome, item.unidade, item.categoria, item.valor / 100]))}>Exportar CSV</button>}
      </div>
      <div className="finance-report-pair">{["pagar", "receber"].map(tipo => {
        const itens = titulos.filter(item => item.tipo === tipo);
        const soma = total(itens);
        return <section className="finance-report-group" key={tipo}>
          <div className="finance-group-head"><h3>{tipo === "pagar" ? "A pagar" : "A receber"}</h3><strong>{moeda(soma)}</strong></div>
          <ul className="finance-breakdown">{faixas.map(etapa => {
            const valor = total(itens.filter(item => faixa(item.vencimento) === etapa));
            return <li key={etapa}><div><span>{etapa}</span><strong>{moeda(valor)}</strong></div><Barra valor={valor} maximo={soma} serie={tipo === "pagar" ? "saida" : "entrada"} /></li>;
          })}</ul>
        </section>;
      })}</div>
    </section>
    {!!titulos.length && <section className="finance-panel"><h2>Detalhamento dos vencimentos</h2><ul className="finance-report-list">
      {titulos.map(item => <li key={item.chave}><div><strong>{item.nome}</strong><small>{[item.categoria, item.unidade].filter(Boolean).join(" · ")}</small></div><dl>
        <div><dt>Vence em</dt><dd>{fmtDate(item.vencimento)}</dd></div><div><dt>Situação</dt><dd>{faixa(item.vencimento)}</dd></div><div><dt>{item.tipo === "pagar" ? "A pagar" : "A receber"}</dt><dd>{moeda(item.valor)}</dd></div>
      </dl></li>)}
    </ul></section>}
  </>;
}

function Unidade({ linhas }) {
  const pico = linhas.reduce((maior, item) => Math.max(maior, item.receita, item.custoAulas), 0);
  return <section className="finance-panel">
    <div className="finance-panel-head"><div><h2>Receita, custo e ocupação por unidade</h2><p>Compare a receita registrada, o custo das aulas e as reservas no período.</p></div>
      {!!linhas.length && <button className="btn btn-outline" type="button" onClick={() => exportarOperacao("indicadores-por-unidade", ["Unidade", "Reservas", "Vagas", "Receita (R$)", "Custo de aulas (R$)"], linhas.map(item => [item.unidade, item.reservas, item.vagas, item.receita / 100, item.custoAulas / 100]))}>Exportar CSV</button>}
    </div>
    {!linhas.length && <p className="finance-empty">Sem registros por unidade neste período.</p>}
    <div className="finance-report-pair">{linhas.map(item => <section className="finance-report-group" key={item.unidade}>
      <div className="finance-group-head"><h3>{item.unidade}</h3></div>
      <ul className="finance-breakdown">
        <li><div><span>Receita</span><strong>{moeda(item.receita)}</strong></div><Barra valor={item.receita} maximo={pico} serie="entrada" /></li>
        <li><div><span>Custo das aulas</span><strong>{moeda(item.custoAulas)}</strong></div><Barra valor={item.custoAulas} maximo={pico} serie="saida" /></li>
        <li><div><span>Reservas / vagas</span><strong>{item.reservas} / {item.vagas}</strong></div><Barra valor={item.reservas} maximo={item.vagas} serie="ocupacao" /></li>
      </ul>
    </section>)}</div>
  </section>;
}

function SituacaoConciliacao({ contas, linhas }) {
  const resumo = new Map(contas.map(conta => [conta.id, { ...conta, total: 0, conciliadas: 0, pendentes: 0 }]));
  for (const linha of linhas) {
    const conta = resumo.get(linha.contaId);
    if (!conta) continue;
    conta.total++;
    if (linha.movimentoId) conta.conciliadas++;
    else conta.pendentes++;
  }
  const ativas = [...resumo.values()].filter(conta => conta.total > 0);
  return <section className="finance-panel">
    <div className="finance-panel-head"><div><h2>Conciliação por conta</h2><p>Situação das linhas de extrato importadas no período.</p></div>
      {!!ativas.length && <button className="btn btn-outline" type="button" onClick={() => exportarOperacao("conciliacao-por-conta", ["Conta", "Linhas do extrato", "Conciliadas", "Pendentes"], ativas.map(conta => [conta.nome, conta.total, conta.conciliadas, conta.pendentes]))}>Exportar CSV</button>}
    </div>
    {!ativas.length && <p className="finance-empty">Nenhum extrato importado no período.</p>}
    <div className="finance-report-pair">{ativas.map(conta => <section className="finance-report-group" key={conta.id}>
      <div className="finance-group-head"><h3>{conta.nome}</h3><strong>{Math.round(conta.conciliadas / conta.total * 100)}%</strong></div>
      <Barra valor={conta.conciliadas} maximo={conta.total} serie="entrada" />
      <p>{conta.conciliadas} conciliadas · {conta.pendentes} pendentes</p>
    </section>)}</div>
  </section>;
}

export default function RelatoriosFinanceiros({ relatorio, dados, titulos, periodo }) {
  const [filtros, setFiltros] = useState({});
  const contas = dados.contas.filter(conta => conta.aberturaEm <= periodo.ate);
  const opcoesConta = contas.map(conta => [String(conta.id), conta.nome]);
  const barra = opcoes => <FiltrosRelatorio opcoes={opcoes} filtros={filtros} aplicar={setFiltros} />;
  const selecionar = (campo, opcoes) => valorDoFiltro(opcoes, filtros[campo]);

  if (relatorio === "unidades") {
    const opcoesUnidade = opcoesTexto(dados.indicadores.map(item => item.unidade));
    const unidade = selecionar("unidade", opcoesUnidade);
    return <>{barra({ unidade: opcoesUnidade })}<Unidade linhas={dados.indicadores.filter(item => corresponde(unidade, item.unidade))} /></>;
  }
  if (relatorio === "conferencia") {
    const conta = selecionar("conta", opcoesConta);
    return <>{barra({ conta: opcoesConta })}<SituacaoConciliacao contas={contas.filter(item => corresponde(conta, String(item.id)))} linhas={dados.linhas} /></>;
  }

  const caixa = relatorio === "caixa";
  const movimentos = caixa ? movimentosDeCaixa(dados.movimentos) : [];
  const receitas = caixa ? dados.recebimentos.flatMap(venda =>
    Object.entries(venda.porTipo || { [venda.tipo]: venda.centavos }).map(([tipo, centavos]) => ({
      ...venda, centavos, categoria: categoriasReceita[tipo] || tipo,
    }))) : [];
  const itens = [...titulos, ...receitas, ...movimentos.map(item => item.lancamento || {})];
  const opcoes = {
    unidade: opcoesTexto(itens.map(item => item.unidade || semUnidade)),
    categoria: opcoesTexto(itens.map(item => item.categoria || semCategoria)),
  };
  if (caixa) {
    opcoes.conta = opcoesConta;
    if (receitas.some(item => item.contaId == null)) opcoes.conta.push([semConta, "Recebimentos sem conta vinculada"]);
  }
  const unidade = selecionar("unidade", opcoes.unidade);
  const categoria = selecionar("categoria", opcoes.categoria);
  const correspondeRecorte = item =>
    corresponde(unidade, item.unidade || semUnidade) &&
    corresponde(categoria, item.categoria || semCategoria);
  const titulosFiltrados = titulos.filter(correspondeRecorte);
  if (!caixa) return <>{barra(opcoes)}<Vencimentos titulos={titulosFiltrados} periodo={periodo} /></>;

  const conta = selecionar("conta", opcoes.conta);
  const dias = fluxoPorDia({
    recebimentos: receitas.filter(item => correspondeRecorte(item) && corresponde(conta, String(item.contaId ?? semConta))),
    movimentos: movimentos.filter(item => correspondeRecorte(item.lancamento || {}) && corresponde(conta, String(item.contaId))),
  });
  return <>
    {barra(opcoes)}
    <RelatorioCaixa dados={dados} dias={dias} periodo={periodo} conta={conta}
      aPagar={total(titulosFiltrados.filter(item => item.tipo === "pagar"))}
      aReceber={total(titulosFiltrados.filter(item => item.tipo === "receber"))} />
  </>;
}
