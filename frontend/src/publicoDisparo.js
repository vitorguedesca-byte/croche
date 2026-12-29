/* Quem o disparo deixa de fora sozinho: a lead dada como perdida no funil.
   Vale para a que não tem ficha e para a que tem ficha mas nunca virou aluna.
   Aluna e ex-aluna continuam no público mesmo com uma lead perdida no nome
   delas ("já é aluna em outra unidade" é um motivo de perda).
   Para escrever às perdidas é preciso pedir: etapa "Perdida" nos filtros. */
export const leadPerdida = (x) =>
  !!x.perdida && (x.tipo === "lead" || x.aba === "novato" || x.aba === "lead");

export const foraDoDisparo = (x, etapaEscolhida) => etapaEscolhida !== "perdida" && leadPerdida(x);
