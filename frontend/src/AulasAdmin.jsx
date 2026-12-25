import { useState } from "react";
import { api } from "./api.js";
import { fmtDate, hhmm, todayISO } from "./helpers.js";
import { AvatarPerfil, useFotoPerfil } from "./FotoPerfil.jsx";
import { Campo, Valor, campos, centavos, moeda, useOperacao } from "./operacao.jsx";
import { confirmModal } from "./toast.jsx";
import "./aulas-admin.css";

const root = "/api/aulas-ministradas";
const POR_VEZ = 8;
const soma = aulas => aulas.reduce((total, aula) => total + aula.centavos, 0);
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const nomeDe = pessoa => pessoa.nome || pessoa.username;
const reais = valor => (valor / 100).toFixed(2).replace(".", ",");

/* Junta o período por instrutora. Quem saiu da escola continua aparecendo
   enquanto tiver aula no período. */
export function resumirInstrutoras(instrutoras, aulas, fechamentos) {
  const pessoas = new Map(instrutoras.map(i => [i.id, { id: i.id, nome: nomeDe(i), valorAula: i.valorAulaCentavos, temFoto: i.temFoto, ativa: true, aulas: [] }]));
  for (const aula of aulas) {
    if (!pessoas.has(aula.instrutoraId)) pessoas.set(aula.instrutoraId, { id: aula.instrutoraId, nome: aula.instrutora, ativa: false, aulas: [] });
    pessoas.get(aula.instrutoraId).aulas.push(aula);
  }
  return [...pessoas.values()].map(pessoa => {
    const abertas = pessoa.aulas.filter(aula => !aula.lancamentoId);
    const contas = fechamentos.filter(f => f.instrutoraId === pessoa.id);
    return { ...pessoa, total: soma(pessoa.aulas), abertas: abertas.length, emAberto: soma(abertas), semValor: abertas.filter(aula => !aula.centavos).length,
      pago: contas.reduce((t, f) => t + f.liquidado, 0), aPagar: contas.reduce((t, f) => t + f.centavos - f.liquidado, 0) };
  });
}

