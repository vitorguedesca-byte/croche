import { useState } from "react";
import { api } from "./api.js";
import { fmtDate, waLink } from "./helpers.js";
import { useStore } from "./store.jsx";
import { confirmModal } from "./toast.jsx";
import { WaIcon } from "./icons.jsx";
import { Campo, Valor, campos, centavos, exportarOperacao, moeda, useDadosOperacao, useOperacao } from "./operacao.jsx";
import "./convites.css";

const linkDoConvite = codigo => `${window.location.origin}/agendar?cupom=${encodeURIComponent(codigo)}`;
const diaCompleto = iso => `${fmtDate(iso)}/${iso.slice(0, 4)}`;
const reais = valor => (valor / 100).toFixed(2).replace(".", ",");
const mensagemDoConvite = ({ codigo, valorExperimental, fim }) => [
  "Oi! Faço aulas de crochê na Fios que Curam e quero convidar você para uma aula experimental.",
  valorExperimental ? `Com o meu código, a aula sai por ${moeda(Math.round(valorExperimental * 100))}.` : "Com o meu código, a aula é por conta da escola.",
  `Código: ${codigo}`,
  `Marque por aqui: ${linkDoConvite(codigo)}`,
  fim && `O código pode ser usado até ${diaCompleto(fim)}.`,
].filter(Boolean).join("\n");

/* ---------- Portal da aluna: o convite dela ---------- */
export function ConviteAluna({ portalKey }) {
  const { data } = useDadosOperacao(`/api/portal/${encodeURIComponent(portalKey)}/convite`);
  const [aviso, setAviso] = useState("");
  if (!data?.ativo) return null;
  const { codigo, restantes, convidadas, descontoCents, fim } = data;
  const mensagem = mensagemDoConvite(data);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(linkDoConvite(codigo)); setAviso("Link copiado."); }
    catch { setAviso(`Não consegui copiar. O código é ${codigo}.`); }
  };
  return <section className="portal-painel convite-aluna" aria-labelledby="convite-titulo">
    <h2 id="convite-titulo">Convide uma pessoa</h2>
    {restantes > 0 ? <>
      <p>Quem você convidar faz uma aula experimental {data.valorExperimental ? `por ${moeda(Math.round(data.valorExperimental * 100))}` : "sem pagar"}. Se a pessoa se matricular, você ganha <strong>{moeda(descontoCents)} de desconto</strong> na mensalidade.</p>
      <p className="convite-codigo"><span>Seu código</span><strong>{codigo}</strong></p>
      <div className="convite-acoes">
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noreferrer"><WaIcon /> Enviar pelo WhatsApp</a>
        <button type="button" className="btn sec" onClick={copiar}>Copiar link</button>
      </div>
      <small>{restantes === 1 ? "Vale para 1 pessoa" : `Vale para ${restantes} pessoas`} que ainda não foi aluna da escola.{fim && ` O código pode ser usado até ${diaCompleto(fim)}, e a aula pode ser marcada para depois.`}</small>
      {aviso && <p role="status">{aviso}</p>}
    </> : <p>Você já usou o seu convite. A escola agradece a indicação.</p>}
    {!!convidadas.length && <ul className="convite-lista">
      {convidadas.map(c => <li key={c.id}><strong>{c.nome}</strong><span>{c.texto}</span></li>)}
    </ul>}
  </section>;
}

/* ---------- Painel: configurar, entregar códigos e ver quem veio ---------- */
function Configuracao({ programa, somenteLeitura, recarregar }) {
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const salvar = async (event, ativo) => {
    event.preventDefault();
    const form = event.currentTarget.form || event.currentTarget;
    if (!form.reportValidity()) return;
    const f = Object.fromEntries(new FormData(form));
    if (ativo && !programa.ativo && !(await confirmModal({ title: "Ligar os convites", confirmLabel: "Ligar convites",
      message: "O convite aparece no portal de todas as mensalistas ativas, e os códigos passam a valer no site e no WhatsApp." }))) return;
    executar(null, () => api.operacao("PUT", "/api/convites/programa", {
      ativo, fim: f.fim || null, descontoCents: centavos(f.desconto), experimentalCents: centavos(f.experimental), convitesPorAluna: Number(f.limite),
    }), ativo === programa.ativo ? "Configuração salva." : ativo ? "Convites ligados." : "Convites desligados. Os códigos já enviados param de valer.");
  };
  return <section className="op-panel">
    <h2>Como o convite funciona</h2>
    <p>Cada mensalista ativa tem um código próprio. A pessoa convidada marca uma aula experimental com ele. Quando ela se matricula e paga a primeira mensalidade, o desconto entra sozinho na próxima mensalidade em aberto de quem convidou.</p>
    <p role="status"><strong>{programa.ativo ? programa.situacao.codigo === "ativa" ? "Convites ligados" : `Convites ligados, mas sem valer hoje: ${programa.situacao.texto}` : "Convites desligados"}</strong></p>
    <form className="op-form" onSubmit={event => salvar(event, programa.ativo)} key={JSON.stringify(programa)}>
      <Valor label="Desconto de quem convidou (R$)" name="desconto" defaultValue={reais(programa.descontoCents)} disabled={somenteLeitura} />
      <Valor label="Preço da aula experimental (R$)" name="experimental" defaultValue={reais(Math.round(programa.valorExperimental * 100))} disabled={somenteLeitura} />
      <Campo label="Convites por aluna" name="limite" type="number" min="1" max="20" required defaultValue={programa.convitesPorAluna} disabled={somenteLeitura} />
      <Campo label="Usar o código até" name="fim" type="date" defaultValue={programa.fim || ""} disabled={somenteLeitura} />
      <p className="op-wide op-muted">A data limita o dia de usar o código. A aula pode ser marcada para depois. Sem data, o convite não termina.</p>
      {!somenteLeitura && <div className="op-actions op-wide">
        {programa.ativo ? <>
          <button className="btn" disabled={busy}>Salvar</button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={event => salvar(event, false)}>Desligar convites</button>
        </> : <>
          <button type="button" className="btn" disabled={busy} onClick={event => salvar(event, true)}>Ligar convites</button>
          <button className="btn btn-outline" disabled={busy}>Salvar sem ligar</button>
        </>}
      </div>}
    </form>
    {mensagem}
  </section>;
}

