import { useState } from "react";
import { api } from "./api.js";
import { confirmModal } from "./toast.jsx";
import { centavos, moeda, useDadosOperacao, useOperacao, Valor } from "./operacao.jsx";

function Indicador({ titulo, realizado, alvo, teto }) {
  const falta = alvo - realizado;
  const percentual = alvo ? Math.round(realizado * 100 / alvo) + "%" : "";
  const aviso = teto ? falta < 0 ? "Limite excedido em " + moeda(-falta) : "Disponível até o limite · " + moeda(falta)
    : falta > 0 ? "Faltam " + moeda(falta) : "Meta atingida";
  return <section className={teto && falta < 0 ? "meta-excedida" : ""}>
    <h4>{titulo}</h4>
    <strong>{moeda(realizado)} de {moeda(alvo)}</strong>
    <progress aria-label={titulo} max={alvo || 1} value={Math.min(realizado, alvo || 1)} />
    <p>{percentual && percentual + " · "}{aviso}</p>
  </section>;
}

export default function MetasMensais({ mes, resumo }) {
  const [edicao, editar] = useState(false);
  const url = "/api/admin/metas/" + mes;
  const { data, erro, recarregar, carregando } = useDadosOperacao(url);
  const { busy, mensagem, executar } = useOperacao(recarregar);
  const meta = data?.meta;
  const valor = cents => cents == null ? "" : (cents / 100).toFixed(2).replace(".", ",");
  async function salvar(event) {
    const dados = new FormData(event.currentTarget);
    if (await executar(event, () => api.operacao("PUT", url, {
      faturamento: centavos(dados.get("faturamento")),
      despesas: dados.get("despesas").trim() ? centavos(dados.get("despesas")) : null,
    }), "Metas salvas.")) editar(false);
  }
  async function remover() {
    if (!await confirmModal({ title: "Remover metas deste mês?", message: "Os lançamentos e pagamentos serão mantidos.", confirmLabel: "Remover" })) return;
    if (await executar(null, () => api.operacao("DELETE", url), "Metas removidas.")) editar(false);
  }
  return <section className="metas-mensais">
    <div className="mes-cabecalho"><h3>Metas do mês</h3>
      {!edicao && !carregando && !erro && <button type="button" className="btn sec" onClick={() => editar(true)}>{meta ? "Editar metas" : "Definir metas"}</button>}
    </div>
    {mensagem}
    {erro && <p role="alert">{erro} <button onClick={recarregar}>Atualizar</button></p>}
    {meta && !resumo && <p>Meta de {moeda(meta.faturamento)}{meta.despesas != null ? " · Limite de despesas de " + moeda(meta.despesas) : ""}</p>}
    {meta && resumo && <div className="metas-painel">
      <Indicador titulo="Faturamento recebido" realizado={resumo.faturamento} alvo={meta.faturamento} />
      {meta.despesas != null && <Indicador titulo="Limite de despesas" realizado={resumo.despesas} alvo={meta.despesas} teto />}
    </div>}
    {edicao && <form className="op-form" onSubmit={salvar}>
      <Valor name="faturamento" label="Meta de faturamento (R$)" defaultValue={valor(meta?.faturamento)} />
      <Valor name="despesas" label="Limite de despesas (R$) · opcional" required={false} defaultValue={valor(meta?.despesas)} />
      <div className="op-wide op-actions">
        <button className="btn" disabled={busy}>Salvar metas</button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => editar(false)}>Cancelar</button>
        {meta && <button className="btn ghost" type="button" disabled={busy} onClick={remover}>Remover metas</button>}
      </div>
    </form>}
  </section>;
}