export function PainelAulas({ data, periodo, cicloCompleto, competencia, recarregar, go }) {
  const hoje = todayISO();
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const pessoas = resumirInstrutoras(data.instrutoras, data.aulas, data.fechamentos);
  const encerrado = cicloCompleto && hoje > periodo.ate;
  const revisoesAbertas = data.revisoes.filter(r => !r.concluidaEm);
  const vencidas = data.fechamentos.filter(f => f.liquidado < f.centavos && f.vencimento < hoje);
  const semValor = pessoas.filter(p => p.ativa && !p.valorAula);
  const aulasSemValor = data.aulas.filter(aula => !aula.centavos && !aula.lancamentoId);
  const aFechar = encerrado ? pessoas.filter(p => p.abertas) : [];

  const fechar = async pessoa => {
    const avisos = data.semInstrutora.length ? ` Ainda há ${plural(data.semInstrutora.length, "turma", "turmas")} sem instrutora neste período.` : "";
    if (!(await confirmModal({ title: `Fechar o ciclo de ${pessoa.nome}`, confirmLabel: "Fechar ciclo",
      message: `${plural(pessoa.abertas, "aula", "aulas")}, ${moeda(pessoa.emAberto)}. A conta a pagar vence em ${fmtDate(competencia + "-10")} e a instrutora recebe o aviso.${avisos}` }))) return;
    executar(null, () => api.operacao("POST", `${root}/fechamentos`, { instrutoraId: pessoa.id, competencia }), `Ciclo de ${pessoa.nome} fechado em Contas a pagar.`);
  };

  const pendencias = [
    data.semInstrutora.length && { texto: `${plural(data.semInstrutora.length, "turma aconteceu", "turmas aconteceram")} sem instrutora registrada`, alvo: "#aulas-sem-instrutora" },
    semValor.length && { texto: `Defina o valor por aula de ${semValor.map(p => p.nome).join(", ")}`, alvo: "#aulas-instrutoras" },
    aulasSemValor.length && { texto: `${plural(aulasSemValor.length, "aula está", "aulas estão")} sem valor e não entra${aulasSemValor.length === 1 ? "" : "m"} no fechamento`, alvo: "#aulas-instrutoras" },
    aFechar.length && { texto: `Ciclo encerrado e ainda aberto: ${aFechar.map(p => p.nome).join(", ")}`, alvo: "#aulas-instrutoras" },
    revisoesAbertas.length && { texto: `${plural(revisoesAbertas.length, "pedido de revisão espera", "pedidos de revisão esperam")} a sua resposta`, alvo: "#revisoes-recebimento" },
    vencidas.length && { texto: `${plural(vencidas.length, "fechamento vencido", "fechamentos vencidos")} sem pagamento completo: ${moeda(vencidas.reduce((t, f) => t + f.centavos - f.liquidado, 0))}`, contas: true },
  ].filter(Boolean);

  return <>
    <div className="op-metrics aulas-metricas">
      <div><span>Aulas registradas</span><strong>{data.aulas.length}</strong><small>{data.aulas.filter(a => a.origem === "ponto").length} pelo ponto da instrutora</small></div>
      <div><span>Valor no período</span><strong>{moeda(soma(data.aulas))}</strong></div>
      <div><span>Ainda não fechado</span><strong>{moeda(pessoas.reduce((t, p) => t + p.emAberto, 0))}</strong></div>
      <div><span>Fechado a pagar</span><strong>{moeda(pessoas.reduce((t, p) => t + p.aPagar, 0))}</strong></div>
      <div><span>Pago</span><strong>{moeda(pessoas.reduce((t, p) => t + p.pago, 0))}</strong></div>
    </div>

    <section className="op-panel" aria-labelledby="aulas-pendencias">
      <h2 id="aulas-pendencias">Pendências</h2>
      {pendencias.length ? <ul className="aulas-pendencias">{pendencias.map(item => <li key={item.texto}>
        <span>{item.texto}</span>
        {item.contas ? <button type="button" className="btn btn-outline" onClick={() => go("gestao-financeira", { aba: "pagar" })}>Abrir contas a pagar</button>
          : <button type="button" className="btn btn-outline" onClick={() => document.querySelector(item.alvo)?.scrollIntoView({ block: "start" })}>Resolver</button>}
      </li>)}</ul> : <p>Tudo em dia neste período.</p>}
    </section>

    <section className="op-panel" aria-labelledby="aulas-instrutoras">
      <h2 id="aulas-instrutoras">Instrutoras</h2>
      <p className="op-muted">O ponto usa o valor por aula definido aqui. Mudar o valor não altera as aulas que já têm valor.</p>
      {mensagem}
      {!pessoas.length && <p>Cadastre uma conta com o perfil Instrutora em Usuários e acessos.</p>}
      <ul className="op-list">{pessoas.map(pessoa => <LinhaInstrutora key={pessoa.id} pessoa={pessoa} recarregar={recarregar}
        onFechar={encerrado && pessoa.abertas && !pessoa.semValor ? () => fechar(pessoa) : null} busy={busy} />)}</ul>
      <p className="op-muted">{encerrado ? `Ciclo encerrado em ${fmtDate(periodo.ate)}. Pagamento em ${fmtDate(competencia + "-10")}.`
        : cicloCompleto ? `Este ciclo fecha sozinho no dia ${fmtDate(competencia + "-10")}, e cada instrutora recebe o aviso no app.`
          : "Para fechar, escolha uma competência completa, do dia 10 ao dia 9."}</p>
    </section>

    <section className="op-panel" aria-labelledby="aulas-sem-instrutora">
      <h2 id="aulas-sem-instrutora">Turmas sem instrutora</h2>
      <p className="op-muted">Turmas com alunas que já passaram do prazo do ponto. Só a administração consegue registrar.</p>
      <TurmasSemInstrutora turmas={data.semInstrutora} instrutoras={data.instrutoras} recarregar={recarregar} />
      <RegistrarOutra turmas={data.turmas.filter(t => !data.semInstrutora.some(s => s.id === t.id))} instrutoras={data.instrutoras} recarregar={recarregar} />
    </section>
  </>;
}

function LinhaInstrutora({ pessoa, recarregar, onFechar, busy }) {
  const { foto } = useFotoPerfil(pessoa.temFoto ? `/api/admin/users/${pessoa.id}/foto` : null);
  const valor = useOperacao(recarregar);
  const salvar = event => {
    const dados = campos(event);
    valor.executar(event, () => api.operacao("PUT", `${root}/valores/${pessoa.id}`, { centavos: centavos(dados.valor) }),
      r => r.atualizadas ? `Valor salvo e aplicado em ${plural(r.atualizadas, "aula que esperava", "aulas que esperavam")} valor.` : "Valor salvo.");
  };
  return <li className="aulas-instrutora">
    <div className="aulas-instrutora-nome"><AvatarPerfil nome={pessoa.nome} foto={foto} />
      <div><strong>{pessoa.nome}</strong><small>{pessoa.ativa ? plural(pessoa.aulas.length, "aula", "aulas") + " no período" : "Conta inativa"}</small></div></div>
    <dl>
      <div><dt>Total</dt><dd>{moeda(pessoa.total)}</dd></div>
      <div><dt>Não fechado</dt><dd>{moeda(pessoa.emAberto)}</dd></div>
      <div><dt>A pagar</dt><dd>{moeda(pessoa.aPagar)}</dd></div>
      <div><dt>Pago</dt><dd>{moeda(pessoa.pago)}</dd></div>
    </dl>
    <div className="aulas-instrutora-acoes">
      {pessoa.ativa && <form onSubmit={salvar}>
        <label htmlFor={"valor-" + pessoa.id}>Valor por aula (R$)</label>
        <input id={"valor-" + pessoa.id} key={pessoa.valorAula || 0} name="valor" inputMode="decimal" required placeholder="0,00" defaultValue={pessoa.valorAula ? reais(pessoa.valorAula) : ""} />
        <button className="btn btn-outline" disabled={valor.busy}>Salvar</button>
      </form>}
      {onFechar && <button type="button" className="btn" disabled={busy} onClick={onFechar}>Fechar ciclo</button>}
    </div>
    {valor.mensagem}
  </li>;
}

