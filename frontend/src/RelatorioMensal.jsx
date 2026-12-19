import { useEffect, useState } from "react";
import MetasMensais from "./MetasMensais.jsx";
import { Permanencia } from "./Planejamento.jsx";
import { ResultadoPesquisa } from "./Satisfacao.jsx";
import { api } from "./api.js";

const moeda = valor => (valor / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const taxa = valor => valor == null ? "Sem vencimentos" : valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
const numero = n => String(n);
const rotulo = mes => new Date(mes + "-01T12:00:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const linhas = [
  ["Faturamento recebido", "faturamento", moeda],
  ["Despesas pagas", "despesas", moeda],
  ["Resultado", "resultado", moeda],
  ["Em atraso", "atraso", moeda],
  ["Inadimplência", "inadimplencia", taxa],
  ["Matrículas pagas", "matriculas", numero],
];

function QuadroMensal({ dados }) {
  const { atual: a, anterior: b, hoje } = dados;
  const teto = Math.max(a.faturamento, a.despesas, b.faturamento, b.despesas, 1);
  const delta = a.matriculas - b.matriculas;
  const variacao = delta > 0 ? "+" + delta : String(delta);
  const mesAnterior = rotulo(b.de.slice(0, 7));
  const mes = rotulo(a.de.slice(0, 7));
  return <>
    <div className="mes-saldo">
      <div><span>Resultado de {mes}</span><strong>{moeda(a.resultado)}</strong></div>
      <div><span>Matrículas pagas</span><strong>{a.matriculas}</strong>
        <small>{delta === 0 ? "Mesmo total de " + mesAnterior : variacao + (b.matriculas ? " (" + taxa(delta / b.matriculas * 100) + ")" : "") + " em relação a " + mesAnterior}</small>
      </div>
    </div>
    <p>{a.ate === hoje ? "Mês em andamento até " + hoje.split("-").reverse().join("/") + ". A comparação usa o mês anterior completo." : "Período completo."}</p>
    <MetasMensais key={a.de} mes={a.de.slice(0, 7)} resumo={a} />
    <div className="mes-graficos">
      {linhas.slice(0, 2).map(([titulo, chave]) => <section key={chave}>
        <h3>{titulo}</h3>
        {[a, b].map((periodo, i) => <div className="mes-barra" key={periodo.de}>
          <span>{i ? mesAnterior : mes}</span><b>{moeda(periodo[chave])}</b>
          <div aria-hidden="true"><i style={{ width: (periodo[chave] * 100 / teto) + "%" }} /></div>
        </div>)}
      </section>)}
    </div>
    <table>
      <thead><tr><th>Indicador</th><th>{mes}</th><th>{mesAnterior}</th></tr></thead>
      <tbody>{linhas.map(([nome, chave, formato]) => <tr key={chave}><th scope="row">{nome}</th><td data-l={mes}>{formato(a[chave])}</td><td data-l={mesAnterior}>{formato(b[chave])}</td></tr>)}</tbody>
    </table>
    <p>{a.vencidas === 1 ? "1 mensalidade vencida" : a.vencidas + " mensalidades vencidas"} em aberto no mês. O percentual compara o valor ainda pendente com o total de mensalidades que já venceram nesse período.</p>
    <p>O resultado desconta das vendas recebidas as despesas pagas no caixa, excluindo estornos e transferências. Matrículas contam fichas com pagamento de matrícula no mês, incluindo retornos.</p>
    <Permanencia dados={dados.permanencia} />
    <ResultadoPesquisa key={"pesquisa" + a.de} mes={a.de.slice(0, 7)} />
    <button className="btn sec" type="button" onClick={() => window.print()}>Imprimir ou salvar PDF</button>
  </>;
}

export default function RelatorioMensal() {
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const [mes, selecionar] = useState(hoje);
  const [dados, definir] = useState(null);
  const [erro, avisar] = useState("");
  const [tentar, atualizar] = useState(0);
  useEffect(() => {
    if (!mes || mes > hoje) return;
    const ctrl = new AbortController();
    definir(null);
    avisar("");
    api.operacao("GET", "/api/admin/relatorio-mensal?mes=" + mes, null, { signal: ctrl.signal })
      .then(dados => { if (!ctrl.signal.aborted) definir(dados); })
      .catch(e => { if (!ctrl.signal.aborted) avisar(e.message); });
    return () => ctrl.abort();
  }, [mes, tentar, hoje]);
  return <section className="mes-relatorio admin-report-group">
    <div className="mes-cabecalho">
      <h2>Relatório mensal</h2>
      <label>Mês <input type="month" min="2000-01" max="2099-12" value={mes} onChange={e => selecionar(e.target.value)} /></label>
    </div>
    {!mes ? <p>Escolha o mês.</p> : mes > hoje ? <>
      <p>Planejamento para {rotulo(mes)}. Os resultados ficam disponíveis a partir do início do mês.</p>
      <MetasMensais key={mes} mes={mes} />
    </> : erro ? <p role="alert">{erro} <button className="btn sec" onClick={() => atualizar(tentar + 1)}>Tentar novamente</button></p> :
      dados ? <QuadroMensal dados={dados} /> : <p role="status">Consultando o mês…</p>}
  </section>;
}
