import { Comprovantes } from "./Recibos.jsx";
import { useEffect, useState } from "react";
import { api, getSession } from "./api.js";
import { compLabel, fmtDate, todayISO } from "./helpers.js";
import { confirmModal, promptModal } from "./toast.jsx";
import { Campo, Valor, campos, centavos, exportarOperacao, moeda, SeletorPeriodo, useDadosOperacao, useOperacao } from "./operacao.jsx";

const root = "/api/aulas-ministradas";
const unidadeDaAula = aula => aula.unidade || "Sem unidade";

function ciclo(competencia) {
  const anterior = new Date(competencia + "-10T12:00:00Z");
  anterior.setUTCMonth(anterior.getUTCMonth() - 1);
  return { de: anterior.toISOString().slice(0, 10), ate: competencia + "-09" };
}

function competenciaEmAndamento(hoje) {
  const mes = new Date(hoje.slice(0, 7) + "-01T12:00:00Z");
  if (hoje.slice(8) >= "10") mes.setUTCMonth(mes.getUTCMonth() + 1);
  return mes.toISOString().slice(0, 7);
}

function competenciaDoAviso() {
  const [aba, query] = window.location.hash.split("?");
  const mes = new URLSearchParams(query).get("competencia");
  return aba === "#recebimentos" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : null;
}

