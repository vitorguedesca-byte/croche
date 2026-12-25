import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";
import { compLabel, fmtDate, todayISO } from "./helpers.js";
import { promptModal } from "./toast.jsx";
import { Campo, Valor, campos, centavos, exportarOperacao, moeda, periodoAtual, useDadosOperacao, useOperacao } from "./operacao.jsx";
import { cicloMensal, deslocarData, fluxoPorDia, titulosEmAberto } from "./financeiroDados.js";
import RelatoriosFinanceiros from "./RelatoriosFinanceiros.jsx";
import VisaoFinanceira, { SaldosPorConta } from "./VisaoFinanceira.jsx";
import { PrevisaoCaixa } from "./Planejamento.jsx";
import Comparativo from "./Comparativo.jsx";
import { DataAudit } from "./DataAudit.jsx";
import "./gestao-financeira.css";

const root = "/api/gestao-financeira";
const areas = { resumo: "Visão geral", operacao: "Operação", relatorios: "Relatórios" };
const operacoes = { pagar: "A pagar", receber: "A receber", recebimentos: "Recebimentos", movimentos: "Movimentos", conciliacao: "Conciliação", contas: "Contas e saldos" };
// Estes calculam o próprio período e não usam o seletor da tela.
const semPeriodo = ["previsao", "comparativo", "auditoria"];
const relatorios = { caixa: "Fluxo de caixa", previsao: "Previsão de 90 dias", comparativo: "Comparativo", vencimentos: "Vencimentos", unidades: "Por unidade", conferencia: "Conciliação", auditoria: "Auditoria" };
const opcoesForma = ["Pix", "Dinheiro", "Cartão", "Boleto", "Transferência", "Outro"];
const status = linha => linha.cancelado ? "Cancelado" : linha.centavos === linha.liquidado ? "Quitado" : linha.liquidado ? "Baixa parcial" : linha.vencimento < todayISO() ? "Vencido" : "Em aberto";
const emAberto = linha => !linha.cancelado && linha.liquidado < linha.centavos;

function PeriodoFinanceiro({ periodo, aplicar }) {
  const painel = useRef(null);
  const [erro, setErro] = useState("");
  const hoje = todayISO();
  const mes = cicloMensal(periodo.de);
  const rotulo = mes.de === periodo.de && mes.ate === periodo.ate
    ? compLabel(periodo.de.slice(0, 7)) : `${fmtDate(periodo.de)}/${periodo.de.slice(0, 4)} a ${fmtDate(periodo.ate)}/${periodo.ate.slice(0, 4)}`;
  const escolher = datas => {
    aplicar(datas);
    setErro("");
    painel.current.open = false;
    painel.current.querySelector("summary").focus();
  };
  const personalizar = event => {
    event.preventDefault();
    const datas = campos(event);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datas.de) || !/^\d{4}-\d{2}-\d{2}$/.test(datas.ate) || datas.de > datas.ate || Date.parse(datas.ate) - Date.parse(datas.de) > 366 * 86_400_000) {
      setErro("Escolha um período de até 12 meses. A data final deve ser igual ou posterior à inicial.");
      return;
    }
    escolher(datas);
  };
  return <details ref={painel} className="finance-period">
    <summary><span>Período</span><strong>{rotulo}</strong><span className="finance-chevron" aria-hidden="true">⌄</span></summary>
    <div className="finance-period-popover">
      <div className="finance-period-options">
        <button className="btn btn-outline" type="button" onClick={() => escolher(periodoAtual())}>Este mês</button>
        <button className="btn btn-outline" type="button" onClick={() => escolher(cicloMensal(hoje, -1))}>Mês passado</button>
        <button className="btn btn-outline" type="button" onClick={() => escolher({ de: deslocarData(hoje, -29), ate: hoje })}>Últimos 30 dias</button>
      </div>
      <form className="op-form finance-period-form" onSubmit={personalizar} key={`${periodo.de}:${periodo.ate}`}>
        <Campo label="De" name="de" type="date" defaultValue={periodo.de} required />
        <Campo label="Até" name="ate" type="date" defaultValue={periodo.ate} required />
        {erro && <p className="op-wide op-message" role="alert">{erro}</p>}
        <button className="btn op-wide" type="submit">Aplicar período</button>
      </form>
    </div>
  </details>;
}

