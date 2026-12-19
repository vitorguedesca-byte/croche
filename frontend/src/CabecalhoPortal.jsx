import { SinoAvisos, useAvisos } from "./Avisos.jsx";
import { AtalhoPerfil } from "./FotoPerfil.jsx";
import "./portal-pwa.css";

export default function CabecalhoPortal({ identidade, icone, titulo, tituloId, tituloRef, descricao, nome, foto, onPerfil, portalKey }) {
  const avisos = useAvisos(portalKey);
  const parabens = avisos.itens.find(i => i.evento === "aniversario:" + avisos.hoje);
  return <header className="portal-cabecalho">
    <div className="portal-barra">
      <div className="portal-marca">
        <img src={icone} alt="" width="36" height="36" />
        <div><strong>Fios que Curam</strong><span>{identidade}</span></div>
      </div>
      <SinoAvisos avisos={avisos} />
      <AtalhoPerfil nome={nome} foto={foto} onAbrir={onPerfil} />
    </div>
    <h1 id={tituloId} ref={tituloRef} tabIndex={-1}>{titulo}</h1>
    {descricao && <p>{descricao}</p>}
    {parabens && <p className="avisos-festa">{parabens.mensagem}</p>}
  </header>;
}
