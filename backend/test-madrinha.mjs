// Teste da madrinha de turma (backend/src/madrinha.js) com um banco de mentira.
// O que importa: 1 presente por mês por madrinha, nem mais (rodadas repetidas,
// duas ao mesmo tempo) nem menos (mês novo); ficha que não pode receber fica
// pendente e é atendida quando puder; madrinha encerrada não recebe.
import { criarMadrinhas, MADRINHA_DADO_POR } from "./src/madrinha.js";
import { validadePresente, situacaoPresente } from "./src/regrasAula.js";

let falhas = 0;
const ok = (cond, nome) => { console.log(`${cond ? "  ok" : "FALHA"}  ${nome}`); if (!cond) falhas++; };

function bancoFalso() {
  const t = { client: [], madrinha: [], madrinhaEnvio: [], aulaPresente: [], booking: [] };
  let seq = 1;
  const where = (row, w = {}) => Object.entries(w).every(([k, v]) => {
    if (k === "envios") return !t.madrinhaEnvio.some((e) => e.madrinhaId === row.id && e.competencia === v.none.competencia);
    if (v && typeof v === "object" && "in" in v) return v.in.includes(row[k]);
    return row[k] === v;
  });
  const tabela = (nome, { unico } = {}) => ({
    findUnique: async ({ where: w }) => {
      if (w.clientId_competencia) return t[nome].find((r) => r.clientId === w.clientId_competencia.clientId && r.competencia === w.clientId_competencia.competencia) || null;
      return t[nome].find((r) => where(r, w)) || null;
    },
    findMany: async ({ where: w, include } = {}) => t[nome].filter((r) => where(r, w)).map((r) => include ? {
      ...r,
      client: t.client.find((c) => c.id === r.clientId),
      envios: t.madrinhaEnvio.filter((e) => e.madrinhaId === r.id).sort((a, b) => b.competencia.localeCompare(a.competencia)),
    } : r),
    create: async ({ data }) => {
      if (unico && t[nome].some((r) => unico(r, data))) throw Object.assign(new Error("dup"), { code: "P2002" });
      const r = { id: seq++, createdAt: new Date("2026-12-01T12:00:00Z"), status: "disponivel", ...data };
      t[nome].push(r);
      return r;
    },
    update: async ({ where: w, data }) => Object.assign(t[nome].find((r) => r.id === w.id), data),
  });
  const db = {
    t,
    client: tabela("client"),
    madrinha: tabela("madrinha"),
    madrinhaEnvio: tabela("madrinhaEnvio", { unico: (r, d) => r.clientId === d.clientId && r.competencia === d.competencia }),
    aulaPresente: tabela("aulaPresente"),
    booking: tabela("booking"),
  };
  // transação de mentira: se a função falhar, desfaz só as linhas que ELA criou
  db.$transaction = async (fn) => {
    const criadas = [];
    const tx = Object.fromEntries(Object.keys(t).map((k) => [k, {
      ...db[k],
      create: async (a) => { const r = await db[k].create(a); criadas.push([k, r]); return r; },
    }]));
    try { return await fn(tx); } catch (e) {
      for (const [k, r] of criadas) t[k].splice(t[k].indexOf(r), 1);
      throw e;
    }
  };
  return db;
}

const db = bancoFalso();
const notas = [];
let HOJE = "2026-11-30";
const silencio = { log() {}, warn() {} };
const { presentearMadrinha, rodadaMadrinhas, resumoMadrinhas } = criarMadrinhas({
  prisma: db,
  todayISO: () => HOJE,
  motivoNaoPresentear: (c) => !c ? "Aluna não encontrada." : c.status === "cancelado" ? "cancelada" : c.portalFechado ? "portal fechado" : "",
  validadePresente,
  anotarNaFicha: async (id, linha) => notas.push({ id, linha }),
  fmtDiaBR: (d) => d.split("-").reverse().join("/"),
  resumoPresente: (p, hoje) => ({ id: p.id, situacao: situacaoPresente(p, hoje), expiresOn: p.expiresOn }),
  log: silencio,
});