function MenuFinanceiro({ itens, titulo, atual, escolher }) {
  return <nav className="finance-subnav" aria-label={titulo}>
    <div className="finance-subnav-buttons">{Object.entries(itens).map(([id, texto]) => <button key={id} type="button" aria-pressed={atual === id} onClick={() => escolher(id)}>{texto}</button>)}</div>
    <label className="finance-subnav-select">{titulo}<select value={atual} onChange={event => escolher(event.target.value)}>
      {Object.entries(itens).map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
    </select></label>
  </nav>;
}

function Conta({ contas, label = "Conta", name = "contaId" }) {
  return <label>{label}<select name={name} required defaultValue=""><option value="" disabled>Selecionar</option>
    {contas.map(conta => <option key={conta.id} value={conta.id}>{conta.nome}</option>)}
  </select></label>;
}

function FormLancamento({ tipo, busy, enviar }) {
  const serie = useRef(null);
  return <details className="op-panel finance-new-entry">
    <summary>{tipo === "pagar" ? "Nova conta a pagar" : "Nova conta a receber"}</summary>
    <form className="op-form" onSubmit={event => enviar(event, "/lancamentos", dados => ({ ...dados, centavos: centavos(dados.valor), tipo,
      serie: Number(dados.parcelas) > 1 ? (serie.current ??= crypto.randomUUID()) : undefined }),
      resultado => {
        serie.current = null;
        return resultado.parcelas ? resultado.parcelas + " despesas mensais registradas." : "Lançamento registrado.";
      })}>
      <Campo label="Descrição" name="descricao" required maxLength={180} />
      <Campo label={tipo === "pagar" ? "Fornecedor ou pessoa" : "Pagador"} name="contato" maxLength={120} />
      <Campo label="Categoria" name="categoria" required maxLength={70} />
      <Campo label="Unidade" name="unidade" maxLength={100} />
      <Campo label="Competência" name="competencia" type="month" defaultValue={todayISO().slice(0, 7)} required />
      <Campo label="Vencimento" name="vencimento" type="date" defaultValue={todayISO()} required />
      <Valor />
      {tipo === "pagar" && <>
        <Campo label="Quantidade de meses" name="parcelas" type="number" min={1} max={60} required defaultValue={1} />
        <small>Use 1 para despesa única. O valor se repete a cada mês, a partir do vencimento informado. Em meses mais curtos usamos o último dia disponível.</small>
      </>}
      <button className="btn" disabled={busy}>Salvar lançamento</button>
    </form>
  </details>;
}

function EmAberto({ linha, contas, podeEditar, busy, enviar, confirmar }) {
  const saldo = linha.centavos - linha.liquidado;
  const situacao = status(linha);
  return <li className="op-row finance-operation-row">
    <div><strong>{linha.descricao}{linha.parcela && " · " + linha.parcela + "/" + linha.parcelas}</strong><br /><small>{[linha.contato, linha.categoria, linha.unidade].filter(Boolean).join(" · ")}</small></div>
    <strong className="finance-amount">{moeda(linha.centavos)}</strong>
    <div className="op-extra finance-operation-meta">
      <span className="finance-status" data-situacao={situacao}>{situacao}</span><small>Vence em {fmtDate(linha.vencimento)}</small>
      {linha.liquidado > 0 && <small>Baixado {moeda(linha.liquidado)}</small>}
    </div>
    {podeEditar && saldo > 0 && !linha.cancelado && <details className="op-extra">
      <summary>Registrar baixa</summary>
      <p>Saldo a baixar {moeda(saldo)}</p>
      <form className="op-form" onSubmit={event => enviar(event, `/lancamentos/${linha.id}/baixar`, dados => ({ ...dados, centavos: centavos(dados.valor), versao: linha.versao }), "Baixa registrada.")}>
        <Conta contas={contas} />
        <Campo label="Data da baixa" type="date" name="dia" defaultValue={todayISO()} max={todayISO()} required />
        <label>Forma<select name="forma">{opcoesForma.map(forma => <option key={forma}>{forma}</option>)}</select></label>
        <Valor defaultValue={(saldo / 100).toFixed(2).replace(".", ",")} />
        <button className="btn" disabled={busy || !contas.length}>Confirmar baixa</button>
        {!linha.liquidado && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => confirmar(`/lancamentos/${linha.id}/cancelar`, "Cancelar lançamento", "Lançamento cancelado.")}>Cancelar lançamento</button>}
        {linha.serie && !linha.liquidado && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => confirmar("/lancamentos/" + linha.id + "/encerrar-serie", "Cancelar esta e as próximas parcelas sem baixa", "Série encerrada. Pagamentos preservados.")}>Encerrar série a partir desta</button>}
      </form>
    </details>}
  </li>;
}

