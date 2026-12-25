import { useState } from "react";
import { Chamada } from "./RotinasPortal.jsx";
import { AlunaNaAgenda } from "./PerfilAlunaNaAgenda.jsx";
import { PontoDaTurma, pontoAberto, usePonto } from "./PontoInstrutora.jsx";
import { Agenda } from "./views.jsx";
import { TurmaView } from "./modals.jsx";
import { useStore } from "./store.jsx";
import { useModal } from "./ui.jsx";
import { addDays, capitalize, faixaHorario, feriadoDe, fmtDateLong, hhmm, slotBookingsAll, slotCapacity, todayISO, weekdayShort, weekStart } from "./helpers.js";

const seletorMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

export default function AgendaInstrutora() {
  const { data } = useStore();
  const { open } = useModal();
  const hoje = todayISO();
  const ponto = usePonto();
  const proximo = data.slots.filter(slot => slot.date >= hoje && !slot.bloqueada && !feriadoDe(data, slot.date, slot.unit))
    .map(slot => slot.date).sort()[0];
  const [dia, setDia] = useState(proximo || hoje);
  const [unidade, setUnidade] = useState("Todas");
  const [calendario, setCalendario] = useState(false);
  const semana = weekStart(dia);
  const datas = Array.from({ length: 7 }, (_, i) => addDays(semana, i));
  const naUnidade = data.slots.filter(slot => unidade === "Todas" || slot.unit === unidade);
  const turmas = naUnidade.filter(slot => slot.date === dia).sort((a, b) => a.time.localeCompare(b.time));
  const duracao = data.meta.duracaoAulaMin;
  const irTurma = slot => open(<TurmaView slotId={slot.id} />);
  const feriado = feriadoDe(data, dia, unidade);
  const abertos = data.slots.filter(slot => pontoAberto(slot, ponto) && !slot.bloqueada && !feriadoDe(data, slot.date, slot.unit)
    && slotBookingsAll(data, slot.id).some(reserva => reserva.status !== "cancelada"));
  const irAoPonto = slot => {
    setCalendario(false); setUnidade("Todas"); setDia(hoje);
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("turma-" + slot.id)?.scrollIntoView({ block: "center" })));
  };

  return <>
    {abertos.length > 0 && <section className="portal-painel instrutora-ponto-aberto" aria-label="Ponto aberto agora">
      <strong>Ponto aberto agora</strong>
      <div>{abertos.map(slot => <button key={slot.id} type="button" className="btn sec" onClick={() => irAoPonto(slot)}>{hhmm(slot.time)} · {slot.unit}</button>)}</div>
    </section>}
    <div className="instrutora-modo-agenda">
      <button type="button" aria-pressed={!calendario} onClick={() => setCalendario(false)}>Turmas por dia</button>
      <button type="button" aria-pressed={calendario} onClick={() => setCalendario(true)}>Calendário completo</button>
    </div>
    {calendario ? <Agenda somenteLeitura compacta /> : <>
      <section className="instrutora-semana" aria-label="Escolher dia da agenda">
        <div className="instrutora-semana-topo">
          <button type="button" aria-label="Semana anterior" onClick={() => setDia(addDays(dia, -7))}>‹</button>
          <strong>{capitalize(seletorMes.format(new Date(dia + "T12:00")))}</strong>
          <button type="button" aria-label="Próxima semana" onClick={() => setDia(addDays(dia, 7))}>›</button>
        </div>
        <div className="instrutora-semana-dias">
          {datas.map(data => <button type="button" key={data} aria-label={fmtDateLong(data)}
            aria-current={data === hoje ? "date" : undefined} aria-pressed={data === dia} onClick={() => setDia(data)}>
            <span>{weekdayShort(data)}</span>
            <strong>{Number(data.slice(8))}</strong>
            <span className="instrutora-dia-turmas" aria-hidden="true">{naUnidade.some(slot => slot.date === data) ? "●" : " "}</span>
          </button>)}
        </div>
      </section>
      <section className="instrutora-turmas" aria-labelledby="instrutora-dia">
        <div className="instrutora-turmas-topo">
          <h2 id="instrutora-dia">{dia === hoje ? "Turmas de hoje" : capitalize(fmtDateLong(dia))}</h2>
          <div>
            {dia !== hoje && <button className="btn ghost" type="button" onClick={() => setDia(hoje)}>Hoje</button>}
            <label><span>Unidade</span><select value={unidade} onChange={event => setUnidade(event.target.value)}>
              <option>Todas</option>{data.meta.units.map(item => <option key={item}>{item}</option>)}
            </select></label>
          </div>
        </div>
        {feriado && <p className="portal-painel instrutora-sem-turma">{feriado} · Unidade fechada</p>}
        {turmas.length === 0 && !feriado && <div className="portal-painel instrutora-sem-turma">
          <p>Nenhum horário cadastrado neste dia.</p>
          {proximo && dia !== proximo && <button className="btn sec" type="button" onClick={() => { setUnidade("Todas"); setDia(proximo); }}>Ver próximo horário</button>}
        </div>}
        {turmas.map(slot => {
          const reservas = slotBookingsAll(data, slot.id);
          const ocupadas = reservas.filter(reserva => reserva.status !== "cancelada").length;
          return <article className="portal-painel instrutora-turma" id={"turma-" + slot.id} key={slot.id}>
            <header>
              <div><h3>{faixaHorario(hhmm(slot.time), duracao)}</h3><p>{slot.unit}</p></div>
              <span>{slot.bloqueada ? "Horário fechado" : `${ocupadas}/${slotCapacity(slot)} ocupadas`}</span>
            </header>
            {!slot.bloqueada && !feriadoDe(data, slot.date, slot.unit) && <PontoDaTurma slot={slot} alunas={ocupadas} ponto={ponto} />}
            {reservas.length > 0 ? <ul className="instrutora-lista-alunas">
              {reservas.map(reserva => <li key={reserva.id}><AlunaNaAgenda reserva={reserva} duracao={duracao} />
                {!slot.bloqueada && !feriadoDe(data, slot.date, slot.unit) && <Chamada reserva={reserva} />}</li>)}
            </ul> : <p className="instrutora-turma-vazia">Sem alunas neste horário.</p>}
            <button type="button" className="btn sec" onClick={() => irTurma(slot)}>Ver turma</button>
          </article>;
        })}
      </section>
    </>}
  </>;
}
