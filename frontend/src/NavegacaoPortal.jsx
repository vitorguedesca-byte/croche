import "./navegacao-portal.css";

export const iconesPortal = {
  inicio: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  agenda: "M7 3v4m10-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm3 8h2m4 0h2m-8 4h2",
  carteira: "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a3 3 0 0 1 3-3l11-2v4m3 4h-5a2 2 0 0 0 0 4h5m-5-2h.01",
  perfil: "M12 11a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5zm-7 9v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2",
};

export default function NavegacaoPortal({ titulo, secoes, secaoAtual, onNavegar }) {
  return (
    <nav className="portal-nav" aria-label={titulo}>
      <div className="portal-nav-lista">
        {secoes.map(({ id, titulo, icone }) => (
          <a key={id} href={`#${id}`} aria-current={secaoAtual === id ? "page" : undefined} onClick={event => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onNavegar(id);
          }}>
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={iconesPortal[icone || id]} /></svg>
            <span>{titulo}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