function MensalidadesEmAberto({ faturas, go }) {
  return <section className="op-panel">
      <h2>Mensalidades em aberto</h2>
      {!faturas.length && <p className="finance-empty">Nenhuma mensalidade em aberto até a data selecionada.</p>}
      <ul className="op-list">{faturas.map(fatura => <li className="op-row" key={fatura.id}>
        <div><strong>{fatura.client.name}</strong><br /><small>{[fatura.client.unit, fatura.competencia, fmtDate(fatura.dueDate)].filter(Boolean).join(" · ")}</small></div>
        <strong>{moeda(fatura.amountCents)}</strong>
      </li>)}</ul>
      <div><button className="btn btn-outline" onClick={() => go("mensalistas")}>Gerenciar mensalidades e Pix</button></div>
  </section>;
}

function Recebimentos({ data, enviar, podeEditar, busy }) {
  return <section className="op-panel">
      <h2>Recebimentos da escola</h2>
      {!data.recebimentos.length && <p className="finance-empty">Sem recebimentos no período.</p>}
      <ul className="op-list">{data.recebimentos.map(venda => <li className="op-row" key={venda.origem}>
        <div><strong>{venda.descricao}</strong><br /><small>{[venda.tipo, venda.unidade, fmtDate(venda.data), venda.registrado ? "Vinculado à conta" : null].filter(Boolean).join(" · ")}</small></div>
        <strong>{moeda(venda.centavos)}</strong>
        {podeEditar && !venda.registrado && <details className="op-extra"><summary>Vincular a uma conta</summary>
          <form className="op-form" onSubmit={event => enviar(event, "/recebimentos", dados => ({ ...dados, origem: venda.origem, dataOrigem: venda.data }), "Recebimento vinculado à conta.")}>
            <Conta contas={data.contas} /><button className="btn" disabled={busy || !data.contas.length}>Confirmar conta</button>
          </form>
        </details>}
      </li>)}</ul>
  </section>;
}

function ListaLancamentos({ tipo, data, aPagar, aReceber, filtroInicial, go, ...actions }) {
  const [filtro, setFiltro] = useState(filtroInicial);
  const [busca, setBusca] = useState("");
  const hoje = todayISO();
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const pagar = tipo === "pagar";
  const escolhidos = data.lancamentos.filter(item => item.tipo === tipo && (
    filtro === "todas" || (filtro === "abertas" && emAberto(item)) ||
    (filtro === "urgentes" && emAberto(item) && item.vencimento <= hoje) ||
    (filtro === "quitadas" && !item.cancelado && item.centavos === item.liquidado)
  ) && (!termo || [item.descricao, item.contato, item.categoria, item.unidade].some(valor => valor?.toLocaleLowerCase("pt-BR").includes(termo))));
  return <>
    <div className="finance-operation-banner">
      <div><h2>{pagar ? "Contas a pagar" : "Contas a receber"}</h2><p>{pagar ? "Despesas e pagamentos das instrutoras" : "Outras receitas e mensalidades em aberto"}</p></div>
      <span>Em aberto <strong>{moeda(pagar ? aPagar : aReceber)}</strong></span>
    </div>
    {actions.podeEditar && <FormLancamento tipo={tipo} {...actions} />}
    <section className="op-panel finance-lancamentos">
      <div className="finance-panel-head"><h2>{pagar ? "Despesas" : "Outras receitas"}</h2>
        {!!escolhidos.length && <button type="button" className="btn btn-outline" onClick={() => exportarOperacao(`contas-a-${tipo}`, ["Vencimento", "Competência", "Unidade", "Categoria", "Descrição", "Valor (R$)", "Baixado (R$)", "Situação"], escolhidos.map(item => [item.vencimento, item.competencia, item.unidade, item.categoria, item.descricao, item.centavos / 100, item.liquidado / 100, status(item)]))}>Exportar CSV</button>}
      </div>
      <div className="finance-operation-filters">
        <label>Buscar lançamento<input type="search" placeholder="Descrição, contato ou categoria" value={busca} onChange={event => setBusca(event.target.value)} /></label>
        <label>Situação<select value={filtro} onChange={event => setFiltro(event.target.value)}>
          <option value="todas">Todas</option><option value="abertas">Em aberto</option><option value="urgentes">Vencidas ou de hoje</option><option value="quitadas">Quitadas</option>
        </select></label>
      </div>
      {!escolhidos.length && <p className="finance-empty">Nenhum lançamento com esses filtros.</p>}
      <ul className="op-list">{escolhidos.map(item => <EmAberto key={`${item.id}:${item.versao}`} linha={item} contas={data.contas} {...actions} />)}</ul>
    </section>
    {!pagar && <MensalidadesEmAberto faturas={data.faturas} go={go} />}
  </>;
}