function CodigoDaAluna({ programa, somenteLeitura, recarregar }) {
  const { data } = useStore();
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const [gerado, setGerado] = useState(null);
  const alunas = data.clients.filter(c => c.status === "ativo" && c.plan === "mensalista" && c.matriculaStatus !== "pendente").sort((a, b) => a.name.localeCompare(b.name));
  const rotulo = c => `${c.name} (${c.unit || "sem unidade"}) nº ${c.id}`;
  if (somenteLeitura) return null;
  const buscar = event => {
    const texto = campos(event).aluna;
    executar(event, async () => {
      const aluna = alunas.find(c => rotulo(c) === texto);
      if (!aluna) throw new Error("Escolha a aluna na lista.");
      const r = await api.operacao("POST", "/api/convites/codigo", { clientId: aluna.id });
      setGerado({ ...r, phone: aluna.phone });
    });
  };
  const texto = gerado && `Oi, ${gerado.nome.split(" ")[0]}! Este é o seu convite para uma aula experimental. Encaminhe para quem você quer convidar:\n\n${mensagemDoConvite({ ...programa, codigo: gerado.codigo })}`;
  return <section className="op-panel">
    <h2>Código de uma aluna</h2>
    <p>No portal, cada aluna já vê o próprio código. Use aqui para quem não usa o portal.</p>
    <form className="op-form" onSubmit={buscar}>
      <Campo label="Aluna" name="aluna" list="convite-alunas" required autoComplete="off" placeholder="Digite o nome" />
      <datalist id="convite-alunas">{alunas.map(c => <option key={c.id} value={rotulo(c)} />)}</datalist>
      <div className="op-actions"><button className="btn" disabled={busy}>Ver código</button></div>
    </form>
    {mensagem}
    {gerado && <div className="convite-gerado" role="status">
      <p className="convite-codigo"><span>{gerado.nome}</span><strong>{gerado.codigo}</strong></p>
      {gerado.phone && <a className="btn btn-outline" href={waLink(gerado.phone, texto)} target="_blank" rel="noreferrer"><WaIcon /> Enviar para a aluna</a>}
      {!programa.ativo && <p className="op-muted">O código só vale depois que os convites forem ligados.</p>}
    </div>}
  </section>;
}

export default function Convites({ somenteLeitura }) {
  const { data, erro, carregando, recarregar } = useDadosOperacao("/api/convites");
  const { busy, executar, mensagem } = useOperacao(recarregar);
  if (erro) return <div className="op-page"><p role="alert">{erro}</p><button type="button" className="btn" onClick={recarregar}>Tentar novamente</button></div>;
  if (!data) return <p role="status">{carregando ? "Carregando os convites…" : ""}</p>;
  const { programa, convites } = data;
  const valendo = convites.filter(c => ["reservado", "confirmado"].includes(c.status));
  const matriculadas = valendo.filter(c => c.etapa === "matriculada");
  const liberar = async c => {
    if (!(await confirmModal({ title: "Liberar o convite", confirmLabel: "Liberar convite",
      message: `O convite usado por ${c.nome} volta para ${c.convidadaPor}, que pode convidar outra pessoa. A aula de ${c.nome} não é desmarcada.` }))) return;
    executar(null, () => api.operacao("POST", `/api/vouchers/usos/${c.id}/cancelar`), "Convite liberado.");
  };
  return <div className="op-page">
    <Configuracao programa={programa} somenteLeitura={somenteLeitura} recarregar={recarregar} />
    <CodigoDaAluna programa={programa} somenteLeitura={somenteLeitura} recarregar={recarregar} />
    <section className="op-panel">
      <h2>Quem veio por convite</h2>
      <div className="op-metrics">
        <div><span>Convites usados</span><strong>{valendo.length}</strong></div>
        <div><span>Matrículas</span><strong>{matriculadas.length}</strong></div>
        <div><span>Descontos dados</span><strong>{moeda(convites.reduce((t, c) => t + (c.descontoCents || 0), 0))}</strong></div>
      </div>
      {mensagem}
      {convites.length ? <>
        <ul className="op-list">
          {convites.map(c => <li className="op-row" key={c.id}>
            <span><strong>{c.nome}</strong><br /><small>Convite de {c.convidadaPor}{c.unidade && ` · ${c.unidade}`}</small></span>
            {!somenteLeitura && c.status === "confirmado" && !c.descontoCents && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => liberar(c)}>Liberar convite</button>}
            <span className="op-extra">{c.texto}</span>
          </li>)}
        </ul>
        <div className="op-actions"><button type="button" className="btn btn-outline" onClick={() => exportarOperacao("convites-de-alunas", ["Convidada", "Quem convidou", "Unidade", "Andamento", "Desconto"],
          convites.map(c => [c.nome, c.convidadaPor, c.unidade || "", c.texto, c.descontoCents ? reais(c.descontoCents) : ""]))}>Exportar planilha</button></div>
      </> : <p>Ninguém usou um convite ainda.</p>}
    </section>
  </div>;
}