export default function AulasMinistradas({ go, ativo = true }) {
  const admin = getSession()?.role === "admin";
  const [periodo, setPeriodo] = useState(() => ciclo((!admin && competenciaDoAviso()) || todayISO().slice(0, 7)));
  const [instrutora, setInstrutora] = useState("");
  const [unidade, setUnidade] = useState("");
  const { data, erro, carregando, recarregar } = useDadosOperacao(ativo ? `${root}?${new URLSearchParams(periodo)}` : null);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const aulasDoPeriodo = data?.aulas || [];
  const unidades = [...new Set(aulasDoPeriodo.map(unidadeDaAula))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const unidadeSelecionada = unidades.includes(unidade) ? unidade : "";
  const aulas = aulasDoPeriodo.filter(aula =>
    (!instrutora || String(aula.instrutoraId) === instrutora) &&
    (!unidadeSelecionada || unidadeDaAula(aula) === unidadeSelecionada)
  );
  const pendentes = new Map();
  for (const aula of aulasDoPeriodo) {
    if (aula.lancamentoId) continue;
    const resumo = pendentes.get(aula.instrutoraId) || { nome: aula.instrutora, quantidade: 0, centavos: 0 };
    resumo.quantidade++;
    resumo.centavos += aula.centavos;
    pendentes.set(aula.instrutoraId, resumo);
  }
  const competencia = periodo.ate.slice(0, 7);
  const cicloSelecionado = ciclo(competencia);
  const hoje = todayISO();
  const podeFechar = periodo.de === cicloSelecionado.de && periodo.ate === cicloSelecionado.ate && hoje >= periodo.ate;
  const turmasSemRegistro = data?.turmasSemRegistro || [];
  const revisoes = data?.revisoes || [];
  const listaInstrutoras = new Map(data?.aulas.map(aula => [aula.instrutoraId, aula.instrutora]));
  for (const pessoa of data?.instrutoras || []) listaInstrutoras.set(pessoa.id, pessoa.nome || pessoa.username);

  useEffect(() => {
    if (admin) return;
    const restaurarCiclo = () => {
      const mes = competenciaDoAviso();
      if (mes) setPeriodo(ciclo(mes));
    };
    const atualizar = event => {
      if (event.data?.type !== "fqc-refresh" || event.data.aba !== "recebimentos") return;
      const mes = event.data.competencia;
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) setPeriodo(ciclo(mes));
      recarregar();
    };
    window.addEventListener("hashchange", restaurarCiclo);
    navigator.serviceWorker?.addEventListener("message", atualizar);
    return () => {
      window.removeEventListener("hashchange", restaurarCiclo);
      navigator.serviceWorker?.removeEventListener("message", atualizar);
    };
  }, [admin, recarregar]);

  const salvar = async event => {
    const form = event.currentTarget;
    const dados = campos(event);
    if (await executar(event, () => api.operacao("POST", root, { ...dados, centavos: centavos(dados.valor) }), "Aula registrada.")) form.reset();
  };
  const fechar = async event => {
    event.preventDefault();
    const dados = campos(event);
    if (turmasSemRegistro.length > 0 && !(await confirmModal({
      title: "Conferir turmas antes de fechar",
      message: `Há ${turmasSemRegistro.length} turma(s) de ${fmtDate(cicloSelecionado.ate)} na agenda sem aula registrada. Confirme se as aulas dadas por esta instrutora já foram incluídas.`,
      confirmLabel: "Gerar conta a pagar",
    }))) return;
    return executar(null, () => api.operacao("POST", `${root}/fechamentos`, { instrutoraId: dados.instrutoraId, competencia }), "Fechamento criado em Contas a pagar para o dia 10.");
  };
  const corrigir = async aula => {
    const motivo = await promptModal({ title: "Remover registro para corrigir", label: "Motivo", required: true, minLength: 3, maxLength: 250, confirmLabel: "Remover registro" });
    if (motivo) await executar(null, () => api.operacao("POST", `${root}/${aula.id}/corrigir`, { motivo }), "Registro removido. Você pode lançar a aula novamente.");
  };
  const pedirRevisao = async () => {
    const pedido = await promptModal({
      title: "Pedir revisão",
      message: `Recebimentos de ${compLabel(competencia)}. Informe a data e, se souber, o horário, a unidade e o valor esperado.`,
      label: "O que precisa ser conferido?", required: true, minLength: 5, maxLength: 500, confirmLabel: "Enviar para Inez",
    });
    if (pedido) await executar(null, () => api.operacao("POST", `${root}/revisoes`, { competencia, pedido }), "Pedido enviado para a Inez.");
  };
  const concluirRevisao = async revisao => {
    const resposta = await promptModal({
      title: "Responder à instrutora", message: revisao.pedido,
      label: "Resposta à instrutora", required: true, minLength: 5, maxLength: 500, confirmLabel: "Enviar e concluir",
    });
    if (resposta) await executar(null, () => api.operacao("POST", `${root}/revisoes/${revisao.id}/concluir`, { resposta }), "Resposta enviada. Revisão concluída.");
  };

  const mesDoFechamento = <input type="month" value={competencia} onChange={event => { if (event.target.value) setPeriodo(ciclo(event.target.value)); }} />;
  const cicloEmAndamento = <button type="button" className="btn btn-outline" onClick={() => setPeriodo(ciclo(competenciaEmAndamento(todayISO())))}>Ciclo em andamento</button>;
  const seletor = <SeletorPeriodo value={periodo} onChange={setPeriodo} />;

  return <div className={`op-page${admin ? "" : " instrutora-recebimentos"}`}>
    {admin ? <>
      {seletor}
      <div className="op-actions"><label className="op-actions">Competência do fechamento {mesDoFechamento}</label>{cicloEmAndamento}</div>
    </> : <section className="instrutora-filtros" aria-label="Período do extrato">
      <div className="instrutora-filtros-principais">
        <label className="instrutora-competencia">Competência do fechamento{mesDoFechamento}</label>
        {cicloEmAndamento}
      </div>
      <details>
        <summary>Período de {fmtDate(periodo.de)} a {fmtDate(periodo.ate)}</summary>
        {seletor}
      </details>
    </section>}
    {mensagem}
    {erro && <p className="op-message" role="alert">{erro} <button className="btn btn-outline" onClick={recarregar}>Tentar novamente</button></p>}
    {carregando && !data && <p role="status">Carregando aulas…</p>}
    {data && admin && <div className="op-columns">
      <section className="op-panel">
        <h2>Registrar aula dada</h2>
        {!data.instrutoras.length && <p>Cadastre uma conta com o perfil Instrutora em Usuários e acessos.</p>}
        <form className="op-form" onSubmit={salvar}>
          <label className="op-wide">Horário da agenda<select name="slotId" required defaultValue=""><option value="" disabled>Selecionar horário</option>
            {data.turmas.map(slot => <option key={slot.id} value={slot.id}>{fmtDate(slot.date)} · {slot.time} · {slot.unit} · {slot._count.bookings} presenças</option>)}
          </select></label>
          <label>Quem deu a aula<select name="instrutoraId" required defaultValue=""><option value="" disabled>Selecionar instrutora</option>
            {data.instrutoras.map(pessoa => <option key={pessoa.id} value={pessoa.id}>{pessoa.nome || pessoa.username}</option>)}
          </select></label>
          <Valor label="Valor combinado pela aula (R$)" />
          <Campo label="Observação" name="anotacao" maxLength={250} />
          <button className="btn" disabled={busy || !data.turmas.length || !data.instrutoras.length}>Registrar aula</button>
        </form>
      </section>
      <section className="op-panel">
        <h2>Fechamento por instrutora</h2>
        {turmasSemRegistro.length > 0 && <div className="op-detail" aria-label="Turmas pendentes no fechamento">
          <h3>Turmas de {fmtDate(cicloSelecionado.ate)} sem registro</h3>
          <p>Confira se estas turmas aconteceram antes de fechar.</p>
          <ul className="op-list">{turmasSemRegistro.map(turma => <li className="op-row" key={turma.id}>
            <div><strong>{turma.time} · {turma.unit}</strong><br /><small>{turma.prof || "Instrutora a confirmar"}</small></div>
            <small>{turma.horarioIniciado ? `${turma._count.bookings} presença(s)` : "Na agenda"}</small>
          </li>)}</ul>
        </div>}
        {pendentes.size > 0 ? <form className="op-form" onSubmit={fechar}>
          <label>Instrutora<select name="instrutoraId" required defaultValue=""><option value="" disabled>Selecionar instrutora</option>
            {[...pendentes].map(([id, item]) => <option key={id} value={id}>{item.nome} · {item.quantidade} aula(s) · {moeda(item.centavos)}</option>)}
          </select></label>
          <p className="op-wide">Fechamento em {fmtDate(cicloSelecionado.ate)}. Pagamento em {fmtDate(competencia + "-10")}.</p>
          <button className="btn" disabled={busy || !podeFechar}>Gerar conta a pagar</button>
          {!podeFechar && <p className="op-wide">Selecione um ciclo completo e aguarde o dia do fechamento.</p>}
        </form> : <p>Nenhuma aula pendente de fechamento no recorte.</p>}
        <div><button className="btn btn-outline" onClick={() => go("gestao-financeira", { aba: "pagar" })}>Abrir contas a pagar</button></div>
      </section>
    </div>}
    {data && admin && <RevisoesRecebimento revisoes={revisoes} onConcluir={concluirRevisao} busy={busy} />}
    {data && admin && <section className="op-panel">
      <h2>Relatório de aulas dadas</h2>
      {(data.fechamentos || []).filter(f => f.pagamentos?.length && aulas.some(a => a.lancamentoId === f.id)).map(f =>
        <div className="op-detail" key={f.id}><strong>{f.instrutora} · Pagamentos do fechamento</strong><Comprovantes fechamento={f} /></div>
      )}
      <div className="op-form" role="group" aria-label="Filtros do relatório de aulas">
        <label>Instrutora<select aria-label="Instrutora" value={instrutora} onChange={event => setInstrutora(event.target.value)}><option value="">Todas as instrutoras</option>{[...listaInstrutoras].map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
        <label>Unidade<select aria-label="Unidade" value={unidadeSelecionada} onChange={event => setUnidade(event.target.value)}><option value="">Todas as unidades</option>{unidades.map(item => <option key={item}>{item}</option>)}</select></label>
      </div>
      <div className="op-metrics">
        <div><span>Aulas registradas</span><strong>{aulas.length}</strong></div>
        <div><span>Valor no período</span><strong>{moeda(aulas.reduce((sum, aula) => sum + aula.centavos, 0))}</strong></div>
        <div><span>Valor a conferir</span><strong>{moeda(aulas.filter(aula => !aula.lancamentoId).reduce((sum, aula) => sum + aula.centavos, 0))}</strong></div>
        <div><span>Valor pago</span><strong>{moeda(aulas.filter(aula => aula.situacao === "Pago").reduce((sum, aula) => sum + aula.centavos, 0))}</strong></div>
      </div>
      {!aulas.length && <p>Nenhuma aula registrada nesse recorte.</p>}
      <ul className="op-list">{aulas.map(aula => <li key={aula.id} className="op-row">
        <div><strong>{aula.instrutora}</strong><br /><small>{[fmtDate(aula.dia), aula.hora, aula.unidade, aula.situacao].join(" · ")}</small></div>
        <strong>{moeda(aula.centavos)}</strong>
        {aula.vencimento && <small className="op-extra">Vencimento {fmtDate(aula.vencimento)}{aula.ultimaBaixa ? ` · Última baixa ${fmtDate(aula.ultimaBaixa)}` : ""}</small>}
        {aula.anotacao && <p className="op-extra">{aula.anotacao}</p>}
        {admin && !aula.lancamentoId && <div className="op-extra"><button disabled={busy} className="btn btn-outline" onClick={() => corrigir(aula)}>Corrigir registro</button></div>}
      </li>)}</ul>
      {aulas.length > 0 && <ExportarAulas aulas={aulas} />}
    </section>}
    {data && !admin && <ExtratoInstrutora aulas={aulas} fechamentos={data.fechamentos || []} />}
    {data && !admin && <RevisoesRecebimento revisoes={revisoes} onPedir={cicloSelecionado.de <= hoje && !revisoes.some(item => !item.concluidaEm) ? pedirRevisao : null} busy={busy} />}
  </div>;
}

function RevisoesRecebimento({ revisoes, onPedir, onConcluir, busy }) {
  return <section className={onConcluir ? "op-panel" : "instrutora-extrato"} aria-labelledby="revisoes-recebimento">
    <div className="op-actions">
      <h2 id="revisoes-recebimento">Revisões de recebimentos</h2>
      {onPedir && <button type="button" className="btn btn-outline" onClick={onPedir} disabled={busy}>Pedir revisão</button>}
    </div>
    {!revisoes.length && <p>{onConcluir ? "Nenhum pedido aberto ou concluído nesta competência." : "Nenhum pedido nesta competência."}</p>}
    <ul className="op-list">{revisoes.map(item => <li className="op-row" key={item.id}>
      <div><strong>{onConcluir && `${item.instrutora} · `}{compLabel(item.competencia)}</strong></div>
      <small>{item.concluidaEm ? "Concluída" : "Em análise"}</small>
      <p className="op-extra">{item.pedido}</p>
      {item.resposta && <p className="op-extra"><b>Resposta da administração</b><br />{item.resposta}</p>}
      {onConcluir && !item.concluidaEm && <div className="op-extra"><button type="button" className="btn btn-outline" disabled={busy} onClick={() => onConcluir(item)}>Responder e concluir</button></div>}
    </li>)}</ul>
  </section>;
}

function ExportarAulas({ aulas }) {
  return <div><button className="btn btn-outline" onClick={() => exportarOperacao("aulas-ministradas", ["Instrutora", "Data", "Hora", "Unidade", "Valor (R$)", "Situação"], aulas.map(aula => [aula.instrutora, aula.dia, aula.hora, aula.unidade, aula.centavos / 100, aula.situacao]))}>Exportar relatório</button></div>;
}

function EstadoRecebimento({ estado }) {
  return <span className="instrutora-estado" data-estado={estado}>{estado}</span>;
}

function ExtratoInstrutora({ aulas, fechamentos }) {
  const total = aulas.reduce((soma, aula) => soma + aula.centavos, 0);
  const aConferir = aulas.reduce((soma, aula) => soma + (aula.lancamentoId ? 0 : aula.centavos), 0);
  return <>
    {fechamentos.length > 0 && <section className="instrutora-recebimentos" aria-labelledby="instrutora-fechamentos">
      <h2 id="instrutora-fechamentos">Pagamentos por fechamento</h2>
      <ul className="instrutora-fechamentos">{fechamentos.map(fechamento => <li key={fechamento.id}>
        <h3>Vencimento em {fmtDate(fechamento.vencimento)}</h3>
        <EstadoRecebimento estado={fechamento.situacao} />
        <dl className="instrutora-resumo">
          <div><dt>Pago</dt><dd>{moeda(fechamento.liquidado)}</dd></div>
          <div><dt>A receber</dt><dd>{moeda(fechamento.centavos - fechamento.liquidado)}</dd></div>
        </dl>
        {fechamento.ultimaBaixa && <small>Última baixa em {fmtDate(fechamento.ultimaBaixa)}</small>}
        <Comprovantes fechamento={fechamento} />
      </li>)}</ul>
    </section>}
    <section className="instrutora-extrato" aria-labelledby="instrutora-extrato">
      <h2 id="instrutora-extrato">Minhas aulas dadas</h2>
      <dl className="instrutora-resumo">
        <div><dt>Aulas registradas</dt><dd>{aulas.length}</dd></div>
        <div><dt>Valor das aulas</dt><dd>{moeda(total)}</dd></div>
        <div><dt>A conferir</dt><dd>{moeda(aConferir)}</dd></div>
      </dl>
      {!aulas.length && <p>Nenhuma aula registrada nesse período.</p>}
      {aulas.length > 0 && <>
        <ul className="op-list">{aulas.map(aula => <li key={aula.id} className="op-row">
          <div><strong>{fmtDate(aula.dia)} · {aula.hora}</strong><br /><small>{aula.unidade}</small></div>
          <strong>{moeda(aula.centavos)}</strong>
          <div className="op-extra"><EstadoRecebimento estado={aula.situacao} /></div>
          {aula.anotacao && <p className="op-extra">{aula.anotacao}</p>}
        </li>)}</ul>
        <ExportarAulas aulas={aulas} />
      </>}
    </section>
  </>;
}
