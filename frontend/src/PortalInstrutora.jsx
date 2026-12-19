import { useEffect, useRef, useState } from "react";
import { Chaves } from "./Chaves.jsx";
import AgendaInstrutora from "./AgendaInstrutora.jsx";
import { Rendimentos } from "./RotinasPortal.jsx";
import AulasMinistradas from "./AulasMinistradas.jsx";
import CabecalhoPortal from "./CabecalhoPortal.jsx";
import NavegacaoPortal from "./NavegacaoPortal.jsx";
import PwaControls, { ConviteInstalacao } from "./PwaControls.jsx";
import { AvatarPerfil, EditarFotoPerfil, enderecoFotoEquipe, useFotoPerfil } from "./FotoPerfil.jsx";
import "./portal-instrutora.css";

const secoes = [
  { id: "agenda", titulo: "Agenda", descricao: "Horários e turmas por unidade" },
  { id: "recebimentos", titulo: "Recebimentos", descricao: "Acompanhe suas aulas e pagamentos", icone: "carteira" },
  { id: "perfil", titulo: "Perfil" },
];

function secaoAtual() {
  const [hash] = window.location.hash.split("?");
  return secoes.find(item => `#${item.id}` === hash)?.id || "agenda";
}

export default function PortalInstrutora({ nome, onSair }) {
  const [secao, setSecao] = useState(secaoAtual);
  const [saindo, setSaindo] = useState(false);
  const { foto, recarregarFoto } = useFotoPerfil(enderecoFotoEquipe);
  const titulo = useRef(null);
  const atual = secoes.find(item => item.id === secao);
  const focarTitulo = () => requestAnimationFrame(() => {
    titulo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  useEffect(() => {
    const sincronizar = () => { setSecao(secaoAtual()); focarTitulo(); };
    const abrirRecebimentos = event => {
      if (event.data?.type !== "fqc-refresh" || event.data.aba !== "recebimentos") return;
      const hash = event.data.competencia ? `#recebimentos?competencia=${encodeURIComponent(event.data.competencia)}` : "#recebimentos";
      if (window.location.hash !== hash) window.history.pushState(null, "", hash);
      sincronizar();
    };
    window.addEventListener("hashchange", sincronizar);
    navigator.serviceWorker?.addEventListener("message", abrirRecebimentos);
    return () => {
      window.removeEventListener("hashchange", sincronizar);
      navigator.serviceWorker?.removeEventListener("message", abrirRecebimentos);
    };
  }, []);

  const navegar = (destino) => {
    if (secao !== destino) window.history.pushState(null, "", `#${destino}`);
    setSecao(destino);
    focarTitulo();
  };

  return (
    <div className="portal-pwa portal-instrutora">
      <div className="portal-conteudo">
        <CabecalhoPortal identidade="Portal da instrutora" icone="/pwa/equipe-192.png" titulo={atual.titulo}
          tituloId="titulo-instrutora" tituloRef={titulo} descricao={atual.descricao} nome={nome} foto={foto} onPerfil={() => navegar("perfil")} />
        <main aria-labelledby="titulo-instrutora">
          <div className="instrutora-agenda" hidden={secao !== "agenda"}>
            <ConviteInstalacao scope="/admin" visivel={secao === "agenda"} />
            <AgendaInstrutora />
          </div>
          <div hidden={secao !== "recebimentos"}><AulasMinistradas ativo={secao === "recebimentos"} />{secao === "recebimentos" && <Rendimentos />}</div>
          <div className="instrutora-perfil" hidden={secao !== "perfil"}>
            <section className="portal-painel instrutora-identidade">
              <div className="perfil-identidade-linha">
                <AvatarPerfil nome={nome} foto={foto} grande />
                <div><h2>{nome || "Minha conta"}</h2><p>Instrutora</p></div>
              </div>
              <EditarFotoPerfil url={enderecoFotoEquipe} foto={foto} onMudou={recarregarFoto} />
            </section>
            <Chaves />
            <section className="portal-painel instrutora-preferencias">
              <h2>Aplicativo e notificações</h2>
              <p>Ative os avisos para receber atualizações da agenda, do fechamento e dos pagamentos neste aparelho.</p>
              <PwaControls scope="/admin" />
            </section>
            <button type="button" className="btn ghost" disabled={saindo} onClick={() => { setSaindo(true); onSair(); }}>Sair da conta</button>
          </div>
        </main>
      </div>
      <NavegacaoPortal titulo="Navegação da instrutora" secoes={secoes} secaoAtual={secao} onNavegar={navegar} />
    </div>
  );
}