const ana = await db.client.create({ data: { name: "Ana", status: "ativo" } });
const bia = await db.client.create({ data: { name: "Bia", status: "ativo", portalFechado: true } });
const cris = await db.client.create({ data: { name: "Cris", status: "ativo" } });
const mAna = await db.madrinha.create({ data: { clientId: ana.id, ativa: true, turma: "Terça 14h", desde: HOJE } });
const mBia = await db.madrinha.create({ data: { clientId: bia.id, ativa: true, desde: HOJE } });
const mCris = await db.madrinha.create({ data: { clientId: cris.id, ativa: false, desde: "2026-10-01" } });
const presentesDe = (id) => db.t.aulaPresente.filter((p) => p.clientId === id);

console.log("\n— ao virar madrinha —");
const r1 = await presentearMadrinha(mAna);
ok(r1.ok && !r1.jaTinha, "Ana ganha o presente do mês na hora");
ok(presentesDe(ana.id).length === 1, "1 AulaPresente criada");
const p1 = presentesDe(ana.id)[0];
ok(p1.dadoPor === MADRINHA_DADO_POR && /novembro\/2026/.test(p1.motivo) && /Terça 14h/.test(p1.motivo), "presente diz que é de madrinha, do mês e da turma");
ok(p1.expiresOn === validadePresente("2026-11-30"), "validade é a de todo presente");
ok(db.t.madrinhaEnvio[0].presenteId === p1.id, "envio aponta para o presente");
ok(notas.some((n) => n.id === ana.id && /madrinha/.test(n.linha)), "anotado na ficha");

console.log("\n— mesmo mês, de novo —");
const r2 = await presentearMadrinha(mAna);
ok(r2.ok && r2.jaTinha, "segunda tentativa reconhece o já dado");
await rodadaMadrinhas();
ok(presentesDe(ana.id).length === 1, "rodada não dá outro no mesmo mês");

console.log("\n— duas rodadas ao mesmo tempo (mês novo) —");
HOJE = "2026-12-01";
// força a corrida: as duas passam pelo findUnique antes de qualquer create
await Promise.all([presentearMadrinha(mAna), presentearMadrinha(mAna)]);
ok(presentesDe(ana.id).length === 2, "dezembro: exatamente 1 presente a mais");
ok(db.t.madrinhaEnvio.filter((e) => e.clientId === ana.id && e.competencia === "2026-12").length === 1, "1 envio de dezembro");

console.log("\n— ficha que não pode receber —");
ok(presentesDe(bia.id).length === 0, "Bia (portal fechado) não ganhou");
let res = await resumoMadrinhas();
const bRes = res.madrinhas.find((m) => m.clientId === bia.id);
ok(bRes.pendenteMotivo === "portal fechado" && !bRes.doMes, "resumo mostra Bia pendente com o motivo");
bia.portalFechado = false;
const rod = await rodadaMadrinhas();
ok(rod.dados === 1 && presentesDe(bia.id).length === 1, "portal aberto: a rodada seguinte entrega");

console.log("\n— madrinha encerrada —");
ok(presentesDe(cris.id).length === 0, "Cris (encerrada) não ganha na rodada");
ok((await presentearMadrinha(mCris)).ok === false, "nem chamando direto");

console.log("\n— resumo —");
res = await resumoMadrinhas();
const aRes = res.madrinhas.find((m) => m.clientId === ana.id);
ok(res.mes === "2026-12", "mês corrente");
ok(aRes.envios.length === 2 && aRes.envios[0].competencia === "2026-12", "histórico do mais novo ao mais velho");
ok(aRes.doMes?.presente?.situacao === "disponivel" && aRes.pendenteMotivo === null, "presente do mês disponível, nada pendente");
ok(res.madrinhas.find((m) => m.clientId === cris.id).pendenteMotivo === null, "encerrada não aparece como pendente");

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
