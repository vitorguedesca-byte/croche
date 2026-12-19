import { Evolucao } from "./RotinasPortal.jsx";
import { getSession } from "./api.js";
import { AvatarPerfil, useFotoPerfil } from "./FotoPerfil.jsx";
import { faixaHorario, fmtDateLong } from "./helpers.js";
import { Modal, useModal } from "./ui.jsx";

const fotoDaReserva = id => `/api/agenda/alunas/${id}/foto`;
const presencaDaAula = reserva => reserva.attendance === "presente" ? "Presente" : reserva.attendance === "falta" ? "Faltou" : "";

export function AlunaNaAgenda({ reserva, duracao, onVoltar, mostrarPresenca = true, marcas = [] }) {
  const { open } = useModal();
  const { foto } = useFotoPerfil(fotoDaReserva(reserva.id));
  const estado = reserva.status === "cancelada" ? "Cancelada" : presencaDaAula(reserva);
  return <button className="instrutora-aluna-link" type="button" aria-label={`Abrir perfil de ${reserva.clientName}`}
    onClick={() => open(<PerfilAlunaNaAgenda reserva={reserva} duracao={duracao} onVoltar={onVoltar} />)}>
    <AvatarPerfil nome={reserva.clientName} foto={foto} />
    <span>
      {marcas.map(marca => <span key={marca.k} className="tv-marca" title={marca.label}>{marca.ic}</span>)}
      <strong>{reserva.clientName}</strong>
      {mostrarPresenca && estado && <small>{estado}</small>}
    </span>
    <span className="instrutora-aluna-seta" aria-hidden="true">›</span>
  </button>;
}

function PerfilAlunaNaAgenda({ reserva, duracao, onVoltar }) {
  const { foto } = useFotoPerfil(fotoDaReserva(reserva.id));
  const { close } = useModal();
  const estados = { confirmada: "Agendada", aguardando: "Aguardando confirmação", concluida: "Concluída", cancelada: "Cancelada" };
  const situacao = reserva.status === "cancelada" ? estados.cancelada : presencaDaAula(reserva) || estados[reserva.status];
  return <Modal title="Perfil da aluna" footer={<button className="btn sec" type="button" onClick={onVoltar || close}>{onVoltar ? "Voltar à turma" : "Voltar à agenda"}</button>}>
    <div className="instrutora-perfil-aluna">
      <div className="perfil-identidade-linha">
        <AvatarPerfil nome={reserva.clientName} foto={foto} grande />
        <h4>{reserva.clientName}</h4>
      </div>
      <dl>
        <div><dt>Unidade</dt><dd>{reserva.unit}</dd></div>
        <div><dt>Aula</dt><dd>{fmtDateLong(reserva.date)} · {faixaHorario(reserva.time, duracao)}</dd></div>
        {situacao && <div><dt>Situação</dt><dd>{situacao}</dd></div>}
      </dl>
      {reserva.status !== "cancelada" && ["admin","instrutora"].includes(getSession()?.role) && <Evolucao key={reserva.id} bookingId={reserva.id} />}
    </div>
  </Modal>;
}