const opcoes = instrutoras => <><option value="" disabled>Selecionar instrutora</option>{instrutoras.map(p => <option key={p.id} value={p.id}>{nomeDe(p)}{p.valorAulaCentavos ? ` · ${moeda(p.valorAulaCentavos)}` : ""}</option>)}</>;
const registrar = dados => api.operacao("POST", root, { slotId: dados.slotId, instrutoraId: dados.instrutoraId, anotacao: dados.anotacao, ...(dados.valor?.trim() ? { centavos: centavos(dados.valor) } : {}) });
const registrada = aula => aula.noFechamento ? "Aula registrada e somada ao fechamento que já existia." : "Aula registrada.";

function TurmasSemInstrutora({ turmas, instrutoras, recarregar }) {
  const [quantas, mostrar] = useState(POR_VEZ);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  if (!turmas.length) return <>{mensagem}<p>Nenhuma turma sem instrutora neste período.</p></>;
  return <>
    {mensagem}
    <ul className="op-list">{turmas.slice(0, quantas).map(turma => <li className="aulas-turma" key={turma.id}>
      <div><strong>{fmtDate(turma.date)} · {hhmm(turma.time)} · {turma.unit}</strong>
        <small>{plural(turma.alunas, "aluna", "alunas")}, {plural(turma.presencas, "presença", "presenças")}{turma.prof ? ` · na agenda: ${turma.prof}` : ""}</small></div>
      <form onSubmit={event => { const dados = campos(event); executar(event, () => registrar({ ...dados, slotId: turma.id }), registrada); }}>
        <select name="instrutoraId" aria-label={`Quem deu a aula de ${fmtDate(turma.date)} às ${hhmm(turma.time)} em ${turma.unit}`} required defaultValue="">{opcoes(instrutoras)}</select>
        <button className="btn btn-outline" disabled={busy || !instrutoras.length}>Registrar</button>
      </form>
    </li>)}</ul>
    {turmas.length > quantas && <div><button type="button" className="btn btn-outline" onClick={() => mostrar(turmas.length)}>Mostrar todas as {turmas.length}</button></div>}
  </>;
}

function RegistrarOutra({ turmas, instrutoras, recarregar }) {
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const salvar = async event => {
    const form = event.currentTarget, dados = campos(event);
    if (await executar(event, () => registrar(dados), registrada)) form.reset();
  };
  return <details>
    <summary>Registrar outra aula ou usar um valor diferente</summary>
    <p className="op-muted">Para turma sem alunas marcadas, aula com duas instrutoras ou valor combinado à parte.</p>
    <form className="op-form" onSubmit={salvar}>
      <label className="op-wide">Horário da agenda<select name="slotId" required defaultValue=""><option value="" disabled>Selecionar horário</option>
        {turmas.map(t => <option key={t.id} value={t.id}>{fmtDate(t.date)} · {hhmm(t.time)} · {t.unit} · {plural(t.alunas, "aluna", "alunas")}{t.registrada ? " · já registrada" : ""}</option>)}
      </select></label>
      <label>Quem deu a aula<select name="instrutoraId" required defaultValue="">{opcoes(instrutoras)}</select></label>
      <Valor label="Valor desta aula (vazio usa o padrão)" required={false} />
      <Campo label="Observação" name="anotacao" maxLength={250} />
      <button className="btn" disabled={busy || !turmas.length || !instrutoras.length}>Registrar aula</button>
    </form>
    {mensagem}
  </details>;
}

export function AvisosInstrutoras({ avisos }) {
  return <section className="op-panel" aria-labelledby="aulas-avisos">
    <h2 id="aulas-avisos">Avisos enviados às instrutoras</h2>
    {!avisos.length && <p>Os fechamentos, pagamentos e respostas de revisão aparecem aqui quando forem enviados.</p>}
    <ul className="op-list">{avisos.map(aviso => <li className="op-row" key={aviso.id}>
      <div><strong>{aviso.instrutora}</strong><br />{aviso.mensagem}</div>
      <small>{new Date(aviso.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {aviso.lidoEm ? "Lido" : "Não lido"}</small>
    </li>)}</ul>
  </section>;
}
