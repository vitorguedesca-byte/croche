import { canAccess, getSession } from "./api.js";
export const VIEW_MODULE = {
  dashboard: "dashboard", agenda: "agenda", marcacoes: "agenda", clientes: "alunos", aniversariantes: "alunos", madrinhas: "alunos",
  funil: "funil", disparo: "whatsapp", financeiro: "financeiro", mensalistas: "financeiro", recebimentos: "financeiro", "gestao-financeira": "financeiro",
  "rel-vendas": "relatorios", "rel-vagas": "relatorios", "rel-presentes": "relatorios", "rel-campanhas": "relatorios", "rel-contatos": "relatorios", "rel-termos": "alunos", campanhas: "campanhas", convites: "campanhas",
  depoimentos: "depoimentos", config: "configuracoes",
};
export function canView(view) {
  const role = getSession()?.role;
  if (view === "perfil") return !!role;
  if (view === "aulas-ministradas") return role === "admin" || role === "instrutora";
  if (["beneficios", "config"].includes(view)) return role === "admin";
  if (role === "instrutora") return view === "agenda";
  if (view === "central-relatorios") return ["gestao-financeira", "aulas-ministradas", "rel-vendas", "rel-vagas", "rel-presentes", "rel-campanhas", "rel-contatos", "rel-termos"].some(canView);
  if (view === "rel-contatos") return canAccess("relatorios") || canAccess("alunos") || canAccess("funil");
  return view === "acessos" ? role === "admin" : canAccess(VIEW_MODULE[view]);
}
export const canEditView = view => {
  if (["acessos", "aulas-ministradas", "beneficios", "config"].includes(view)) return getSession()?.role === "admin";
  return canAccess(VIEW_MODULE[view], 2);
};
