import { Fragment } from "react";
import { ExportarAlunosLeadsExcel } from "./ExportarAlunosLeadsExcel.jsx";

const ICONES_ACOES = {
  preview: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  download: "M12 3v12m-4-4 4 4 4-4M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4",
  logout: "M10 17l5-5-5-5m5 5H3m11-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5",
};

function RotuloAcao({ icone, formato, children }) {
  return <>
    <svg className="side-action-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONES_ACOES[icone]} />
    </svg>
    <span className="side-action-label">{children}</span>
    {formato && <span className="side-action-format">{formato}</span>}
  </>;
}

export default function AdminMenu({ raiz, aberto, telas, selecionada, navegar, verComoAluno, exportarAlunos, exportarMarcacoes, sair }) {
  const grupos = new Map();
  for (const tela of telas) {
    if (!grupos.has(tela.grupo)) grupos.set(tela.grupo, []);
    grupos.get(tela.grupo).push(tela);
  }

  return <aside ref={raiz} id="navegacao-painel" className={aberto ? "sidebar open" : "sidebar"}>
    <div className="brand">
      <img src="/logo-1.PNG" alt="Fios que Curam" />
      <div><b>Fios que Curam</b><span>Gestão · Fios que Curam</span></div>
    </div>
    <nav aria-label="Seções do painel">
      {[...grupos].map(([titulo, itens]) => <Fragment key={titulo}>
        <div className="nav-sep">{titulo}</div>
        {itens.map(item => <button key={item.view} type="button" className={selecionada === item.view ? "nav-item active" : "nav-item"}
          aria-current={selecionada === item.view ? "page" : undefined} onClick={() => navegar(item.view)}>
          <span className="ic" aria-hidden="true">{item.ic}</span> {item.label}
        </button>)}
      </Fragment>)}
    </nav>
    <div className="spacer" />
    <div className="side-foot">
      {verComoAluno && <button type="button" className="side-action side-action-preview" onClick={verComoAluno}>
        <RotuloAcao icone="preview">Ver como aluno</RotuloAcao>
      </button>}
      {exportarAlunos && <section aria-labelledby="side-exports-title">
        <h2 id="side-exports-title" className="side-exports-title">Exportações</h2>
        <div className="side-exports">
          <ExportarAlunosLeadsExcel className="side-action" title="Baixar planilha Excel (.xlsx) com alunos ativos, ex-alunos e leads"
            preparingLabel={<RotuloAcao icone="download" formato="Excel">Gerando…</RotuloAcao>}
            downloadLabel={<RotuloAcao icone="download" formato="Excel">Baixar planilha</RotuloAcao>}>
            <RotuloAcao icone="download" formato="Excel">Alunos e leads</RotuloAcao>
          </ExportarAlunosLeadsExcel>
          {exportarMarcacoes && <button type="button" className="side-action" onClick={exportarMarcacoes}>
            <RotuloAcao icone="download" formato="CSV">Marcações</RotuloAcao>
          </button>}
        </div>
      </section>}
      <button type="button" className="side-action side-action-logout" onClick={sair}>
        <RotuloAcao icone="logout">Sair da conta</RotuloAcao>
      </button>
    </div>
  </aside>;
}
