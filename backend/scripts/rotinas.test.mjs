import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parcelasMensais, projetar } from "../src/planejamento.js";
import { validarChamada } from "../src/aprendizado.js";
import { permanencia } from "../src/permanencia.js";
import { fichaDaFila } from "../src/ofertasDeVaga.js";
import { allowed } from "../src/accessPolicy.js";
import { eventoAula } from "../../frontend/src/calendario.js";

test("Lista de espera usa a matrícula da unidade da turma mesmo com nome e telefone compartilhados", () => {
  const a = { id: 1, phone: "+55 (31) 90000-1000", unit: "Ipatinga" };
  const b = { ...a, id: 2, unit: "Outra unidade" };
  const telefone = "31900001000";
  assert.equal(fichaDaFila([b, a], telefone, a.unit), a);
  assert.equal(fichaDaFila([a, b], telefone, b.unit), b);
  assert.equal(fichaDaFila([a, b], telefone, "Terceira"), null);
  assert.equal(fichaDaFila([a, { ...a, id: 3 }], telefone, a.unit), null);
  assert.equal(fichaDaFila([a], "", a.unit), null);
  assert.equal(fichaDaFila([a], "31900001001", a.unit), null);
  const legado = { ...a, unit: null };
  assert.equal(fichaDaFila([legado], telefone, a.unit), legado);
  assert.equal(fichaDaFila([legado, b], telefone, a.unit), null);
});

const base = { tipo: "pagar", vencimento: "2027-12-31", competencia: "2027-11", centavos: 200 };
test("Série mensal preserva o dia original, o valor e a diferença de competência", () => {
  const p = parcelasMensais(base, "4", randomUUID());
  assert.deepEqual(p.map(l => l.vencimento), ["2027-12-31","2028-01-31","2028-02-29","2028-03-31"]);
  assert.equal(p[3].competencia,"2028-02");
  assert.equal(p[2].centavos,200);
  assert.equal(p[3].parcela,4);
  assert.deepEqual(parcelasMensais(base),[base]);
});
test("Recorrência aceita somente despesas com limite e identificador", () => {
  for (const n of [0,1.2,61]) assert.throws(() => parcelasMensais(base,n,randomUUID()));
  assert.throws(() => parcelasMensais(base,2));
  assert.throws(() => parcelasMensais({...base,tipo:"receber"},2,randomUUID()));
});
test("Projeção separa atrasos, baixa parcial, cancelamento, abertura e limites do período", () => {
  const { inicial, atrasos, linhas } = projetar("2026-01-01", -100, [
    {...base, vencimento:"2026-01-01", liquidado:50},
    {...base, vencimento:"2026-01-01", liquidado:0, cancelado:true},
    {...base, vencimento:"2025-12-31", liquidado:80},
    {...base, vencimento:"2026-04-01", liquidado:0}
  ], [{dueDate:"2026-03-31",amountCents:320},{dueDate:"2025-12-31",amountCents:90}],
    [{aberturaEm:"2025-12-01",saldoInicial:200},{aberturaEm:"2026-01-02",saldoInicial:30}]);
  assert.equal(inicial,100);
  assert.deepEqual(atrasos,{pagar:120,receber:90});
  assert.equal(linhas.length,90);
  assert.equal(linhas[0].saldo,-50);
  assert.equal(linhas.at(-1).saldo,300);
});
test("Retenção considera a mesma matrícula ativa nos dois cortes, desfazendo alterações posteriores", () => {
  const ficha = { plan:"mensalista",status:"ativo" };
  const alteracao = (id,dia,antes) => ({ entityId:id, createdAt:new Date(dia),changes:{status:{before:antes}} });
  const p = permanencia([{...ficha,id:1},{...ficha,id:2},{...ficha,id:3,createdAt:new Date("2026-03-15")}],
    [alteracao(2,"2026-04-12","cancelado"),alteracao(2,"2026-03-30","ativo")],
    {gte:new Date("2026-03-01"),lt:new Date("2026-04-01")});
  assert.deepEqual(p,{inicio:2,fim:2,retidas:1,cancelamentos:1,saidas:1,entradas:1});
});
test("Chamada somente para horário iniciado, reserva válida e unidade aberta", () => {
  const slot={unit:"Ipatinga",date:"2026-12-13",time:"10:00"};
  const b={...slot,slot,status:"confirmada"};
  const conferir=(dados,hora="10:00",feriado=false)=>validarChamada(dados,()=>feriado,slot.date,hora);
  conferir(b);
  assert.throws(()=>conferir(b,"09:59"));
  assert.throws(()=>conferir(b,"10:00",true));
  for(const delta of [{status:"cancelada"},{status:"aguardando"},{slot:{...slot,bloqueada:true}},{unit:"Outra"}])assert.throws(()=>conferir({...b,...delta}));
});
test("Permissões de agenda não liberam anotações, chamada ou rendimentos", () => {
  for(const [m,url] of [["GET","/api/aulas-ministradas/rendimentos"],["PUT","/api/agenda/alunas/2/chamada"],["POST","/api/agenda/alunas/2/evolucao"]]){
    assert.equal(allowed({role:"instrutora"},m,url),true);
    assert.equal(allowed({role:"instrutora",active:false},m,url),false);
    assert.equal(allowed({role:"outro",permissions:{agenda:2}},m,url),false);
  }
});
test("Calendário inclui horário brasileiro, duração e unidade sem nome da aluna", () => {
  const ics = eventoAula({date:"2026-12-15",time:"14:30",id:22,unit:"Ipatinga, MG",clientName:"Nome privado"},90);
  assert.ok(ics.includes("DTSTART:20261215T173000Z\r\nDTEND:20261215T190000Z"));
  assert.ok(ics.includes("LOCATION:Ipatinga\\, MG"));
  assert.ok(!ics.includes("Nome privado"));
  assert.ok(ics.split("\r\n").every(l=>Buffer.byteLength(l)<=75));
});