function Movimentos({ data, podeEditar, busy, enviar, confirmar, baixarComprovante }) {
  const contaDe = id => data.contas.find(conta => conta.id === id)?.nome || "";
  return <>
    {podeEditar && <details className="op-panel"><summary>Transferência entre contas</summary>
      <form className="op-form" onSubmit={event => enviar(event, "/transferencias", dados => ({ ...dados, centavos: centavos(dados.valor) }), "Transferência registrada.")}>
        <Conta contas={data.contas} label="Conta de origem" name="origem" />
        <Conta contas={data.contas} label="Conta de destino" name="destino" />
        <Campo label="Data" name="dia" type="date" defaultValue={todayISO()} max={todayISO()} required />
        <Valor />
        <button className="btn" disabled={busy || data.contas.length < 2}>Registrar transferência</button>
      </form>
    </details>}
    <section className="op-panel">
      <h2>Movimentos registrados</h2>
      {!data.movimentos.length && <p>Sem movimentos no período.</p>}
      <ul className="op-list">{data.movimentos.map(mov => <li className="op-row" key={mov.id}>
        <div><strong>{mov.lancamento?.descricao || mov.forma}</strong><br /><small>{[contaDe(mov.contaId), fmtDate(mov.dia), mov.estornadoEm ? "Estornado" : mov.extrato ? "Conciliado" : null].filter(Boolean).join(" · ")}</small></div>
        <strong className={mov.centavos > 0 ? "op-pos" : "op-neg"}>{moeda(mov.centavos)}</strong>
        <div className="op-extra op-actions">
          {podeEditar && !mov.estornadoEm && !mov.extrato && <button className="btn btn-outline" disabled={busy} onClick={() => confirmar(`/movimentos/${mov.id}/estornar`, mov.origem ? "Desvincular recebimento da conta" : "Estornar movimento", mov.origem ? "Recebimento desvinculado da conta." : "Movimento estornado.")}>{mov.origem ? "Desvincular da conta" : "Estornar"}</button>}
          {mov.comprovante && <button className="btn btn-outline" type="button" disabled={busy} onClick={() => baixarComprovante(mov.id)}>Baixar comprovante</button>}
        </div>
        {podeEditar && !mov.estornadoEm && <details className="op-extra">
          <summary>{mov.comprovante ? "Trocar comprovante" : "Anexar comprovante"}</summary>
          <form className="op-form" onSubmit={event => enviar(event, `/movimentos/${mov.id}/comprovante`, dados => {
            if (dados.comprovante.size > 2 * 1024 * 1024) throw new Error("O comprovante deve ter até 2 MB.");
            const arquivo = new FormData();
            arquivo.set("comprovante", dados.comprovante);
            return arquivo;
          }, "Comprovante salvo.")}>
            <Campo label="Arquivo PDF, PNG ou JPEG" type="file" name="comprovante" accept=".pdf,.png,.jpg,.jpeg" required />
            <button className="btn" disabled={busy}>Enviar comprovante</button>
          </form>
        </details>}
      </li>)}</ul>
      {data.movimentos.length > 0 && <div><button className="btn btn-outline" onClick={() => exportarOperacao("movimentos", ["Data", "Conta", "Descrição", "Forma", "Valor (R$)", "Situação"], data.movimentos.map(m => [m.dia, contaDe(m.contaId), m.lancamento?.descricao, m.forma, m.centavos / 100, m.estornadoEm ? "Estornado" : m.extrato ? "Conciliado" : "Registrado"]))}>Exportar movimentos</button></div>}
    </section>
  </>;
}

