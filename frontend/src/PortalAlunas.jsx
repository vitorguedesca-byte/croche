import { WaIcon } from "./icons.jsx";
import PwaControls from "./PwaControls.jsx";
import { MeusDados } from "./MeusDados.jsx";
import { PesquisaAluna } from "./Satisfacao.jsx";
import { Chaves } from "./Chaves.jsx";
import { AvatarPerfil, EditarFotoPerfil } from "./FotoPerfil.jsx";
import { faixaHorario, fmtDate, fmtDateLong, money } from "./helpers.js";
import "./portal-alunas.css";

export const SECOES_ALUNAS = [
  { id: "inicio", titulo: "Início" },
  { id: "agenda", titulo: "Agenda" },
  { id: "mensalidade", titulo: "Mensalidade", icone: "carteira" },
  { id: "perfil", titulo: "Perfil" },
];

export function secaoDoEndereco() {
  const fragmento = window.location.hash.slice(1);
  return SECOES_ALUNAS.some(secao => secao.id === fragmento) ? fragmento : "inicio";
}

export function ProximaAulaInicio({ booking, duracao, dias, onAgenda, onPagar }) {
  const aguardando = booking?.status === "aguardando" && booking.value > 0;
  return <section className="portal-painel alunas-proxima">
    <div className="alunas-proxima-info">
      <h2>{booking ? "Próxima aula" : "Aulas"}</h2>
      {booking ? <>
        <p className="alunas-proxima-data">{fmtDateLong(booking.date)}</p>
        <p>{faixaHorario(booking.time, duracao)}{booking.unit && <> · {booking.unit}</>}</p>
      </> : <p>Você ainda não tem aulas agendadas.</p>}
    </div>
    {booking && <span className={`alunas-proxima-status${aguardando ? " alunas-proxima-pendente" : ""}`}>
      {aguardando ? "Aguardando Pix" : dias <= 0 ? "Hoje" : dias === 1 ? "Amanhã" : `Em ${dias} dias`}
    </span>}
    <div className="alunas-proxima-acoes">
      {aguardando && <button type="button" className="btn" onClick={onPagar}>Pagar reserva</button>}
      <button type="button" className={`btn${aguardando ? " sec" : ""}`} onClick={onAgenda}>Ver agenda</button>
    </div>
  </section>;
}

export function MensalidadeInicio({ invoice, onAbrir }) {
  return <button className="alunas-aviso" type="button" onClick={onAbrir}>
    <span>
      <strong>Mensalidade próxima do vencimento</strong>
      <span>Vencimento em {fmtDate(invoice.dueDate)} · {money(invoice.encargos?.total ?? invoice.amountCents / 100)}</span>
    </span>
    <span className="alunas-seta" aria-hidden="true">›</span>
  </button>;
}

// Mensalidade vencida suspende os benefícios (backend/src/inadimplencia.js).
export function AvisoInadimplente({ onAbrir }) {
  return <section className="op-panel op-beneficio" role="status">
    <h2>Benefícios suspensos</h2>
    <p>Há mensalidade em atraso. Até o pagamento, ficam suspensos a reposição, a marcação de novas aulas, a aula extra, a aula de presente, o convite, os códigos de promoção e o cartão de benefícios.</p>
    <p>As aulas que já estão na sua agenda continuam marcadas, e tudo volta assim que o pagamento for confirmado.</p>
    {onAbrir && <div><button type="button" className="btn" onClick={onAbrir}>Ver mensalidade</button></div>}
  </section>;
}

export function PerfilAluna({ cliente, portalKey, foto, urlFoto, onEditarFoto, suporteHref, onAtualizar, onDadosSalvos, onSair, onTrocarUnidade, atualizando }) {
  const plano = cliente.plan === "mensalista"
    ? (cliente.mensalistaTipo === "escala" ? "Mensalista por escala" : "Mensalista de horário fixo")
    : "Aulas avulsas";
  return <>
    <section className="portal-painel alunas-perfil">
      <div className="perfil-identidade-linha">
        <AvatarPerfil nome={cliente.name} foto={foto} grande />
        <div>
          <h2>{cliente.name}</h2>
          <p>{[cliente.unit, plano].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <p>Sua foto aparece aqui e na agenda das instrutoras.</p>
      <EditarFotoPerfil url={urlFoto} foto={foto} onMudou={onEditarFoto} />
    </section>
    <MeusDados cliente={cliente} portalKey={portalKey} onSalvo={onDadosSalvos} />
    <PesquisaAluna portalKey={portalKey} />
    <Chaves portalKey={portalKey} />
    <section className="portal-painel alunas-perfil-acoes" aria-labelledby="aluna-preferencias">
      <h2 id="aluna-preferencias">Aplicativo e avisos</h2>
      <PwaControls scope="/portal" portalKey={portalKey} />
    </section>
    <section className="portal-painel alunas-perfil-acoes" aria-labelledby="aluna-atendimento">
      <h2 id="aluna-atendimento">Atendimento e conta</h2>
      <a className="btn sec" href={suporteHref} target="_blank" rel="noreferrer"><WaIcon size={20} /> Falar com a escola</a>
      <button type="button" className="btn sec" onClick={onAtualizar} disabled={atualizando}>{atualizando ? "Atualizando…" : "Atualizar portal"}</button>
      {onTrocarUnidade && <button className="btn sec" onClick={onTrocarUnidade}>Trocar unidade</button>}
      <button type="button" className="btn ghost" onClick={onSair}>Sair da conta</button>
    </section>
  </>;
}
