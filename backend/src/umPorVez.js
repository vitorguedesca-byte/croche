/* Uma operação por vez para cada chave, na memória do processo (o backend roda
   em uma instância só). Quem chega durante a primeira espera ela terminar e
   então relê o banco. Não chame de dentro da própria chave: esperaria a si mesma. */
const filas = new Map();

export async function umPorVez(chave, fn) {
  const anterior = filas.get(chave);
  let liberar;
  const minha = new Promise(ok => { liberar = ok; });
  filas.set(chave, minha);
  await anterior;
  try { return await fn(); } finally {
    liberar();
    if (filas.get(chave) === minha) filas.delete(chave);
  }
}