function Conciliacao({ data, podeEditar, busy, enviar, confirmar }) {
  const [pendentes, setPendentes] = useState(true);
  return <section className="op-panel">
    <h2>Extrato bancário</h2>
    {podeEditar && <form className="op-form" onSubmit={event => enviar(event, "/extrato", async dados => {
      if (dados.arquivo.size > 2 * 1024 * 1024) throw new Error("O arquivo OFX deve ter até 2 MB.");
      const buffer = await dados.arquivo.arrayBuffer();
      let ofx;
      try { ofx = new TextDecoder("utf-8", { fatal: true }).decode(buffer); } catch { ofx = new TextDecoder("windows-1252").decode(buffer); }
      return { contaId: dados.contaId, ofx };
    }, result => `${result.importados} movimentos importados. ${result.repetidos} já estavam no extrato.`)}>
      <Conta contas={data.contas} />
      <Campo label="Arquivo OFX" name="arquivo" type="file" accept=".ofx" required />
      <button className="btn" disabled={busy || !data.contas.length}>Importar extrato</button>
    </form>}
    <label><input type="checkbox" checked={pendentes} onChange={event => setPendentes(event.target.checked)} /> Mostrar só linhas pendentes</label>
    {!data.linhas.some(linha => !pendentes || !linha.movimentoId) && <p>Nenhuma linha de extrato neste recorte.</p>}
    <ul className="op-list">{data.linhas.filter(linha => !pendentes || !linha.movimentoId).map(linha => {
      const baixas = data.movimentos.filter(m => m.contaId === linha.contaId && m.centavos === linha.centavos && !m.estornadoEm && !m.extrato);
      const vendas = data.recebimentos.filter(v => !v.registrado && v.centavos === linha.centavos);
      return <li className="op-row" key={linha.id}>
        <div><strong>{linha.descricao}</strong><br /><small>{[fmtDate(linha.dia), data.contas.find(conta => conta.id === linha.contaId)?.nome, linha.movimentoId ? "Conciliado" : "Pendente"].filter(Boolean).join(" · ")}</small></div>
        <strong className={linha.centavos > 0 ? "op-pos" : "op-neg"}>{moeda(linha.centavos)}</strong>
        {podeEditar && <div className="op-extra">{linha.movimentoId ? <button className="btn btn-outline" disabled={busy} onClick={() => confirmar(`/extrato/${linha.id}/desconciliar`, "Desfazer conciliação", "Conciliação desfeita.")}>Desfazer conciliação</button> : (
          baixas.length + vendas.length > 0 ? <form className="op-form" onSubmit={event => enviar(event, `/extrato/${linha.id}/conciliar`, dados => {
            if (dados.movimento.startsWith("venda-")) {
              const venda = vendas.find(v => `venda-${v.origem}` === dados.movimento);
              return { origem: venda.origem, dataOrigem: venda.data };
            }
            return { movimentoId: dados.movimento };
          }, "Movimento conciliado.")}>
            <label>Movimento de mesmo valor<select name="movimento" required defaultValue=""><option value="" disabled>Selecionar</option>
              {baixas.map(m => <option key={m.id} value={m.id}>{fmtDate(m.dia)} · {m.lancamento?.descricao || m.forma}</option>)}
              {vendas.map(v => <option key={v.origem} value={`venda-${v.origem}`}>{fmtDate(v.data)} · {v.descricao} ({v.tipo})</option>)}
            </select></label>
            <button className="btn" disabled={busy}>Conciliar</button>
          </form> : <small>Sem baixa ou recebimento de mesmo valor no período. Confira a conta e o valor registrado.</small>
        )}</div>}
      </li>;
    })}</ul>
  </section>;
}

