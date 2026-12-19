import { useState } from "react";
import { api } from "./api.js";
import { useDadosOperacao, useOperacao } from "./operacao.jsx";

const notas = [1, 2, 3, 4, 5];

export function PesquisaAluna({ portalKey }) {
  const url = "/api/portal/" + encodeURIComponent(portalKey) + "/satisfacao";
  const { data, erro, recarregar, carregando } = useDadosOperacao(url);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const [editando, abrir] = useState(false);
  const resposta = data?.resposta;
  async function salvar(e) {
    const form = new FormData(e.currentTarget);
    const body = { mes: data.mes, nota: form.get("nota"), comentario: form.get("comentario") };
    if (await executar(e, () => api.operacao("PUT", url, body), "Obrigada por compartilhar sua opinião!")) abrir(false);
  }
  return <section className="portal-painel pesquisa-aluna">
    <h2>Como foram suas aulas?</h2>
    {mensagem}
    {erro && <p role="alert">{erro} <button onClick={recarregar}>Atualizar pesquisa</button></p>}
    {data && <>
      <p>Pesquisa de {data.mes.split("-").reverse().join("/")}. A escola recebe sua nota, comentário e unidade. A resposta fica vinculada à sua matrícula.</p>
      {resposta && !editando ? <>
        <strong>Sua avaliação · {resposta.nota} de 5</strong>
        {resposta.comentario && <p>{resposta.comentario}</p>}
        <button type="button" className="btn sec" onClick={() => abrir(true)}>Editar avaliação</button>
      </> : <form key={data.mes} onSubmit={salvar}>
        <fieldset disabled={busy || carregando}>
          <legend>Escolha uma nota</legend>
          <div className="pesquisa-notas">{notas.map(n => <label key={n}>
            <input type="radio" name="nota" value={n} required defaultChecked={n === resposta?.nota} /><span>{n}</span>
          </label>)}</div>
          <div className="pesquisa-escala"><small>Muito insatisfeita</small><small>Muito satisfeita</small></div>
          <label>Comentário opcional<textarea name="comentario" maxLength={500} defaultValue={resposta?.comentario} placeholder="O que podemos melhorar?" /></label>
          <div className="op-actions"><button className="btn">{resposta ? "Salvar avaliação" : "Enviar avaliação"}</button>
            {editando && <button type="button" className="btn ghost" onClick={() => abrir(false)}>Cancelar</button>}</div>
        </fieldset>
      </form>}
    </>}
  </section>;
}

export function ResultadoPesquisa({ mes }) {
  const { data, erro, recarregar, carregando } = useDadosOperacao("/api/admin/satisfacao?mes=" + mes);
  const [unidade, filtrar] = useState("");
  const [limite, ampliar] = useState(5);
  const todos = data?.respostas || [];
  const respostas = todos.filter(r => !unidade || r.unidade === unidade);
  const media = respostas.reduce((soma, r) => soma + r.nota, 0) / respostas.length;
  const comentarios = respostas.filter(r => r.comentario);
  return <section className="pesquisa-admin">
    <div className="mes-cabecalho">
      <h3>Satisfação das alunas</h3>
      <label>Unidade<select value={unidade} onChange={e => filtrar(e.target.value)}>
        <option value="">Todas</option>
        {[...new Set(todos.map(r => r.unidade).filter(Boolean))].map(u => <option key={u}>{u}</option>)}
      </select></label>
    </div>
    {erro ? <p role="alert">{erro} <button onClick={recarregar}>Atualizar</button></p> : carregando ? <p>Consultando pesquisa…</p> : !respostas.length ? <p>Nenhuma avaliação neste período.</p> : <>
      <strong>{media.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 5 · {respostas.length} {respostas.length === 1 ? "resposta" : "respostas"}</strong>
      <div className="pesquisa-grafico">{[...notas].reverse().map(n => {
        const total = respostas.filter(r => r.nota === n).length;
        return <div key={n}><span>Nota {n}</span><progress aria-label={"Nota " + n} value={total} max={respostas.length} /><b>{total}</b></div>;
      })}</div>
      {comentarios.slice(0, limite).map(r => <article key={r.id}><small>{r.nota}/5 · {r.unidade || "Sem unidade"}</small><p>{r.comentario}</p></article>)}
      {comentarios.length > limite && <button className="btn sec" onClick={() => ampliar(limite + 5)}>Ver mais comentários</button>}
    </>}
  </section>;
}
