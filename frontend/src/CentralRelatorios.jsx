import { getSession } from "./api.js";
import RelatorioMensal from "./RelatorioMensal.jsx";
import { canView } from "./access.js";

const grupos = [
  { titulo: "Financeiro", itens: [
    { tela: "gestao-financeira", relatorio: "comparativo", titulo: "Comparativo mensal, semanal e diário", descricao: "Valores e percentuais contra o período anterior, com gráfico e previsão." },
    { tela: "gestao-financeira", relatorio: "previsao", titulo: "Previsão de 90 dias", descricao: "Saldo de hoje mais o que já existe para receber e pagar." },
    { tela: "gestao-financeira", relatorio: "auditoria", titulo: "Auditoria financeira", descricao: "Consulte quem registrou pagamentos, recebimentos ou estornos." },
    { tela: "gestao-financeira", relatorio: "caixa", titulo: "Fluxo de caixa", descricao: "Entradas, saídas, projeção e movimentação diária." },
    { tela: "gestao-financeira", relatorio: "vencimentos", titulo: "Vencimentos", descricao: "Valores a pagar e a receber por faixa de prazo." },
    { tela: "gestao-financeira", relatorio: "unidades", titulo: "Indicadores por unidade", descricao: "Receita, ocupação e custo das aulas." },
    { tela: "gestao-financeira", relatorio: "conferencia", titulo: "Conciliação por conta", descricao: "Extratos conciliados e pendências de conferência." },
    { tela: "rel-vendas", titulo: "Vendas", descricao: "Recebimentos por unidade, modalidade e período." },
    { tela: "aulas-ministradas", titulo: "Aulas ministradas", descricao: "Aulas, valores e fechamento por instrutora." },
  ] },
  { titulo: "Agenda", itens: [
    { tela: "rel-vagas", titulo: "Vagas e ocupação", descricao: "Capacidade disponível e ocupada nas turmas." },
    { tela: "rel-presentes", titulo: "Aulas de presente", descricao: "Acompanhe as aulas oferecidas e usadas." },
  ] },
  { titulo: "Relacionamento", itens: [
    { tela: "rel-contatos", titulo: "Alunos e leads", descricao: "Consulte os contatos por etapa e exporte em Excel." },
    { tela: "rel-termos", titulo: "Aceite dos termos", descricao: "Quem já confirmou os Termos de Uso e quem ainda falta." },
    { tela: "rel-campanhas", titulo: "Campanhas", descricao: "Uso dos códigos e resultados por campanha." },
  ] },
];

export default function CentralRelatorios({ go }) {
  return <div className="admin-reports">
    {getSession()?.role === "admin" && <RelatorioMensal />}
    {grupos.map(grupo => {
      const disponiveis = grupo.itens.filter(item => canView(item.tela));
      if (!disponiveis.length) return null;
      return <section key={grupo.titulo} className="admin-report-group">
        <h2>{grupo.titulo}</h2>
        <ul className="admin-report-grid">{disponiveis.map(item => <li key={item.relatorio || item.tela}>
          <button type="button" onClick={() => go(item.tela, item.relatorio ? { relatorio: item.relatorio } : {})}>
            <span><strong>{item.titulo}</strong><small>{item.descricao}</small></span><span aria-hidden="true">→</span>
          </button>
        </li>)}</ul>
      </section>;
    })}
  </div>;
}