export default function GestaoFinanceira({ go, params, somenteLeitura }) {
  const [periodo, setPeriodo] = useState(periodoAtual);
  const entrada = params?.aba;
  const relatorioInicial = Object.hasOwn(relatorios, params?.relatorio) ? params.relatorio : entrada === "indicadores" ? "unidades" : null;
  const [area, setArea] = useState(() => relatorioInicial ? "relatorios" : Object.hasOwn(operacoes, entrada) ? "operacao" : "resumo");
  const [operacao, setOperacao] = useState(() => Object.hasOwn(operacoes, entrada) ? entrada : "pagar");
  const [relatorio, setRelatorio] = useState(relatorioInicial || "caixa");
  const [filtroInicial, setFiltroInicial] = useState("todas");
  const toolbar = useRef(null);
  useEffect(() => {
    if (relatorioInicial) {
      setArea("relatorios");
      setRelatorio(relatorioInicial);
    } else if (Object.hasOwn(operacoes, entrada)) {
      setArea("operacao");
      setOperacao(entrada);
      setFiltroInicial("todas");
    }
  }, [entrada, params, relatorioInicial]);
  const { data, erro, carregando, recarregar } = useDadosOperacao(`${root}?${new URLSearchParams(periodo)}`);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const podeEditar = !somenteLeitura;
  const resumo = useMemo(() => {
    if (!data) return null;
    const titulos = titulosEmAberto(data);
    const totais = { pagar: 0, receber: 0 };
    for (const item of titulos) totais[item.tipo] += item.valor;
    return { dias: fluxoPorDia(data), titulos, aPagar: totais.pagar, aReceber: totais.receber };
  }, [data]);
  const escolherOperacao = (aba, filtro = "todas") => {
    setFiltroInicial(filtro);
    setOperacao(aba);
  };
  const abrirOperacao = (aba, filtro) => {
    escolherOperacao(aba, filtro);
    setArea("operacao");
    toolbar.current.scrollIntoView({ block: "start" });
  };
  const abrirRelatorio = aba => {
    setRelatorio(aba);
    setArea("relatorios");
    toolbar.current.scrollIntoView({ block: "start" });
  };
  const enviar = async (event, path, construir, sucesso) => {
    const form = event.currentTarget;
    const dados = campos(event);
    const ok = await executar(event, async () => api.operacao("POST", root + path, await construir(dados)), sucesso);
    if (ok) form.reset();
  };
  const confirmar = async (path, title, sucesso) => {
    const motivo = await promptModal({ title, label: "Motivo", required: true, minLength: 3, maxLength: 250, confirmLabel: "Confirmar" });
    if (motivo) await executar(null, () => api.operacao("POST", root + path, { motivo }), sucesso);
  };
  const baixarComprovante = id => executar(null, async () => {
    const res = await api.operacao("GET", `${root}/movimentos/${id}/comprovante`, null, { raw: true });
    const arquivo = await res.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "comprovante";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  });
  const actions = { busy, podeEditar, enviar, confirmar, baixarComprovante };
  return <div className="op-page finance-page">
    <div className="finance-toolbar" ref={toolbar}>
      <nav aria-label="Gestão financeira" className="finance-main-nav">{Object.entries(areas).map(([id, titulo]) => <button key={id} type="button" aria-pressed={id === area} onClick={() => setArea(id)}>{titulo}</button>)}</nav>
      {(area !== "relatorios" || !semPeriodo.includes(relatorio)) && <PeriodoFinanceiro periodo={periodo} aplicar={setPeriodo} />}
    </div>
    {area === "operacao" && <MenuFinanceiro itens={operacoes} titulo="Área da operação" atual={operacao} escolher={escolherOperacao} />}
    {area === "relatorios" && <MenuFinanceiro itens={relatorios} titulo="Tipo de relatório" atual={relatorio} escolher={setRelatorio} />}
    {mensagem}
    {erro && <p className="op-message" role="alert">{erro} <button className="btn btn-outline" onClick={recarregar}>Tentar novamente</button></p>}
    {carregando && !data && <p className="finance-panel" role="status">Carregando dados financeiros…</p>}
    {data && area === "resumo" && <VisaoFinanceira dados={data} periodo={periodo} abrirOperacao={abrirOperacao} abrirRelatorio={abrirRelatorio} go={go} {...resumo} />}
    {area === "relatorios" && relatorio === "previsao" && <PrevisaoCaixa />}
    {area === "relatorios" && relatorio === "comparativo" && <Comparativo />}
    {area === "relatorios" && relatorio === "auditoria" && <section className="op-panel"><h2>Auditoria financeira</h2><DataAudit financeiro /></section>}
    {data && area === "relatorios" && !semPeriodo.includes(relatorio) && <RelatoriosFinanceiros key={relatorio} relatorio={relatorio} dados={data} periodo={periodo} titulos={resumo.titulos} />}
    {data && area === "operacao" && <>
      {["pagar", "receber"].includes(operacao) && <ListaLancamentos key={`${operacao}:${filtroInicial}`} tipo={operacao} data={data} filtroInicial={filtroInicial} go={go} aPagar={resumo.aPagar} aReceber={resumo.aReceber} {...actions} />}
      {operacao === "recebimentos" && <Recebimentos data={data} {...actions} />}
      {operacao === "movimentos" && <Movimentos data={data} {...actions} />}
      {operacao === "conciliacao" && <Conciliacao data={data} {...actions} />}
      {operacao === "contas" && <SaldosPorConta dados={data} periodo={periodo} {...actions} />}
    </>}
  </div>;
}
