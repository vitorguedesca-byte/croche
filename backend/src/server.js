import express from "express";
import { createAccessControl } from "./accessControl.js";
import { auditRequestContext, createDataAuditRoutes, DATA_AUDIT_TABLE_SQL, withAuditContext } from "./dataAudit.js";
import { can, filterState, podeAutorizarExcecaoReposicao } from "./accessPolicy.js";
import { createPortalAuth } from "./portalAuth.js";
import { criarGestaoFinanceira } from "./gestaoFinanceira.js";
import { criarAulasMinistradas } from "./aulasMinistradas.js";
import { criarBeneficios, temCartao } from "./beneficios.js";
import { criarFotosPerfil } from "./fotosPerfil.js";
import { criarAprendizado } from "./aprendizado.js";
import { criarRecibos } from "./recibos.js";
import { criarAcompanhamento } from "./acompanhamento.js";
import { criarPush } from "./push.js";
import { criarChaves } from "./chaves.js";
import { relatorioMensal } from "./relatorioMensal.js";
import { criarOfertasDeVaga } from "./ofertasDeVaga.js";
import { createEnrollment, findEnrollment, checkEnrollmentChange, withEnrollment, portalEnrollments, selectPortalEnrollment, mensalistaEmOutraFicha, fichasEmOutraUnidade, beneficiosParaAvisar } from "./clientEnrollment.js";
import { parabensDoDia } from "./aniversarios.js";
import { bindPortalBookingScope, bookingWhere, clientForPanelBooking, ownsPortalBooking, resolveBookingClient } from "./portalBookingScope.js";
import { waWebhookJson } from "./waWebhookAuth.js";
import { criarRegistroEventos, montarHistorico } from "./historicoAluna.js";
import { TERMOS_VERSAO, aceiteAtual, criarCadastroAluna, ipDaVisita, registrarAceite } from "./cadastroAluna.js";
import { umPorVez } from "./umPorVez.js";
import cors from "cors";
import crypto from "crypto";
import multer from "multer";
import XLSX from "xlsx";
import { fileURLToPath } from "url";
import { dirname, join, extname } from "path";
import { mkdirSync } from "fs";
import {
  prisma,
  UNITS,
  PROFS,
  VALOR_PADRAO,
  CAPACITY_PADRAO,
  profFor,
} from "./prismaClient.js";
import {
  PGTO_PLANO,
  PGTO_REPOSICAO,
  PGTO_EXTRA,
  PGTO_PRESENTE,
  PRESENTE_VALIDADE_DIAS,
  PRESENTE_MAX_POR_VEZ,
  validadePresente,
  situacaoPresente,
  presenteParaAula,
  destinoNaTurmaFechada,
  primeiroPagamento,
  mensalidadeDoPagamento,
  JUROS_DIA_PERCENTUAL,
  MULTA_ATRASO_REAIS,
  checarRegras,
  diaDoMes,
  contaDoAtraso,
  encargosDaMensalidade,
  hhmm,
  janelaReposicaoEscala,
  cicloEscalaNaData,
  resumoCiclosEscala,
  compPorExtenso,
  liberouATempo as liberouATempoPuro,
  motivoSemCredito,
  REPO_MAX_MES,
  REPO_HORAS_MIN,
  REPO_MANHA_ATE,
  somarComp,
  tipoMensalista,
  podeReplicarMensalista,
  mesmaSemana,
  diasEntreISO,
  ehSabado,
  fixaSemSabado,
  MOTIVO_REPOSICAO_SABADO,
  dadosMarcacaoPortal,
} from "./regrasAula.js";
import {
  anosDoCalendario,
  calendarioFeriados,
  feriadoDe,
  recusaFeriado,
  recessoDe,
  retornoDoRecesso,
  diasDoPeriodo,
  PERIODO_MAX_DIAS,
} from "./feriados.js";
import { padronizarNome } from "./nomes.js";
import { criarMadrinhas } from "./madrinha.js";
import { criarConvites } from "./convites.js";
import { criarInadimplencia } from "./inadimplencia.js";
import { classificarFicha } from "./classificaFicha.js";
import { criarGradeContinua } from "./gradeContinua.js";
import {
  normalizarCodigo,
  motivoRecusa,
  primeiroPagamentoComVoucher,
  aplicarDesconto,
  mesesSeguintes,
  limparCampanha,
  descreverBeneficios,
  situacaoCampanha,
  planosDe,
  temDesconto,
  temPacote,
  mesesDoPacote,
  valorDoPacote,
  descricaoDoPacote,
  mesesDoPacoteNaMatricula,
  vencimentoDoPacote,
  limiteDoPacote,
  listaMeses,
  nomeMes,
  STATUS_QUE_CONTAM,
} from "./vouchers.js";
import { undoManager } from "./undo.js";
import {
  PENDENCIA_POR_PASSO,
  WA_ATENDENTE,
  WA_PORTAL_URL,
  textoConversaParada,
  textoLembreteAula,
  textoAtendenteHumano,
  textoBoasVindas,
  textoCobrancaReserva,
  textoConfirmarAvulsa,
  textoValores,
  textoAluna,
  textoExAluna,
  textoPlanoVolta,
  textoMidiaNaoLida,
  textoDuvidaRegistrada,
  textoHoldExpirado,
  textoLembreteHold,
  textoMatriculaConfirmada,
  textoMensalidadeAVencer,
  textoMensalidadeEmAtraso,
  textoMensalidadePaga,
  textoAulaExtraPaga,
  textoAniversario,
  textoMaterialPrimeiraAula,
  enderecoDaUnidade,
} from "./textosEscola.js";
import { sicrediConfigured, sicrediMissing, createCharge, getCharge, cancelCharge, isPaidStatus, extractPix, listarPixRecebidos } from "./sicredi.js";
import { txidBooking, txidMensalidade, parseTxid, viasDaMensalidade, destinoDoPixNaMensalidade, reservasComPixAberto } from "./pixRegras.js";
import { reconciliarMensalidadesPix } from "./conciliacaoPix.js";
import { enviarEventoMeta, contextoDoNavegador, guardarContexto, contextoGuardado } from "./metaCapi.js";
import { ehExAluna, ehPagamentoDaVolta, intencaoDaVolta, fichaDaVoltaPaga, SEM_VOLTA } from "./volta.js";
import {
  ETAPA_TEXTO,
  MOTIVOS_PERDA,
  ORIGENS,
  situacaoDaLead,
  entraNoFunil,
  telefoneDaLead,
  origemDaUtm,
  origemDoAnuncioWa,
  limparUtm,
  utmParaGravar,
  diaBR,
  PASSOS_SITE,
  passoMaisLonge,
  descreverAulaSite,
  alunaEmOutraUnidade,
  virouAluna,
  FORA_DAS_CONTAS,
} from "./funil.js";
import { waConfigured, waTemplatesConfigured, waVerify, sendWaText, sendWaTemplate, sendWaButtons, sendWaList, parseIncoming, parseStatuses, parseTemplateStatuses, normalizePhone, listWaTemplates, getWaPricingAnalytics, createWaTemplate, uploadWaMedia, uploadWaExemploTemplate } from "./wa.js";
import { montarTemplate, textoComMarcadores, MARCADORES, LIMITES as LIMITES_TEMPLATE, MIDIAS_CABECALHO } from "./waTemplateRegras.js";
import {
  CONVERSA_EXPIRA_H,
  conversaExpirou,
  descricaoDaTurma,
  emailValido,
  horaDeCorte,
  lotacaoDaTurma,
  parseNascimento,
  slotAindaDaTempo,
  telefoneBR,
  acaoDaReserva,
  HOLD_MIN,
  HOLD_AVISO_MIN,
  RODADA_HOLD_MIN,
  FREQS_WA,
  planoEscolhido,
  ordinal,
  horariosExtrasPossiveis,
  listaComE,
  respostaCupom,
  respostaAvulsaOk,
  comparativoPorAula,
  chaveTelefone,
  ehPerguntaDeValor,
  midiaNaoLida,
  ehEventoSemConteudo,
  pareceDuvida,
} from "./waFluxo.js";

// pasta de fotos de depoimentos (servida estaticamente pelo Vite via frontend/public)
const __dirname = dirname(fileURLToPath(import.meta.url));
const DEPO_DIR = process.env.DEPO_DIR || join(__dirname, "../../frontend/public/depoimentos");
mkdirSync(DEPO_DIR, { recursive: true });

const depoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, DEPO_DIR),
    filename: (_req, file, cb) => {
      const safe = Date.now() + extname(file.originalname).toLowerCase();
      cb(null, safe);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype));
  },
});

/* Imagem/vídeo/PDF do cabeçalho de template: fica na memória só o tempo de
   gravar no banco (WaMidia) — o container não tem pasta que dure. */
const midiaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, !!MIDIAS_CABECALHO[file.mimetype]),
});

const app = express();
app.use(cors());
// Antes do parser geral e de qualquer efeito colateral do webhook.
app.post("/api/wa/webhook", ...waWebhookJson());
app.use("/api/gestao-financeira/extrato", express.json({ limit: "3mb" }));
app.use(express.json());
app.use(auditRequestContext);
// Garantir UTF-8 em todas as respostas JSON da API
app.use("/api", (_req, res, next) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); next(); });

/* ===================== AUTENTICAÇÃO DO PAINEL ADMIN =====================
   Protege as rotas do painel. Só quem tem conta (usuário+senha) acessa.
   Rotas públicas (site, portal do aluno, webhook) ficam liberadas. */
// rotas que NÃO exigem login (site público, portal do aluno, webhooks)
const PUBLIC_API = [
  ["POST", /^\/api\/auth\/chaves\/(aluna|equipe)\/(iniciar|entrar)$/],
  ["GET", /^\/api\/health$/],
  ["GET", /^\/api\/admin\/exists$/],
  ["POST", /^\/api\/admin\/(login|setup|register)$/],
  ["GET", /^\/api\/slots\/available$/],
  ["POST", /^\/api\/bookings$/],
  /* A tela pública da aluna nova gera o Pix da matrícula e declara o "já
     paguei" — por isso estas duas continuam abertas. O que elas aceitam de
     quem não está logado é limitado dentro da própria rota: só a reserva da
     MATRÍCULA, e só enquanto ela não foi paga (ver `soMatriculaPelaPortaPublica`).
     O PATCH saiu daqui em 01/09/2026: ele mexe em status, valor, forma de
     pagamento e `paid` de QUALQUER reserva, e nenhuma tela pública o usa —
     quem o chama é o painel, que já entra logado. */
  ["POST", /^\/api\/bookings\/\d+\/(invoice|pay|cancel-pending)$/],
  ["POST", /^\/api\/auth\/(check|set-pin|login|logout)$/],
  [null, /^\/api\/portal\//],
  /* Prévia do código de promoção na tela pública de matrícula. Só CONSULTA
     (não reserva vaga da campanha) e tem limite de tentativas por IP — ver
     /api/vouchers/validar. Quem reserva é a criação da reserva. */
  ["POST", /^\/api\/vouchers\/validar$/],
  /* /agendar (funil, fase 2): o passo a que a visita chegou (anônimo) e o nome
     + WhatsApp do passo "Seus dados". Limite por IP dentro das rotas. */
  ["POST", /^\/api\/agendar\/(passo|contato)$/],
  ["GET", /^\/api\/testimonials$/],
  ["GET", /^\/api\/settings$/],
  [null, /^\/api\/wa\/webhook$/],
  // o Sicredi acrescenta "/pix" à URL cadastrada na hora de notificar
  [null, /^\/api\/sicredi\/webhook(\/pix)?$/],
];
const isPublicApi = (req) => PUBLIC_API.some(([m, re]) => (!m || m === req.method) && re.test(req.path));

/* Esta chamada veio do PAINEL (alguém logado), e não da aluna?
   Várias rotas são compartilhadas: a mesma `POST /api/bookings` serve à tela
   pública de matrícula e à marcação replicada da Inêz. O que separa as duas
   não é o corpo da requisição — que qualquer um monta na mão — é quem está
   assinando a chamada. Operação em LOTE, marcação forçada e criação de horário
   novo são do painel; pelo portal e pelo WhatsApp, uma aula de cada vez.
   O primeiro uso é concluído pela criação autenticada do Admin. */
const doPainel = (req) => !!req.admin;

/* Pela porta pública só se mexe na reserva de ENTRADA (matrícula ou aula
   avulsa da 1ª aula), e só enquanto ela não foi paga. É o alcance real da tela
   da aluna nova: gerar o Pix e declarar "já paguei". Sem este cerco, as rotas
   de pagar e de gerar cobrança — públicas porque essa tela precisa delas —
   aceitavam qualquer id de reserva vindo de fora: dava para marcar uma aula
   como paga sem Pix nenhum.
   A aula avulsa ficou de fora daqui de 04/09 a 07/10/2026: o site criava a
   reserva e o Pix voltava 403 — ninguém conseguia pagar a avulsa pelo site.
   O número da reserva é sequencial, então não prova nada: quem reservou recebe
   uma chave na criação, e é ela que abre a reserva aqui (29/12/2026).
   Devolve true quando já respondeu 403. */
const hashDaChave = (chave) => crypto.createHash("sha256").update(chave).digest("hex");
const donaDaReserva = (req, booking) => {
  const chave = req.body?.chave;
  return !!booking?.chaveHash && typeof chave === "string" && hashDaChave(chave) === booking.chaveHash;
};
function soMatriculaPelaPortaPublica(req, res, booking) {
  if (doPainel(req)) return false;
  if (donaDaReserva(req, booking) && ehReservaDeEntrada(booking) && !booking.paid) return false;
  res.status(403).json({ error: "Essa operação é da escola. Se você já pagou, chame a gente no WhatsApp. 💚" });
  return true;
}

const access = createAccessControl({ prisma, isPublicApi });
app.use(access.middleware);
app.use(access.router);
app.use(createDataAuditRoutes(prisma));
// Linha do tempo da ficha: o que a aluna tentou e o que o sistema respondeu.
const eventosAluna = criarRegistroEventos(prisma);
const portalAuth = createPortalAuth({ prisma, clientByCpf, canEnter: clientPodeAcessarPortal, safeClient: c => safeClient(c), onEvent: eventosAluna.registrar });
app.use(portalAuth.router);
app.use("/api/portal/:key", portalAuth.requireSession);
app.use(eventosAluna.middleware);

// "hoje" pelo relógio de Brasília (o servidor pode rodar em UTC): com
// toISOString, das 21h à meia-noite o dia já virava e as aulas da noite eram
// tratadas como passadas. ('sv-SE' formata como YYYY-MM-DD.)
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
function addDays(iso, n) {
  const d = new Date(iso + "T00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function addMonthsISO(iso, n) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const y = Number(m[1]), mo = Number(m[2]) - 1, day = Number(m[3]);
  const first = new Date(Date.UTC(y, mo + n, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, lastDay))).toISOString().slice(0, 10);
}
const onlyDigits = (s) => (s || "").replace(/\D/g, "");

function validarCPF(cpf) {
  const limpo = onlyDigits(cpf);
  if (limpo.length !== 11 || /^(\d)\1{10}$/.test(limpo)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(limpo[i], 10) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(limpo[9], 10)) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(limpo[i], 10) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(limpo[10], 10)) return false;
  return true;
}
/* Etiquetas válidas: nenhuma. A única que existia ("Lead") saiu do sistema em
   22/08/2026 — quem entra pelo site já marca a 1ª aula, então "cadastrou e
   não prosseguiu" deixou de ser um estado real.
   A coluna `tags` continua no banco e o filtro abaixo simplesmente ignora o que
   houver lá: nada é apagado, e nada antigo volta a aparecer na tela. */
const VALID_TAGS = [];
const parseTags = (t) => {
  try {
    const a = JSON.parse(t || "[]");
    return Array.isArray(a) ? a.filter((x) => VALID_TAGS.includes(x)) : [];
  } catch {
    return [];
  }
};

// quantas reservas ativas (não canceladas) um slot tem
async function occupancy(slotId, db = prisma) {
  return db.booking.count({
    where: { slotId, status: { not: "cancelada" } },
  });
}

/* ---------- TURMA FECHADA PELA ESCOLA ----------
   A ADMIN liberou a turma por completo (ver liberarTurma): ela não recebe aluna
   nova por NENHUM caminho. Toda porta que põe aluna numa turma confere isto ao
   lado da lotação — nas listas, a turma fechada some como a lotada; nos lotes,
   vira pulo "turma fechada pela escola"; na marcação avulsa, recusa com este
   texto. Ao contrário do feriado, é por AULA (slot), não por dia. */
const TURMA_FECHADA = "Esta turma foi fechada pela escola e não recebe novas alunas. Escolha outro horário. 💚";
const turmaFechada = (slot) => !!slot?.bloqueada;
// Lotada OU fechada: as duas querem dizer "não cabe mais ninguém aqui".
const semVaga = (slot, occ) => turmaFechada(slot) || occ >= (slot?.capacity || 1);

/* ---------- A ALUNA JÁ RESOLVEU ESTA TURMA? ----------
   Para o LOTE, "já resolvida" tem dois sentidos, e os dois impedem criar aula:

   · reserva ativa  → ela já está marcada; criar de novo duplicaria a aula;
   · reserva CANCELADA → ela SAIU desta data de propósito (liberou a aula,
     viajou, a escola desmarcou em lote). O lote não pode desfazer isso.

   Esta é a diferença entre LIBERAR e EXCLUIR, que o painel já assume no
   batch-unbook: excluir apaga a linha (marcação errada — pode voltar), liberar
   deixa a linha cancelada no histórico (saída intencional — não volta). Sem
   olhar a cancelada, replicar a turma ressuscitava a aula que a aluna tinha
   liberado, e ela reaparecia `confirmada` ao lado da própria linha cancelada.

   Vale SÓ para as rotas de lote/replicação. Na marcação de UMA aula (portal,
   reposição, aula extra) a cancelada continua sendo ignorada de propósito: é
   assim que a aluna consegue remarcar a aula que ela mesma liberou. */
async function situacaoNaTurma(slotId, clientName) {
  // a ativa vem primeiro: se ela liberou e depois voltou, quem vale é a de pé
  const ativa = await prisma.booking.findFirst({
    where: { slotId, ...bookingWhere(clientName), status: { not: "cancelada" } },
  });
  if (ativa) return { tipo: "ativa", motivo: "já marcada", booking: ativa };
  const liberada = await prisma.booking.findFirst({
    where: { slotId, ...bookingWhere(clientName), status: "cancelada" },
  });
  if (liberada) return { tipo: "liberada", motivo: "aula liberada — o lote não remarca", booking: liberada };
  return null;
}

/* Multa e juros só entram com SETTINGS.cobrarEncargos LIGADA. Desligada (o
   padrão), toda mensalidade custa o valor original — mesma ideia das outras
   travas de cobrança: a regra existe no código e a Inêz decide quando passa a
   valer. Sem esta chave, subir os encargos jogaria a multa de uma vez sobre
   todas as mensalidades já vencidas.
   O ATRASO não depende da chave: sem multa e juros, a mensalidade vencida
   continua vencida (`atrasada` e `dias`), só não custa mais por isso. */
const semEncargos = (inv) => ({ dias: 0, multaCents: 0, jurosCents: 0, totalCents: inv.amountCents, atrasada: false });
const encargosDe = (inv, data) => contaDoAtraso(inv, data, SETTINGS.cobrarEncargos);
// Há multa ou juros embutidos na conta? É isto, e não o atraso, que muda o valor do Pix.
const temAcrescimo = (e) => e.multaCents + e.jurosCents > 0;

/* Acrescenta a conta do atraso a uma mensalidade, para a tela não precisar
   repetir o cálculo. Só faz sentido em cobrança ainda em aberto: paga ou
   cancelada não acumula nada. Valores em reais, já prontos para exibir. */
const comEncargos = (inv) => {
  if (!inv) return inv;
  const e = inv.status === "pendente" ? encargosDe(inv, todayISO()) : semEncargos(inv);
  /* O QR guardado pode estar cobrando um valor antigo — foi emitido antes de a
     multa entrar, ou foi emitido quando a fatura estava em atraso e o vencimento
     foi prorrogado para hoje/futuro. A tela precisa saber disso para oferecer um
     código novo em vez de mostrar um QR que cobra valor diferente da conta. */
  const pixAtualizado = !inv.pixCode
    ? false
    : (inv.encargosAte && !temAcrescimo(e))
      ? false
      : encargosDaMensalidade(inv, inv.encargosAte || inv.dueDate).totalCents === e.totalCents;
  return {
    ...inv,
    pixAtualizado,
    encargos: {
      dias: e.dias,
      multa: e.multaCents / 100,
      juros: e.jurosCents / 100,
      total: e.totalCents / 100,
      atrasada: e.atrasada,
    },
  };
};

/* ---------- regras de marcação do mensalista (ver src/regrasAula.js) ---------- */

/* Aulas ativas da aluna, usadas para consultar a grade e a reposição. */
async function aulasAtivasDe(client, desde = todayISO(), db = prisma) {
  return db.booking.findMany({
    where: { ...bookingWhere(client), status: { not: "cancelada" }, date: { gte: desde } },
    select: { id: true, slotId: true, date: true, time: true, status: true, paymentMethod: true },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
}

async function cobrancaDaEscala(client, date, db = prisma, mesesAdiante = 1) {
  const comp = date.slice(0, 7);
  const mensalidades = await db.invoice.findMany({
    where: {
      clientId: client.id,
      competencia: { gte: somarComp(comp, -1), lte: somarComp(comp, mesesAdiante) },
      status: { not: "cancelado" },
    },
    select: { competencia: true, dueDate: true, status: true },
    orderBy: { id: "asc" },
  });
  return { mensalidades, vencimentoDia: SETTINGS.vencimentoDia || 10 };
}

/* Aplica as regras antes de criar a aula. Lança { code: 409 } quando barra.
   `forcar` existe só para o painel: a Inêz vê o aviso na tela e decide passar
   por cima (ela é a dona da agenda). O portal da aluna nunca manda `forcar`. */
async function exigirRegras(client, alvo, { forcar = false, ignorarJanela = false, ignorarTeto = false, db = prisma } = {}) {
  /* Feriado vem ANTES do `forcar`, e de propósito: as outras regras deste
     módulo são do plano da aluna, e a Inêz pode passar por cima delas porque a
     agenda é dela. Feriado não é regra de plano — é o dia em que a escola não
     abre. Não há aula para forçar. A turma fechada pela escola, idem. */
  if (turmaFechada(alvo)) throw Object.assign(new Error(TURMA_FECHADA), { code: 409, codigo: "turma_fechada" });
  const nomeFeriado = feriadoNoDia(alvo?.date, alvo?.unit);
  if (nomeFeriado)
    throw Object.assign(new Error(recusaFeriado(nomeFeriado, alvo?.date)), { code: 409, codigo: "feriado" });
  if (forcar) return { ok: true, codigo: "", motivo: "" };
  const hoje = todayISO();
  if (tipoMensalista(client) !== "escala" || (ignorarJanela && ignorarTeto)) return;
  const cobranca = await cobrancaDaEscala(client, alvo.date, db);
  const ciclo = cicloEscalaNaData(client, alvo.date, cobranca);
  // Canceladas vêm junto: a aula que ela liberou continua no pacote do ciclo
  // (aulasDoPacote decide quais contam).
  const todasAulas = !ignorarTeto
    ? await db.booking.findMany({
      where: { ...bookingWhere(client), date: { gte: ciclo.inicio, lte: ciclo.vencimentoSeguinte }, paymentMethod: PGTO_PLANO },
      select: { date: true, time: true, paymentMethod: true, status: true, liberada: true },
    })
    : [];
  const r = checarRegras(client, alvo, {
    hoje,
    ciclo,
    todasAulas,
    ignorarJanela,
    ignorarTeto,
  });
  if (!r.ok) throw Object.assign(new Error(r.motivo), { code: 409, codigo: r.codigo });
  return r;
}

/* ===================== REPOSIÇÃO (mensalistas) =====================
   Regras combinadas com a Inêz:
   1. Reposição não é obrigatória e não há vaga reservada — só entra em turma
      que já tem vaga livre, aberta por outra aluna que liberou a aula.
   2. A vaga só conta como liberada se o aviso vier com antecedência:
      - aula antes das 10:00 → até 23:59 do dia anterior;
      - demais horários      → no mínimo 6 horas antes.
   3. No máximo 2 créditos por mês (competência da aula liberada), mesmo que
      a aluna libere 3 ou mais — e, do outro lado, no máximo 2 aulas de
      reposição MARCADAS dentro do mesmo mês. Sem esse segundo teto, quem
      juntasse créditos do mês anterior (que valem até o fim do mês seguinte)
      conseguiria repor 4 vezes num mês só.
   4. O crédito vale até o fim do mês seguinte ao da aula liberada.
   5. Só para mensalista ativa e com mensalidade em dia (inadimplencia.js).
      Aula liberada no atraso não vira crédito nem depois do pagamento (ver
      ATRASO_GANHAR).
   6. Quem rompe com o curso (status "cancelado") não ganha nem usa crédito.
   7. O crédito só fica USÁVEL depois que a data da aula liberada passa: repor é
      remarcar uma aula que já deixou de acontecer, não adiantar a próxima.
   8. Não se repõe a reposição: liberar a aula de reposição encerra o crédito.
      (A Inêz desfazendo pelo painel — excluir a aula — ainda devolve.) */
// REPO_MAX_MES, REPO_HORAS_MIN e REPO_MANHA_ATE vêm de regrasAula.js (ver import).

// O prazo é do relógio da aluna, não do UTC do servidor. 'sv-SE' formata ISO.
const agoraBR = () =>
  new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T");

/* `prazoLiberacao` e `liberouATempo` moraram aqui até 01/09/2026. Foram para
   regrasAula.js junto com REPO_HORAS_MIN e REPO_MANHA_ATE: é a regra que a
   escola promete por escrito no WhatsApp e no portal, e lá ela tem teste. */
const liberouATempo = (date, time, agora = agoraBR()) => liberouATempoPuro(date, time, agora);

// 'YYYY-MM-DD' → '27/08', para as mensagens ficarem legíveis
const fmtDiaBR = (d) => {
  const m = String(d || "").match(/^\d{4}-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[1]}` : d;
};


// último dia do mês seguinte à competência 'YYYY-MM'
function fimDoMesSeguinte(comp) {
  const [y, m] = comp.split("-").map(Number);
  const fim = new Date(Date.UTC(y, m + 1, 0)); // dia 0 do mês m+2 = último dia de m+1
  return fim.toISOString().slice(0, 10);
}

// Mensalidade vencida em aberto suspende todos os benefícios (inadimplencia.js).
const { emDia: mensalidadeEmDia, exigirEmDia } = criarInadimplencia({ prisma, hoje: () => todayISO() });

/* ============ ATRASO: O CRÉDITO NÃO NASCE DEPOIS ============
   Vitor, 05/10/2026.

   Aula liberada com a mensalidade em atraso não gera crédito, e pagar depois
   NÃO gera esse crédito para trás: o crédito nasce (ou não) no momento da
   liberação, e ninguém volta para conferir. É o que o regulamento já dizia
   ("válido somente para quem está com a mensalidade em dia").

   O texto antigo, "Regularize para poder repor", saía TAMBÉM na hora de
   liberar a aula — e uma aluna leu ali a promessa de que, pagando, o crédito
   daquela aula viria. Por isso agora são dois textos: um para quem está
   liberando (esta aula não gera crédito, nem depois) e outro para quem quer
   usar (o que já tinha volta a valer quando pagar; o que liberou no atraso,
   não). Nenhum dos dois pode prometer crédito retroativo. */
const ATRASO_USAR =
  "Há mensalidade em atraso, por isso a reposição está bloqueada. Os créditos que você já tinha voltam a valer quando a mensalidade for paga — " +
  "mas aula liberada durante o atraso não gera crédito, nem depois do pagamento.";
const ATRASO_GANHAR =
  "Como há mensalidade em atraso, esta aula não gerou crédito de reposição — e o pagamento depois não gera esse crédito. " +
  "Só a aula liberada com a mensalidade em dia vira crédito.";

// { ok, motivo, codigo } — se a aluna pode ganhar/usar crédito de reposição agora
async function elegivelReposicao(client, db = prisma) {
  if (client.status === "cancelado")
    return { ok: false, codigo: "cancelado", motivo: "Inscrição cancelada — não há direito a reposição." };
  if (client.plan !== "mensalista")
    return { ok: false, codigo: "plano", motivo: "A reposição é um benefício das alunas mensalistas." };
  if (client.status === "lead" || client.matriculaStatus === "pendente")
    return { ok: false, codigo: "matricula", motivo: "A reposição fica disponível após a confirmação da matrícula." };
  if (!(await mensalidadeEmDia(client.id, db)))
    return { ok: false, codigo: "atraso", motivo: ATRASO_USAR };
  return { ok: true, codigo: "", motivo: "" };
}

/* Crédito pronto para usar: não gasto e dentro da validade. Ele vale assim que
   nasce — a aluna marca a reposição na hora, sem esperar a aula liberada passar.
   O que continua valendo é a DATA da reposição: sempre depois da aula liberada
   (ver marcarReposicao). Até 07/11/2026 o crédito ficava "aguardando" até o dia
   seguinte ao da aula de origem, e a aluna não conseguia nem escolher. */
const creditoValido = (t) => ({ usedBookingId: null, expiresOn: { gte: t } });
// Primeiro dia em que a reposição deste crédito pode acontecer (dia seguinte ao da aula liberada)
const creditoLiberaEm = (c) => addDays(c.originDate, 1);

/* ============ O CRÉDITO MORRE SE A AULA DE ORIGEM VOLTAR ============
   Vitor, 15/09/2026.

   O crédito é a troca por uma aula que deixou de acontecer. Se a aula volta a
   existir na agenda da aluna, não há o que repor: ela ficaria com a aula E com
   o direito de marcar outra — foi o que aconteceu com 5 alunas até aqui (6
   créditos, 2 deles já gastos em reposições que ela não tinha para gastar).

   A aula volta por dois caminhos, e os dois são legítimos vistos de perto:

   · a aluna remarca a MESMA aula que liberou. Marcar uma aula sozinha ignora a
     linha cancelada de propósito (ver situacaoNaTurma) — é assim que ela se
     arrepende. Só que ninguém olhava o crédito que a liberação tinha gerado.
   · a grade dela é reconstruída em lote. O lote sabe não remarcar o que foi
     liberado, mas lê isso da linha CANCELADA; quando a série é excluída, a
     linha cancelada ia junto e a prova da liberação sumia.

   Por isso a regra não mora em nenhum dos caminhos que criam aula: mora AQUI,
   onde o crédito é lido e gasto. Não há como criar aula por uma porta nova e
   escapar dela. `varrerCreditosRessuscitados` apaga o que a regra já esconde —
   a tela para de oferecer na hora, o banco limpa na varredura. */
const chaveAula = (date, time) => `${date} ${hhmm(time) || String(time || "").slice(0, 5)}`;

/* Dos créditos EM ABERTO desta aluna, quais têm a aula de origem de pé de novo.
   Devolve um Set de ids — quem chama decide se esconde ou se apaga. */
async function creditosComAulaDeVolta(client, creditos, db = prisma) {
  const abertos = (creditos || []).filter((c) => !c.usedBookingId);
  if (!abertos.length) return new Set();
  const bks = await db.booking.findMany({
    where: {
      ...bookingWhere(client),
      date: { in: [...new Set(abertos.map((c) => c.originDate))] },
      status: { not: "cancelada" },
    },
    select: { date: true, time: true },
  });
  const ativas = new Set(bks.map((b) => chaveAula(b.date, b.time)));
  return new Set(abertos.filter((c) => ativas.has(chaveAula(c.originDate, c.originTime))).map((c) => c.id));
}

// Quantas aulas de reposição a aluna já tem marcadas no mês 'YYYY-MM'.
// Conta pela data da aula reposta (é assim que ela enxerga "duas por mês");
// aula cancelada não conta, então liberar a reposição devolve a vaga do mês.
const filtroReposicoesNoMes = (client, comp) => ({
  ...bookingWhere(client),
  paymentMethod: PGTO_REPOSICAO,
  status: { not: "cancelada" },
  date: { gte: `${comp}-01`, lte: `${comp}-31` },
});

async function reposicoesNoMes(client, comp, db = prisma) {
  return db.booking.count({ where: filtroReposicoesNoMes(client, comp) });
}

// Saldo + histórico, já classificando cada crédito para a tela
async function resumoReposicao(client, { detalhar = false } = {}) {
  const t = todayISO();
  const compAtual = t.slice(0, 7);
  const [eleg, creditos, reposicoes, aulasFuturas] = await Promise.all([
    elegivelReposicao(client),
    prisma.makeupCredit.findMany({ where: { clientId: client.id }, orderBy: { createdAt: "desc" } }),
    detalhar ? prisma.booking.findMany({
      where: filtroReposicoesNoMes(client, compAtual),
      select: { id: true, date: true, time: true },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }) : reposicoesNoMes(client, compAtual),
    aulasAtivasDe(client, t),
  ]);
  const marcadasNoMes = detalhar ? reposicoes.length : reposicoes;
  // A aula de origem voltou para a agenda? Então não há o que repor.
  const voltaram = await creditosComAulaDeVolta(client, creditos);
  const marcados = creditos.map((c) => ({
    ...c,
    // O crédito vale desde que nasce; a aula liberada ainda no futuro só limita a DATA da reposição.
    situacao: c.usedBookingId ? "usado"
      : voltaram.has(c.id) ? "revogado"
      : c.expiresOn < t ? "expirado"
      : "disponivel",
    liberaEm: creditoLiberaEm(c),
  }));
  const disponiveis = marcados.filter((c) => c.situacao === "disponivel");
  return {
    elegivel: eleg.ok,
    motivo: eleg.motivo,
    codigo: eleg.codigo,
    saldo: disponiveis.length,
    /* Primeiro dia que a reposição pode acontecer: o dia seguinte à aula liberada
       mais antiga entre os créditos disponíveis. O calendário do portal só oferece
       horário a partir daqui; marcarReposicao confere de novo, crédito a crédito. */
    reporAPartirDe: disponiveis.map((c) => c.liberaEm).sort()[0] || null,
    creditos: marcados,
    // teto do mês corrente, para a tela avisar antes de a aluna tentar marcar
    mes: {
      competencia: compAtual,
      marcadas: marcadasNoMes,
      restantes: Math.max(0, REPO_MAX_MES - marcadasNoMes),
      ...(detalhar && { aulas: reposicoes }),
    },
    regras: {
      maxPorMes: REPO_MAX_MES,
      horasMin: REPO_HORAS_MIN,
      manhaAte: REPO_MANHA_ATE,
      semSabado: fixaSemSabado(client, aulasFuturas),
    },
  };
}

/* Por que liberar ESTA aula agora não gera crédito — "" quando gera. Não grava
   nada: é a mesma conta da liberação, e a prévia do portal (previaLiberacao)
   usa esta função para a aluna saber ANTES de liberar, não depois. */
async function semCreditoAgora(client, booking) {
  const eleg = await elegivelReposicao(client);
  if (!eleg.ok) return { codigo: eleg.codigo, motivo: eleg.motivo };
  /* Feriado e antecedência: as duas recusas que não dependem do banco, e nesta
     ordem — feriado primeiro. Ver motivoSemCredito() e o bloco FERIADO NÃO GERA
     CRÉDITO em regrasAula.js, que é onde a regra tem teste. */
  const motivo = motivoSemCredito({
    nomeFeriado: feriadoNoDia(booking.date, booking.unit),
    date: booking.date,
    time: booking.time,
    agora: agoraBR(),
    diaBR: fmtDiaBR,
  });
  if (motivo) return { codigo: "regra", motivo };
  const competencia = booking.date.slice(0, 7);
  // O crédito da turma fechada pela escola não come o teto dela (ver porEscola).
  const noMes = await prisma.makeupCredit.count({ where: { clientId: client.id, competencia, porEscola: false } });
  if (noMes >= REPO_MAX_MES)
    return { codigo: "teto", motivo: `Você já atingiu o limite de ${REPO_MAX_MES} reposições de ${compPorExtenso(competencia)}.` };
  return { codigo: "", motivo: "" };
}

// Concede o crédito quando a aluna libera a aula. Devolve o crédito ou null
// (com o motivo) — liberar fora do prazo continua valendo, só não gera crédito.
async function concederCredito(client, booking) {
  const sem = await semCreditoAgora(client, booking);
  // Na liberação, o atraso fala de ESTA aula — ver ATRASO_GANHAR.
  if (sem.codigo) return { credito: null, motivo: sem.codigo === "atraso" ? ATRASO_GANHAR : sem.motivo };
  const competencia = booking.date.slice(0, 7);
  const credito = await prisma.makeupCredit.create({
    data: {
      clientId: client.id,
      competencia,
      expiresOn: fimDoMesSeguinte(competencia),
      originBookingId: booking.id,
      originDate: booking.date,
      // originTime é VARCHAR(5): hora solta do banco ("09:00:00", faixa
      // inteira) estourava a coluna e derrubava a liberação da vaga.
      originTime: hhmm(booking.time) || String(booking.time || "").slice(0, 5),
    },
  });
  return { credito, motivo: "" };
}

function impedimentoHorarioReposicao(client, slot, hoje, semSabado) {
  if (client.unit && client.unit !== slot.unit)
    return { codigo: "unidade", motivo: "Escolha um horário na unidade cadastrada para a aluna." };
  if (turmaFechada(slot)) return { codigo: "turma_fechada", motivo: TURMA_FECHADA };
  const feriado = feriadoNoDia(slot.date, slot.unit);
  if (feriado) return { codigo: "feriado", motivo: recusaFeriado(feriado, slot.date) };
  if (tipoMensalista(client) === "escala") {
    const janela = janelaReposicaoEscala(hoje, slot.date);
    if (!janela.aberta) return { codigo: "escala", motivo: janela.motivo };
  }
  if (semSabado && ehSabado(slot.date)) return { codigo: "sabado", motivo: MOTIVO_REPOSICAO_SABADO };
  return null;
}

async function horariosReposicao(client, resumo, { excecao = false } = {}) {
  if (!resumo.elegivel || !resumo.saldo || (excecao && resumo.mes.restantes > 0)) return [];
  const t = todayISO();
  const inicio = resumo.reporAPartirDe > t ? resumo.reporAPartirDe : t;
  const slots = (await prisma.slot.findMany({
    where: {
      date: { gte: inicio, ...(excecao ? { lte: `${t.slice(0, 7)}-31` } : {}) },
      ...(client.unit ? { unit: client.unit } : {}),
    },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  })).filter(s => !impedimentoHorarioReposicao(client, s, t, resumo.regras.semSabado));
  if (!slots.length) return [];
  const [ocupacoes, aulas] = await Promise.all([
    prisma.booking.groupBy({
      by: ["slotId"],
      where: { slotId: { in: slots.map(s => s.id) }, status: { not: "cancelada" } },
      _count: { _all: true },
    }),
    aulasAtivasDe(client, `${t.slice(0, 7)}-01`),
  ]);
  const ocupadas = new Map(ocupacoes.map(b => [b.slotId, b._count._all]));
  const naAgenda = new Set(aulas.map(b => b.slotId));
  const reposPorMes = new Map();
  for (const b of aulas) {
    if (b.paymentMethod !== PGTO_REPOSICAO) continue;
    const comp = b.date.slice(0, 7);
    reposPorMes.set(comp, (reposPorMes.get(comp) || 0) + 1);
  }
  return slots
    .filter(s => !naAgenda.has(s.id)
      && (excecao || (reposPorMes.get(s.date.slice(0, 7)) || 0) < REPO_MAX_MES)
      && !semVaga(s, ocupadas.get(s.id) || 0))
    .map(s => ({ id: s.id, date: s.date, time: s.time, unit: s.unit, free: (s.capacity || 1) - (ocupadas.get(s.id) || 0) }));
}

// Painel e portal usam a mesma validação e gravam aula e crédito juntos.
async function marcarReposicao(client, slotId, { excecao = false } = {}) {
  const id = Number(slotId);
  if (!Number.isInteger(id) || id <= 0) throw Object.assign(new Error("Escolha um horário válido."), { code: 400 });
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await prisma.$transaction(db => consumirCreditoReposicao(db, client, id, excecao));
    } catch (e) {
      if (e.code !== "P2034") throw e;
      if (tentativa >= 2)
        throw Object.assign(new Error("A agenda foi atualizada. Confira os horários e tente novamente."), { code: 409 });
    }
  }
}

async function consumirCreditoReposicao(db, cadastro, slotId, excecao) {
  const atual = await db.client.findUnique({ where: { id: cadastro.id } });
  if (!atual) throw Object.assign(new Error("Aluno não encontrado."), { code: 404 });
  const client = { ...cadastro, ...atual };
  const eleg = await elegivelReposicao(client, db);
  if (!eleg.ok) throw Object.assign(new Error(eleg.motivo), { code: 403 });
  const t = todayISO();
  // O horário vem primeiro: é a data dele que decide qual crédito pode pagar a reposição.
  const slot = await db.slot.findUnique({ where: { id: slotId } });
  if (!slot) throw Object.assign(new Error("Horário não encontrado."), { code: 404 });
  if (slot.date < t) throw Object.assign(new Error("Não dá para repor em uma aula que já passou."), { code: 400 });

  const candidatos = await db.makeupCredit.findMany({
    where: { clientId: client.id, ...creditoValido(t) },
    orderBy: { expiresOn: "asc" }, // gasta primeiro o que vence antes
  });
  /* Crédito cuja aula de origem voltou não é crédito: a aluna tem a aula.
     Filtrar aqui, e não na cláusula acima, é o que garante que nenhuma porta
     nova de criação de aula escape da regra — ver creditosComAulaDeVolta. */
  const revogados = await creditosComAulaDeVolta(client, candidatos, db);
  const vivos = candidatos.filter((c) => !revogados.has(c.id));
  if (!vivos.length)
    throw Object.assign(new Error("Você não tem crédito de reposição disponível."), { code: 409 });

  /* A REPOSIÇÃO VEM SEMPRE DEPOIS DA AULA LIBERADA — nunca antes.
     Repor é remarcar uma aula que deixou de acontecer; escolher uma data
     anterior à da aula cancelada seria adiantar a próxima e ainda ficar com o
     direito de faltar na original. O crédito vale desde que nasce (a aluna
     escolhe na hora), então é AQUI que a regra segura: só serve o crédito cuja
     aula liberada é de uma data anterior à do horário escolhido. */
  const credito = vivos.find((c) => c.originDate < slot.date) || null;
  if (!credito) {
    const primeiro = vivos.reduce((a, c) => (c.originDate < a.originDate ? c : a));
    throw Object.assign(
      new Error(
        `A reposição precisa ser em uma data POSTERIOR à aula que você liberou (${fmtDiaBR(primeiro.originDate)}). ` +
        `Escolha um horário a partir de ${fmtDiaBR(creditoLiberaEm(primeiro))}. 💚`
      ),
      { code: 409 }
    );
  }

  const semSabado = ehSabado(slot.date) && fixaSemSabado(client, await aulasAtivasDe(client, t, db));
  const impedimento = impedimentoHorarioReposicao(client, slot, t, semSabado);
  if (impedimento) throw Object.assign(new Error(impedimento.motivo), { code: 409, codigo: impedimento.codigo });
  // Teto de reposições dentro do mês da aula escolhida
  const compAula = slot.date.slice(0, 7);
  const noLimite = (await reposicoesNoMes(client, compAula, db)) >= REPO_MAX_MES;
  if (excecao && (compAula !== t.slice(0, 7) || !noLimite))
    throw Object.assign(new Error("A exceção vale para turmas deste mês quando a aluna já atingiu o limite de reposições."), { code: 409 });
  if (!excecao && noLimite)
    throw Object.assign(
      new Error(`Você já tem ${REPO_MAX_MES} aulas de reposição marcadas em ${compPorExtenso(compAula)}. Escolha uma data do mês seguinte ou chame a gente no WhatsApp.`),
      { code: 409 }
    );
  const dup = await db.booking.findFirst({
    where: { slotId: slot.id, ...bookingWhere(client), status: { not: "cancelada" } },
  });
  if (dup) throw Object.assign(new Error("Você já tem essa aula marcada."), { code: 400 });
  // não há vaga reservada para reposição: só entra se a turma tiver vaga livre
  if ((await occupancy(slot.id, db)) >= (slot.capacity || 1))
    throw Object.assign(new Error("Turma lotada — não há vaga de reposição nesse horário."), { code: 409 });

  const booking = await db.booking.create({
    data: {
      clientId: client.id, clientName: client.name, phone: client.phone || "", unit: slot.unit,
      date: slot.date, time: slot.time, prof: slot.prof || profFor(slot.unit),
      slotId: slot.id, status: "confirmada", value: 0, paid: true, paymentMethod: PGTO_REPOSICAO,
      paymentDate: t,
      // A reposição é aula ÚNICA: nunca entra numa série. Sem seriesId, nenhum
      // "excluir/replicar os demais desta série" a alcança. Ver ehReposicao().
      seriesId: null,
    },
  });
  const consumo = await db.makeupCredit.updateMany({
    where: { id: credito.id, usedBookingId: null },
    data: { usedBookingId: booking.id, usedAt: t },
  });
  if (!consumo.count) throw Object.assign(new Error("A agenda foi atualizada. Confira os créditos e tente novamente."), { code: "P2034" });
  if (excecao) await db.$recordMakeupException(booking, client.id, credito.id);
  return booking;
}

/* ===================== A REPOSIÇÃO É AULA ÚNICA =====================
   Uma aula de reposição existe porque um CRÉDITO foi gasto nela: o vínculo é
   `MakeupCredit.usedBookingId`. Toda reposição legítima nasce em
   marcarReposicao(), uma por crédito, e nunca em lote.

   Daí a invariante que o sistema inteiro respeita: nenhum caminho que copia
   aula (replicar turma, agendar em lote, marcação replicada por datas) pode
   produzir uma aula com paymentMethod "Reposição". Copiar uma seria dar à aluna
   uma reposição que ela não pagou com crédito nenhum — e é exatamente o que
   fazia a reposição se espalhar pelas semanas seguintes.

   `ehReposicao` é o teste único usado por todos esses caminhos; `varrerReposicoesOrfas`
   é o detector: reposição ativa que nenhum crédito reivindica só pode ter vindo
   de uma cópia. */
const ehReposicao = (b) => (b?.paymentMethod || "") === PGTO_REPOSICAO;

async function varrerReposicoesOrfas({ corrigir = false } = {}) {
  const repos = await prisma.booking.findMany({
    where: { paymentMethod: PGTO_REPOSICAO, status: { not: "cancelada" }, date: { gte: todayISO() } },
    orderBy: [{ clientName: "asc" }, { date: "asc" }],
  });
  if (!repos.length) return { orfas: [], removidas: 0 };
  const creditos = await prisma.makeupCredit.findMany({
    where: { usedBookingId: { in: repos.map((b) => b.id) } },
    select: { usedBookingId: true },
  });
  const comCredito = new Set(creditos.map((c) => c.usedBookingId));
  const orfas = repos.filter((b) => !comCredito.has(b.id));
  let removidas = 0;
  for (const b of orfas) {
    console.warn(`[reposição órfã] ${b.clientName} · ${b.date} ${b.time} (booking ${b.id}) — nenhum crédito aponta para esta aula.`);
    if (corrigir) {
      await prisma.booking.update({
        where: { id: b.id },
        data: { status: "cancelada", absenceReason: "Reposição duplicada — a reposição é aula única" },
      });
      removidas++;
    }
  }
  return { orfas, removidas };
}

/* Detector do outro lado da mesma moeda: crédito em aberto cuja aula de origem
   está de pé na agenda (ver creditosComAulaDeVolta). A regra de leitura já não
   entrega esse crédito para ninguém; esta varredura existe para o banco não
   guardar em silêncio um direito que a tela não mostra mais — e porque o teto
   de 2 créditos por mês conta as linhas, então crédito revogado que fica na
   tabela rouba a vaga de um crédito legítimo do mesmo mês.

   Apaga, e não marca como usado: é o mesmo desfecho do crédito de feriado
   (scripts/revogar-creditos-feriado.mjs), e crédito gasto NUNCA é tocado — a
   aula de reposição dele existe, e apagá-lo deixaria essa aula órfã. */
async function varrerCreditosRessuscitados({ corrigir = false } = {}) {
  const t = todayISO();
  const abertos = await prisma.makeupCredit.findMany({
    where: { usedBookingId: null, expiresOn: { gte: t } },
    orderBy: [{ clientId: "asc" }, { originDate: "asc" }],
  });
  if (!abertos.length) return { creditos: [], removidos: 0 };
  const nomes = new Map(
    (await prisma.client.findMany({
      where: { id: { in: [...new Set(abertos.map((c) => c.clientId))] } },
      select: { id: true, name: true },
    })).map((c) => [c.id, c.name])
  );
  const achados = [];
  for (const [clientId, nome] of nomes) {
    const meus = abertos.filter((c) => c.clientId === clientId);
    const voltaram = await creditosComAulaDeVolta(nome, meus);
    for (const c of meus) if (voltaram.has(c.id)) achados.push({ ...c, clientName: nome });
  }
  let removidos = 0;
  for (const c of achados) {
    console.warn(`[reposição] crédito ${c.id} de ${c.clientName} — a aula de ${c.originDate} ${c.originTime} está de volta na agenda.`);
    if (corrigir) {
      await prisma.makeupCredit.delete({ where: { id: c.id } });
      removidos++;
    }
  }
  return { creditos: achados, removidos };
}

/* Aula extra: caminho separado da reposição — não consome nem gera crédito, e
   não ocupa vaga do teto semanal do plano (é aula ALÉM do plano, comprada).

   Dois caminhos, de propósito:
   • Portal  → `passe: true`. A aluna comprou pelo Pix antes de escolher o
     horário, então precisa ter um ExtraPass "pago" e não usado. É ele que vira
     o valor da aula — nada de aula extra de graça pela porta do portal.
   • Painel  → sem passe. É a cortesia que a Inêz combina no WhatsApp: entra
     confirmada, com valor 0, sem cobrança. */
async function marcarAulaExtra(client, slotId, opcoes = {}) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await prisma.$transaction(db => consumirAulaExtra(db, client, slotId, opcoes));
    } catch (e) {
      if (e.code !== "P2034") throw e;
      if (tentativa >= 2)
        throw Object.assign(new Error("A agenda foi atualizada. Confira os horários e tente novamente."), { code: 409 });
    }
  }
}

async function consumirAulaExtra(db, client, slotId, { forcar = false, passe = false }) {
  if (client.status === "cancelado")
    throw Object.assign(new Error("Inscrição cancelada. Chame a gente no WhatsApp."), { code: 403 });
  const t = todayISO();

  let pass = null;
  if (passe) {
    await exigirEmDia(client.id, db); // o passe pago não vence: espera a regularização
    pass = await passeExtraDisponivel(client.id, db);
    if (!pass)
      throw Object.assign(new Error("Você não tem aula extra paga para marcar. Compre uma no seu portal."), { code: 409 });
  }

  const slot = await db.slot.findUnique({ where: { id: Number(slotId) } });
  if (!slot) throw Object.assign(new Error("Horário não encontrado."), { code: 404 });
  if (slot.date < t) throw Object.assign(new Error("Escolha uma aula futura."), { code: 400 });
  // A janela da escala e o teto semanal não se aplicam: a aula extra é
  // justamente uma aula fora do plano, comprada à parte.
  await exigirRegras(client, slot, { forcar, ignorarJanela: true, ignorarTeto: true, db });
  const dup = await db.booking.findFirst({
    where: { slotId: slot.id, ...bookingWhere(client), status: { not: "cancelada" } },
  });
  if (dup) throw Object.assign(new Error("Você já tem essa aula marcada."), { code: 400 });
  if ((await occupancy(slot.id, db)) >= (slot.capacity || 1))
    throw Object.assign(new Error("Turma lotada."), { code: 409 });

  // Gasta o passe ANTES de criar a aula: dois cliques juntos não viram duas.
  if (pass) {
    const gasto = await db.extraPass.updateMany({ where: { id: pass.id, status: "pago" }, data: { status: "usado", usedAt: t } });
    if (!gasto.count) throw Object.assign(new Error("Esta aula extra acabou de ser usada. Atualize a tela. 💚"), { code: 409 });
  }

  const booking = await db.booking.create({
    data: {
      clientId: client.id, clientName: client.name, phone: client.phone || "", unit: slot.unit,
      date: slot.date, time: slot.time, prof: slot.prof || profFor(slot.unit),
      slotId: slot.id, status: "confirmada", value: pass ? pass.amountCents / 100 : 0, paid: true,
      paymentMethod: "Avulsa", paymentDate: t,
      /* Aula extra é aula ÚNICA, como a reposição: nasce fora de qualquer série
         para que nenhum "replicar/excluir os demais desta série" a alcance.
         Ela é comprada uma a uma — copiar seria dar aula que ninguém pagou. */
      seriesId: null,
    },
  });
  if (pass) await db.extraPass.update({ where: { id: pass.id }, data: { usedBookingId: booking.id } });
  return booking;
}

/* ===================== AULA EXTRA COMPRADA (ExtraPass) =====================
   A aluna paga primeiro e escolhe o horário depois. O passe é o comprovante
   dessa compra e só vira aula quando o Sicredi confirmar o Pix — por isso o
   calendário só abre com status "pago".

   Não gera crédito de reposição e não é devolvido: está escrito na tela da
   compra, e liberarAula() repete o aviso se ela cancelar a aula depois. */

// Passe já pago e ainda não usado — o mais antigo primeiro.
const passeExtraDisponivel = (clientId, db = prisma) =>
  db.extraPass.findFirst({ where: { clientId, status: "pago" }, orderBy: { createdAt: "asc" } });

// Cobrança pendente ainda esperando o Pix cair
const passeExtraPendente = (clientId) =>
  prisma.extraPass.findFirst({ where: { clientId, status: "pendente" }, orderBy: { createdAt: "desc" } });

// Como o crédito de reposição e a mensalidade, o txid é nosso e derivado do id.
const txidExtra = (id) => `FQCX${String(id).padStart(22, "0")}`;

/* Cria (ou reaproveita) a compra de uma aula extra e devolve o Pix.
   Reaproveitar a pendente é o que impede a aluna de encher o banco de cobranças
   ao tocar duas vezes no botão. */
async function comprarAulaExtra(client) {
  if (client.status === "cancelado")
    throw Object.assign(new Error("Inscrição cancelada. Chame a gente no WhatsApp."), { code: 403 });
  await exigirEmDia(client.id);
  const jaPago = await passeExtraDisponivel(client.id);
  if (jaPago) return { pass: jaPago, jaPago: true };

  const pendente = await passeExtraPendente(client.id);
  if (pendente?.pixCode) return { pass: pendente, jaPago: false };

  const valor = Number(SETTINGS.valorAvulsa) || 0;
  if (!valor) throw Object.assign(new Error("O valor da aula extra ainda não foi configurado. Chame a gente no WhatsApp."), { code: 400 });
  if (!sicrediConfigured())
    throw Object.assign(new Error("Pagamento por Pix indisponível no momento. Chame a gente no WhatsApp. 💚"), { code: 503 });
  const cpf = (client.cpf || "").replace(/\D/g, "");
  if (!cpf) throw Object.assign(new Error("Para gerar o Pix é preciso ter o CPF no cadastro. Chame a gente no WhatsApp. 💚"), { code: 400 });

  const amountCents = Math.round(valor * 100);
  // O registro nasce antes da cobrança porque o txid depende do id dele.
  const pass = pendente || (await prisma.extraPass.create({ data: { clientId: client.id, amountCents } }));
  const txid = txidExtra(pass.id);
  const cob = await createCharge({
    txid,
    name: client.name,
    cpf,
    amountCents: pass.amountCents,
    dueDate: addDays(todayISO(), 2),
    description: `Aula extra — ${client.name}`,
  });
  const atualizado = await prisma.extraPass.update({
    where: { id: pass.id },
    data: { txid, pixCode: extractPix(cob) },
  });
  return { pass: atualizado, jaPago: false };
}

/* ===================== AULA DE PRESENTE (AulaPresente) =====================
   A ADMIN dá na ficha; a aluna escolhe o horário no portal (ou a Inêz marca
   por ela). As regras e o porquê estão em regrasAula.js, junto de
   PGTO_PRESENTE — aqui só o banco. */

// O que a tela precisa de cada presente, com a situação do dia já resolvida.
const resumoPresente = (p, hoje = todayISO()) => ({
  id: p.id,
  clientId: p.clientId,
  situacao: situacaoPresente(p, hoje), // disponivel | usado | vencido | cancelado
  expiresOn: p.expiresOn,
  motivo: p.motivo || null,
  dadoPor: p.dadoPor || null,
  usedBookingId: p.usedBookingId,
  usedAt: p.usedAt,
  createdAt: p.createdAt,
});

const presentesDisponiveis = async (clientId, hoje = todayISO(), db = prisma) =>
  (await db.aulaPresente.findMany({ where: { clientId, status: "disponivel", expiresOn: { gte: hoje } } }))
    .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.id - b.id);

// Ela consegue abrir o portal para usar? Presente que ela não vê não é presente.
function motivoNaoPresentear(client) {
  if (!client) return "Aluna não encontrada.";
  if (client.status === "cancelado") return `${client.name} está com a inscrição cancelada — reative a ficha antes de dar o presente.`;
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return `O portal de ${client.name} ainda está fechado (pagamento da entrada não identificado) — ela não veria o presente.`;
  return "";
}

async function darAulasPresente(client, { quantidade = 1, motivo = "", quem = null } = {}) {
  const recusa = motivoNaoPresentear(client);
  if (recusa) throw Object.assign(new Error(recusa), { code: 409 });
  const n = parseInt(quantidade, 10);
  if (!(n >= 1 && n <= PRESENTE_MAX_POR_VEZ))
    throw Object.assign(new Error(`Escolha de 1 a ${PRESENTE_MAX_POR_VEZ} aulas de presente.`), { code: 400 });
  const hoje = todayISO();
  const expiresOn = validadePresente(hoje);
  const texto = String(motivo || "").trim().slice(0, 200) || null;
  const criados = [];
  for (let i = 0; i < n; i++) {
    criados.push(await prisma.aulaPresente.create({
      data: { clientId: client.id, expiresOn, motivo: texto, dadoPor: quem },
    }));
  }
  await anotarNaFicha(client.id,
    `🎁 ${fmtDiaBR(hoje)}: ${n === 1 ? "1 aula de presente" : `${n} aulas de presente`}` +
    `${quem ? ` (dada por ${quem})` : ""}, válida até ${fmtDiaBR(expiresOn)}${texto ? ` — ${texto}` : ""}. Ela escolhe o horário no portal.`);
  console.log(`[presente] ${client.name}: ${n} aula(s) de presente até ${expiresOn}${quem ? ` (por ${quem})` : ""}.`);
  return criados;
}

async function marcarAulaPresente(client, slotId, opcoes = {}) {
  try {
    return await prisma.$transaction(db => consumirAulaPresente(db, client, slotId, opcoes), { isolationLevel: "Serializable" });
  } catch (e) {
    if (e.code !== "P2034") throw e;
    throw Object.assign(new Error("A agenda foi atualizada. Confira os horários e tente novamente."), { code: 409 });
  }
}

async function consumirAulaPresente(db, client, slotId, { forcar = false, peloPortal = false, reservaAnteriorId = null } = {}) {
  if (client.status === "cancelado")
    throw Object.assign(new Error("Inscrição cancelada. Chame a gente no WhatsApp."), { code: 403 });
  if (peloPortal) await exigirEmDia(client.id, db);
  const t = todayISO();
  const slot = await db.slot.findUnique({ where: { id: Number(slotId) } });
  if (!slot) throw Object.assign(new Error("Horário não encontrado."), { code: 404 });
  if (slot.date < t) throw Object.assign(new Error("Escolha uma aula futura."), { code: 400 });

  const disponiveis = await presentesDisponiveis(client.id, t, db);
  if (!disponiveis.length)
    throw Object.assign(new Error("Você não tem aula de presente para marcar."), { code: 409 });
  const presente = presenteParaAula(disponiveis, slot.date, t);
  if (!presente) {
    const ultima = disponiveis.map((p) => p.expiresOn).sort().pop();
    throw Object.assign(new Error(`A sua aula de presente vale até ${fmtDiaBR(ultima)}. Escolha um horário até essa data. 💚`), { code: 409, codigo: "presente_validade" });
  }

  // Como a aula extra: fora do plano, então a janela da escala e o teto não valem.
  await exigirRegras(client, slot, { forcar, ignorarJanela: true, ignorarTeto: true, db });

  // O vínculo identifica o presente da aluna mesmo após uma mudança no cadastro.
  // Quando a escola devolve o presente, a reserva deixa de ter esse vínculo.
  const usados = peloPortal ? await db.aulaPresente.findMany({
    where: { clientId: client.id, status: "usado", usedBookingId: { not: null } },
    select: { usedBookingId: true },
  }) : [];
  const idsPresentesUsados = new Set(usados.map(p => p.usedBookingId));
  const reservas = await db.booking.findMany({
    where: { slotId: slot.id, OR: [
      { ...bookingWhere(client), status: { not: "cancelada" } },
      { id: { in: [...idsPresentesUsados] }, paymentMethod: PGTO_PRESENTE },
    ] },
    select: { id: true, status: true, paymentMethod: true, attendance: true },
    orderBy: { id: "desc" },
  });
  const ativas = reservas.filter(b => b.status !== "cancelada");
  const ativa = ativas[0];
  const usaPresente = b => b.paymentMethod === PGTO_PRESENTE && idsPresentesUsados.has(b.id);
  if (ativa && (ativas.length > 1 || ativa.status !== "confirmada" || ativa.attendance || !usaPresente(ativa)))
    throw Object.assign(new Error("Você já tem essa aula marcada."), { code: 400 });

  const anterior = ativa || reservas.find(usaPresente);
  if (reservaAnteriorId !== null && reservaAnteriorId !== anterior?.id)
    throw Object.assign(new Error("Sua reserva mudou. Confira a agenda antes de usar outro presente."), { code: 409 });

  // Uma substituição usa a própria vaga mesmo se a turma estiver lotada.
  if (!ativa && (await occupancy(slot.id, db)) >= (slot.capacity || 1))
    throw Object.assign(new Error("Turma lotada."), { code: 409 });

  if (anterior && reservaAnteriorId === null) {
    const aviso = ativa
      ? "Ao confirmar, sua reserva anterior será cancelada. O primeiro presente continuará usado e a nova reserva vai gastar mais um presente."
      : "Sua reserva anterior foi cancelada e o primeiro presente continua usado. A nova reserva vai gastar mais um presente.";
    throw Object.assign(new Error(aviso), { code: 409, codigo: "confirmar_novo_presente", reservaAnteriorId: anterior.id });
  }

  const reservado = await db.aulaPresente.updateMany({
    where: { id: presente.id, status: "disponivel" },
    data: { status: "usado", usedAt: t },
  });
  if (!reservado.count) throw Object.assign(new Error("Este presente acabou de ser usado. Atualize a tela. 💚"), { code: 409 });

  if (ativa) {
    await db.booking.update({
      where: { id: ativa.id },
      data: {
        status: "cancelada", liberada: true,
        creditoMotivo: "A reserva foi cancelada ao confirmar uma nova reserva para a mesma turma. O presente da primeira reserva continua usado.",
      },
    });
  }

  const booking = await db.booking.create({
    data: {
      clientId: client.id, clientName: client.name, phone: client.phone || "", unit: slot.unit,
      date: slot.date, time: slot.time, prof: slot.prof || profFor(slot.unit),
      slotId: slot.id, status: "confirmada", value: 0, paid: true,
      paymentMethod: PGTO_PRESENTE, paymentDate: t,
      // Aula única, como a reposição e a extra: nenhum lote alcança.
      seriesId: null,
    },
  });
  await db.aulaPresente.update({ where: { id: presente.id }, data: { usedBookingId: booking.id } });
  return booking;
}

/* A ESCOLA desfez a aula de presente (excluiu, desmarcou a turma, cancelou no
   painel): o presente volta. Se já passou da validade, volta como vencido — a
   situação é pela data, então não há nada a fazer além de soltar a aula.
   Quem desiste é a aluna não passa por aqui (regra 4: não há remarcação). */
async function devolverPresente(bookingId) {
  const p = await prisma.aulaPresente.findFirst({ where: { usedBookingId: bookingId } });
  if (!p) return null;
  return prisma.aulaPresente.update({
    where: { id: p.id },
    data: { status: "disponivel", usedBookingId: null, usedAt: null },
  });
}

// Se a aula de reposição foi cancelada/excluída, o crédito volta para a aluna
// (desde que ainda esteja na validade).
async function devolverCredito(bookingId) {
  const c = await prisma.makeupCredit.findFirst({ where: { usedBookingId: bookingId } });
  if (!c) return null;
  if (c.expiresOn < todayISO()) return null; // já venceu: não ressuscita
  return prisma.makeupCredit.update({ where: { id: c.id }, data: { usedBookingId: null, usedAt: null } });
}

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((e) => {
    console.error(e);
    res.status(e.status || 500).json({ error: e.message, ...(e.code === "AUDIT_REASON_REQUIRED" ? { code: e.code } : {}) });
  });

/* ---------- configurações (linha única id=1, cache em memória) ---------- */
/* Taxa de matrícula: saiu em 28/08/2026 (diluída na mensalidade) e VOLTOU em
   01/09/2026, agora como parcela separada e visível — R$ 20 somados à 1ª
   mensalidade da aluna nova, uma vez só. Zerar o campo desliga a taxa. */
const PRECOS_PADRAO = { valorPlano1x: 120, valorPlano2x: 200, valorPlano3x: 320, valorPlano4x: 400, valorAvulsa: 40, duracaoAulaMin: 120, taxaMatricula: 20 };
let SETTINGS = { valorPadrao: VALOR_PADRAO, capacidadePadrao: CAPACITY_PADRAO, units: UNITS, profs: PROFS, horarioFunc: "", pixKey: "", pixName: "", mensalidadeValor: 0, vencimentoDia: 10, pixExpira: false, cobrarEncargos: false, geracaoAuto: false, waAvisosAuto: false, ...PRECOS_PADRAO };
async function loadSettings() {
  let s = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!s) s = await prisma.settings.create({ data: { id: 1 } });
  SETTINGS = {
    valorPadrao: s.valorPadrao,
    capacidadePadrao: s.capacidadePadrao,
    units: JSON.parse(s.units || "[]"),
    profs: JSON.parse(s.profs || "[]"),
    horarioFunc: s.horarioFunc || "",
    horarioUnidades: s.horarioUnidades ? (() => { try { return JSON.parse(s.horarioUnidades); } catch { return {}; } })() : {},
    pixKey: s.pixKey || "",
    pixName: s.pixName || "",
    mensalidadeValor: s.mensalidadeValor ?? 0,
    vencimentoDia: s.vencimentoDia ?? 10,
    valorPlano1x: s.valorPlano1x ?? PRECOS_PADRAO.valorPlano1x,
    valorPlano2x: s.valorPlano2x ?? PRECOS_PADRAO.valorPlano2x,
    valorPlano3x: s.valorPlano3x ?? PRECOS_PADRAO.valorPlano3x,
    valorPlano4x: s.valorPlano4x ?? PRECOS_PADRAO.valorPlano4x,
    valorAvulsa: s.valorAvulsa ?? PRECOS_PADRAO.valorAvulsa,
    duracaoAulaMin: s.duracaoAulaMin ?? PRECOS_PADRAO.duracaoAulaMin,
    /* `?? padrão` só cobre a coluna AUSENTE (banco antigo). Taxa gravada como 0
       é escolha da Inêz — "desligar a taxa" — e tem que sobreviver ao reload. */
    taxaMatricula: s.taxaMatricula ?? PRECOS_PADRAO.taxaMatricula,
    // Travas de cobrança: ausentes (banco antigo) = desligadas.
    pixExpira: s.pixExpira ?? false,
    cobrarEncargos: s.cobrarEncargos ?? false,
    geracaoAuto: s.geracaoAuto ?? false,
    waAvisosAuto: s.waAvisosAuto ?? false,
  };
  return SETTINGS;
}

/* ---------- feriados (cache em memória, como as configurações) ----------
   EM FERIADO NÃO HÁ AULA. É regra da escola, não preferência: nenhum horário é
   criado na data, nenhuma reserva é aceita — painel, portal e WhatsApp — e a
   replicação semanal pula o dia.

   O cache existe porque a checagem roda em todo caminho de marcação. Ele é
   recarregado sempre que a Inêz mexe na lista, e o calendário cobre o ano
   passado, o atual e os dois seguintes: a replicação de 52 semanas atravessa a
   virada do ano. */
let FERIADOS = {}; // nacionais + manuais globais (compatibilidade)
let FERIADOS_POR_UNIDADE = {};
let FERIADOS_BASE_POR_UNIDADE = {};
let ABERTURAS_FERIADO = [];
let FERIADOS_MANUAIS = []; // linhas da tabela Holiday — é delas que sai o recesso
let FERIADOS_OFICIAIS_POR_UNIDADE = {}; // nacionais + municipais, sem nada cadastrado
async function loadFeriados() {
  const [manuais, aberturas] = await Promise.all([
    prisma.holiday.findMany({ orderBy: { date: "asc" } }),
    prisma.holidayOverride.findMany({ where: { hasClasses: true }, orderBy: { date: "asc" } }),
  ]);
  FERIADOS_MANUAIS = manuais;
  const anos = anosDoCalendario(todayISO());
  const unidades = SETTINGS.units?.length ? SETTINGS.units : UNITS;
  FERIADOS = calendarioFeriados(anos, manuais);
  FERIADOS_POR_UNIDADE = {};
  FERIADOS_BASE_POR_UNIDADE = {};
  ABERTURAS_FERIADO = aberturas;
  FERIADOS_OFICIAIS_POR_UNIDADE = {};
  for (const unidade of unidades) {
    FERIADOS_OFICIAIS_POR_UNIDADE[unidade] = calendarioFeriados(anos, [], unidade);
    const cal = calendarioFeriados(anos, manuais, unidade);
    FERIADOS_BASE_POR_UNIDADE[unidade] = { ...cal };
    for (const a of aberturas) if (a.unit === unidade) delete cal[a.date];
    FERIADOS_POR_UNIDADE[unidade] = cal;
  }
  return FERIADOS_POR_UNIDADE;
}
// "Natal" | "" — o nome do feriado naquele dia
const feriadoNoDia = (date, unit) => feriadoDe(unit ? FERIADOS_POR_UNIDADE[unit] : FERIADOS, date);
// Recesso = a escola fechou por decisão própria; a aula vira crédito (ver feriados.js).
// Só vale enquanto o dia está fechado: com "Terá aula" ligado não há o que compensar.
// Feriado oficial dentro do recesso (o Natal) continua sem crédito.
const recessoNoDia = (date, unit) =>
  !!feriadoNoDia(date, unit) && recessoDe(FERIADOS_MANUAIS, date, unit, FERIADOS_OFICIAIS_POR_UNIDADE[unit]);
/* Reativar a aluna ou desfazer a exclusão recria as aulas guardadas. As que
   caem num dia que entrou em feriado ou recesso depois não voltam: o histórico
   (já passou, ou teve chamada) volta igual; aula futura em dia fechado, não. */
const fechadoParaRestaurar = (b) => !b?.attendance && String(b?.date || "") >= todayISO() && !!feriadoNoDia(b.date, b.unit);
/* Recusa pronta para as rotas: devolve true quando já respondeu 409.
   Uso: `if (barrarFeriado(res, date)) return;` */
function barrarFeriado(res, date, unit) {
  const nome = feriadoNoDia(date, unit);
  if (!nome) return false;
  res.status(409).json({ error: recusaFeriado(nome, date), feriado: nome, date });
  return true;
}

/* Planos de mensalista: 1x a 4x por semana (Vitor, 23/09/2026 — 3x e 4x
   entraram nesse dia). 3x e 4x são SÓ para mensalista fixo: a escala continua
   com 1x e 2x, porque as regras dela (janela de marcação, teto de 4/8 aulas no
   mês) só foram desenhadas para esses dois. As telas públicas (/agendar,
   WhatsApp, portal) também seguem oferecendo só 1x e 2x — 3x e 4x a Inêz
   matricula pelo painel. */
const FREQS_PLANO = [1, 2, 3, 4];
const FREQ_MAX_ESCALA = 2;
// Frequência válida do plano; qualquer outra coisa vira 1x (como sempre foi).
const freqDoPlano = (v) => (FREQS_PLANO.includes(Number(v)) ? Number(v) : 1);
const erroEscalaSoAte2x = (freq, tipo) =>
  tipo === "escala" && freq > FREQ_MAX_ESCALA
    ? Object.assign(new Error(`O plano de ${freq}x por semana é só para mensalista fixo. Na escala, os planos são 1x ou 2x por semana.`), { code: 400 })
    : null;

// Preços derivados do plano do aluno
const valorDoPlano = (freq) => SETTINGS[`valorPlano${freqDoPlano(freq)}x`];

/* ===================== O PRIMEIRO PAGAMENTO DA ALUNA NOVA =====================
   Vitor, 01/09/2026: toda aluna nova paga a taxa de matrícula ALÉM da
   mensalidade, uma vez só. Da segunda cobrança em diante é só a mensalidade.

   Três funções em vez de uma soma solta pelo código porque as três partes têm
   destinos diferentes e não podem se misturar:

   • `valorDoPlano(freq)` — a MENSALIDADE. É o que vira a fatura do mês no
     financeiro, e é o que a aluna recebe de volta se desistir depois da 1ª aula.
   • `taxaMatriculaAtual()` — a TAXA. Não entra na fatura e NÃO é devolvida
     (decisão do Vitor em 01/09/2026); o texto avisa isso antes do pagamento.
   • `valorPrimeiroPagamento(freq)` — a soma, que é o que o Pix cobra.

   Somar "+20" na hora de criar a cobrança e depois esquecer de descontar na hora
   de registrar a mensalidade é exatamente o erro que faria o financeiro da
   escola inflar R$ 20 por aluna nova, todo mês, para sempre. Por isso a reserva
   guarda o que cobrou (Booking.taxaMatricula) e `mensalidadeDaReserva()` é o
   único caminho para voltar da soma à mensalidade.

   As contas em si vivem em regrasAula.js (`primeiroPagamento` e
   `mensalidadeDoPagamento`), com o teste que prende o par. */
const taxaMatriculaAtual = () => Math.max(0, Number(SETTINGS.taxaMatricula) || 0);
const valorPrimeiroPagamento = (freq) =>
  primeiroPagamento({ mensalidade: valorDoPlano(freq), taxa: taxaMatriculaAtual() });
/* Quanto daquele pagamento foi MENSALIDADE. Lê a taxa gravada NA RESERVA, nunca
   a das Configurações: mudar a taxa hoje não pode reescrever o que uma aluna
   pagou no mês passado. Reserva antiga (taxa null) é toda mensalidade — é o que
   mantém certo o histórico de quem se matriculou entre 28/08 e 01/09. */
const mensalidadeDaReserva = (b) =>
  mensalidadeDoPagamento({ pago: b?.value, taxa: b?.taxaMatricula });
// "R$ 120,00" — as mensagens do WhatsApp são texto puro, sem componente de tela.
const moedaBR = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// "120,00" — nos templates o "R$" já está escrito no texto aprovado.
const reaisBR = (v) => Number(v || 0).toFixed(2).replace(".", ",");
const primeiroNome = (n) => String(n || "").trim().split(/\s+/)[0] || "";

/* CPF: dígitos verificadores, não só o tamanho. O Sicredi recusa a cobrança com
   CPF inválido, e recusar aqui é muito melhor do que a aluna descobrir depois de
   digitar tudo e ficar sem Pix. */
function cpfValido(cpf) {
  const d = onlyDigits(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (ate) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * (ate + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/* Marca gravada no `paymentMethod` da reserva da aula de matrícula. Ela diz que
   aquele dinheiro é a 1ª MENSALIDADE da aluna — o que a matricula — e não o
   pagamento de uma aula avulsa. "Matrícula" é o rótulo antigo, de quando existia
   a taxa de R$20 separada; continua reconhecido para as reservas que já estão
   no banco, mas nenhuma nova nasce com ele. */
const MARCA_MATRICULA = "1ª mensalidade";
const MARCAS_MATRICULA = [MARCA_MATRICULA, "Matrícula"];
const ehPagamentoDeMatricula = (m) => MARCAS_MATRICULA.includes(m);
// Fim da aula ('HH:MM'), a partir do início + duração configurada
function fimDaAula(time, dur = SETTINGS.duracaoAulaMin) {
  const mm = String(time || "").match(/(\d{1,2}):(\d{2})/);
  if (!mm) return "";
  const t = Number(mm[1]) * 60 + Number(mm[2]) + (Number(dur) || 120);
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
// Duas aulas de mesma unidade/dia se sobrepõem? (compara em minutos)
function haChoque(timeA, timeB, dur = SETTINGS.duracaoAulaMin) {
  const min = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const a = min(timeA), b = min(timeB);
  return a < b + dur && b < a + dur;
}

/* ---------- estado completo (usado pelo frontend) ---------- */
app.get(
  "/api/state",
  wrap(async (req, res) => {
    await sincronizarLeadsPagos().catch((e) => console.warn("[api/state] sincronizarLeadsPagos:", e.message));
    /* Etapas do funil em dia para os avisos (no máximo uma vez por minuto).
       Sem esperar: a carga inicial do funil, no primeiro boot, cria centenas
       de linhas — o painel não pode ficar em "Carregando…" por causa disso. */
    sincronizarFunilSePreciso();
    const [clients, slots, bookings, invoices, makeups, precos, presentes, waRecebidas, pixAlertas, funilAvisos] = await Promise.all([
      prisma.client.findMany({ orderBy: { name: "asc" } }),
      prisma.slot.findMany({ include: { waitlist: true }, orderBy: [{ date: "asc" }, { time: "asc" }] }),
      prisma.booking.findMany({ orderBy: [{ date: "asc" }, { time: "asc" }] }),
      prisma.invoice.findMany({ orderBy: [{ competencia: "desc" }, { createdAt: "desc" }] }),
      prisma.makeupCredit.findMany({ orderBy: { createdAt: "desc" } }),
      // valores combinados mês a mês (desconto/promoção) — a tela precisa deles
      // para mostrar o valor certo de meses que ainda não têm boleto gerado
      prisma.monthlyPrice.findMany({ orderBy: { competencia: "asc" } }),
      prisma.aulaPresente.findMany({ orderBy: { createdAt: "desc" } }),
      // mensagens do WhatsApp que pedem gente (aparecem nas notificações)
      prisma.waRecebida.findMany({
        where: { createdAt: { gt: new Date(Date.now() - 14 * 86400_000) } },
        orderBy: { createdAt: "desc" }, take: 300,
      }),
      // Pix que caiu sem destino (pago em dobro, turma lotada…) até alguém resolver
      prisma.pixAlerta.findMany({ where: { resolvidoAt: null }, orderBy: { createdAt: "desc" }, take: 100 }),
      avisosDoFunil(),
    ]);
    const hoje = todayISO();
    res.json(filterState({
      /* `feriados` é o calendário já resolvido ({ 'YYYY-MM-DD': nome }): a tela
         não recalcula Páscoa nem junta lista manual, só consulta o dia. */
      meta: {
        ...SETTINGS,
        multaAtraso: MULTA_ATRASO_REAIS,
        jurosDia: JUROS_DIA_PERCENTUAL,
        feriados: FERIADOS,
        feriadosPorUnidade: FERIADOS_POR_UNIDADE,
        feriadosBasePorUnidade: FERIADOS_BASE_POR_UNIDADE,
        aberturasFeriado: ABERTURAS_FERIADO.map(({ date, unit }) => ({ date, unit })),
      },
      access: req.admin ? access.safeUser(req.admin) : null,
      clients: clients.map(({ pin, ...c }) => ({ ...c, tags: parseTags(c.tags), hasPin: !!pin })),
      slots,
      bookings,
      // cada mensalidade já vem com a conta do atraso pronta para a tela
      invoices: invoices.map(comEncargos),
      makeups,
      precos,
      // aulas de presente, com a situação do dia (vencido não é gravado)
      presentes: presentes.map((p) => resumoPresente(p, hoje)),
      waRecebidas,
      pixAlertas,
      // funil de leads: retornos marcados para hoje (ou atrasados) e leads novas
      funilAvisos,
    }, req.admin));
  })
);

/* ---------- SLOTS ---------- */
app.post(
  "/api/slots",
  wrap(async (req, res) => {
    const { unit, prof, date, capacity, weeks, dates, baseSlotId } = req.body;
    if (!unit || !req.body.time) return res.status(400).json({ error: "unit e time são obrigatórios" });
    /* Normaliza na porta de entrada, como o PATCH já fazia: o horário guardado
       é sempre 'HH:MM'. Sem isso, um "9:00" ou "09:00:00" entra no banco e volta
       para morder em toda comparação de hora — e na coluna de 5 caracteres do
       crédito de reposição. */
    const time = hhmm(req.body.time);
    if (!time) return res.status(400).json({ error: "Horário inválido — use HH:MM." });
    const cap = Math.max(1, parseInt(capacity, 10) || SETTINGS.capacidadePadrao);
    // O frontend pode mandar uma lista de datas já calculada (criação com dias
    // da semana / replicação). Como fallback, usa date + weeks (repetição semanal).
    let targets = [];
    if (Array.isArray(dates) && dates.length) {
      targets = dates;
    } else {
      if (!date) return res.status(400).json({ error: "date é obrigatório" });
      const n = Math.max(1, parseInt(weeks, 10) || 1);
      for (let i = 0; i < n; i++) targets.push(addDays(date, i * 7));
    }
    // normaliza: só 'YYYY-MM-DD' válidas, sem duplicatas, em ordem
    targets = [...new Set(targets.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    // Cadastro replicado: horários criados juntos ganham um seriesId em comum,
    // para a exclusão poder oferecer "excluir também os demais". Na replicação de
    // um horário existente (baseSlotId), o horário original entra na mesma série.
    const base = baseSlotId ? await prisma.slot.findUnique({ where: { id: Number(baseSlotId) } }) : null;
    let seriesId = base?.seriesId || null;
    if (!seriesId && (targets.length > 1 || base)) {
      seriesId = crypto.randomUUID();
      if (base) await prisma.slot.update({ where: { id: base.id }, data: { seriesId } });
    }
    // As aulas duram SETTINGS.duracaoAulaMin: duas turmas na mesma unidade não
    // podem se sobrepor (ex.: 09:00 e 10:00 com aula de 2h).
    const created = [], conflitos = [], feriados = [];
    for (const d of targets) {
      /* Feriado: a escola não abre, então o horário nem nasce. Numa criação de
         uma data só isso vira recusa; num cadastro de várias semanas o dia é
         pulado e volta em `feriados`, para a tela dizer quais ficaram de fora —
         pular em silêncio é como a regra do sábado sumiu da vista em agosto. */
      const nomeFeriado = feriadoNoDia(d, unit);
      if (nomeFeriado) { feriados.push({ date: d, nome: nomeFeriado }); continue; }
      const doDia = await prisma.slot.findMany({ where: { date: d, unit } });
      const existente = doDia.find((s) => s.time === time);
      if (existente) {
        /* Numa replicação, o horário de destino pode já existir. Ele continua
           sendo a mesma turma, mas precisa receber a CAPACIDADE TOTAL da turma
           base — usar a ocupação atual (ou conservar um limite antigo) produz
           exatamente o 8/8, 9/9 visto na agenda quando a origem era 16. */
        if (base && existente.capacity !== cap) {
          await prisma.slot.update({ where: { id: existente.id }, data: { capacity: cap } });
        }
        continue;
      }
      const choque = doDia.find((s) => haChoque(s.time, time));
      if (choque) {
        conflitos.push({ date: d, time, conflitaCom: choque.time });
        continue;
      }
      const slot = await prisma.slot.create({
        data: { unit, prof: (prof && String(prof).trim()) || null, date: d, time, capacity: cap, seriesId },
      });
      created.push(slot);
    }
    // Pediu UM dia só, e ele é feriado: recusa explícita, não uma lista vazia.
    if (!created.length && feriados.length === 1 && targets.length === 1)
      return res.status(409).json({
        error: recusaFeriado(feriados[0].nome, feriados[0].date),
        feriado: feriados[0].nome, date: feriados[0].date,
      });
    res.json({ created, conflitos, feriados });
  })
);

/* ---------- replicar a TURMA INTEIRA (horário + alunas) ----------
   O "Replicar" antigo (POST /api/slots com baseSlotId) só copia o horário vazio.
   Aqui a Inêz repete a turma como ela está: mesma unidade, hora e capacidade E
   as mesmas alunas, nas próximas N semanas (mesmo dia da semana).

   O que NÃO é copiado, de propósito:
   • reposição — é aula paga com crédito; repetir consumiria créditos da aluna;
   • matrícula (a 1ª aula) — é uma só na vida da aluna;
   • aluna com cadastro cancelado — saiu do curso.
   Regras do mensalista (teto da semana / janela da escala) continuam valendo:
   quem não pode entra na lista de "pulados", com o motivo.

   As cópias nascem sempre NÃO PAGAS: aula do plano entra `confirmada` (como no
   agendamento em lote do mensalista, já coberta pela mensalidade) e as demais
   entram `aguardando`, para a Inêz cobrar aula a aula. */
app.post(
  "/api/slots/:id/replicate",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const base = await prisma.slot.findUnique({ where: { id } });
    if (!base) return res.status(404).json({ error: "Horário não encontrado." });

    const semanas = Math.min(52, Math.max(1, parseInt(req.body?.weeks, 10) || 1));
    const comAlunas = req.body?.alunas !== false; // padrão: leva as alunas junto
    const hoje = todayISO();

    // uma série em comum para o "excluir todos" continuar enxergando o conjunto
    let seriesId = base.seriesId;
    if (!seriesId) {
      seriesId = crypto.randomUUID();
      await prisma.slot.update({ where: { id: base.id }, data: { seriesId } });
    }

    // quem vai junto: reservas ativas da turma de origem, menos as que por
    // natureza não se repetem (reposição = crédito da aluna, matrícula = a 1ª
    // aula é uma só). Ficam de fora uma vez, não semana a semana.
    const ativas = comAlunas
      ? await prisma.booking.findMany({ where: { slotId: id, status: { not: "cancelada" } } })
      : [];
    const nomesAtivos = [...new Set(ativas.map((b) => b.clientName))];
    const fichas = nomesAtivos.length ? await prisma.client.findMany({ where: { name: { in: nomesAtivos } } }) : [];
    const fichaDe = (booking) => resolveBookingClient(booking, fichas);
    const naoReplicavel = (b) => ehReposicao(b) || b.paymentMethod === PGTO_EXTRA || b.paymentMethod === PGTO_PRESENTE ||
      ehPagamentoDeMatricula(b.paymentMethod) || !podeReplicarMensalista(fichaDe(b));
    const origem = ativas.filter((b) => !naoReplicavel(b));
    const naoReplicadas = ativas.filter(naoReplicavel).map((b) => ({
      clientName: b.clientName,
      motivo: ehReposicao(b)
        ? "reposição não é replicada (aula única)"
        : b.paymentMethod === PGTO_EXTRA
          ? "aula extra não é replicada (aula única)"
          : b.paymentMethod === PGTO_PRESENTE
          ? "aula de presente não é replicada (aula única)"
          : ehPagamentoDeMatricula(b.paymentMethod)
            ? "aula de matrícula não é replicada (aula única)"
            : !podeReplicarMensalista(fichaDe(b))
              ? "mensalista de escala marca cada aula individualmente"
              : "não replicável",
    }));
    const nomes = [...new Set(origem.map((b) => b.clientName))];
    // aulas já marcadas de todas elas (para o teto semanal enxergar o que vamos criando)
    const agenda = nomes.length
      ? await prisma.booking.findMany({ where: { clientName: { in: nomes }, status: { not: "cancelada" } } })
      : [];

    const slotsCriados = [], aulasCriadas = [], conflitos = [];
    const pulos = []; // { date, clientName, motivo }

    for (let i = 1; i <= semanas; i++) {
      const date = addDays(base.date, i * 7);
      /* Feriado: a semana é pulada inteira — nem o horário, nem as alunas. Entra
         em `pulos` com o nome do feriado, para a Inêz ver por que aquela semana
         não veio e remarcar a turma noutro dia se quiser. */
      const nomeFeriado = feriadoNoDia(date, base.unit);
      if (nomeFeriado) {
        pulos.push({ date, clientName: "", motivo: `feriado (${nomeFeriado}) — a escola não abre` });
        continue;
      }
      // 1) o horário: reaproveita o que já existe, cria se faltar
      const doDia = await prisma.slot.findMany({ where: { date, unit: base.unit } });
      let alvo = doDia.find((s) => s.time === base.time);
      if (!alvo) {
        const choque = doDia.find((s) => haChoque(s.time, base.time));
        if (choque) { conflitos.push({ date, time: base.time, conflitaCom: choque.time }); continue; }
        alvo = await prisma.slot.create({
          data: { unit: base.unit, prof: base.prof, date, time: base.time, capacity: base.capacity, seriesId },
        });
        slotsCriados.push(alvo);
      } else {
        const patch = {};
        if (!alvo.seriesId) patch.seriesId = seriesId;
        if (alvo.capacity !== base.capacity) patch.capacity = base.capacity;
        if (Object.keys(patch).length) {
          alvo = await prisma.slot.update({ where: { id: alvo.id }, data: patch });
        }
      }

      // 2) as alunas
      for (const b of origem) {
        const ficha = fichaDe(b);
        if (ficha?.status === "cancelado") {
          pulos.push({ date, clientName: b.clientName, motivo: "cadastro cancelado" });
          continue;
        }
        const sit = await situacaoNaTurma(alvo.id, ficha || b.clientName);
        if (sit?.tipo === "ativa") continue; // silencioso: já estava marcada
        /* Liberada NÃO é silencioso: a Inêz precisa ver que aquela semana ficou
           de fora porque a aluna desmarcou, e não por falha da replicação. */
        if (sit?.tipo === "liberada") {
          pulos.push({ date, clientName: b.clientName, motivo: sit.motivo });
          continue;
        }
        if (turmaFechada(alvo)) {
          pulos.push({ date, clientName: b.clientName, motivo: "turma fechada pela escola" });
          continue;
        }
        if ((await occupancy(alvo.id)) >= alvo.capacity) {
          pulos.push({ date, clientName: b.clientName, motivo: "turma lotada" });
          continue;
        }
        // a janela da escala não se aplica: quem marca aqui é a Inêz, em lote
        const r = checarRegras(ficha, { date, time: alvo.time, unit: alvo.unit }, {
          hoje,
          aulasAtivas: ficha ? agenda.filter(booking => resolveBookingClient(booking, fichas)?.id === ficha.id) : [],
          ignorarJanela: true,
          ignorarTeto: true,
        });
        if (!r.ok) { pulos.push({ date, clientName: b.clientName, motivo: r.motivo }); continue; }

        /* Rede de segurança da invariante: `origem` já tirou as reposições lá em
           cima, mas quem alterar o filtro um dia não vai reler este laço. Uma
           reposição copiada é uma aula que nenhum crédito pagou. */
        if (ehReposicao(b)) {
          pulos.push({ date, clientName: b.clientName, motivo: "reposição é aula única — não se replica" });
          continue;
        }
        if (b.paymentMethod === PGTO_PRESENTE) {
          pulos.push({ date, clientName: b.clientName, motivo: "aula de presente é aula única — não se replica" });
          continue;
        }

        const nova = await prisma.booking.create({
          data: {
            clientId: ficha?.id ?? b.clientId,
            clientName: b.clientName,
            phone: b.phone || "",
            unit: alvo.unit,
            date: alvo.date,
            time: alvo.time,
            prof: alvo.prof,
            slotId: alvo.id,
            seriesId,
            // aula do plano nasce confirmada (é o que o lote do mensalista faz —
            // ela já está paga pela mensalidade); as demais entram aguardando
            status: (b.paymentMethod || "") === PGTO_PLANO ? "confirmada" : "aguardando",
            value: b.value,
            paid: false,
            paymentMethod: b.paymentMethod || null,
          },
        });
        aulasCriadas.push(nova);
        agenda.push(nova); // conta no teto das próximas semanas
      }
    }

    res.json({
      slots: slotsCriados.length,
      aulas: aulasCriadas.length,
      alunasPorSemana: origem.length,
      conflitos,
      pulos,
      naoReplicadas, // reposição / matrícula — informado uma vez só
    });
  })
);

/* ---------- REPLICAÇÃO ÚNICA DA AGENDA ----------
   Um endpoint para os quatro alcances do botão da ADMIN: turma, dia, semana e
   mês. Turma/dia/semana avançam semanalmente; mês preserva o ordinal do dia da
   semana (ex.: 2ª terça do mês vira a 2ª terça do mês seguinte).

   Só aulas REGULARES de mensalistas FIXAS acompanham a turma. Mensalistas de
   escala, reposição, extra, matrícula e avulsa são sempre unitárias. */
function inicioDaSemanaISO(date) {
  const d = new Date(date + "T00:00Z");
  return addDays(date, -((d.getUTCDay() + 6) % 7));
}
function mesmaPosicaoNoMes(date, meses) {
  const d = new Date(date + "T00:00Z");
  const dow = d.getUTCDay();
  const ordinal = Math.ceil(d.getUTCDate() / 7);
  const alvoMes = addMonthsISO(date.slice(0, 7) + "-01", meses);
  const primeiro = new Date(alvoMes + "T00:00Z");
  const dia = 1 + ((dow - primeiro.getUTCDay() + 7) % 7) + (ordinal - 1) * 7;
  const ultimo = new Date(Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() + 1, 0)).getUTCDate();
  return dia <= ultimo ? `${alvoMes.slice(0, 8)}${String(dia).padStart(2, "0")}` : null;
}

app.post("/api/agenda/replicate", wrap(async (req, res) => {
  const scope = ["class", "day", "week", "month"].includes(req.body?.scope) ? req.body.scope : "class";
  const repetitions = Math.min(scope === "month" ? 24 : 52, Math.max(1, parseInt(req.body?.repetitions, 10) || 1));
  const sourceDate = String(req.body?.date || "").slice(0, 10);
  const unit = String(req.body?.unit || "");
  const slotId = Number(req.body?.slotId);
  const withStudents = req.body?.withStudents !== false;
  const filtroUnidade = unit && unit !== "Todas" ? { unit } : {};

  let fontes = [];
  if (scope === "class") {
    if (!Number.isInteger(slotId)) return res.status(400).json({ error: "Escolha a turma que será replicada." });
    const slot = await prisma.slot.findUnique({ where: { id: slotId } });
    if (slot) fontes = [slot];
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)) {
    return res.status(400).json({ error: "Informe a data-base da replicação." });
  } else if (scope === "day") {
    fontes = await prisma.slot.findMany({ where: { date: sourceDate, ...filtroUnidade }, orderBy: { time: "asc" } });
  } else if (scope === "week") {
    const ini = inicioDaSemanaISO(sourceDate);
    fontes = await prisma.slot.findMany({
      where: { date: { gte: ini, lte: addDays(ini, 6) }, ...filtroUnidade },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    });
  } else {
    fontes = await prisma.slot.findMany({
      where: { date: { startsWith: sourceDate.slice(0, 7) }, ...filtroUnidade },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    });
  }
  if (!fontes.length) return res.status(404).json({ error: "Não há horários no período escolhido para replicar." });

  const seriesSlot = new Map();
  const seriesBooking = new Map();
  const capacidadesAlteradas = new Set();
  const resultado = { scope, repetitions, fontes: fontes.length, slots: 0, aulas: 0, capacidades: 0, pulos: [], feriados: [] };
  const reservasOrigem = withStudents ? await prisma.booking.findMany({
    where: { slotId: { in: fontes.map((s) => s.id) }, status: { not: "cancelada" }, paymentMethod: PGTO_PLANO },
  }) : [];
  const nomesOrigem = [...new Set(reservasOrigem.map((b) => b.clientName))];
  const clientesOrigem = nomesOrigem.length
    ? await prisma.client.findMany({ where: { name: { in: nomesOrigem } } })
    : [];
  const clienteOrigemDe = (booking) => resolveBookingClient(booking, clientesOrigem);

  for (let n = 1; n <= repetitions; n++) {
    for (const fonte of fontes) {
      const date = scope === "month" ? mesmaPosicaoNoMes(fonte.date, n) : addDays(fonte.date, n * 7);
      if (!date) {
        resultado.pulos.push({ date: "", unit: fonte.unit, motivo: "esta ocorrência não existe no mês de destino" });
        continue;
      }
      const nomeFeriado = feriadoNoDia(date, fonte.unit);
      if (nomeFeriado) {
        resultado.feriados.push({ date, unit: fonte.unit, nome: nomeFeriado });
        continue;
      }
      const capacidadeFonte = fonte.capacity || SETTINGS.capacidadePadrao;
      const doDia = await prisma.slot.findMany({ where: { date, unit: fonte.unit } });
      let alvo = doDia.find((s) => hhmm(s.time) === hhmm(fonte.time));
      if (!alvo) {
        const choque = doDia.find((s) => haChoque(hhmm(s.time), hhmm(fonte.time)));
        if (choque) {
          resultado.pulos.push({ date, unit: fonte.unit, motivo: `conflito com ${hhmm(choque.time)}` });
          continue;
        }
        let sid = fonte.seriesId || seriesSlot.get(fonte.id);
        if (!sid) { sid = crypto.randomUUID(); seriesSlot.set(fonte.id, sid); }
        alvo = await prisma.slot.create({
          data: {
            date,
            time: hhmm(fonte.time),
            unit: fonte.unit,
            prof: fonte.prof || null,
            capacity: capacidadeFonte,
            seriesId: sid,
          },
        });
        resultado.slots++;
      } else if (alvo.capacity !== capacidadeFonte) {
        /* Replicar substitui a configuração da turma de destino pela turma-base.
           A capacidade é o total de vagas da turma, nunca a quantidade de alunas
           que já estão nela. */
        alvo = await prisma.slot.update({
          where: { id: alvo.id },
          data: { capacity: capacidadeFonte },
        });
        capacidadesAlteradas.add(alvo.id);
      }
      if (!withStudents) continue;
      const reservas = reservasOrigem.filter((b) => b.slotId === fonte.id);
      for (const b of reservas) {
        const ficha = clienteOrigemDe(b);
        if (!podeReplicarMensalista(ficha)) {
          resultado.pulos.push({
            date,
            unit: fonte.unit,
            clientName: b.clientName,
            motivo: "mensalista de escala marca cada aula individualmente",
          });
          continue;
        }
        const sit = await situacaoNaTurma(alvo.id, ficha || b.clientName);
        if (sit?.tipo === "ativa") continue;
        if (sit?.tipo === "liberada") {
          resultado.pulos.push({ date, unit: fonte.unit, clientName: b.clientName, motivo: sit.motivo });
          continue;
        }
        if (turmaFechada(alvo)) {
          resultado.pulos.push({ date, unit: fonte.unit, clientName: b.clientName, motivo: "turma fechada pela escola" });
          continue;
        }
        if ((await occupancy(alvo.id)) >= (alvo.capacity || 1)) {
          resultado.pulos.push({ date, unit: fonte.unit, clientName: b.clientName, motivo: "turma lotada" });
          continue;
        }
        const chaveSerie = `${b.seriesId || b.id}|${b.clientName}`;
        if (!seriesBooking.has(chaveSerie)) seriesBooking.set(chaveSerie, b.seriesId || crypto.randomUUID());
        await prisma.booking.create({
          data: {
            clientId: ficha?.id ?? b.clientId,
            clientName: b.clientName,
            phone: b.phone || "",
            unit: alvo.unit,
            date: alvo.date,
            time: alvo.time,
            prof: alvo.prof || profFor(alvo.unit),
            slotId: alvo.id,
            seriesId: seriesBooking.get(chaveSerie),
            status: "confirmada",
            value: 0,
            paid: false,
            paymentMethod: PGTO_PLANO,
          },
        });
        resultado.aulas++;
      }
    }
  }

  /* A capacidade do DIA CLICADO é o modelo fixo dos horários equivalentes.
     Isso é separado da cópia de alunas e do escopo mensal: se 05/09 tem as
     turmas 07h, 09h e 11h com 16 vagas, todos os sábados equivalentes do
     período recebem 16, mesmo que já existam com 8/9 vagas e reservas.

     No escopo mensal, inclui também as semanas restantes do mês-base. Antes,
     cada sábado do mês virava um modelo diferente e só o primeiro sábado do
     mês seguinte herdava o 16 — exatamente o resultado incorreto observado. */
  const modelosCapacidade = fontes.filter((fonte) => fonte.date === sourceDate);
  const limiteExclusivo = scope === "month"
    ? addMonthsISO(sourceDate.slice(0, 7) + "-01", repetitions + 1)
    : addDays(sourceDate, repetitions * 7 + 1);
  for (const modelo of modelosCapacidade) {
    const dowModelo = new Date(modelo.date + "T00:00Z").getUTCDay();
    const capacidadeModelo = modelo.capacity || SETTINGS.capacidadePadrao;
    const equivalentes = await prisma.slot.findMany({
      where: {
        date: { gt: sourceDate, lt: limiteExclusivo },
        unit: modelo.unit,
        time: modelo.time,
      },
    });
    const ids = equivalentes
      .filter((alvo) =>
        new Date(alvo.date + "T00:00Z").getUTCDay() === dowModelo &&
        !feriadoNoDia(alvo.date, alvo.unit) &&
        alvo.capacity !== capacidadeModelo
      )
      .map((alvo) => alvo.id);
    if (ids.length) {
      await prisma.slot.updateMany({ where: { id: { in: ids } }, data: { capacity: capacidadeModelo } });
      ids.forEach((id) => capacidadesAlteradas.add(id));
    }
  }
  resultado.capacidades = capacidadesAlteradas.size;
  res.json(resultado);
}));

/* ---------- irmãs de uma turma: as ocorrências futuras equivalentes ----------
   Mesmo critério "pega-tudo" que a exclusão em lote já usava: mesma unidade,
   mesma hora e mesmo dia da semana, de hoje em diante — mais as da mesma série,
   caso tenham sido criadas juntas. Os dois critérios somam porque nenhum basta
   sozinho: o seriesId perde as turmas criadas em levas separadas (e as
   anteriores à coluna existir), e unidade+hora+dia perde as que já foram
   movidas para outro horário mas continuam sendo a mesma turma.

   Passado fica de fora sempre. Ele é histórico: quem já teve aula às 09:00 na
   terça passada teve aula às 09:00, e reescrever isso apaga o registro do que
   de fato aconteceu. */
async function irmasDaTurma(slot) {
  const t = todayISO();
  const dow = new Date(slot.date + "T00:00").getDay();
  const hora = hhmm(slot.time);
  /* A busca filtra por UNIDADE, não por hora: `time` é texto livre no banco
     (ver a migration de horários HH:MM) e "9:00" é a mesma turma que "09:00" —
     um `where` por hora exata deixaria essas linhas de fora sem avisar. A
     comparação normalizada é feita aqui embaixo, igual à do espelho
     irmasNaAgenda() em frontend/src/helpers.js. Mexeu num, mexa no outro. */
  const cands = await prisma.slot.findMany({
    where: {
      date: { gte: t },
      OR: [
        { unit: slot.unit },
        ...(slot.seriesId ? [{ seriesId: slot.seriesId }] : []),
      ],
    },
  });
  return cands.filter(
    (s) =>
      s.id !== slot.id &&
      ((slot.seriesId && s.seriesId === slot.seriesId) ||
        (s.unit === slot.unit &&
          hhmm(s.time) === hora &&
          new Date(s.date + "T00:00").getDay() === dow))
  );
}

app.patch(
  "/api/slots/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) return res.status(404).json({ error: "Horário não encontrado." });
    const data = {};

    /* ?match=1: alteração EM LOTE — o padrão do painel. O que a Inêz muda numa
       turma vale para as ocorrências futuras dela, porque no dia a dia da
       escola "mudar a turma das 09:00 de terça" quer dizer a turma inteira, não
       aquela terça. A alteração de uma ocorrência só continua existindo: é esta
       mesma rota sem o ?match=1 (o "só esta" do painel). */
    const emLote = req.query.match === "1";

    if (req.body.capacity !== undefined) {
      const cap = Math.max(1, parseInt(req.body.capacity, 10) || 1);
      const occ = await occupancy(id);
      if (cap < occ) return res.status(400).json({ error: `Capacidade (${cap}) menor que as ${occ} reservas existentes.` });
      data.capacity = cap;
    }
    if (req.body.time !== undefined) {
      const mm = String(req.body.time).match(/(\d{1,2}):(\d{2})/);
      if (!mm) return res.status(400).json({ error: "Horário inválido." });
      data.time = `${mm[1].padStart(2, "0")}:${mm[2]}`;
    }
    if (req.body.unit !== undefined && req.body.unit) data.unit = String(req.body.unit);
    if (req.body.date !== undefined && req.body.date) data.date = String(req.body.date);
    if (req.body.prof !== undefined) data.prof = String(req.body.prof || "").trim() || null;

    /* Mudar a DATA é sempre de uma ocorrência só, e o lote precisa recusar em
       vez de adivinhar. Uma data nova é um dia da semana novo, e aplicá-la às
       irmãs empilharia as 52 ocorrências futuras todas no mesmo dia — o lote
       apagaria a agenda em vez de deslocá-la. */
    if (emLote && data.date !== undefined && data.date !== slot.date)
      return res.status(400).json({
        error: "Mudar a data move só esta aula. Para deslocar a turma inteira, altere o horário ou refaça a grade.",
      });

    // As irmãs são calculadas ANTES do update: depois dele o horário antigo
    // (que é a chave da busca) já não existe mais no próprio slot.
    const irmas = emLote ? await irmasDaTurma(slot) : [];

    const updated = await prisma.slot.update({ where: { id }, data });

    /* A capacidade não pode encolher abaixo do que já foi reservado, e cada
       irmã tem a sua própria lotação. Em vez de derrubar a alteração inteira
       por causa de uma turma cheia, a irmã apertada fica de fora e volta no
       relatório: o resto da grade muda e a Inêz vê exatamente qual data ficou
       para trás. */
    const apertadas = [];
    let alteradas = 0;
    for (const irma of irmas) {
      const dataIrma = { ...data };
      delete dataIrma.date; // cada irmã mantém a data dela
      if (dataIrma.capacity !== undefined) {
        const occ = await occupancy(irma.id);
        if (dataIrma.capacity < occ) {
          apertadas.push({ date: irma.date, reservas: occ });
          delete dataIrma.capacity;
        }
      }
      if (!Object.keys(dataIrma).length) continue;
      await prisma.slot.update({ where: { id: irma.id }, data: dataIrma });
      alteradas++;
      const propagIrma = {};
      for (const k of ["time", "unit", "prof"]) if (dataIrma[k] !== undefined) propagIrma[k] = dataIrma[k];
      if (Object.keys(propagIrma).length)
        await prisma.booking.updateMany({
          where: { slotId: irma.id, status: { not: "cancelada" } },
          data: propagIrma,
        });
    }

    // As reservas guardam data/hora/unidade/prof copiados do horário; ao editar
    // a turma, movemos junto todas as reservas ativas dela.
    const propag = {};
    for (const k of ["time", "unit", "date", "prof"]) if (data[k] !== undefined) propag[k] = updated[k];
    if (Object.keys(propag).length) {
      await prisma.booking.updateMany({ where: { slotId: id, status: { not: "cancelada" } }, data: propag });
    }
    res.json({ ...updated, emLote, alteradas: alteradas + 1, apertadas });
  })
);

app.delete(
  "/api/slots/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) return res.json({ ok: true, deleted: 0 });

    let idsToDelete = [id];
    if (req.query.match === "1" || req.query.series === "1") {
      const irmas = await irmasDaTurma(slot);
      idsToDelete = [...new Set([id, ...irmas.map((s) => s.id)])];
    }

    // Devolve créditos de reposição se houver alguma aluna repondo nos horários excluídos
    const repos = await prisma.booking.findMany({
      where: { slotId: { in: idsToDelete }, paymentMethod: "Reposição" },
      select: { id: true },
    });
    for (const r of repos) await devolverCredito(r.id);
    // ...e o presente de quem tinha marcado a aula de presente neles
    const presentes = await prisma.booking.findMany({
      where: { slotId: { in: idsToDelete }, paymentMethod: PGTO_PRESENTE, status: { not: "cancelada" } },
      select: { id: true },
    });
    for (const r of presentes) await devolverPresente(r.id);

    const r = await prisma.slot.deleteMany({ where: { id: { in: idsToDelete } } });
    res.json({ ok: true, deleted: r.count });
  })
);

/* ---------- LIBERAR TURMA POR COMPLETO (Vitor, 14/10/2026) ----------
   Só a ADMIN: a instrutora não chega aqui (INSTRUTORA_API só tem leitura).
   Mexe só NESTA aula — as irmãs da turma seguem como estão. A regra de quem
   recebe o quê é destinoNaTurmaFechada() em regrasAula.js; aqui só o banco.

   A ordem importa: a turma é trancada ANTES de as alunas saírem, para que
   ninguém ocupe pelo site ou pelo WhatsApp a vaga que está abrindo. */
const fmtTurma = (s) => `${fmtDiaBR(s.date)} às ${hhmm(s.time)} (${s.unit})`;

// Crédito que nasce sem olhar regra nenhuma: a escola tirou a aula.
// `desde`: data que conta para a validade — a da aula, ou a volta do recesso.
async function creditoDaEscola(client, b, desde = b.date) {
  const competencia = b.date.slice(0, 7);
  const base = desde > b.date ? desde : b.date;
  return prisma.makeupCredit.create({
    data: {
      clientId: client.id,
      competencia,
      expiresOn: fimDoMesSeguinte(base.slice(0, 7)),
      originBookingId: b.id,
      originDate: b.date,
      originTime: hhmm(b.time) || String(b.time || "").slice(0, 5),
      porEscola: true,
    },
  });
}

// O que de fato foi gravado para UMA aluna. Cada degrau cai no seguinte quando
// o que ela tinha não existe mais (crédito vencido, passe fora do banco).
// `validadeDesde` (só o recesso usa): a validade conta desse dia, não da aula,
// e o crédito ou presente que VOLTA também ganha pelo menos esse prazo.
async function compensarAluna(client, b, slot, quem, { validadeDesde = "", motivo = "" } = {}) {
  const d = destinoNaTurmaFechada(b, client);
  const desde = validadeDesde > slot.date ? validadeDesde : slot.date;
  const prazoPresente = validadePresente(desde);
  const prazoCredito = fimDoMesSeguinte(desde.slice(0, 7));
  const presente = async () => {
    // validade contada da AULA, não de hoje: fechar uma aula de daqui a 3
    // semanas não pode dar um presente que vence 9 dias depois dela
    await prisma.aulaPresente.create({
      data: {
        clientId: client.id,
        expiresOn: prazoPresente,
        motivo: (motivo || `Turma de ${fmtTurma(slot)} fechada pela escola`).slice(0, 200),
        dadoPor: quem,
      },
    });
    return { tipo: "presente", texto: `ganhou 1 aula de presente (até ${fmtDiaBR(prazoPresente)})` };
  };
  const credito = async () => {
    const c = await creditoDaEscola(client, b, desde);
    // Com o crédito na mão, a aula conta no pacote da escala como liberada —
    // senão ela ganharia o crédito E a vaga de volta no pacote do mês.
    await prisma.booking.update({ where: { id: b.id }, data: { liberada: true } });
    return { tipo: "credito", texto: `ganhou 1 crédito de reposição (vale até ${fmtDiaBR(c.expiresOn)})` };
  };
  const mensalistaAtiva = client?.plan === "mensalista";

  if (d.tipo === "credito") return credito();
  if (d.tipo === "presente") return presente();
  if (d.tipo === "devolver_credito") {
    let c = await devolverCredito(b.id);
    if (c) {
      if (validadeDesde && c.expiresOn < prazoCredito)
        c = await prisma.makeupCredit.update({ where: { id: c.id }, data: { expiresOn: prazoCredito } });
      return { tipo: "devolver_credito", texto: `o crédito de reposição que ela usou voltou${validadeDesde ? ` (vale até ${fmtDiaBR(c.expiresOn)})` : ""}` };
    }
    return mensalistaAtiva ? credito() : presente();
  }
  if (d.tipo === "devolver_presente") {
    let p = await devolverPresente(b.id);
    if (p) {
      if (validadeDesde && p.expiresOn < prazoPresente)
        p = await prisma.aulaPresente.update({ where: { id: p.id }, data: { expiresOn: prazoPresente } });
      return { tipo: "devolver_presente", texto: `a aula de presente voltou${validadeDesde ? ` (vale até ${fmtDiaBR(p.expiresOn)})` : ""}` };
    }
    return presente();
  }
  if (d.tipo === "devolver_passe") {
    const pass = await prisma.extraPass.findFirst({ where: { usedBookingId: b.id } });
    if (pass) {
      await prisma.extraPass.update({ where: { id: pass.id }, data: { status: "pago", usedBookingId: null, usedAt: null } });
      return { tipo: "devolver_passe", texto: "a aula extra voltou — ela escolhe outro horário no portal" };
    }
    return presente();
  }
  return { tipo: "nada", texto: d.motivo || "sem crédito" };
}

app.post(
  "/api/slots/:id/liberar-turma",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) return res.status(404).json({ error: "Turma não encontrada." });
    const hoje = todayISO();
    if (slot.date < hoje) return res.status(400).json({ error: "Aula que já passou não se libera: o histórico não se reescreve." });
    if (turmaFechada(slot)) return res.status(409).json({ error: "Esta turma já está fechada." });

    const ativas = await prisma.booking.findMany({
      where: { slotId: id, status: { not: "cancelada" } },
      orderBy: { createdAt: "asc" },
    });
    // Chamada feita = a aula aconteceu. Aí não há o que liberar, só o que registrar.
    if (ativas.some((b) => b.attendance))
      return res.status(409).json({ error: "A chamada desta aula já foi feita — ela aconteceu e não pode ser liberada." });

    const quem = (req.admin?.nome || req.admin?.username || "a escola").slice(0, 60);
    const motivo = String(req.body?.motivo || "").trim().slice(0, 200) || null;

    // 1º tranca a porta, depois esvazia a sala
    await prisma.slot.update({
      where: { id },
      data: { bloqueada: true, bloqueadaEm: hoje, bloqueadaPor: quem, bloqueioMotivo: motivo },
    });
    if (ativas.length) {
      await prisma.booking.updateMany({
        where: { id: { in: ativas.map((b) => b.id) } },
        data: {
          status: "cancelada",
          holdUntil: null,
          absenceReason: `Turma fechada pela escola${motivo ? ` — ${motivo}` : ""}`.slice(0, 500),
        },
      });
      await fecharPixDasReservas(ativas, "turma fechada pela escola");
    }
    // ninguém vai ser promovido para uma turma que não existe mais
    const espera = await prisma.waitlist.deleteMany({ where: { slotId: id } });

    const nomes = [...new Set(ativas.map((b) => b.clientName))];
    const fichas = nomes.length ? await prisma.client.findMany({ where: { name: { in: nomes } } }) : [];
    const alunas = [];
    for (const b of ativas) {
      const client = resolveBookingClient(b, fichas);
      let r;
      try {
        r = await compensarAluna(client, b, slot, quem);
      } catch (e) {
        // a aluna JÁ saiu da turma; o que falhou foi só o crédito — a tela avisa
        console.error(`[turma fechada] ${b.clientName}: saiu da turma, mas a compensação falhou: ${e.message}`);
        r = { tipo: "erro", texto: "saiu da turma, mas não consegui registrar o crédito — confira na ficha" };
      }
      if (client && r.tipo !== "erro")
        await anotarNaFicha(client.id, `🔒 ${fmtDiaBR(hoje)}: turma de ${fmtTurma(slot)} fechada por ${quem}${motivo ? ` (${motivo})` : ""} — ${r.texto}.`);
      alunas.push({ bookingId: b.id, clientId: client?.id || null, clientName: b.clientName, phone: b.phone || client?.phone || "", ...r });
    }
    console.log(`[turma fechada] ${fmtTurma(slot)} por ${quem}: ${alunas.length} aluna(s) retirada(s).`);
    res.json({ ok: true, slotId: id, alunas, listaDeEspera: espera.count });
  })
);

// Reabre as vagas. Ninguém volta sozinho e os créditos dados continuam.
app.post(
  "/api/slots/:id/desbloquear",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) return res.status(404).json({ error: "Turma não encontrada." });
    if (!turmaFechada(slot)) return res.json({ ok: true, jaAberta: true });
    await prisma.slot.update({
      where: { id },
      data: { bloqueada: false, bloqueadaEm: null, bloqueadaPor: null, bloqueioMotivo: null },
    });
    console.log(`[turma fechada] ${fmtTurma(slot)} reaberta por ${req.admin?.nome || req.admin?.username || "painel"}.`);
    res.json({ ok: true });
  })
);

// Exclusão de dia: individual (só esta data) ou em lote (todas as semanas do mesmo dia da semana)
app.post(
  "/api/slots/delete-day",
  wrap(async (req, res) => {
    const { date, unit, batch } = req.body || {};
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: "Data inválida." });
    }
    const hoje = todayISO();
    let slotWhere = {};
    if (batch) {
      const dow = new Date(date + "T00:00").getDay();
      const futureSlots = await prisma.slot.findMany({
        where: {
          date: { gte: hoje },
          ...(unit && unit !== "Todas" ? { unit } : {}),
        },
      });
      const matchingSlots = futureSlots.filter((s) => {
        const sDow = new Date(s.date + "T00:00").getDay();
        return sDow === dow;
      });
      slotWhere = { id: { in: matchingSlots.map((s) => s.id) } };
    } else {
      slotWhere = {
        date,
        ...(unit && unit !== "Todas" ? { unit } : {}),
      };
    }

    const slotsToDelete = await prisma.slot.findMany({ where: slotWhere, select: { id: true } });
    const slotIds = slotsToDelete.map((s) => s.id);
    if (!slotIds.length) return res.json({ ok: true, deleted: 0 });

    const repos = await prisma.booking.findMany({
      where: { slotId: { in: slotIds }, paymentMethod: "Reposição" },
      select: { id: true },
    });
    for (const r of repos) await devolverCredito(r.id);
    const presentes = await prisma.booking.findMany({
      where: { slotId: { in: slotIds }, paymentMethod: PGTO_PRESENTE, status: { not: "cancelada" } },
      select: { id: true },
    });
    for (const r of presentes) await devolverPresente(r.id);

    const delRes = await prisma.slot.deleteMany({ where: { id: { in: slotIds } } });
    res.json({ ok: true, deleted: delRes.count });
  })
);

/* ---------- horários disponíveis (público, p/ fluxo de primeira aula) ---------- */
app.get(
  "/api/slots/available",
  wrap(async (req, res) => {
    const t = todayISO();
    const unit = req.query.unit;
    const [slots, bookings] = await Promise.all([
      prisma.slot.findMany(),
      prisma.booking.findMany(),
    ]);
    const occ = {};
    const totalReservas = {};
    bookings.forEach((b) => {
      if (b.status !== "cancelada") {
        occ[b.slotId] = (occ[b.slotId] || 0) + 1;
      }
      totalReservas[b.slotId] = (totalReservas[b.slotId] || 0) + 1;
    });
    /* Feriado não aparece como opção: um horário criado antes de a data virar
       feriado continua no banco, mas some das telas de escolha.
       Regra 6: Vagas liberadas por falta/cancelamento só ficam livres para reposição,
       aulas extras e alunas de escala. Alunos novos (1ª aula) não podem marcar nessas vagas.
       Logo, para novos alunos, a turma precisa ter totalReservas < s.capacity. */
    const available = slots
      .filter((s) => s.date >= t && !turmaFechada(s) && !feriadoNoDia(s.date, s.unit) && (!unit || s.unit === unit) && (occ[s.id] || 0) < s.capacity && (totalReservas[s.id] || 0) < s.capacity)
      .map((s) => ({
        id: s.id,
        date: s.date,
        time: s.time,
        unit: s.unit,
        prof: s.prof || profFor(s.unit),
        vagas: s.capacity - (totalReservas[s.id] || 0),
      }))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    /* A tela pública da aluna nova lê os preços daqui.
       Antes ela caía nos valores chumbados do código (120/200) quando o meta não os trazia — e o Pix, que
       é montado no servidor, vinha com o valor certo: a tela dizia um número e
       o banco cobrava outro. Preço mostrado é preço prometido, então ele sai da
       mesma fonte que a cobrança. */
    res.json({
      available,
      meta: {
        units: SETTINGS.units,
        valorPadrao: SETTINGS.valorPadrao,
        pixKey: SETTINGS.pixKey,
        pixName: SETTINGS.pixName,
        valorAvulsa: SETTINGS.valorAvulsa,
        valorPlano1x: SETTINGS.valorPlano1x,
        valorPlano2x: SETTINGS.valorPlano2x,
        valorPlano3x: SETTINGS.valorPlano3x,
        valorPlano4x: SETTINGS.valorPlano4x,
        // versão dos Termos que a tela de matrícula pede para aceitar
        termosVersao: TERMOS_VERSAO,
        // a tela tira da grade da semana os horários que se sobrepõem
        duracaoAulaMin: SETTINGS.duracaoAulaMin,
        // taxa somada ao 1º pagamento da aluna nova (0 = desligada)
        taxaMatricula: SETTINGS.taxaMatricula,
      },
    });
  })
);

/* ---------- BOOKINGS ---------- */
// se o cliente já existe mas ainda não tem CPF/email/nascimento, completa com o informado
async function completarFicha(db, found, { cpf, email, birthday, firstClass }) {
  const patch = {};
  if (cpf && !found.cpf) patch.cpf = onlyDigits(cpf);
  if (email && !found.email) patch.email = email.trim();
  if (birthday && !found.birthday) patch.birthday = birthday;
  if (firstClass && !found.firstClass) patch.firstClass = true;
  if (Object.keys(patch).length) {
    await checkEnrollmentChange(db, found, patch);
    return db.client.update({ where: { id: found.id }, data: patch });
  }
  return found;
}

async function ensureClient(nomeBruto, phone, unit, tags, cpf, email, firstClass, extra = {}) {
  const name = padronizarNome(nomeBruto);
  const cpfDigits = onlyDigits(cpf) || null;
  return withEnrollment(prisma, async db => {
    const found = await findEnrollment(db, { cpf: cpfDigits, name, phone, unit });
    if (found) return completarFicha(db, found, { cpf, email, birthday: extra.birthday, firstClass });
    return db.client.create({
      data: {
        name, phone: phone || "", email: (email || "").trim() || null, cpf: cpfDigits,
        unit, tags: JSON.stringify(tags || []), firstClass: !!firstClass,
        status: firstClass ? "lead" : (extra.status || "ativo"),
        ...(extra.birthday ? { birthday: extra.birthday } : {}),
      },
    });
  });
}

/* Já passou pela matrícula (ou tem a 1ª aula marcada)?
   A matrícula é única na unidade da ficha: `trialDate` (data da 1ª aula) e
   `matriculaStatus` são a marca de que ela já passou por aqui. Quem faltou
   também entra nesta conta — faltar não devolve o direito de refazer a
   matrícula (as aulas seguintes ela marca normalmente pelo portal).
   Os nomes das colunas são herança do fluxo antigo de aula experimental; o
   significado hoje é "primeira aula / matrícula". */
/* MENSALISTA ATIVA também já é aluna, mesmo sem nenhuma das duas marcas: as
   alunas cadastradas antes do fluxo de matrícula existir (181 em 23/09/2026)
   têm `trialDate` vazio e `matriculaStatus` "nao_aplica". Sem esta linha, a
   Camila Marcelina (2x, ativa) entrou pelo robô para marcar uma aula a mais, foi
   tratada como aluna nova — cobrança de R$ 140 de matrícula — e a ficha dela
   caiu para "lead". */
/* EX-ALUNA (cancelado) refaz a entrada: é a VOLTA pelo autoatendimento
   (Vitor, 19/10/2026 — ver volta.js). Antes ela ficava trancada do lado de
   fora como o lead que voltava: o site e o robô diziam "você já é nossa
   aluna, use o portal", e o portal recusava a ficha inativa. */
/* LEAD QUE VOLTA (Vitor, 05/10/2026). Lead é quem começou a matrícula ou a
   aula avulsa pelo site ou pelo WhatsApp e não pagou. A ficha dela fica com
   `trialDate` preenchido e `matriculaStatus` "pendente" — justamente as duas
   marcas que esta conta lê como "já passou por aqui". Resultado: quem voltava
   dias depois para começar de verdade ficava trancada do lado de fora em todas
   as portas — o site dizia "sua matrícula já está registrada", o robô mandava
   para o portal e o portal recusava por falta de pagamento. Sem pagamento não
   houve matrícula: o lead refaz o fluxo quantas vezes precisar.
   Mensalista que caiu para "lead" (o caso da Camila) NÃO entra aqui: plano
   mensalista é aluna, com ou sem marca. */
const ehLead = (c) => !!c && c.status === "lead" && c.plan !== "mensalista" &&
  (c.matriculaStatus === "pendente" || c.matriculaStatus === "nao_aplica");

const jaFezMatricula = (c) => !!c && !ehLead(c) && !ehExAluna(c) && (
  !!c.trialDate || c.matriculaStatus !== "nao_aplica" ||
  (c.plan === "mensalista" && c.status !== "cancelado"));

const ehReservaDeEntrada = (b) => ehPagamentoDeMatricula(b.paymentMethod) || b.paymentMethod === "Aula Avulsa";

/* O que sobrou da tentativa anterior do lead, ANTES de ela refazer a entrada.
   - Reserva com o prazo de 10 minutos ainda correndo → devolvida em `viva`.
     O Pix dela pode cair a qualquer segundo; abrir outra agora seria arriscar
     duas cobranças da mesma matrícula. Quem chama explica e manda esperar.
   - Prazo vencido que a rodada ainda não soltou (ela roda de minuto em minuto)
     → pergunta ao Sicredi, como a rodada faria. Pago: dá a baixa (`pagou`) e
     ela deixa de ser lead. Não pago: solta aqui. Se ficasse para a rodada,
     expirarReservaWa cancelaria junto a reserva NOVA e mandaria o aviso de
     vaga perdida no meio da matrícula nova.
   Pagamento que cair depois de a reserva ser solta não se perde: o
   confirmarPagamentoPorTxid devolve a aula se ainda houver vaga. */
async function sobrasDoLead(client) {
  const pendentes = (await prisma.booking.findMany({
    where: { ...bookingWhere(client), status: "aguardando", paid: false },
  })).filter(ehReservaDeEntrada);
  const agora = Date.now();
  const vivas = pendentes.filter((b) => b.holdUntil && new Date(b.holdUntil).getTime() > agora);
  // a reserva "de verdade" é a que tem o Pix (os demais horários da semana vão com valor 0)
  if (vivas.length) return { viva: vivas.find((b) => b.pixCode) || vivas.find((b) => b.txid) || vivas[0] };
  for (const b of pendentes) {
    if (b.txid && (await confirmarPagamentoPorTxid(b.txid).catch(() => false))) return { pagou: true };
  }
  if (pendentes.length) {
    await prisma.booking.updateMany({
      where: { id: { in: pendentes.map((b) => b.id) }, status: "aguardando", paid: false },
      data: { status: "cancelada", holdUntil: null, absenceReason: "Reserva não paga — a aluna refez a entrada" },
    });
    /* A entrada nova vai ter Pix próprio. Com o antigo aberto, ela podia pagar
       os dois — e o antigo ainda reabriria a reserva e rodaria a matrícula de
       novo (Arlete #254, 13/10/2026). */
    await fecharPixDasReservas(pendentes, "a aluna refez a entrada");
    console.log(`[lead] ${client.name}: ${pendentes.length} reserva(s) antiga(s) não paga(s) soltas — refazendo a entrada.`);
  }
  return {};
}

const minutosAte = (quando) => Math.max(1, Math.ceil((new Date(quando).getTime() - Date.now()) / 60_000));

app.post(
  "/api/bookings",
  wrap(async (req, res) => {
    const b = { ...req.body, clientName: padronizarNome(req.body.clientName) };
    if (!b.clientName) return res.status(400).json({ error: "clientName é obrigatório" });
    const unit = b.unit || UNITS[0];
    if (!SETTINGS.units.includes(unit)) return res.status(400).json({ error: "Escolha uma unidade válida." });
    const time = b.time || "09:00";
    // `dates` (opcional) replica a mesma marcação em várias datas. Sem ele,
    // continua sendo uma marcação única — comportamento de antes.
    let datas = Array.isArray(b.dates) && b.dates.length
      ? [...new Set(b.dates)].sort()
      : [b.date || todayISO()];
    const replicando = datas.length > 1;
    /* Com horário escolhido, o dia é o DELE. A tela de matrícula manda só o
       slotId: sem isto a conta de feriado caía em hoje, e com a escola fechada
       hoje nenhuma matrícula passava, fosse qual fosse o dia (30/12/2026). */
    if (b.slotId && !replicando) {
      const escolhido = await prisma.slot.findUnique({ where: { id: Number(b.slotId) }, select: { date: true } });
      if (escolhido) datas = [escolhido.date];
    }

    const criadas = [];
    const pulos = { lotada: 0, jaMarcada: 0, teto: 0, liberada: 0 };
    const painel = doPainel(req);
    // Vai só para a tela de quem reservou; no banco fica o hash.
    const chave = painel ? null : crypto.randomBytes(32).toString("hex");

    /* Fora do painel esta rota só existe para a 1ª aula (a matrícula). A aluna
       já matriculada usa exclusivamente o portal: grade inicial de 12 meses,
       reposição ou extra, sempre pelos fluxos próprios. */
    if (!painel && !b.firstClass)
      return res.status(403).json({ error: "Marcações comuns são feitas pela ADMIN. Use o portal para reposição ou aula extra. 💚" });

    /* LOTE É DO PAINEL — NUNCA DA ALUNA.
       Marcar várias datas de uma vez é operação de quem monta a agenda. Pelo
       portal e pelo WhatsApp a marcação é sempre UMA aula, numa turma que já
       existe: é assim que cada aula aparece na agenda uma a uma, com vaga
       conferida e teto do plano medido no ato. A rota é pública (a tela de
       matrícula usa) e o corpo da requisição qualquer um monta — então quem
       decide é o login, não o `dates` que chegou. */
    if (replicando && !painel)
      return res.status(403).json({
        error: "Marcação em lote é do painel. Aqui a marcação é de uma aula por vez. 💚",
      });

    /* A ficha ANTES do laço: é ela que diz o plano da aluna, e o plano é que
       diz quantas aulas por semana ela pode ter. Antes a ficha só era buscada
       depois de a reserva já existir — e o teto ficava sem quem o medisse. */
    const entradaPublica = b.firstClass && !painel;
    const cpfDigits = onlyDigits(b.cpf);
    let client;
    if (painel && b.clientId != null) {
      client = await prisma.client.findUnique({ where: { id: Number(b.clientId) } });
      if (!client) return res.status(404).json({ error: "Cadastro não encontrado." });
      if (client.unit && client.unit !== unit) return res.status(409).json({ error: "Selecione o cadastro da aluna nesta unidade." });
    } else if (entradaPublica) {
      if (!validarCPF(cpfDigits)) return res.status(400).json({ error: "CPF inválido. Verifique os números digitados." });
      /* Sem aceite não há inscrição. O registro nasce junto da reserva, logo
         abaixo, quando a ficha já existe. */
      if (b.aceiteTermos !== TERMOS_VERSAO)
        return res.status(400).json({ error: "Para continuar, leia e aceite os Termos de Uso e a Política de Privacidade. Se a opção não aparecer, atualize a página. 💚", codigo: "TERMOS" });
      client = await findEnrollment(prisma, { cpf: cpfDigits, name: b.clientName, phone: b.phone, unit });
    } else {
      client = await clientForPanelBooking(prisma, { clientName: b.clientName, phone: b.phone, unit });
    }
    if (client) b.clientName = client.name;

    /* Uma matrícula por aluna e unidade. Quem já passou por ela (ou faltou na 1ª aula)
       não refaz o fluxo — o caminho dela agora é marcar pelo portal. Este
       bloqueio é do fluxo público; a Inêz continua podendo marcar o que
       precisar pelo painel (que não manda firstClass). O lead que não pagou
       passa (ver ehLead), depois de acertar o que sobrou da tentativa anterior. */
    // Ex-aluna voltando (ver volta.js): só plano, sem taxa e sem código de promoção.
    let volta = false;
    const inicioDaVolta = new Date();
    if (entradaPublica) {
      let existente = client;
      // a ex-aluna que volta também pode ter deixado uma reserva da tentativa anterior
      if (ehLead(existente) || ehExAluna(existente)) {
        const sobra = await sobrasDoLead(existente);
        if (sobra.viva)
          return res.status(409).json({
            error: `Você já tem uma reserva aguardando o pagamento do Pix — ela fica segurada por mais ${minutosAte(sobra.viva.holdUntil)} min. ` +
              "Se já pagou, é só aguardar a confirmação. Se não, assim que esse prazo acabar você pode escolher o horário de novo por aqui. 💚",
          });
        if (sobra.pagou) existente = client = await prisma.client.findUnique({ where: { id: existente.id } });
      }
      if (jaFezMatricula(existente))
        return res.status(409).json({
          error: "Você já tem matrícula registrada nesta unidade. " +
            "Para marcar uma aula, entre na área do aluno com o seu CPF. Qualquer dúvida, chame a gente no WhatsApp. 💚",
        });
      volta = ehExAluna(existente);
      if (volta) {
        if (b.plan === "avulso" || b.modalidade === "avulso" || b.weeklyFreq === "avulso")
          return res.status(400).json({
            error: "Que bom ter você de volta! 💚 Para voltar às aulas, escolha um dos planos mensais — a aula avulsa é para quem está conhecendo a escola.",
          });
        if (normalizarCodigo(b.voucher))
          return res.status(400).json({ error: "Os códigos de promoção valem para a primeira matrícula. Na sua volta não há taxa de matrícula: você paga só a mensalidade. 💚" });
        try { intencaoDaVolta(existente, { freq: b.weeklyFreq, tipo: b.mensalistaTipo }); }
        catch (e) { return res.status(e.code || 400).json({ error: e.message }); }
      }
    }

    /* Código de promoção (voucher): só na matrícula / aula avulsa pela tela
       pública, numa marcação única. Aqui só se localiza a campanha; quem
       confere as regras e ocupa a vaga dela é reservarUsoVoucher, logo antes
       de a reserva nascer — depois de todas as recusas de horário. */
    let voucher = null, usoVoucher = null, pagamentoVoucher = null;
    if (normalizarCodigo(b.voucher)) {
      if (!b.firstClass || replicando)
        return res.status(400).json({ error: "O código de promoção vale na matrícula pelo site. 💚" });
      voucher = await buscarVoucher(b.voucher);
      if (!voucher) return res.status(404).json({ error: "Código não encontrado. Confira se digitou certinho. 💚" });
    }

    // Feriado numa marcação de data única: recusa, com o motivo escrito.
    if (!replicando && barrarFeriado(res, datas[0], unit)) return;

    const feriadosPulados = [];
    for (let i = 0; i < datas.length; i++) {
      const date = datas[i];
      const nomeFeriado = feriadoNoDia(date, unit);
      if (nomeFeriado) { feriadosPulados.push({ date, nome: nomeFeriado }); continue; }
      let slot = (b.slotId && !replicando)
        ? await prisma.slot.findUnique({ where: { id: Number(b.slotId) } })
        : await prisma.slot.findFirst({ where: { date, time, unit } });

      if (slot) {
        if (slot.unit !== unit) return res.status(409).json({ error: "O horário pertence a outra unidade." });
        if (turmaFechada(slot)) {
          if (!replicando) return res.status(409).json({ error: TURMA_FECHADA });
          pulos.lotada++; continue;
        }
        const occ = await occupancy(slot.id);
        if (occ >= slot.capacity) {
          if (!replicando) return res.status(409).json({ error: "Turma lotada." });
          pulos.lotada++; continue;
        }
        if (replicando) {
          const sit = await situacaoNaTurma(slot.id, client || b.clientName);
          if (sit?.tipo === "ativa") { pulos.jaMarcada++; continue; }
          if (sit?.tipo === "liberada") { pulos.liberada++; continue; }
        }
      } else {
        /* Horário que ainda não existe na grade só nasce pelo painel. Pela
           porta pública, marcar é ENTRAR numa turma que a escola abriu — não
           abrir uma. Sem isto, uma data e uma hora quaisquer no corpo da
           requisição criavam turma nova na agenda da Inêz. */
        if (!painel)
          return res.status(404).json({ error: "Esse horário não está mais disponível. Escolha um dos horários da lista. 💚" });
        slot = await prisma.slot.create({
          data: { date, time, unit, prof: b.prof || profFor(unit), capacity: SETTINGS.capacidadePadrao },
        });
      }

      /* Aula de matrícula (a 1ª da aluna) ou Aula Avulsa:
         Se for mensalista, o que se cobra na tela é a 1ª MENSALIDADE do plano escolhido
         MAIS a taxa de matrícula (uma vez só). Se for aula avulsa, cobra apenas o valor da aula
         avulsa, sem taxa de matrícula e sem gerar grade de 52 semanas. */
      const isAvulso = b.plan === "avulso" || b.modalidade === "avulso" || b.weeklyFreq === "avulso";
      const ehMatricula = !isAvulso && !!b.firstClass && i === 0;
      const freqEscolhida = freqDoPlano(b.weeklyFreq);
      // a ex-aluna que volta não paga a matrícula de novo (ela é uma só na vida)
      const taxa = ehMatricula && !volta ? taxaMatriculaAtual() : 0;
      // 3x e 4x só no fixo — recusa antes de segurar vaga e emitir cobrança
      if (ehMatricula) {
        const erroEscala = erroEscalaSoAte2x(freqEscolhida, b.mensalistaTipo === "fixo" ? "fixo" : "escala");
        if (erroEscala) return res.status(400).json({ error: erroEscala.message });
      }

      /* Regra 6: Vagas liberadas por falta/cancelamento só ficam livres para reposição,
         aula extra e escala. Alunas novas (1ª aula) não podem ocupar vaga decorrente
         de cancelamento de aluna regular. */
      if (!painel && (ehMatricula || isAvulso || b.firstClass || client?.firstClass)) {
        const totalNoSlot = await prisma.booking.count({ where: { slotId: slot.id } });
        if (totalNoSlot >= (slot.capacity || 1)) {
          return res.status(409).json({
            error: "Este horário possui apenas vagas liberadas por alunas ausentes (reservadas para reposição, extra e escala). Por favor, escolha um horário com vaga regular para sua primeira aula. 💚",
          });
        }
      }

      /* AULA DE MENSALISTA É AULA DO PLANO — e o plano tem teto.
         A marcação da mensalista nasce marcada como `Mensalista`: é essa marca
         que a faz contar no teto de 1x ou 2x por semana (ver contaNoTeto). Sem
         ela, esta rota criava aulas invisíveis para o teto, e a aluna de 1x
         acumulava quantas quisesse por aqui enquanto o portal a barrava.

         Quem NÃO é mensalista não tem teto nenhum: paga por aula e marca
         quantas quiser, desde que haja vaga na turma. A aula de matrícula
         também fica de fora — é aula única, anterior ao plano. */
      const doPlano = !ehMatricula && !isAvulso && tipoMensalista(client) !== null;
      if (doPlano) {
        try {
          await exigirRegras(client, slot, {
            // O painel pode passar por cima do teto (a agenda é da Inêz); a
            // janela da escala não se aplica a quem marca pelo painel.
            forcar: painel && !!b.forcar,
            ignorarJanela: painel,
          });
        } catch (e) {
          if (!replicando) return res.status(e.code || 409).json({ error: e.message, codigo: e.codigo });
          pulos.teto++; continue;
        }
      }

      const statusInicial = doPlano ? "confirmada" : "aguardando";
      /* Com código, o 1º pagamento sai da conta da campanha (vouchers.js) —
         sempre pela tabela de preços do servidor, nunca pelo `value` que veio
         da tela. A vaga na campanha ("os X primeiros") é ocupada aqui. */
      if (!client) client = await ensureClient(b.clientName, b.phone, unit, [], b.cpf, b.email, b.firstClass, { birthday: b.birthday });
      else if (entradaPublica) client = await withEnrollment(prisma, db =>
        completarFicha(db, client, { cpf: b.cpf, email: b.email, birthday: b.birthday, firstClass: b.firstClass && !volta }));
      if (entradaPublica && jaFezMatricula(client))
        return res.status(409).json({ error: "Você já tem matrícula nesta unidade. Acesse a área do aluno." });
      b.clientName = client.name;

      if (voucher && i === 0 && (ehMatricula || isAvulso)) {
        pagamentoVoucher = primeiroPagamentoComVoucher(voucher, {
          avulsa: isAvulso,
          mensalidade: isAvulso ? 0 : valorDoPlano(freqEscolhida),
          taxa: isAvulso ? 0 : taxaMatriculaAtual(),
          valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
        });
        try {
          usoVoucher = await reservarUsoVoucher(voucher,
            { contexto: isAvulso ? "avulsa" : "matricula", freq: isAvulso ? null : freqEscolhida, unidade: slot.unit },
            {
              clientId: client?.id || null, nome: b.clientName, cpf: onlyDigits(b.cpf) || null,
              contexto: isAvulso ? "avulsa" : "matricula",
              descontoCents: pagamentoVoucher.descontoCents,
              resumo: descreverBeneficios(voucher).join(" · ").slice(0, 300),
            });
        } catch (e) {
          return res.status(e.code || 409).json({ error: e.message });
        }
      }
      const valorBooking = pagamentoVoucher && i === 0
        ? pagamentoVoucher.total
        : ehMatricula
        ? (volta ? valorDoPlano(freqEscolhida) : valorPrimeiroPagamento(freqEscolhida))
        : isAvulso
        // valor próprio só pelo painel: na tela pública, o corpo qualquer um monta
        ? ((painel && Number(b.value)) || Number(SETTINGS.valorAvulsa) || 40)
        : (Number(b.value) || 0);

      const booking = await prisma.booking.create({
        data: {
          clientId: client.id,
          clientId: client.id,
          clientName: b.clientName,
          phone: b.phone || client.phone || "",
          unit,
          date: slot.date,
          time: slot.time,
          prof: slot.prof,
          slotId: slot.id,
          // aula do plano já está paga pela mensalidade — nasce confirmada,
          // como no agendamento em lote e na replicação da turma
          status: statusInicial,
          value: valorBooking,
          // com código, a taxa gravada é a que a campanha deixou (0 na isenção)
          taxaMatricula: (pagamentoVoucher && i === 0 ? pagamentoVoucher.taxa : taxa) || null,
          paymentMethod: ehMatricula ? MARCA_MATRICULA : isAvulso ? "Aula Avulsa" : doPlano ? PGTO_PLANO : null,
          // Reservas pendentes de pagamento (portal, site, 1ª aula) recebem hold de 10 min
          holdUntil: (!painel && statusInicial === "aguardando") || ((ehMatricula || isAvulso) && statusInicial === "aguardando")
            ? new Date(Date.now() + HOLD_MIN * 60_000)
            : null,
          chaveHash: chave && hashDaChave(chave),
        },
      });
      criadas.push(booking);
      // Vale também quando a página de matrícula é aberta num computador logado da escola.
      if (i === 0 && client && b.firstClass && b.aceiteTermos === TERMOS_VERSAO) await registrarAceite(prisma, client, { origem: "site", ip: ipDaVisita(req), navegador: req.get("user-agent") });

      if (usoVoucher && i === 0) {
        await prisma.voucherUso.update({ where: { id: usoVoucher.id }, data: { bookingId: booking.id, clientId: client?.id || null } });
      }
      if (isAvulso && client) {
        /* Aluna avulsa de primeira aula: entra como LEAD dentro de ALUNOS,
           com plano "avulso" para exibir a legenda de aula avulsa. */
        await prisma.client.update({
          where: { id: client.id },
          data: {
            status: "lead",
            matriculaStatus: "nao_aplica",
            trialDate: slot.date,
            plan: "avulso",
            weeklyFreq: null,
            firstClass: false,
            unit: client.unit || slot.unit,
          },
        });
      } else if (ehMatricula && client) {
        /* O plano escolhido na tela da matrícula fica guardado aqui como
           INTENÇÃO (weeklyFreq + mensalistaTipo), mas `plan` continua "avulso" e status continua "lead":
           ela só vira mensalista/aluna ativa de fato quando a 1ª mensalidade é paga. Quem faz
           essa virada é registrarMatriculaPaga(), que roda tanto no "já paguei"
           quanto no webhook do Sicredi. */
        const freq = FREQS_PLANO.includes(Number(b.weeklyFreq)) ? Number(b.weeklyFreq) : null;
        const tipoEntrada = b.mensalistaTipo === "fixo" ? "fixo" : "escala";
        await prisma.client.update({
          where: { id: client.id },
          /* Ex-aluna voltando: continua ex-aluna até o Pix cair, e o plano
             escolhido fica em voltaFreq/voltaTipo (ver volta.js). Plano,
             1ª aula e matrícula antigos não se mexem. */
          data: volta
            ? intencaoDaVolta(client, { freq, tipo: tipoEntrada, agora: inicioDaVolta })
            : {
                status: "lead",
                matriculaStatus: "pendente",
                trialDate: slot.date,
                ...(freq ? { weeklyFreq: freq, mensalistaTipo: tipoEntrada } : {}),
              },
        });

        /* Demais horários da semana (2x a 4x): `extraSlotIds`, ou o campo antigo
           `secondSlotId`/`slot2Id` de quando só existia o 2x. */
        if (freq && freq > 1) {
          const pedidos = Array.isArray(b.extraSlotIds) ? b.extraSlotIds : [b.secondSlotId || b.slot2Id];
          const { extras } = await segurarHorariosExtras({ clientId: client.id, clientName: b.clientName, phone: b.phone || client.phone }, slot, pedidos, freq);
          criadas.push(...extras);
        }
      }
    }

    /* O código zerou o 1º pagamento (aula experimental grátis, 1º mês grátis):
       não há Pix a gerar — o Sicredi nem aceita cobrança de R$ 0. A reserva é
       confirmada aqui pelo MESMO caminho da baixa do Pix (registrarMatriculaPaga
       / registrarAulaAvulsaPaga), depois de os demais horários da semana já
       existirem, para a matrícula confirmar todos e montar a grade. */
    let matriculaGratis = null;
    if (usoVoucher && pagamentoVoucher?.total === 0 && criadas[0]) {
      const r = await confirmarReservaSemCobranca(criadas[0].id);
      criadas[0] = r.booking;
      matriculaGratis = r.matricula;
    }

    /* Anúncios: a 1ª aula marcada pelo site é o "Lead" da campanha. O mesmo
       event_id sai do navegador (Pixel) em FirstClassBooking.jsx. */
    /* A volta da ex-aluna não é lead de anúncio nem entra no funil (ver
       volta.js): só o contexto fica guardado, para o Purchase do pagamento. */
    if (!painel && b.firstClass && criadas[0] && volta) guardarContexto(criadas[0].id, contextoDoNavegador(req));
    /* Quem já é aluna em outra unidade e marca aqui não é lead nova: nem
       evento de anúncio, nem funil (ver alunaEmOutraUnidade). */
    const jaAluna = !painel && b.firstClass && criadas[0] && !volta && client ? await jaAlunaEmOutraUnidade(client) : null;
    if (jaAluna) guardarContexto(criadas[0].id, contextoDoNavegador(req));
    if (!painel && b.firstClass && criadas[0] && !volta && !jaAluna) {
      const ctx = contextoDoNavegador(req);
      guardarContexto(criadas[0].id, ctx);
      enviarEventoMeta({
        eventName: "Lead",
        eventId: `lead-${criadas[0].id}`,
        pessoa: { nome: b.clientName, telefone: b.phone, email: b.email, nascimento: b.birthday, cidade: unit, id: String(b.phone || "").replace(/\D/g, "") },
        ctx,
        custom: { content_name: b.plan === "avulso" ? "aula avulsa" : "matricula", currency: "BRL" },
      });
      /* Funil: a lead ganha a ficha e a origem da visita (UTM que o site
         guardou). Falhar aqui não pode derrubar a reserva — o Pix vem a seguir. */
      if (client) registrarLeadDoSite(client, { utm: b.utm, unit, sessao: b.sessao }).then(() => marcarLeadDoConvite(client, voucher)).catch((e) => console.warn("[funil site]", e.message));
    }

    // compatibilidade: sem replicação, devolve a marcação criada (como antes)
    if (!replicando) {
      const criada = chave ? { ...criadas[0], chave } : criadas[0];
      if (usoVoucher && pagamentoVoucher?.total === 0) return res.json({ ...criada, pago: true, matricula: matriculaGratis });
      // `volta`: a tela tira a taxa da conta (a ex-aluna pode ter chegado pelo site comum)
      return res.json(volta ? { ...criada, volta: true } : criada);
    }
    res.json({ created: criadas, pulos, feriados: feriadosPulados });
  })
);

app.patch(
  "/api/bookings/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const cur = await prisma.booking.findUnique({ where: { id } });
    if (!cur) return res.status(404).json({ error: "Marcação não encontrada" });
    const data = {};
    for (const k of ["status", "attendance", "date", "time", "paymentMethod", "paymentDate"])
      if (req.body[k] !== undefined) data[k] = req.body[k];
    // Mudar a aula PARA um feriado é a mesma coisa que marcar num feriado.
    if (data.date !== undefined && data.date !== cur.date && barrarFeriado(res, data.date, data.unit || cur.unit)) return;
    if (req.body.value !== undefined) data.value = Number(req.body.value) || cur.value;
    if (req.body.paid !== undefined) data.paid = !!req.body.paid;
    // mover a reserva para outro horário (usado no fluxo da 1ª aula)
    if (req.body.slotId !== undefined && Number(req.body.slotId) !== cur.slotId) {
      const ns = await prisma.slot.findUnique({ where: { id: Number(req.body.slotId) } });
      if (!ns) return res.status(404).json({ error: "Horário não encontrado" });
      if (ns.unit !== cur.unit) return res.status(409).json({ error: "Escolha um horário na unidade desta reserva." });
      if (barrarFeriado(res, ns.date, ns.unit)) return;
      if (turmaFechada(ns)) return res.status(409).json({ error: TURMA_FECHADA });
      const occ = await occupancy(ns.id);
      if (occ >= ns.capacity) return res.status(409).json({ error: "Turma lotada." });
      data.slotId = ns.id; data.date = ns.date; data.time = ns.time; data.unit = ns.unit; data.prof = ns.prof;
    }
    // presente → conclui a aula
    if (data.attendance === "presente" && (data.status || cur.status) !== "cancelada") data.status = "concluida";
    // confirmada sem pagamento → marca paga
    if ((data.status || cur.status) === "confirmada" && !(data.paid ?? cur.paid)) {
      data.paid = true;
      data.paymentMethod = data.paymentMethod || cur.paymentMethod || "Pix";
      data.paymentDate = data.paymentDate || cur.paymentDate || todayISO();
    }
    const booking = await prisma.booking.update({ where: { id }, data });
    // cancelar uma reposição devolve o crédito para a aluna
    if (data.status === "cancelada" && cur.status !== "cancelada" && cur.paymentMethod === "Reposição")
      await devolverCredito(id);
    // ...e cancelar pelo painel a aula de presente devolve o presente
    if (data.status === "cancelada" && cur.status !== "cancelada" && cur.paymentMethod === PGTO_PRESENTE)
      await devolverPresente(id);
    // ...e cancelar uma reserva ainda não paga fecha o Pix dela no banco
    if (data.status === "cancelada" && cur.status !== "cancelada")
      await fecharPixDasReservas([cur], "reserva cancelada no painel");
    res.json(booking);
  })
);

app.delete(
  "/api/bookings/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const bk = await prisma.booking.findUnique({ where: { id } });
    if (!bk) return res.json({ ok: true, deleted: 0 });
    /* Reserva apagada com Pix em aberto: sem a linha, o Pix que caísse depois
       não teria onde dar baixa. Fecha no banco antes de apagar. */
    await fecharPixDasReservas([bk], "reserva excluída no painel");
    // ?series=1 ou ?match=1: exclui também as demais aulas da aluna neste mesmo dia da semana e horário, de hoje em diante
    if (req.query.series === "1" || req.query.match === "1") {
      const dow = new Date(bk.date + "T00:00").getDay();
      /* A CANCELADA NÃO VAI JUNTO.

         Excluir a série apaga as aulas que a escola montou errado. A linha
         cancelada não é uma delas: é a aula que a ALUNA liberou, e é nela que
         o lote lê "não remarque esta data" (ver situacaoNaTurma) e que o
         crédito de reposição se apoia. Apagando a cancelada, a prova da
         liberação sumia, o próximo agendamento em lote recriava a aula e a
         aluna ficava com a aula e com o crédito — 15/09/2026, 6 créditos
         assim. Quem quiser mesmo tirar a linha cancelada do caminho apaga
         aquela aula sozinha, olhando para ela. */
      const client = await clientForPanelBooking(prisma, bk);
      const futuras = await prisma.booking.findMany({
        where: {
          ...(client ? bookingWhere(client) : { id }),
          unit: bk.unit,
          time: bk.time,
          date: { gte: todayISO() },
          status: { not: "cancelada" },
        },
      });
      const matching = futuras.filter((b) => {
        if (bk.seriesId && b.seriesId === bk.seriesId) return true;
        return new Date(b.date + "T00:00").getDay() === dow;
      });
      const ids = [...new Set([id, ...matching.map((b) => b.id)])];
      for (const bId of ids) await devolverCredito(bId);
      /* Presente só volta se a aula estava DE PÉ. Apagar a linha de uma aula de
         presente que a própria aluna liberou não pode ressuscitar o presente —
         a regra é que desistiu, encerrou. */
      for (const bId of ids) if (bId !== id || bk.status !== "cancelada") await devolverPresente(bId);
      const r = await prisma.booking.deleteMany({ where: { id: { in: ids } } });
      return res.json({ ok: true, deleted: r.count });
    }
    await prisma.booking.delete({ where: { id } });
    await devolverCredito(id);
    if (bk.status !== "cancelada") await devolverPresente(id);
    res.json({ ok: true, deleted: 1 });
  })
);

/* 1ª mensalidade quitada. Roda nos dois caminhos que confirmam pagamento: o
   "JÁ PAGUEI" da tela e o webhook do Sicredi.

   Se a aluna escolheu o plano na hora da matrícula (weeklyFreq guardado como
   intenção em POST /api/bookings), o pagamento também a MATRICULA: ela sai daqui
   mensalista, com o dia do pagamento virando o vencimento dela, o mês corrente
   já quitado e a próxima mensalidade caindo no mês seguinte. Sem plano escolhido,
   o fluxo antigo segue valendo — ela decide depois da aula, pelo portal ou com
   a Inêz. */
/* O aviso do banco, a consulta da tela e a varredura do painel chegam juntos ao
   mesmo pagamento: um por vez em cada ficha. Quem vem depois relê a ficha, já
   matriculada, e não faz nada. */
async function umaEntradaPorVez(booking, fn) {
  const c = await clientForPanelBooking(prisma, booking);
  return c ? umPorVez(`entrada:${c.id}`, () => fn(booking)) : null;
}
const eAvisar = (registrar) => async (booking) => {
  const r = await registrar(booking);
  await avisarAulaEmDiaFechado(booking).catch((e) => console.warn(`[dia fechado] reserva ${booking.id}: ${e.message}`));
  return r;
};
const registrarMatriculaPaga = (booking) => umaEntradaPorVez(booking, eAvisar(registrarMatriculaPagaUmaVez));
const registrarAulaAvulsaPaga = (booking) => umaEntradaPorVez(booking, eAvisar(registrarAulaAvulsaPagaUmaVez));

/* O dia da aula paga fechou (feriado, recesso) depois da reserva: a entrada
   vale, mas alguém precisa remarcar. Uma linha por aula na ficha. */
async function avisarAulaEmDiaFechado(booking) {
  const c = await clientForPanelBooking(prisma, booking);
  if (!c) return;
  const aulas = await prisma.booking.findMany({
    where: { ...bookingWhere(c), date: { gte: todayISO() }, status: { not: "cancelada" }, paid: true },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
  for (const b of aulas) {
    const nome = feriadoNoDia(b.date, b.unit);
    if (!nome) continue;
    const linha = `⚠️ Aula paga de ${fmtDiaBR(b.date)} às ${hhmm(b.time)} (${b.unit}): a escola não abre nesse dia (${nome}). Remarcar com ela.`;
    const { notes } = await prisma.client.findUnique({ where: { id: c.id }, select: { notes: true } });
    if (!(notes || "").includes(linha)) await anotarNaFicha(c.id, linha);
  }
}

async function registrarMatriculaPagaUmaVez(booking) {
  if (!ehPagamentoDeMatricula(booking.paymentMethod)) return null;
  const c = await clientForPanelBooking(prisma, booking);
  if (!c) return null;
  /* Lead do site/WhatsApp (pendente) — ou a aluna da avulsa / nova do
     atendimento, que abriu a reserva pelo tablet ou pelo painel sem deixar de
     ser "ativa" (abrirReservaDeMatricula): ainda não é mensalista nem pagou. */
  const semMatricula = c.matriculaStatus === "nao_aplica" && c.plan !== "mensalista";
  /* Ex-aluna voltando pelo autoatendimento (volta.js): o Pix DESTA volta
     reativa a ficha. Reserva de matrícula antiga dela não reativa ninguém. */
  const criadaEm = booking.createdAt || (booking.id
    ? (await prisma.booking.findUnique({ where: { id: booking.id }, select: { createdAt: true } }))?.createdAt
    : null);
  const volta = ehPagamentoDaVolta(c, { createdAt: criadaEm });
  if (!volta && c.matriculaStatus !== "pendente" && c.status !== "lead" && !semMatricula) return null;
  const pagoEm = booking.paymentDate || todayISO();

  // Se houver uma 2ª reserva de matrícula (ex.: plano 2x por semana) aguardando hold, confirma-a também:
  const outrasMatricula = await prisma.booking.findMany({
    where: {
      ...bookingWhere(c),
      paymentMethod: MARCA_MATRICULA,
      status: "aguardando",
      id: { not: booking.id },
    },
  });
  for (const om of outrasMatricula) {
    await prisma.booking.update({
      where: { id: om.id },
      data: {
        status: "confirmada",
        paid: true,
        paymentDate: pagoEm,
        paymentMethod: PGTO_PLANO,
        holdUntil: null,
      },
    });
  }

  const atualizado = await prisma.client.update({
    where: { id: c.id },
    data: volta ? fichaDaVoltaPaga(c, pagoEm) : { matriculaStatus: "paga", matriculaAt: pagoEm, status: "ativo" },
  });
  if (volta) console.log(`[volta] ${c.name} (ficha ${c.id}) voltou pelo autoatendimento — Pix pago em ${pagoEm}, plano ${atualizado.weeklyFreq}x (${atualizado.mensalistaTipo}).`);
  /* Código de promoção usado nesta matrícula: confirma o uso e grava o preço da
     campanha nos meses SEGUINTES — antes de converterEmMensalista, que gera a
     próxima mensalidade logo abaixo e já precisa nascer com o desconto. Falha
     aqui não pode travar a matrícula de quem pagou: vira aviso no log. */
  const usoVoucher = await confirmarVoucherDaReserva(booking, atualizado).catch((e) => {
    console.warn(`[voucher] ${atualizado.name}: matrícula paga, mas o código não foi confirmado — ${e.message}`);
    return null;
  });
  if (!atualizado.weeklyFreq || (atualizado.plan === "mensalista" && atualizado.matriculaStatus === "convertida")) return null;
  /* A grade de 12 meses sai de TODOS os horários desta matrícula — o da 1ª
     aula e os demais da semana (2x a 4x) — passados explicitamente. Antes só ia
     o da 1ª aula, e os outros eram "achados" pelas marcações futuras dela, o que
     só acontecia com ficha de aluna nova (firstClass): a ex-aluna que voltava
     pelo WhatsApp saía com a grade de um horário só. */
  const slotIdsMatricula = [booking.slotId, ...outrasMatricula.map((om) => om.slotId)].filter(Boolean);
  /* ESCALA NÃO TEM GRADE: ela marca cada aula, e converterEmMensalista recusa
     horário para escala ("não pode receber horários replicados"). Mandar os
     horários da matrícula aqui fazia TODA matrícula em escala falhar depois de
     o Pix cair (de 23/09 a 02/10/2026): a aluna pagava e a ficha não virava
     mensalista — sem plano, sem a fatura do mês, sem a próxima mensalidade.
     As aulas da semana da matrícula já existem; na escala não há o que replicar. */
  const ehEscala = atualizado.mensalistaTipo === "escala";
  try {
    const r = await converterEmMensalista(atualizado, {
      weeklyFreq: atualizado.weeklyFreq,
      mensalistaTipo: atualizado.mensalistaTipo,
      billingDay: diaDoMes(pagoEm),
      slotIds: ehEscala ? [] : slotIdsMatricula,
      /* O que vira mensalidade do mês corrente é o PAGAMENTO MENOS A TAXA DE
         MATRÍCULA. `booking.value` é o que ela pagou (mensalidade + taxa); a
         fatura do mês tem que nascer com o valor da mensalidade, senão o
         financeiro da escola passa a mostrar R$ 20 a mais por aluna nova — e a
         devolução de quem desistir sairia errada junto. */
      mensalidadePaga: {
        valor: mensalidadeDaReserva(booking), pagoEm, txid: booking.txid,
        // 1º mês grátis pelo código: a fatura do mês nasce quitada em R$ 0
        // (sem ela, o "gerar mês" do painel cobraria este mês de novo)
        registrarZerada: !!usoVoucher,
        // pacote: a fatura do mês de entrada é o próprio pacote
        descricao: usoVoucher?.descricaoPacote || null,
      },
      // ex-aluna: o plano antigo dela não conta como "já é mensalista"
      retorno: volta,
    });
    console.log(`[matricula] ${atualizado.name} matriculada no plano ${atualizado.weeklyFreq}x (${atualizado.mensalistaTipo}). Aulas criadas na grade: ${r?.grade?.total || 0}.`);
    /* Plano de N aulas com menos de N horários na grade (ela tocou em "definir
       depois", ou a semana não tinha vaga): fica escrito na ficha, que é onde a
       Inêz olha. Sem isso, ninguém fica sabendo que falta horário na agenda
       dela — e a aluna pagou pelo plano inteiro. */
    const faltam = (Number(atualizado.weeklyFreq) || 0) - slotIdsMatricula.length;
    if (faltam > 0 && atualizado.mensalistaTipo !== "escala") {
      const aviso = `⚠️ ${fmtDiaBR(pagoEm)}: matrícula no plano ${atualizado.weeklyFreq}x com ${slotIdsMatricula.length} horário(s) na grade — ` +
        `falta${faltam > 1 ? "m" : ""} ${faltam}. Combinar com ela e marcar na agenda.`;
      await prisma.client.update({
        where: { id: atualizado.id },
        data: { notes: [aviso, atualizado.notes].filter(Boolean).join("\n") },
      });
      console.log(`[matricula] ${atualizado.name}: ${aviso}`);
    }
    // A Inêz fica sabendo pela ficha que a ex-aluna voltou sozinha.
    if (volta) {
      await anotarNaFicha(atualizado.id,
        `💚 ${fmtDiaBR(pagoEm)}: voltou às aulas pelo autoatendimento — plano ${atualizado.weeklyFreq}x ` +
        `(${atualizado.mensalistaTipo}), 1ª mensalidade de ${moedaBR(mensalidadeDaReserva(booking))} paga por Pix, sem taxa de matrícula.`);
    }
    return r;
  } catch (e) {
    // A mensalidade já está paga e registrada; se a matrícula falhar (Sicredi fora
    // do ar, por exemplo), a Inêz conclui pelo painel em vez de a aluna perder o pago.
    console.warn(`[matricula] ${atualizado.name}: 1ª mensalidade paga mas a matrícula falhou — ${e.message}`);
    if (volta) {
      await anotarNaFicha(atualizado.id,
        `⚠️ ${fmtDiaBR(pagoEm)}: voltou às aulas pelo autoatendimento e pagou a 1ª mensalidade por Pix, mas o plano não foi montado ` +
        `(${e.message}). Concluir pelo painel.`).catch(() => {});
    }
    return null;
  }
}

/* Confirmação e ativação de aluna em Aula Avulsa paga via Pix ou manual */
async function registrarAulaAvulsaPagaUmaVez(booking) {
  const c = await clientForPanelBooking(prisma, booking);
  if (!c) return null;

  // Aula avulsa/experimental com código de promoção: confirma o uso na campanha
  await confirmarVoucherDaReserva(booking, c).catch((e) =>
    console.warn(`[voucher] ${c.name}: aula avulsa paga, mas o código não foi confirmado — ${e.message}`));

  // Se o cliente é lead ou estava na 1ª aula / pendente:
  if (c.status === "lead" || c.firstClass || c.matriculaStatus === "nao_aplica") {
    await prisma.client.update({
      where: { id: c.id },
      data: {
        status: "ativo",
        firstClass: true, // exibe na aba 1ª Aula (Pagas) / novatos
        matriculaStatus: "nao_aplica",
        plan: "avulso",
      },
    });
    console.log(`[avulso pago] ${c.name} (id ${c.id}) ativada como aluna avulsa após confirmação de pagamento.`);
  }

  /* A AULA AVULSA NÃO VIRA FATURA (Vitor, 08/10/2026). Até aqui nascia uma
     fatura "paga" da competência com os R$ 40: ela aparecia no Financeiro como
     mensalidade e ocupava o lugar da mensalidade daquele mês — quem virava
     mensalista no mesmo mês ficava sem pagar o mês. A regra agora é outra:
     avulsa é avulsa, e entrar no plano depois dela é valor cheio (taxa de
     matrícula + 1ª mensalidade), sem abater os R$ 40. O dinheiro da avulsa
     mora na própria reserva (value, paid, paymentDate) e sai no relatório de
     Vendas como aula avulsa. */
  return c;
}

/* Sincronização automática de Leads que já pagaram mas ficaram pendentes */
async function sincronizarLeadsPagos() {
  try {
    const leads = await prisma.client.findMany({
      where: {
        OR: [
          { status: "lead" },
          { matriculaStatus: "pendente" },
        ],
      },
    });
    if (!leads.length) return;

    for (const lead of leads) {
      const bookingPaga = await prisma.booking.findFirst({
        where: { ...bookingWhere(lead), paid: true },
        orderBy: { id: "desc" },
      });

      if (bookingPaga) {
        console.log(`[sincronizarLeadsPagos] Lead com pagamento confirmado encontrado: ${lead.name} (id ${lead.id}, booking ${bookingPaga.id}). Atualizando...`);
        if (ehPagamentoDeMatricula(bookingPaga.paymentMethod) || lead.plan === "mensalista" || (lead.weeklyFreq && lead.weeklyFreq > 0)) {
          await registrarMatriculaPaga(bookingPaga);
        } else {
          await registrarAulaAvulsaPaga(bookingPaga);
        }
      }
    }
  } catch (e) {
    console.warn(`[sincronizarLeadsPagos] aviso: ${e.message}`);
  }
}

/* Agradecimento + confirmação + REGRAS, quando a 1ª mensalidade cai.

   É a única vez que a aluna recebe as regras inteiras, e é de propósito: ela
   acabou de pagar, está lendo, e ainda não marcou nada de errado. Manda em duas
   mensagens (confirmação e regras) porque uma parede de texto no WhatsApp não
   é lida — a segunda chega já com o contexto da primeira.

   Só fala com quem veio pelo WhatsApp: sem telefone, ou sem reserva segurada,
   não há conversa aberta e o envio sai em silêncio. */
/* O texto não tem variável nenhuma, então o template é idêntico ao texto livre
   — a aluna recebe a mesma coisa dentro ou fora da janela de 24h. */
/* Desde 21/09/2026 a mensagem leva o endereço da unidade. Fora da janela isso
   exige o template NOVO `material_primeira_aula_endereco` ({{1}} unidade,
   {{2}} endereço) — o antigo não tem variável e não dá para editar sem tirá-lo
   do ar (ver memória do WhatsApp). Enquanto o novo não estiver aprovado, a Meta
   recusa na hora (132001) e cai no antigo, sem endereço: melhor o material
   sem endereço do que nenhuma mensagem. */
const TEMPLATE_MATERIAL_COM_ENDERECO = "material_primeira_aula_endereco";
async function enviarMaterialPrimeiraAula(phone, unidade) {
  if (!phone) return;
  try {
    if (await janelaAbertaPara(phone)) {
      await waSend(phone, textoMaterialPrimeiraAula({ unidade }), { kind: "material" });
      return;
    }
    const end = enderecoDaUnidade(unidade);
    if (end) {
      try {
        const r = await sendWaTemplate(phone, TEMPLATE_MATERIAL_COM_ENDERECO, { body: [unidade, end.endereco] });
        await registrarWaEnvio(r, { phone, kind: TEMPLATE_MATERIAL_COM_ENDERECO });
        return;
      } catch (e) {
        console.warn(`[wa] ${TEMPLATE_MATERIAL_COM_ENDERECO} indisponível (${e.body?.error?.code || e.message}) — mandando o material sem endereço`);
      }
    }
    const r = await sendWaTemplate(phone, "material_primeira_aula", {});
    await registrarWaEnvio(r, { phone, kind: "material_primeira_aula" });
  } catch (e) {
    console.warn(`[wa] material da primeira aula não saiu para ${phone}: ${e.message}`, e.body?.error?.message || "");
  }
}

async function avisarMatriculaConfirmada(booking) {
  if (!waConfigured() || !booking?.phone) return;
  const isMatricula = ehPagamentoDeMatricula(booking.paymentMethod);
  const isAvulso = booking.paymentMethod === "Aula Avulsa";
  if (!isMatricula && !isAvulso) return;
  try {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { holdUntil: null, holdNudged: false },
    });
    await prisma.waConversation.updateMany({
      where: { bookingId: booking.id },
      data: { step: "done", bookingId: null, slotId: null, pendingName: null },
    });
    const client = await clientForPanelBooking(prisma, booking);
    const portalUrl = client?.cpf ? `${WA_PORTAL_URL}?cpf=${client.cpf}` : WA_PORTAL_URL;
    const quando = fmtSlotBR({ date: booking.date, time: booking.time });
    // ex-aluna que acabou de voltar (registrarMatriculaPaga grava voltaAt antes daqui)
    const voltou = isMatricula && !!client?.voltaAt && client.voltaAt === (booking.paymentDate || todayISO());
    /* Plano 2x a 4x: a matrícula tem mais de um horário na semana, e a
       confirmação cita todos. Roda depois de registrarMatriculaPaga, que já
       confirmou os demais horários (marcados como aula do plano). Na 1ª semana
       só existem esses: a grade de 12 meses pula o que ela já tem. */
    const daSemana = isMatricula && client
      ? (await prisma.booking.findMany({
          where: {
            ...bookingWhere(client), status: { not: "cancelada" }, id: { not: booking.id },
            date: { gte: booking.date }, paymentMethod: { in: [PGTO_PLANO, MARCA_MATRICULA] },
          },
        })).filter((b) => mesmaSemana(b.date, booking.date))
      : [];
    const aulas = [booking, ...daSemana]
      .sort((a, b) => (a.date + hhmm(a.time)).localeCompare(b.date + hhmm(b.time)))
      .map((b) => fmtSlotBR({ date: b.date, time: b.time }));
    /* Quase sempre a janela está aberta aqui: ela acabou de conversar com o bot
       para escolher unidade, horário e CPF. Mas quem paga pelo portal horas
       depois cai fora dela — e aí, sem template, a primeira mensagem que uma
       aluna nova receberia da escola simplesmente não chegaria.

       ATENÇÃO ao texto completo: ele tem 2189 caracteres e o limite de um
       template é 1024. As REGRAS não cabem. Fora da janela sai a confirmação
       curta, com o botão do portal e um convite para ela responder — e é a
       resposta dela que abre a janela para as regras irem depois. Quem não
       responder fica sem elas; está registrado em WaMessage para a Inêz ver. */
    if (await janelaAbertaPara(booking.phone)) {
      await waSend(booking.phone, textoMatriculaConfirmada({
        nome: booking.clientName,
        unidade: booking.unit,
        quando,
        aulas,
        repetem: client?.mensalistaTipo === "fixo",
        // a taxa gravada NA RESERVA: é o que ela pagou, não o que a tabela diz hoje
        taxa: booking.taxaMatricula ? moedaBR(booking.taxaMatricula) : "",
        portalUrl,
        isAvulso,
        // código de promoção zerou o pagamento: não houve Pix a receber
        gratis: Number(booking.value) === 0 && !!(await usoDeVoucherDaReserva(booking.id)),
        volta: voltou,
      }), { kind: "matricula" });
    } else {
      const nome = isAvulso ? "pagamento_aula_avulsa" : "matricula_confirmada";
      const r = await sendWaTemplate(booking.phone, nome, {
        // o template tem um campo só para "quando": vai a lista numa linha
        body: [primeiroNome(booking.clientName) || "aluna", booking.unit, listaComE(aulas)],
      });
      await registrarWaEnvio(r, { phone: booking.phone, kind: nome });
    }
    /* Material da primeira aula, em mensagem separada.

       Sai DEPOIS do pagamento, e não no fim do cadastro (Vitor, 08/09/2026):
       no fim do cadastro ela ainda tem uma reserva correndo contra o relógio, e
       o código do Pix é mandado sozinho de propósito, para ela copiar com um
       toque — qualquer mensagem depois dele empurra o código para cima.

       Vale para a avulsa também: ela também tem uma primeira aula para a qual
       precisa levar material. A ex-aluna que volta já conhece o material. */
    if (!voltou) await enviarMaterialPrimeiraAula(booking.phone, booking.unit);
  } catch (e) {
    console.warn(`[wa] confirmação da matrícula/aula de ${booking.clientName} não saiu: ${e.message}`);
  }
}

app.post(
  "/api/bookings/:id/pay",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const cur = await prisma.booking.findUnique({ where: { id } });
    if (!cur) return res.status(404).json({ error: "Marcação não encontrada" });

    // Chamada vinda de fora do painel admin (aluna na tela de matrícula ou portal):
    // NUNCA dar baixa cega ou manual! É obrigatório consultar a API Pix do Sicredi.
    if (!doPainel(req)) {
      const responderPaga = async (paga) => {
        // Pix que caiu depois do prazo, com a turma já lotada: o dinheiro está
        // guardado, mas a vaga não (ver confirmarPagamentoPorTxid).
        if (paga.status === "cancelada")
          return res.status(409).json({ error: "Recebemos o seu pagamento! 💚 Só que esse horário não está mais disponível. O valor está guardado: chame a gente no WhatsApp para escolher outro dia.", pago: false });
        const c = await clientForPanelBooking(prisma, paga);
        return res.json({ ...paga, matricula: c ? safeClient(c) : null, pago: true });
      };

      /* O aviso do banco costuma chegar antes da consulta da tela: quem reservou
         precisa saber que já está paga, senão a tela fica parada no Pix. */
      if (cur.paid && donaDaReserva(req, cur)) return responderPaga(cur);
      if (soMatriculaPelaPortaPublica(req, res, cur)) return;

      const txid = cur.txid || txidBooking(cur.id);
      if (!sicrediConfigured() || !txid) {
        return res.status(400).json({
          error: "A confirmação automática via Pix não está disponível para esta reserva. Por favor, envie o comprovante no WhatsApp da escola para liberarmos a sua vaga. 💚",
          pago: false,
        });
      }

      let confirmado = false;
      try {
        confirmado = await confirmarPagamentoPorTxid(txid);
      } catch (e) {
        console.warn(`[pay] consulta ao Sicredi falhou para booking ${id}: ${e.message}`);
      }

      if (!confirmado) {
        return res.status(400).json({
          error: "Pagamento Pix ainda não identificado pelo banco. Se você acabou de transferir, aguarde alguns instantes e tente novamente. 💚",
          pago: false,
        });
      }

      return responderPaga(await prisma.booking.findUnique({ where: { id } }));
    }

    /* A baixa manual sempre diz como foi paga. Sem isso, não é baixa: é a tela
       de matrícula consultando o Pix num navegador logado no painel, e até
       29/12/2026 essa consulta confirmava a aula sem pagamento nenhum. */
    if (!req.body?.paymentMethod)
      return res.status(400).json({ error: "Informe a forma de pagamento para dar a baixa.", pago: false });

    // Baixa manual executada pelo painel administrativo (Inêz / atendente logada):
    // pagou por fora, então o QR dela fecha no banco (não pode cair um segundo Pix).
    await fecharPixDasReservas([cur], "baixa manual da reserva");
    const isMatricula = ehPagamentoDeMatricula(cur?.paymentMethod);
    const booking = await prisma.booking.update({
      where: { id },
      data: {
        paid: true,
        status: "confirmada",
        paymentMethod: isMatricula ? cur.paymentMethod : (req.body.paymentMethod || "Pix"),
        paymentDate: req.body.paymentDate || todayISO(),
        ...(req.body.value !== undefined && !isMatricula
          ? { value: Number(req.body.value) }
          : {}),
      },
    });
    let matricula = null;
    if (isMatricula) {
      matricula = await registrarMatriculaPaga(booking);
    } else {
      await registrarAulaAvulsaPaga(booking);
    }
    await avisarMatriculaConfirmada(booking);
    res.json({ ...booking, matricula, pago: true });
  })
);

/* ---------- COBRANÇA VIA SICREDI (Pix com confirmação automática) ----------
   txidBooking / txidMensalidade / parseTxid moram em pixRegras.js (são puros e
   têm teste). */

/* Gera (ou reaproveita) a cobrança Pix de UMA reserva.

   Vive fora da rota porque o bot do WhatsApp precisa do mesmo Pix sem passar por
   HTTP: a conversa cria a reserva e manda o código na mesma mensagem. Lança
   erros com `code` para a rota devolver o status certo. */
async function emitirPixDaReserva(booking, { cpf: cpfInformado, name, dueDate } = {}) {
  if (!sicrediConfigured()) {
    throw Object.assign(new Error(`Sicredi não configurado no servidor — falta: ${sicrediMissing().join(", ")}.`), { code: 400 });
  }
  if (booking.txid && booking.pixCode) return { txid: booking.txid, pixCode: booking.pixCode, reused: true };
  const cpf = (cpfInformado || "").replace(/\D/g, "") || ((await clientForPanelBooking(prisma, booking))?.cpf || "");
  if (!cpf) throw Object.assign(new Error("CPF do pagador é obrigatório. Cadastre o CPF da aluna antes de gerar a cobrança."), { code: 400 });
  /* Sem valor próprio não há o que cobrar: a aula está dentro da mensalidade
     do mês (o Pix dela se gera em /api/invoices, na aba Mensalistas). */
  const amountCents = Math.round((Number(booking.value) || 0) * 100);
  if (amountCents <= 0) {
    throw Object.assign(new Error("Esta aula não tem cobrança própria — o valor está dentro da mensalidade do mês. Gere o Pix da mensalidade na aba Mensalistas."), { code: 400 });
  }
  const txid = txidBooking(booking.id);
  const cob = await createCharge({
    txid,
    name: name || booking.clientName,
    cpf,
    amountCents,
    dueDate: dueDate || addDays(todayISO(), 2),
    description: `Reserva de aula — ${booking.unit} · ${booking.date} ${booking.time}`,
  });
  const pixCode = extractPix(cob);
  await prisma.booking.update({
    where: { id: booking.id },
    data: { txid, pixCode: pixCode || booking.pixCode },
  });
  return { txid, pixCode };
}

app.post(
  "/api/bookings/:id/invoice",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return res.status(404).json({ error: "Marcação não encontrada" });
    // Pela porta pública, só o Pix da própria matrícula: emitir cobrança é uma
    // chamada ao Sicredi, e id de reserva alheia não pode virar cobrança nova.
    if (soMatriculaPelaPortaPublica(req, res, booking)) return;
    try {
      res.json(await emitirPixDaReserva(booking, req.body || {}));
    } catch (e) {
      res.status(e.code || 500).json({ error: e.message });
    }
  })
);

app.post(
  "/api/bookings/:id/cancel-pending",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return res.json({ ok: true });
    if (soMatriculaPelaPortaPublica(req, res, booking)) return;
    // Cancela a reserva pendente não paga e demais horários da mesma matrícula
    const client = await clientForPanelBooking(prisma, booking);
    const soltas = await prisma.booking.findMany({
      where: { ...(client ? bookingWhere(client) : { id }), paymentMethod: booking.paymentMethod, status: "aguardando", paid: false },
    });
    await prisma.booking.updateMany({
      where: { id: { in: soltas.map((b) => b.id) }, status: "aguardando", paid: false },
      data: { status: "cancelada", holdUntil: null, absenceReason: "A aluna voltou para alterar dados ou aplicar cupom" },
    });
    // Ela vai gerar outro Pix com os dados novos: o de antes fecha no banco.
    await fecharPixDasReservas(soltas, "a aluna voltou para alterar dados");
    // Se havia reserva de uso de voucher ligada a esta reserva, cancela para liberar a vaga da promoção
    await prisma.voucherUso.updateMany({
      where: { bookingId: booking.id, status: "reservado" },
      data: { status: "cancelado" },
    });
    res.json({ ok: true });
  })
);

/* ---------- cobrança que deixou de valer: fechar no banco ----------
   Apagar o QR no nosso banco não basta: no Sicredi ele continua pagável até
   expirar (90 dias, na mensalidade). Foi assim que a Aparecida #122 pagou em
   09/10/2026 o QR de uma mensalidade já quitada por baixa manual, e em 13/10
   havia 75 mensalidades quitadas com QR ainda aberto. Nunca derruba quem
   chamou: a operação de dinheiro já aconteceu no nosso banco, e se o fechamento
   falhar o alerta de Pix a mais (registrarPixSemDestino) ainda pega o caso. */
async function fecharCobrancas(txids, motivo) {
  if (!sicrediConfigured()) return;
  for (const txid of new Set((txids || []).filter(Boolean))) {
    try {
      await cancelCharge(txid);
      console.log(`[sicredi] QR ${txid} fechado no banco (${motivo}).`);
    } catch (e) {
      // 404 = via que nunca foi emitida. Paga ou já removida o banco recusa —
      // o que caiu, caiu, e o webhook cuida dele.
      if (e.status !== 404) console.warn(`[sicredi] não fechei o QR ${txid} (${motivo}): ${e.message}`);
    }
  }
}

// Todas as vias da mensalidade (menos `exceto`, a que acabou de ser paga).
async function fecharPixDaMensalidade(inv, motivo, { exceto = null } = {}) {
  if (!inv) return;
  await fecharCobrancas(viasDaMensalidade(inv).filter((t) => t !== exceto), motivo);
}

// Reservas que deixaram de valer: só as que têm QR e não foram pagas.
async function fecharPixDasReservas(bookings, motivo) {
  await fecharCobrancas(reservasComPixAberto(bookings).map((b) => b.txid), motivo);
}

/* Pix que caiu e não deu baixa em nada (ver o model PixAlerta). Um por txid:
   o webhook repete a notificação e não pode duplicar o alerta. */
async function registrarPixSemDestino(txid, cob, { motivo, clientId = null, clientName = null, descricao }) {
  const pix = Array.isArray(cob?.pix) ? cob.pix : [];
  const valorCents = Math.round((pix.reduce((s, p) => s + Number(p.valor || 0), 0) || Number(cob?.valor?.original) || 0) * 100);
  try {
    await prisma.pixAlerta.upsert({
      where: { txid },
      update: {},
      create: {
        txid, motivo, valorCents,
        pagoEm: pix[0]?.horario ? String(pix[0].horario).slice(0, 30) : null,
        e2eId: pix[0]?.endToEndId ? String(pix[0].endToEndId).slice(0, 40) : null,
        clientId, clientName: clientName ? String(clientName).slice(0, 200) : null,
        descricao: String(descricao).slice(0, 500),
      },
    });
    console.warn(`[sicredi] Pix ${txid} (${moedaBR(valorCents / 100)}) precisa de atenção — ${motivo}: ${descricao}`);
  } catch (e) {
    console.error(`[sicredi] não consegui registrar o alerta do Pix ${txid}: ${e.message}`);
  }
}

// Confirma (se de fato pago) a reserva ou a mensalidade por trás de um txid.
// Consulta o Sicredi com mTLS antes de dar qualquer baixa — é isso que faz um
// webhook forjado não conseguir marcar nada como pago sozinho.
async function confirmarPagamentoPorTxid(txid) {
  if (!sicrediConfigured() || !txid) return false;
  const cob = await getCharge(txid);
  if (!isPaidStatus(cob?.status)) return false;
  const ref = parseTxid(txid);

  let booking = await prisma.booking.findFirst({ where: { txid } });
  if (!booking && ref?.tipo === "booking") {
    booking = await prisma.booking.findUnique({ where: { id: ref.id } });
  }
  if (booking && booking.paid) {
    /* Já quitada. Reserva não guarda se a baixa foi manual, então não dá para
       separar "webhook repetido" de "Pix a mais" — por isso a baixa manual do
       painel fecha o QR no banco (fecharPixDasReservas), e o segundo Pix deixa
       de ser possível. */
    return false;
  }
  if (booking) {
    /* Ela pagou depois de o prazo da vaga estourar. O dinheiro entrou, então a
       reserva não pode simplesmente continuar cancelada — mas a vaga pode ter
       sido ocupada por outra aluna nesse meio-tempo. Se ainda há lugar, a aula
       volta; se não há, o pagamento fica registrado e a Inêz remarca com ela.
       Nunca estourar a capacidade da turma: é isso que protege quem chegou antes. */
    if (booking.status === "cancelada") {
      const slot = await prisma.slot.findUnique({ where: { id: booking.slotId } });
      const occ = await occupancy(booking.slotId);
      if (!slot || semVaga(slot, occ)) {
        // turma fechada pela escola entra aqui como a lotada: a aula não volta
        const fechada = turmaFechada(slot);
        const { count } = await prisma.booking.updateMany({
          where: { id: booking.id, paid: false },
          data: { paid: true, paymentDate: todayISO(), holdUntil: null },
        });
        if (!count) return true; // outra consulta acabou de confirmar
        console.warn(`[sicredi] reserva ${booking.id} paga fora do prazo e a turma já ${fechada ? "foi fechada pela escola" : "lotou"} — remarcar com ${booking.clientName}.`);
        // Antes só ia para o log: a Inêz dependia de a aluna chamar.
        await registrarPixSemDestino(txid, cob, {
          motivo: "turma_lotada",
          clientName: booking.clientName,
          descricao: `Pix da reserva de ${fmtDiaBR(booking.date)} às ${hhmm(booking.time)} (${booking.unit}) caiu depois do prazo e a turma ${fechada ? "foi fechada pela escola" : "lotou"}. O valor está guardado: remarque com ela (ela já recebeu mensagem).`,
        });
        if (booking.phone) {
          await waSend(booking.phone, `${(booking.clientName || "").split(" ")[0]}, recebemos o seu pagamento! 💚\n\nSó que o horário que você tinha escolhido ${fechada ? "foi cancelado pela escola" : "lotou enquanto o Pix não caía"}. Seu valor está guardado — me chama neste número que a gente escolhe outro dia juntas:\n📞 ${WA_ATENDENTE}`);
        }
        return true;
      }
    }
    const isMatricula = ehPagamentoDeMatricula(booking.paymentMethod);
    const { count } = await prisma.booking.updateMany({
      where: { id: booking.id, paid: false },
      data: {
        paid: true, status: "confirmada", paymentDate: todayISO(),
        holdUntil: null,
        paymentMethod: isMatricula ? booking.paymentMethod : (booking.paymentMethod || "Pix"),
      },
    });
    // Outra consulta acabou de confirmar: está paga, e o resto é com ela.
    if (!count) return true;
    if (isMatricula) {
      await registrarMatriculaPaga({ ...booking, paymentDate: todayISO() });
    } else {
      await registrarAulaAvulsaPaga({ ...booking, paymentDate: todayISO() });
    }
    console.log(`[sicredi] pagamento confirmado — reserva ${booking.id}`);
    // Anúncios: a venda confirmada pelo banco. Dedup com o Pixel pelo event_id.
    const vendaDeEntrada = booking.paymentMethod === "Aula Avulsa" || ehPagamentoDeMatricula(booking.paymentMethod);
    const cli = vendaDeEntrada ? await clientForPanelBooking(prisma, booking) : null;
    // A aula de quem já é aluna em outra unidade não é venda nova para o anúncio.
    if (vendaDeEntrada && !(await jaAlunaEmOutraUnidade(cli))) {
      enviarEventoMeta({
        eventName: "Purchase",
        eventId: `purchase-${booking.id}`,
        pessoa: { nome: booking.clientName, telefone: booking.phone, email: cli?.email, nascimento: cli?.birthday, cidade: booking.unit, id: String(booking.phone || "").replace(/\D/g, "") },
        ctx: contextoGuardado(booking.id),
        custom: { value: Number(booking.value) || 0, currency: "BRL" },
      });
    }
    // O agradecimento + regras é o fecho do fluxo do WhatsApp. Fora dele (site,
    // painel) não há conversa aberta, e avisarMatriculaConfirmada sai em silêncio.
    await avisarMatriculaConfirmada(booking);
    return true;
  }

  // Aula extra comprada no portal: pagar o Pix libera o calendário para ela.
  let pass = await prisma.extraPass.findFirst({ where: { txid } });
  if (!pass && ref?.tipo === "extra") pass = await prisma.extraPass.findUnique({ where: { id: ref.id } });
  /* Cancelada e paga mesmo assim: o cancelamento fecha o QR no banco, então
     isto só acontece se ela pagou no mesmo instante. O dinheiro entrou — a
     aula volta a valer, como a reserva paga fora do prazo. */
  if (pass && (pass.status === "pendente" || pass.status === "cancelado")) {
    // Com a condição, uma segunda confirmação não devolve um passe já usado.
    const { count } = await prisma.extraPass.updateMany({
      where: { id: pass.id, status: { in: ["pendente", "cancelado"] } },
      data: { status: "pago", paidAt: todayISO() },
    });
    if (!count) return true;
    console.log(`[sicredi] aula extra confirmada — passe ${pass.id}`);
    const dona = await prisma.client.findUnique({ where: { id: pass.clientId } });
    await avisarPagamento(dona, textoAulaExtraPaga({
      nome: dona?.name,
      valor: moedaBR((pass.amountCents || 0) / 100),
    }), {
      /* Nome novo (08/09/2026): a Meta reclassificou `aula_extra_confirmada`
         para MARKETING por causa do convite para marcar, e depois de apagado
         o nome fica preso — não aceita voltar para UTILITY. Nome novo, texto
         neutro, categoria certa. Não renomear de volta. */
      name: "pagamento_aula_extra",
      // sem "R$": o cifrao mora no corpo do template, igual aos de mensalidade
      body: [primeiroNome(dona?.name) || "aluna", reaisBR((pass.amountCents || 0) / 100)],
    });
    return true;
  }
  if (pass) return false; // paga ou usada: foi este Pix

  let invoice = await prisma.invoice.findFirst({ where: { txid } });
  if (!invoice && ref?.tipo === "mensalidade") {
    invoice = await prisma.invoice.findFirst({ where: { clientId: ref.clientId, competencia: ref.competencia } });
  }
  if (invoice) {
    let destino = destinoDoPixNaMensalidade(invoice, txid);
    /* Paga antes de `pagoPorTxid` existir, por outra via: só é Pix a mais se a
       via guardada também caiu. Senão foi esta via que quitou. */
    if (destino === "conferir") {
      const guardada = await getCharge(invoice.txid).catch(() => null);
      destino = isPaidStatus(guardada?.status) ? "alertar" : "nada";
    }
    if (destino === "nada") return false;
    if (destino === "alertar") {
      const dona = await prisma.client.findUnique({ where: { id: invoice.clientId } });
      const como = invoice.baixaManual
        ? `já tinha baixa manual${invoice.paidAt ? ` em ${fmtDiaBR(String(invoice.paidAt).slice(0, 10))}` : ""}`
        : "já estava paga por outro Pix";
      await registrarPixSemDestino(txid, cob, {
        motivo: "ja_quitada",
        clientId: invoice.clientId,
        clientName: dona?.name,
        descricao: `Pix caiu na mensalidade de ${compPorExtenso(invoice.competencia)}, que ${como}. Confira se é pagamento em dobro: devolva ou abata no próximo mês.`,
      });
      return false;
    }
    const horarioPix = Date.parse(cob.pix?.[0]?.horario);
    const paidAt = Number.isFinite(horarioPix) ? diaBR(horarioPix) : todayISO();
    const doBanco = Math.round(Number(cob.pix?.[0]?.valor ?? cob?.valor?.original) * 100);
    const recebidoCents = Number.isSafeInteger(doBanco) && doBanco > 0 ? doBanco : null;
    const { count } = await prisma.invoice.updateMany({
      where: { id: invoice.id, status: { not: "pago" } },
      data: { status: "pago", paidAt, pagoPorTxid: txid, recebidoCents },
    });
    // Outra consulta já deu baixa. Reavalia para distinguir repetição de Pix em dobro.
    if (!count) return confirmarPagamentoPorTxid(txid);
    console.log(`[sicredi] mensalidade confirmada — invoice ${invoice.id}`);
    /* As outras vias desta mensalidade (o QR do lembrete, a reemissão com a
       multa) continuariam pagáveis por até 90 dias — e a aluna que guardou um
       código antigo pagaria duas vezes. Paga uma, fecham as outras. */
    await fecharPixDaMensalidade(invoice, "paga por outra via", { exceto: txid });
    /* O valor avisado é o que o QR COBROU, não o `amountCents` original nem a
       conta de hoje — o próprio banco diz quanto foi. Recalcular por
       `todayISO()` daria alguns centavos de juros a mais se o QR foi emitido
       ontem, e confirmar um valor diferente do que ela acabou de pagar é o
       tipo de diferença que vira desconfiança. Sem o valor do banco, vale a
       conta da data em que o QR guardado foi precificado (`encargosAte`). */
    const dona = await prisma.client.findUnique({ where: { id: invoice.clientId } });
    const pagoCents = recebidoCents
      ? recebidoCents
      : invoice.encargosAte
        ? encargosDe(invoice, invoice.encargosAte).totalCents
        : invoice.amountCents;
    await avisarPagamento(dona, textoMensalidadePaga({
      nome: dona?.name,
      mes: compPorExtenso(invoice.competencia),
      valor: moedaBR(pagoCents / 100),
    }), {
      name: "pagamento_confirmado",
      body: [primeiroNome(dona?.name) || "aluna", compPorExtenso(invoice.competencia), reaisBR(pagoCents / 100)],
    });
    return true;
  }
  /* Cobrança nossa (FQC…) sem registro: a reserva ou a mensalidade foi apagada
     depois de o QR sair. Pix de fora (sem txid nosso) não chega até aqui. */
  if (ref) {
    await registrarPixSemDestino(txid, cob, {
      motivo: "sem_registro",
      clientId: ref.clientId || null,
      descricao: `Pix caiu numa cobrança ${ref.tipo === "mensalidade" ? `de mensalidade (${compPorExtenso(ref.competencia)})` : ref.tipo === "extra" ? "de aula extra" : "de reserva"} que não existe mais no sistema. Descubra de quem é pelo comprovante e dê o destino certo.`,
    });
  }
  return false;
}

/* Manda uma confirmação de pagamento para a aluna. Sai em silêncio quando o
   WhatsApp não está configurado ou a ficha não tem telefone — e NUNCA derruba
   quem chamou: a baixa do pagamento já aconteceu no banco quando chegamos aqui,
   e uma falha de mensagem não pode desfazer dinheiro que entrou. Foi por isso
   que a confirmação da matrícula ganhou try/catch, e vale igual para estas. */
async function avisarPagamento(client, texto, template) {
  if (!waConfigured() || !client?.phone) return;
  try {
    /* Mesma regra da cobrança: quem paga por Pix quase nunca está com a janela
       de 24h aberta — ela pagou pelo portal, não conversando aqui. Em 08/09/2026
       as duas únicas confirmações do dia falharam com 131047 e ninguém soube.
       Com a janela fechada vai template; sem template, não vai nada. */
    if (await janelaAbertaPara(client.phone)) {
      await waSend(client.phone, texto, { kind: "pagamento" });
      return;
    }
    const r = await sendWaTemplate(client.phone, template.name, { body: template.body });
    await registrarWaEnvio(r, { phone: client.phone, kind: template.name });
  } catch (e) {
    console.warn(`[wa] confirmação de pagamento de ${client.name} não saiu: ${e.message}`, e.body?.error?.message || "");
  }
}

// Webhook do Sicredi — apenas um GATILHO. O corpo chega como { pix: [ { txid, ... } ] }
// e nada dele é levado em conta além do txid; quem decide é confirmarPagamentoPorTxid.
// O banco chama a URL cadastrada com "/pix" no final, por isso as duas rotas.
app.post(
  ["/api/sicredi/webhook", "/api/sicredi/webhook/pix"],
  wrap(async (req, res) => {
    const b = req.body || {};
    const itens = Array.isArray(b.pix) ? b.pix : b.txid ? [b] : [];
    let falhou = false;
    for (const item of itens) {
      try {
        await confirmarPagamentoPorTxid(item?.txid);
      } catch (e) {
        // Não deixa um txid problemático abortar os outros do mesmo lote.
        falhou = true;
        console.error(`[sicredi] falha ao confirmar txid ${item?.txid}: ${e.message}`);
      }
    }
    // 200 = recebido. Se alguma verificação falhou, devolvemos 500 de propósito para
    // o Sicredi reenviar a notificação mais tarde em vez de dar o Pix por perdido.
    if (falhou) return res.status(500).json({ ok: false });
    res.json({ ok: true });
  })
);

/* A Inêz resolveu o Pix sem destino (devolveu, abateu, remarcou): sai das
   notificações. O registro fica, com quem resolveu e quando. */
app.post("/api/pix-alertas/:id/resolver", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const alerta = Number.isInteger(id) ? await prisma.pixAlerta.findUnique({ where: { id } }) : null;
  if (!alerta) return res.status(404).json({ error: "Aviso não encontrado." });
  if (alerta.resolvidoAt) return res.json(alerta);
  res.json(await prisma.pixAlerta.update({
    where: { id },
    data: { resolvidoAt: todayISO(), resolvidoPor: (req.admin?.nome || req.admin?.username || "painel").slice(0, 80) },
  }));
}));

// Rede de segurança: reconsulta o Sicredi sob demanda. Serve para homologação
// (antes do webhook existir) e para destravar um pagamento que não chegou.
app.post(
  "/api/sicredi/verificar/:txid",
  wrap(async (req, res) => {
    if (!sicrediConfigured()) {
      return res.status(400).json({ error: `Sicredi não configurado no servidor — falta: ${sicrediMissing().join(", ")}.` });
    }
    const confirmado = await confirmarPagamentoPorTxid(req.params.txid);
    res.json({ confirmado });
  })
);

// A notificação pode chegar antes de GET /cob refletir o pagamento, ou se perder.
// Revisitar a mesma janela permite recuperar o Pix mesmo após reinício do servidor.
const JANELA_CONCILIACAO_PIX_MS = 7 * 24 * 60 * 60 * 1000;
let conciliandoMensalidadesPix = false;
async function rodadaConciliacaoMensalidadesPix() {
  if (conciliandoMensalidadesPix || !sicrediConfigured()) return;
  conciliandoMensalidadesPix = true;
  try {
    const fim = new Date();
    const inicio = new Date(fim.getTime() - JANELA_CONCILIACAO_PIX_MS);
    const baixadas = await withAuditContext(
      { actor: "Conciliação automática do Sicredi", source: "sicredi" },
      () => reconciliarMensalidadesPix(prisma, listarPixRecebidos(inicio, fim), confirmarPagamentoPorTxid),
    );
    if (baixadas) console.log(`[sicredi] conciliação recuperou ${baixadas} mensalidade(s).`);
  } catch (e) {
    console.warn(`[sicredi] falha na conciliação de mensalidades: ${e.message}`);
  } finally {
    conciliandoMensalidadesPix = false;
  }
}
setTimeout(rodadaConciliacaoMensalidadesPix, 45_000);
setInterval(rodadaConciliacaoMensalidadesPix, 5 * 60_000);

/* ---------- MENSALIDADES (mensalistas) ---------- */
const competenciaAtual = () => todayISO().slice(0, 7); // 'YYYY-MM'
// Valor efetivo da mensalidade, na ordem: valor individual → plano 1x a 4x →
// valor padrão legado das Configurações (alunos cadastrados antes dos planos).
const mensalidadeValorDe = (c) => {
  if (c.monthlyValue != null) return c.monthlyValue || 0;
  if (c.weeklyFreq) return valorDoPlano(c.weeklyFreq) || 0;
  return SETTINGS.mensalidadeValor || 0;
};

/* Valor de UMA competência. Antes do recorrente vem o valor combinado só para
   aquele mês (desconto pontual, promoção de 2/3 meses): é isso que faz a
   promoção acabar sozinha — passada a competência, não há mais o que consultar
   e o valor volta a ser o de sempre. */
async function valorDaCompetencia(client, comp) {
  const preco = await prisma.monthlyPrice.findUnique({
    where: { clientId_competencia: { clientId: client.id, competencia: comp } },
  });
  if (preco) return preco.amountCents / 100;
  return mensalidadeValorDe(client);
}
// Dia de vencimento da competência, sem ajuste nenhum. É esta data que diz
// QUANDO gerar a mensalidade — por isso não pode ser a versão "empurrada para
// hoje" abaixo, senão a antecedência nunca seria satisfeita.
const vencimentoBruto = (c, comp = competenciaAtual()) => {
  const dia = Math.min(28, Math.max(1, c.billingDay || SETTINGS.vencimentoDia || 10));
  const [y, m] = comp.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
};
// Vencimento do boleto de uma competência. Nunca devolve data no passado: quem
// se matricula depois do dia de vencimento teria a 1ª mensalidade nascendo
// vencida — e entraria em atraso (perdendo a reposição) sem dever nada.
const vencimentoDe = (c, comp = competenciaAtual()) => {
  const venc = vencimentoBruto(c, comp);
  const hoje = todayISO();
  return venc < hoje ? hoje : venc;
};
// Com quantos dias de antecedência a mensalidade do mês é gerada. Antes ela
// nascia no próprio dia do vencimento, o que dava zero prazo para a aluna.
const ANTECEDENCIA_DIAS = 5;

/* QUANDO nasce a próxima mensalidade desta aluna.
   A rodada automática gera o boleto de uma competência assim que faltam
   ANTECEDENCIA_DIAS para o vencimento — então a data em que ele nasce é o
   vencimento menos essa antecedência. Se a competência corrente já tem boleto,
   a próxima é a do mês que vem; se a janela já abriu, é a primeira rodada
   (hoje).

   Serve às telas de inativar/reativar: a pergunta que vem logo depois de mexer
   no status é "e a cobrança dela, para quando fica?". Devolve null para quem
   não é mensalista — não há cobrança recorrente a prever. */
// 'YYYY-MM-DD' → 'DD/MM', para as mensagens que a tela mostra sem reformatar.
const dataBR = (iso) => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`;
async function proximaCobranca(client, hoje = todayISO()) {
  if (!client || client.plan !== "mensalista") return null;
  let comp = competenciaAtual();
  const jaTem = await prisma.invoice.findFirst({
    where: { clientId: client.id, competencia: comp, status: { not: "cancelado" } },
  });
  if (jaTem) comp = somarComp(comp, 1);
  const vencimento = vencimentoBruto(client, comp);
  const nasceEm = addDays(vencimento, -ANTECEDENCIA_DIAS);
  return {
    competencia: comp,
    vencimento,
    geraEm: nasceEm < hoje ? hoje : nasceEm,
    naProximaRodada: nasceEm <= hoje,
    // Com a geração automática desligada, a data acima é quando ELA pode gerar
    // pelo painel — nada nasce sozinho.
    automatica: !!SETTINGS.geracaoAuto,
  };
}

/**
 * Emite a cobrança Pix de uma mensalidade no Sicredi.
 * Fica separada de gerarMensalidade porque a reemissão (QR vencido) precisa
 * exatamente do mesmo trabalho, só que com outra via (seq) e outra expiração.
 * @returns {{txid: string, pixCode: string|null}}
 */
async function emitirCobrancaMensalidade({ client, comp, valorCents, expiraEm, seq = 0 }) {
  const cpf = (client.cpf || "").replace(/\D/g, "");
  if (!cpf) throw Object.assign(new Error("Cadastre o CPF do aluno antes de gerar a cobrança."), { code: 400 });
  if (!validarCPF(cpf)) {
    throw Object.assign(new Error(`O CPF cadastrado para ${client.name} (${client.cpf}) é inválido. Corrija o CPF no cadastro da aluna para gerar o Pix.`), { code: 400 });
  }
  const txid = txidMensalidade(client.id, comp, seq);
  const cob = await createCharge({
    txid,
    name: client.name,
    cpf,
    amountCents: valorCents,
    dueDate: expiraEm,
    description: `Mensalidade ${comp} — Fios que Curam`,
  });
  return { txid, pixCode: extractPix(cob) };
}

// Gera (ou reaproveita) o boleto da mensalidade de um aluno para uma competência
const gerarMensalidade = (clientId, competencia) =>
  umPorVez(`mensalidade:${clientId}`, () => gerarMensalidadeUmaVez(clientId, competencia));
async function gerarMensalidadeUmaVez(clientId, competencia) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw Object.assign(new Error("Aluno não encontrado"), { code: 404 });
  if (client.plan !== "mensalista") throw Object.assign(new Error("Aluno não é mensalista"), { code: 400 });
  /* Ex-aluna (inscrição cancelada) não gera cobrança nova. A rodada automática
     já pula quem está assim; sem esta trava, o botão "gerar boleto" do painel
     ainda emitia Pix para quem saiu do curso — e a aluna recebia cobrança pelo
     portal de um mês que ela não vai cursar. A mensalidade volta a nascer quando
     a inscrição for reativada. */
  if (client.status === "cancelado")
    throw Object.assign(
      new Error(`${client.name} está inativa (ex-aluna) — reative a inscrição para gerar a mensalidade.`),
      { code: 409, codigo: "ALUNA_INATIVA" }
    );
  const comp = competencia || competenciaAtual();
  // já existe para essa competência? reaproveita
  const existing = await prisma.invoice.findFirst({ where: { clientId, competencia: comp } });
  if (existing) return existing;
  // Valor DA COMPETÊNCIA: respeita o desconto/promoção marcada para este mês.
  /* PACOTE da campanha (ver gravarPacote). O mês da cobrança nasce com o valor
     do pacote e a descrição dele; os meses cobertos nascem quitados em R$ 0 —
     mas só depois que o Pix do pacote cair. Antes disso não nascem: a cobrança
     do pacote em aberto já é o que ela deve, e um "pago" de R$ 0 ali daria por
     quitado um mês que ninguém pagou.
     Pacote que passou do fim da campanha sem pagamento cai aqui mesmo, antes
     de qualquer conta: o mês nasce como um mês comum. */
  let precoPacote = await prisma.monthlyPrice.findFirst({ where: { clientId, competencia: comp, origem: "pacote" } });
  if (precoPacote && await expirarPacoteNaoPago(await cobrancaDoPacote(clientId, comp))) {
    precoPacote = await prisma.monthlyPrice.findFirst({ where: { clientId, competencia: comp, origem: "pacote" } });
  }
  const valor = await valorDaCompetencia(client, comp);
  if (precoPacote && precoPacote.amountCents === 0) {
    const cob = await cobrancaDoPacote(clientId, comp);
    if (!cob?.paga) {
      throw Object.assign(
        new Error(`${nomeMes(comp)} faz parte do pacote de ${client.name}, que ainda não foi pago — a mensalidade nasce quitada quando o Pix do pacote cair.`),
        { code: 409, codigo: "PACOTE_NAO_PAGO" }
      );
    }
    return prisma.invoice.create({
      data: {
        clientId, competencia: comp, amountCents: 0, dueDate: vencimentoDe(client, comp), status: "pago",
        paidAt: cob.pagoEm || todayISO(), descricao: (precoPacote.motivo || "Coberta pelo pacote").slice(0, 200),
      },
    });
  }
  const descricao = precoPacote ? (precoPacote.motivo || "Pacote").slice(0, 200) : null;
  /* O Pix do pacote vence no prazo da campanha (no dia do uso, ou até a data
     marcada), não no vencimento normal daquele mês. */
  let venceOPacote = null, limitePacote = null;
  if (precoPacote && precoPacote.amountCents > 0) {
    const cob = await cobrancaDoPacote(clientId, comp);
    if (cob?.vence) venceOPacote = cob.vence < todayISO() ? todayISO() : cob.vence;
    limitePacote = cob?.limite || null;
  }
  /* Mês zerado por código de promoção (ex.: "2º mês grátis"): nasce quitado.
     O Sicredi não emite Pix de R$ 0, e sem esta saída o mês cairia no erro
     abaixo. Só o preço gravado pelo VOUCHER entra aqui — R$ 0 de qualquer
     outra origem continua sendo erro de cadastro, como sempre foi. */
  if (!valor) {
    const cortesia = await prisma.monthlyPrice.findFirst({
      where: { clientId, competencia: comp, origem: "voucher", amountCents: 0 },
    });
    if (cortesia) {
      return prisma.invoice.create({
        data: { clientId, competencia: comp, amountCents: 0, dueDate: vencimentoDe(client, comp), status: "pago", paidAt: todayISO() },
      });
    }
  }
  if (!valor) throw Object.assign(new Error("Defina o valor da mensalidade (no aluno ou nas Configurações)."), { code: 400 });
  const dueDate = venceOPacote || vencimentoDe(client, comp);
  const valorCents = Math.round(valor * 100);
  let txid = null, pixCode = null, pixExpiresOn = null;
  if (sicrediConfigured()) {
    // Se o Sicredi falhar, a mensalidade ainda precisa existir aqui — senão a aluna
    // fica sem cobrança nenhuma. Fica sem Pix e a tela oferece gerar de novo.
    try {
      // O Pix do pacote morre no fim da campanha, não no horizonte de sempre
      const validade = limiteDoPix(validadeDoPix(dueDate), limitePacote);
      ({ txid, pixCode } = await emitirCobrancaMensalidade({ client, comp, valorCents, expiraEm: validade }));
      pixExpiresOn = validade;
    } catch (e) {
      // Falta de CPF é erro de cadastro, não falha do banco: sobe para a tela
      // em vez de criar silenciosamente uma mensalidade sem como pagar.
      if (e.code === 400) throw e;
      console.warn(`[mensalidade] Sicredi falhou para ${client.name} (${comp}): ${e.message}. Mensalidade registrada sem Pix.`);
      txid = null; pixCode = null; pixExpiresOn = null;
    }
  }
  return prisma.invoice.create({
    data: { clientId, competencia: comp, amountCents: valorCents, dueDate, status: "pendente", txid, pixCode, pixExpiresOn, semPix: false, descricao },
  });
}

// Quantos dias a cobrança reemitida fica válida. A mensalidade continua vencida
// para efeito de atraso (dueDate não muda) — o que se renova é só o prazo do QR.
const VALIDADE_REEMISSAO_DIAS = 3;

/* Com SETTINGS.pixExpira DESLIGADA (o padrão hoje), o Pix não morre no
   vencimento: a cobrança nasce com um horizonte longo e continua pagável mesmo
   em atraso. Ligando a chave nas Configurações, volta a expirar no vencimento e
   a reemissão de 3 dias entra em cena de novo.
   Zero não existe no Sicredi — toda cobrança tem prazo — então "sem vencimento"
   é, na prática, este horizonte. */
const PIX_HORIZONTE_DIAS = 90;
const validadeDoPix = (dueDate) =>
  SETTINGS.pixExpira ? dueDate : addDays(todayISO(), PIX_HORIZONTE_DIAS);
// Validade encurtada para não passar de `limite` (o fim da campanha do pacote)
const limiteDoPix = (validade, limite) => (limite && limite < validade ? limite : validade);

/* Último dia em que a mensalidade pode ser paga, quando ela é o Pix de um
   pacote de campanha ainda não pago; null para as demais (que seguem as regras
   de atraso de sempre). */
async function limiteDoPacoteDaMensalidade(inv) {
  if (!inv || inv.status !== "pendente") return null;
  const preco = await prisma.monthlyPrice.findFirst({
    where: { clientId: inv.clientId, competencia: inv.competencia, origem: "pacote", amountCents: { gt: 0 } },
  });
  if (!preco) return null;
  const cob = await cobrancaDoPacote(inv.clientId, inv.competencia);
  return cob && !cob.paga && cob.comp === inv.competencia ? cob : null;
}

// Até quando o Pix guardado é pagável. Mensalidades criadas antes da coluna
// pixExpiresOn existir não têm o campo: nelas a validade era o próprio vencimento.
const pixValidoEm = (inv) => inv.pixExpiresOn || inv.dueDate;

/* ---------- atraso: multa e juros (ver MULTA_ATRASO_REAIS em regrasAula.js) ----------
   O valor ORIGINAL da mensalidade (amountCents) nunca muda. O que muda é quanto
   ela custa HOJE, e isso é recalculado toda vez que alguém pede o Pix. */

// Quanto custa hoje: { dias, multaCents, jurosCents, totalCents, atrasada }
const encargosHoje = (inv, hoje = todayISO()) => encargosDe(inv, hoje);
// Quanto o QR guardado está cobrando — `encargosAte` diz a data em que ele foi calculado
const totalDoPixAtual = (inv) => encargosDaMensalidade(inv, inv.encargosAte || inv.dueDate).totalCents;

/* Depois desta via, paramos de reemitir. O txid comporta `seq` até 99 e cada
   reemissão gasta uma; com uma aluna que atrase muitos meses, é melhor congelar
   o QR (e a Inêz acertar a diferença por fora) do que a tela quebrar. */
const SEQ_LIMITE_REEMISSAO = 90;

/**
 * Devolve um Pix pagável para uma mensalidade em aberto. Reemite quando:
 *   a) não há Pix guardado, ou
 *   b) o anterior expirou (o Sicredi recusa QR vencido), ou
 *   c) o valor mudou — a multa entrou ou os juros do dia subiram um centavo.
 *
 * O caso (c) é o que faz a multa chegar de fato na aluna: sem ele, o QR antigo
 * continuaria cobrando o valor sem acréscimo.
 */
async function pixPagavelDaMensalidade(invoice) {
  const hoje = todayISO();

  /* Pix de pacote de campanha: pagável só até o fim da campanha. Passou disso,
     o pacote cai e o que sobra é a mensalidade comum do mês — é ela que segue. */
  const pacote = await limiteDoPacoteDaMensalidade(invoice);
  if (pacote?.limite && pacote.limite < hoje) {
    if (await expirarPacoteNaoPago(pacote)) {
      throw Object.assign(
        new Error(`O prazo para pagar o pacote acabou em ${fmtDiaBR(pacote.limite)}, junto com a campanha. A mensalidade de ${nomeMes(invoice.competencia)} volta ao valor e ao vencimento de sempre. 💚`),
        { code: 409, codigo: "PACOTE_EXPIRADO" }
      );
    }
    invoice = await prisma.invoice.findUnique({ where: { id: invoice.id } });
    if (invoice.status !== "pendente") return invoice;
  }
  const limitePacote = pacote?.limite || null;

  const devido = encargosHoje(invoice, hoje);
  const valorMudou = invoice.pixCode
    ? (totalDoPixAtual(invoice) !== devido.totalCents || (invoice.encargosAte && !temAcrescimo(devido)))
    : false;
  // Reaproveitar enquanto vale E enquanto o valor não muda é o que impede a
  // reemissão a cada clique — sem isso o `seq` estouraria o teto rapidinho.
  if (invoice.pixCode && pixValidoEm(invoice) >= hoje && !valorMudou) return invoice;
  if (!sicrediConfigured()) throw Object.assign(new Error("Pagamento por Pix indisponível no momento."), { code: 503 });
  const client = await prisma.client.findUnique({ where: { id: invoice.clientId } });
  if (!client) throw Object.assign(new Error("Aluno não encontrado"), { code: 404 });
  const seq = (parseTxid(invoice.txid)?.seq || 0) + 1;
  if (seq > SEQ_LIMITE_REEMISSAO) {
    // Sem QR nenhum não dá para seguir; com um QR velho, entregamos o que existe.
    if (invoice.pixCode) {
      console.warn(`[mensalidade] invoice ${invoice.id}: limite de reemissões — mantendo o Pix atual.`);
      return invoice;
    }
    throw Object.assign(new Error("Não consegui gerar o Pix desta mensalidade. Chame a gente no WhatsApp. 💚"), { code: 400 });
  }
  // Com a trava desligada a reemissão já nasce com o horizonte longo, para a
  // aluna não precisar voltar aqui a cada três dias.
  const pixExpiresOn = limiteDoPix(SETTINGS.pixExpira
    ? addDays(hoje, VALIDADE_REEMISSAO_DIAS)
    : addDays(hoje, PIX_HORIZONTE_DIAS), limitePacote);
  const { txid, pixCode } = await emitirCobrancaMensalidade({
    client,
    comp: invoice.competencia,
    // é AQUI que a multa e os juros entram na cobrança
    valorCents: devido.totalCents,
    expiraEm: pixExpiresOn,
    seq,
  });
  // A cobrança antiga não precisa ser cancelada: ela já expirou sozinha. E se a
  // aluna pagar por um QR antigo que ainda estava aberto, parseTxid encontra a
  // mensalidade por cliente + competência e a baixa acontece do mesmo jeito.
  return prisma.invoice.update({
    where: { id: invoice.id },
    // encargosAte guarda a data da conta embutida neste QR — é o que permite
    // saber, na próxima visita, se ele ainda cobra o valor certo.
    data: { txid, pixCode, pixExpiresOn, encargosAte: temAcrescimo(devido) ? hoje : null },
  });
}

// Gerar boleto da mensalidade (manual) — body opcional { competencia: 'YYYY-MM' }
app.post("/api/clients/:id/invoice", wrap(async (req, res) => {
  try {
    const inv = await gerarMensalidade(Number(req.params.id), req.body?.competencia);
    res.json(inv);
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
}));

/* Marcar mensalidade como paga (baixa manual).
   Registra o pagamento manual da mensalidade (dinheiro, transferência, etc).
   Não afeta as cobranças dos meses seguintes — mas fecha o QR DESTE mês no
   banco: paga por fora, ele não pode continuar pagável (ver fecharCobrancas). */
app.post("/api/invoices/:id/pay", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { pacoteUsoId, forma, paidAt } = req.body || {};
  let inv;
  try {
    const pagamento = pacoteUsoId == null ? null : pagamentoPorFora({ data: paidAt, forma });
    const where = pagamento ? await filtroBaixaDePacote(id, pacoteUsoId, pagamento.data) : { id, status: "pendente" };
    inv = await prisma.invoice.update({
      where,
      data: {
        status: "pago", paidAt: pagamento?.data || paidAt || todayISO(),
        baixaManual: !!pagamento || req.body?.manual !== false, recebidoCents: null, pagoPorTxid: null,
      },
    });
  } catch (e) {
    if (e.code === "P2025") return res.status(409).json({ error: "Esta cobrança não está mais em aberto. Atualize a tela antes de dar baixa." });
    if (pacoteUsoId == null) throw e;
    if (!Number.isInteger(e.code)) throw e;
    return res.status(e.code).json({ error: e.message });
  }
  await fecharPixDaMensalidade(inv, "baixa manual");
  res.json(inv);
}));

// Cancelar mensalidade (e o QR dela no banco)
app.post("/api/invoices/:id/cancel", wrap(async (req, res) => {
  const inv = await prisma.invoice.update({ where: { id: Number(req.params.id) }, data: { status: "cancelado" } });
  await fecharPixDaMensalidade(inv, "mensalidade cancelada");
  res.json(inv);
}));

/* Alterar data de vencimento e dados da mensalidade (mesmo que esteja em atraso) */
app.patch("/api/invoices/:id", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const cur = await prisma.invoice.findUnique({ where: { id } });
  if (!cur) return res.status(404).json({ error: "Mensalidade não encontrada." });

  const data = {};
  if (req.body.dueDate !== undefined) {
    const dd = String(req.body.dueDate).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dd)) return res.status(400).json({ error: "Data de vencimento inválida (formato AAAA-MM-DD)." });
    if (dd !== cur.dueDate) {
      data.dueDate = dd;
      // Ao alterar o vencimento para data futura/hoje, zera marcadores de avisos já disparados
      if (dd >= todayISO()) {
        data.avisoAVencerAt = null;
        data.avisoAtrasoAt = null;
        data.avisoAtraso2At = null;
      }
      /* Se a data de vencimento mudou, anula o Pix anterior para que um novo
         seja gerado com a data e encargos corretos. O `txid` FICA: é ele que
         diz até que via as reemissões já foram. Apagá-lo fazia a próxima via
         recomeçar do 01 — e se a 01 já existia, o PUT idempotente do Sicredi
         devolvia a cobrança antiga, com o valor antigo. */
      if (cur.pixCode || cur.encargosAte) {
        data.encargosAte = null;
        data.pixCode = null;
        data.pixExpiresOn = null;
      }
    }
  }
  if (req.body.amountCents !== undefined) {
    const val = Math.round(Number(req.body.amountCents));
    if (val && val !== cur.amountCents) {
      data.amountCents = val;
      data.pixCode = null; // o txid fica — ver o comentário do vencimento acima
      data.pixExpiresOn = null;
      data.encargosAte = null;
    }
  }
  if (req.body.semPix !== undefined) {
    data.semPix = !!req.body.semPix;
  }

  const updated = await prisma.invoice.update({ where: { id }, data });
  /* O QR descartado aqui ainda vale no banco: fecha, senão a aluna pagaria o
     valor (ou os encargos) de antes e o sistema daria o mês por quitado. */
  if (cur.status === "pendente" && cur.pixCode && data.pixCode === null) {
    await fecharPixDaMensalidade(cur, "vencimento ou valor alterado");
  }
  res.json(comEncargos(updated));
}));


/* Reemitir o Pix de uma mensalidade, pelo painel.
   Existe porque mudar o valor apaga o QR antigo (ele cobrava o preço velho) e a
   Inêz precisa do código novo na mão para mandar pelo WhatsApp — sem depender de
   a aluna abrir o portal primeiro. */
app.post("/api/invoices/:id/pix", wrap(async (req, res) => {
  let inv = await prisma.invoice.findUnique({ where: { id: Number(req.params.id) } });
  if (!inv) return res.status(404).json({ error: "Mensalidade não encontrada." });
  if (inv.status !== "pendente") return res.status(400).json({ error: "Esta mensalidade não está em aberto." });
  /* Saída da supressão: pedir o Pix aqui é a Inêz dizendo que desta vez quer o
     código na mão. A marca da baixa manual sai e a emissão segue normal. */
  if (inv.semPix) {
    inv = await prisma.invoice.update({ where: { id: inv.id }, data: { semPix: false } });
  }
  try {
    res.json(comEncargos(await pixPagavelDaMensalidade(inv)));
  } catch (e) {
    res.status(e.code || 503).json({ error: e.message || "Não consegui gerar o Pix agora." });
  }
}));

/* ---------- VALOR DA MENSALIDADE: alteração pela admin ----------
   Três coisas diferentes que a tela chama de "mudar o valor", e que aqui são
   deliberadamente separadas:

   1. RECORRENTE  → Client.monthlyValue. Vale de agora em diante, para sempre.
   2. UM OU MAIS MESES → MonthlyPrice. Desconto pontual ou promoção de N meses;
      passada a competência o valor volta sozinho ao recorrente. É por isso que a
      promoção não precisa de "data de fim": ela simplesmente deixa de existir.
   3. REAJUSTE GERAL → mexe na tabela de preços (vale para quem entrar depois) e,
      opcionalmente, no valor individual de quem já está matriculada.

   Em todos os casos, mês que JÁ tem mensalidade paga não é tocado: o dinheiro já
   entrou, mudar o valor ali seria reescrever a história. Mensalidade pendente é
   atualizada e o Pix reemitido — senão o QR antigo continuaria cobrando o valor
   velho e o desconto não chegaria na aluna. */

const compValida = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ""));

// Soma n meses a uma competência 'YYYY-MM'
const addComp = (comp, n) => {
  const [y, m] = comp.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

const MESES_PROMO_MAX = 24;

/* Grava o valor de um mês e propaga para a mensalidade daquele mês, se já
   existir. Devolve o que aconteceu, para a tela poder dizer em números.
   `valorReais` null apaga o combinado e o mês volta ao valor recorrente. */
async function aplicarValorNaCompetencia(client, comp, valorReais, { origem = "ajuste", motivo = null } = {}) {
  const inv = await prisma.invoice.findFirst({ where: { clientId: client.id, competencia: comp } });
  if (inv && inv.status === "pago") return { comp, resultado: "pago", valor: inv.amountCents / 100 };

  if (valorReais == null) {
    await prisma.monthlyPrice.deleteMany({ where: { clientId: client.id, competencia: comp } });
  } else {
    const amountCents = Math.round(Number(valorReais) * 100);
    await prisma.monthlyPrice.upsert({
      where: { clientId_competencia: { clientId: client.id, competencia: comp } },
      update: { amountCents, origem, motivo },
      create: { clientId: client.id, competencia: comp, amountCents, origem, motivo },
    });
  }

  // Valor que passa a valer para este mês depois da mudança acima
  const efetivo = await valorDaCompetencia(client, comp);
  if (!inv) return { comp, resultado: "agendado", valor: efetivo }; // ainda sem boleto: nasce já com o valor novo
  if (inv.status === "cancelado") return { comp, resultado: "cancelado", valor: efetivo };

  const novoCents = Math.round(efetivo * 100);
  if (novoCents === inv.amountCents) return { comp, resultado: "sem_mudanca", valor: efetivo };

  /* Zera o Pix guardado junto com o valor. Sem isso o QR antigo continuaria
     pagável cobrando o valor velho — a aluna pagaria o preço de antes e o
     sistema daria a mensalidade por quitada. O novo QR é emitido na próxima vez
     que alguém pedir o Pix (portal da aluna ou botão da tela). */
  const atualizada = await prisma.invoice.update({
    where: { id: inv.id },
    data: { amountCents: novoCents, pixCode: null, pixExpiresOn: null, encargosAte: null },
  });
  // Zerar o pixCode aqui não fecha o QR no banco: ele continuaria pagável.
  if (inv.pixCode || inv.txid) await fecharPixDaMensalidade(inv, "valor da mensalidade alterado");
  return { comp, resultado: "atualizada", valor: efetivo, invoiceId: atualizada.id };
}

/**
 * Altera o valor da mensalidade de uma aluna.
 * body: {
 *   valor: number,                       // R$; obrigatório (exceto escopo "limpar")
 *   escopo: "recorrente" | "mes_atual" | "proximo_mes" | "competencias" | "promocao" | "limpar",
 *   aplicarNoMesAtual?: boolean,         // só no escopo "recorrente"
 *   competencias?: string[],             // escopo "competencias" / "limpar"
 *   meses?: number, inicio?: 'YYYY-MM',  // escopo "promocao"
 *   motivo?: string
 * }
 */
app.post("/api/clients/:id/mensalidade-valor", wrap(async (req, res) => {
  const id = Number(req.params.id);
  const client = await prisma.client.findUnique({ where: { id } });
  if (!client) return res.status(404).json({ error: "Aluna não encontrada." });

  const { escopo, aplicarNoMesAtual, motivo } = req.body || {};
  const limpando = escopo === "limpar";
  const valor = limpando ? null : Number(req.body?.valor);
  /* Zero é recusado de propósito: não existe cobrança Pix de R$ 0 no Sicredi, e
     uma mensalidade sem como pagar deixaria a aluna presa em "pendente" para
     sempre. Mês de cortesia se resolve cancelando a mensalidade daquele mês
     (botão na aba Mensalidades), não zerando o valor. */
  if (!limpando && (!Number.isFinite(valor) || valor <= 0)) {
    return res.status(400).json({
      error: valor === 0
        ? "Não dá para cobrar R$ 0 — para isentar um mês, cancele a mensalidade dele."
        : "Informe um valor válido.",
    });
  }

  const atual = competenciaAtual();
  const anterior = mensalidadeValorDe(client);
  const nota = (motivo || "").trim().slice(0, 200) || null;
  let alvos = [];
  let origem = "ajuste";
  let recorrente = null;

  switch (escopo) {
    case "recorrente":
      recorrente = valor;
      // O mês corrente só entra se você mandar: a mensalidade dele pode já estar
      // combinada (ou até emitida) no valor antigo, e mudar sem pedir seria
      // alterar uma cobrança que a aluna já viu.
      if (aplicarNoMesAtual) alvos = [atual];
      break;
    case "mes_atual":
      alvos = [atual];
      origem = "desconto";
      break;
    case "proximo_mes":
      alvos = [addComp(atual, 1)];
      origem = "desconto";
      break;
    case "competencias": {
      const lista = (req.body?.competencias || []).filter(compValida);
      if (!lista.length) return res.status(400).json({ error: "Escolha ao menos um mês." });
      alvos = [...new Set(lista)].sort();
      origem = "desconto";
      break;
    }
    case "promocao": {
      const meses = Math.max(1, Math.min(MESES_PROMO_MAX, parseInt(req.body?.meses, 10) || 0));
      if (!meses) return res.status(400).json({ error: "Informe por quantos meses a promoção vale." });
      const inicio = compValida(req.body?.inicio) ? req.body.inicio : atual;
      alvos = Array.from({ length: meses }, (_, i) => addComp(inicio, i));
      origem = "promocao";
      break;
    }
    case "limpar": {
      const lista = (req.body?.competencias || []).filter(compValida);
      if (!lista.length) return res.status(400).json({ error: "Escolha ao menos um mês." });
      alvos = [...new Set(lista)].sort();
      break;
    }
    default:
      return res.status(400).json({ error: "Escopo de alteração inválido." });
  }

  // Escopo recorrente: o valor individual da aluna passa a ser este.
  if (recorrente != null) {
    await prisma.client.update({ where: { id }, data: { monthlyValue: recorrente } });
  }
  // Recarrega: aplicarValorNaCompetencia precisa enxergar o monthlyValue novo
  // para calcular o valor efetivo de cada mês.
  const atualizado = await prisma.client.findUnique({ where: { id } });

  const detalhes = [];
  for (const comp of alvos) {
    // No "aplicar já no mês atual" do recorrente não criamos combinado nenhum:
    // apagamos o que houvesse e deixamos o mês seguir o valor recorrente novo.
    const v = recorrente != null ? null : valor;
    detalhes.push(await aplicarValorNaCompetencia(atualizado, comp, v, { origem, motivo: nota }));
  }

  const bloqueados = detalhes.filter((d) => d.resultado === "pago").map((d) => d.comp);
  res.json({
    client: atualizado,
    escopo,
    valorAnterior: anterior,
    valorNovo: limpando ? mensalidadeValorDe(atualizado) : valor,
    competencias: alvos,
    detalhes,
    atualizadas: detalhes.filter((d) => d.resultado === "atualizada").length,
    bloqueados,
  });
}));

/* Prévia do reajuste geral: quem seria afetado e por quanto. A tela chama isto
   antes de aplicar — reajuste é irreversível na prática (não há "desfazer" que
   saiba qual era o valor de cada uma), então vale ver a conta antes. */
function calcularReajuste(base, { tipo, valor }) {
  const n = Number(valor) || 0;
  const novo = tipo === "percentual" ? base * (1 + n / 100) : base + n;
  return Math.max(0, Math.round(novo * 100) / 100);
}

app.post("/api/mensalidades/reajuste/preview", wrap(async (req, res) => {
  const { tipo = "percentual", valor = 0 } = req.body || {};
  const mensalistas = await prisma.client.findMany({
    where: { plan: "mensalista", status: "ativo" }, orderBy: { name: "asc" },
  });
  res.json({
    tabela: {
      ...Object.fromEntries(FREQS_PLANO.map((f) => {
        const antes = SETTINGS[`valorPlano${f}x`];
        return [`plano${f}x`, { antes, depois: calcularReajuste(antes, { tipo, valor }) }];
      })),
    },
    // Quem tem valor individual não é arrastada junto: a tela lista para você
    // marcar uma a uma quem entra no reajuste (pode haver desconto combinado).
    individuais: mensalistas.filter((c) => c.monthlyValue != null).map((c) => ({
      id: c.id, name: c.name, weeklyFreq: c.weeklyFreq,
      antes: c.monthlyValue, depois: calcularReajuste(c.monthlyValue, { tipo, valor }),
    })),
    naTabela: mensalistas.filter((c) => c.monthlyValue == null).map((c) => ({
      id: c.id, name: c.name, weeklyFreq: c.weeklyFreq, antes: mensalidadeValorDe(c),
    })),
  });
}));

/**
 * Reajuste geral.
 * body: {
 *   tipo: "percentual" | "reais",
 *   valor: number,
 *   atualizarTabela?: boolean,   // sobe planos 1x a 4x → vale para quem entrar depois
 *   individuais?: number[]       // ids das alunas com valor próprio que entram
 * }
 * Não mexe em mensalidade já gerada: o reajuste vale do próximo boleto em diante.
 */
app.post("/api/mensalidades/reajuste", wrap(async (req, res) => {
  const { tipo = "percentual", valor = 0, atualizarTabela = true, individuais = [] } = req.body || {};
  const n = Number(valor);
  if (!Number.isFinite(n) || n === 0) return res.status(400).json({ error: "Informe o reajuste." });

  let tabela = null;
  if (atualizarTabela) {
    const d = Object.fromEntries(FREQS_PLANO.map((f) =>
      [`valorPlano${f}x`, calcularReajuste(SETTINGS[`valorPlano${f}x`], { tipo, valor: n })]));
    await prisma.settings.upsert({ where: { id: 1 }, update: d, create: { id: 1, ...d } });
    await loadSettings(); // sem isto, mensalidadeValorDe seguiria com o preço velho
    tabela = Object.fromEntries(FREQS_PLANO.map((f) => [`plano${f}x`, d[`valorPlano${f}x`]]));
  }

  const ids = [...new Set((individuais || []).map(Number).filter(Boolean))];
  const alteradas = [];
  for (const id of ids) {
    const c = await prisma.client.findUnique({ where: { id } });
    if (!c || c.monthlyValue == null) continue;
    const novo = calcularReajuste(c.monthlyValue, { tipo, valor: n });
    await prisma.client.update({ where: { id }, data: { monthlyValue: novo } });
    alteradas.push({ id, name: c.name, antes: c.monthlyValue, depois: novo });
  }

  console.log(`[reajuste] ${tipo} ${n} · tabela ${atualizarTabela ? "sim" : "não"} · ${alteradas.length} valor(es) individual(is).`);
  res.json({ tabela, individuais: alteradas });
}));

/* ===================== CAMPANHAS COM CÓDIGO (VOUCHER) =====================
   A Inêz cadastra a campanha no painel; a aluna digita o código na matrícula
   pelo site (/agendar) ou na mensalidade, pelo portal. As contas moram em
   src/vouchers.js (com teste); aqui fica só o que mexe no banco.

   O voucher é um PLUS por cima do fluxo de sempre e foi encaixado para não
   abrir caminho novo de dinheiro:
   • na MATRÍCULA ele só muda `value` e `taxaMatricula` da reserva ANTES do Pix
     nascer — o resto (Pix, baixa, grade, 1ª fatura) é o caminho de sempre;
   • nos MESES SEGUINTES ele grava MonthlyPrice (origem "voucher"), o mesmo
     mecanismo da promoção manual da ficha: passada a competência, acabou;
   • na MENSALIDADE de quem já estuda ele usa aplicarValorNaCompetencia, que já
     sabe não tocar em mês pago e zerar o QR que cobrava o valor velho.

   "Os X primeiros" (limiteUsos): o uso nasce RESERVADO quando a reserva com
   Pix é criada e vira CONFIRMADO quando o banco confirma. Reserva que expira
   (a vaga caiu sem pagamento) devolve a vaga da campanha — quem confere isso é
   conciliarUsosVoucher, chamada antes de cada contagem. A contagem e a reserva
   acontecem dentro de uma transação com a linha da campanha travada
   (SELECT … FOR UPDATE): duas alunas pagando ao mesmo tempo não furam o limite. */

// Uso reservado que nunca ganhou reserva/mensalidade (erro no meio do caminho)
const VOUCHER_RESERVA_ORFA_MIN = 30;
const erroVoucher = (msg, code = 409) => Object.assign(new Error(msg), { code });

async function conciliarUsosVoucher(voucherId, db = prisma) {
  const pendentes = await db.voucherUso.findMany({
    where: { voucherId, OR: [{ status: "reservado" }, { status: "expirado", bookingId: { not: null } }] },
  });
  for (const u of pendentes) {
    let novo = null;
    if (u.bookingId) {
      const b = await db.booking.findUnique({ where: { id: u.bookingId } });
      // pagou (mesmo depois do prazo da vaga): o uso vale — o dinheiro entrou com o desconto
      if (b?.paid) novo = "confirmado";
      else if (u.status === "reservado" && (!b || b.status === "cancelada")) novo = "expirado";
    } else if (u.contexto === "mensalidade") {
      // nasce e vira confirmado na mesma chamada; não há prazo a vigiar
    } else if (Date.now() - new Date(u.createdAt).getTime() > VOUCHER_RESERVA_ORFA_MIN * 60_000) {
      novo = "expirado";
    }
    if (novo && novo !== u.status) {
      await db.voucherUso.update({
        where: { id: u.id },
        data: { status: novo, ...(novo === "confirmado" ? { confirmadoAt: u.confirmadoAt || todayISO() } : {}) },
      });
    }
  }
}

const contarUsosVoucher = (voucherId, db = prisma) =>
  db.voucherUso.count({ where: { voucherId, status: { in: STATUS_QUE_CONTAM } } });

// Uma vez por pessoa, por campanha: pela ficha OU pelo CPF (a ficha da aluna
// nova nasce junto com a reserva — antes disso, só o CPF a identifica).
async function jaUsouVoucher(voucherId, { clientId, cpf }, db = prisma) {
  const quem = [
    ...(clientId ? [{ clientId }] : []),
    ...(onlyDigits(cpf).length === 11 ? [{ cpf: onlyDigits(cpf) }] : []),
  ];
  if (!quem.length) return false;
  return !!(await db.voucherUso.findFirst({
    where: { voucherId, status: { in: STATUS_QUE_CONTAM }, OR: quem },
  }));
}

async function buscarVoucher(codigo) {
  const c = normalizarCodigo(codigo);
  if (!c) return null;
  const v = await prisma.voucher.findUnique({ where: { codigo: c } });
  // O código interno do convite não vale: quem vale é o de cada aluna.
  if (v) return v.convite ? null : v;
  return convites.voucherDoConvite(c);
}

const convites = criarConvites({
  prisma, hoje: () => todayISO(), emDia: mensalidadeEmDia, exigirEmDia, somarDias: addDays, somarComp, nomeMes, fmtDia: (d) => fmtDiaBR(d), moeda: (v) => moedaBR(v),
  valorDaCompetencia, aplicarValorNaCompetencia, anotarNaFicha, conciliarUsos: conciliarUsosVoucher,
  // já fez matrícula, já foi aluna ou já pagou uma aula avulsa, em qualquer unidade
  jaEhAluna: (c) => jaFezMatricula(c) || ehExAluna(c),
});
app.use(convites.router);
const dispararConvites = () => convites.rodada().catch((e) => console.warn("[convite]", e.message));
setInterval(dispararConvites, 30 * 60 * 1000);
setTimeout(dispararConvites, 50_000);

/* A lead que veio por convite sai do funil como indicação, com o nome de quem
   convidou. O código é prova melhor da origem do que a UTM da visita. */
async function marcarLeadDoConvite(client, v) {
  if (!v?.conviteDe || !client) return;
  try {
    const detalhe = `Convite de ${v.conviteDe.name}`.slice(0, 200);
    const lead = await prisma.lead.findUnique({ where: { clientId: client.id } });
    if (!lead || lead.origemDetalhe === detalhe) return;
    await prisma.lead.update({ where: { id: lead.id }, data: { origem: "indicacao", origemDetalhe: detalhe } });
    await eventoLead(lead.id, "sistema", `🤝 ${detalhe} (código ${v.codigo}).`);
  } catch (e) { console.warn("[convite] lead:", e.message); }
}

/* Confere sem reservar: é o que a tela mostra ao tocar em "Aplicar". */
async function conferirVoucher(v, { contexto, freq, unidade, clientId, cpf, hoje = todayISO() }) {
  if (v) await conciliarUsosVoucher(v.id);
  const usados = v ? await contarUsosVoucher(v.id) : 0;
  const motivo = motivoRecusa(v, { hoje, usados, contexto, freq, unidade });
  if (motivo) throw erroVoucher(motivo, v ? 409 : 404);
  await convites.conferirConvite(v, { clientId, cpf });
  if (await jaUsouVoucher(v.id, { clientId, cpf }))
    throw erroVoucher("Você já usou este código — cada pessoa usa uma vez. 💚");
  return { usados };
}

/* Reserva a vaga na campanha, de forma atômica com a contagem. */
async function reservarUsoVoucher(v, regra, dados) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`Voucher\` WHERE id = ${v.id} FOR UPDATE`;
    await conciliarUsosVoucher(v.id, tx);
    const usados = await contarUsosVoucher(v.id, tx);
    const motivo = motivoRecusa(v, { hoje: todayISO(), usados, ...regra });
    if (motivo) throw erroVoucher(motivo);
    await convites.conferirConvite(v, { clientId: dados.clientId, cpf: dados.cpf }, tx);
    if (await jaUsouVoucher(v.id, { clientId: dados.clientId, cpf: dados.cpf }, tx))
      throw erroVoucher("Você já usou este código — cada pessoa usa uma vez. 💚");
    return tx.voucherUso.create({ data: {
      ...dados, voucherId: v.id, status: "reservado",
      ...(v.conviteDe ? { conviteClientId: v.conviteDe.id, conviteCodigo: v.codigo, resumo: `${v.descricao}: ${dados.resumo}`.slice(0, 300) } : {}),
    } });
  });
}

const motivoDoVoucher = (v) => `Voucher ${v.codigo} — ${v.nome}`.slice(0, 200);

// Escreve na ficha (é onde a Inêz olha) — no topo, como os outros avisos.
async function anotarNaFicha(clientId, linha) {
  const c = await prisma.client.findUnique({ where: { id: clientId } });
  if (!c) return;
  await prisma.client.update({ where: { id: c.id }, data: { notes: [linha, c.notes].filter(Boolean).join("\n") } });
}

/* Preço do voucher nos meses seguintes. Guarda o preço especial que havia
   antes em cada mês, para o cancelamento conseguir devolver tudo como estava. */
async function gravarMesesDoVoucher(client, v, comps, { baseDoMes = {} } = {}) {
  const meses = [];
  for (const comp of comps) {
    const antes = await prisma.monthlyPrice.findUnique({
      where: { clientId_competencia: { clientId: client.id, competencia: comp } },
    });
    const base = baseDoMes[comp] ?? (await valorDaCompetencia(client, comp));
    const novo = aplicarDesconto(base, v);
    const r = await aplicarValorNaCompetencia(client, comp, novo, { origem: "voucher", motivo: motivoDoVoucher(v) });
    if (r.resultado === "pago") continue; // mês já quitado não se reescreve
    meses.push({
      comp, depois: Math.round(novo * 100),
      antes: antes ? antes.amountCents : null,
      antesOrigem: antes?.origem || null, antesMotivo: antes?.motivo || null,
    });
  }
  return meses;
}

/* Confirmação do código usado numa reserva (matrícula ou avulsa), quando o
   pagamento cai — ou na hora, se o código zerou o valor. Idempotente: o uso
   já confirmado não é tocado de novo. Na matrícula grava os meses seguintes
   ANTES de converterEmMensalista, que gera a próxima mensalidade na hora. */
/* AULA AVULSA DE PRESENTE. Vira o mesmo passe da aula extra comprada no
   portal (ExtraPass), só que já nasce "pago", com R$ 0 e sem Pix: o portal
   mostra "escolha o horário" e a marcação segue o caminho de sempre
   (marcarAulaExtra com passe). `voucherUsoId` liga o passe ao uso do código —
   é por ele que o cancelamento do uso recolhe a aula ainda não marcada.
   Devolve quantos passes criou. */
async function darAulasDePresente(uso, clientId, quantidade, { origem = "campanha" } = {}) {
  const n = Math.max(0, Math.min(10, parseInt(quantidade, 10) || 0));
  if (!n || !clientId) return 0;
  const hoje = todayISO();
  for (let i = 0; i < n; i++) {
    await prisma.extraPass.create({
      data: { clientId, amountCents: 0, status: "pago", paidAt: hoje, voucherUsoId: uso.id },
    });
  }
  console.log(`[voucher] ficha ${clientId}: ${n} aula(s) avulsa(s) de presente (uso ${uso.id}, ${origem}).`);
  return n;
}

/* ===================== PACOTE =====================
   A regra (que meses, quanto) mora em vouchers.js → mesesDoPacote. Aqui ela
   vira MonthlyPrice com origem "pacote" — o mesmo mecanismo do desconto:
   • o mês da COBRANÇA guarda o valor do pacote (a soma das mensalidades dos
     meses pagos) e a descrição; gerarMensalidade o cobra como sempre, com Pix,
     vencimento, multa, aviso no WhatsApp — as regras de sempre;
   • os meses COBERTOS guardam R$ 0 e nascem quitados quando a rodada chegar
     neles, desde que a cobrança do pacote esteja paga (cobrancaDoPacote);
   • o mês seguinte ao pacote não tem preço gravado: volta a nascer sozinho,
     no valor normal.
   Cancelou a inscrição no meio do pacote? A inativação só cancela mensalidade
   PENDENTE e para de gerar as próximas: o pacote pago fica pago (não há
   devolução) e o mês seguinte não nasce — nada a fazer aqui. */
async function cobrancaDoPacote(clientId, comp) {
  const usos = await prisma.voucherUso.findMany({
    where: { clientId, status: { in: STATUS_QUE_CONTAM } },
    orderBy: { id: "desc" },
    include: { voucher: true },
  });
  for (const u of usos) {
    let meses;
    try { meses = JSON.parse(u.meses || "[]"); } catch { continue; }
    const cob = meses.find((m) => m.papel === "cobranca");
    if (!cob || !meses.some((m) => m.comp === comp)) continue;
    const inv = await prisma.invoice.findFirst({ where: { clientId, competencia: cob.comp } });
    /* O limite é o fim da campanha. Prorrogada, vale o fim novo também para quem
       já usou o código; encurtada, quem já usou fica com o prazo que recebeu. */
    const fimAgora = limiteDoPacote(u.voucher);
    const limite = [cob.limite, fimAgora].filter(Boolean).sort().pop() || null;
    return {
      uso: u, meses, comp: cob.comp, invoice: inv, vence: cob.vence || null,
      // Na matrícula o pacote já nasce pago: o limite só importa a quem já estuda.
      limite: u.contexto === "mensalidade" ? limite : null,
      paga: inv?.status === "pago", pagoEm: inv?.paidAt ? String(inv.paidAt).slice(0, 10) : null,
    };
  }
  return null;
}

/* Pacote não pago até o fim da campanha CAI (Inêz, 25/11/2026): depois do
   último dia da promoção ele não pode mais ser pago — nem com multa. Os meses
   voltam ao que eram antes do código, a mensalidade da cobrança volta a ser a
   comum daquele mês (valor e vencimento de sempre), o QR do pacote fecha no
   banco e o uso vira "expirado". Aula de presente ainda não marcada volta
   para a escola, como no cancelamento.
   Antes de derrubar, pergunta ao banco se o Pix caiu e o aviso não chegou:
   quem pagou no último minuto não pode perder o pacote. Devolve true se caiu. */
async function expirarPacoteNaoPago(cob, { motivo = "prazo do pacote acabou" } = {}) {
  const hoje = todayISO();
  if (!cob || cob.paga || !cob.limite || cob.limite >= hoje) return false;
  const uso = cob.uso;
  let inv = cob.invoice;
  if (inv?.status === "pendente" && inv.txid) {
    try { await confirmarPagamentoPorTxid(inv.txid); } catch (e) { console.warn(`[pacote] não consegui consultar o Pix ${inv.txid}: ${e.message}`); }
    inv = await prisma.invoice.findUnique({ where: { id: inv.id } });
    if (inv?.status === "pago") return false;
  }
  const client = uso.clientId ? await prisma.client.findUnique({ where: { id: uso.clientId } }) : null;
  if (client) {
    for (const m of cob.meses) {
      const atual = await prisma.monthlyPrice.findUnique({
        where: { clientId_competencia: { clientId: client.id, competencia: m.comp } },
      });
      // Só desfaz o preço que ainda é do pacote: ajuste feito depois, na mão, fica.
      if (atual?.origem !== "pacote") continue;
      if (m.antes == null) await aplicarValorNaCompetencia(client, m.comp, null);
      else await aplicarValorNaCompetencia(client, m.comp, m.antes / 100, { origem: m.antesOrigem || "ajuste", motivo: m.antesMotivo });
    }
    const aberta = await prisma.invoice.findFirst({ where: { clientId: client.id, competencia: cob.comp, status: "pendente" } });
    if (aberta) {
      // O QR do pacote (ou a via com multa) não pode continuar pagável no banco
      await fecharPixDaMensalidade(aberta, motivo);
      await prisma.invoice.update({
        where: { id: aberta.id },
        data: {
          descricao: null, dueDate: vencimentoDe(client, cob.comp),
          pixCode: null, pixExpiresOn: null, encargosAte: null,
          avisoAVencerAt: null, avisoAtrasoAt: null, avisoAtraso2At: null,
        },
      });
    }
  }
  const recolhidas = await prisma.extraPass.updateMany({
    where: { voucherUsoId: uso.id, status: "pago" },
    data: { status: "cancelado" },
  });
  await prisma.voucherUso.update({ where: { id: uso.id }, data: { status: "expirado" } });
  if (client) {
    await anotarNaFicha(client.id,
      `⌛ ${fmtDiaBR(hoje)}: o pacote ${uso.voucher?.codigo || ""} não foi pago até ${fmtDiaBR(cob.limite)}, fim da campanha, e foi cancelado. ` +
      `A mensalidade de ${nomeMes(cob.comp)} volta ao valor e ao vencimento de sempre.` +
      (recolhidas.count ? ` ${recolhidas.count} aula(s) de presente ainda não marcada(s) voltaram para a escola.` : ""));
  }
  console.log(`[pacote] uso ${uso.id} (${uso.nome}): não pago até ${cob.limite} — pacote cancelado.`);
  return true;
}

/* Rodada: derruba os pacotes de quem já estuda que passaram do fim da
   campanha sem pagamento. Roda sozinha (a cada hora) e não depende da geração
   automática de mensalidades: o prazo vale com a chave ligada ou desligada. */
async function rodadaPacotesVencidos() {
  const hoje = todayISO();
  const usos = await prisma.voucherUso.findMany({
    where: {
      status: "confirmado", contexto: "mensalidade", clientId: { not: null },
      voucher: { pacoteInicio: { not: null }, fim: { lt: hoje } },
    },
    select: { clientId: true, meses: true },
  });
  let caidos = 0;
  for (const u of usos) {
    let meses;
    try { meses = JSON.parse(u.meses || "[]"); } catch { continue; }
    const cobMes = meses.find((m) => m.papel === "cobranca");
    if (!cobMes) continue;
    const cob = await cobrancaDoPacote(u.clientId, cobMes.comp);
    try { if (await expirarPacoteNaoPago(cob)) caidos++; }
    catch (e) { console.warn(`[pacote] não consegui cancelar o pacote vencido (${u.clientId}, ${cobMes.comp}): ${e.message}`); }
  }
  if (caidos) console.log(`[pacote] ${caidos} pacote(s) não pago(s) até o fim da campanha foram cancelados.`);
}
/* Campanha PRORROGADA: quem já tinha usado o código e perdeu o pacote só
   porque o prazo antigo acabou ganha o pacote de volta, sem digitar o código
   de novo (Vitor, 01/12/2026 — prorrogar não pode prejudicar quem já usou).
   O Pix do pacote vence no fim novo. Se não der para devolver (mensalidade da
   cobrança já paga pelo valor normal, aluna inativa...), fica anotado na ficha
   para a escola resolver. Devolve quantos pacotes voltaram. */
async function devolverPacotesDaProrrogacao(v) {
  const hoje = todayISO();
  if (!temPacote(v) || !v.ativo || !v.fim || v.fim < hoje) return 0;
  const usos = await prisma.voucherUso.findMany({
    where: { voucherId: v.id, status: "expirado", contexto: "mensalidade", clientId: { not: null } },
    orderBy: { id: "asc" },
  });
  let voltaram = 0;
  for (const uso of usos) {
    const client = await prisma.client.findUnique({ where: { id: uso.clientId } });
    const naoDeu = async (motivo) => {
      if (client) await anotarNaFicha(client.id,
        `⚠️ ${fmtDiaBR(hoje)}: a campanha ${v.codigo} foi prorrogada até ${fmtDiaBR(v.fim)}, mas o pacote que caiu no prazo antigo não pôde voltar sozinho — ${motivo}. Resolva com a aluna.`);
      console.log(`[pacote] prorrogação ${v.codigo}: uso ${uso.id} (${uso.nome}) não voltou — ${motivo}.`);
    };
    if (!client || client.plan !== "mensalista" || client.status === "cancelado") { await naoDeu("a aluna não está como mensalista ativa"); continue; }
    const recusa = motivoRecusa(v, {
      hoje, usados: await contarUsosVoucher(v.id), contexto: "mensalidade", freq: client.weeklyFreq, unidade: client.unit,
    });
    if (recusa) { await naoDeu(recusa.replace(/\s*💚$/, "")); continue; }
    try {
      const r = await gravarPacote(client, v, { gerarAgora: true, uso, vence: v.fim });
      const cobInv = await prisma.invoice.findFirst({ where: { clientId: client.id, competencia: r.pac.cobranca } });
      await prisma.voucherUso.update({
        where: { id: uso.id },
        data: { meses: JSON.stringify(r.meses), descontoCents: r.descontoCents, invoiceId: cobInv?.id || null, status: "confirmado" },
      });
      // aula de presente recolhida quando o pacote caiu volta junto
      await prisma.extraPass.updateMany({ where: { voucherUsoId: uso.id, status: "cancelado" }, data: { status: "pago" } });
      await anotarNaFicha(client.id,
        `🔁 ${fmtDiaBR(hoje)}: a campanha ${v.codigo} foi prorrogada até ${fmtDiaBR(v.fim)} e o pacote que tinha caído no prazo antigo voltou — ${r.desc}. ` +
        `Valor do pacote: ${moedaBR(r.valor)}, na mensalidade de ${nomeMes(r.pac.cobranca)}, para pagar até ${fmtDiaBR(v.fim)}.`);
      console.log(`[pacote] prorrogação ${v.codigo}: pacote de ${uso.nome} (uso ${uso.id}) voltou, Pix até ${v.fim}.`);
      voltaram++;
    } catch (e) {
      await naoDeu(String(e.message || e).replace(/\s*Fale com a gente no WhatsApp\.?\s*💚?$/, ""));
    }
  }
  return voltaram;
}

const dispararPacotesVencidos = () => rodadaPacotesVencidos().catch((e) => console.warn("[pacote vencido]", e.message));
setInterval(dispararPacotesVencidos, 60 * 60 * 1000);
setTimeout(dispararPacotesVencidos, 30_000);

/* Quanto o pacote custa para ESTA aluna (sem gravar nada): a soma do valor
   que cada mês pago teria — plano dela, valor individual ou reajuste já
   marcado para aquele mês. É o mesmo número que gravarPacote cobra. */
async function resumoDoPacote(client, v) {
  const pac = mesesDoPacote(v);
  if (!pac) return null;
  const valores = {};
  for (const c of pac.pagos) valores[c] = await valorDaCompetencia(client, c);
  return {
    valor: valorDoPacote(v, (c) => valores[c]),
    porMes: valores,
    cobranca: pac.cobranca, gratis: pac.gratis, pagos: pac.pagos, volta: pac.volta,
    vencimento: vencimentoDoPacote(v, todayISO()),
    texto: {
      gratis: listaMeses(pac.gratis), pagos: listaMeses(pac.pagos),
      cobranca: nomeMes(pac.cobranca), volta: nomeMes(pac.volta),
    },
  };
}

async function gravarPacote(client, v, { gerarAgora = false, uso = null, vence: venceForcado = null } = {}) {
  const pac = mesesDoPacote(v);
  const invs = await prisma.invoice.findMany({
    where: { clientId: client.id, competencia: { in: pac.todos }, status: { not: "cancelado" } },
  });
  // Mês do pacote já pago seria pago duas vezes
  const paga = invs.find((i) => i.status === "pago");
  if (paga) throw erroVoucher(`A mensalidade de ${nomeMes(paga.competencia)} já está paga, então o pacote não pode ser aplicado. Fale com a gente no WhatsApp. 💚`);
  /* Mês coberto já gerado e em aberto: ficaria pendente em R$ 0 até o pacote
     ser pago. Não acontece no uso normal (a campanha acaba no máximo no 1º mês
     do pacote, o da cobrança); se acontecer, a escola resolve na ficha. */
  const gerada = invs.find((i) => i.competencia !== pac.cobranca);
  if (gerada) throw erroVoucher(`A mensalidade de ${nomeMes(gerada.competencia)} já foi gerada, então o pacote não pode ser aplicado sozinho. Fale com a gente no WhatsApp. 💚`);

  const resumo = await resumoDoPacote(client, v);
  if (!(resumo.valor > 0)) throw erroVoucher("Não consegui calcular o valor do pacote — confira o plano e o valor da mensalidade da aluna.", 400);
  let descontoCents = 0;
  for (const c of pac.gratis) descontoCents += Math.round((await valorDaCompetencia(client, c)) * 100);

  const desc = descricaoDoPacote(v);
  const vence = venceForcado || resumo.vencimento;
  const meses = [];
  for (const comp of pac.todos) {
    const ehCob = comp === pac.cobranca;
    const antes = await prisma.monthlyPrice.findUnique({
      where: { clientId_competencia: { clientId: client.id, competencia: comp } },
    });
    const novo = ehCob ? resumo.valor : 0;
    const motivo = ehCob ? desc : `Coberta pelo pacote ${v.codigo} (pago na mensalidade de ${nomeMes(pac.cobranca)})`;
    await aplicarValorNaCompetencia(client, comp, novo, { origem: "pacote", motivo: motivo.slice(0, 200) });
    meses.push({
      comp, papel: ehCob ? "cobranca" : "coberto", origem: "pacote", depois: Math.round(novo * 100),
      antes: antes ? antes.amountCents : null, antesOrigem: antes?.origem || null, antesMotivo: antes?.motivo || null,
      // `limite`: último dia em que o Pix pode ser pago (o fim da campanha)
      ...(ehCob ? { vence, limite: limiteDoPacote(v) } : {}),
    });
  }
  // gerarMensalidade acha o prazo do pacote pelos meses do uso: grava antes
  if (uso) await prisma.voucherUso.update({ where: { id: uso.id }, data: { meses: JSON.stringify(meses) } });
  // A mensalidade da cobrança que já existia (em aberto) passa a dizer o que é — e vence no prazo do pacote
  await prisma.invoice.updateMany({
    where: { clientId: client.id, competencia: pac.cobranca, status: "pendente" },
    data: { descricao: desc, dueDate: vence },
  });
  /* Quem já é aluna vê o Pix do pacote no portal na hora, sem esperar a rodada
     do mês. Falhou (CPF, banco)? A rodada gera no prazo de sempre. */
  if (gerarAgora && client.plan === "mensalista" && client.status !== "cancelado") {
    try { await gerarMensalidade(client.id, pac.cobranca); }
    catch (e) { console.warn(`[pacote] ${client.name}: Pix do pacote fica para a rodada — ${e.message}`); }
  }
  return { meses, valor: resumo.valor, descontoCents, resumo, pac, desc };
}

/* Pacote na MATRÍCULA (aluna nova): o Pix da reserva já foi o pacote, e a
   mensalidade do mês de entrada nasce paga com esse valor (registrarMatriculaPaga
   → converterEmMensalista). Aqui só gravam os meses seguintes em R$ 0, até o
   último mês pago do pacote; o mês depois dele volta a ser cobrado no dia em
   que ela entrou, porque o vencimento dela é o dia do pagamento da matrícula. */
async function gravarPacoteDaMatricula(client, v, booking) {
  const comp0 = competenciaAtual();
  const pac = mesesDoPacoteNaMatricula(v, comp0);
  const desc = descricaoDoPacote(v);
  const base = await valorDaCompetencia(client, comp0);
  const meses = [{
    comp: comp0, papel: "cobranca", origem: "pacote",
    depois: Math.round(mensalidadeDaReserva(booking) * 100), antes: null, antesOrigem: null, antesMotivo: null,
  }];
  for (const comp of pac.cobertos) {
    const antes = await prisma.monthlyPrice.findUnique({
      where: { clientId_competencia: { clientId: client.id, competencia: comp } },
    });
    await aplicarValorNaCompetencia(client, comp, 0, {
      origem: "pacote", motivo: `Coberta pelo pacote ${v.codigo} (pago na matrícula)`.slice(0, 200),
    });
    meses.push({
      comp, papel: "coberto", origem: "pacote", depois: 0,
      antes: antes ? antes.amountCents : null, antesOrigem: antes?.origem || null, antesMotivo: antes?.motivo || null,
    });
  }
  // meses que ela leva além dos que pagou (o de entrada + os cobertos − os pagos)
  const gratis = Math.max(0, pac.cobertos.length + 1 - pac.pagos.length);
  return { meses, desc, pac, descontoCents: Math.round(base * 100) * gratis };
}

async function confirmarVoucherDaReserva(booking, client) {
  if (!booking?.id || !client) return null;
  const uso = await prisma.voucherUso.findFirst({
    where: { bookingId: booking.id, status: { in: ["reservado", "expirado"] } },
    include: { voucher: true },
  });
  if (!uso) return null;
  const v = uso.voucher;
  let meses = [];
  let descontoPacote = 0;
  let descricaoPacote = null;
  if (uso.contexto === "matricula" && temPacote(v)) {
    const r = await gravarPacoteDaMatricula(client, v, booking);
    meses = r.meses;
    descontoPacote = r.descontoCents;
    descricaoPacote = r.desc;
  } else if (uso.contexto === "matricula" && temDesconto(v)) {
    meses = await gravarMesesDoVoucher(client, v, mesesSeguintes(v, competenciaAtual(), somarComp));
  }
  const confirmado = await prisma.voucherUso.update({
    where: { id: uso.id },
    data: {
      status: "confirmado", confirmadoAt: todayISO(), clientId: client.id, meses: JSON.stringify(meses),
      ...(descontoPacote ? { descontoCents: (uso.descontoCents || 0) + descontoPacote } : {}),
    },
  });
  // Uso que voltou de "expirado" (pagou depois do prazo) pode já ter recebido a
  // aula numa confirmação anterior: só dá se ainda não deu.
  const jaDeu = await prisma.extraPass.count({ where: { voucherUsoId: uso.id } });
  if (!jaDeu) await darAulasDePresente(uso, client.id, v.aulasExtras);
  await anotarNaFicha(client.id,
    `🎟️ ${fmtDiaBR(todayISO())}: ${uso.contexto === "avulsa" ? "aula avulsa" : "matrícula"} com o código ${v.codigo} (${v.nome}) — ${uso.resumo || descreverBeneficios(v).join(" · ")}.` +
    (v.premio ? ` 🎁 Entregar o prêmio: ${v.premio}.` : ""));
  console.log(`[voucher] ${client.name}: código ${v.codigo} confirmado (${uso.contexto}), ${meses.length} mês(es) seguinte(s) com preço da campanha.`);
  // a mensalidade do mês de entrada nasce com a descrição do pacote
  return descricaoPacote ? { ...confirmado, descricaoPacote } : confirmado;
}

/* O código zerou o 1º pagamento: não há Pix a gerar (o Sicredi não emite
   cobrança de R$ 0). A reserva é confirmada pelo MESMO caminho da baixa do Pix
   — registrarMatriculaPaga / registrarAulaAvulsaPaga — e a aluna recebe a
   confirmação de sempre. Chamar depois de os demais horários da semana já
   existirem, para a matrícula confirmar todos e montar a grade. */
async function confirmarReservaSemCobranca(bookingId) {
  const pago = await prisma.booking.update({
    where: { id: bookingId },
    data: { paid: true, status: "confirmada", paymentDate: todayISO(), holdUntil: null },
  });
  let matricula = null;
  if (ehPagamentoDeMatricula(pago.paymentMethod)) matricula = await registrarMatriculaPaga(pago);
  else await registrarAulaAvulsaPaga(pago);
  await avisarMatriculaConfirmada(pago);
  return { booking: pago, matricula };
}

/* Há alguma campanha que esta aluna nova poderia usar AGORA? É o que decide se
   o robô do WhatsApp pergunta pelo código: sem campanha aberta que sirva para
   ela, a pergunta não aparece e a conversa segue como sempre foi. */
async function campanhaAbertaParaNova({ contexto, freq, unidade }) {
  try {
    const ativas = await prisma.voucher.findMany({
      where: { ativo: true, publico: { in: ["novas", "todas"] } },
    });
    for (const v of ativas) {
      await conciliarUsosVoucher(v.id);
      const usados = await contarUsosVoucher(v.id);
      if (!motivoRecusa(v, { hoje: todayISO(), usados, contexto, freq, unidade })) return true;
    }
    return false;
  } catch (e) {
    // Falha aqui não pode travar a matrícula: sem a pergunta, a conversa segue como sempre
    console.warn(`[voucher] não consegui consultar as campanhas: ${e.message}`);
    return false;
  }
}

const usoDeVoucherDaReserva = (bookingId) =>
  prisma.voucherUso.findFirst({ where: { bookingId, status: { in: STATUS_QUE_CONTAM } } });

/* Código na MENSALIDADE de quem já é aluna (portal ou painel). Vale a partir
   da mensalidade em aberto mais antiga — ou, sem nenhuma em aberto, da próxima
   que vai nascer — e segue pelos meses da campanha. */
async function aplicarVoucherNaMensalidade(client, codigo, { porAdmin = null, pagoPorFora = null } = {}) {
  const v = await buscarVoucher(codigo);
  if (!v) throw erroVoucher("Código não encontrado. Confira se digitou certinho. 💚", 404);
  if (client.plan !== "mensalista" || client.status === "cancelado")
    throw erroVoucher("Este código vale para a mensalidade de alunas mensalistas. 💚", 400);
  /* Baixa junto com o código (a Inêz, 26/11/2026): só para pacote, que é um
     pagamento único. Desconto mês a mês se paga mensalidade por mensalidade,
     com a baixa de sempre no Financeiro. */
  if (pagoPorFora && !temPacote(v))
    throw erroVoucher(`O código ${v.codigo} não é de pacote: aplique o código e dê a baixa da mensalidade no Financeiro.`, 400);
  const aberta = await prisma.invoice.findFirst({
    where: { clientId: client.id, status: "pendente" },
    orderBy: { competencia: "asc" },
  });
  const comp0 = aberta?.competencia || (await proximaCobranca(client))?.competencia || competenciaAtual();
  /* Pago por fora: a campanha vale no DIA DO PAGAMENTO, não no dia em que a
     Inêz registra — pagou em 30/11 e a baixa ficou para 01/12, o código vale. */
  const regra = { contexto: "mensalidade", freq: client.weeklyFreq, unidade: client.unit, ...(pagoPorFora ? { hoje: pagoPorFora.data } : {}) };
  const pacote = temPacote(v);
  const uso = await reservarUsoVoucher(v, regra, {
    clientId: client.id, nome: client.name, cpf: onlyDigits(client.cpf) || null,
    contexto: "mensalidade", invoiceId: pacote ? null : aberta?.id || null,
    resumo: descreverBeneficios(v).join(" · ").slice(0, 300),
  });
  /* PACOTE: não mexe na mensalidade em aberto (ela é de antes do pacote e se
     paga como sempre). Grava os meses do pacote e já gera o Pix dele. */
  if (pacote) {
    try {
      // pago por fora: não há Pix a gerar — a mensalidade do pacote nasce quitada logo abaixo
      const r = await gravarPacote(client, v, { gerarAgora: !pagoPorFora, uso });
      let cobInv = await prisma.invoice.findFirst({ where: { clientId: client.id, competencia: r.pac.cobranca } });
      if (pagoPorFora) cobInv = await quitarPacotePorFora(client, r, cobInv, pagoPorFora);
      const final = await prisma.voucherUso.update({
        where: { id: uso.id },
        data: {
          meses: JSON.stringify(r.meses), descontoCents: r.descontoCents, invoiceId: cobInv?.id || null,
          status: "confirmado", confirmadoAt: todayISO(),
        },
      });
      await darAulasDePresente(uso, client.id, v.aulasExtras);
      await anotarNaFicha(client.id,
        `🎟️ ${fmtDiaBR(todayISO())}: pacote ${v.codigo} (${v.nome})${porAdmin ? ` aplicado por ${porAdmin}` : " escolhido pelo portal"} — ${r.desc}. ` +
        `Valor do pacote: ${moedaBR(r.valor)}, na mensalidade de ${nomeMes(r.pac.cobranca)}, com vencimento em ${fmtDiaBR(r.resumo.vencimento)}. ` +
        `Volta ao normal em ${nomeMes(r.pac.volta)}. Cancelando no meio do pacote, não há devolução e ${nomeMes(r.pac.volta)} não é gerada.` +
        (pagoPorFora ? ` 💵 Pago por fora (${pagoPorFora.forma}) em ${fmtDiaBR(pagoPorFora.data)} — baixa manual${porAdmin ? ` de ${porAdmin}` : ""}.` : "") +
        (v.premio ? ` 🎁 Entregar o prêmio: ${v.premio}.` : ""));
      return { uso: final, voucher: v, meses: r.meses, pacote: { ...r.resumo, invoiceId: cobInv?.id || null } };
    } catch (e) {
      await prisma.voucherUso.update({ where: { id: uso.id }, data: { status: "cancelado" } }).catch(() => {});
      throw e;
    }
  }
  try {
    const comps = temDesconto(v) ? [comp0, ...mesesSeguintes(v, comp0, somarComp)] : [];
    const meses = await gravarMesesDoVoucher(client, v, comps, {
      // a mensalidade em aberto pode ter sido ajustada à mão: o desconto sai do valor dela
      baseDoMes: aberta ? { [aberta.competencia]: aberta.amountCents / 100 } : {},
    });
    let descontoCents = 0;
    const primeiro = meses.find((m) => m.comp === comp0);
    if (aberta && primeiro) {
      descontoCents = Math.max(0, aberta.amountCents - primeiro.depois);
      /* Mês zerado pelo código não tem o que cobrar: o Sicredi não emite Pix de
         R$ 0. Fica quitado como cortesia — sem `baixaManual`, que tiraria o Pix
         da mensalidade seguinte. */
      if (primeiro.depois === 0) {
        await prisma.invoice.update({
          where: { id: aberta.id },
          data: { status: "pago", paidAt: todayISO(), pixCode: null, pixExpiresOn: null },
        });
      }
    }
    /* Para quem já é aluna, aplicar É usar: o preço dos meses já ficou gravado.
       (Na matrícula é diferente — lá o uso só vale quando o Pix cai.) */
    const final = await prisma.voucherUso.update({
      where: { id: uso.id },
      data: { meses: JSON.stringify(meses), descontoCents, status: "confirmado", confirmadoAt: todayISO() },
    });
    await darAulasDePresente(uso, client.id, v.aulasExtras);
    await anotarNaFicha(client.id,
      `🎟️ ${fmtDiaBR(todayISO())}: código ${v.codigo} (${v.nome}) aplicado na mensalidade${porAdmin ? ` por ${porAdmin}` : " pelo portal"} — ${uso.resumo}.` +
      (meses.length ? ` Meses: ${meses.map((m) => compPorExtenso(m.comp)).join(", ")}.` : "") +
      (v.premio ? ` 🎁 Entregar o prêmio: ${v.premio}.` : ""));
    return { uso: final, voucher: v, meses };
  } catch (e) {
    // Sem o preço gravado o uso não vale: devolve a vaga da campanha
    await prisma.voucherUso.update({ where: { id: uso.id }, data: { status: "cancelado" } }).catch(() => {});
    throw e;
  }
}

/* Pacote pago POR FORA (dinheiro, Pix direto para a escola...): a mensalidade
   da cobrança do pacote fica quitada com o valor do pacote, como se o Pix dele
   tivesse caído — e daí em diante tudo segue o caminho de sempre: os meses
   cobertos nascem quitados em R$ 0 (cobrancaDoPacote → paga) e a mensalidade
   volta a ser cobrada no mês de volta. Se a mensalidade já existia em aberto,
   o QR dela fecha no banco: paga por fora, não pode continuar pagável. */
async function quitarPacotePorFora(client, r, inv, { data, forma }) {
  const dados = {
    amountCents: Math.round(r.valor * 100), status: "pago", paidAt: data, baixaManual: true,
    descricao: r.desc.slice(0, 200), pixCode: null, pixExpiresOn: null,
  };
  let quitada;
  if (inv) {
    quitada = await prisma.invoice.update({ where: { id: inv.id }, data: dados });
    await fecharPixDaMensalidade(inv, "pacote pago por fora");
  } else {
    quitada = await prisma.invoice.create({
      data: { clientId: client.id, competencia: r.pac.cobranca, dueDate: r.resumo.vencimento, ...dados },
    });
  }
  console.log(`[pacote] ${client.name}: pacote de ${moedaBR(r.valor)} pago por fora (${forma}) em ${data} — mensalidade ${r.pac.cobranca} quitada.`);
  return quitada;
}

/* Baixa da cobrança que já foi gerada com o pacote. O filtro também é usado
   na escrita para preservar uma alteração ou baixa feita em outro atendimento. */
async function filtroBaixaDePacote(id, usoId, data) {
  if (!Number.isSafeInteger(usoId) || usoId < 1) throw erroVoucher("Uso do pacote inválido.", 400);
  const uso = await prisma.voucherUso.findUnique({ where: { id: usoId }, include: { voucher: true } });
  const mes = uso && JSON.parse(uso.meses || "[]").find((m) => m.papel === "cobranca");
  if (!mes || !uso.clientId || uso.contexto !== "mensalidade" || uso.status !== "confirmado" || (uso.invoiceId && uso.invoiceId !== id)) {
    throw erroVoucher("A cobrança já não corresponde a um pacote em aberto.");
  }
  const limite = [mes.limite, limiteDoPacote(uso.voucher)].filter(Boolean).sort().pop();
  if ((uso.voucher.inicio && data < uso.voucher.inicio) || (limite && data > limite)) {
    throw erroVoucher("A data do pagamento precisa estar dentro do período da campanha.", 400);
  }
  return {
    id, clientId: uso.clientId, competencia: mes.comp, status: "pendente", amountCents: mes.depois,
    descricao: { startsWith: `Pacote ${uso.voucher.codigo}:` },
  };
}

/* Desfaz um uso (só a escola). Os meses que ganharam preço do voucher voltam
   ao que eram — menos mês já pago (dinheiro que entrou não se reescreve) e mês
   cujo preço alguém mexeu depois (não piso no ajuste de ninguém). O Pix que já
   foi gerado para uma reserva não muda: o código só libera a vaga na campanha. */
async function cancelarUsoVoucher(uso) {
  const meses = JSON.parse(uso.meses || "[]");
  const client = uso.clientId ? await prisma.client.findUnique({ where: { id: uso.clientId } }) : null;
  /* Pacote já pago não se desfaz por aqui: o dinheiro entrou e os meses dele
     estão cobertos. Mudança depois disso é acerto na ficha, mês a mês. */
  const cob = meses.find((m) => m.papel === "cobranca");
  if (cob && client) {
    const inv = await prisma.invoice.findFirst({ where: { clientId: client.id, competencia: cob.comp } });
    if (inv?.status === "pago")
      throw erroVoucher(`O pacote de ${uso.nome} já foi pago (mensalidade de ${nomeMes(cob.comp)}) e os meses dele estão cobertos — não dá para cancelar o uso. Se precisar mudar algo, ajuste as mensalidades na ficha.`, 409);
  }
  const resultado = [];
  for (const m of client ? meses : []) {
    const atual = await prisma.monthlyPrice.findUnique({
      where: { clientId_competencia: { clientId: client.id, competencia: m.comp } },
    });
    if (!atual || atual.origem !== (m.origem || "voucher") || atual.amountCents !== m.depois) {
      resultado.push({ comp: m.comp, resultado: "mexido_depois" });
      continue;
    }
    const r = m.antes == null
      ? await aplicarValorNaCompetencia(client, m.comp, null)
      : await aplicarValorNaCompetencia(client, m.comp, m.antes / 100, { origem: m.antesOrigem || "ajuste", motivo: m.antesMotivo });
    resultado.push({ comp: m.comp, resultado: r.resultado });
  }
  // A mensalidade que era do pacote volta a ser a mensalidade comum do mês
  if (cob && client) {
    await prisma.invoice.updateMany({
      where: { clientId: client.id, competencia: cob.comp, status: "pendente" },
      data: { descricao: null },
    });
  }
  /* Aula de presente ainda não marcada volta para a escola. A que já virou
     aula fica: a vaga está na agenda dela, e tirar seria desmarcar uma aula
     sem ela pedir — isso a Inêz faz na agenda, se quiser. */
  const recolhidas = await prisma.extraPass.updateMany({
    where: { voucherUsoId: uso.id, status: "pago" },
    data: { status: "cancelado" },
  });
  if (recolhidas.count) resultado.push({ comp: null, resultado: "aulas_recolhidas", quantidade: recolhidas.count });
  await prisma.voucherUso.update({ where: { id: uso.id }, data: { status: "cancelado" } });
  return resultado;
}

/* O template do WhatsApp da campanha, como a Meta o vê agora (cache de poucos
   minutos — a tela de Disparo é quem força a sincronização). */
async function whatsappDaCampanha(v) {
  if (!v.waTemplate) return null;
  const { lista } = await sincronizarTemplates();
  const t = lista.find((x) => x.name === v.waTemplate);
  if (!t) return { name: v.waTemplate, status: "PENDING", category: null, motivoRecusa: null };
  const d = descreverTemplateDisparo(t);
  return { name: d.name, status: d.status, category: d.category, motivoRecusa: d.motivoRecusa, usavel: !!d.usavel };
}

/* Campanha + números, para a tela do painel. */
async function resumoCampanha(v) {
  const usos = await prisma.voucherUso.findMany({ where: { voucherId: v.id }, select: { id: true, status: true, descontoCents: true, premioEntregueAt: true } });
  const usosIds = usos.map((u) => u.id);
  const n = (s) => usos.filter((u) => u.status === s).length;
  const usados = usos.filter((u) => STATUS_QUE_CONTAM.includes(u.status)).length;
  return {
    ...v,
    planos: planosDe(v),
    beneficios: descreverBeneficios(v),
    situacao: situacaoCampanha(v, { hoje: todayISO(), usados }),
    usos: { reservados: n("reservado"), confirmados: n("confirmado"), expirados: n("expirado"), cancelados: n("cancelado"), usados, total: usos.length },
    restantes: v.limiteUsos == null ? null : Math.max(0, v.limiteUsos - usados),
    descontoTotalCents: usos.filter((u) => u.status === "confirmado").reduce((s, u) => s + (u.descontoCents || 0), 0),
    premiosPendentes: v.premio ? usos.filter((u) => u.status === "confirmado" && !u.premioEntregueAt).length : 0,
    aulasDadas: await prisma.extraPass.count({ where: { voucherUsoId: { in: usosIds }, status: { not: "cancelado" } } }),
    whatsapp: await whatsappDaCampanha(v).catch(() => null),
  };
}

// ---------- rotas do painel ----------
app.get("/api/vouchers", wrap(async (_req, res) => {
  // O convite de aluna tem tela própria (Convites de alunas)
  const lista = await prisma.voucher.findMany({ where: { convite: false }, orderBy: { createdAt: "desc" } });
  for (const v of lista) await conciliarUsosVoucher(v.id);
  res.json(await Promise.all(lista.map(resumoCampanha)));
}));

app.post("/api/vouchers", wrap(async (req, res) => {
  const { erro, dados } = limparCampanha(req.body, { hoje: todayISO() });
  if (erro) return res.status(400).json({ error: erro });
  if (await prisma.voucher.findUnique({ where: { codigo: dados.codigo } }))
    return res.status(409).json({ error: `Já existe uma campanha com o código ${dados.codigo}.` });
  const v = await prisma.voucher.create({ data: { ...dados, criadoPor: req.admin?.username || null } });
  res.json(await resumoCampanha(v));
}));

app.patch("/api/vouchers/:id", wrap(async (req, res) => {
  const atual = await prisma.voucher.findUnique({ where: { id: Number(req.params.id) } });
  if (!atual || atual.convite) return res.status(404).json({ error: "Campanha não encontrada." });
  const { erro, dados } = limparCampanha({ ...atual, planos: planosDe(atual), ...req.body }, { hoje: todayISO() });
  if (erro) return res.status(400).json({ error: erro });
  if (dados.codigo !== atual.codigo) {
    if (await prisma.voucherUso.count({ where: { voucherId: atual.id } }))
      return res.status(409).json({ error: "Este código já foi usado — não dá para trocá-lo. Crie uma campanha nova se precisar de outro código." });
    if (await prisma.voucher.findUnique({ where: { codigo: dados.codigo } }))
      return res.status(409).json({ error: `Já existe uma campanha com o código ${dados.codigo}.` });
  }
  const v = await prisma.voucher.update({ where: { id: atual.id }, data: dados });
  /* Prorrogou? Quem perdeu o pacote no prazo antigo ganha de volta. Roda em
     todo salvamento (não só quando a data muda): pacote só cai depois do prazo,
     e a campanha valendo até hoje ou depois quer dizer que o prazo foi esticado
     — assim, salvar de novo também resolve. */
  let pacotesDevolvidos = 0;
  try { pacotesDevolvidos = await devolverPacotesDaProrrogacao(v); }
  catch (e) { console.warn(`[pacote] prorrogação ${v.codigo}: ${e.message}`); }
  res.json({ ...(await resumoCampanha(v)), pacotesDevolvidos });
}));

// Só apaga campanha que nunca foi usada; usada, ela é pausada (o histórico fica).
app.delete("/api/vouchers/:id", wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (await prisma.voucherUso.count({ where: { voucherId: id } }))
    return res.status(409).json({ error: "Esta campanha já foi usada e o histórico precisa ficar. Use “Pausar” para ninguém mais usar." });
  await prisma.voucher.deleteMany({ where: { id, convite: false } });
  res.json({ ok: true });
}));

app.get("/api/vouchers/:id/usos", wrap(async (req, res) => {
  const id = Number(req.params.id);
  await conciliarUsosVoucher(id);
  const usos = await prisma.voucherUso.findMany({ where: { voucherId: id }, orderBy: { createdAt: "asc" } });
  const passes = await prisma.extraPass.findMany({
    where: { voucherUsoId: { in: usos.map((u) => u.id) }, status: { not: "cancelado" } },
    select: { voucherUsoId: true, status: true },
  });
  res.json(usos.map((u) => {
    const meus = passes.filter((p) => p.voucherUsoId === u.id);
    return {
      ...u, meses: JSON.parse(u.meses || "[]"),
      // aulas de presente: quantas recebeu e quantas já virou aula marcada
      aulas: { total: meus.length, marcadas: meus.filter((p) => p.status === "usado").length },
    };
  }));
}));

/* A Inêz dá aula(s) avulsa(s) de presente na mão. Vale para quem está na
   campanha com o uso confirmado — inclusive em campanha que não tinha esse
   benefício ligado. Uma aluna por vez, ou todas de uma vez. */
const QTD_AULA_MANUAL_MAX = 5;
async function darAulaNaMao(uso, quantidade, quem) {
  if (uso.status !== "confirmado" || !uso.clientId)
    throw erroVoucher("Só dá para dar a aula a quem já usou o código (uso confirmado).", 409);
  const cli = await prisma.client.findUnique({ where: { id: uso.clientId } });
  if (!cli || cli.status === "cancelado")
    throw erroVoucher(`${uso.nome} está com a inscrição cancelada — reative a ficha antes de dar a aula.`, 409);
  const n = await darAulasDePresente(uso, uso.clientId, quantidade, { origem: `dada por ${quem}` });
  const v = await prisma.voucher.findUnique({ where: { id: uso.voucherId } });
  await anotarNaFicha(uso.clientId,
    `🎁 ${fmtDiaBR(todayISO())}: ${n === 1 ? "1 aula avulsa de presente" : `${n} aulas avulsas de presente`} pela campanha ${v?.codigo} (dada por ${quem}). Ela escolhe o horário no portal.`);
  return n;
}

app.post("/api/vouchers/usos/:id/aula", wrap(async (req, res) => {
  const uso = await prisma.voucherUso.findUnique({ where: { id: Number(req.params.id) } });
  if (!uso) return res.status(404).json({ error: "Uso não encontrado." });
  const qtd = Math.max(1, Math.min(QTD_AULA_MANUAL_MAX, parseInt(req.body?.quantidade, 10) || 1));
  try {
    res.json({ ok: true, dadas: await darAulaNaMao(uso, qtd, req.admin?.username || "a escola") });
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
}));

app.post("/api/vouchers/:id/aula-todas", wrap(async (req, res) => {
  const qtd = Math.max(1, Math.min(QTD_AULA_MANUAL_MAX, parseInt(req.body?.quantidade, 10) || 1));
  const usos = await prisma.voucherUso.findMany({ where: { voucherId: Number(req.params.id), status: "confirmado", clientId: { not: null } } });
  let alunas = 0, aulas = 0;
  const puladas = [];
  for (const uso of usos) {
    try { aulas += await darAulaNaMao(uso, qtd, req.admin?.username || "a escola"); alunas++; }
    catch (e) { puladas.push({ nome: uso.nome, motivo: e.message }); }
  }
  res.json({ ok: true, alunas, aulas, puladas });
}));

app.post("/api/vouchers/usos/:id/cancelar", wrap(async (req, res) => {
  const uso = await prisma.voucherUso.findUnique({ where: { id: Number(req.params.id) } });
  if (!uso) return res.status(404).json({ error: "Uso não encontrado." });
  if (uso.status === "cancelado") return res.json({ ok: true, meses: [] });
  if (uso.recompensaEm) return res.status(409).json({ error: "Este convite já virou matrícula e desconto. Para mudar o desconto, ajuste a mensalidade na ficha de quem convidou." });
  let meses;
  try { meses = await cancelarUsoVoucher(uso); }
  catch (e) { return res.status(Number(e.code) || 500).json({ error: e.message }); }
  if (uso.clientId) {
    const v = await prisma.voucher.findUnique({ where: { id: uso.voucherId } });
    await anotarNaFicha(uso.clientId, `🎟️ ${fmtDiaBR(todayISO())}: uso do código ${v?.codigo} cancelado por ${req.admin?.username || "a escola"}.`);
  }
  res.json({ ok: true, meses });
}));

app.post("/api/vouchers/usos/:id/premio", wrap(async (req, res) => {
  const uso = await prisma.voucherUso.update({
    where: { id: Number(req.params.id) },
    data: { premioEntregueAt: req.body?.entregue === false ? null : todayISO() },
  });
  res.json(uso);
}));

/* Pagamento por fora informado pela Inêz: data (não no futuro) e forma. */
function pagamentoPorFora(b) {
  if (!b) return null;
  const data = typeof b.data === "string" ? b.data : "";
  const dia = new Date(`${data}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(dia.getTime()) || dia.toISOString().slice(0, 10) !== data) {
    throw erroVoucher("Informe a data do pagamento.", 400);
  }
  if (data > todayISO()) throw erroVoucher("A data do pagamento não pode ser no futuro.", 400);
  const forma = typeof b.forma === "string" ? b.forma.trim() : "";
  if (!forma || forma.length > 40) throw erroVoucher("Informe a forma do pagamento.", 400);
  return { data, forma };
}

/* Prévia para a tela da campanha: quanto o pacote dá para ESTA aluna, antes
   de aplicar (é o valor que a Inêz cobra quando ela paga por fora). */
app.post("/api/clients/:id/voucher/previa", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluna não encontrada." });
  if (client.plan !== "mensalista" || client.status === "cancelado")
    return res.status(400).json({ error: "Este código vale para a mensalidade de alunas mensalistas." });
  const v = await buscarVoucher(req.body?.codigo);
  try {
    // com o pagamento por fora, a campanha é conferida no dia do pagamento
    const fora = req.body?.pagoPorFora ? pagamentoPorFora(req.body.pagoPorFora) : null;
    await conferirVoucher(v, { contexto: "mensalidade", freq: client.weeklyFreq, unidade: client.unit, clientId: client.id, cpf: client.cpf, ...(fora ? { hoje: fora.data } : {}) });
  } catch (e) {
    return res.status(Number(e.code) || 409).json({ error: e.message });
  }
  res.json({ codigo: v.codigo, beneficios: descreverBeneficios(v), pacote: temPacote(v) ? await resumoDoPacote(client, v) : null });
}));

// A Inêz aplica o código pela aluna (ex.: ela mandou o código pelo WhatsApp)
app.post("/api/clients/:id/voucher", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluna não encontrada." });
  try {
    const r = await aplicarVoucherNaMensalidade(client, req.body?.codigo, {
      porAdmin: req.admin?.username || "a escola",
      pagoPorFora: pagamentoPorFora(req.body?.pagoPorFora),
    });
    res.json({ ok: true, uso: r.uso, meses: r.meses, beneficios: descreverBeneficios(r.voucher), pacote: r.pacote || null });
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
}));

// ---------- rotas públicas ----------
/* Tentativas de código por IP: sem isto a rota pública vira um jeito de
   adivinhar códigos no chute. 15 a cada 10 minutos sobra para quem digita
   errado algumas vezes. */
const VOUCHER_TENTATIVAS = new Map();
function excedeuTentativasVoucher(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim() || "?";
  const agora = Date.now();
  const lista = (VOUCHER_TENTATIVAS.get(ip) || []).filter((t) => agora - t < 10 * 60_000);
  lista.push(agora);
  VOUCHER_TENTATIVAS.set(ip, lista);
  if (VOUCHER_TENTATIVAS.size > 5000) VOUCHER_TENTATIVAS.clear();
  return lista.length > 15;
}

/* Prévia do código na tela de matrícula: diz se vale e quanto fica o 1º
   pagamento. NÃO reserva — a vaga na campanha só é ocupada quando a reserva
   com Pix é criada (POST /api/bookings com `voucher`). */
app.post("/api/vouchers/validar", wrap(async (req, res) => {
  if (excedeuTentativasVoucher(req))
    return res.status(429).json({ error: "Muitas tentativas. Espere alguns minutos e tente de novo. 💚" });
  const b = req.body || {};
  const avulsa = b.modalidade === "avulso";
  const freq = avulsa ? null : freqDoPlano(b.weeklyFreq);
  const v = await buscarVoucher(b.codigo);
  try {
    await conferirVoucher(v, { contexto: avulsa ? "avulsa" : "matricula", freq, unidade: b.unit || null, cpf: b.cpf });
  } catch (e) {
    return res.status(e.code || 409).json({ error: e.message });
  }
  /* Pacote na matrícula: o Pix da matrícula é o de sempre (mês corrente +
     taxa); o do pacote aparece no portal depois. A tela só precisa do valor. */
  const pac = !avulsa && temPacote(v) ? mesesDoPacote(v) : null;
  const valorPacote = pac ? valorDoPacote(v, () => valorDoPlano(freq)) : 0;
  const beneficios = descreverBeneficios(v);
  if (pac && valorPacote > 0) {
    beneficios.push(`Para quem está entrando: o pagamento de hoje é o pacote, ${moedaBR(valorPacote)} ` +
      `(${pac.pagos.length} × ${moedaBR(valorDoPlano(freq))}), no lugar da 1ª mensalidade. ` +
      `A próxima mensalidade vence em ${nomeMes(pac.volta)}, no mesmo dia do mês em que você entrou`);
  }
  res.json({
    codigo: v.codigo,
    descricao: v.descricao,
    beneficios,
    pacote: pac ? { valor: valorPacote, ...pac } : null,
    // se a campanha também serve à outra modalidade, a tela avisa ao trocar
    aulaExperimental: !!v.aulaExperimental,
    pagamento: primeiroPagamentoComVoucher(v, {
      avulsa,
      mensalidade: avulsa ? 0 : valorDoPlano(freq),
      taxa: avulsa ? 0 : taxaMatriculaAtual(),
      valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
    }),
  });
}));

/* Prévia do código no portal, ANTES de aplicar: o pacote muda o que ela vai
   pagar nos próximos meses, então ela vê o valor e confirma. Não reserva nada. */
app.post("/api/portal/:key/voucher/previa", wrap(async (req, res) => {
  if (excedeuTentativasVoucher(req))
    return res.status(429).json({ error: "Muitas tentativas. Espere alguns minutos e tente de novo. 💚" });
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return res.status(403).json({ error: pode.motivo });
  if (client.plan !== "mensalista" || client.status === "cancelado")
    return res.status(400).json({ error: "Este código vale para a mensalidade de alunas mensalistas. 💚" });
  const v = await buscarVoucher(req.body?.codigo);
  try {
    await exigirEmDia(client.id);
    await conferirVoucher(v, { contexto: "mensalidade", freq: client.weeklyFreq, unidade: client.unit, clientId: client.id, cpf: client.cpf });
  } catch (e) {
    return res.status(Number(e.code) || 409).json({ error: e.message });
  }
  res.json({
    codigo: v.codigo,
    descricao: v.descricao,
    beneficios: descreverBeneficios(v),
    pacote: temPacote(v) ? await resumoDoPacote(client, v) : null,
  });
}));

app.post("/api/portal/:key/voucher", wrap(async (req, res) => {
  if (excedeuTentativasVoucher(req))
    return res.status(429).json({ error: "Muitas tentativas. Espere alguns minutos e tente de novo. 💚" });
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return res.status(403).json({ error: pode.motivo });
  try {
    await exigirEmDia(client.id);
    const r = await aplicarVoucherNaMensalidade(client, req.body?.codigo);
    res.json({
      ok: true, beneficios: descreverBeneficios(r.voucher),
      meses: r.meses.map((m) => ({ comp: m.comp, valor: m.depois / 100 })),
      pacote: r.pacote || null,
    });
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
}));

/**
 * Gera os boletos dos mensalistas ativos para a competência atual.
 * @param {object} [o]
 * @param {boolean} [o.soNoPrazo] - true (modo automático) gera apenas para quem
 *   já entrou na janela de ANTECEDENCIA_DIAS antes do próprio vencimento; false
 *   (botão "gerar todos" do painel) gera para todo mundo, na hora.
 * @returns {{feitas: object[], novas: object[]}}
 */
async function gerarMensalidadesDoMes({ soNoPrazo = false } = {}) {
  const comp = competenciaAtual();
  const hoje = todayISO();
  // Aluna que rompeu com o curso não recebe cobrança nova.
  const mensalistas = await prisma.client.findMany({ where: { plan: "mensalista", status: "ativo" } });
  // Quem já tinha boleto antes desta rodada — para o log contar só o que nasceu agora.
  const jaTinha = new Set(
    (await prisma.invoice.findMany({ where: { competencia: comp }, select: { clientId: true } })).map((i) => i.clientId)
  );
  const feitas = [];
  for (const c of mensalistas) {
    // O vencimento é por aluna (billingDay), então a janela também é.
    if (soNoPrazo && hoje < addDays(vencimentoBruto(c, comp), -ANTECEDENCIA_DIAS)) continue;
    try { feitas.push(await gerarMensalidade(c.id, comp)); } catch (e) { console.warn(`[mensalidade] ${c.name}: ${e.message}`); }
  }
  return { feitas, novas: feitas.filter((i) => !jaTinha.has(i.clientId)) };
}
app.post("/api/invoices/gerar-mes", wrap(async (_req, res) => {
  const { feitas, novas } = await gerarMensalidadesDoMes();
  res.json({ geradas: feitas.length, novas: novas.length });
}));

/* ---------- RELATÓRIO DE VENDAS (Financeiro › Vendas) ----------
   O dinheiro que ENTROU no período, linha a linha; a tela soma por unidade.
   Cada Pix entra uma vez só — e é por isso que a fonte de cada tipo é uma:

   • Matrícula (1ª mensalidade) e taxa de matrícula → a RESERVA da aula de
     matrícula. A fatura que registrarMatriculaPaga cria dela é pulada aqui,
     senão a 1ª mensalidade contaria duas vezes. Ir pela reserva, e não pela
     fatura, também pega a matrícula cuja conversão falhou (sem fatura).
     Matrícula devolvida: a mensalidade voltou, a taxa fica (Vitor, 01/09/2026).
   • Aula avulsa → a reserva paga. Desde 08/10/2026 a avulsa não cria mais
     fatura; as faturas de avulsa antigas que ainda existirem são puladas pelo
     mesmo motivo (scripts/separar-avulsas-das-mensalidades.mjs as remove).
   • Aula extra → o ExtraPass pago/usado (presente de campanha é R$ 0, fica fora).
   • Mensalidade → a fatura paga que não nasceu de nenhuma das reservas acima.
   • Matrícula feita no PAINEL (atendimento) ou no portal da sala → não tem
     reserva de matrícula; o dinheiro entra como fatura. A 1ª fatura paga dela
     (de matriculaPainelAt em diante) sai como matrícula, não como mensalidade.
     Antes, quem entrava pelo atendimento não era contada como matrícula no
     mês (Vitor, 08/10/2026).

   A fatura "nasceu da reserva" quando tem o mesmo txid, ou — baixa manual, sem
   txid — quando é da mesma aluna e foi paga no mesmo dia da reserva.
   Unidade: a da reserva (matrícula, taxa, avulsa) ou a da ficha da aluna. */
async function carregarVendas(de, ate, db = prisma) {
  const noPeriodo = (d) => !!d && d >= de && d <= ate;
  const dia = (v) => String(v || "").slice(0, 10);

  const [clients, reservas, faturas, passes] = await Promise.all([
    db.client.findMany({ select: { id: true, name: true, phone: true, unit: true, plan: true, matriculaStatus: true, matriculaAt: true, matriculaPainelAt: true, trialDate: true, weeklyFreq: true, voltaAt: true } }),
    db.booking.findMany({
      where: { paid: true, value: { gt: 0 }, paymentMethod: { notIn: [PGTO_PLANO, PGTO_REPOSICAO, PGTO_EXTRA] } },
      select: { id: true, clientId: true, clientName: true, phone: true, unit: true, value: true, taxaMatricula: true, paymentMethod: true, paymentDate: true, txid: true, date: true },
    }),
    db.invoice.findMany({ where: { status: "pago", amountCents: { gt: 0 } } }),
    db.extraPass.findMany({ where: { status: { in: ["pago", "usado"] }, amountCents: { gt: 0 } } }),
  ]);

  const porId = new Map(clients.map((c) => [c.id, c]));
  const clienteDaReserva = (booking) => resolveBookingClient(booking, clients);

  const unidade = (u) => u || "Sem unidade";
  const plano = (c) => (c?.weeklyFreq ? `${c.weeklyFreq}x por semana` : "");

  /* Aula de mensalista marcada como paga no painel não é venda: o dinheiro
     dela é a mensalidade (era o R$ 20 por aula que saiu em 30/08/2026).

     MAS a avulsa paga ANTES de ela entrar no plano continua sendo avulsa. A
     baixa pelo painel troca a marca "Aula Avulsa" pela forma de pagamento
     (Pix, Dinheiro…), e antes a avulsa sumia do mês dela, para trás, assim que
     a aluna virava mensalista (Vitor, 08/10/2026). "Antes do plano" = até a
     1ª aula (trialDate) ou paga até o dia da matrícula (fez a avulsa e fechou
     o plano no mesmo dia, depois da aula). */
  const entradaNoPlano = (c) => c?.matriculaPainelAt || c?.matriculaAt || null;
  const antesDoPlano = (b, c) => !!c && (
    (!!c.trialDate && b.date <= c.trialDate) ||
    (!!entradaNoPlano(c) && (b.paymentDate || b.date) <= entradaNoPlano(c)));
  const vendas = reservas
    .map((b) => ({ b, c: clienteDaReserva(b) }))
    .filter(({ b, c }) => ehPagamentoDeMatricula(b.paymentMethod) || b.paymentMethod === "Aula Avulsa" ||
      c?.plan !== "mensalista" || antesDoPlano(b, c));

  const itens = [];
  let devolvidas = 0;
  for (const { b, c } of vendas) {
    const pagoEm = b.paymentDate || b.date;
    if (!noPeriodo(pagoEm)) continue;
    const base = { origem: `reserva:${b.id}`, data: pagoEm, unidade: unidade(b.unit), aluna: b.clientName, clientId: c?.id || null };
    if (ehPagamentoDeMatricula(b.paymentMethod)) {
      const taxa = Number(b.taxaMatricula) || 0;
      if (c?.matriculaStatus === "devolvida") devolvidas++;
      else itens.push({
        ...base, tipo: "matricula", valor: mensalidadeDaReserva(b),
        // a ex-aluna que voltou sozinha (volta.js): conta como matrícula, dita como volta
        detalhe: [plano(c), c?.voltaAt && c.voltaAt === pagoEm ? "volta de ex-aluna" : ""].filter(Boolean).join(" · "),
      });
      if (taxa > 0) itens.push({ ...base, tipo: "taxa", valor: taxa, detalhe: "" });
    } else {
      itens.push({ ...base, tipo: "avulsa", valor: Number(b.value) || 0, detalhe: b.paymentMethod || "" });
    }
  }

  // Faturas que nasceram das reservas acima (mesmo txid, ou mesma aluna no mesmo dia)
  const txidsDeReserva = new Set(vendas.map(({ b }) => b.txid).filter(Boolean));
  /* Sem txid, "nasceu da reserva" exige o MESMO VALOR além do mesmo dia: a
     avulsa paga em dinheiro e a 1ª mensalidade com baixa manual no mesmo dia
     (fez a aula e fechou o plano) são dois pagamentos, e a mensalidade sumia. */
  const centavos = (v) => Math.round((Number(v) || 0) * 100);
  const reservaNoDia = new Set(vendas.flatMap(({ b, c }) => {
    if (!c) return [];
    const k = `${c.id}|${b.paymentDate || b.date}`;
    return [`${k}|${centavos(b.value)}`, `${k}|${centavos(mensalidadeDaReserva(b))}`];
  }));
  const nasceuDeReserva = (i) => {
    if (i.txid) return txidsDeReserva.has(i.txid);
    const c = porId.get(i.clientId);
    return !!c && reservaNoDia.has(`${c.id}|${dia(i.paidAt)}|${i.amountCents}`);
  };

  /* Matrícula sem reserva de matrícula — pelo painel/portal (matriculaPainelAt)
     ou pela baixa de lead mensalista que não tinha reserva (matriculaAt): a 1ª
     fatura paga dela, em todo o histórico (não só no período) — senão a
     mensalidade do mês seguinte também viraria "matrícula" ao olhar só aquele
     mês. Quem tem reserva de matrícula (contada ou devolvida) fica de fora:
     essa já entrou, ou já saiu, acima. */
  const comReservaDeMatricula = new Set(vendas
    .filter(({ b, c }) => c && ehPagamentoDeMatricula(b.paymentMethod))
    .map(({ c }) => c.id));
  const matriculaDoPainel = new Map(); // clientId → id da fatura que é a matrícula
  for (const i of [...faturas].sort((a, b) => dia(a.paidAt).localeCompare(dia(b.paidAt)) || a.competencia.localeCompare(b.competencia))) {
    const c = porId.get(i.clientId);
    const entrada = entradaNoPlano(c);
    if (!entrada || c.matriculaStatus === "devolvida" || comReservaDeMatricula.has(c.id) || matriculaDoPainel.has(c.id)) continue;
    if (i.competencia < entrada.slice(0, 7) || nasceuDeReserva(i)) continue;
    matriculaDoPainel.set(c.id, i.id);
  }

  for (const i of faturas) {
    const pagoEm = dia(i.paidAt);
    if (!noPeriodo(pagoEm)) continue;
    const c = porId.get(i.clientId);
    if (nasceuDeReserva(i)) continue;
    const base = { origem: `mensalidade:${i.id}`, data: pagoEm, unidade: unidade(c?.unit), aluna: c?.name || `aluno #${i.clientId}`, clientId: i.clientId, valor: (i.recebidoCents ?? i.amountCents) / 100 };
    itens.push(matriculaDoPainel.get(i.clientId) === i.id
      ? { ...base, tipo: "matricula", detalhe: plano(c) }
      : { ...base, tipo: "mensalidade", detalhe: `${i.competencia}${i.baixaManual ? " · baixa manual" : ""}` });
  }

  for (const p of passes) {
    if (!noPeriodo(p.paidAt)) continue;
    const c = porId.get(p.clientId);
    itens.push({
      origem: `extra:${p.id}`, tipo: "extra", data: p.paidAt, unidade: unidade(c?.unit), aluna: c?.name || `aluno #${p.clientId}`,
      clientId: p.clientId, valor: p.amountCents / 100, detalhe: p.status === "usado" ? "aula já marcada" : "a marcar",
    });
  }

  itens.sort((a, b) => b.data.localeCompare(a.data) || a.aluna.localeCompare(b.aluna));
  return { de, ate, itens, devolvidas };
}

app.get("/api/relatorios/vendas", wrap(async (req, res) => {
  const ehDia = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const de = String(req.query.de || ""), ate = String(req.query.ate || "");
  if (!ehDia(de) || !ehDia(ate) || de > ate) return res.status(400).json({ error: "Período inválido." });
  const vendas = await carregarVendas(de, ate);
  res.json({ ...vendas, itens: vendas.itens.map(({ origem, ...item }) => item) });
}));

/* Mensalidades que ainda vão ser emitidas até `ate`, para a previsão de caixa:
   alunas ativas de hoje, no valor de cada mês (promoção e pacote incluídos).
   Só lê; quem emite continua sendo a rodada das mensalidades. */
async function estimarMensalidades(hoje, ate) {
  const comps = [];
  for (let d = hoje.slice(0, 7) + "-15"; d.slice(0, 7) <= ate.slice(0, 7); d = addDays(d.slice(0, 7) + "-15", 30).slice(0, 7) + "-15") comps.push(d.slice(0, 7));
  const [alunas, precos, emitidas] = await Promise.all([
    prisma.client.findMany({ where: { plan: "mensalista", status: "ativo", matriculaStatus: { not: "pendente" } } }),
    prisma.monthlyPrice.findMany({ where: { competencia: { in: comps } }, select: { clientId: true, competencia: true, amountCents: true } }),
    prisma.invoice.findMany({ where: { competencia: { in: comps } }, select: { clientId: true, competencia: true } }),
  ]);
  const chave = (id, comp) => id + ":" + comp;
  const precoDoMes = new Map(precos.map((p) => [chave(p.clientId, p.competencia), p.amountCents]));
  const jaEmitida = new Set(emitidas.map((i) => chave(i.clientId, i.competencia)));
  return alunas.flatMap((c) => comps.filter((comp) => !jaEmitida.has(chave(c.id, comp))).map((comp) => ({
    dueDate: vencimentoDe(c, comp), amountCents: precoDoMes.get(chave(c.id, comp)) ?? Math.round((mensalidadeValorDe(c) || 0) * 100),
  }))).filter((e) => e.amountCents > 0 && e.dueDate <= ate);
}
app.use(criarGestaoFinanceira({ prisma, carregarVendas, estimarMensalidades }));
const aulasMinistradas = criarAulasMinistradas({ prisma, feriadoNoDia, duracaoAulaMin: () => SETTINGS.duracaoAulaMin });
app.use(aulasMinistradas.router);
app.use(criarBeneficios({ prisma, emDia: mensalidadeEmDia }));
app.use(criarFotosPerfil({ prisma }));
app.use(criarCadastroAluna({ prisma, registrarEvento: eventosAluna.registrar }));
app.use(criarRecibos({ prisma }));
app.use(criarAprendizado({ prisma, feriadoNoDia }));
app.use(criarAcompanhamento({ prisma }));
app.use(criarChaves({ prisma, access, portalAuth }));
app.get("/api/admin/relatorio-mensal", relatorioMensal({ prisma, carregarVendas }));
const push = criarPush({ prisma, feriadoNoDia });
app.use(push.router);
const ofertasVaga = criarOfertasDeVaga({ prisma, feriadoNoDia, emDia: mensalidadeEmDia });
const avisarApps = async () => {
  await ofertasVaga.rodada();
  await aulasMinistradas.fecharAutomaticamente().catch(e => console.warn("[fechamento instrutoras]", e.code || e.message));
  await push.rodada();
};
setInterval(avisarApps, 5 * 60_000).unref();

/* ============================================================
   Relatório Geral: Alunos Ativos, Ex-Alunos e Leads (Todas as Etapas)
   Extração para Excel (.xlsx) e consulta em tela
   ============================================================ */

async function carregarDadosAlunosLeads() {
  await sincronizarFunilSePreciso(60_000).catch((e) => console.warn("[relatorio/alunos-leads] sync:", e.message));

  const [clients, leads, reservas] = await Promise.all([
    prisma.client.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        cpf: true,
        unit: true,
        status: true,
        plan: true,
        weeklyFreq: true,
        mensalistaTipo: true,
        billingDay: true,
        matriculaStatus: true,
        matriculaAt: true,
        matriculaPainelAt: true,
        trialDate: true,
        firstClass: true,
        origem: true,
        notes: true,
        createdAt: true,
      },
    }),
    prisma.lead.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        nome: true,
        phone: true,
        phoneKey: true,
        unit: true,
        clientId: true,
        canal: true,
        origem: true,
        origemDetalhe: true,
        etapa: true,
        etapaDesde: true,
        detalhe: true,
        marcouAt: true,
        pagouAt: true,
        ganhaAt: true,
        proximoContato: true,
        perdidaAt: true,
        motivoPerda: true,
        createdAt: true,
      },
    }),
    // para classificar a ficha como a tela Alunos (classificaFicha.js)
    prisma.booking.findMany({
      select: { clientId: true, clientName: true, unit: true, phone: true, status: true, paid: true, paymentMethod: true, value: true, holdUntil: true },
    }),
  ]);

  /* Aluna, lead ou ex-aluna pela MESMA regra da tela Alunos (Vitor,
     25/11/2026). Antes valia só o `status` da ficha, e quem fez a aula avulsa
     sem fechar o plano entrava como aluna ativa aqui e como lead lá. */
  const agora = Date.now();
  const abaDaFicha = new Map(clients.map((c) => [c.id, classificarFicha(c, reservas, agora)]));

  const leadPorFichaId = new Map();
  const leadPorChaveTel = new Map();
  for (const l of leads) {
    if (l.clientId) leadPorFichaId.set(l.clientId, l);
    if (l.phoneKey && !leadPorChaveTel.has(l.phoneKey)) leadPorChaveTel.set(l.phoneKey, l);
  }

  const clientPorId = new Map(clients.map((c) => [c.id, c]));
  const clientPorChaveTel = new Map();
  for (const c of clients) {
    const k = chaveTelefone(c.phone);
    if (k && !clientPorChaveTel.has(k)) clientPorChaveTel.set(k, c);
  }

  const ETAPA_TEXTO_BR = {
    contato: "Primeiro contato",
    cadastro: "Cadastro feito",
    marcada: "1ª aula marcada",
    aula: "Depois da aula avulsa",
    matriculada: "Matriculada",
    perdida: "Perdida",
  };

  const CANAL_TEXTO_BR = {
    whatsapp: "WhatsApp",
    site: "Site",
    escola: "Escola (Painel)",
  };

  const ORIGEM_TEXTO_BR = {
    anuncio: "Anúncio",
    redes: "Instagram / Facebook",
    indicacao: "Indicação",
    google: "Busca no Google",
    porta: "Passou na escola",
    evento: "Evento / feira",
    outro: "Outro",
  };

  const MOTIVOS_PERDA_BR = {
    preco: "Achou caro",
    horario: "Horário não serve",
    distancia: "Longe / mudou de cidade",
    sem_tempo: "Sem tempo agora",
    sem_resposta: "Parou de responder",
    outra_escola: "Foi para outra escola",
    nao_lead: "Não era lead (engano/spam)",
    ja_aluna: "Já é aluna em outra unidade",
    outro: "Outro motivo",
  };

  const alunosAtivos = [];
  const exAlunos = [];

  for (const c of clients) {
    const matchingLead = leadPorFichaId.get(c.id) || (c.phone ? leadPorChaveTel.get(chaveTelefone(c.phone)) : null);
    const telFormatado = telefoneBR(c.phone);
    const dataCriacao = diaBR(c.createdAt) || String(c.createdAt || "").slice(0, 10);
    const dataMatricula = c.matriculaAt || c.matriculaPainelAt || (matchingLead?.ganhaAt) || dataCriacao;
    const aba = abaDaFicha.get(c.id);

    if (aba === "ex-aluno") {
      exAlunos.push({
        id: `c_${c.id}`,
        tipo: "ex-aluno",
        categoria: "Ex-Aluno",
        nome: c.name,
        telefone: c.phone || "",
        telefoneFormatado: telFormatado,
        unidade: c.unit || "Sem unidade",
        situacao: "Inativo / Cancelado",
        etapa: matchingLead?.etapa || "ex-aluno",
        etapaTexto: matchingLead ? (ETAPA_TEXTO_BR[matchingLead.etapa] || matchingLead.etapa) : "Ex-aluna",
        plano: c.plan === "mensalista" ? `Ex-mensalista (${c.weeklyFreq || 1}x/sem)` : (c.plan || "Avulso"),
        email: c.email || "",
        cpf: c.cpf || "",
        origem: (matchingLead?.origem && ORIGEM_TEXTO_BR[matchingLead.origem]) || c.origem || "",
        origemDetalhe: matchingLead?.origemDetalhe || "",
        canal: (matchingLead?.canal && CANAL_TEXTO_BR[matchingLead.canal]) || c.origem || "",
        detalhe: c.notes || matchingLead?.detalhe || "",
        observacoes: c.notes || "",
        dataEntrada: dataCriacao,
        proximoContato: matchingLead?.proximoContato || "",
        clientId: c.id,
        leadId: matchingLead?.id || null,
      });
    } else if (aba === "cliente") {
      alunosAtivos.push({
        id: `c_${c.id}`,
        tipo: "ativo",
        categoria: "Aluno Ativo",
        nome: c.name,
        telefone: c.phone || "",
        telefoneFormatado: telFormatado,
        unidade: c.unit || "Sem unidade",
        situacao: "Ativo",
        etapa: matchingLead?.etapa || "matriculada",
        etapaTexto: matchingLead ? (ETAPA_TEXTO_BR[matchingLead.etapa] || matchingLead.etapa) : "Matriculada",
        plano: c.plan === "mensalista" ? `Mensalista (${c.weeklyFreq || 1}x/sem · ${c.mensalistaTipo === "escala" ? "escala" : "fixo"})` : (c.plan || "Avulso"),
        planoNome: c.plan === "mensalista" ? "Mensalista" : (c.plan || "Avulso"),
        frequencia: c.weeklyFreq ? `${c.weeklyFreq}x por semana` : "",
        tipoOcupacao: c.mensalistaTipo === "escala" ? "Escala" : "Fixo",
        diaVencimento: c.billingDay || "",
        email: c.email || "",
        cpf: c.cpf || "",
        origem: (matchingLead?.origem && ORIGEM_TEXTO_BR[matchingLead.origem]) || c.origem || "",
        origemDetalhe: matchingLead?.origemDetalhe || "",
        canal: (matchingLead?.canal && CANAL_TEXTO_BR[matchingLead.canal]) || c.origem || "",
        detalhe: matchingLead?.detalhe || (c.weeklyFreq ? `${c.weeklyFreq}x/sem` : ""),
        observacoes: c.notes || "",
        dataEntrada: dataCriacao,
        dataMatricula: dataMatricula,
        proximoContato: matchingLead?.proximoContato || "",
        clientId: c.id,
        leadId: matchingLead?.id || null,
      });
    }
  }

  const leadsLista = [];
  for (const l of leads) {
    // A lead cuja ficha já é aluna ou ex-aluna está naquelas abas: aqui ela
    // seria contada duas vezes (era o grosso das "matriculadas" do funil).
    const abaFicha = l.clientId ? abaDaFicha.get(l.clientId) : null;
    if (abaFicha === "cliente" || abaFicha === "ex-aluno") continue;
    const matchingClient = l.clientId ? clientPorId.get(l.clientId) : (l.phoneKey ? clientPorChaveTel.get(l.phoneKey) : null);
    const telFormatado = telefoneBR(l.phone || matchingClient?.phone);
    const dataCriacao = diaBR(l.createdAt) || String(l.createdAt || "").slice(0, 10);
    const motivoPerdaTexto = l.motivoPerda ? (MOTIVOS_PERDA_BR[l.motivoPerda] || l.motivoPerda) : "";
    const situacaoTexto = l.etapa === "perdida"
      ? `Perdida · ${motivoPerdaTexto || "Outro"}`
      : (ETAPA_TEXTO_BR[l.etapa] || l.etapa);

    leadsLista.push({
      id: `l_${l.id}`,
      tipo: "lead",
      categoria: "Lead",
      nome: l.nome,
      telefone: l.phone || matchingClient?.phone || "",
      telefoneFormatado: telFormatado,
      unidade: l.unit || matchingClient?.unit || "Sem unidade",
      etapa: l.etapa,
      etapaTexto: ETAPA_TEXTO_BR[l.etapa] || l.etapa,
      situacao: situacaoTexto,
      motivoPerda: motivoPerdaTexto,
      canal: CANAL_TEXTO_BR[l.canal] || l.canal || "",
      origem: ORIGEM_TEXTO_BR[l.origem] || l.origem || "",
      origemDetalhe: l.origemDetalhe || "",
      detalhe: l.detalhe || "",
      observacoes: matchingClient?.notes || "",
      marcouAt: l.marcouAt || "",
      pagouAt: l.pagouAt || "",
      ganhaAt: l.ganhaAt || "",
      proximoContato: l.proximoContato || "",
      dataEntrada: dataCriacao,
      email: matchingClient?.email || "",
      cpf: matchingClient?.cpf || "",
      clientId: matchingClient?.id || null,
      leadId: l.id,
    });
  }

  // Fichas que a tela Alunos põe em "Leads 1ª aula" ou "Leads (Remarketing)"
  // e que ainda não têm a lead delas no funil
  for (const c of clients) {
    const aba = abaDaFicha.get(c.id);
    if ((aba === "novato" || aba === "lead") && !leadPorFichaId.has(c.id)) {
      const chave = chaveTelefone(c.phone);
      if (chave && leadPorChaveTel.has(chave)) continue;
      const telFormatado = telefoneBR(c.phone);
      const dataCriacao = diaBR(c.createdAt) || String(c.createdAt || "").slice(0, 10);
      const etapa = aba === "novato" ? "marcada" : "cadastro";
      leadsLista.push({
        id: `c_lead_${c.id}`,
        tipo: "lead",
        categoria: "Lead",
        nome: c.name,
        telefone: c.phone || "",
        telefoneFormatado: telFormatado,
        unidade: c.unit || "Sem unidade",
        etapa,
        etapaTexto: ETAPA_TEXTO_BR[etapa],
        situacao: ETAPA_TEXTO_BR[etapa],
        motivoPerda: "",
        canal: CANAL_TEXTO_BR[c.origem] || c.origem || "Escola (Painel)",
        origem: ORIGEM_TEXTO_BR[c.origem] || c.origem || "",
        origemDetalhe: "",
        detalhe: c.notes || "",
        observacoes: c.notes || "",
        marcouAt: "",
        pagouAt: "",
        ganhaAt: "",
        proximoContato: "",
        dataEntrada: dataCriacao,
        email: c.email || "",
        cpf: c.cpf || "",
        clientId: c.id,
        leadId: null,
      });
    }
  }

  const contatosConsolidados = [];
  const chavesAdicionadas = new Set();

  for (const a of alunosAtivos) {
    const k = a.telefone ? chaveTelefone(a.telefone) : `id_${a.id}`;
    if (k) chavesAdicionadas.add(k);
    contatosConsolidados.push(a);
  }

  for (const e of exAlunos) {
    const k = e.telefone ? chaveTelefone(e.telefone) : `id_${e.id}`;
    if (k && !chavesAdicionadas.has(k)) {
      chavesAdicionadas.add(k);
      contatosConsolidados.push(e);
    }
  }

  for (const l of leadsLista) {
    const k = l.telefone ? chaveTelefone(l.telefone) : `id_${l.id}`;
    if (k && !chavesAdicionadas.has(k)) {
      chavesAdicionadas.add(k);
      contatosConsolidados.push(l);
    }
  }

  const leadsPorEtapa = {
    contato: 0,
    cadastro: 0,
    marcada: 0,
    aula: 0,
    matriculada: 0,
    perdida: 0,
  };
  for (const l of leadsLista) {
    if (leadsPorEtapa[l.etapa] !== undefined) leadsPorEtapa[l.etapa]++;
  }

  const totais = {
    totalConsolidado: contatosConsolidados.length,
    alunosAtivos: alunosAtivos.length,
    exAlunos: exAlunos.length,
    leadsTotal: leadsLista.length,
    leadsAbertas: (leadsPorEtapa.contato || 0) + (leadsPorEtapa.cadastro || 0) + (leadsPorEtapa.marcada || 0) + (leadsPorEtapa.aula || 0),
    leadsMatriculadas: leadsPorEtapa.matriculada || 0,
    leadsPerdidas: leadsPorEtapa.perdida || 0,
    leadsPorEtapa,
  };

  return {
    totais,
    contatosConsolidados,
    alunosAtivos,
    exAlunos,
    leadsLista,
  };
}

function gerarExcelAlunosLeads({ contatosConsolidados, alunosAtivos, exAlunos, leadsLista }) {
  const wb = XLSX.utils.book_new();

  // 1. Aba: Visão Geral (Todos)
  const headGeral = [
    "Categoria", "Nome", "Telefone", "Unidade", "Situação / Etapa",
    "Plano / Frequência", "Canal", "Origem Marketing", "E-mail",
    "Data Entrada", "Próximo Retorno", "Detalhes / Observações"
  ];
  const rowsGeral = contatosConsolidados.map((r) => [
    r.categoria || "",
    r.nome || "",
    r.telefoneFormatado || r.telefone || "",
    r.unidade || "",
    r.situacao || r.etapaTexto || "",
    r.plano || "",
    r.canal || "",
    r.origem || "",
    r.email || "",
    r.dataEntrada || "",
    r.proximoContato || "",
    r.detalhe || r.observacoes || "",
  ]);
  const wsGeral = XLSX.utils.aoa_to_sheet([headGeral, ...rowsGeral]);
  wsGeral["!cols"] = [
    { wch: 16 }, { wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 26 },
    { wch: 28 }, { wch: 16 }, { wch: 22 }, { wch: 26 }, { wch: 14 },
    { wch: 16 }, { wch: 40 },
  ];
  if (rowsGeral.length > 0) {
    wsGeral["!autofilter"] = { ref: `A1:L${rowsGeral.length + 1}` };
  }
  XLSX.utils.book_append_sheet(wb, wsGeral, "Visão Geral (Todos)");

  // 2. Aba: Alunos Ativos
  const headAtivos = [
    "Nome", "Telefone", "Unidade", "Plano", "Aulas / Semana",
    "Tipo de Ocupação", "Dia Vencimento", "E-mail", "CPF", "Data Matrícula", "Observações"
  ];
  const rowsAtivos = alunosAtivos.map((r) => [
    r.nome || "",
    r.telefoneFormatado || r.telefone || "",
    r.unidade || "",
    r.planoNome || "",
    r.frequencia || "",
    r.tipoOcupacao || "",
    r.diaVencimento || "",
    r.email || "",
    r.cpf || "",
    r.dataMatricula || r.dataEntrada || "",
    r.observacoes || "",
  ]);
  const wsAtivos = XLSX.utils.aoa_to_sheet([headAtivos, ...rowsAtivos]);
  wsAtivos["!cols"] = [
    { wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 18 },
    { wch: 20 }, { wch: 16 }, { wch: 26 }, { wch: 16 }, { wch: 16 },
    { wch: 40 },
  ];
  if (rowsAtivos.length > 0) {
    wsAtivos["!autofilter"] = { ref: `A1:K${rowsAtivos.length + 1}` };
  }
  XLSX.utils.book_append_sheet(wb, wsAtivos, "Alunos Ativos");

  // 3. Aba: Ex-Alunos
  const headEx = [
    "Nome", "Telefone", "Unidade", "Situação", "Último Plano", "E-mail", "CPF", "Data Entrada", "Observações"
  ];
  const rowsEx = exAlunos.map((r) => [
    r.nome || "",
    r.telefoneFormatado || r.telefone || "",
    r.unidade || "",
    r.situacao || "",
    r.plano || "",
    r.email || "",
    r.cpf || "",
    r.dataEntrada || "",
    r.observacoes || "",
  ]);
  const wsEx = XLSX.utils.aoa_to_sheet([headEx, ...rowsEx]);
  wsEx["!cols"] = [
    { wch: 32 }, { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 18 },
    { wch: 26 }, { wch: 16 }, { wch: 16 }, { wch: 40 },
  ];
  if (rowsEx.length > 0) {
    wsEx["!autofilter"] = { ref: `A1:I${rowsEx.length + 1}` };
  }
  XLSX.utils.book_append_sheet(wb, wsEx, "Ex-Alunos");

  // 4. Aba: Leads (Todas as Etapas)
  const headLeads = [
    "Nome", "Telefone", "Unidade", "Etapa Atual", "Situação / Motivo Perda",
    "Canal", "Origem Marketing", "Detalhe da Origem", "Detalhes",
    "1ª Aula Marcada", "Pagou 1ª Aula", "Matriculou em", "Próximo Retorno", "Data de Entrada"
  ];
  const rowsLeads = leadsLista.map((r) => [
    r.nome || "",
    r.telefoneFormatado || r.telefone || "",
    r.unidade || "",
    r.etapaTexto || "",
    r.situacao || "",
    r.canal || "",
    r.origem || "",
    r.origemDetalhe || "",
    r.detalhe || "",
    r.marcouAt || "",
    r.pagouAt || "",
    r.ganhaAt || "",
    r.proximoContato || "",
    r.dataEntrada || "",
  ]);
  const wsLeads = XLSX.utils.aoa_to_sheet([headLeads, ...rowsLeads]);
  wsLeads["!cols"] = [
    { wch: 30 }, { wch: 18 }, { wch: 18 }, { wch: 24 }, { wch: 28 },
    { wch: 16 }, { wch: 22 }, { wch: 22 }, { wch: 32 }, { wch: 16 },
    { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 },
  ];
  if (rowsLeads.length > 0) {
    wsLeads["!autofilter"] = { ref: `A1:N${rowsLeads.length + 1}` };
  }
  XLSX.utils.book_append_sheet(wb, wsLeads, "Leads (Todas as Etapas)");

  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

app.get("/api/relatorios/alunos-leads", wrap(async (_req, res) => {
  const dados = await carregarDadosAlunosLeads();
  res.json(dados);
}));

app.get("/api/relatorios/alunos-leads/excel", wrap(async (_req, res) => {
  const dados = await carregarDadosAlunosLeads();
  const buffer = gerarExcelAlunosLeads(dados);
  const hoje = todayISO();
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="fios-relatorio-alunos-e-leads-${hoje}.xlsx"`);
  res.send(buffer);
}));

/* ---------- RELATÓRIO DE CAMPANHAS (Relatórios › Campanhas e códigos) ----------
   Uma linha por uso de código no período (pela data do uso) e o resumo de cada
   campanha. Responde às perguntas da Inêz: quantas usaram, quantas desistiram
   antes de pagar (Pix não pago), quantas eram novas, quanto entrou, quanto se
   deu de desconto, quem cancelou a inscrição depois, e como está o pacote.

   "Recebido" = o que entrou pagando COM o código:
   • matrícula / aula avulsa → a reserva paga (o Pix já com o código);
   • mensalidade (quem já estuda) → as mensalidades pagas dos meses que o
     código mexeu (desconto ou pacote). Mês coberto pelo pacote é R$ 0.
   A data de cancelamento vem do histórico de alterações (DataAudit), que
   existe desde 07/11/2026: antes disso, "cancelou" aparece sem data. */
const USO_SITUACAO = { reservado: "Aguardando Pix", confirmado: "Usado", expirado: "Pix não pago", cancelado: "Cancelado pela escola" };
const USO_ONDE = { matricula: "Matrícula", avulsa: "Aula avulsa", mensalidade: "Mensalidade" };

async function relatorioCampanhas(de, ate) {
  const inicio = new Date(`${de}T00:00:00-03:00`), fim = new Date(`${ate}T23:59:59.999-03:00`);
  const [vouchers, usos] = await Promise.all([
    prisma.voucher.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.voucherUso.findMany({ where: { createdAt: { gte: inicio, lte: fim } }, orderBy: { createdAt: "asc" } }),
  ]);
  for (const v of vouchers) await conciliarUsosVoucher(v.id);
  // relê depois de conciliar (reservas que expiraram ou foram pagas)
  const usosAtuais = usos.length
    ? await prisma.voucherUso.findMany({ where: { id: { in: usos.map((u) => u.id) } }, orderBy: { createdAt: "asc" } })
    : [];

  const clientIds = [...new Set(usosAtuais.map((u) => u.clientId).filter(Boolean))];
  const bookingIds = [...new Set(usosAtuais.map((u) => u.bookingId).filter(Boolean))];
  const [clients, bookings, invoices, audits] = await Promise.all([
    clientIds.length ? prisma.client.findMany({ where: { id: { in: clientIds } }, select: { id: true, name: true, phone: true, unit: true, status: true, plan: true, weeklyFreq: true } }) : [],
    bookingIds.length ? prisma.booking.findMany({ where: { id: { in: bookingIds } }, select: { id: true, paid: true, value: true, unit: true, paymentDate: true } }) : [],
    clientIds.length ? prisma.invoice.findMany({ where: { clientId: { in: clientIds } }, select: { clientId: true, competencia: true, status: true, amountCents: true, paidAt: true } }) : [],
    clientIds.length ? prisma.dataAudit.findMany({ where: { entity: "client", clientId: { in: clientIds } }, select: { clientId: true, changes: true, createdAt: true }, orderBy: { createdAt: "asc" } }) : [],
  ]);
  const cli = new Map(clients.map((c) => [c.id, c]));
  const bk = new Map(bookings.map((b) => [b.id, b]));
  const fatura = (clientId, comp) => invoices.find((i) => i.clientId === clientId && i.competencia === comp);
  // última vez que a ficha virou "cancelado"
  const canceladaEm = new Map();
  for (const a of audits) {
    if (a.changes?.status?.after === "cancelado") canceladaEm.set(a.clientId, a.createdAt);
  }
  const porVoucher = new Map(vouchers.map((v) => [v.id, v]));

  const linhas = usosAtuais.map((u) => {
    const v = porVoucher.get(u.voucherId);
    const c = u.clientId ? cli.get(u.clientId) : null;
    const b = u.bookingId ? bk.get(u.bookingId) : null;
    let meses = [];
    try { meses = JSON.parse(u.meses || "[]"); } catch { meses = []; }
    let recebidoCents = 0;
    if (u.contexto === "mensalidade") {
      for (const m of meses) {
        const f = c ? fatura(c.id, m.comp) : null;
        if (f?.status === "pago") recebidoCents += f.amountCents || 0;
      }
    } else if (b?.paid) {
      recebidoCents = Math.round((Number(b.value) || 0) * 100);
    }
    const cob = meses.find((m) => m.papel === "cobranca");
    let pacote = null;
    if (cob && c) {
      const f = fatura(c.id, cob.comp);
      pacote = !f ? "a gerar" : f.status === "pago" ? "pago" : f.status === "cancelado" ? "cancelado" : "em aberto";
    }
    const cancelou = !!c && c.status === "cancelado" && u.status === "confirmado";
    const cancelEm = cancelou ? canceladaEm.get(c.id) : null;
    return {
      usoId: u.id,
      voucherId: u.voucherId,
      codigo: v?.codigo || "?",
      campanha: v?.nome || "",
      data: new Date(u.createdAt.getTime() - 3 * 3600_000).toISOString().slice(0, 10),
      aluna: c?.name || u.nome,
      telefone: c?.phone || null,
      clientId: c?.id || null,
      unidade: c?.unit || b?.unit || null,
      plano: c?.weeklyFreq ? `${c.weeklyFreq}x` : null,
      tipo: u.contexto === "mensalidade" ? "atual" : "nova",
      onde: USO_ONDE[u.contexto] || u.contexto,
      status: u.status,
      situacao: USO_SITUACAO[u.status] || u.status,
      descontoCents: u.descontoCents || 0,
      recebidoCents,
      pacote,
      premio: v?.premio ? (u.premioEntregueAt ? "entregue" : u.status === "confirmado" ? "a entregar" : null) : null,
      cancelou,
      canceladaEm: cancelEm ? new Date(cancelEm.getTime() - 3 * 3600_000).toISOString().slice(0, 10) : null,
      fichaHoje: !c ? "sem ficha" : c.status === "cancelado" ? "inativa" : c.status === "lead" ? "lead" : c.plan === "mensalista" ? "mensalista" : "avulsa",
    };
  });

  const resumo = vouchers
    .map((v) => {
      const ls = linhas.filter((l) => l.voucherId === v.id);
      const conta = (f) => ls.filter(f).length;
      const usados = ls.filter((l) => l.status === "confirmado");
      return {
        id: v.id, codigo: v.codigo, nome: v.nome, publico: v.publico, ativo: v.ativo, inicio: v.inicio, fim: v.fim,
        temPacote: temPacote(v),
        usos: usados.length,
        aguardando: conta((l) => l.status === "reservado"),
        pixNaoPago: conta((l) => l.status === "expirado"),
        canceladosEscola: conta((l) => l.status === "cancelado"),
        novas: usados.filter((l) => l.tipo === "nova").length,
        atuais: usados.filter((l) => l.tipo === "atual").length,
        descontoCents: usados.reduce((s, l) => s + l.descontoCents, 0),
        recebidoCents: usados.reduce((s, l) => s + l.recebidoCents, 0),
        cancelaram: usados.filter((l) => l.cancelou).length,
        pacotePagos: usados.filter((l) => l.pacote === "pago").length,
        pacoteEmAberto: usados.filter((l) => l.pacote === "em aberto" || l.pacote === "a gerar").length,
        premiosAEntregar: usados.filter((l) => l.premio === "a entregar").length,
      };
    })
    // campanha sem nenhum uso no período só aparece se estava valendo nele
    .filter((r) => r.usos + r.aguardando + r.pixNaoPago + r.canceladosEscola > 0 ||
      ((!r.inicio || r.inicio <= ate) && (!r.fim || r.fim >= de)));

  return { de, ate, campanhas: resumo, usos: linhas };
}

app.get("/api/relatorios/campanhas", wrap(async (req, res) => {
  const ehDia = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
  const de = String(req.query.de || ""), ate = String(req.query.ate || "");
  if (!ehDia(de) || !ehDia(ate) || de > ate) return res.status(400).json({ error: "Período inválido." });
  res.json(await relatorioCampanhas(de, ate));
}));

app.get("/api/relatorios/campanhas/excel", wrap(async (req, res) => {
  const ehDia = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
  const de = String(req.query.de || ""), ate = String(req.query.ate || "");
  if (!ehDia(de) || !ehDia(ate) || de > ate) return res.status(400).json({ error: "Período inválido." });
  const r = await relatorioCampanhas(de, ate);
  const reais = (c) => Math.round(c) / 100;
  const wb = XLSX.utils.book_new();
  const headResumo = ["Código", "Campanha", "Usos", "Alunas novas", "Já estudavam", "Aguardando Pix", "Pix não pago",
    "Cancelados pela escola", "Cancelaram a inscrição depois", "Recebido (R$)", "Desconto (R$)", "Pacote pago", "Pacote em aberto", "Prêmios a entregar"];
  const wsR = XLSX.utils.aoa_to_sheet([headResumo, ...r.campanhas.map((c) => [
    c.codigo, c.nome, c.usos, c.novas, c.atuais, c.aguardando, c.pixNaoPago, c.canceladosEscola, c.cancelaram,
    reais(c.recebidoCents), reais(c.descontoCents), c.temPacote ? c.pacotePagos : "", c.temPacote ? c.pacoteEmAberto : "", c.premiosAEntregar,
  ])]);
  wsR["!cols"] = headResumo.map((h, i) => ({ wch: i === 1 ? 34 : Math.max(12, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, wsR, "Resumo por campanha");
  const headUsos = ["Data do uso", "Código", "Campanha", "Aluna", "Telefone", "Unidade", "Plano", "Tipo", "Onde usou",
    "Situação do código", "Recebido (R$)", "Desconto (R$)", "Pacote", "Prêmio", "Ficha hoje", "Cancelou a inscrição em"];
  const wsU = XLSX.utils.aoa_to_sheet([headUsos, ...r.usos.map((l) => [
    l.data, l.codigo, l.campanha, l.aluna, l.telefone || "", l.unidade || "", l.plano || "", l.tipo === "nova" ? "Aluna nova" : "Já estudava",
    l.onde, l.situacao, reais(l.recebidoCents), reais(l.descontoCents), l.pacote || "", l.premio || "", l.fichaHoje,
    l.cancelou ? (l.canceladaEm || "sem data") : "",
  ])]);
  wsU["!cols"] = headUsos.map((h, i) => ({ wch: [2, 3].includes(i) ? 30 : Math.max(12, h.length + 2) }));
  if (r.usos.length) wsU["!autofilter"] = { ref: `A1:P${r.usos.length + 1}` };
  XLSX.utils.book_append_sheet(wb, wsU, "Usos dos códigos");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="fios-relatorio-campanhas-${de}-a-${ate}.xlsx"`);
  res.send(buffer);
}));

/* Automático: uma vez por dia, gera as mensalidades de quem está a
   ANTECEDENCIA_DIAS ou menos do vencimento.

   Antes isto disparava só quando o dia do mês era exatamente o do vencimento —
   se o servidor estivesse fora do ar naquele dia, o mês inteiro era pulado. Agora
   qualquer dia dentro da janela resolve, e a rodada no boot recupera o atraso de
   quem reiniciou depois da hora. gerarMensalidade é idempotente, então repetir
   não duplica nada. */
let ultimoDiaGeracao = null;
async function rodadaMensalidades() {
  /* Chave desligada: ninguém nasce sozinho. Sai ANTES de marcar o dia, de
     propósito — assim, ligar a chave no meio do dia faz a rodada da hora
     seguinte gerar, sem precisar esperar o dia virar. O botão "gerar" do painel
     não passa por aqui e segue funcionando com a chave desligada. */
  if (!SETTINGS.geracaoAuto) return;
  const hoje = todayISO();
  if (ultimoDiaGeracao === hoje) return;
  ultimoDiaGeracao = hoje;
  const { novas } = await gerarMensalidadesDoMes({ soNoPrazo: true });
  if (novas.length) console.log(`[mensalidade] ${novas.length} boleto(s) do mês gerados automaticamente.`);
}
const dispararRodada = () => rodadaMensalidades().catch((e) => {
  ultimoDiaGeracao = null; // falhou: deixa a próxima hora tentar de novo
  console.warn("[mensalidade auto]", e.message);
});
setInterval(dispararRodada, 60 * 60 * 1000); // a cada hora
setTimeout(dispararRodada, 15_000); // e uma vez no boot, já com o banco de pé

/* ---------- AVISOS DE MENSALIDADE PELO WHATSAPP ----------

   Três envios possíveis por mensalidade:

   1. LEMBRETE, no dia EXATO de AVISO_ANTES dias antes do vencimento. É
      lembrete, não cobrança: o tom é de quem avisa para a pessoa não pagar
      multa à toa. Foi assim que a Inêz pediu — "não como se fosse uma cobrança".
   2. 1ª COBRANÇA, A PARTIR de AVISO_ATRASO_1 dias de atraso, já com multa e
      juros na conta e o Pix reemitido pelo valor novo.
   3. 2ª COBRANÇA, A PARTIR de AVISO_ATRASO_2 dias de atraso — só dispara se a
      1ª já saiu e a mensalidade CONTINUA sem pagar (Vitor, 13/09/2026: "avisar
      1 dia depois e, se não houver pagamento, de novo 5 dias depois").

   O lembrete tem data única (`hoje === vencimento - AVISO_ANTES`): se a rodada
   não rodar naquele dia — servidor fora do ar, chave desligada, dia inteiro
   fora da janela de silêncio — aquele lembrete se perde, porque no dia
   seguinte a condição já é falsa. Avisar "faltam 3 dias" com 2 dias de
   antecedência seria mentira, então perder é melhor do que corrigir.

   As duas cobranças usam `dias >= AVISO_ATRASO_N` (não `===`) e por isso se
   recuperam sozinhas: cada uma sai na primeira rodada que encontrar o atraso
   correspondente, mesmo que a rodada tenha ficado parada alguns dias.

   Os TRÊS templates de WhatsApp compartilham só dois nomes — `cobranca_mensalidade`
   serve tanto a 1ª quanto a 2ª cobrança, porque o texto já é dinâmico em
   "dias" e não precisa saber qual das duas é. O que diferencia uma da outra é
   só o CAMPO gravado na mensalidade (avisoAtrasoAt / avisoAtraso2At) e o `kind`
   interno em WaMessage — ver `avisoComPix` e `liberarReenvioDaCobranca`.

   As datas de envio ficam gravadas na própria mensalidade: é o que impede a
   rodada de repetir o recado a cada hora, e deixa visível no banco quando a
   escola falou com a aluna. */
const AVISO_ANTES = 3;    // dias antes do vencimento (dia exato)
const AVISO_ATRASO_1 = 1; // 1ª cobrança: a partir de quantos dias de atraso
const AVISO_ATRASO_2 = 5; // 2ª cobrança: a partir de quantos dias de atraso, se a 1ª não resolveu

/* Dias de atraso da mensalidade, contados no calendário e SEM passar pela conta
   de multa e juros.

   Existe separado de propósito. O atraso vinha de `comEncargos().encargos.dias`,
   que até 29/12/2026 era 0 fixo quando a chave `cobrarEncargos` estava
   desligada. Com `dias` sempre 0, `dias >= AVISO_ATRASO_1` nunca era verdade:
   desligar multa e juros DESLIGAVA a cobrança de atraso inteira, em silêncio. São duas decisões diferentes (quanto se cobra × quando
   se fala com a aluna) e agora são dois cálculos diferentes. */
const diasDeAtraso = (inv, hoje = todayISO()) => Math.max(0, diasEntreISO(inv.dueDate, hoje));

/* ---------- HORÁRIO DAS MENSAGENS QUE O SISTEMA INICIA ----------

   Cobrança às 3 da manhã irrita, e irritação no WhatsApp vira bloqueio — um
   número bloqueado não agenda mais ninguém. Então tudo que o sistema manda DO
   NADA (mensalidade, lembrete de aula, conversa parada) espera a janela.

   O que NÃO passa por aqui, de propósito: as mensagens da vaga segurada. A
   aluna está no meio da conversa dela e o prazo corre em tempo real; segurar o
   aviso até amanhã faria a vaga sumir sem ela entender por quê.

   A hora é a de São Paulo, não a do servidor (que roda em UTC em produção). */
const SILENCIO_DE = 8;  // manhã: só a partir das 8h
const SILENCIO_ATE = 20; // noite: nada depois das 20h
const horaBR = () => Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
const podeMandarAgora = () => { const h = horaBR(); return h >= SILENCIO_DE && h < SILENCIO_ATE; };

/* ---------- A JANELA DE 24h, MEDIDA EM VEZ DE ADIVINHADA ----------

   Texto livre só é entregue dentro da janela de 24h aberta pela última mensagem
   DELA. Fora dela, a Meta responde 200, devolve um id e **descarta o envio em
   silêncio** — não existe erro para capturar. Por isso a decisão "texto ou
   template" é tomada ANTES de mandar, olhando o relógio, e não depois, no
   `catch` de um erro que nunca chega. Ver wa.js, no lugar onde morava
   `sendWaTextOrTemplate`.

   O relógio é o `lastInboundAt` da conversa, o mesmo que a Meta usa.

   O telefone da ficha e o wa_id quase nunca são iguais: a ficha guarda o que a
   Inêz digitou ("(31) 99966-2684") e a Meta entrega "5531999662684", às vezes
   sem o 9. A comparação é pela CHAVE — DDD + os 8 últimos dígitos, que é o que
   os dois formatos sempre têm em comum. (`chaveTelefone` mora em waFluxo.js,
   com teste.) */
async function janelaAbertaPara(phone) {
  const chave = chaveTelefone(phone);
  if (!chave) return false;
  const convs = await prisma.waConversation.findMany({
    where: { lastInboundAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
    select: { phone: true },
  });
  return convs.some((c) => chaveTelefone(c.phone) === chave);
}

/* Guarda o envio para o webhook de status poder dizer, depois, se chegou.
   Nunca derruba quem chamou: perder o registro é ruim, perder a mensagem é
   pior — e a mensagem já saiu quando chegamos aqui. */
async function registrarWaEnvio(resp, { phone, kind, invoiceId = null }) {
  const wamid = resp?.messages?.[0]?.id;
  if (!wamid) return null;
  try {
    return await prisma.waMessage.create({
      data: { wamid, phone: String(phone || "").slice(0, 20), kind, invoiceId },
    });
  } catch (e) {
    console.warn(`[wa registro] ${kind} para ${phone}: ${e.message}`);
    return null;
  }
}

/* `template` é o template aprovado equivalente ao texto: { name, body, kind? }.

   `kind` é opcional e serve para as duas cobranças de atraso (13/09/2026): as
   duas usam o MESMO template na Meta (`cobranca_mensalidade`, já dinâmico em
   "dias") mas precisam de registros DIFERENTES em WaMessage — senão
   `liberarReenvioDaCobranca` não sabe se uma falha de entrega é da 1ª ou da 2ª
   cobrança, e desmarca o campo errado. Sem `kind`, cai no nome do template
   (era o comportamento de sempre, para lembrete/matrícula/etc, que continuam
   1 kind = 1 template).

   Aviso de mensalidade é mensagem que a ESCOLA inicia, quase sempre com a
   janela fechada — e fora dela só template é entregue. Com a janela aberta o
   texto livre é melhor (mais natural, e não gasta template), então a escolha é
   feita pelo relógio, uma vez, aqui em cima. */
async function avisoComPix(client, inv, texto, template) {
  const aberta = await janelaAbertaPara(client.phone);
  try {
    const r = aberta
      ? await sendWaText(client.phone, texto)
      : await sendWaTemplate(client.phone, template.name, { body: template.body });
    await registrarWaEnvio(r, { phone: client.phone, kind: template.kind || template.name, invoiceId: inv.id });
  } catch (e) {
    console.warn(`[mensalidade wa] ${client.name} (${inv.competencia}): ${e.message}`, e.body?.error?.message || "");
    return false; // não saiu: quem chamou NÃO pode marcar a mensalidade como avisada
  }
  /* Daqui para baixo é texto livre e não cabe em template: com a janela fechada
     seria descartado em silêncio, igual ao resto. Fora dela a aluna alcança o
     QR pelo botão do template, que leva ao portal. */
  if (!aberta) return true;
  /* O QR só vai junto se existir E estiver cobrando o valor certo. Um Pix
     emitido antes da multa cobraria menos do que a conta escrita acima dele —
     mandar isso é pior do que não mandar código nenhum. */
  try {
    const atual = await pixPagavelDaMensalidade(inv);
    if (atual?.pixCode) {
      await waSend(client.phone, "Segue o Pix copia-e-cola 👇", { kind: "pix", invoiceId: inv.id });
      await waSend(client.phone, atual.pixCode, { kind: "pix", invoiceId: inv.id });
      return true;
    }
  } catch (e) {
    console.warn(`[mensalidade wa] Pix de ${client.name} (${inv.competencia}) não saiu: ${e.message}`);
  }
  await waSend(client.phone, "Me avisa por aqui que eu te mando o Pix atualizado. 💚", { kind: "pix", invoiceId: inv.id });
  return true;
}

let ultimoDiaAvisos = null;
async function rodadaAvisosMensalidade() {
  /* Chave desligada: a escola não inicia conversa. Sai ANTES de marcar o dia
     (igual à rodada de mensalidades), para ligar a chave no meio do dia valer
     já na hora seguinte, sem esperar o dia virar. */
  if (!SETTINGS.waAvisosAuto) return;
  if (!waConfigured()) return;
  /* Sai ANTES de marcar o dia: fora da janela a rodada não fez nada, e marcar
     aqui faria o aviso do dia inteiro se perder porque a hora deu 3 da manhã. */
  if (!podeMandarAgora()) return;
  const hoje = todayISO();
  if (ultimoDiaAvisos === hoje) return;
  ultimoDiaAvisos = hoje;

  // Pacote que passou do fim da campanha cai ANTES: não se cobra atraso dele
  await rodadaPacotesVencidos().catch((e) => console.warn("[pacote vencido]", e.message));
  const abertas = await prisma.invoice.findMany({
    where: { status: "pendente" },
  });
  for (const inv of abertas) {
    const client = await prisma.client.findUnique({ where: { id: inv.clientId } });
    if (!client?.phone || client.status === "cancelado") continue;
    const comEnc = comEncargos(inv);
    const mes = compPorExtenso(inv.competencia);
    try {
      if (!inv.avisoAVencerAt && hoje === addDays(inv.dueDate, -AVISO_ANTES)) {
        const saiu = await avisoComPix(client, inv, textoMensalidadeAVencer({
          nome: client.name, mes,
          valor: moedaBR(inv.amountCents / 100),
          vencimento: fmtDiaBR(inv.dueDate),
          comEncargos: SETTINGS.cobrarEncargos,
        }), {
          /* Nome novo (08/09/2026): template pendente não aceita edição
             ("só podem ser editados se tiverem sido rejeitados"), e a frase do
             atendente precisava entrar. `mensalidade_a_vencer` ficou órfão. */
          name: "lembrete_mensalidade",
          body: [primeiroNome(client.name), mes, reaisBR(inv.amountCents / 100), fmtDiaBR(inv.dueDate)],
        });
        /* Só marca se a mensagem saiu de fato. E a marca é provisória: se o
           webhook de status disser que não foi entregue, liberarReenvioDaCobranca
           apaga isto e a rodada de amanhã tenta de novo. */
        if (saiu) await prisma.invoice.update({ where: { id: inv.id }, data: { avisoAVencerAt: hoje } });
        continue;
      }
      /* O atraso decide SE fala; os encargos decidem QUANTO cobra. Com a chave
         de encargos desligada o total é o valor original — mas a aluna continua
         sendo avisada de que a mensalidade venceu. */
      const dias = diasDeAtraso(inv, hoje);
      const total = comEnc.encargos?.total ?? inv.amountCents / 100;
      /* 1ª cobrança. Mesmo template da 2ª (`cobranca_mensalidade`) — só o
         `kind` interno muda, para o reenvio saber qual campo desmarcar se
         falhar (ver `avisoComPix` e `liberarReenvioDaCobranca`). */
      if (!inv.avisoAtrasoAt && dias >= AVISO_ATRASO_1) {
        const saiu = await avisoComPix(client, inv, textoMensalidadeEmAtraso({
          nome: client.name, mes, dias, valor: moedaBR(total), comEncargos: SETTINGS.cobrarEncargos,
        }), {
          name: "cobranca_mensalidade",
          kind: "cobranca_mensalidade_1",
          body: [primeiroNome(client.name), mes, String(dias), reaisBR(total)],
        });
        if (saiu) await prisma.invoice.update({ where: { id: inv.id }, data: { avisoAtrasoAt: hoje } });
        continue;
      }
      /* 2ª cobrança: só existe se a 1ª já saiu e a mensalidade CONTINUA sem
         pagar até aqui — chegar a este ponto do loop já garante "pendente". */
      if (inv.avisoAtrasoAt && !inv.avisoAtraso2At && dias >= AVISO_ATRASO_2) {
        const saiu = await avisoComPix(client, inv, textoMensalidadeEmAtraso({
          nome: client.name, mes, dias, valor: moedaBR(total), comEncargos: SETTINGS.cobrarEncargos,
        }), {
          name: "cobranca_mensalidade",
          kind: "cobranca_mensalidade_2",
          body: [primeiroNome(client.name), mes, String(dias), reaisBR(total)],
        });
        if (saiu) await prisma.invoice.update({ where: { id: inv.id }, data: { avisoAtraso2At: hoje } });
      }
    } catch (e) {
      console.warn(`[mensalidade wa] ${client.name} (${inv.competencia}): ${e.message}`);
    }
  }
}
/* ---------- LEMBRETE DA AULA, NA VÉSPERA ----------

   Uma mensagem por aula, um dia antes, com dois botões: confirmar presença ou
   avisar que não vai. O segundo botão é o ponto: ele libera a vaga pelo MESMO
   caminho do portal (`liberarAula`), então as regras de reposição valem iguais —
   crédito só com a antecedência mínima, e nada de repor reposição.

   Só aula ativa, de aluna com telefone, e só uma vez (`lembreteAulaAt`). Respeita
   a janela de silêncio: é mensagem que a escola inicia. */
let ultimoDiaLembretes = null;
async function rodadaLembretesDeAula() {
  if (!SETTINGS.waAvisosAuto) return; // ver rodadaAvisosMensalidade
  if (!waConfigured() || !podeMandarAgora()) return;
  const hoje = todayISO();
  if (ultimoDiaLembretes === hoje) return;
  ultimoDiaLembretes = hoje;

  const amanha = addDays(hoje, 1);
  const aulas = await prisma.booking.findMany({
    where: {
      date: amanha,
      status: { in: ["aguardando", "confirmada"] },
      lembreteAulaAt: null,
      phone: { not: "" },
    },
  });
  for (const b of aulas) {
    if (!b.phone) continue;
    try {
      await prisma.booking.update({ where: { id: b.id }, data: { lembreteAulaAt: hoje } });
      await waSend(b.phone, textoLembreteAula({
        nome: b.clientName,
        unidade: b.unit,
        quando: fmtSlotBR({ date: b.date, time: b.time }),
      }));
      await waButtons(b.phone, "Confirma que você vem?", [
        { id: `presenca:${b.id}`, title: "Sim, estarei lá" },
        { id: `faltarei:${b.id}`, title: "Não vou poder ir" },
      ]);
    } catch (e) {
      console.warn(`[lembrete aula] ${b.clientName}: ${e.message}`);
    }
  }
  if (aulas.length) console.log(`[lembrete aula] ${aulas.length} lembrete(s) de ${amanha} enviados.`);
}
// Lembrete de véspera desativado para economizar custos de templates pagos do WhatsApp.
// const dispararLembretes = () => rodadaLembretesDeAula().catch((e) => {
//   ultimoDiaLembretes = null;
//   console.warn("[lembrete aula]", e.message);
// });
// setInterval(dispararLembretes, 60 * 60 * 1000);
// setTimeout(dispararLembretes, 75_000);

const dispararAvisos = () => rodadaAvisosMensalidade().catch((e) => {
  ultimoDiaAvisos = null; // falhou: a próxima hora tenta de novo
  console.warn("[mensalidade wa]", e.message);
});
setInterval(dispararAvisos, 60 * 60 * 1000);
setTimeout(dispararAvisos, 45_000);

/* ---------- MENSAGEM AUTOMÁTICA DE ANIVERSÁRIO ----------
   Disparada uma vez por dia, dentro da janela permitida (8h às 20h),
   para alunas ativas que fazem aniversário na data de hoje.
   Grava `aniversarioMsgAt` com a data do envio para nunca reenviar no mesmo ano. */
let ultimoDiaAniversarios = null;
async function rodadaAniversariantes() {
  if (!SETTINGS.waAvisosAuto) return;
  if (!waConfigured() || !podeMandarAgora()) return;
  const hoje = todayISO();
  if (ultimoDiaAniversarios === hoje) return;
  ultimoDiaAniversarios = hoje;

  const mmddHoje = hoje.slice(5); // "MM-DD"
  const anoHoje = hoje.slice(0, 4);

  const clients = await prisma.client.findMany({
    where: {
      status: { not: "cancelado" },
      birthday: { not: null },
      phone: { not: null },
    },
  });

  // Uma mensagem por pessoa: a aluna com ficha em duas unidades recebia duas.
  const aniversariantesHoje = parabensDoDia(clients, { mmdd: mmddHoje, ano: anoHoje });

  for (const { enviar: c, ids } of aniversariantesHoje) {
    try {
      /* Parabéns é a mensagem MAIS provável de pegar a janela fechada: não há
         nenhuma transação por trás, é a escola falando do nada. Por isso o
         template `aniversario` foi submetido como MARKETING, e não UTILITY —
         felicitação não é transacional, e classificar errado é pedir recusa. */
      if (await janelaAbertaPara(c.phone)) {
        await waSend(c.phone, textoAniversario({ nome: c.name }), { kind: "aniversario" });
      } else {
        const r = await sendWaTemplate(c.phone, "aniversario", {
          body: [primeiroNome(c.name) || "aluna"],
        });
        await registrarWaEnvio(r, { phone: c.phone, kind: "aniversario" });
      }
      await prisma.client.updateMany({
        where: { id: { in: ids } },
        data: { aniversarioMsgAt: hoje },
      });
      console.log(`[aniversário wa] Mensagem de parabéns enviada para ${c.name} (${c.phone}).`);
    } catch (e) {
      console.warn(`[aniversário wa] Falha ao enviar para ${c.name}: ${e.message}`);
    }
  }
  if (aniversariantesHoje.length) {
    console.log(`[aniversário wa] ${aniversariantesHoje.length} mensagem(ns) de aniversário enviadas hoje.`);
  }
}

const dispararAniversarios = () => rodadaAniversariantes().catch((e) => {
  ultimoDiaAniversarios = null;
  console.warn("[aniversario wa]", e.message);
});
setInterval(dispararAniversarios, 60 * 60 * 1000);
setTimeout(dispararAniversarios, 60_000);


/* ---------- PORTAL DO ALUNO ---------- */
// A sessão identifica a aluna; CPF/telefone/id na URL são somente aliases.
const safeClient = (c) => { const { pin, ...rest } = c; return { ...rest, tags: parseTags(c.tags), hasPin: !!pin }; };

/* Quem tem ficha em duas unidades só vê, em cada uma, o que é daquela ficha.
   Os créditos, a aula extra paga e o presente da outra unidade pareciam ter
   sumido, e a aluna pagava outra aula (Júnia, 12/2026). A regra continua: cada
   um se marca na unidade onde nasceu. O portal só avisa e leva para lá. */
async function beneficiosEmOutrasFichas(client, fichas, hoje) {
  const outras = fichasEmOutraUnidade(fichas, client).filter((c) => clientPodeAcessarPortal(c).ok);
  const lista = await Promise.all(outras.map(async (c) => {
    if (!(await mensalidadeEmDia(c.id))) return { unit: c.unit, creditos: 0, extra: 0, presentes: 0 };
    const [repo, extra, presentes] = await Promise.all([
      resumoReposicao(c),
      passeExtraDisponivel(c.id),
      presentesDisponiveis(c.id, hoje),
    ]);
    return { unit: c.unit, creditos: repo.elegivel ? repo.saldo : 0, extra: extra ? 1 : 0, presentes: presentes.length };
  }));
  return beneficiosParaAvisar(lista);
}

// Dados do aluno: cadastro, aulas e horários disponíveis para marcar
app.get("/api/portal/:key", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return res.status(403).json({ error: pode.motivo, leadPendente: pode.leadPendente || false });
  const t = todayISO();
  const tipo = tipoMensalista(client);
  const [bookings, slots, ativas, invoices, cobrancaEscala] = await Promise.all([
    prisma.booking.findMany({ where: { ...bookingWhere(client) }, orderBy: [{ date: "asc" }, { time: "asc" }] }),
    prisma.slot.findMany({ where: { date: { gte: t } }, orderBy: [{ date: "asc" }, { time: "asc" }] }),
    prisma.booking.findMany({ where: { status: { not: "cancelada" } } }),
    // Mensalidade cancelada não é dívida nem histórico útil para a aluna — fica de fora.
    prisma.invoice.findMany({
      where: { clientId: client.id, status: { not: "cancelado" } },
      orderBy: { competencia: "desc" },
    }),
    tipo === "escala" ? cobrancaDaEscala(client, t, prisma, 2) : null,
  ]);
  const occ = {}; ativas.forEach((b) => { occ[b.slotId] = (occ[b.slotId] || 0) + 1; });
  const available = slots
    .filter((s) => !semVaga(s, occ[s.id] || 0))
    // Feriado: a escola não abre, então o dia não é oferecido para marcar.
    .filter((s) => !feriadoNoDia(s.date, s.unit))
    // Restringe à unidade da aluna, se cadastrada — Inêz pode alterar pelo painel admin
    .filter((s) => !client.unit || s.unit === client.unit)
    .map((s) => ({ ...s, prof: s.prof || profFor(s.unit), occupancy: occ[s.id] || 0, free: (s.capacity || 1) - (occ[s.id] || 0) }));
  const makeup = await resumoReposicao(client);
  const ciclosEscala = cobrancaEscala ? resumoCiclosEscala(client, t, cobrancaEscala, bookings) : [];
  const extra = (await passeExtraDisponivel(client.id)) || (await passeExtraPendente(client.id));
  const presentes = await presentesDisponiveis(client.id, t);
  const fichas = await portalEnrollments(prisma, client.cpf);
  // Já é mensalista em outra unidade: a ficha daqui não é convidada a se matricular de novo
  const mensalistaEm = client.plan === "mensalista" ? null : mensalistaEmOutraFicha(fichas, client);
  const emOutraUnidade = await beneficiosEmOutrasFichas(client, fichas, t);
  const ofertas = await ofertasVaga.ofertasDaAluna(client.id, available.filter(slot => !bookings.some(b => b.slotId === slot.id && b.status !== "cancelada")));
  res.json({
    client: safeClient(client),
    // aceite dos Termos: sem ele, a tela pede a confirmação antes de abrir o portal
    termos: await aceiteAtual(prisma, client),
    // false: matrícula sem direito ao cartão de benefícios, ou cartão desligado pela escola
    cartaoBeneficios: await temCartao(prisma, client),
    // mensalidade vencida em aberto: a tela suspende os benefícios (inadimplencia.js)
    inadimplente: !(await mensalidadeEmDia(client.id)),
    bookings,
    available,
    ofertas,
    makeup,
    // com a conta do atraso: a aluna vê de onde vem o valor antes de pagar
    invoices: invoices.map(comEncargos),
    regras: {
      tipo,                                  // "fixo" | "escala" | null
      weeklyFreq: client.weeklyFreq,
      ciclosEscala,
    },
    // nome da unidade em que ela já é mensalista (outra ficha), ou null
    mensalistaEm,
    // [{ unit, creditos, extra, presentes }]: o que ela tem para marcar nas outras fichas
    emOutraUnidade,
    // Aula extra comprada: null, ou { status, valor, pixCode, ... }
    extra: extra ? resumoPasse(extra) : null,
    valorAulaExtra: SETTINGS.valorAvulsa,
    /* Aulas de presente da escola ainda por marcar. `ate` é a validade mais
       longa — o calendário não oferece data depois dela. (O motivo escrito
       pela escola fica no painel; a aluna vê só o presente.) */
    presentes: presentes.length
      ? { quantidade: presentes.length, ate: presentes[presentes.length - 1].expiresOn, validades: presentes.map((p) => p.expiresOn) }
      : null,
    // A tela de matrícula e a de mensalidade leem daqui. Faltavam os preços e a
    // duração da aula, então o portal exibia os valores chumbados do código em
    // vez dos que estão nas Configurações.
    meta: {
      units: SETTINGS.units,
      valorPadrao: SETTINGS.valorPadrao,
      pixKey: SETTINGS.pixKey,
      pixName: SETTINGS.pixName,
      vencimentoDia: client.billingDay || SETTINGS.vencimentoDia,
      valorPlano1x: SETTINGS.valorPlano1x,
      valorPlano2x: SETTINGS.valorPlano2x,
      // 3x/4x não são oferecidos no portal, mas a aluna já matriculada neles
      // pelo painel precisa ver o valor do plano dela ao montar a grade
      valorPlano3x: SETTINGS.valorPlano3x,
      valorPlano4x: SETTINGS.valorPlano4x,
      valorAvulsa: SETTINGS.valorAvulsa,
      duracaoAulaMin: SETTINGS.duracaoAulaMin,
      // taxa somada ao 1º pagamento da aluna nova (0 = desligada)
      taxaMatricula: SETTINGS.taxaMatricula,
      // regra do atraso, para a tela poder explicar de onde vem o acréscimo
      multaAtraso: MULTA_ATRASO_REAIS,
      jurosDia: JUROS_DIA_PERCENTUAL,
    },
  });
}));

/* Devolve um Pix pagável da mensalidade — reemitindo se o anterior expirou.
   Público como o resto do portal, mas só entrega cobrança de mensalidade que
   pertence à própria aluna e que ainda está em aberto. */
app.post("/api/portal/:key/invoice/:id/pix", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const id = Number(req.params.id);
  const inv = Number.isInteger(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
  // Mesma resposta para "não existe" e "é de outra pessoa": não confirma ids alheios.
  if (!inv || inv.clientId !== client.id) return res.status(404).json({ error: "Mensalidade não encontrada." });
  if (inv.status !== "pendente") return res.status(400).json({ error: "Esta mensalidade não está em aberto." });
  try {
    res.json(comEncargos(await pixPagavelDaMensalidade(inv)));
  } catch (e) {
    /* Mensalidade sem Pix por decisão da escola (o mês anterior teve baixa
       manual): a aluna não vê um erro técnico, vê o combinado dela. */
    if (e.codigo === "SEM_PIX") {
      return res.status(409).json({
        error: "Esta mensalidade está combinada direto com a escola — não há Pix para ela. Qualquer dúvida, chame a gente no WhatsApp. 💚",
        codigo: "SEM_PIX",
      });
    }
    // Pacote que passou do fim da campanha: o recado é para ela, com o que muda
    if (e.codigo === "PACOTE_EXPIRADO") return res.status(409).json({ error: e.message, codigo: e.codigo });
    // O portal é público: erro de configuração vira recado para procurar a Inêz,
    // sem expor qual credencial do banco está faltando.
    const publico = e.code === 400 || e.code === 404;
    if (!publico) console.warn(`[portal] falha ao reemitir Pix da invoice ${inv.id}: ${e.message}`);
    res.status(e.code && publico ? e.code : 503).json({
      error: publico ? e.message : "Não consegui gerar o Pix agora. Tente de novo em instantes ou chame a gente no WhatsApp. 💚",
    });
  }
}));

/* Comprar uma aula extra: devolve o Pix a pagar (ou avisa que já há uma paga
   esperando horário). O calendário só abre depois que o Sicredi confirmar. */
app.post("/api/portal/:key/extra/checkout", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  try {
    const { pass, jaPago } = await comprarAulaExtra(client);
    res.json({ ...resumoPasse(pass), jaPago });
  } catch (e) {
    const publico = e.code === 400 || e.code === 403 || e.code === 503;
    if (!publico) console.warn(`[extra] falha ao gerar Pix para ${client.name}: ${e.message}`);
    res.status(publico ? e.code : 503).json({
      error: publico ? e.message : "Não consegui gerar o Pix agora. Tente de novo em instantes ou chame a gente no WhatsApp. 💚",
    });
  }
}));

/* Consulta leve para a tela de espera. Além de ler o banco, pergunta ao Sicredi
   se a cobrança foi paga — o webhook é o caminho normal, mas se ele atrasar (ou
   o servidor estiver atrás de um túnel que caiu) a aluna não fica presa na tela. */
app.get("/api/portal/:key/extra/status", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  let pass = (await passeExtraDisponivel(client.id)) || (await passeExtraPendente(client.id));
  if (pass?.status === "pendente" && pass.txid) {
    try {
      if (await confirmarPagamentoPorTxid(pass.txid)) pass = await prisma.extraPass.findUnique({ where: { id: pass.id } });
    } catch (e) {
      console.warn(`[extra] consulta ao Sicredi falhou (passe ${pass.id}): ${e.message}`);
    }
  }
  res.json(pass ? resumoPasse(pass) : { status: "nenhum" });
}));

// Desistiu antes de pagar: cancela a cobrança pendente e limpa a tela.
app.post("/api/portal/:key/extra/cancelar", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pendente = await passeExtraPendente(client.id);
  if (pendente) {
    // Pago neste instante? Então não cancela: a aula é dela.
    const { count } = await prisma.extraPass.updateMany({ where: { id: pendente.id, status: "pendente" }, data: { status: "cancelado" } });
    if (count) await fecharCobrancas([pendente.txid], "aula extra cancelada pela aluna");
  }
  res.json({ ok: true });
}));

/* Consulta e confirma (se de fato pago no Sicredi) a reserva de aula de uma aluna.
   Nunca dá baixa manual: pergunta ao Sicredi se o Pix foi pago. */
app.post("/api/portal/:key/booking/:id/check-pay", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const id = Number(req.params.id);
  const booking = Number.isInteger(id) ? await prisma.booking.findUnique({ where: { id } }) : null;
  if (!ownsPortalBooking(client, booking)) {
    return res.status(404).json({ error: "Marcação não encontrada." });
  }
  if (booking.paid) return res.json({ ok: true, pago: true, booking });

  const txid = booking.txid || txidBooking(booking.id);
  if (!sicrediConfigured() || !txid) {
    return res.status(400).json({
      ok: false,
      pago: false,
      error: "A confirmação automática via Pix não está disponível para esta reserva. Envie o comprovante no WhatsApp da escola. 💚",
    });
  }

  let confirmado = false;
  try {
    confirmado = await confirmarPagamentoPorTxid(txid);
  } catch (e) {
    console.warn(`[portal check-pay] consulta ao Sicredi falhou para booking ${id}: ${e.message}`);
  }

  if (!confirmado) {
    return res.status(400).json({
      ok: false,
      pago: false,
      error: "Pagamento Pix ainda não identificado pelo banco. Se você acabou de pagar, aguarde alguns instantes e tente novamente. 💚",
    });
  }

  const updated = await prisma.booking.findUnique({ where: { id } });
  return res.json({ ok: true, pago: true, booking: updated });
}));

/* Consulta e confirma (se de fato pago no Sicredi) a mensalidade de uma aluna.
   Nunca dá baixa manual: pergunta ao Sicredi se o Pix foi pago. */
app.post("/api/portal/:key/invoice/:id/check-pay", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const id = Number(req.params.id);
  const inv = Number.isInteger(id) ? await prisma.invoice.findUnique({ where: { id } }) : null;
  if (!inv || inv.clientId !== client.id) {
    return res.status(404).json({ error: "Mensalidade não encontrada." });
  }
  if (inv.status === "pago") return res.json({ ok: true, pago: true, invoice: comEncargos(inv) });

  if (!inv.txid) {
    return res.status(400).json({
      ok: false,
      pago: false,
      error: "Esta mensalidade não possui código Pix emitido. Gere o Pix antes de verificar. 💚",
    });
  }

  if (!sicrediConfigured()) {
    return res.status(400).json({
      ok: false,
      pago: false,
      error: "A confirmação automática via Pix não está disponível no momento. Envie o comprovante no WhatsApp da escola. 💚",
    });
  }

  let confirmado = false;
  try {
    confirmado = await confirmarPagamentoPorTxid(inv.txid);
  } catch (e) {
    console.warn(`[portal check-pay] consulta ao Sicredi falhou para invoice ${id}: ${e.message}`);
  }

  if (!confirmado) {
    return res.status(400).json({
      ok: false,
      pago: false,
      error: "Pagamento Pix ainda não identificado pelo banco. Se você acabou de pagar, aguarde alguns instantes e tente novamente. 💚",
    });
  }

  const updated = await prisma.invoice.findUnique({ where: { id } });
  return res.json({ ok: true, pago: true, invoice: comEncargos(updated) });
}));

// O que a tela precisa saber do passe (sem expor o resto da linha)
const resumoPasse = (p) => ({
  id: p.id,
  status: p.status,           // pendente | pago | usado | cancelado
  valor: p.amountCents / 100,
  pixCode: p.status === "pendente" ? p.pixCode : null,
  paidAt: p.paidAt || null,
  // aula de presente de uma campanha: a tela não fala em "paga" nem mostra preço
  presente: !!p.voucherUsoId,
});

// Converter em mensalista pelo portal (usado no tablet da sala)
app.post("/api/portal/:key/enroll", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return res.status(403).json({ error: pode.motivo });
  /* Quem ainda não pagou matrícula (a aluna da avulsa entrando no plano) paga
     o VALOR CHEIO antes: abre a reserva de matrícula com o Pix de taxa + 1ª
     mensalidade (ver abrirReservaDeMatricula). Só quem já pagou a 1ª
     mensalidade (conversão que falhou, ou "definir a grade depois") monta a
     grade direto. */
  const jaPagou = client.matriculaStatus === "paga" || client.matriculaStatus === "convertida" ||
    (client.plan === "mensalista" && !!client.weeklyFreq);
  /* Mensalista em outra unidade, entrando pela ficha avulsa desta: pagaria taxa
     e 1ª mensalidade de novo. Pelo portal não — se ela quer mesmo o plano nas
     duas unidades, a escola faz pelo painel. */
  if (!jaPagou) {
    const outra = mensalistaEmOutraFicha(await portalEnrollments(prisma, client.cpf), client);
    if (outra) return res.status(409).json({
      error: `Você já é mensalista em ${outra}. Para usar seus créditos e sua grade, entre no portal escolhendo ${outra}. Quer fazer o plano também nesta unidade? Chame a gente no WhatsApp. 💚`,
      codigo: "MENSALISTA_EM_OUTRA_UNIDADE",
    });
  }
  try {
    res.json(jaPagou
      ? await converterEmMensalista(client, { ...(req.body || {}), exigirGrade: true, novata: true })
      : { cobranca: await abrirReservaDeMatricula(client, { weeklyFreq: req.body?.weeklyFreq, mensalistaTipo: "fixo", slotIds: req.body?.slotIds }) });
  }
  catch (e) { res.status(e.code || 500).json({ error: e.message }); }
}));

// Marcar aula. { reposicao: true } consome crédito; { extra: true } é aula
// avulsa paga (não mexe no saldo de reposição — são coisas separadas).
async function marcarAulaRegularPortal(client, slotId, db = prisma) {
  await exigirEmDia(client.id, db);
  const slot = await db.slot.findUnique({ where: { id: Number(slotId) } });
  if (!slot) throw Object.assign(new Error("Horário não encontrado."), { code: 404 });
  const dup = await db.booking.findFirst({ where: { slotId: slot.id, ...bookingWhere(client), status: { not: "cancelada" } } });
  if (dup) throw Object.assign(new Error("Você já tem essa aula marcada."), { code: 400 });
  if (turmaFechada(slot)) throw Object.assign(new Error(TURMA_FECHADA), { code: 409 });
  if ((await occupancy(slot.id, db)) >= (slot.capacity || 1))
    throw Object.assign(new Error("Turma lotada."), { code: 400 });
  await exigirRegras(client, slot, { db });

  const { cobrarPix, ...dados } = dadosMarcacaoPortal(client, SETTINGS);
  return db.booking.create({
    data: {
      clientId: client.id, clientName: client.name, phone: client.phone || "", unit: slot.unit, date: slot.date, time: slot.time, prof: slot.prof || profFor(slot.unit),
      slotId: slot.id,
      ...dados,
    },
  });
}

/* A aula paga marcada no portal já sai com o QR: a aluna toca em "Pagar
   reserva" e o Pix está lá. Se o Sicredi falhar, a reserva fica mesmo assim —
   a tela mostra a chave Pix e o WhatsApp, como antes. */
async function comPixDaReserva(booking, client) {
  if (booking.status !== "aguardando" || booking.paid || !(Number(booking.value) > 0)) return booking;
  try {
    const { txid, pixCode } = await emitirPixDaReserva(booking, { name: client.name });
    return { ...booking, txid, pixCode };
  } catch (e) {
    console.warn(`[portal] Pix da reserva ${booking.id} (${client.name}) não saiu: ${e.message}`);
    return booking;
  }
}

app.post("/api/portal/:key/book", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) return res.status(403).json({ error: pode.motivo });
  if (req.body.reposicao) {
    try {
      return res.json(await marcarReposicao(client, req.body.slotId));
    } catch (e) {
      if (!Number.isInteger(e.code)) throw e;
      return res.status(e.code).json({ error: e.message, codigo: e.codigo });
    }
  }
  if (req.body.extra) {
    try {
      // Pelo portal a aula extra exige o passe pago — quem marca de cortesia é a Inêz.
      return res.json(await marcarAulaExtra(client, req.body.slotId, { passe: true }));
    } catch (e) {
      if (!Number.isInteger(e.code)) throw e;
      return res.status(e.code || 500).json({ error: e.message });
    }
  }
  if (req.body.presente) {
    const { reservaAnteriorId = null } = req.body;
    if (reservaAnteriorId !== null && (!Number.isSafeInteger(reservaAnteriorId) || reservaAnteriorId <= 0))
      return res.status(400).json({ error: "Confirmação inválida. Confira a agenda e tente novamente." });
    try {
      return res.json(await marcarAulaPresente(client, req.body.slotId, { peloPortal: true, reservaAnteriorId }));
    } catch (e) {
      if (!Number.isInteger(e.code)) throw e;
      return res.status(e.code).json({ error: e.message, codigo: e.codigo, reservaAnteriorId: e.reservaAnteriorId });
    }
  }
  if (client.plan === "mensalista" && client.mensalistaTipo !== "escala")
    return res.status(403).json({
      error: "Sua grade regular já é reservada automaticamente por 12 meses. Para alterar uma data, cancele aquela aula e use a reposição individual. 💚",
    });
  try {
    // A leitura da quitação e do saldo e a reserva usam a mesma transação.
    const booking = tipoMensalista(client) === "escala"
      ? await prisma.$transaction(db => marcarAulaRegularPortal(client, req.body.slotId, db), { isolationLevel: "Serializable" })
      : await marcarAulaRegularPortal(client, req.body.slotId);
    return res.json(await comPixDaReserva(booking, client));
  } catch (e) {
    if (e.code === "P2034")
      return res.status(409).json({ error: "A agenda foi atualizada. Confira os horários e tente novamente." });
    if (!Number.isInteger(e.code)) throw e;
    return res.status(e.code).json({ error: e.message, codigo: e.codigo });
  }
}));

/* Libera a vaga da aula e, se couber, gera o crédito de reposição.

   Aula de reposição liberada NÃO gera crédito novo nem devolve o antigo: não se
   repõe a reposição. O crédito já foi gasto e se encerra ali.
   `devolverRepo` é a exceção do painel: quando a Inêz desfaz a marcação (excluir
   a aula, cancelar uma turma), a aluna não pode pagar por isso.

   Quando não sai crédito, o motivo fica gravado na aula (creditoMotivo): o aviso
   da hora some da tela, e a aluna que volta dias depois precisa ver ali por que
   aquela aula não virou reposição (Vitor, 28/10/2026 — caso da Pitya). */
async function liberarAula(client, b, extra = {}, opts = {}) {
  // Na escala, a aula que a aluna libera continua contando no pacote. Quando
  // a escola desmarca em lote, só conta se gerar crédito.
  const liberacao = await prisma.booking.updateMany({
    where: { id: b.id, status: { not: "cancelada" } },
    data: { status: "cancelada", liberada: !opts.devolverRepo, ...extra },
  });
  if (!liberacao.count) return { credito: false, devolvido: false, motivo: "Esta aula já foi liberada." };
  const r = await liberarAulaERegras(client, b, opts);
  if (!r.credito && !r.devolvido && r.motivo)
    await prisma.booking.update({ where: { id: b.id }, data: { creditoMotivo: r.motivo.slice(0, 300) } });
  // Fica na linha do tempo da ficha com o resultado, venha do portal, do painel ou do WhatsApp.
  const motivoDela = extra.absenceReason && !/^Aula desmarcada em lote/.test(extra.absenceReason) ? `Motivo dela: "${extra.absenceReason}"` : null;
  const resultado = r.credito
    ? `Gerou 1 crédito de reposição, válido até ${fmtDiaBR(fimDoMesSeguinte(b.date.slice(0, 7)))}/${b.date.slice(2, 4)}`
    : r.devolvido ? r.motivo
    : r.motivo ? `Não gerou crédito: ${r.motivo}` : "Não gerou crédito de reposição";
  await eventosAluna.registrar(client.id, {
    tipo: "liberar", ok: true,
    titulo: opts.devolverRepo ? `Aula de ${fmtDiaBR(b.date)} · ${hhmm(b.time)} desmarcada pela escola` : `Aula de ${fmtDiaBR(b.date)} · ${hhmm(b.time)} liberada`,
    motivo: [motivoDela, resultado].filter(Boolean).join(" · "),
    bookingId: b.id, refDate: b.date, refTime: b.time,
  });
  return r;
}

/* O que liberar esta aula AGORA vai dar, sem mexer em nada — a prévia que o
   portal mostra antes de a aluna confirmar. Segue os mesmos ramos de
   liberarAulaERegras, com o texto no futuro. `aviso` vazio = nada a dizer
   (aluna avulsa, que não tem reposição). */
async function previaLiberacao(client, b) {
  if (b.paymentMethod === "Reposição")
    return { credito: false, aviso: "Esta é a sua aula de reposição — se você liberar, o crédito se encerra. Não é possível repor a reposição." };
  if (b.paymentMethod === "Avulsa")
    return { credito: false, aviso: "Esta é uma aula extra — se você liberar, o valor pago não é devolvido." };
  if (b.paymentMethod === PGTO_PRESENTE)
    return { credito: false, aviso: "Esta é a sua aula de presente 🎁 — se você liberar, ela não é remarcada." };
  const sem = await semCreditoAgora(client, b);
  // Escala: a aula liberada não volta para o pacote do ciclo (ver aulasDoPacote).
  const pacote = tipoMensalista(client) === "escala" && b.paymentMethod === PGTO_PLANO
    ? " Ela continua contando nas aulas do seu plano neste ciclo."
    : "";
  if (!sem.codigo) return { credito: true, aviso: `Liberando agora, esta aula vira 1 crédito de reposição. 💚${pacote}` };
  if (sem.codigo === "plano") return { credito: false, aviso: "" };
  if (sem.codigo === "atraso")
    return { credito: false, aviso: `Sua mensalidade está em atraso: esta aula não vai gerar crédito de reposição, nem depois do pagamento.${pacote}` };
  return { credito: false, aviso: `Esta aula não vai gerar crédito de reposição. ${sem.motivo}${pacote}` };
}

async function liberarAulaERegras(client, b, { devolverRepo = false } = {}) {
  await fecharPixDasReservas([b], "aula liberada"); // só age se ainda havia Pix em aberto
  if (b.paymentMethod === "Reposição") {
    if (devolverRepo) {
      const devolvido = await devolverCredito(b.id);
      return { credito: false, devolvido: !!devolvido, motivo: devolvido ? "Crédito de reposição devolvido para você." : "" };
    }
    return {
      credito: false,
      devolvido: false,
      motivo: "Esta era a sua aula de reposição — liberando, o crédito se encerra. Não é possível repor a reposição.",
    };
  }
  if (b.paymentMethod === "Avulsa") {
    // Aula extra é compra: liberar a vaga não devolve o valor nem gera crédito.
    return { credito: false, devolvido: false, motivo: "Esta era uma aula extra — o valor pago não é devolvido." };
  }
  if (b.paymentMethod === PGTO_PRESENTE) {
    /* Regra 4 do presente: desistiu ou não pode ir, o presente se encerra — não
       há remarcação nem crédito. Só a escola desfazendo (devolverRepo) devolve. */
    if (devolverRepo) {
      const devolvido = await devolverPresente(b.id);
      return { credito: false, devolvido: !!devolvido, motivo: devolvido ? "A aula de presente voltou para a aluna." : "" };
    }
    return { credito: false, devolvido: false, motivo: "Esta era a sua aula de presente — ela se encerra aqui e não é remarcada." };
  }
  /* A vaga já foi liberada. Se a concessão do crédito falhar,
     a liberação não pode falhar junto: quem avisou que não vem não fica presa na
     turma por causa de um erro na regra de reposição. O erro vai para o log e a
     tela diz o que aconteceu. (Foi o que quebrou em 29/08/2026: horário fora do
     formato estourando MakeupCredit.originTime, VARCHAR(5).) */
  try {
    const { credito, motivo } = await concederCredito(client, b);
    if (credito && devolverRepo) await prisma.booking.update({ where: { id: b.id }, data: { liberada: true } });
    return { credito: !!credito, devolvido: false, motivo };
  } catch (e) {
    console.error(`[reposição] vaga de ${client.name} liberada, mas o crédito falhou: ${e.message}`);
    return {
      credito: false,
      devolvido: false,
      motivo: "A vaga foi liberada, mas não consegui registrar o crédito de reposição. Confira com a escola.",
    };
  }
}

// Cancelar aula (libera a vaga)
app.post("/api/portal/:key/cancel/:bookingId", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const b = await prisma.booking.findUnique({ where: { id: Number(req.params.bookingId) } });
  if (!ownsPortalBooking(client, b)) return res.status(404).json({ error: "Aula não encontrada." });
  const r = await liberarAula(client, b);
  res.json({ ok: true, ...r });
}));

// Prévia do cancelamento / "não poderei ir": se a aula vai virar crédito. Não grava nada.
app.get("/api/portal/:key/liberar-previa/:bookingId", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const b = await prisma.booking.findUnique({ where: { id: Number(req.params.bookingId) } });
  if (!ownsPortalBooking(client, b)) return res.status(404).json({ error: "Aula não encontrada." });
  res.json(await previaLiberacao(client, b));
}));

// "Não poderei ir" — registra o aviso/motivo e libera a vaga
app.post("/api/portal/:key/absence/:bookingId", wrap(async (req, res) => {
  const client = req.portalClient;
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const b = await prisma.booking.findUnique({ where: { id: Number(req.params.bookingId) } });
  if (!ownsPortalBooking(client, b)) return res.status(404).json({ error: "Aula não encontrada." });
  // Sempre grava um motivo: sem texto, fica o registro de que ela avisou —
  // é isso que diferencia "avisou que não vem" de "cancelou" na tela dela.
  const reason = String(req.body.reason || "").trim().slice(0, 500) || "Avisou que não poderá ir";
  const r = await liberarAula(client, b, { absenceReason: reason });
  res.json({ ok: true, ...r });
}));

/* ===================== MATRÍCULA E CONVERSÃO =====================
   Fluxo combinado com a Inêz (revisto em 28/08/2026 — a taxa de matrícula
   deixou de existir e o valor dela está diluído na mensalidade):
   - Para agendar a PRIMEIRA aula, a aluna escolhe o plano e paga a 1ª
     MENSALIDADE cheia. É esse pagamento que garante a vaga.
   - Pagou → está matriculada (status "convertida"), o mês corrente já sai
     quitado e a próxima mensalidade cai no mês seguinte, no mesmo dia.
   - Fez e não gostou → a mensalidade é devolvida por inteiro (status
     "devolvida") e a matrícula é desfeita. */

/* Cria a grade regular da aluna por 12 meses. Cada horário escolhido vira um
   padrão semanal independente. Feriado fechado é pulado e não gera Booking;
   reposição, cancelamento e extra continuam fora desta série. */
async function criarGradeInicial12Meses(client, slotsBase) {
  if (!podeReplicarMensalista(client)) {
    console.warn(`[grade] ${client?.name} é mensalista de escala ou não-mensalista — grade recorrente não se aplica.`);
    return { criadas: [], slotsCriados: [], feriados: [], pulos: [], total: 0 };
  }
  const criadas = [], slotsCriados = [], feriados = [], pulos = [];
  for (const base of slotsBase) {
    let slotSeriesId = base.seriesId;
    if (!slotSeriesId) {
      slotSeriesId = crypto.randomUUID();
      await prisma.slot.update({ where: { id: base.id }, data: { seriesId: slotSeriesId } });
    }
    const bookingSeriesId = crypto.randomUUID();
    const fim = addMonthsISO(base.date, 12); // exclusivo: exatamente 12 meses
    for (let date = base.date; date < fim; date = addDays(date, 7)) {
      const nomeFeriado = feriadoNoDia(date, base.unit);
      if (nomeFeriado) {
        feriados.push({ date, unit: base.unit, nome: nomeFeriado });
        continue;
      }
      const doDia = await prisma.slot.findMany({ where: { date, unit: base.unit } });
      let alvo = doDia.find((s) => hhmm(s.time) === hhmm(base.time));
      if (!alvo) {
        const choque = doDia.find((s) => haChoque(hhmm(s.time), hhmm(base.time)));
        if (choque) {
          pulos.push({ date, unit: base.unit, motivo: `conflito com ${hhmm(choque.time)}` });
          continue;
        }
        alvo = await prisma.slot.create({
          data: {
            date,
            time: hhmm(base.time),
            unit: base.unit,
            prof: base.prof || null,
            capacity: base.capacity || SETTINGS.capacidadePadrao,
            seriesId: slotSeriesId,
          },
        });
        slotsCriados.push(alvo);
      }
      const sit = await situacaoNaTurma(alvo.id, client);
      if (sit?.tipo === "ativa") continue;
      /* Remontar a grade (troca de plano, novo horário) não pode ressuscitar as
         datas que a aluna já tinha liberado nesta mesma turma. */
      if (sit?.tipo === "liberada") {
        pulos.push({ date, unit: base.unit, motivo: sit.motivo });
        continue;
      }
      if (turmaFechada(alvo)) {
        pulos.push({ date, unit: base.unit, motivo: "turma fechada pela escola" });
        continue;
      }
      if ((await occupancy(alvo.id)) >= (alvo.capacity || 1)) {
        pulos.push({ date, unit: base.unit, motivo: "turma lotada" });
        continue;
      }
      criadas.push(await prisma.booking.create({
        data: {
          clientId: client.id,
          clientName: client.name,
          phone: client.phone || "",
          unit: alvo.unit,
          date: alvo.date,
          time: alvo.time,
          prof: alvo.prof || profFor(alvo.unit),
          slotId: alvo.id,
          seriesId: bookingSeriesId,
          status: "confirmada",
          value: 0,
          paid: false,
          paymentMethod: PGTO_PLANO,
        },
      }));
    }
  }
  return {
    booking: criadas[0] || null,
    bookings: criadas,
    total: criadas.length,
    slotsCriados: slotsCriados.length,
    feriados,
    pulos,
    meses: 12,
  };
}

/* A grade da fixa não acaba mais: uma vez por dia, a rodada empurra cada
   horário vivo para manter 12 meses à frente, com as mesmas regras da grade
   inicial. Ver gradeContinua.js. */
const gradeContinua = criarGradeContinua({
  prisma, todayISO, addDays, addMonthsISO, hhmm, haChoque, feriadoNoDia, situacaoNaTurma,
  turmaFechada, occupancy, profFor, bookingWhere, podeReplicarMensalista, PGTO_PLANO,
  capacidadePadrao: () => SETTINGS.capacidadePadrao,
  uuid: () => crypto.randomUUID(),
});
let ultimoDiaGradeContinua = null;
let estendendoGrades = false;
async function rodadaGradeContinua() {
  const hoje = todayISO();
  if (estendendoGrades || ultimoDiaGradeContinua === hoje) return;
  estendendoGrades = true;
  try {
    await withAuditContext(
      { actor: "Grade contínua (automática)", source: "sistema" },
      () => gradeContinua.estenderGrades({ hoje }),
    );
    ultimoDiaGradeContinua = hoje;
  } catch (e) {
    console.warn("[grade contínua]", e.message); // falhou: a próxima hora tenta de novo
  } finally {
    estendendoGrades = false;
  }
}
setInterval(rodadaGradeContinua, 60 * 60 * 1000);
setTimeout(rodadaGradeContinua, 90_000);

// Converte a aluna em mensalista: define o plano, registra/gera as mensalidades
// e, quando ela escolhe a grade, replica os padrões por 12 meses. Lança { code }.
// `mensalidadePaga` chega quando o pagamento da matrícula JÁ é a mensalidade
// do mês corrente — é o caminho da tela pública da aluna nova.
// `novata` = aluna nova entrando pelo painel (atendimento) ou pelo portal da
// sala, sem reserva de matrícula: grava matriculaPainelAt, que é o que a faz
// contar como matrícula no relatório de Vendas.
// `retorno` = ex-aluna voltando pelo autoatendimento (volta.js): a ficha ainda
// diz "mensalista" do plano antigo, mas o plano que vale é o da volta.
async function converterEmMensalista(client, { weeklyFreq, slotId, slotIds, billingDay, mensalistaTipo, mensalidadePaga, exigirGrade = false, monthlyValue, novata = false, retorno = false }) {
  const jaMensalista = !retorno && client.plan === "mensalista" && !!client.weeklyFreq;
  const freq = freqDoPlano(jaMensalista ? client.weeklyFreq : weeklyFreq);
  const tipo = mensalistaTipo === "escala" ? "escala" : "fixo";
  const tipoEfetivo = jaMensalista ? (client.mensalistaTipo === "escala" ? "escala" : "fixo") : tipo;
  const erroEscala = erroEscalaSoAte2x(freq, tipoEfetivo);
  if (erroEscala) throw erroEscala;
  const jaTemGrade = jaMensalista ? await prisma.booking.count({
    where: { ...bookingWhere(client), date: { gte: todayISO() }, status: { not: "cancelada" }, paymentMethod: PGTO_PLANO },
  }) > 0 : false;
  if (jaMensalista && jaTemGrade) {
    throw Object.assign(new Error("Esta aluna já é mensalista. Para alterar o plano dela, use a troca de plano."), { code: 409 });
  }

  const ids = Array.isArray(slotIds) && slotIds.length
    ? slotIds.map(Number).filter(Boolean)
    : slotId ? [Number(slotId)] : [];

  // Se for fixo e não passou horários suficientes, tenta reaproveitar marcações futuras já existentes dela
  // APENAS se for aluna nova na 1ª aula e a aula for futura (não tenta replicar aulas passadas de alunas antigas)
  if (tipoEfetivo === "fixo" && ids.length < freq && client.firstClass) {
    const bookings = await prisma.booking.findMany({
      where: { ...bookingWhere(client), status: { not: "cancelada" }, date: { gte: todayISO() } },
      orderBy: { date: "asc" },
      take: freq,
    });
    for (const b of bookings) {
      if (b.slotId && !ids.includes(b.slotId)) ids.push(b.slotId);
    }
  }

  if (tipoEfetivo === "escala" && ids.length)
    throw Object.assign(new Error("Mensalista de escala não pode receber horários replicados. Marque cada aula individualmente."), { code: 400 });
  if (tipoEfetivo === "fixo" && exigirGrade && ids.length !== freq)
    throw Object.assign(new Error(`Escolha ${freq} horário${freq > 1 ? "s" : ""} semanal${freq > 1 ? "is" : ""} para montar a grade de 12 meses.`), { code: 400 });
  const slotsBase = ids.length ? await prisma.slot.findMany({ where: { id: { in: ids } } }) : [];
  if (slotsBase.length !== ids.length) throw Object.assign(new Error("Um dos horários escolhidos não existe mais."), { code: 404 });
  const padroes = new Set(slotsBase.map((s) => `${s.unit}|${new Date(s.date + "T00:00Z").getUTCDay()}|${hhmm(s.time)}`));
  if (padroes.size !== slotsBase.length)
    throw Object.assign(new Error("Escolha dias ou horários semanais diferentes para a grade."), { code: 400 });
  /* Dois horários no MESMO dia da semana que se sobrepõem (09:00 e 10:00, com
     aula de 2h) viram 12 meses de aulas encavaladas. Com 3x e 4x (23/09/2026)
     escolher dois no mesmo dia ficou comum — manhã e tarde vale, sobreposto não. */
  const diaDaSemana = (s) => new Date(s.date + "T00:00Z").getUTCDay();
  for (let i = 0; i < slotsBase.length; i++) {
    for (let j = i + 1; j < slotsBase.length; j++) {
      const a = slotsBase[i], b = slotsBase[j];
      if (a.unit === b.unit && diaDaSemana(a) === diaDaSemana(b) && haChoque(hhmm(a.time), hhmm(b.time)))
        throw Object.assign(new Error(`Os horários ${hhmm(a.time)} e ${hhmm(b.time)} caem no mesmo dia da semana e se sobrepõem. Escolha horários que não se cruzem.`), { code: 400 });
    }
  }
  for (const slot of slotsBase) {
    if (slot.date < todayISO()) throw Object.assign(new Error("Escolha somente aulas futuras."), { code: 400 });
    /* Já pagou: o dia pode ter virado feriado ou recesso entre a reserva e o
       Pix. A grade pula só esse dia; recusar aqui deixava a aluna paga e sem
       plano. A equipe é avisada em avisarAulaEmDiaFechado. */
    if (!mensalidadePaga && feriadoNoDia(slot.date, slot.unit)) throw Object.assign(new Error(recusaFeriado(feriadoNoDia(slot.date, slot.unit), slot.date)), { code: 409 });
    if (turmaFechada(slot)) throw Object.assign(new Error(`A turma de ${fmtDiaBR(slot.date)} às ${hhmm(slot.time)} foi fechada pela escola. Escolha outro horário.`), { code: 409 });
    if ((await occupancy(slot.id)) >= (slot.capacity || 1)) {
      const sit = await situacaoNaTurma(slot.id, client);
      if (sit?.tipo !== "ativa") {
        throw Object.assign(new Error(`A turma de ${slot.date} às ${slot.time} acabou de lotar.`), { code: 409 });
      }
    }
  }
  const grade = tipoEfetivo === "fixo" && slotsBase.length
    ? await criarGradeInicial12Meses({ ...client, plan: "mensalista", mensalistaTipo: tipoEfetivo }, slotsBase)
    : {
        booking: null, bookings: [], total: 0, slotsCriados: 0, feriados: [], pulos: [], meses: 0, individual: tipoEfetivo === "escala",
      };
  const booking = grade.booking;

  /* Dia do vencimento: o dia em que ela se matriculou vira o dia dela, todo mês.
     Quem se matricula dia 19 paga todo dia 19. Se a Inêz já tiver definido um
     dia no cadastro, esse manda — é a exceção prevista ("a não ser que a aluna
     peça para trocar"). Dias 29/30/31 caem para 28, que existe em todo mês. */
  const dia = billingDay != null
    ? Math.min(28, Math.max(1, parseInt(billingDay, 10) || 1))
    : client.billingDay || diaDoMes(todayISO());

  // A 1ª mensalidade paga vira matrícula; quem não pagou entra como isenta.
  const virouMatricula = client.matriculaStatus === "paga" || client.matriculaStatus === "convertida";
  /* Quem já pagou a reserva de matrícula (site/WhatsApp) já é contada por ela
     no relatório de Vendas — marcar aqui de novo contaria duas vezes. */
  const matriculaPeloPainel = novata && !jaMensalista && !virouMatricula && !client.matriculaPainelAt;
  const atualizado = await prisma.client.update({
    where: { id: client.id },
    data: {
      plan: "mensalista",
      status: "ativo",
      weeklyFreq: freq,
      mensalistaTipo: tipoEfetivo,
      firstClass: false, // deixou de ser aluna nova
      monthlyValue: monthlyValue !== undefined
        ? (monthlyValue === "" || monthlyValue == null ? null : Number(monthlyValue))
        : client.monthlyValue,
      billingDay: dia,
      ...(virouMatricula ? { matriculaStatus: "convertida" } : {}),
      ...(matriculaPeloPainel ? { matriculaPainelAt: todayISO() } : {}),
    },
  });

  /* O mês da matrícula JÁ ESTÁ PAGO quando ela pagou pela tela de matrícula:
     aquele Pix era a mensalidade do mês corrente, não uma taxa de entrada. Fica
     registrado aqui como mensalidade quitada para o dinheiro aparecer no
     financeiro (Recebimentos e Mensalistas) em vez de sumir dentro da reserva. */
  let mensalidadeDoMes = null;
  if (mensalidadePaga && (Number(mensalidadePaga.valor) > 0 || mensalidadePaga.registrarZerada)) {
    const compAtualStr = competenciaAtual();
    const jaExiste = await prisma.invoice.findFirst({
      where: { clientId: atualizado.id, competencia: compAtualStr },
    });
    /* Ex-aluna que volta no mesmo mês em que foi inativada: a mensalidade do
       mês foi cancelada na inativação (encerrarAluna). É ELA que o Pix da volta
       paga — deixá-la cancelada sumiria com o dinheiro do Financeiro. */
    if (retorno && jaExiste?.status === "cancelado") {
      mensalidadeDoMes = await prisma.invoice.update({
        where: { id: jaExiste.id },
        data: {
          amountCents: Math.round(Number(mensalidadePaga.valor) * 100),
          dueDate: mensalidadePaga.pagoEm, status: "pago", paidAt: mensalidadePaga.pagoEm,
          pixCode: null, pixExpiresOn: null, encargosAte: null, baixaManual: false, semPix: false,
        },
      });
    } else mensalidadeDoMes = jaExiste || await prisma.invoice.create({
      data: {
        clientId: atualizado.id,
        competencia: compAtualStr,
        amountCents: Math.round(Number(mensalidadePaga.valor) * 100),
        // vence e é paga no mesmo dia: ela pagou à vista para se matricular
        dueDate: mensalidadePaga.pagoEm,
        status: "pago",
        paidAt: mensalidadePaga.pagoEm,
        descricao: mensalidadePaga.descricao || null,
        /* Guarda o txid da cobrança que ela pagou (o da RESERVA, formato FQCB).
           É só rastreabilidade: nasce paga, então nem a reemissão nem o webhook
           mexem nela — confirmarPagamentoPorTxid ignora invoice já paga. */
        txid: mensalidadePaga.txid || null,
      },
    });
  }

  /* Próxima mensalidade: cai no MÊS SEGUINTE ao da matrícula, no mesmo dia.
     Matriculou em 19/08 → a próxima vence 19/09, e daí todo dia 19. */
  let invoice = null;
  const proximaComp = somarComp(competenciaAtual(), 1);
  /* Ex-aluna: mensalidade de mês FUTURO que já tinha nascido quando ela saiu
     foi cancelada na inativação. gerarMensalidade reaproveita a que existe —
     cancelada, ela nunca mais seria cobrada. Reabre no plano e no dia novos,
     sem QR (o antigo foi fechado no banco; o portal emite uma via nova). As de
     meses passados ficam canceladas: a volta não cobra o que ficou para trás. */
  if (retorno) {
    const futuras = await prisma.invoice.findMany({
      where: { clientId: atualizado.id, status: "cancelado", competencia: { gt: competenciaAtual() } },
    });
    for (const inv of futuras) {
      const valor = await valorDaCompetencia(atualizado, inv.competencia);
      await prisma.invoice.update({
        where: { id: inv.id },
        data: {
          status: "pendente", amountCents: Math.round(Number(valor || 0) * 100), dueDate: vencimentoDe(atualizado, inv.competencia),
          pixCode: null, pixExpiresOn: null, encargosAte: null, baixaManual: false, semPix: false,
          avisoAVencerAt: null, avisoAtrasoAt: null, avisoAtraso2At: null,
        },
      });
      console.log(`[volta] ${atualizado.name}: mensalidade ${inv.competencia} reaberta (tinha sido cancelada na inativação).`);
    }
  }
  try { invoice = await gerarMensalidade(atualizado.id, proximaComp); }
  catch (e) { console.warn(`[conversao] ${atualizado.name}: ${e.message}`); }
  setImmediate(dispararConvites); // veio por convite? quem convidou já ganha o desconto

  return {
    client: safeClient(atualizado),
    booking,
    grade,
    invoice,
    // mensalidade do mês corrente, já quitada no ato da matrícula (ou null)
    mensalidadeDoMes,
    valorMensal: mensalidadeValorDe(atualizado),
    // a tela precisa dizer à aluna quando cai a PRÓXIMA cobrança
    primeiroVencimento: invoice?.dueDate || null,
  };
}

/* ---------- MATRÍCULA COM COBRANÇA: tablet da sala e painel ----------

   AVULSA → PLANO é VALOR CHEIO: taxa de matrícula + 1ª mensalidade, e os
   R$ 40 da avulsa não abatem nada (Vitor, 08/10/2026: "fez a aula avulsa hoje
   e gostou, depois da aula já vai fechar a mensalidade… paga o valor cheio").
   Vale também para a aluna nova que a Inêz matricula no atendimento.

   Antes, o tablet e o painel viravam a aluna mensalista NA HORA: sem taxa, sem
   o mês corrente (a 1ª cobrança caía no mês seguinte). Agora as duas portas
   fazem o mesmo que o site: abrem a RESERVA DE MATRÍCULA (marca "1ª
   mensalidade", valor = mensalidade + taxa) nos horários escolhidos — o 1º
   horário leva o valor, os demais da semana vão com R$ 0, como no site. Quando
   ela é paga — Pix (webhook ou consulta) ou baixa da Inêz em
   /api/bookings/:id/pay — registrarMatriculaPaga faz o resto: mensalista, mês
   corrente quitado, grade de 12 meses e a próxima mensalidade no mês seguinte.
   O relatório de Vendas conta matrícula + taxa pela própria reserva.

   SEM o prazo de 10 minutos (holdUntil null): a rodada das reservas seguradas
   é a do WhatsApp — ao expirar ela manda mensagem e devolve a ficha a lead.
   Aqui quem decide é a escola; a reserva não paga aparece no alerta "1ª
   mensalidade pendente" do painel, e refazer a matrícula solta a anterior. */
async function abrirReservaDeMatricula(client, { weeklyFreq, mensalistaTipo, slotIds, gerarPix = true }) {
  if (client.status === "cancelado")
    throw Object.assign(new Error(`${client.name} está com a inscrição cancelada — reative a ficha antes de matricular.`), { code: 409 });
  if (client.plan === "mensalista" && client.weeklyFreq)
    throw Object.assign(new Error("Esta aluna já é mensalista. Para alterar o plano dela, use a troca de plano."), { code: 409 });
  if (client.matriculaStatus === "paga" || client.matriculaStatus === "convertida")
    throw Object.assign(new Error("A 1ª mensalidade dela já está paga — use \"Matricular como mensalista\" para montar a grade."), { code: 409 });

  const freq = freqDoPlano(weeklyFreq);
  const tipo = mensalistaTipo === "escala" ? "escala" : "fixo";
  const erroEscala = erroEscalaSoAte2x(freq, tipo);
  if (erroEscala) throw erroEscala;

  // Fixo: um horário por aula da semana (vira a grade). Escala: só a 1ª aula.
  const ids = [...new Set((slotIds || []).map(Number).filter(Boolean))];
  const precisa = tipo === "escala" ? 1 : freq;
  if (ids.length !== precisa)
    throw Object.assign(new Error(tipo === "escala"
      ? "Escolha o horário da 1ª aula do plano."
      : `Escolha ${freq} horário${freq > 1 ? "s" : ""} semanal${freq > 1 ? "is" : ""} diferente${freq > 1 ? "s" : ""}.`), { code: 400 });
  const slots = (await prisma.slot.findMany({ where: { id: { in: ids } } }))
    .sort((a, b) => (a.date + hhmm(a.time)).localeCompare(b.date + hhmm(b.time)));
  if (slots.length !== ids.length) throw Object.assign(new Error("Um dos horários escolhidos não existe mais."), { code: 404 });

  const diaDaSemana = (s) => new Date(s.date + "T00:00Z").getUTCDay();
  if (new Set(slots.map((s) => `${s.unit}|${diaDaSemana(s)}|${hhmm(s.time)}`)).size !== slots.length)
    throw Object.assign(new Error("Escolha dias ou horários semanais diferentes para a grade."), { code: 400 });
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i], b = slots[j];
      if (a.unit === b.unit && diaDaSemana(a) === diaDaSemana(b) && haChoque(hhmm(a.time), hhmm(b.time)))
        throw Object.assign(new Error(`Os horários ${hhmm(a.time)} e ${hhmm(b.time)} caem no mesmo dia da semana e se sobrepõem. Escolha horários que não se cruzem.`), { code: 400 });
    }
  }

  // Refazer a matrícula solta a reserva anterior que não foi paga — e o QR dela
  const anteriores = await prisma.booking.findMany({
    where: { ...bookingWhere(client), paymentMethod: MARCA_MATRICULA, status: "aguardando", paid: false },
  });
  await prisma.booking.updateMany({
    where: { id: { in: anteriores.map((b) => b.id) } },
    data: { status: "cancelada", holdUntil: null, absenceReason: "Reserva de matrícula refeita" },
  });
  await fecharPixDasReservas(anteriores, "reserva de matrícula refeita");

  const hoje = todayISO();
  for (const s of slots) {
    if (s.date < hoje) throw Object.assign(new Error("Escolha somente aulas futuras."), { code: 400 });
    if (feriadoNoDia(s.date, s.unit)) throw Object.assign(new Error(recusaFeriado(feriadoNoDia(s.date, s.unit), s.date)), { code: 409 });
    const dup = await prisma.booking.findFirst({ where: { slotId: s.id, ...bookingWhere(client), status: { not: "cancelada" } } });
    if (dup) throw Object.assign(new Error(`${client.name} já tem aula em ${fmtDiaBR(s.date)} às ${hhmm(s.time)}. Escolha outro horário.`), { code: 409 });
    if (turmaFechada(s)) throw Object.assign(new Error(`A turma de ${fmtDiaBR(s.date)} às ${hhmm(s.time)} foi fechada pela escola. Escolha outro horário.`), { code: 409 });
    if ((await occupancy(s.id)) >= (s.capacity || 1))
      throw Object.assign(new Error(`A turma de ${fmtDiaBR(s.date)} às ${hhmm(s.time)} está lotada.`), { code: 409 });
  }

  const taxa = taxaMatriculaAtual();
  const total = valorPrimeiroPagamento(freq);
  const reservas = [];
  for (const [n, s] of slots.entries()) {
    reservas.push(await prisma.booking.create({
      data: {
        clientId: client.id, clientName: client.name, phone: client.phone || "", unit: s.unit,
        date: s.date, time: s.time, prof: s.prof, slotId: s.id,
        status: "aguardando",
        value: n === 0 ? total : 0,
        taxaMatricula: n === 0 ? (taxa || null) : null,
        paymentMethod: MARCA_MATRICULA,
        holdUntil: null,
      },
    }));
  }
  // O plano fica guardado como INTENÇÃO, como no site: quem vira a chave é o pagamento.
  await prisma.client.update({
    where: { id: client.id },
    data: { weeklyFreq: freq, mensalistaTipo: tipo, trialDate: client.trialDate || slots[0].date },
  });

  /* Pago por fora (dinheiro, cartão, Pix na chave da escola): nenhum Pix é
     aberto no banco — uma cobrança viva seria a porta para ela pagar duas vezes. */
  let pixCode = null, pixErro = null;
  if (gerarPix) {
    try { pixCode = (await emitirPixDaReserva(reservas[0], {})).pixCode || null; }
    catch (e) { pixErro = e.message; }
  }
  console.log(`[matricula] ${client.name}: reserva de matrícula aberta (${freq}x ${tipo}, ${moedaBR(total)}) — aguardando pagamento.`);
  return {
    booking: reservas[0],
    reservas,
    valor: total,
    mensalidade: valorDoPlano(freq),
    taxa,
    pixCode,
    pixErro,
  };
}

// Painel (atendimento): abre a reserva de matrícula. O pagamento é o Pix ou a
// baixa em /api/bookings/:id/pay. body { weeklyFreq, mensalistaTipo, slotIds, gerarPix }
app.post("/api/clients/:id/matricula", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  try { res.json(await abrirReservaDeMatricula(client, { ...(req.body || {}), gerarPix: req.body?.gerarPix !== false })); }
  catch (e) { res.status(e.code || 500).json({ error: e.message }); }
}));

/* ---------- TROCAR O PLANO DE QUEM JÁ É MENSALISTA ----------

   Isto não existia: `converterEmMensalista` recusava com "Esta aluna já é
   mensalista." e o PATCH /api/clients nem aceitava `weeklyFreq`. O plano era
   imutável depois de definido — o painel tentava trocar e levava 409.

   A troca vale A PARTIR DO MÊS SEGUINTE, nas duas pontas:

   • Dinheiro — o mês corrente é fixado no valor ANTIGO em `MonthlyPrice`. Não
     basta contar com "a mensalidade deste mês já foi gerada, então já tem o
     valor velho": a geração automática está desligada e a Inêz emite à mão,
     às vezes depois do dia. Sem fixar, uma mensalidade de agosto emitida em
     31/08 sairia no preço de setembro.

   • Aulas — `weeklyFreq` já passa a ser o plano novo (é o que a ficha mostra),
     e `weeklyFreqAnterior`/`weeklyFreqDesde` dizem de quando ele vale. O teto
     semanal mede pela data da aula, então a semana que está acabando continua
     medida pelo plano velho.

   Devolve o antes/depois pronto para a tela dizer à Inêz o que aconteceu. */
async function trocarPlanoMensalista(client, { weeklyFreq, mensalistaTipo, billingDay, monthlyValue }) {
  const freqAntiga = Number(client.weeklyFreq) || 1;
  const freqNova = freqDoPlano(weeklyFreq);
  const tipoAntigo = client.mensalistaTipo === "escala" ? "escala" : "fixo";
  const tipoNovo = mensalistaTipo === undefined
    ? tipoAntigo
    : (mensalistaTipo === "escala" ? "escala" : "fixo");
  const erroEscala = erroEscalaSoAte2x(freqNova, tipoNovo);
  if (erroEscala) throw erroEscala;

  const compAtual = competenciaAtual();
  const desde = somarComp(compAtual, 1);
  const mudouFreq = freqNova !== freqAntiga;

  /* Valor individual manda sobre o plano, então trocar de 1x para 2x não muda o
     que ela paga — e não há mês corrente a proteger. A tela precisa dizer isso,
     senão a Inêz troca o plano esperando um reajuste que não vem. */
  const novoValorIndividual = monthlyValue !== undefined
    ? (monthlyValue === "" || monthlyValue == null ? null : Number(monthlyValue))
    : client.monthlyValue;
  const temValorIndividual = novoValorIndividual != null;
  let fixouMesCorrente = null;
  if (mudouFreq && !temValorIndividual) {
    /* O mês corrente já tem valor combinado? Ele manda. Pode ser uma troca
       anterior neste mesmo mês (4x→2x e depois 2x→3x: o mês continua no preço
       de 4x, que era o plano de quando ele começou) ou um desconto que a Inêz
       combinou. Sobrescrever com o preço do plano "antigo" apagaria os dois. */
    const jaCombinado = await prisma.monthlyPrice.findUnique({
      where: { clientId_competencia: { clientId: client.id, competencia: compAtual } },
    });
    const valorAntigo = valorDoPlano(freqAntiga) || 0;
    if (jaCombinado) {
      fixouMesCorrente = jaCombinado.amountCents / 100;
    } else if (valorAntigo > 0) {
      await prisma.monthlyPrice.upsert({
        where: { clientId_competencia: { clientId: client.id, competencia: compAtual } },
        update: { amountCents: Math.round(valorAntigo * 100), origem: "ajuste", motivo: `Plano trocado para ${freqNova}x — este mês mantém o valor do plano anterior` },
        create: { clientId: client.id, competencia: compAtual, amountCents: Math.round(valorAntigo * 100), origem: "ajuste", motivo: `Plano trocado para ${freqNova}x — este mês mantém o valor do plano anterior` },
      });
      fixouMesCorrente = valorAntigo;
    }
  }

  const atualizado = await prisma.client.update({
    where: { id: client.id },
    data: {
      weeklyFreq: freqNova,
      mensalistaTipo: tipoNovo,
      ...(monthlyValue !== undefined ? { monthlyValue: novoValorIndividual } : {}),
      /* Segunda troca no mesmo mês: o "de antes" continua sendo o plano com que
         o mês começou, não o intermediário que durou alguns dias. */
      ...(mudouFreq ? {
        weeklyFreqAnterior: client.weeklyFreqDesde === desde && client.weeklyFreqAnterior ? client.weeklyFreqAnterior : freqAntiga,
        weeklyFreqDesde: desde,
      } : {}),
      ...(billingDay != null && billingDay !== ""
        ? { billingDay: Math.min(28, Math.max(1, parseInt(billingDay, 10) || 1)) }
        : {}),
    },
  });

  if (tipoNovo === "escala" && tipoAntigo !== "escala") {
    await limparGradeRecorrenteAoVirarEscala(atualizado);
  }

  console.log(`[plano] ${client.name}: ${freqAntiga}x → ${freqNova}x (${tipoAntigo} → ${tipoNovo}), valendo de ${desde}.`);

  return {
    client: atualizado,
    troca: {
      mudouFreq,
      mudouTipo: tipoNovo !== tipoAntigo,
      freqDe: freqAntiga,
      freqPara: freqNova,
      tipoDe: tipoAntigo,
      tipoPara: tipoNovo,
      valorDe: valorDoPlano(freqAntiga) || 0,
      valorPara: valorDoPlano(freqNova) || 0,
      temValorIndividual,
      valorIndividual: novoValorIndividual,
      mesCorrente: compAtual,
      valeAPartirDe: desde,
      fixouMesCorrente,
    },
  };
}

/* Matricular OU trocar o plano, pelo painel.
   body { weeklyFreq, slotId?, billingDay?, mensalistaTipo?, novata? }
   `novata: false` = cadastro de quem JÁ era aluna antes do sistema: não conta
   como matrícula nova no relatório de Vendas. Sem o campo, conta. */
app.post("/api/clients/:id/enroll", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  try {
    // Já é mensalista com plano definido? Então isto é troca, não matrícula.
    const jaEMensalista = client.plan === "mensalista" && !!client.weeklyFreq;
    res.json(jaEMensalista
      ? await trocarPlanoMensalista(client, req.body || {})
      : await converterEmMensalista(client, { ...(req.body || {}), novata: req.body?.novata !== false }));
  } catch (e) { res.status(e.code || 500).json({ error: e.message }); }
}));

/* Devolução da 1ª MENSALIDADE — a aluna se matriculou e não quis
   continuar. Como ela já sai matriculada ao pagar, devolver também precisa
   DESFAZER a matrícula: senão ela ficaria com mensalidade e aulas de um plano
   que nunca começou.

   A TAXA DE MATRÍCULA NÃO VOLTA (Vitor, 01/09/2026): volta a mensalidade, fica
   a taxa. Por isso a resposta diz quanto devolver e quanto reter, em vez de
   deixar a conta para a Inêz fazer de cabeça na frente da aluna.

   O sistema só registra a devolução; o Pix de volta a Inêz faz por fora. */
app.post("/api/clients/:id/matricula/refund", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  if (client.matriculaStatus === "devolvida")
    return res.status(409).json({ error: "A matrícula já consta como devolvida." });
  if (client.matriculaStatus !== "paga" && client.matriculaStatus !== "convertida")
    return res.status(409).json({ error: "A 1ª mensalidade não consta como paga." });

  const t = todayISO();
  const desfez = { aulas: 0, mensalidades: 0, eraMensalista: client.plan === "mensalista" };

  /* Quanto devolver: a mensalidade que estava dentro daquele pagamento. Lê a
     taxa GRAVADA na reserva, então uma aluna que se matriculou quando a taxa era
     outra (ou não existia) recebe de volta o que é dela, não o que a tabela de
     hoje diria. */
  const reservaMatricula = await prisma.booking.findFirst({
    where: { ...bookingWhere(client), paymentMethod: { in: MARCAS_MATRICULA }, paid: true },
    orderBy: { paymentDate: "desc" },
  });
  desfez.pago = Number(reservaMatricula?.value || 0);
  desfez.taxaRetida = Number(reservaMatricula?.taxaMatricula || 0);
  desfez.devolver = reservaMatricula ? mensalidadeDaReserva(reservaMatricula) : 0;

  // Aulas futuras do plano somem — a aula de matrícula (já realizada) fica no histórico.
  const aulas = await prisma.booking.updateMany({
    where: { ...bookingWhere(client), date: { gte: t }, status: { not: "cancelada" }, paymentMethod: { notIn: MARCAS_MATRICULA } },
    data: { status: "cancelada", absenceReason: "Matrícula devolvida — aluna não continuou" },
  });
  desfez.aulas = aulas.count;

  /* Toda mensalidade em aberto cai: ela não chegou a usar o plano. A do mês da
     matrícula está PAGA — é justamente o dinheiro que está voltando — então ela
     cai junto, senão o financeiro seguiria contando como receita algo devolvido. */
  const compDaMatricula = (client.matriculaAt || t).slice(0, 7);
  const abertasDaDevolvida = await prisma.invoice.findMany({ where: { clientId: client.id, status: "pendente" } });
  const inv = await prisma.invoice.updateMany({
    where: {
      clientId: client.id,
      OR: [{ status: "pendente" }, { status: "pago", competencia: compDaMatricula }],
    },
    data: { status: "cancelado" },
  });
  desfez.mensalidades = inv.count;
  // Os QRs das que estavam em aberto continuariam pagáveis no banco.
  for (const i of abertasDaDevolvida) await fecharPixDaMensalidade(i, "matrícula devolvida");

  const updated = await prisma.client.update({
    where: { id: client.id },
    data: {
      matriculaStatus: "devolvida",
      matriculaRefundAt: req.body?.date || t,
      // volta ao estado de quem não é aluna: sem plano, sem cobrança recorrente
      plan: "avulso",
      weeklyFreq: null,
      billingDay: null,
    },
  });
  res.json({ ...safeClient(updated), desfez });
}));

// Saldo, histórico e (quando solicitados) horários de reposição pelo painel.
app.get("/api/clients/:id/makeup", wrap(async (req, res) => {
  const excecao = req.query.horarios === "excecao";
  const podeAutorizar = podeAutorizarExcecaoReposicao(req.admin);
  if (excecao && !podeAutorizar) return res.status(403).json({ error: "Somente a Inêz pode autorizar a exceção de reposição." });
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  await bindPortalBookingScope(prisma, client, { allowUniqueName: true });
  const resumo = await resumoReposicao(client, { detalhar: true });
  const [horarios, excecoes] = await Promise.all([
    excecao || req.query.horarios === "1" ? horariosReposicao(client, resumo, { excecao }) : null,
    resumo.mes.aulas.length ? prisma.dataAudit.findMany({
      where: { entity: "makeupException", clientId: client.id, competencia: resumo.mes.competencia },
      select: { entityId: true },
    }) : [],
  ]);
  const idsExcecao = new Set(excecoes.map(item => item.entityId));
  resumo.mes.aulas = resumo.mes.aulas.map(aula => ({ ...aula, excecao: idsExcecao.has(aula.id) }));
  res.json({ ...resumo, podeAutorizar, ...(horarios && { horarios }) });
}));

/* Linha do tempo da aluna: o que ela fez, o que a escola fez, o que o sistema
   fez e por quê — ver historicoAluna.js. `desde` ('YYYY-MM-DD') abre a janela;
   o padrão são os últimos 90 dias. Valores em dinheiro só para quem vê
   Financeiro ou Relatórios, como no resto do painel. */
app.get("/api/clients/:id/historico", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  await bindPortalBookingScope(prisma, client, { allowUniqueName: true });
  const hoje = todayISO();
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.desde || "")) ? String(req.query.desde) : addDays(hoje, -90);
  const resumo = client.plan === "mensalista" ? await resumoReposicao(client) : null;
  const verValores = can(req.admin, "financeiro") || can(req.admin, "relatorios");
  const r = await montarHistorico({
    prisma, client, resumo, verValores,
    feriadoNoDia: (d, u) => feriadoNoDia(d, u) || "",
    hoje, agora: agoraBR(), desde,
  });
  res.set("Cache-Control", "no-store");
  res.json({ ...r, desde });
}));

app.get("/api/makeup/limite", wrap(async (_req, res) => {
  const hoje = todayISO();
  const competencia = hoje.slice(0, 7);
  const emAberto = creditoValido(hoje);
  const alunas = await prisma.client.findMany({
    where: { plan: "mensalista", makeups: { some: emAberto } },
    select: { id: true, name: true, phone: true, plan: true, status: true, matriculaStatus: true, makeups: { where: emAberto } },
  });
  const candidatas = await Promise.all(alunas.map(async (aluna) => {
    if (!(await elegivelReposicao(aluna)).ok) return null;
    try {
      await bindPortalBookingScope(prisma, aluna, { allowUniqueName: true });
    } catch (erro) {
      if (erro.status === 403) return null;
      throw erro;
    }
    const marcadas = await reposicoesNoMes(aluna, competencia);
    if (marcadas < REPO_MAX_MES) return null;
    const revogados = await creditosComAulaDeVolta(aluna, aluna.makeups);
    const validades = aluna.makeups.filter(credito => !revogados.has(credito.id)).map(credito => credito.expiresOn).sort();
    if (!validades.length) return null;
    return { clientId: aluna.id, marcadas, saldo: validades.length, proximoVencimento: validades[0] };
  }));
  res.json({ competencia, maxPorMes: REPO_MAX_MES, alunas: candidatas.filter(Boolean) });
}));

/* Reposições duplicadas: lista (GET) e limpa (POST) as aulas de reposição
   futuras que nenhum crédito reivindica — ver varrerReposicoesOrfas. É a
   ferramenta para arrumar o que uma replicação antiga tenha espalhado pelas
   semanas: o GET mostra antes de mexer, o POST cancela (não apaga, para o
   histórico continuar contando a verdade). */
app.get("/api/makeup/duplicadas", wrap(async (req, res) => {
  const { orfas } = await varrerReposicoesOrfas();
  res.json({ total: orfas.length, aulas: orfas });
}));

app.post("/api/makeup/duplicadas/limpar", wrap(async (req, res) => {
  const { orfas, removidas } = await varrerReposicoesOrfas({ corrigir: true });
  res.json({ total: orfas.length, removidas });
}));

/* Créditos revogados pela volta da aula: lista (GET) e apaga (POST). Mesma
   dupla da rota acima, e pelo mesmo motivo — a Inêz vê a lista antes de mexer,
   porque são créditos que algumas alunas já viram no portal delas. */
app.get("/api/makeup/aula-de-volta", wrap(async (_req, res) => {
  const { creditos } = await varrerCreditosRessuscitados();
  res.json({ total: creditos.length, creditos });
}));

app.post("/api/makeup/aula-de-volta/limpar", wrap(async (_req, res) => {
  const { creditos, removidos } = await varrerCreditosRessuscitados({ corrigir: true });
  res.json({ total: creditos.length, removidos });
}));

// Marcar aula extra avulsa pelo painel (admin) — body { slotId, forcar? }
app.post("/api/clients/:id/extra-book", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  try { res.json(await marcarAulaExtra(client, req.body?.slotId, { forcar: !!req.body?.forcar })); }
  catch (e) { if (!Number.isInteger(e.code)) throw e; res.status(e.code || 500).json({ error: e.message, codigo: e.codigo }); }
}));

/* ---------- AULA DE PRESENTE (painel) ----------
   Dar: body { quantidade, motivo }. Recolher: só presente ainda não usado — o
   que já virou aula sai pela agenda (excluir a aula devolve o presente, e aí
   sim dá para recolher). Marcar: a Inêz escolhe o horário pela aluna. */
app.post("/api/clients/:id/presentes", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluna não encontrada." });
  try {
    const criados = await darAulasPresente(client, {
      quantidade: req.body?.quantidade,
      motivo: req.body?.motivo,
      quem: req.admin?.nome || req.admin?.username || null,
    });
    res.json({ presentes: criados.map((p) => resumoPresente(p)), validade: criados[0]?.expiresOn, dias: PRESENTE_VALIDADE_DIAS });
  } catch (e) {
    res.status(e.code || 500).json({ error: e.message });
  }
}));

app.post("/api/presentes/:id/cancelar", wrap(async (req, res) => {
  const p = await prisma.aulaPresente.findUnique({ where: { id: Number(req.params.id) } });
  if (!p) return res.status(404).json({ error: "Presente não encontrado." });
  const sit = situacaoPresente(p, todayISO());
  if (sit !== "disponivel" && sit !== "vencido")
    return res.status(409).json({ error: sit === "usado"
      ? "Este presente já virou aula. Para desfazer, exclua a aula na agenda — o presente volta e aí pode ser recolhido."
      : "Este presente já foi recolhido." });
  const atualizado = await prisma.aulaPresente.update({ where: { id: p.id }, data: { status: "cancelado" } });
  const quem = req.admin?.nome || req.admin?.username || null;
  await anotarNaFicha(p.clientId, `🎁 ${fmtDiaBR(todayISO())}: 1 aula de presente recolhida${quem ? ` por ${quem}` : ""}.`);
  res.json(resumoPresente(atualizado));
}));

app.post("/api/clients/:id/presente-book", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluna não encontrada." });
  try { res.json(await marcarAulaPresente(client, req.body?.slotId, { forcar: !!req.body?.forcar })); }
  catch (e) {
    if (!Number.isInteger(e.code)) throw e;
    res.status(e.code).json({ error: e.message, codigo: e.codigo });
  }
}));

/* ===================== MADRINHA DE TURMA =====================
   Regras e porquê em madrinha.js. Aqui: a rodada de hora em hora e as rotas. */
const { presentearMadrinha, rodadaMadrinhas, resumoMadrinhas } = criarMadrinhas({
  prisma, todayISO, motivoNaoPresentear, validadePresente, anotarNaFicha, fmtDiaBR, resumoPresente,
});
const dispararMadrinhas = () => rodadaMadrinhas().catch((e) => console.warn("[madrinha]", e.message));
setInterval(dispararMadrinhas, 60 * 60 * 1000);
setTimeout(dispararMadrinhas, 75_000);

/* ---------- MADRINHAS (painel) ----------
   Listar · nomear (ou reativar) · editar turma/obs · encerrar · tentar de novo
   o presente do mês. Quem pode é o módulo Alunos (accessPolicy.js). */
app.get("/api/madrinhas", wrap(async (req, res) => {
  res.json(await resumoMadrinhas());
}));

app.post("/api/madrinhas", wrap(async (req, res) => {
  const clientId = Number(req.body?.clientId);
  const client = clientId ? await prisma.client.findUnique({ where: { id: clientId } }) : null;
  if (!client) return res.status(404).json({ error: "Escolha uma aluna do cadastro." });
  if (client.status === "cancelado") return res.status(409).json({ error: `${client.name} está com a inscrição cancelada — reative a ficha antes.` });
  const turma = String(req.body?.turma || "").trim().slice(0, 120) || null;
  const obs = String(req.body?.obs || "").trim().slice(0, 200) || null;
  const quem = req.admin?.nome || req.admin?.username || null;
  const hoje = todayISO();
  const antes = await prisma.madrinha.findUnique({ where: { clientId } });
  if (antes?.ativa) return res.status(409).json({ error: `${client.name} já é madrinha.` });
  const m = antes
    ? await prisma.madrinha.update({ where: { id: antes.id }, data: { ativa: true, desde: hoje, encerradaEm: null, turma, obs, criadoPor: quem } })
    : await prisma.madrinha.create({ data: { clientId, turma, obs, desde: hoje, criadoPor: quem } });
  await anotarNaFicha(clientId, `🌟 ${fmtDiaBR(hoje)}: virou madrinha de turma${turma ? ` (${turma})` : ""}${quem ? ` — por ${quem}` : ""}. Ganha 1 aula de presente por mês.`);
  const presente = await presentearMadrinha(m, { hoje });
  res.json({ madrinha: m, presente });
}));

app.patch("/api/madrinhas/:id", wrap(async (req, res) => {
  const m = await prisma.madrinha.findUnique({ where: { id: Number(req.params.id) } });
  if (!m) return res.status(404).json({ error: "Madrinha não encontrada." });
  const data = {};
  if ("turma" in (req.body || {})) data.turma = String(req.body.turma || "").trim().slice(0, 120) || null;
  if ("obs" in (req.body || {})) data.obs = String(req.body.obs || "").trim().slice(0, 200) || null;
  res.json(await prisma.madrinha.update({ where: { id: m.id }, data }));
}));

// Encerrar não recolhe o presente já dado: ele segue valendo até vencer.
app.post("/api/madrinhas/:id/encerrar", wrap(async (req, res) => {
  const m = await prisma.madrinha.findUnique({ where: { id: Number(req.params.id) } });
  if (!m) return res.status(404).json({ error: "Madrinha não encontrada." });
  if (!m.ativa) return res.status(409).json({ error: "Esta madrinha já está encerrada." });
  const hoje = todayISO();
  const quem = req.admin?.nome || req.admin?.username || null;
  const atualizado = await prisma.madrinha.update({ where: { id: m.id }, data: { ativa: false, encerradaEm: hoje } });
  await anotarNaFicha(m.clientId, `🌟 ${fmtDiaBR(hoje)}: deixou de ser madrinha de turma${quem ? ` — por ${quem}` : ""}.`);
  res.json(atualizado);
}));

// Tentar de novo agora o presente do mês (ex.: depois de abrir o portal dela).
app.post("/api/madrinhas/:id/presentear", wrap(async (req, res) => {
  const m = await prisma.madrinha.findUnique({ where: { id: Number(req.params.id) } });
  if (!m) return res.status(404).json({ error: "Madrinha não encontrada." });
  const r = await presentearMadrinha(m);
  if (!r.ok) return res.status(409).json({ error: r.motivo });
  res.json(r);
}));

// Marcar em nome da aluna. Somente a conta da Inêz pode autorizar uma exceção.
app.post("/api/clients/:id/makeup-book", wrap(async (req, res) => {
  const excecao = req.body?.excecao === true;
  if (excecao) {
    if (!podeAutorizarExcecaoReposicao(req.admin)) return res.status(403).json({ error: "Somente a Inêz pode autorizar a exceção de reposição." });
    const motivo = typeof req.body.motivo === "string" ? req.body.motivo.trim() : "";
    if (motivo.length < 3 || motivo.length > 500) return res.status(400).json({ error: "Informe o motivo da exceção (de 3 a 500 caracteres)." });
  }
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  await bindPortalBookingScope(prisma, client, { allowUniqueName: true });
  try {
    res.json(await marcarReposicao(client, req.body?.slotId, { excecao }));
  } catch (e) {
    if (!Number.isInteger(e.code)) throw e;
    res.status(e.code).json({ error: e.message, codigo: e.codigo });
  }
}));

// Liberar a aula pelo painel, aplicando as mesmas regras de crédito do portal
app.post("/api/bookings/:id/release", wrap(async (req, res) => {
  const b = await prisma.booking.findUnique({ where: { id: Number(req.params.id) } });
  if (!b) return res.status(404).json({ error: "Aula não encontrada." });
  const client = await clientForPanelBooking(prisma, b);
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const r = await liberarAula(client, b, { absenceReason: String(req.body?.reason || "").slice(0, 500) });
  res.json({ ok: true, ...r });
}));

/* ---------- AGENDAMENTO EM LOTE (mensalista) ---------- */
// Agenda o aluno em várias turmas de uma vez, só nos horários JÁ existentes,
// respeitando a capacidade. Body: { unit, time, dates: ['YYYY-MM-DD', ...], forcar? }
// A janela da escala não vale aqui: quem agenda em lote é a Inêz, não a aluna.
app.post("/api/clients/:id/batch-book", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado" });
  const { unit, time } = req.body || {};
  const dates = Array.isArray(req.body?.dates) ? req.body.dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
  if (!unit || !time || !dates.length) return res.status(400).json({ error: "Informe unidade, horário e ao menos uma data." });

  if (client.unit && client.unit !== unit) return res.status(409).json({ error: "Selecione o cadastro da aluna nesta unidade." });

  const alvos = [...new Set(dates)].sort();

  // Marcação replicada: as aulas criadas na mesma leva ganham um seriesId em
  // comum, para a exclusão poder oferecer "excluir também as demais".
  const seriesId = new Set(dates).size > 1 ? crypto.randomUUID() : null;
  const agendadas = [], pulos = { semTurma: 0, cheia: 0, jaAgendado: 0, feriado: 0, liberada: 0 };
  for (const date of alvos) {
    // Feriado fechado: não cria aula e, portanto, não conta como aula do plano.
    if (feriadoNoDia(date, unit)) { pulos.feriado++; continue; }
    const slot = await prisma.slot.findFirst({ where: { date, time, unit } });
    if (!slot) { pulos.semTurma++; continue; }
    // já agendado nesta turma? (ou liberado de propósito — o lote não remarca)
    const sit = await situacaoNaTurma(slot.id, client);
    if (sit?.tipo === "ativa") { pulos.jaAgendado++; continue; }
    if (sit?.tipo === "liberada") { pulos.liberada++; continue; }
    // capacidade (a turma fechada pela escola conta como cheia)
    if (semVaga(slot, await occupancy(slot.id))) { pulos.cheia++; continue; }
    const b = await prisma.booking.create({
      data: {
        clientId: client.id, clientName: client.name, phone: client.phone || "", unit, date, time, prof: slot.prof || profFor(unit),
        slotId: slot.id, seriesId, status: "confirmada", value: 0, paid: false, paymentMethod: PGTO_PLANO,
      },
    });
    agendadas.push(b);
  }
  res.json({ agendadas: agendadas.length, pulos });
}));

/* ---------- EXCLUSÃO EM LOTE (mensalista) ----------
   O espelho do batch-book: tira o aluno de várias aulas de uma turma de uma vez.
   Body: { unit, time, dates: ['YYYY-MM-DD', ...], credito? }

   Duas saídas bem diferentes, e é por isso que `credito` é obrigatório na tela:
   · credito=false → a aula é APAGADA (troca de turma, marcação errada). É o
     mesmo efeito do excluir de uma aula só.
   · credito=true  → a aula é LIBERADA como no portal: fica cancelada no
     histórico e gera crédito de reposição onde as regras deixarem (janela de
     antecedência e teto do mês continuam valendo — por isso a resposta diz
     quantos créditos saíram de fato).

   Aula passada nunca é tocada: o histórico da aluna não se reescreve. */
app.post("/api/clients/:id/batch-unbook", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado" });
  const { unit, time } = req.body || {};
  const comCredito = !!req.body?.credito;
  const dates = Array.isArray(req.body?.dates) ? req.body.dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
  if (!unit || !time || !dates.length) return res.status(400).json({ error: "Informe unidade, horário e ao menos uma data." });

  const alvos = await prisma.booking.findMany({
    where: {
      ...bookingWhere(client), unit, time,
      date: { in: [...new Set(dates)], gte: todayISO() },
      status: { not: "cancelada" },
    },
    orderBy: { date: "asc" },
  });

  let removidas = 0, creditos = 0, semCredito = 0;
  for (const b of alvos) {
    if (comCredito) {
      // devolverRepo: quem desmarcou foi a escola, então a aluna não perde o
      // crédito que ela já tinha gasto naquela reposição.
      const r = await liberarAula(client, b, { absenceReason: "Aula desmarcada em lote pela escola" }, { devolverRepo: true });
      r.credito ? creditos++ : semCredito++;
    } else {
      await prisma.booking.delete({ where: { id: b.id } });
      await devolverCredito(b.id);
      await devolverPresente(b.id);
    }
    removidas++;
  }
  res.json({ removidas, creditos, semCredito });
}));

/* ---------- WHATSAPP (Cloud API) ---------- */
// Verificação do webhook (a Meta chama com GET ao registrar a URL)
app.get("/api/wa/webhook", (req, res) => {
  const challenge = waVerify(req.query["hub.mode"], req.query["hub.verify_token"], req.query["hub.challenge"]);
  if (challenge) return res.status(200).send(challenge);
  res.sendStatus(403);
});

/* ---------- ENTREGA: o que a Meta conta DEPOIS ----------

   A resposta do envio só diz que a chamada foi aceita. Se a mensagem chegou,
   quem conta é este webhook, minutos depois. Até 08/09/2026 esses avisos eram
   descartados aqui sem uma linha de log — foi por isso que 88 cobranças de
   setembro passaram por entregues sem nunca terem saído.

   `sent` → `delivered` → `read` é a escada normal; `failed` traz o código do
   erro (131047 = fora da janela de 24h). */
const ORDEM_ENTREGA = { enviado: 0, entregue: 1, lido: 2, falhou: 3 };
const NOME_ENTREGA = { sent: "enviado", delivered: "entregue", read: "lido", failed: "falhou" };

async function processarStatusWa(statuses) {
  for (const s of statuses) {
    if (!s.wamid) continue;
    const reg = await prisma.waMessage.findUnique({ where: { wamid: s.wamid } });
    if (!reg) continue; // resposta dentro da conversa: não acompanhamos
    const novo = NOME_ENTREGA[s.status] || s.status;
    // cobrança/categoria da Meta: grava assim que vier, mesmo num aviso repetido
    if (s.cobrada !== null && (reg.cobrada !== s.cobrada || reg.categoria !== s.categoria)) {
      await prisma.waMessage.update({ where: { wamid: s.wamid }, data: { cobrada: s.cobrada, categoria: s.categoria } });
    }
    /* Os avisos chegam fora de ordem e repetidos. "Entregue" não pode voltar
       para "enviado" — mas "falhou" sempre vale, venha quando vier. */
    if (novo !== "falhou" && (ORDEM_ENTREGA[novo] ?? 0) <= (ORDEM_ENTREGA[reg.status] ?? 0)) continue;
    await prisma.waMessage.update({
      where: { wamid: s.wamid },
      data: { status: novo, errorCode: s.errorCode, errorMsg: s.errorMsg },
    });
    if (novo === "falhou") {
      console.warn(`[wa entrega] FALHOU ${reg.kind} para ${reg.phone} — ${s.errorCode || "?"} ${s.errorMsg || ""}`);
      await liberarReenvioDaCobranca(reg);
    } else if (novo === "entregue") {
      console.log(`[wa entrega] ${reg.kind} para ${reg.phone}: entregue.`);
    }
  }
}

/* A cobrança não chegou: apaga a marca de "avisada" na mensalidade para a
   rodada de amanhã tentar de novo. A marca existe para a escola não repetir o
   recado — e repetir um recado que ninguém recebeu não é repetir.

   Para na 3ª tentativa. Número errado não pode virar cobrança diária, e cada
   template é pago; passado esse ponto a falha fica registrada em WaMessage,
   para a escola resolver na mão. */
const MAX_TENTATIVAS_AVISO = 3;
async function liberarReenvioDaCobranca(reg) {
  const campo =
    reg.kind === "lembrete_mensalidade" ? "avisoAVencerAt" :
    // as duas cobranças de atraso usam o mesmo template na Meta
    // (cobranca_mensalidade) mas têm `kind` interno distinto — ver avisoComPix
    reg.kind === "cobranca_mensalidade_1" ? "avisoAtrasoAt" :
    reg.kind === "cobranca_mensalidade_2" ? "avisoAtraso2At" : null;
  if (!campo || !reg.invoiceId) return;
  const tentativas = await prisma.waMessage.count({ where: { invoiceId: reg.invoiceId, kind: reg.kind } });
  if (tentativas >= MAX_TENTATIVAS_AVISO) {
    console.warn(`[wa entrega] mensalidade ${reg.invoiceId}: ${tentativas} tentativas de ${reg.kind} sem entrega — parei de tentar.`);
    return;
  }
  await prisma.invoice.update({ where: { id: reg.invoiceId }, data: { [campo]: null } });
  console.warn(`[wa entrega] mensalidade ${reg.invoiceId}: ${reg.kind} desmarcado para nova tentativa (${tentativas}/${MAX_TENTATIVAS_AVISO}).`);
}

// Recebe mensagens e conduz o fluxo de agendamento.
const waSeen = new Set(); // dedupe simples de message ids (a Meta reenvia)
app.post("/api/wa/webhook", async (req, res) => {
  res.sendStatus(200); // ACK imediato — a Meta exige resposta rápida
  try {
    const sts = parseStatuses(req.body);
    if (sts.length) await processarStatusWa(sts);
    /* A Meta avisa quando aprova, recusa ou pausa um template. Invalidar o
       cache aqui é o que faz a tela do disparo mostrar "aprovado" minutos
       depois da submissão sem ninguém apertar nada. */
    for (const t of parseTemplateStatuses(req.body)) {
      cacheTemplates.em = 0;
      const oque = t.campo === "template_category_update" ? "a categoria de" : t.campo === "message_template_quality_update" ? "a qualidade de" : "";
      const de = t.antes ? ` de ${t.antes}` : "";
      console.log(t.antecipado
        ? `[wa templates] AVISO ANTECIPADO: a Meta vai mudar a categoria de ${t.name}${de} para ${t.status} (muda em cerca de 1 dia).`
        : `[wa templates] a Meta mudou ${oque ? oque + " " : ""}${t.name}${de} para ${t.status}${t.reason ? ` (${t.reason})` : ""}.`);
    }
    const msg = parseIncoming(req.body);
    if (!msg || waSeen.has(msg.id)) return;
    waSeen.add(msg.id);
    if (waSeen.size > 2000) waSeen.clear();
    console.log(`[wa] recebido de ${msg.from} (${msg.name}): "${msg.text}"${msg.referral ? ` [anúncio: ${msg.referral.headline || msg.referral.source_id || "?"}]` : ""}`);
    // Funil: quem não é aluna e escreveu vira lead. Não espera — o robô responde já.
    registrarLeadDoWhatsApp(msg).catch((e) => console.warn("[funil wa]", e.message));
    if (!waConfigured()) return;
    await handleWaMessage(msg);
  } catch (e) {
    console.error("[wa webhook]", e.message, e.body || "");
  }
});

/* ---------- DISPARO EM MASSA (Inêz escolhe as alunas e manda) ----------

   A mesma regra de tudo que a escola inicia vale aqui, e com mais força: fora
   da janela de 24h só TEMPLATE APROVADO chega. Texto livre com a janela
   fechada volta 200 e some — ver `janelaAbertaPara`. Por isso a tela oferece
   dois modos, e nenhum deles "tenta texto e vê no que dá":

     template → chega para todas (pago por mensagem; marketing é o mais caro
                e a Meta segura o excesso por pessoa — erro 131049);
     texto    → só sai para quem falou com a escola nas últimas 24h; as demais
                são PULADAS e aparecem no resultado como "conversa fechada".
                Desde 01/10/2026 também é cobrado (preço de utilidade).

   Quando o texto livre não alcança quem precisa, a Inêz cria o template ali
   mesmo — ver "CRIAR TEMPLATE PELO PAINEL".

   O envio roda em segundo plano (180 alunas não cabem numa requisição HTTP) e
   cada mensagem fica em WaMessage com kind "disparo...", então a tela mostra a
   entrega de verdade — entregue, lida, falhou — e não só "a Meta aceitou". */

/* Templates das rotinas automáticas: recibo, cobrança e matrícula levam dados
   de UMA aluna e não fazem sentido em massa — ficam fora da lista do disparo.
   O STATUS deles, porém, aparece na tela: se a Meta recusar ou pausar
   `cobranca_mensalidade`, quem descobre é esta tela, e não a escola estranhando
   que ninguém respondeu a cobrança do mês. */
const TEMPLATES_SO_DO_SISTEMA = new Set([
  "lembrete_mensalidade", "cobranca_mensalidade", "cobranca_mensalidade_v2",
  "mensalidade_a_vencer", "mensalidade_em_atraso",
  "pagamento_confirmado", "pagamento_aula_extra", "pagamento_aula_avulsa",
  "aula_extra_confirmada", "aula_avulsa_confirmada",
  "matricula_confirmada", "confirmacao_reserva",
]);

/* ---------- SINCRONIZAÇÃO DOS TEMPLATES COM A META ----------

   A lista de templates não mora aqui: mora na conta do WhatsApp na Meta, que é
   quem cria, aprova, recusa e pausa. Toda vez que a tela do disparo abre ela
   pergunta para lá — inclusive pelos que ainda estão PENDING, que antes eram
   filtrados fora e simplesmente sumiam, sem a escola entender por quê.

   O cache de 5 minutos existe para a tela poder recarregar à vontade sem gastar
   o rate limit da Graph API. Duas coisas furam o cache: o botão "sincronizar
   agora" da tela (?sync=1) e o webhook `message_template_status_update`, que a
   Meta manda no instante em que aprova ou recusa algo.

   Quando a Meta está fora do ar, a lista antiga continua valendo, com a data da
   última sincronização à vista — é melhor um template de dez minutos atrás do
   que uma tela vazia dizendo que a escola não tem template nenhum. */
const TEMPLATES_TTL_MS = 5 * 60_000;
const cacheTemplates = { em: 0, lista: [], erro: null };

async function sincronizarTemplates({ forcar = false } = {}) {
  if (!waTemplatesConfigured()) {
    return { em: 0, lista: [], erro: "WA_WABA_ID/WA_TOKEN não configurados no servidor." };
  }
  const fresco = cacheTemplates.em && !cacheTemplates.erro && Date.now() - cacheTemplates.em < TEMPLATES_TTL_MS;
  if (fresco && !forcar) return cacheTemplates;
  try {
    const r = await listWaTemplates();
    cacheTemplates.lista = r.data || [];
    cacheTemplates.em = Date.now();
    cacheTemplates.erro = null;
    const aprovados = cacheTemplates.lista.filter((t) => t.status === "APPROVED").length;
    console.log(`[wa templates] sincronizados com a Meta: ${cacheTemplates.lista.length} (${aprovados} aprovados).`);
  } catch (e) {
    cacheTemplates.erro = String(e?.body?.error?.message || e.message).slice(0, 300);
    console.warn(`[wa templates] falha ao sincronizar: ${cacheTemplates.erro}`);
  }
  return cacheTemplates;
}

/* Traduz o template da Meta para o que a tela precisa: o texto do corpo, quantas
   variáveis ele pede e em que pé está a aprovação. O disparo só preenche
   variáveis de texto do cabeçalho e do corpo — template com mídia no cabeçalho,
   botão com URL variável ou variável com nome ({{nome}} em vez de {{1}}) aparece
   na lista marcado como não usável, em vez de falhar na hora de mandar.

   `usavel` junta as duas perguntas que a tela faz: a Meta já liberou (APPROVED)
   e o disparo dá conta do formato? Só quem responde sim às duas pode ser
   escolhido; o resto aparece na mesma lista, apagado, com o motivo escrito. */
const MOTIVO_STATUS = {
  PENDING: "aguardando a aprovação da Meta",
  IN_APPEAL: "em recurso na Meta",
  REJECTED: "recusado pela Meta",
  PAUSED: "pausado pela Meta por baixa qualidade",
  DISABLED: "desativado pela Meta",
  PENDING_DELETION: "marcado para exclusão",
};
/* O `rejected_reason` vem em código; a Inêz precisa do que fazer. */
const MOTIVO_RECUSA = {
  INVALID_FORMAT: "formato inválido (marcador mal posto, texto curto para os marcadores, ou cabeçalho/rodapé fora da regra)",
  TAG_CONTENT_MISMATCH: "a categoria escolhida não bate com o texto",
  INCORRECT_CATEGORY: "categoria errada para o conteúdo",
  PROMOTIONAL: "conteúdo promocional numa categoria que não é marketing",
  ABUSIVE_CONTENT: "conteúdo considerado abusivo",
  SCAM: "parece golpe/spam",
};
// GREEN/YELLOW/RED: a Meta pausa template que fica vermelho
const QUALIDADE = { GREEN: "alta", YELLOW: "média", RED: "baixa", UNKNOWN: null };
function descreverTemplateDisparo(t) {
  const comp = (tipo) => (t.components || []).find((c) => c.type === tipo);
  const header = comp("HEADER"), body = comp("BODY"), footer = comp("FOOTER"), botoes = comp("BUTTONS");
  const varsDe = (txt) => [...String(txt || "").matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((m) => m[1]);
  const bodyVars = [...new Set(varsDe(body?.text))];
  const headerVars = header?.format === "TEXT" ? [...new Set(varsDe(header.text))] : [];
  // IMAGE | VIDEO | DOCUMENT: a mídia vai em cada envio (escolhida na tela do disparo)
  const midia = ["IMAGE", "VIDEO", "DOCUMENT"].includes(header?.format) ? header.format : null;
  const status = t.status || "UNKNOWN";
  let motivo = null;
  if ([...bodyVars, ...headerVars].some((v) => !/^\d+$/.test(v))) motivo = "usa variáveis com nome";
  else if (header && header.format && header.format !== "TEXT" && !midia) motivo = `tem ${String(header.format).toLowerCase()} no cabeçalho`;
  else if ((botoes?.buttons || []).some((b) => b.type === "URL" && /\{\{/.test(b.url || ""))) motivo = "tem botão com link variável";
  // O status vem antes do formato: "ainda não aprovado" é a resposta mais útil.
  const motivoStatus = status === "APPROVED" ? null : (MOTIVO_STATUS[status] || `status ${status} na Meta`);
  return {
    name: t.name,
    language: t.language,
    category: t.category,
    status,
    id: t.id || null,
    motivoRecusa: t.rejected_reason && t.rejected_reason !== "NONE"
      ? MOTIVO_RECUSA[t.rejected_reason] || String(t.rejected_reason) : null,
    qualidade: QUALIDADE[t.quality_score?.score] ?? null,
    doSistema: TEMPLATES_SO_DO_SISTEMA.has(t.name),
    header: header?.format === "TEXT" ? header.text : null,
    body: body?.text || "",
    footer: footer?.text || null,
    buttons: (botoes?.buttons || []).map((b) => b.text),
    headerVars: headerVars.length,
    bodyVars: bodyVars.length,
    midia,
    /* Os valores de exemplo que foram mandados junto na aprovação. A tela mostra
       cada um ao lado do campo ("exemplo aprovado: Ipatinga") e usa na prévia
       enquanto o campo está vazio: é o jeito de saber o que a Meta espera em
       cada {{n}} sem abrir o Gerenciador do WhatsApp. */
    exemplo: {
      header: (header?.example?.header_text || []).map(String),
      body: (body?.example?.body_text?.[0] || []).map(String),
    },
    // o texto de volta com {nome}, {unidade}... — para corrigir e submeter de novo
    rascunho: {
      cabecalho: header?.format === "TEXT" ? textoComMarcadores(header.text, header?.example?.header_text || []) : "",
      corpo: textoComMarcadores(body?.text, body?.example?.body_text?.[0] || []),
      rodape: footer?.text || "",
      categoria: t.category === "MARKETING" ? "MARKETING" : "UTILITY",
    },
    suportado: !motivo, // o disparo dá conta do formato
    usavel: status === "APPROVED" && !motivo,
    motivo: motivoStatus || motivo,
  };
}

/* {nome} = primeiro nome, {nome_completo} = como está na ficha, {unidade} e
   {endereco} = os da unidade DELA. Sem estes dois, o template do material com
   endereço ia para Ipatinga e Timóteo com o mesmo endereço digitado à mão. */
const PEDE_ENDERECO = /\{endere[cç]o\}/i;
function preencherDisparo(txt, cli) {
  const nome = String(cli.name || "").trim();
  return String(txt ?? "")
    .replace(/\{nome_completo\}/gi, nome)
    .replace(/\{nome\}/gi, nome.split(/\s+/)[0] || nome)
    .replace(/\{unidade\}/gi, cli.unit || "")
    .replace(/\{endere[cç]o\}/gi, enderecoDaUnidade(cli.unit)?.endereco || "");
}

const PAUSA_ENTRE_ENVIOS_MS = 350;

/* Quem está com a janela de 24h aberta AGORA, e até que horas.

   A janela é contada do lado de cá porque é do lado de cá que ela é conhecida:
   quem abre é a aluna, mandando mensagem, e isso chega pelo webhook e fica em
   WaConversation.lastInboundAt. A Meta não tem endpoint de "essa conversa está
   aberta?" — o que ela faz é aceitar o envio e descartar depois, em silêncio,
   que foi exatamente o buraco de setembro.

   Devolve a hora em que cada janela FECHA, e não um sim/não, para a tela poder
   avisar "fecha em 40 min" — a diferença entre mandar texto livre agora e
   depender de um template aprovado daqui a pouco. (Desde 01/10/2026 a Meta
   cobra também o texto livre, pelo preço de utilidade — a janela deixou de ser
   "de graça", mas continua sendo o único jeito de mandar sem template.) */
async function janelasAbertas() {
  const desde = new Date(Date.now() - 24 * 3600_000);
  const convs = await prisma.waConversation.findMany({
    where: { lastInboundAt: { gte: desde } },
    select: { phone: true, lastInboundAt: true },
  });
  const ultima = new Map(); // chave do telefone → última entrada dela
  for (const c of convs) {
    const k = chaveTelefone(c.phone);
    if (!k || !c.lastInboundAt) continue;
    const t = c.lastInboundAt.getTime();
    if (t > (ultima.get(k) || 0)) ultima.set(k, t);
  }
  const clients = await prisma.client.findMany({ select: { id: true, phone: true } });
  const janelas = [];
  for (const c of clients) {
    const t = ultima.get(chaveTelefone(c.phone));
    if (t) janelas.push({ id: c.id, key: `c:${c.id}`, fechaEm: new Date(t + 24 * 3600_000).toISOString() });
  }
  // leads do funil sem ficha também abrem janela (falaram com o robô)
  const leads = await prisma.lead.findMany({ where: { clientId: null }, select: { id: true, phone: true } });
  for (const l of leads) {
    const t = ultima.get(chaveTelefone(l.phone));
    if (t) janelas.push({ id: null, key: `l:${l.id}`, fechaEm: new Date(t + 24 * 3600_000).toISOString() });
  }
  return janelas;
}

/* Resumo dos últimos disparos: quantas saíram, quantas chegaram e quantas ainda
   estão pendentes de confirmação da Meta. A entrega mora em WaMessage (é lá que
   o webhook escreve), então vem pelo `wamid`. */
async function resumirDisparos(quantos = 6) {
  const ds = await prisma.waDisparo.findMany({
    orderBy: { inicioEm: "desc" },
    take: quantos,
    include: { itens: { select: { situacao: true, wamid: true } } },
  });
  const wamids = ds.flatMap((d) => d.itens.map((i) => i.wamid).filter(Boolean));
  const regs = wamids.length
    ? await prisma.waMessage.findMany({ where: { wamid: { in: wamids } }, select: { wamid: true, status: true } })
    : [];
  const porWamid = new Map(regs.map((r) => [r.wamid, r.status]));
  // sem registro ainda é "enviado": a Meta aceitou, a confirmação vem depois
  const entregaDe = (i) => (i.wamid ? porWamid.get(i.wamid) || "enviado" : null);
  return ds.map((d) => {
    const conta = (f) => d.itens.filter(f).length;
    return {
      id: d.id,
      por: d.por,
      modo: d.modo,
      template: d.template,
      inicioEm: d.inicioEm,
      fimEm: d.fimEm,
      total: d.itens.length,
      enviadas: conta((i) => i.situacao === "enviado"),
      puladas: conta((i) => i.situacao === "pulada"),
      erros: conta((i) => i.situacao === "erro"),
      entregues: conta((i) => ["entregue", "lido"].includes(entregaDe(i))),
      aguardando: conta((i) => i.situacao === "na fila" || i.situacao === "enviando" || entregaDe(i) === "enviado"),
      naoChegaram: conta((i) => i.situacao === "erro" || entregaDe(i) === "falhou"),
    };
  });
}

/* O servidor reiniciou no meio de um disparo: o laço de envio morreu junto com o
   processo. Sem fechar o registro, a tela ficaria para sempre em "já existe um
   disparo em andamento" — e, pior, quem não chegou a receber ficaria
   eternamente "na fila", que é mentira. Vira erro com o motivo escrito, para a
   escola poder selecionar essas alunas e mandar de novo. */
async function fecharDisparosInterrompidos(ids) {
  if (!ids.length) return;
  const r = await prisma.waDisparoItem.updateMany({
    where: { disparoId: { in: ids }, situacao: "na fila" },
    data: { situacao: "erro", motivo: "o servidor reiniciou antes de enviar — não recebeu nada" },
  });
  await prisma.waDisparoItem.updateMany({
    where: { disparoId: { in: ids }, situacao: "enviando" },
    data: { situacao: "erro", motivo: MOTIVO_ENVIO_INCERTO },
  });
  await prisma.waDisparo.updateMany({ where: { id: { in: ids } }, data: { fimEm: new Date() } });
  console.warn(`[wa disparo] ${ids.length} disparo(s) interrompido(s) por reinício — ${r.count} aluna(s) ficaram sem mensagem.`);
}

app.get("/api/wa/disparo/opcoes", wrap(async (req, res) => {
  const cache = await sincronizarTemplates({ forcar: req.query.sync === "1" });
  const todos = cache.lista
    .map(descreverTemplateDisparo)
    .sort((a, b) => Number(b.usavel) - Number(a.usavel) || a.name.localeCompare(b.name));
  const emAndamento = await prisma.waDisparo.findFirst({ where: { fimEm: null }, orderBy: { inicioEm: "desc" }, select: { id: true } });
  // a imagem com que o template foi criado pelo painel: o disparo já abre com ela
  const comMidia = todos.filter((t) => t.midia).map((t) => t.name);
  const midias = comMidia.length
    ? await prisma.waMidia.findMany({ where: { template: { in: comMidia } }, orderBy: { id: "desc" }, select: { id: true, nome: true, mime: true, template: true } })
    : [];
  for (const t of todos) {
    const m = t.midia && midias.find((x) => x.template === t.name);
    t.midiaSalva = m ? { id: m.id, nome: m.nome, mime: m.mime } : null;
  }
  res.json({
    waConfigurado: waConfigured(),
    wabaConfigurada: waTemplatesConfigured(),
    // o que dá para disparar — e o que está esperando a Meta, apagado na lista
    templates: todos.filter((t) => !t.doSistema),
    // as automações: não entram no disparo, mas a escola precisa ver se estão de pé
    templatesSistema: todos.filter((t) => t.doSistema).map((t) => ({
      name: t.name, status: t.status, category: t.category, motivoRecusa: t.motivoRecusa, qualidade: t.qualidade,
      header: t.header, body: t.body, footer: t.footer, buttons: t.buttons, exemplo: t.exemplo,
    })),
    sincronizadoEm: cache.em ? new Date(cache.em).toISOString() : null,
    erroTemplates: cache.erro,
    janelas: await janelasAbertas(),
    // para a prévia de {endereco}: o endereço de cada unidade que tem um
    enderecos: Object.fromEntries(
      (await loadSettings()).units.map((u) => [u, enderecoDaUnidade(u)?.endereco || null]),
    ),
    agora: new Date().toISOString(),
    horarioBom: podeMandarAgora(),
    // para a janela "criar template": o que cada marcador vira e os limites da Meta
    marcadores: Object.fromEntries(Object.entries(MARCADORES).map(([k, d]) => [k, d.desc])),
    limitesTemplate: LIMITES_TEMPLATE,
    emAndamento: emAndamento?.id || null,
    ultimos: await resumirDisparos(),
    campanhas: await campanhasDoDisparo(todos),
    ...(await publicoAvancadoDoDisparo()),
  });
}));

/* Atalho "Usar uma campanha" do disparo (25/11/2026): as campanhas com a
   mensagem do WhatsApp, a situação de cada uma e para quem o disparo é
   sugerido — o mesmo que o botão "Disparar" da tela de Campanhas abre. */
const PUBLICO_DISPARO_CAMPANHA = { novas: "interessadas", alunas: "mensalistas", todas: "tudo" };
async function campanhasDoDisparo(templates) {
  const vs = await prisma.voucher.findMany({ where: { waTemplate: { not: null } }, orderBy: { createdAt: "desc" } });
  if (!vs.length) return [];
  const usos = await prisma.voucherUso.groupBy({ by: ["voucherId"], where: { status: { in: STATUS_QUE_CONTAM } }, _count: { _all: true } });
  const usadosDe = new Map(usos.map((u) => [u.voucherId, u._count._all]));
  const hoje = todayISO();
  return vs.map((v) => {
    const t = templates.find((x) => x.name === v.waTemplate);
    return {
      id: v.id, nome: v.nome, codigo: v.codigo,
      template: v.waTemplate,
      templateUsavel: !!t?.usavel,
      templateSituacao: t ? (t.usavel ? null : t.motivo) : "aguardando a Meta",
      situacao: situacaoCampanha(v, { hoje, usados: usadosDe.get(v.id) || 0 }),
      publico: PUBLICO_DISPARO_CAMPANHA[v.publico] || "todas",
    };
  });
}

/* PÚBLICO AVANÇADO do disparo (25/11/2026): além das fichas, as leads do funil
   que ainda não têm ficha (deixaram o WhatsApp no site, falaram com o robô,
   foram anotadas pela equipe), a etapa/origem do funil de cada ficha e quem
   recebeu disparo nos últimos 30 dias — para não mandar a mesma pessoa duas
   vezes na semana (e não esbarrar no limite de marketing da Meta).
   "Não era lead" (engano, spam) fica fora: não é contato da escola. */
async function publicoAvancadoDoDisparo() {
  const todas = await prisma.lead.findMany({
    select: { id: true, nome: true, phone: true, unit: true, clientId: true, etapa: true, origem: true, canal: true, createdAt: true, perdidaAt: true, motivoPerda: true },
  });
  const leads = todas.filter((l) => !FORA_DAS_CONTAS.includes(l.motivoPerda));
  const desde = new Date(Date.now() - 30 * 24 * 3600_000);
  const recentes = await prisma.waDisparoItem.findMany({
    where: { situacao: "enviado", disparo: { inicioEm: { gte: desde } } },
    select: { clientId: true, leadId: true, disparo: { select: { inicioEm: true } } },
  });
  const recebeuEm = {};
  for (const r of recentes) {
    const k = r.clientId ? `c:${r.clientId}` : r.leadId ? `l:${r.leadId}` : null;
    const t = r.disparo.inicioEm.toISOString();
    if (k && (!recebeuEm[k] || recebeuEm[k] < t)) recebeuEm[k] = t;
  }
  return {
    leadsSemFicha: leads.filter((l) => !l.clientId).map((l) => ({
      id: l.id, nome: l.nome, phone: l.phone, unit: l.unit, etapa: l.etapa, origem: l.origem, canal: l.canal,
      desde: l.createdAt.toISOString().slice(0, 10), perdida: !!l.perdidaAt, motivoPerda: l.motivoPerda,
    })),
    funilDaFicha: Object.fromEntries(leads.filter((l) => l.clientId).map((l) => [l.clientId, { etapa: l.etapa, origem: l.origem, canal: l.canal }])),
    // fichas cuja lead foi dada como perdida, por qualquer motivo: a tela as deixa de fora
    fichasPerdidas: todas.filter((l) => l.clientId && l.perdidaAt).map((l) => l.clientId),
    recebeuDisparoEm: recebeuEm,
  };
}

app.post("/api/wa/disparo", wrap(async (req, res) => {
  if (!waConfigured()) return res.status(400).json({ error: "WhatsApp não configurado no servidor." });
  const aberto = await prisma.waDisparo.findFirst({ where: { fimEm: null }, select: { id: true } });
  if (aberto) return res.status(409).json({ error: "Já existe um disparo em andamento. Espere terminar.", id: aberto.id });

  const { modo, template, texto } = req.body || {};
  const ids = [...new Set((req.body?.clientIds || []).map(Number).filter(Boolean))];
  const leadIds = [...new Set((req.body?.leadIds || []).map(Number).filter(Boolean))];
  if (!ids.length && !leadIds.length) return res.status(400).json({ error: "Escolha pelo menos uma pessoa." });
  if (!["template", "texto"].includes(modo)) return res.status(400).json({ error: "Modo inválido." });

  let tpl = null;
  if (modo === "template") {
    // sincroniza na hora: um template pausado pela Meta há 3 minutos não sai daqui
    const { lista, erro } = await sincronizarTemplates({ forcar: true });
    if (erro && !lista.length) return res.status(502).json({ error: `Não consegui falar com a Meta para conferir o template: ${erro}` });
    const achado = lista.find((t) => t.name === template?.name);
    if (!achado || TEMPLATES_SO_DO_SISTEMA.has(achado.name)) {
      return res.status(400).json({ error: "Template não encontrado na conta do WhatsApp." });
    }
    tpl = descreverTemplateDisparo(achado);
    if (!tpl.usavel) return res.status(400).json({ error: `Este template não pode ser usado no disparo: ${tpl.motivo}.` });
    const hv = template.header || [], bv = template.body || [];
    if (hv.length !== tpl.headerVars || bv.length !== tpl.bodyVars || [...hv, ...bv].some((v) => !String(v || "").trim())) {
      return res.status(400).json({ error: "Preencha todas as variáveis do template." });
    }
    tpl.valoresHeader = hv;
    tpl.valoresBody = bv;
    /* Cabeçalho de mídia: sobe UMA vez para a Meta e o mesmo id vai para
       todas. Feito antes de responder: se a Meta recusar o arquivo, a tela
       fica sabendo na hora, e não com 200 erros iguais depois. */
    if (tpl.midia) {
      const m = Number(template.midiaId) ? await prisma.waMidia.findUnique({ where: { id: Number(template.midiaId) } }) : null;
      if (!m) return res.status(400).json({ error: "Escolha a imagem (ou o arquivo) do cabeçalho do template." });
      if (MIDIAS_CABECALHO[m.mime]?.formato !== tpl.midia) {
        return res.status(400).json({ error: `O cabeçalho deste template pede ${NOME_MIDIA[tpl.midia]}, e o arquivo escolhido é ${NOME_MIDIA[MIDIAS_CABECALHO[m.mime]?.formato] || m.mime}.` });
      }
      try {
        const idMeta = await uploadWaMedia(Buffer.from(m.dados), m.mime, m.nome);
        tpl.headerMidia = { tipo: tpl.midia.toLowerCase(), id: idMeta, filename: m.nome };
      } catch (e) {
        const er = e?.body?.error || {};
        return res.status(502).json({ error: `A Meta não aceitou o arquivo do cabeçalho: ${er.error_user_msg || er.message || e.message}` });
      }
    }
  } else if (!String(texto || "").trim()) {
    return res.status(400).json({ error: "Escreva a mensagem." });
  }

  const clients = ids.length ? await prisma.client.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, phone: true } }) : [];
  // lead que ganhou ficha depois de a tela abrir vai pela ficha (já pode estar na lista)
  const leads = leadIds.length ? await prisma.lead.findMany({ where: { id: { in: leadIds }, clientId: null }, select: { id: true, nome: true, phone: true } }) : [];
  /* O mesmo número uma vez só: a mãe e a filha na mesma ficha de telefone, a
     lead que é a mesma pessoa de uma ex-aluna... Cobrança e marketing por
     mensagem — e duas iguais seguidas parecem spam. Ficha tem preferência. */
  const vistos = new Set();
  const destinos = [];
  for (const d of [
    ...clients.map((c) => ({ clientId: c.id, leadId: null, nome: c.name, phone: c.phone })),
    ...leads.map((l) => ({ clientId: null, leadId: l.id, nome: l.nome, phone: l.phone })),
  ]) {
    const k = chaveTelefone(d.phone);
    if (k && vistos.has(k)) continue;
    if (k) vistos.add(k);
    destinos.push(d);
  }
  if (!destinos.length) return res.status(400).json({ error: "Nenhuma das pessoas escolhidas existe mais." });
  const id = crypto.randomUUID();
  const por = req.admin?.username || "painel";
  // só o que o laço de envio usa: é o que o servidor seguinte precisa para continuar
  const config = {
    modo,
    texto: modo === "texto" ? String(texto).slice(0, 4000) : null,
    tpl: tpl ? {
      name: tpl.name, language: tpl.language, headerMidia: tpl.headerMidia || null,
      valoresHeader: tpl.valoresHeader, valoresBody: tpl.valoresBody,
    } : null,
  };
  await prisma.waDisparo.create({
    data: {
      id,
      por,
      modo,
      template: tpl ? tpl.name : null,
      texto: config.texto,
      config: JSON.stringify(config),
      itens: {
        create: destinos
          .sort((a, b) => a.nome.localeCompare(b.nome))
          .map((d) => ({ clientId: d.clientId, leadId: d.leadId, nome: String(d.nome || "").slice(0, 120), phone: String(d.phone || "").slice(0, 30) })),
      },
    },
  });
  console.log(`[wa disparo] ${id} por ${por}: ${modo}${tpl ? " " + tpl.name : ""} para ${destinos.length} pessoa(s) (${clients.length} ficha(s), ${leads.length} lead(s) sem ficha)`);
  res.json({ id });

  // Daqui em diante a requisição já respondeu: o envio segue sozinho, gravando
  // aluna por aluna — quem acompanha (e quem abrir a tela depois) lê do banco.
  rodarDisparo(id, config).catch((e) => console.error("[wa disparo]", e));
}));

/* DISPARO QUE SOBREVIVE AO DEPLOY (25/11/2026). O laço de envio mora no
   processo do backend; num deploy o Easypanel sobe o container novo e derruba
   o antigo em segundos. Antes, o novo dava erro para todo mundo que ainda
   estava na fila — foi assim que 262 de 294 ficaram sem a Black.

   Agora:
   - cada pessoa é RESERVADA ("na fila" → "enviando") antes do envio, numa
     troca condicional no banco. Só quem conseguiu reservar manda; com dois
     servidores rodando juntos na troca, ninguém recebe duas vezes;
   - o servidor que está sendo desligado (SIGTERM) termina a mensagem que está
     mandando e para de reservar; o que sobrou continua "na fila";
   - o servidor que sobe retoma os disparos abertos a partir da config gravada.
   "enviando" que sobra no fim é de um processo que morreu no meio da chamada à
   Meta: não dá para saber se chegou, então vira erro com isso escrito — nunca
   reenvio às cegas. */
let encerrandoServidor = false;
const disparosNesteProcesso = new Set();
const MOTIVO_ENVIO_INCERTO = "o servidor caiu enquanto mandava — confira se ela recebeu antes de mandar de novo";

async function fecharSeAcabou(id) {
  const pendentes = await prisma.waDisparoItem.count({ where: { disparoId: id, situacao: { in: ["na fila", "enviando"] } } });
  if (pendentes) return false;
  const r = await prisma.waDisparo.updateMany({ where: { id, fimEm: null }, data: { fimEm: new Date() } });
  if (r.count) {
    const s = (await resumirDisparos(5).catch(() => [])).find((d) => d.id === id);
    if (s) console.log(`[wa disparo] ${id} terminou: ${s.enviadas} enviadas, ${s.puladas} puladas, ${s.erros} com erro`);
  }
  return true;
}

async function rodarDisparo(id, { modo, texto, tpl }) {
  if (disparosNesteProcesso.has(id)) return;
  disparosNesteProcesso.add(id);
  try {
    const itens = await prisma.waDisparoItem.findMany({ where: { disparoId: id, situacao: "na fila" }, orderBy: { id: "asc" } });
    // a unidade não fica no item: vem da ficha, para {unidade} e {endereco}
    const fichas = await prisma.client.findMany({ where: { id: { in: itens.map((i) => i.clientId).filter(Boolean) } }, select: { id: true, unit: true } });
    const leadsDoDisparo = await prisma.lead.findMany({ where: { id: { in: itens.map((i) => i.leadId).filter(Boolean) } }, select: { id: true, unit: true } });
    const unidadeDe = new Map([
      ...fichas.map((c) => [`c:${c.id}`, c.unit || ""]),
      ...leadsDoDisparo.map((l) => [`l:${l.id}`, l.unit || ""]),
    ]);
    const pedeEndereco = modo === "texto"
      ? PEDE_ENDERECO.test(texto)
      : [...tpl.valoresHeader, ...tpl.valoresBody].some((v) => PEDE_ENDERECO.test(v));
    for (const it of itens) {
      if (encerrandoServidor) break; // o próximo servidor continua daqui
      const reserva = await prisma.waDisparoItem.updateMany({ where: { id: it.id, situacao: "na fila" }, data: { situacao: "enviando" } });
      if (!reserva.count) continue; // outro servidor já pegou esta pessoa
      const cli = { name: it.nome, unit: unidadeDe.get(it.clientId ? `c:${it.clientId}` : `l:${it.leadId}`) || "" };
      let dados;
      try {
        if (!chaveTelefone(it.phone)) {
          dados = { situacao: "pulada", motivo: "sem telefone válido" };
        } else if (pedeEndereco && !enderecoDaUnidade(cli.unit)) {
          // variável vazia a Meta recusa; e mensagem com endereço em branco é pior
          dados = { situacao: "pulada", motivo: `sem endereço cadastrado para a unidade "${cli.unit || "—"}"` };
        } else if (modo === "template" && [...tpl.valoresHeader, ...tpl.valoresBody].some((v) => !preencherDisparo(v, cli).trim())) {
          dados = { situacao: "pulada", motivo: "uma variável ficou vazia para ela (ficha sem unidade?)" };
        } else if (modo === "texto" && !(await janelaAbertaPara(it.phone))) {
          dados = { situacao: "pulada", motivo: "conversa fechada (só template chega)" };
        } else {
          const r = modo === "texto"
            ? await sendWaText(it.phone, preencherDisparo(texto, cli))
            : await sendWaTemplate(it.phone, tpl.name, {
                lang: tpl.language,
                headerMidia: tpl.headerMidia || null,
                header: tpl.valoresHeader.map((v) => preencherDisparo(v, cli)),
                body: tpl.valoresBody.map((v) => preencherDisparo(v, cli)),
              });
          const kind = modo === "texto" ? "disparo_texto" : `disparo:${tpl.name}`.slice(0, 40);
          await registrarWaEnvio(r, { phone: it.phone, kind });
          dados = { situacao: "enviado", wamid: r?.messages?.[0]?.id || null };
          await new Promise((ok) => setTimeout(ok, PAUSA_ENTRE_ENVIOS_MS));
        }
      } catch (e) {
        dados = {
          situacao: "erro",
          motivo: String(e?.body?.error?.error_data?.details || e?.body?.error?.message || e.message).slice(0, 200),
        };
        console.warn(`[wa disparo] ${it.nome} (${it.phone}): ${dados.motivo}`);
      }
      await prisma.waDisparoItem.update({ where: { id: it.id }, data: dados });
    }
  } finally {
    disparosNesteProcesso.delete(id);
    if (encerrandoServidor) {
      console.warn(`[wa disparo] ${id}: servidor desligando — o que falta continua no próximo.`);
    } else {
      // pessoa reservada por um servidor que já morreu: a chamada à Meta pode ter saído
      await prisma.waDisparoItem.updateMany({ where: { disparoId: id, situacao: "enviando" }, data: { situacao: "erro", motivo: MOTIVO_ENVIO_INCERTO } }).catch(() => {});
      await fecharSeAcabou(id).catch((e) => console.error("[wa disparo] ao fechar", e.message));
    }
  }
}

/* No boot: continua os disparos que ficaram abertos. Disparo antigo, sem
   config gravada, não tem como continuar — fecha como antes, com erro escrito
   para a escola selecionar quem faltou e mandar de novo. Também não continua
   o que começou há mais de 6h (servidor parado de madrugada, por exemplo):
   promoção chegando no dia seguinte, fora de hora, é pior que erro visível. */
const RETOMAR_ATE_MS = 6 * 3600_000;
async function retomarDisparos() {
  const abertos = await prisma.waDisparo.findMany({ where: { fimEm: null }, select: { id: true, config: true, inicioEm: true } });
  for (const d of abertos) {
    let config = null;
    try { config = d.config ? JSON.parse(d.config) : null; } catch {}
    if (!config || !waConfigured() || Date.now() - d.inicioEm.getTime() > RETOMAR_ATE_MS) {
      await fecharDisparosInterrompidos([d.id]);
      continue;
    }
    const falta = await prisma.waDisparoItem.count({ where: { disparoId: d.id, situacao: { in: ["na fila", "enviando"] } } });
    console.warn(`[wa disparo] ${d.id}: retomando depois do reinício — ${falta} pessoa(s) ainda na fila.`);
    rodarDisparo(d.id, config).catch((e) => console.error("[wa disparo] retomada", e));
  }
}

/* Desligamento (deploy, restart): para de reservar gente nova, espera a
   mensagem em curso terminar (até 7s — o Docker mata em 10s) e sai. */
for (const sinal of ["SIGTERM", "SIGINT"]) {
  process.once(sinal, async () => {
    encerrandoServidor = true;
    const t0 = Date.now();
    while (disparosNesteProcesso.size && Date.now() - t0 < 7000) await new Promise((ok) => setTimeout(ok, 100));
    process.exit(0);
  });
}

/* Andamento + ENTREGA de verdade.

   `situacao` é o que o servidor fez (mandou, pulou, deu erro) e sai do próprio
   registro do disparo; `entrega` é o que a Meta confirmou depois, e vem de
   WaMessage, que o webhook de status atualiza. "Aceita pela Meta" não é
   "chegou": a tela mostra os dois separados justamente porque confundir um com
   o outro foi o que deixou 88 cobranças invisíveis em setembro. */
app.get("/api/wa/disparo/:id", wrap(async (req, res) => {
  const d = await prisma.waDisparo.findUnique({
    where: { id: req.params.id },
    include: { itens: { orderBy: { id: "asc" } } },
  });
  if (!d) return res.status(404).json({ error: "Disparo não encontrado." });
  const wamids = d.itens.map((i) => i.wamid).filter(Boolean);
  const regs = wamids.length
    ? await prisma.waMessage.findMany({ where: { wamid: { in: wamids } }, select: { wamid: true, status: true, errorCode: true, errorMsg: true } })
    : [];
  const porWamid = new Map(regs.map((r) => [r.wamid, r]));
  res.json({
    id: d.id,
    por: d.por,
    modo: d.modo,
    template: d.template,
    texto: d.texto,
    inicioEm: d.inicioEm,
    fimEm: d.fimEm,
    sincronizadoEm: new Date().toISOString(),
    itens: d.itens.map((i) => {
      const r = i.wamid ? porWamid.get(i.wamid) : null;
      return {
        clientId: i.clientId,
        leadId: i.leadId,
        nome: i.nome,
        phone: i.phone,
        situacao: i.situacao,
        motivo: i.motivo,
        // sem registro ainda é "enviado": a Meta aceitou, a confirmação vem depois
        entrega: i.wamid ? (r?.status || "enviado") : null,
        erroEntrega: r?.errorCode ? `${r.errorCode} ${r.errorMsg || ""}`.trim() : null,
      };
    }),
  });
}));

/* ---------- CRIAR TEMPLATE PELO PAINEL ----------

   Texto livre só chega a quem falou com a escola nas últimas 24h; para o resto
   é template. Antes, template novo dependia de alguém rodar um script; agora a
   Inêz escreve na tela e o sistema confere as regras da Meta (waTemplateRegras)
   e submete. A aprovação é da Meta — minutos, às vezes até 24h — e chega pelo
   webhook ou pela própria tela, que resincroniza enquanto houver template
   esperando.

   `conferir` não grava nada: responde enquanto ela digita, com os mesmos
   erros que a submissão daria. */
app.post("/api/wa/templates/conferir", wrap(async (req, res) => {
  const { lista } = await sincronizarTemplates();
  const r = montarTemplate(req.body || {}, lista);
  res.json({ name: r.payload.name, erros: r.erros, avisos: r.avisos, previa: r.previa });
}));

app.post("/api/wa/templates", wrap(async (req, res) => {
  if (!waTemplatesConfigured()) return res.status(400).json({ error: "A conta do WhatsApp (WA_WABA_ID) não está configurada no servidor." });
  // lista fresca: o nome pode ter sido usado há um minuto no Gerenciador da Meta
  const { lista, erro } = await sincronizarTemplates({ forcar: true });
  if (erro && !lista.length) return res.status(502).json({ error: `Não consegui falar com a Meta: ${erro}` });
  const por = req.admin?.username || "painel";
  /* Cabeçalho de mídia: o arquivo (já no banco) vai como EXEMPLO para a
     Meta pela API de upload do app, que devolve o handle do template. */
  const entrada = { ...(req.body || {}) };
  let midia = null;
  if (Number(entrada.midiaId)) {
    midia = await prisma.waMidia.findUnique({ where: { id: Number(entrada.midiaId) } });
    if (!midia) return res.status(400).json({ error: "A imagem do cabeçalho não foi encontrada. Escolha de novo." });
    entrada.midiaTipo = MIDIAS_CABECALHO[midia.mime]?.formato || null;
  } else {
    entrada.midiaTipo = null;
  }
  let r = montarTemplate(entrada, lista);
  if (r.erros.length) return res.status(400).json({ error: r.erros[0], erros: r.erros });
  if (midia) {
    try {
      entrada.midiaHandle = await uploadWaExemploTemplate(Buffer.from(midia.dados), midia.mime, midia.nome);
    } catch (e) {
      const er = e?.body?.error || {};
      return res.status(502).json({ error: `Não consegui mandar a imagem de exemplo para a Meta: ${er.error_user_msg || er.message || e.message}` });
    }
    r = montarTemplate(entrada, lista);
  }
  try {
    const criado = await createWaTemplate(r.payload);
    if (midia) await prisma.waMidia.update({ where: { id: midia.id }, data: { template: r.payload.name } }).catch(() => {});
    console.log(`[wa templates] ${r.payload.name} (${r.payload.category}) submetido por ${por}: ${criado?.status || "PENDING"} (id ${criado?.id || "?"})`);
    /* Criado a partir de uma campanha: fica ligado a ela, para a tela de
       Campanhas mostrar a aprovação e oferecer o disparo. Falhar aqui não
       desfaz o template, que já está na Meta. */
    const voucherId = Number(req.body?.voucherId) || null;
    if (voucherId) {
      await prisma.voucher.update({ where: { id: voucherId }, data: { waTemplate: r.payload.name } })
        .catch((e) => console.warn(`[wa templates] ${r.payload.name}: não liguei à campanha ${voucherId} — ${e.message}`));
    }
    cacheTemplates.em = 0;
    await sincronizarTemplates({ forcar: true });
    res.json({ name: r.payload.name, status: criado?.status || "PENDING", category: criado?.category || r.payload.category, avisos: r.avisos });
  } catch (e) {
    const er = e?.body?.error || {};
    const msg = [er.error_user_title, er.error_user_msg].filter(Boolean).join(": ") || er.message || e.message;
    console.warn(`[wa templates] ${r.payload.name} recusado na submissão: ${msg}`);
    res.status(400).json({ error: `A Meta não aceitou: ${msg}` });
  }
}));

/* Arquivo do cabeçalho (imagem, vídeo ou PDF). Fica guardado no banco: serve
   de exemplo na criação do template e é reenviado à Meta a cada disparo. */
const NOME_MIDIA = { IMAGE: "uma imagem", VIDEO: "um vídeo", DOCUMENT: "um PDF" };
app.post("/api/wa/midia", (req, res, next) => midiaUpload.single("arquivo")(req, res, (err) => {
  if (err) return res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "Arquivo grande demais (máximo 16 MB)." : err.message });
  next();
}), wrap(async (req, res) => {
  const f = req.file;
  if (!f) return res.status(400).json({ error: "Envie uma imagem JPG ou PNG, um vídeo MP4 ou um PDF." });
  const regra = MIDIAS_CABECALHO[f.mimetype];
  if (f.size > regra.max) return res.status(400).json({ error: `Arquivo grande demais: a Meta aceita até ${Math.round(regra.max / 1024 / 1024)} MB para ${NOME_MIDIA[regra.formato].replace(/^um[a]? /, "")}.` });
  const nome = String(f.originalname || "arquivo").replace(/[^\w.\- ]+/g, "_").slice(0, 200);
  const m = await prisma.waMidia.create({
    data: { nome, mime: f.mimetype, tamanho: f.size, dados: f.buffer, por: req.admin?.username || null },
    select: { id: true, nome: true, mime: true, tamanho: true },
  });
  res.json({ ...m, tipo: regra.formato });
}));

app.get("/api/wa/midia/:id", wrap(async (req, res) => {
  const m = await prisma.waMidia.findUnique({ where: { id: Number(req.params.id) || 0 } });
  if (!m) return res.status(404).json({ error: "Arquivo não encontrado." });
  res.setHeader("Content-Type", m.mime);
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.end(Buffer.from(m.dados));
}));

// Histórico: os últimos disparos, para reabrir o de ontem e ver quem ficou faltando.
app.get("/api/wa/disparos", wrap(async (_req, res) => {
  res.json({ disparos: await resumirDisparos(12) });
}));

/* GASTO COM A META (25/11/2026). Duas respostas na mesma tela:
   - REAL: o que a Meta cobrou, por dia e categoria (pricing_analytics da WABA).
     Ela mesma chama de aproximado; a fatura é que vale. Não diz de qual disparo
     veio cada centavo — só o total do dia por categoria.
   - POR DISPARO (estimado): mensagens cobradas de cada disparo × o preço médio
     que a Meta cobrou por mensagem daquela categoria. "Cobrada" é o que o
     webhook de status disse; mensagem antiga, sem esse aviso, conta como
     cobrada se foi template e chegou (entregue/lida) — é a regra da Meta.
   O que sobra do real depois dos disparos é dos avisos automáticos e do robô.

   Dia é o dia de Brasília. A Meta devolve baldes diários; o meio do balde
   cai no dia certo seja o balde em UTC ou no fuso da conta. */
const FUSO_BR_MS = 3 * 3600_000; // America/Sao_Paulo, sem horário de verão
const inicioDiaBR = (iso) => Date.parse(`${iso}T00:00:00Z`) + FUSO_BR_MS;
const cacheGasto = new Map(); // "de|ate" → { em, valor }
const GASTO_TTL_MS = 10 * 60_000;

async function gastoRealMeta(deMs, ateMs) {
  const chave = `${deMs}|${ateMs}`;
  const c = cacheGasto.get(chave);
  if (c && Date.now() - c.em < GASTO_TTL_MS) return c.valor;
  const valor = await getWaPricingAnalytics(deMs / 1000, ateMs / 1000);
  cacheGasto.set(chave, { em: Date.now(), valor });
  if (cacheGasto.size > 30) cacheGasto.delete(cacheGasto.keys().next().value);
  return valor;
}

app.get("/api/wa/gasto", wrap(async (req, res) => {
  const hoje = todayISO();
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const ate = ok(req.query.ate) && req.query.ate <= hoje ? req.query.ate : hoje;
  const de = ok(req.query.de) && req.query.de <= ate ? req.query.de : `${ate.slice(0, 8)}01`;
  const deMs = inicioDiaBR(de);
  const fimMs = Math.min(inicioDiaBR(ate) + 86400_000, Date.now());
  if (fimMs - deMs > 366 * 86400_000) return res.status(400).json({ error: "A Meta só guarda um ano: escolha um período menor." });
  /* O preço médio sai de pelo menos 90 dias: num período curto, sem nenhuma
     mensagem de marketing paga, não haveria preço para estimar o disparo. */
  const buscaDeMs = Math.min(deMs, fimMs - 90 * 86400_000);

  let real = null, moeda = null, erro = null;
  const preco = {}; // categoria → preço médio por mensagem paga
  if (!waTemplatesConfigured()) erro = "A conta do WhatsApp (WA_WABA_ID/WA_TOKEN) não está configurada no servidor.";
  else {
    try {
      const r = await gastoRealMeta(buscaDeMs, fimMs);
      moeda = r.moeda;
      const precoJanela = {}, precoPeriodo = {};
      const porCat = {}, porDia = {};
      let total = 0, volume = 0, volumePago = 0;
      for (const p of r.pontos) {
        const cat = String(p.pricing_category || "OUTRA").toUpperCase();
        const pago = String(p.pricing_type || "").toUpperCase() === "REGULAR";
        const custo = Number(p.cost) || 0, vol = Number(p.volume) || 0;
        const soma = (o) => { o[cat] ??= { custo: 0, volume: 0 }; o[cat].custo += custo; o[cat].volume += pago ? vol : 0; };
        soma(precoJanela);
        const meio = ((Number(p.start) + Number(p.end)) / 2) * 1000;
        if (meio < deMs || meio >= fimMs) continue;
        soma(precoPeriodo);
        const dia = diaBR(meio);
        porDia[dia] ??= { dia, custo: 0, volume: 0, porCategoria: {} };
        porDia[dia].custo += custo;
        porDia[dia].volume += vol;
        porDia[dia].porCategoria[cat] = (porDia[dia].porCategoria[cat] || 0) + custo;
        porCat[cat] ??= { categoria: cat, custo: 0, volume: 0, volumePago: 0, volumeGratis: 0 };
        porCat[cat].custo += custo;
        porCat[cat].volume += vol;
        porCat[cat][pago ? "volumePago" : "volumeGratis"] += vol;
        total += custo; volume += vol; if (pago) volumePago += vol;
      }
      for (const cat of new Set([...Object.keys(precoJanela), ...Object.keys(precoPeriodo)])) {
        const fonte = precoPeriodo[cat]?.volume ? precoPeriodo[cat] : precoJanela[cat];
        if (fonte?.volume) preco[cat] = fonte.custo / fonte.volume;
      }
      real = {
        total, volume, volumePago,
        porCategoria: Object.values(porCat).map((c) => ({ ...c, precoMedio: preco[c.categoria] ?? null })).sort((a, b) => b.custo - a.custo),
        porDia: Object.values(porDia).sort((a, b) => a.dia.localeCompare(b.dia)),
      };
    } catch (e) {
      erro = String(e?.body?.error?.message || e.message).slice(0, 300);
      console.warn(`[wa gasto] Meta não respondeu: ${erro}`);
    }
  }

  // categoria de cada template: a que a Meta deu (pode ter reclassificado)
  const { lista } = await sincronizarTemplates();
  const catTemplate = new Map(lista.map((t) => [t.name, String(t.category || "").toUpperCase()]));
  const estimar = (n, cat) => (preco[cat] != null ? n * preco[cat] : null);

  const ds = await prisma.waDisparo.findMany({
    where: { inicioEm: { gte: new Date(deMs), lt: new Date(fimMs) } },
    orderBy: { inicioEm: "desc" },
    include: { itens: { where: { situacao: "enviado" }, select: { wamid: true } } },
  });
  const wamids = ds.flatMap((d) => d.itens.map((i) => i.wamid).filter(Boolean));
  const regs = wamids.length
    ? await prisma.waMessage.findMany({ where: { wamid: { in: wamids } }, select: { wamid: true, status: true, cobrada: true, categoria: true } })
    : [];
  const reg = new Map(regs.map((r) => [r.wamid, r]));
  const disparos = ds.map((d) => {
    let cobradas = 0, confirmadas = 0, catMeta = null;
    for (const i of d.itens) {
      const r = i.wamid && reg.get(i.wamid);
      if (r?.categoria) catMeta = r.categoria.toUpperCase();
      if (r?.cobrada === true) { cobradas++; confirmadas++; }
      else if (r?.cobrada == null && d.modo === "template" && ["entregue", "lido"].includes(r?.status)) cobradas++;
    }
    const categoria = catMeta || (d.modo === "template" ? catTemplate.get(d.template) || null : "SERVICE");
    return {
      id: d.id, inicioEm: d.inicioEm, por: d.por, modo: d.modo, template: d.template,
      categoria, enviadas: d.itens.length, cobradas, confirmadas,
      estimado: cobradas ? estimar(cobradas, categoria) : 0,
    };
  });

  // avisos automáticos (cobrança, lembrete, aniversário…): só o que o webhook confirmou
  const autos = await prisma.waMessage.groupBy({
    by: ["kind", "categoria"],
    where: { sentAt: { gte: new Date(deMs), lt: new Date(fimMs) }, NOT: { kind: { startsWith: "disparo" } } },
    _count: { _all: true },
  });
  const autosCobradas = await prisma.waMessage.groupBy({
    by: ["kind", "categoria"],
    where: { sentAt: { gte: new Date(deMs), lt: new Date(fimMs) }, NOT: { kind: { startsWith: "disparo" } }, cobrada: true },
    _count: { _all: true },
  });
  const automaticos = {};
  for (const a of autos) {
    automaticos[a.kind] ??= { kind: a.kind, enviadas: 0, cobradas: 0, estimado: 0 };
    automaticos[a.kind].enviadas += a._count._all;
  }
  for (const a of autosCobradas) {
    const cat = String(a.categoria || "").toUpperCase();
    automaticos[a.kind].cobradas += a._count._all;
    const v = estimar(a._count._all, cat);
    automaticos[a.kind].estimado = automaticos[a.kind].estimado == null || v == null ? null : automaticos[a.kind].estimado + v;
  }

  const somaDisparos = disparos.reduce((s, d) => s + (d.estimado || 0), 0);
  res.json({
    de, ate, moeda, erro, real,
    precoMedio: preco,
    disparos,
    somaDisparos,
    automaticos: Object.values(automaticos).sort((a, b) => b.enviadas - a.enviadas),
    // o que a Meta cobrou e não é de disparo: avisos automáticos, robô, Pix
    restante: real ? Math.max(0, real.total - somaDisparos) : null,
    consultadoEm: new Date().toISOString(),
  });
}));

/* ---------- Fluxo de agendamento pelo WhatsApp ---------- */
const DOW_PT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
function fmtSlotBR(s) {
  const d = new Date(s.date + "T00:00");
  const [, m, day] = s.date.split("-");
  return `${DOW_PT[d.getDay()]} ${day}/${m} às ${s.time}`;
}
// Só o dia — título da lista do WhatsApp tem limite de 24 caracteres,
// então a hora e as vagas vão na descrição.
function fmtSlotDia(s) {
  const d = new Date(s.date + "T00:00");
  const [, m, day] = s.date.split("-");
  return `${DOW_PT[d.getDay()]} ${day}/${m}`;
}
/* `registro` só é passado quando a mensagem parte da ESCOLA ({ kind, invoiceId }).
   Resposta dentro da conversa não entra em WaMessage: aquilo a Meta entrega
   sempre, e encher a tabela com isso esconderia a falha que interessa.

   Atenção ao ler o log: "[wa] respondido para X" significa que a Meta ACEITOU a
   chamada, não que a aluna recebeu. Quem sabe da entrega é o webhook de status. */
async function waSend(to, text, registro) {
  try {
    const r = await sendWaText(to, text);
    console.log(`[wa] respondido para ${to}`);
    if (registro) await registrarWaEnvio(r, { phone: to, ...registro });
    return r;
  } catch (e) { console.error("[wa send]", e.message, e.body || ""); return null; }
}
async function waButtons(to, body, buttons) {
  try { await sendWaButtons(to, body, buttons); console.log(`[wa] botões para ${to}`); }
  catch (e) { console.error("[wa send]", e.message, e.body || ""); }
}
async function waList(to, body, buttonText, rows) {
  try { await sendWaList(to, body, buttonText, rows); console.log(`[wa] lista para ${to}`); }
  catch (e) { console.error("[wa send]", e.message, e.body || ""); }
}
// menu de unidades: botões se couber (≤3), senão lista
async function sendUnitMenu(to, body) {
  const us = SETTINGS.units;
  if (us.length <= 3) return waButtons(to, body, us.map((u) => ({ id: "unit:" + u, title: u })));
  return waList(to, body, "Escolher unidade", us.map((u) => ({ id: "unit:" + u, title: u })));
}
const unitsMenu = () => SETTINGS.units.map((u, i) => `${i + 1}️⃣ ${u}`).join("\n");
function parseUnitChoice(body) {
  const us = SETTINGS.units;
  const n = parseInt(body, 10);
  if (n >= 1 && n <= us.length) return us[n - 1];
  const low = body.toLowerCase();
  return us.find((u) => low.includes(u.toLowerCase())) || null;
}
/* Horários da unidade, com a lotação de cada turma.

   Duas coisas mudaram aqui em 01/09/2026:

   1. HORÁRIO QUE JÁ PASSOU NÃO APARECE. A lista era filtrada só por data, então
      quem escrevia às 15h continuava vendo a turma das 9h de HOJE — escolhia,
      confirmava, pagava e só depois descobria que a aula tinha sido de manhã.
      Agora o corte de hoje é pelo RELÓGIO (de Brasília, não o do servidor), com
      uma folga de ANTECEDENCIA_MIN para ninguém reservar uma aula que começa em
      dez minutos do outro lado da cidade. Amanhã em diante nada é cortado: a
      regra é sobre a hora do contato, e só vale para o dia de hoje.

   2. A LOTAÇÃO VAI JUNTO. Antes a turma cheia simplesmente sumia da lista, o
      que faz a escola parecer vazia quando é o contrário. Devolvemos todas —
      inclusive as esgotadas, marcadas — para o bot poder dizer quantas alunas
      já há em cada turma e quais estão na última vaga. */
async function waAvailableSlots(unit) {
  const agora = agoraBR();                 // 'YYYY-MM-DDTHH:MM:SS' no fuso da aluna
  const t = agora.slice(0, 10);
  const corte = horaDeCorte(agora.slice(11, 16));

  const [slots, bookings] = await Promise.all([
    prisma.slot.findMany({ where: { unit, date: { gte: t } } }),
    prisma.booking.findMany({ where: { status: { not: "cancelada" }, date: { gte: t } } }),
  ]);
  const occ = {};
  bookings.forEach((b) => { occ[b.slotId] = (occ[b.slotId] || 0) + 1; });

  return slots
    .map((s) => ({ ...s, time: hhmm(s.time) || String(s.time || "").slice(0, 5) }))
    // feriado não é oferecido no WhatsApp: a escola não abre naquele dia;
    // turma fechada pela escola, também não (nem como "esgotada")
    .filter((s) => !feriadoNoDia(s.date, s.unit) && !turmaFechada(s))
    .filter((s) => slotAindaDaTempo(s, t, corte))
    .map((s) => {
      const capacidade = s.capacity || 1;
      const alunas = occ[s.id] || 0;
      return { ...s, alunas, capacidade, vagas: Math.max(0, capacidade - alunas), esgotada: alunas >= capacidade };
    })
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// Descrição da linha na lista do WhatsApp (hora + lotação) — ver waFluxo.js
const waDescricaoSlot = (s) => descricaoDaTurma(s);
/* Reserva provisória do WhatsApp: a vaga fica SEGURADA por HOLD_MIN minutos
   enquanto a aluna paga a 1ª mensalidade. Combinado com a Inêz em 30/08/2026 —
   antes disso a conversa reservava sem pagar nada, e conversa abandonada tirava
   a vaga de quem ia pagar.

   O prazo era de 1 HORA até 02/09/2026, quando o Vitor cortou para 10 minutos.
   Pix cai em segundos: o que a hora inteira segurava, na prática, era a vaga
   parada esperando quem já tinha desistido — enquanto a próxima aluna via a
   turma como lotada.

   O prazo curto só é seguro por causa da rede de proteção que já existia, e ela
   não pode ser removida junto com o prazo: quem paga DEPOIS de o prazo estourar
   não perde o dinheiro. `confirmarPagamentoPorTxid` é consultado antes de a
   vaga sair e de novo quando o pagamento chega — se ainda houver lugar na
   turma, a aula volta; se não houver, o pagamento fica registrado e a Inêz
   remarca. Sem isso, 10 minutos seria só um jeito rápido de cobrar de alguém e
   não entregar a vaga.

   A HOLD_AVISO_MIN minutos do fim, o bot dá o último toque e oferece reenviar o
   Pix. Três minutos, não trinta: no prazo de dez, um lembrete cedo demais chega
   colado na mensagem do Pix e vira cobrança.

   Os números e a decisão de "expirar / avisar / esperar" moram em waFluxo.js,
   onde têm teste — a relação entre o prazo, o aviso e o intervalo da varredura
   quebra em silêncio quando um dos três muda sozinho. */

/* Cadastro feito pela conversa do WhatsApp.

   O CPF é a chave: a conversa começa perguntando por ele justamente para não
   criar uma segunda ficha de quem já é da casa (o mesmo nome escrito de dois
   jeitos criava duas alunas, e o histórico ficava partido ao meio). Quem já
   existe é COMPLETADA — os campos vazios da ficha antiga recebem o que ela
   digitou agora, mas nada que já estava preenchido é sobrescrito: a ficha do
   painel foi conferida por gente, a da conversa não.

   `origem: "whatsapp"` é o que faz o painel mostrar "Cadastro via WhatsApp".
   Serve de aviso: esses dados vieram digitados do outro lado, sem revisão. */
async function upsertClienteWa({ nome, phone, cpf, email, birthday, unit }) {
  const name = padronizarNome(nome);
  const cpfDigits = onlyDigits(cpf);
  return withEnrollment(prisma, async db => {
    const existente = await findEnrollment(db, { cpf: cpfDigits, name, phone, unit });
    if (existente) {
      const patch = {};
      if (phone && !existente.phone) patch.phone = phone;
      if (email && !existente.email) patch.email = email;
      if (birthday && !existente.birthday) patch.birthday = birthday;
      if (unit && !existente.unit) patch.unit = unit;
      // a ex-aluna que volta pelo robô não teve o cadastro feito aqui (volta.js)
      if (!existente.origem && !ehExAluna(existente)) patch.origem = "whatsapp";
      if (!Object.keys(patch).length) return existente;
      return db.client.update({ where: { id: existente.id }, data: patch });
    }
    // sem etiqueta: "Lead" saiu do sistema (ver VALID_TAGS lá em cima)
    return db.client.create({
      data: {
        name, phone: phone || "", email: email || null, cpf: cpfDigits || null,
        unit: unit || UNITS[0], tags: "[]", firstClass: true, origem: "whatsapp",
        status: "lead",
      },
    });
  });
}

/* Cria a reserva da 1ª aula já como pagamento de matrícula: o valor é a 1ª
   MENSALIDADE do plano escolhido (é ela que matricula a aluna — ver
   registrarMatriculaPaga), e o plano fica guardado no cadastro como INTENÇÃO,
   exatamente como faz a tela da matrícula no site.

   A ficha já existe quando chegamos aqui: ela nasceu no passo do cadastro, antes
   da reserva, porque é o CPF DELA que o Sicredi usa para emitir o Pix. */
/* Os demais horários da semana da matrícula (plano 2x a 4x), cada um segurado
   junto com o da 1ª aula. Usado pelo site e pelo WhatsApp — as duas portas de
   matrícula seguram os horários do mesmo jeito.

   Valor 0: o Pix é um só, na reserva da 1ª aula. Quando o pagamento cai,
   registrarMatriculaPaga confirma todos e monta a grade de 12 meses com eles.
   Horário que lotou, virou feriado, é de outra semana ou se sobrepõe a outro
   dela no mesmo dia fica de fora — a cobrança lista só os que entraram, e o
   que faltar vira aviso na ficha quando o pagamento cai. */
async function segurarHorariosExtras({ clientId, clientName, phone }, slot, extraSlotIds, freq) {
  const extras = [];
  const extraSlots = [];
  const ids = [...new Set((extraSlotIds || []).map(Number).filter((id) => id && id !== slot.id))].slice(0, Math.max(0, freq - 1));
  for (const id of ids) {
    const s = await prisma.slot.findUnique({ where: { id } });
    if (!s || s.unit !== slot.unit || !mesmaSemana(s.date, slot.date) || feriadoNoDia(s.date, s.unit)) continue;
    if ([slot, ...extraSlots].some((j) => j.date === s.date && haChoque(hhmm(j.time), hhmm(s.time)))) continue;
    if (semVaga(s, await occupancy(s.id))) continue;
    extras.push(await prisma.booking.create({
      data: {
        clientId,
        clientName,
        phone: phone || "",
        unit: s.unit,
        date: s.date,
        time: s.time,
        prof: s.prof,
        slotId: s.id,
        status: "aguardando",
        value: 0,
        taxaMatricula: null,
        paymentMethod: MARCA_MATRICULA,
        holdUntil: new Date(Date.now() + HOLD_MIN * 60_000),
      },
    }));
    extraSlots.push(s);
  }
  return { extras, extraSlots };
}

/* `pagamento` (opcional): o 1º pagamento já calculado com o código de promoção
   (primeiroPagamentoComVoucher). Sem ele, o valor de sempre. */
async function createWaBooking(client, slot, { weeklyFreq, extraSlotIds = [], pagamento = null }) {
  const isAvulso = weeklyFreq === "avulso";
  // A aluna do WhatsApp entra como FIXO, então os quatro planos valem aqui
  const freq = freqDoPlano(weeklyFreq);
  /* Ex-aluna voltando (volta.js): só a mensalidade, sem taxa, e a ficha
     continua ex-aluna até o Pix cair. A intenção é conferida ANTES da reserva
     (plano 1x a 4x), e o começo da volta é marcado antes de ela nascer. */
  const volta = ehExAluna(client) && !isAvulso;
  const intencao = volta ? intencaoDaVolta(client, { freq, tipo: "fixo", agora: new Date() }) : null;
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id, clientName: client.name, phone: client.phone || "", unit: slot.unit,
      date: slot.date, time: slot.time, prof: slot.prof, slotId: slot.id,
      status: "aguardando",
      // Se avulso, cobra apenas o valor da aula avulsa sem taxa de matrícula
      value: pagamento ? pagamento.total
        : isAvulso ? (Number(SETTINGS.valorAvulsa) || 40) : volta ? valorDoPlano(freq) : valorPrimeiroPagamento(freq),
      taxaMatricula: isAvulso || volta ? null : ((pagamento ? pagamento.taxa : taxaMatriculaAtual()) || null),
      paymentMethod: isAvulso ? "Aula Avulsa" : MARCA_MATRICULA,
      holdUntil: new Date(Date.now() + HOLD_MIN * 60_000),
    },
  });

  const { extras, extraSlots } = isAvulso
    ? { extras: [], extraSlots: [] }
    : await segurarHorariosExtras({ clientId: client.id, clientName: client.name, phone: client.phone }, slot, extraSlotIds, freq);

  const atualizado = await prisma.client.update({
    where: { id: client.id },
    data: intencao || (isAvulso ? {
      status: "lead",
      matriculaStatus: "nao_aplica",
      trialDate: slot.date,
      plan: "avulso",
      weeklyFreq: null,
      unit: client.unit || slot.unit,
    } : {
      status: "lead",
      matriculaStatus: "pendente",
      trialDate: slot.date,
      weeklyFreq: freq,
      mensalistaTipo: "fixo",
      unit: client.unit || slot.unit,
    }),
  });
  return { booking, extras, extraSlots, client: atualizado };
}

/* Libera a vaga de uma reserva cujo prazo estourou. Não é cancelamento de aula:
   é a reserva que nunca chegou a existir de verdade, porque não foi paga. */
async function expirarReservaWa(booking) {
  const { count } = await prisma.booking.updateMany({
    where: { id: booking.id, status: "aguardando", paid: false },
    data: { status: "cancelada", holdUntil: null, absenceReason: "Reserva não paga no prazo — vaga liberada" },
  });
  if (!count) return; // paga ou cancelada enquanto a rodada corria
  const cli = await clientForPanelBooking(prisma, booking);
  // Os horários adicionais vencem junto com a reserva da mesma ficha.
  if (cli) await prisma.booking.updateMany({
    where: {
      ...bookingWhere(cli),
      paymentMethod: MARCA_MATRICULA,
      status: "aguardando",
      AND: [{ OR: [{ holdUntil: null }, { holdUntil: { lte: new Date(Date.now() + 60_000) } }] }],
    },
    data: { status: "cancelada", holdUntil: null, absenceReason: "Reserva não paga no prazo — vaga liberada" },
  });
  // A ex-aluna que tentou voltar e não pagou continua ex-aluna (volta.js), não vira lead.
  if (cli && !ehExAluna(cli) && cli.matriculaStatus !== "paga" && cli.matriculaStatus !== "convertida" && cli.plan !== "mensalista") {
    await prisma.client.update({
      where: { id: cli.id },
      data: { status: "lead", firstClass: false },
    });
  }
  await prisma.waConversation.updateMany({
    where: { bookingId: booking.id },
    // A reserva caiu: a conversa volta ao zero inteira (ver CONVERSA_ZERADA).
    // Guardar o cadastro pela metade daqui só serviria para a próxima conversa
    // herdar um horário que já não existe.
    data: { ...CONVERSA_ZERADA },
  });
  if (booking.phone) {
    await waSend(booking.phone, textoHoldExpirado({
      nome: booking.clientName,
      quando: fmtSlotBR({ date: booking.date, time: booking.time }),
    }));
  }
  console.log(`[wa hold] reserva ${booking.id} (${booking.clientName}) expirou — vaga liberada e cliente mantido como lead.`);
}

/* Rodada das reservas seguradas: cutuca quem está a HOLD_AVISO_MIN do fim e
   libera quem passou do prazo. Só olha reserva com holdUntil, então nada do
   painel ou do site entra aqui.

   Roda de MINUTO em minuto. Rodava de 5 em 5 quando o prazo era de uma hora, e
   os dois números andam juntos: num prazo de 10 minutos, uma rodada de 5
   soltaria a vaga com até metade do prazo de atraso e faria o aviso dos 3
   minutos sair ora aos 5, ora nunca. A varredura é uma consulta por minuto num
   índice de holdUntil — barata o bastante para não valer a pena economizar. */
async function rodadaReservasSeguradas() {
  const agora = new Date();
  const pendentes = await prisma.booking.findMany({
    where: { holdUntil: { not: null }, paid: false, status: "aguardando" },
  });
  for (const b of pendentes) {
    // Expirar, avisar ou esperar — a decisão é de acaoDaReserva (waFluxo.js).
    const { acao, faltam } = acaoDaReserva(b, agora.getTime());
    if (acao === "esperar") continue;
    /* ANTES de soltar a vaga, pergunta ao banco se o Pix caiu.

       O webhook do Sicredi é o caminho normal, mas ele é um caminho só: se
       estiver fora do ar por vinte minutos — ou se a notificação simplesmente se
       perder — a reserva expiraria com o dinheiro dentro. A aluna teria pago e
       perdido a vaga, que é o pior que este sistema pode fazer com alguém.

       `confirmarPagamentoPorTxid` consulta o Sicredi com mTLS e, se estiver
       pago, faz a baixa inteira: confirma a reserva, matricula e dispara o
       agradecimento com as regras. Custa uma chamada por reserva prestes a
       expirar — raras, e o cenário que evita é caro demais para economizar. */
    if (acao === "expirar") {
      if (b.txid && (await confirmarPagamentoPorTxid(b.txid).catch(() => false))) {
        console.log(`[wa hold] reserva ${b.id} estava paga — confirmada na consulta ao Sicredi, não expirou.`);
        continue;
      }
      await expirarReservaWa(b);
      continue;
    }
    if (acao === "avisar") {
      // Mesma consulta antes de cutucar: perguntar "ficou alguma dúvida?" para
      // quem já pagou é a mensagem errada na pior hora.
      if (b.txid && (await confirmarPagamentoPorTxid(b.txid).catch(() => false))) continue;
      await prisma.booking.update({ where: { id: b.id }, data: { holdNudged: true } });
      if (b.phone) {
        await waSend(b.phone, textoLembreteHold({ nome: b.clientName, minutos: faltam }));
        await waButtons(b.phone, "Posso te ajudar com alguma coisa?", [
          { id: "duvida:pix", title: "💠 Reenviar o Pix" },
          { id: "humano", title: "Falar com atendente" },
        ]);
      }
    }
  }
}
/* Conversa parada no meio: a aluna começou a marcar e sumiu. Depois de
   INATIVIDADE_MIN minutos em silêncio, o bot retoma dizendo o que falta.

   Três cuidados que fazem a diferença entre lembrete e chateação:

   • UMA vez por abandono (`retomadaAt`), limpo assim que ela responde. Insistir
     com quem não respondeu é o caminho curto para o bloqueio — e um número
     bloqueado não agenda mais ninguém.
   • Só conversas paradas há menos de 24h: passada a janela do WhatsApp, texto
     livre não é entregue, e o assunto já esfriou de qualquer jeito.
   • O passo `cobranca` fica FORA: ele já tem o lembrete da vaga segurada, que
     cai mais ou menos na mesma hora. Dois recados seguidos sobre a mesma coisa
     soam como cobrança. */
const INATIVIDADE_MIN = 30;
const PASSOS_RETOMAVEIS = Object.keys(PENDENCIA_POR_PASSO);

async function rodadaConversasParadas() {
  if (!SETTINGS.waAvisosAuto) return; // ver rodadaAvisosMensalidade
  if (!waConfigured() || !podeMandarAgora()) return;
  const agora = Date.now();
  const paradas = await prisma.waConversation.findMany({
    where: {
      step: { in: PASSOS_RETOMAVEIS },
      retomadaAt: null,
      /* Quem pediu atendente quer gente, não lembrete do robô: em 08/10 uma
         lead pediu atendente e recebeu "você ainda está por aí?" 3 vezes. */
      humanoPedidos: 0,
      updatedAt: {
        lt: new Date(agora - INATIVIDADE_MIN * 60_000),
        gt: new Date(agora - 24 * 60 * 60_000),
      },
    },
  });
  for (const c of paradas) {
    const nome = c.pendingName || (await prisma.client.findFirst({ where: { phone: c.phone } }))?.name || "";
    await prisma.waConversation.update({ where: { phone: c.phone }, data: { retomadaAt: new Date() } });
    await waSend(c.phone, textoConversaParada({ nome, pendencia: PENDENCIA_POR_PASSO[c.step] }));
    await waButtons(c.phone, "Quer continuar?", [
      // títulos de botão param em 20 caracteres — a wa.js corta em silêncio
      { id: "retomar", title: "Continuar" },
      { id: "new", title: "Recomeçar" },
      { id: "humano", title: "Falar com atendente" },
    ]);
    console.log(`[wa] conversa de ${c.phone} retomada no passo "${c.step}".`);
  }
}

// RODADA_HOLD_MIN vem de waFluxo.js, junto de HOLD_MIN e HOLD_AVISO_MIN: os
// três só fazem sentido juntos, e o teste de lá guarda a relação entre eles.
setInterval(() => rodadaReservasSeguradas().catch((e) => console.warn("[wa hold]", e.message)), RODADA_HOLD_MIN * 60 * 1000);
setTimeout(() => rodadaReservasSeguradas().catch(() => {}), 30_000);
setInterval(() => rodadaConversasParadas().catch((e) => console.warn("[wa parada]", e.message)), 5 * 60 * 1000);
setTimeout(() => rodadaConversasParadas().catch(() => {}), 60_000);

/* ===================== A CONVERSA EXPIRA EM 12 HORAS =====================
   Passadas CONVERSA_EXPIRA_H horas desde a última mensagem DELA, o próximo
   contato começa do zero: sem horário guardado, sem plano escolhido, sem meio
   cadastro de ontem.

   O motivo é o de sempre com bot de agendamento: o horário que ela escolheu de
   manhã pode ter lotado à noite, e retomar do meio faz o sistema confirmar uma
   vaga que não existe mais. Recomeçar custa três toques; confirmar reserva
   fantasma custa a confiança.

   O relógio é `lastInboundAt` (mensagem DELA), não `updatedAt` — este último
   também mexe quando é o bot que escreve, e um lembrete automático reiniciaria
   a contagem sem ela ter dito nada. (CONVERSA_EXPIRA_H e conversaExpirou vivem
   em waFluxo.js, junto do teste que prende o número.) */

/* Tudo o que uma conversa carrega. Recomeçar é apagar este conjunto inteiro —
   listado num lugar só para que um campo novo não fique para trás e vaze de uma
   conversa para a seguinte (foi assim que o nome "Ipatinga" virou reserva). */
const CONVERSA_ZERADA = {
  step: "start", unit: null, slotId: null, offered: "[]",
  pendingName: null, pendingEmail: null, pendingBirthday: null, pendingPhone: null,
  weeklyFreq: null, extraSlots: "[]", cpf: null, clientId: null, bookingId: null,
  humanoPedidos: 0, retomadaAt: null, voucher: null,
};
const NUM_EMOJI = { 1: "1️⃣", 2: "2️⃣", 3: "3️⃣", 4: "4️⃣" };

/* parseNascimento, emailValido e telefoneBR vêm de waFluxo.js — são regras de
   leitura do que a aluna digita, e estão lá com teste. */

/* Fichas de ALUNA (tudo que não é lead) com este telefone. O mesmo número pode
   ser de mãe e filha, por isso volta lista. A comparação é pela chave
   DDD + 8 dígitos: o WhatsApp manda sem o 9 e a ficha pode ter máscara. */
async function alunasPeloTelefone(phone) {
  const chave = chaveTelefone(phone);
  if (!chave) return [];
  const fichas = await prisma.client.findMany({
    where: { status: { not: "lead" }, phone: { not: null } },
    select: { id: true, name: true, phone: true, status: true },
  });
  return fichas
    .filter((c) => chaveTelefone(c.phone) === chave)
    .sort((a, b) => (a.status === "ativo" ? 0 : 1) - (b.status === "ativo" ? 0 : 1));
}

async function handleWaMessage(msg) {
  /* Reação (emoji em cima de uma mensagem) e avisos do sistema não são
     assunto: sem resposta, sem carimbar a conversa. */
  if (ehEventoSemConteudo(msg.type)) return;
  const phone = normalizePhone(msg.from);
  const body = (msg.text || "").trim();
  const low = body.toLowerCase();
  const rid = msg.replyId || "";
  let conv = await prisma.waConversation.findUnique({ where: { phone } });
  const primeiroContato = !conv;
  if (!conv) conv = await prisma.waConversation.create({ data: { phone } });

  /* ----- 12h de silêncio: a conversa recomeça ----- */
  const silenciosaDesde = conv.lastInboundAt ? Date.now() - new Date(conv.lastInboundAt).getTime() : 0;
  const expirou = conversaExpirou(conv.lastInboundAt);
  if (expirou) {
    console.log(`[wa] conversa de ${phone} expirou (${Math.round(silenciosaDesde / 3600_000)}h em silêncio) — recomeçando.`);
    conv = await prisma.waConversation.update({ where: { phone }, data: { ...CONVERSA_ZERADA } });
  }

  /* Carimba a mensagem DELA e limpa o abandono na mesma escrita.
     `retomadaAt` limpo é o que devolve o direito a um novo lembrete se ela sumir
     de novo mais adiante. */
  conv = await prisma.waConversation.update({
    where: { phone },
    data: { lastInboundAt: new Date(), ...(conv.retomadaAt ? { retomadaAt: null } : {}) },
  });

  const setConv = (data) => prisma.waConversation.update({ where: { phone }, data });
  // áudio, foto, figurinha…: o que o robô não consegue abrir ("o seu áudio")
  const midia = body ? null : midiaNaoLida(msg.type);
  /* Guarda a mensagem para a equipe ler no painel (ver model WaRecebida).
     Falhar aqui não pode derrubar a conversa. */
  const registrarRecebida = (motivo, extra = {}) =>
    prisma.waRecebida.create({
      data: {
        phone, motivo, perfil: (msg.name || "").slice(0, 80) || null,
        tipo: midia ? String(msg.type).slice(0, 20) : "texto",
        texto: body ? body.slice(0, 4000) : null,
        passo: conv.step, ...extra,
      },
    }).catch((e) => console.warn("[wa recebida]", e.message));
  // quem já é aluna daqui, quando a conversa já sabe o CPF
  const fichaDaConversa = () => (conv.clientId ? prisma.client.findUnique({ where: { id: conv.clientId } }) : null);

  /* ----- telas ----- */

  /* Boas-vindas + menu de unidades. Sai no primeiro contato e depois que a
     conversa expira; nas voltas ao menu durante o papo, só o menu. */
  const telaBoasVindas = async ({ comValores = false } = {}) => {
    await setConv({ ...CONVERSA_ZERADA, step: "unit" });
    await waSend(msg.from, textoBoasVindas({ nome: msg.name || "" }));
    // chegou perguntando o preço: responde antes do menu
    if (comValores) await enviarValores();
    return sendUnitMenu(msg.from, "Vamos começar? Escolha a unidade mais perto de você 👇");
  };

  /* "Qual o valor?" — os preços das Configurações, em qualquer passo. */
  const enviarValores = () => waSend(msg.from, textoValores({
    valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
    duracaoMin: SETTINGS.duracaoAulaMin,
    planos: comparativoPorAula(valorDoPlano, FREQS_WA),
    taxa: taxaMatriculaAtual(),
    moeda: moedaBR,
  }));

  /* Quem já é aluna: não entra no menu de aluna nova. A mensagem fica
     registrada para a equipe e ela recebe o caminho do portal. */
  const telaAluna = async (alunas) => {
    const nomes = alunas.map((c) => c.name).join(" / ").slice(0, 200);
    await setConv({ ...CONVERSA_ZERADA, step: "aluna", clientId: alunas[0].id });
    await registrarRecebida("aluna", { clientId: alunas[0].id, clientName: nomes });
    await waSend(msg.from, textoAluna({ nome: alunas[0].name, portalUrl: WA_PORTAL_URL, midia }));
    return waButtons(msg.from, "Se for para fazer uma *matrícula nova* (para você ou outra pessoa), toque abaixo 👇", [
      { id: "new", title: "📅 Matrícula nova" },
    ]);
  };

  /* Ex-aluna (todas as fichas deste telefone inativadas): em vez de mandar
     para o portal, que não abre para ela, oferece a volta aqui mesmo
     (volta.js). "Quero voltar" segue o caminho da matrícula — unidade,
     horário, CPF — e o CPF é que a reconhece. */
  const telaExAluna = async (alunas) => {
    const nomes = alunas.map((c) => c.name).join(" / ").slice(0, 200);
    await setConv({ ...CONVERSA_ZERADA, step: "exaluna", clientId: alunas[0].id });
    await registrarRecebida("aluna", { clientId: alunas[0].id, clientName: nomes });
    return waButtons(msg.from, textoExAluna({ nome: alunas[0].name, midia }), [
      { id: "volta", title: "💚 Quero voltar" },
      { id: "humano", title: "Falar com atendente" },
    ]);
  };
  const telaVolta = async () => {
    await setConv({ ...CONVERSA_ZERADA, step: "unit" });
    return sendUnitMenu(msg.from, "Que bom! 💚 Vamos lá: escolha a unidade em que você quer voltar a fazer aula 👇");
  };

  const telaUnidade = async (prefix = "") => {
    /* Recomeçar limpa tudo o que a conversa carregava — inclusive o plano, o CPF
       e a reserva anterior. A reserva em si continua segurada até o prazo dela;
       quem a solta é a rodada, não o fato de a aluna ter recomeçado o menu. */
    await setConv({ ...CONVERSA_ZERADA, step: "unit" });
    const nome = msg.name ? " " + msg.name.split(" ")[0] : "";
    return sendUnitMenu(msg.from, `${prefix}Olá${nome}! 💚 Vamos agendar sua aula? Escolha a unidade:`);
  };

  /* Lista de horários COM a lotação de cada turma.

     Duas informações que a Inêz pediu e que não existiam aqui:
     • quantas alunas já estão na turma (e quantas cabem);
     • quais estão esgotadas — antes elas simplesmente sumiam da lista, o que
       fazia uma escola cheia parecer uma escola vazia.

     A lista da Meta aceita 10 linhas, e só as turmas COM vaga podem virar
     linha (oferecer uma linha que não dá para escolher é frustração pura). As
     esgotadas viram uma frase acima da lista: mostram movimento sem gastar
     espaço clicável. */
  const telaHorarios = async (unit, prefix = "") => {
    const todos = await waAvailableSlots(unit);
    const livres = todos.filter((s) => !s.esgotada);
    if (!livres.length) {
      await setConv({ step: "unit", pendingName: null });
      const nota = todos.length
        ? `Todas as turmas de *${unit}* daqui para a frente estão com a lotação completa. 😢`
        : `No momento não há horários abertos em *${unit}*. 😢`;
      return sendUnitMenu(msg.from, `${nota} Quer ver a outra unidade?`);
    }

    const top = livres.slice(0, 9); // 9 horários + a linha de voltar = 10 (limite da Meta)
    const rows = top.map((s) => ({
      id: "slot:" + s.id,
      title: fmtSlotDia(s),                 // título para em 24 caracteres
      description: waDescricaoSlot(s),      // hora + lotação, em até 72
    }));
    rows.push({ id: "back:unit", title: "← Trocar unidade", description: "Escolher outra unidade" });
    await setConv({ step: "slot", unit, slotId: null, pendingName: null, offered: JSON.stringify(top.map((s) => s.id)) });

    // Panorama antes da lista: o que está fechando e o que já fechou.
    const quase = top.filter((s) => s.vagas <= 2).length;
    const cheias = todos.filter((s) => s.esgotada);
    const panorama = [
      quase ? `🟠 ${quase} ${quase === 1 ? "turma está" : "turmas estão"} nas últimas vagas` : "",
      cheias.length ? `🔴 ${cheias.length} ${cheias.length === 1 ? "turma já esgotou" : "turmas já esgotaram"} (${cheias.slice(0, 3).map((s) => `${fmtSlotDia(s)} ${hhmm(s.time)}`).join(", ")}${cheias.length > 3 ? "…" : ""})` : "",
    ].filter(Boolean).join("\n");

    const corpo =
      `${prefix}📅 Horários com vaga em *${unit}*:` +
      (panorama ? `\n\n${panorama}` : "") +
      `\n\nToque em *Ver horários* para escolher 👇`;
    return waList(msg.from, corpo, "Ver horários", rows);
  };

  // Nada é reservado sem passar por aqui.
  const telaConfirmarHorario = async (slot) => {
    const alunas = await occupancy(slot.id);
    const capacidade = slot.capacity || 1;
    const lot = lotacaoDaTurma({ alunas, capacidade });
    // A lotação é conferida DE NOVO aqui: entre a lista e o toque no botão pode
    // ter entrado outra aluna, e a lista pode ser de uma mensagem de ontem.
    if (lot.nivel === "esgotada") return telaHorarios(slot.unit, "Essa turma acabou de lotar. 😔 ");
    if (turmaFechada(slot)) return telaHorarios(slot.unit, "Essa turma foi cancelada pela escola. 😔 ");
    await setConv({ step: "confirm", unit: slot.unit, slotId: slot.id });
    return waButtons(
      msg.from,
      `Confere pra mim antes de reservar 👇\n\n📍 *${slot.unit}*\n🗓️ ${fmtSlotBR(slot)}\n👭 ${alunas} de ${capacidade} vagas ocupadas${lot.nivel === "ultima" ? " — *última vaga!*" : ""}\n\nEstá correto?`,
      [{ id: "ok:slot", title: "✅ Confirmar" }, { id: "back:slot", title: "🔄 Outro horário" }, { id: "back:unit", title: "← Trocar unidade" }]
    );
  };

  /* O CPF É A PORTA DO CADASTRO.

     Ele vem logo depois do horário e antes de qualquer outra pergunta, por um
     motivo prático: é com ele que eu descubro se ela já é da casa. Quem já tem
     ficha não digita nome, e-mail e nascimento de novo — e, principalmente, não
     ganha uma SEGUNDA ficha com o nome escrito diferente, que era o que partia
     o histórico da aluna em duas.

     O mesmo CPF depois vai para o Sicredi: a cobrança Pix sai no nome de quem
     de fato vai pagar. */
  const telaCpf = async (prefix = "") => {
    await setConv({ step: "cpf" });
    return waSend(msg.from,
      `${prefix}Agora me manda o seu *CPF* (só os números) 💚\n\n` +
      `É com ele que eu vejo se você já tem cadastro na escola e é o que o banco pede para emitir o Pix no seu nome.`);
  };

  const telaNome = async (prefix = "") => {
    await setConv({ step: "name", pendingName: null });
    return waButtons(msg.from,
      `${prefix}Não encontrei cadastro com esse CPF, então vou te cadastrar agora — leva menos de um minuto. 🧶\n\n` +
      `Me diz seu *nome completo*:`,
      [{ id: "back:slot", title: "← Voltar" }]);
  };

  /* O nome digitado no WhatsApp já entra padronizado ("MARIA DA SILVA" vira
     "Maria da Silva") — e a aluna confirma exatamente como vai ficar gravado. */
  const telaConfirmarNome = async (nomeDigitado) => {
    const name = padronizarNome(nomeDigitado);
    await setConv({ step: "nameok", pendingName: name });
    return waButtons(msg.from, `Confirma o nome do cadastro?\n\n👤 *${name}*`, [
      { id: "ok:name", title: "✅ Está certo" },
      { id: "edit:name", title: "✏️ Corrigir nome" },
    ]);
  };

  /* WhatsApp de contato. Perguntar o número de alguém que está falando comigo
     POR ele soa bobo, então a pergunta já vem respondida: é só confirmar. O
     campo existe porque nem sempre o telefone do chat é o de contato — mãe
     agendando pela filha, celular emprestado, número de trabalho. */
  const telaWpp = async (prefix = "") => {
    await setConv({ step: "wpp" });
    return waButtons(msg.from,
      `${prefix}Este WhatsApp aqui — *${telefoneBR(phone)}* — é o seu número de contato?`,
      [{ id: "wpp:ok", title: "✅ É este mesmo" }, { id: "wpp:outro", title: "✏️ É outro número" }]);
  };

  const telaEmail = async (prefix = "") => {
    await setConv({ step: "email" });
    return waButtons(msg.from, `${prefix}Qual o seu *e-mail*? 💚`, [{ id: "email:pular", title: "Não tenho e-mail" }]);
  };

  const telaNasc = async (prefix = "") => {
    await setConv({ step: "nasc" });
    return waSend(msg.from,
      `${prefix}Por último: sua *data de nascimento*, no formato DD/MM/AAAA. 🎂\n\n` +
      `(É para a gente lembrar do seu aniversário — a escola manda parabéns.)`);
  };

  /* Escolher o plano é o que define o VALOR da 1ª mensalidade — e é ela que
     matricula a aluna. Os valores são os cadastrados no painel (Configurações →
     Planos), nunca números escritos aqui: o dia em que a Inêz mudar o preço,
     esta mensagem muda junto, sozinha.

     A taxa de matrícula é dita AQUI, antes de ela escolher, e não lá na hora do
     Pix. Valor que aparece só na tela do pagamento é o jeito mais rápido de
     alguém desistir sentindo que foi enganada — e ela teria razão. Pelo mesmo
     motivo o texto já avisa que a taxa não volta se ela desistir. */
  const telaPlano = async (nome, prefix = "") => {
    // Voltar ao plano zera os horários extras: o número deles depende do plano
    await setConv({ step: "plano", extraSlots: "[]", voucher: null, ...(nome ? { pendingName: padronizarNome(nome) } : {}) });
    conv = { ...conv, voucher: null };
    const primeiro = String(nome || "").split(" ")[0];
    /* Ex-aluna voltando (volta.js): só os planos, sem taxa de matrícula. */
    if (ehExAluna(await fichaDaConversa())) {
      return waList(msg.from,
        textoPlanoVolta({ nome, prefixo: prefix, planos: FREQS_WA.map((f) => ({ freq: f, valor: moedaBR(valorDoPlano(f)) })) }),
        "Escolher plano",
        FREQS_WA.map((f) => ({
          id: `plano:${f}`,
          title: `${f}x por semana`,
          description: `${moedaBR(valorDoPlano(f))}/mês · ${f * 4} aulas no mês`,
        })));
    }
    const taxa = taxaMatriculaAtual();
    const vAvulsa = Number(SETTINGS.valorAvulsa) || 40;
    const linhaPlano = (f) => taxa
      ? `*${f}x por semana* — ${moedaBR(valorDoPlano(f))}/mês (1º pagamento: ${moedaBR(valorPrimeiroPagamento(f))})`
      : `*${f}x por semana* — ${moedaBR(valorDoPlano(f))} por mês`;
    const texto =
      `${prefix}Prontinho${primeiro ? ", " + primeiro : ""}! 💚 Como você quer fazer as suas aulas?\n\n` +
      `🧺 *Aula Avulsa* — ${moedaBR(vAvulsa)} (aula única)\n` +
      `_OBS: não devolveremos o valor da aula avulsa em caso de falta._\n\n` +
      FREQS_WA.map((f) => `${NUM_EMOJI[f]} ${linhaPlano(f)}`).join("\n") + "\n\n" +
      (taxa
        ? `No *primeiro pagamento* entra a taxa de matrícula de ${moedaBR(taxa)}, cobrada uma vez só. A partir do mês seguinte é só a mensalidade.\n\n` +
          `A sua primeira aula já está inclusa. Se decidir não continuar depois dela, *devolvemos a mensalidade inteira* — só a taxa de matrícula não volta.`
        : `A sua primeira aula já entra nesse valor: você paga a 1ª mensalidade e, se decidir não continuar depois dela, devolvemos tudo.`);
    /* Eram 3 botões (Avulsa, 1x, 2x) — o máximo que o WhatsApp aceita. Com 3x e
       4x (23/09/2026) são 5 opções, então virou LISTA: um toque a mais, mas
       cabe tudo, e cada linha já diz preço e aulas no mês. */
    return waList(msg.from, texto, "Escolher plano", [
      { id: "plano:avulso", title: "🧺 Aula Avulsa", description: `${moedaBR(vAvulsa)} · aula única` },
      ...FREQS_WA.map((f) => ({
        id: `plano:${f}`,
        title: `${f}x por semana`,
        description: `${moedaBR(valorDoPlano(f))}/mês · ${f * 4} aulas no mês`,
      })),
    ]);
  };

  /* "Só a avulsa mesmo?" (Inêz, 08/10/2026): antes do Pix da avulsa, mostra
     quanto sai cada aula no plano de escala e pede confirmação. "Ver os
     planos" volta para a lista de planos. */
  const telaConfirmarAvulsa = async (prefix = "") => {
    await setConv({ step: "avulsaok", weeklyFreq: null, extraSlots: "[]" });
    conv = { ...conv, step: "avulsaok", weeklyFreq: null, extraSlots: "[]" };
    const texto = textoConfirmarAvulsa({
      nome: conv.pendingName || "",
      valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
      duracaoMin: SETTINGS.duracaoAulaMin,
      planos: comparativoPorAula(valorDoPlano),
      moeda: moedaBR,
    });
    return waButtons(msg.from, prefix + texto, [
      { id: "avulsaok:sim", title: "🧺 Só a avulsa" },
      { id: "avulsaok:planos", title: "💚 Ver os planos" },
    ]);
  };

  /* Fecha tudo: grava a ficha no painel (marcada como cadastro via WhatsApp),
     cria a aula segurada, emite o Pix com o CPF DELA e manda o código.
     A vaga fica de pé por HOLD_MIN minutos — quem confirma a reserva é o
     pagamento, não a conversa. */
  const cadastrarECobrar = async (freq, extraSlotIds = []) => {
    const slot = conv.slotId ? await prisma.slot.findUnique({ where: { id: conv.slotId } }) : null;
    if (!slot) return telaUnidade("Esse horário expirou. ");
    if (turmaFechada(slot)) return telaHorarios(slot.unit, "Essa turma foi cancelada pela escola. 😔 ");
    // O recesso pode ter sido marcado no meio da conversa: confere de novo na hora de fechar
    if (feriadoNoDia(slot.date, slot.unit))
      return telaHorarios(slot.unit, `${fmtDiaBR(slot.date)} a escola não abre (${feriadoNoDia(slot.date, slot.unit)}). 😔 `);
    if ((await occupancy(slot.id)) >= (slot.capacity || 1))
      return telaHorarios(slot.unit, "Esse horário lotou enquanto conversávamos. 😔 ");

    const cpf = conv.cpf || "";
    const nome = conv.pendingName || (await fichaDaConversa())?.name || "";
    if (!cpf) return telaCpf();
    if (!nome) return telaNome();

    /* Código de promoção: só pergunta quando há campanha aberta que sirva para
       ela (unidade, plano, prazo, vaga). Sem nenhuma, nada muda na conversa. */
    const isAvulsoAqui = freq === "avulso";
    // ex-aluna voltando (volta.js): só plano, e sem código de promoção
    const voltaAqui = ehExAluna(await fichaDaConversa());
    if (voltaAqui && isAvulsoAqui) return telaPlano(nome, "Para voltar às aulas, escolha um dos planos 💚\n\n");
    const regraCupom = { contexto: isAvulsoAqui ? "avulsa" : "matricula", freq: isAvulsoAqui ? null : freq, unidade: slot.unit };
    if (!voltaAqui && conv.voucher == null && (await campanhaAbertaParaNova(regraCupom))) {
      // avulso fica guardado como 0 enquanto ela responde (null já quer dizer "sem plano")
      await setConv({ step: "cupom", weeklyFreq: isAvulsoAqui ? 0 : freq, extraSlots: JSON.stringify(extraSlotIds) });
      return telaCupom();
    }
    const codigoCupom = !voltaAqui && conv.voucher && conv.voucher !== "-" && !conv.voucher.startsWith("?") ? conv.voucher : null;

    // A ficha entra ANTES da reserva: é o CPF dela que vai no Pix.
    const client = await upsertClienteWa({
      nome,
      phone: conv.pendingPhone || phone,
      cpf,
      email: conv.pendingEmail || null,
      birthday: conv.pendingBirthday || null,
      unit: slot.unit,
    });
    if (jaFezMatricula(client)) {
      return waSend(msg.from, `Você já tem cadastro nesta unidade. Acesse o Portal da Aluna: ${WA_PORTAL_URL}`);
    }
    console.log(`[wa] cadastro via WhatsApp: ${client.name} (ficha ${client.id}, CPF ${cpf.slice(0, 3)}***).`);

    /* Com código confirmado: a conta sai da campanha e a vaga nela é ocupada
       agora, junto da reserva. Se a campanha esgotou nesse meio-tempo, ela
       decide: tentar outro código ou seguir sem. */
    let cupom = null;
    if (codigoCupom) {
      const v = await buscarVoucher(codigoCupom);
      const pagamento = v && primeiroPagamentoComVoucher(v, {
        avulsa: isAvulsoAqui,
        mensalidade: isAvulsoAqui ? 0 : valorDoPlano(freq),
        taxa: isAvulsoAqui ? 0 : taxaMatriculaAtual(),
        valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
      });
      try {
        if (!v) throw erroVoucher("Esse código não existe mais. 💚", 404);
        const uso = await reservarUsoVoucher(v, regraCupom, {
          clientId: client.id, nome: client.name, cpf: onlyDigits(cpf) || null,
          contexto: regraCupom.contexto, descontoCents: pagamento.descontoCents,
          resumo: descreverBeneficios(v).join(" · ").slice(0, 300),
        });
        cupom = { v, pagamento, uso };
      } catch (e) {
        await setConv({ step: "cupomcod", voucher: "-", weeklyFreq: isAvulsoAqui ? 0 : freq, extraSlots: JSON.stringify(extraSlotIds) });
        return waButtons(msg.from, `${e.message}\n\nSe tiver outro código, é só digitar aqui. Ou siga sem código 👇`, [
          { id: "cupom:nao", title: "Seguir sem código" },
        ]);
      }
    }

    const { booking, extras, extraSlots } = await createWaBooking(client, slot, { weeklyFreq: freq, extraSlotIds, pagamento: cupom?.pagamento });
    if (cupom) await prisma.voucherUso.update({ where: { id: cupom.uso.id }, data: { bookingId: booking.id } });
    if (cupom) marcarLeadDoConvite(client, cupom.v);

    /* O código zerou o pagamento: sem Pix. A vaga é confirmada na hora e a
       mensagem de confirmação de sempre (avisarMatriculaConfirmada) fecha a
       conversa — por isso a reserva já fica ligada à conversa antes. */
    if (cupom && cupom.pagamento.total === 0) {
      await setConv({ step: "cobranca", bookingId: booking.id, clientId: client.id, weeklyFreq: isAvulsoAqui ? null : freq, extraSlots: "[]", pendingName: null });
      await waSend(msg.from, `🎟️ Código *${cupom.v.codigo}* aplicado: ${descreverBeneficios(cupom.v).join(" · ")}.\n\nNão há nada a pagar agora — já confirmei a sua vaga! 💚`);
      await confirmarReservaSemCobranca(booking.id);
      return;
    }

    let pixCode = "";
    try {
      ({ pixCode } = await emitirPixDaReserva(booking, { cpf, name: client.name }));
    } catch (e) {
      /* Sem Pix a vaga não pode ficar segurada em silêncio: a aluna não teria
         como pagar e ainda ocuparia o lugar de quem tem. Solta e chama humano.
         A FICHA FICA — ela preencheu o cadastro, e apagar o trabalho dela por
         causa de uma falha nossa é o pior desfecho possível. */
      console.warn(`[wa] Pix da reserva ${booking.id} falhou: ${e.message}`);
      await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "cancelada", holdUntil: null, absenceReason: "Falha ao emitir o Pix da reserva" },
      });
      for (const extra of extras) {
        await prisma.booking.update({
          where: { id: extra.id },
          data: { status: "cancelada", holdUntil: null, absenceReason: "Falha ao emitir o Pix da reserva" },
        });
      }
      await setConv({ step: "done", slotId: null, bookingId: null, clientId: client.id });
      return waSend(msg.from,
        `Seu cadastro ficou pronto, ${client.name.split(" ")[0]}! Só não consegui gerar o Pix agora. 😞\n\n` +
        `Me chama neste número que a gente garante a sua vaga na hora:\n📞 ${WA_ATENDENTE}`);
    }

    const isAvulso = freq === "avulso";
    await setConv({ step: "cobranca", bookingId: booking.id, clientId: client.id, weeklyFreq: isAvulso ? null : freq, extraSlots: "[]", pendingName: null });
    const quandoStr = listaComE([slot, ...extraSlots].map(fmtSlotBR));
    await waSend(msg.from, textoCobrancaReserva({
      nome: client.name,
      unidade: slot.unit,
      quando: quandoStr,
      // A cobrança mostra as duas parcelas e o total: o Pix vem no valor cheio,
      // e o número do QR tem que bater com o que ela acabou de ler.
      mensalidade: isAvulso ? "" : moedaBR(cupom ? cupom.pagamento.mensalidade : valorDoPlano(freq)),
      taxa: booking.taxaMatricula ? moedaBR(booking.taxaMatricula) : "",
      valor: moedaBR(booking.value),
      minutos: HOLD_MIN,
      isAvulso,
      cupom: cupom ? `Código *${cupom.v.codigo}*: ${descreverBeneficios(cupom.v).join(" · ")}` : "",
    }));
    // O código vai SOZINHO numa mensagem: assim ela copia com um toque, sem
    // arrastar junto o texto acima.
    if (pixCode) await waSend(msg.from, pixCode);
    return waButtons(msg.from, "Assim que o pagamento cair eu te confirmo por aqui. 💚", [
      { id: "duvida:pix", title: "💠 Reenviar o Pix" },
      { id: "humano", title: "Falar com atendente" },
    ]);
  };

  /* Horários da semana além do 1º, um por mensagem: no 2x ela escolhe o 2º;
     no 3x, o 2º e o 3º; no 4x, até o 4º. Os já escolhidos ficam em
     `conv.extraSlots` e saem da lista seguinte, junto com o que se sobrepõe a
     eles no mesmo dia. Ao completar o plano — ou se ela tocar em "definir
     depois", ou se a semana não tiver mais nada — segue para a cobrança.

     Faltou horário? A escola combina com ela: registrarMatriculaPaga deixa
     anotado na ficha quantos horários faltam na grade. (O texto antigo mandava
     marcar a 2ª aula pelo portal, mas o portal não deixa mensalista fixa
     marcar aula da grade — ela ficaria sem saída.) */
  const extrasDaConversa = () => {
    try { return (JSON.parse(conv.extraSlots || "[]") || []).map(Number).filter(Boolean); }
    catch { return []; }
  };
  const telaHorarioExtra = async (slot1, prefix = "") => {
    const freq = freqDoPlano(conv.weeklyFreq);
    const escolhidosIds = extrasDaConversa();
    if (escolhidosIds.length >= freq - 1) return cadastrarECobrar(freq, escolhidosIds);
    const todos = await waAvailableSlots(slot1.unit);
    const escolhidos = escolhidosIds.map((id) => todos.find((s) => s.id === id)).filter(Boolean);
    const possiveis = horariosExtrasPossiveis(slot1, escolhidos, todos, {
      mesmaSemana,
      choque: (a, b) => haChoque(hhmm(a), hhmm(b)),
    });
    const n = escolhidosIds.length + 2; // posição do horário que ela escolhe agora
    if (!possiveis.length) {
      await waSend(msg.from,
        `Não encontramos mais horários com vaga na mesma semana da sua primeira aula. ` +
        `Sem problema: seguimos com ${escolhidosIds.length ? "os horários que você já escolheu" : "a sua primeira aula"}, ` +
        `e a escola combina com você o${freq - n > 0 ? "s outros horários" : ` ${ordinal(n)} horário`} da sua semana. 💚`);
      return cadastrarECobrar(freq, escolhidosIds);
    }
    const rows = possiveis.slice(0, 8).map((s) => ({ // até 8 horários + "definir depois"
      id: "slot2:" + s.id,
      title: fmtSlotDia(s),
      description: waDescricaoSlot(s),
    }));
    rows.push({ id: "slot2:pular", title: "Definir depois", description: "A escola combina os outros horários com você" });
    await setConv({ step: "slot2" });
    const jaTem = [slot1, ...escolhidos].map(fmtSlotBR);
    return waList(
      msg.from,
      `${prefix}Como você escolheu *${freq}x por semana*, escolha o seu *${ordinal(n)} horário* na mesma semana ` +
        `(${escolhidos.length ? "você já tem " + listaComE(jaTem) : fmtSlotBR(slot1)}):

Toque abaixo para escolher 👇`,
      `Escolher ${ordinal(n)} horário`,
      rows
    );
  };

  /* ----- código de promoção (campanhas) -----
     Plano e horários já escolhidos ficam na conversa (`weeklyFreq`, 0 = avulso,
     e `extraSlots`); a resposta dela retoma cadastrarECobrar de onde parou. */
  const freqDaConversa = () => (conv.weeklyFreq === 0 ? "avulso" : freqDoPlano(conv.weeklyFreq));
  const telaCupom = async (prefix = "") => {
    await setConv({ step: "cupom" });
    return waButtons(msg.from, `${prefix}Antes do pagamento: você tem um *código de promoção*? 🎟️`, [
      { id: "cupom:sim", title: "🎟️ Tenho um código" },
      { id: "cupom:nao", title: "Não tenho" },
    ]);
  };
  const telaDigitarCodigo = async (prefix = "") => {
    await setConv({ step: "cupomcod", voucher: null });
    return waButtons(msg.from, `${prefix}Digite o código aqui na conversa 👇`, [
      { id: "cupom:nao", title: "Seguir sem código" },
    ]);
  };
  const seguirSemCodigo = async () => {
    await setConv({ voucher: "-" });
    conv = { ...conv, voucher: "-" };
    return cadastrarECobrar(freqDaConversa(), extrasDaConversa());
  };

  /* ----- quem já é aluna (Vitor, 08/10/2026) -----
     Em 07/10 quinze alunas responderam a um aviso da escola e receberam
     "escolha a unidade". Agora, no começo da conversa (ou depois de ela ter
     terminado), o telefone é procurado nas fichas. Os botões do lembrete
     (faltarei/presença), o Pix e "Matrícula nova" seguem o caminho de sempre.
     "Continuar" só segue direto enquanto a conversa vale: o botão de uma
     conversa expirada não tem mais passo para retomar. Em 21/10 a Keila,
     matriculada pelo painel naquela tarde, tocou no "Continuar" de setembro e
     recebeu o menu de aluna nova. */
  const ridDoFluxo = rid === "new" || rid === "volta" || rid === "duvida:pix" || (rid === "retomar" && !expirou) ||
    rid.startsWith("faltarei:") || rid.startsWith("presenca:");
  if (!ridDoFluxo && (primeiroContato || expirou || ["start", "done", "aluna", "exaluna"].includes(conv.step))) {
    const alunas = await alunasPeloTelefone(phone);
    if (alunas.length) {
      // só ex-alunas neste telefone (a ativa vem primeiro na lista): oferece a volta
      const soExAlunas = alunas.every(ehExAluna);
      const passoDela = soExAlunas ? "exaluna" : "aluna";
      if (conv.step !== passoDela || expirou) return soExAlunas ? telaExAluna(alunas) : telaAluna(alunas);
      /* Continua escrevendo: registra tudo, mas não repete o texto a cada
         mensagem — só confirma de novo depois de 2h de silêncio, ou quando ela
         pede gente ou manda o que o robô não abre. */
      // ex-aluna que escreveu "quero voltar" em vez de tocar no botão
      if (soExAlunas && !midia && /\b(voltar|volta|retornar|retorno|rematr[ií]cul|matr[ií]cul)/.test(low)) return telaVolta();
      await registrarRecebida("aluna", { clientId: alunas[0].id, clientName: alunas.map((c) => c.name).join(" / ").slice(0, 200) });
      const pediuGente = /\b(atendente|humano|pessoa|alguem|alguém)\b/.test(low);
      if (midia) return waSend(msg.from, `Por aqui eu só consigo ler texto — não consigo abrir ${midia}. Se puder, escreva em uma mensagem. 💚`);
      if (pediuGente || silenciosaDesde > 2 * 3600_000)
        return waSend(msg.from, `Recebido ✅ Passei para a equipe, que te responde pelo WhatsApp da escola (📞 ${WA_ATENDENTE}) em horário comercial. 💚`);
      return;
    }
  }

  /* ----- atendimento humano: vale em QUALQUER passo, e vem antes de tudo -----
     O contador sobe a cada pedido e o número só sai na 3ª vez (ver
     textoAtendenteHumano). Não trava a conversa: o bot segue respondendo se ela
     continuar. O contador zera quando a conversa recomeça. */
  if (rid === "humano" || /\b(atendente|humano|pessoa real|falar com alguém|falar com alguem|falar com uma pessoa)\b/.test(low)) {
    const vez = (conv.humanoPedidos || 0) + 1;
    await setConv({ humanoPedidos: vez });
    // a equipe vê no painel quem pediu gente (antes ficava só no log)
    await registrarRecebida("atendente");
    return waSend(msg.from, textoAtendenteHumano(vez));
  }

  /* ----- respostas ao lembrete da véspera -----
     "Não vou poder ir" libera a vaga pelo MESMO caminho do portal: as regras de
     reposição valem iguais, e o crédito sai (ou não) pelo mesmo cálculo. O bot
     não decide nada — ele só entrega o motivo que `liberarAula` devolveu, que é
     o texto que explica por que houve ou não crédito. */
  if (rid.startsWith("faltarei:")) {
    const b = await prisma.booking.findUnique({ where: { id: parseInt(rid.slice(9), 10) } });
    // Só a dona da aula pode liberá-la: o id vem de um botão, e botão de
    // mensagem antiga pode ser tocado por qualquer um que tenha o histórico.
    if (!b || normalizePhone(b.phone || "") !== phone) {
      return waSend(msg.from, "Não encontrei essa aula no seu nome. Me chama que eu te ajudo. 💚");
    }
    if (b.status === "cancelada") return waSend(msg.from, "Essa aula já está liberada. 💚");
    const client = await clientForPanelBooking(prisma, b);
    if (!client) return waSend(msg.from, `Não achei seu cadastro. Me chama neste número:\n📞 ${WA_ATENDENTE}`);
    const r = await liberarAula(client, b, { absenceReason: "Avisou pelo WhatsApp que não poderá ir" });
    return waSend(msg.from,
      r.credito
        ? `Pronto, avisei a escola e liberei a sua vaga. 💚\n\nVocê ganhou *1 crédito de reposição* — marque pelo portal:\n${WA_PORTAL_URL}`
        : `Pronto, avisei a escola e liberei a sua vaga. 💚${r.motivo ? "\n\n" + r.motivo : ""}`);
  }
  if (rid.startsWith("presenca:")) {
    return waSend(msg.from, "Combinado, te espero lá! 🧶💚");
  }

  /* "Continuar de onde parei": repete a tela do passo em que ela estava. Não
     avança nada — só mostra de novo a pergunta que ficou sem resposta. */
  const repetirPasso = async (prefix = "Retomando! ") => {
    if (conv.step === "unit") return sendUnitMenu(msg.from, prefix ? "Vamos lá! Escolha a unidade 👇" : "Quer agendar? Escolha a unidade 👇");
    if (conv.step === "slot") return telaHorarios(conv.unit || SETTINGS.units[0], prefix);
    // aguardando o Pix: não recomeça nada, só oferece o Pix de novo
    if (conv.step === "cobranca")
      return waButtons(msg.from, "A sua reserva está aguardando o Pix. 💚", [{ id: "duvida:pix", title: "💠 Reenviar o Pix" }]);
    if (conv.step === "confirm" && conv.slotId) {
      const s = await prisma.slot.findUnique({ where: { id: conv.slotId } });
      if (s) return telaConfirmarHorario(s);
    }
    if (conv.step === "cpf") return telaCpf(prefix);
    if (conv.step === "name") return telaNome(prefix);
    if (conv.step === "nameok" && conv.pendingName) return telaConfirmarNome(conv.pendingName);
    if (conv.step === "wpp") return telaWpp(prefix);
    if (conv.step === "email") return telaEmail(prefix);
    if (conv.step === "nasc") return telaNasc(prefix);
    if (conv.step === "plano") return telaPlano(conv.pendingName || "", prefix);
    if (conv.step === "avulsaok") return telaConfirmarAvulsa(prefix);
    if (conv.step === "cupom") return telaCupom(prefix);
    if (conv.step === "cupomcod") return telaDigitarCodigo(prefix);
    if (conv.step === "slot2" && conv.slotId) {
      const s = await prisma.slot.findUnique({ where: { id: conv.slotId } });
      if (s) return telaHorarioExtra(s, prefix);
    }
    return telaUnidade();
  };
  if (rid === "retomar") return repetirPasso();

  // Reenviar o Pix da reserva que está segurada agora.
  if (rid === "duvida:pix") {
    const b = conv.bookingId ? await prisma.booking.findUnique({ where: { id: conv.bookingId } }) : null;
    if (b && b.pixCode && !b.paid && b.status === "aguardando") {
      await waSend(msg.from, "Segue o Pix da sua reserva 👇");
      return waSend(msg.from, b.pixCode);
    }
    return waSend(msg.from, "Não encontrei uma reserva aguardando pagamento por aqui. Quer marcar uma aula? É só dizer *menu*. 💚");
  }

  /* Primeiro contato da vida — ou o primeiro depois de a conversa expirar. Vem
     ANTES da navegação por botão de propósito: quem chega do zero ouve quem
     está falando com ela antes de ver um menu, e quem some por 12h não é jogada
     de volta num horário de ontem por ter tocado num botão antigo. */
  const comecoDeConversa = primeiroContato || expirou || conv.step === "start";

  /* Áudio, foto, figurinha: o robô não abre. Diz isso, registra para a equipe
     e segue de onde ela estava (antes ela recebia o menu, sem explicação). */
  if (midia) {
    await registrarRecebida("midia");
    await waSend(msg.from, textoMidiaNaoLida({ midia }));
    return comecoDeConversa ? telaBoasVindas() : repetirPasso("");
  }

  /* "Qual o valor?" em qualquer passo (menos no código de promoção, que é
     digitado livre). Responde e volta para a pergunta em que ela estava. */
  if (rid === "faq:valores" || (!rid && conv.step !== "cupomcod" && ehPerguntaDeValor(body))) {
    if (comecoDeConversa) return telaBoasVindas({ comValores: true });
    await enviarValores();
    return repetirPasso("");
  }

  if (comecoDeConversa) return telaBoasVindas();
  // Terminou uma conversa e voltou depois: cumprimenta de novo, sem repetir tudo.
  if (conv.step === "done" && ["oi", "olá", "ola", "bom dia", "boa tarde", "boa noite"].includes(low))
    return telaBoasVindas();

  /* ----- navegação por botão: vale em qualquer passo ----- */
  if (rid === "volta") return telaVolta();
  if (rid === "new" || ["menu", "agendar", "começar", "comecar", "início", "inicio"].includes(low))
    return telaUnidade();
  if (rid === "back:unit") return telaUnidade();
  if (rid === "back:slot") return telaHorarios(conv.unit || SETTINGS.units[0]);
  if (rid.startsWith("unit:")) {
    const u = rid.slice(5);
    if (SETTINGS.units.includes(u)) return telaHorarios(u);
  }
  // Tocar num horário (inclusive de mensagem antiga) sempre cai na confirmação,
  // nunca direto na reserva — foi o que criou a reserva com nome "Ipatinga".
  if (rid.startsWith("slot:")) {
    const s = await prisma.slot.findUnique({ where: { id: parseInt(rid.slice(5), 10) } });
    if (s) return telaConfirmarHorario(s);
  }

  if (conv.step === "done") return telaUnidade();

  /* Texto livre no menu de unidade/horário que parece pergunta: o robô não
     sabe responder, então registra para a equipe e oferece o que ele sabe. */
  const duvidaNaoRespondida = async () => {
    await registrarRecebida("duvida");
    const voltar = conv.step === "unit"
      ? { id: "back:unit", title: "📍 Escolher unidade" }
      : { id: "back:slot", title: "📅 Ver horários" };
    return waButtons(msg.from, textoDuvidaRegistrada(), [
      { id: "faq:valores", title: "💰 Ver valores" },
      voltar,
      { id: "humano", title: "Falar com atendente" },
    ]);
  };

  if (conv.step === "unit") {
    const unit = parseUnitChoice(body);
    if (!unit || !SETTINGS.units.includes(unit)) {
      if (!rid && pareceDuvida(body)) return duvidaNaoRespondida();
      return sendUnitMenu(msg.from, `Não entendi 🤔. Toque em uma das unidades:`);
    }
    return telaHorarios(unit);
  }

  if (conv.step === "slot") {
    const offered = JSON.parse(conv.offered || "[]");
    const n = parseInt(body, 10);
    if (n >= 1 && n <= offered.length) {
      const s = await prisma.slot.findUnique({ where: { id: offered[n - 1] } });
      if (s) return telaConfirmarHorario(s);
    }
    if (!rid && pareceDuvida(body)) return duvidaNaoRespondida();
    return waSend(msg.from, `Toque em *Ver horários* e escolha um da lista. 💚`);
  }

  if (conv.step === "confirm") {
    if (rid === "ok:slot") {
      const slot = conv.slotId ? await prisma.slot.findUnique({ where: { id: conv.slotId } }) : null;
      if (!slot) return telaUnidade("Esse horário expirou. ");
      return telaCpf();
    }
    if (!rid && pareceDuvida(body)) return duvidaNaoRespondida();
    return waButtons(msg.from, `Toque em *Confirmar* para reservar, ou escolha outro horário 👇`, [
      { id: "ok:slot", title: "✅ Confirmar" },
      { id: "back:slot", title: "🔄 Outro horário" },
      { id: "back:unit", title: "← Trocar unidade" },
    ]);
  }

  /* O CPF chegou. Aqui a conversa se divide em dois caminhos bem diferentes:
     quem JÁ TEM ficha pula o cadastro inteiro, e quem não tem preenche. */
  if (conv.step === "cpf") {
    const cpf = onlyDigits(body);
    if (!cpfValido(cpf)) return telaCpf("Esse CPF não parece válido 🤔. Confere pra mim? ");
    let existente = await findEnrollment(prisma, { cpf, unit: conv.unit || UNITS[0] });
    await setConv({ cpf, clientId: existente?.id ?? null });
    conv = { ...conv, cpf, clientId: existente?.id ?? null };

    if (!existente) return telaNome();

    /* Lead que voltou (ver ehLead): segue para o plano como qualquer ficha sem
       matrícula. Só não abre reserva nova enquanto a anterior ainda está com o
       Pix valendo — aí a conversa volta para ela, com o Pix à mão. A ex-aluna
       que volta (volta.js) passa pela mesma conferência. */
    if (ehLead(existente) || ehExAluna(existente)) {
      const sobra = await sobrasDoLead(existente);
      if (sobra.viva) {
        await setConv({ step: "cobranca", bookingId: sobra.viva.id, slotId: null });
        return waButtons(msg.from,
          `${existente.name.split(" ")[0]}, você já tem uma reserva aguardando o pagamento do Pix — ` +
          `${fmtSlotBR(sobra.viva)}, segurada por mais ${minutosAte(sobra.viva.holdUntil)} min. 💚\n\n` +
          `Se já pagou, é só aguardar que eu confirmo aqui. Se não, quando esse prazo acabar a gente escolhe o horário de novo.`,
          [
            ...(sobra.viva.pixCode ? [{ id: "duvida:pix", title: "💠 Reenviar o Pix" }] : []),
            { id: "humano", title: "Falar com atendente" },
          ]);
      }
      if (sobra.pagou) existente = await prisma.client.findUnique({ where: { id: existente.id } });
    }

    /* Já é nossa aluna: este fluxo cobra a 1ª MENSALIDADE, que é o que matricula
       quem está chegando. Quem já se matriculou não pode entrar aqui — a aula
       dela já está paga dentro da mensalidade do mês, e cobrar de novo seria
       vender duas vezes a mesma coisa. Ela marca pelo portal, onde as regras
       do plano (teto da semana, janela da escala) são aplicadas. */
    if (jaFezMatricula(existente)) {
      await setConv({ step: "done", slotId: null });
      return waSend(msg.from,
        `${existente.name.split(" ")[0]}, achei seu cadastro — você já é nossa aluna! 💚\n\n` +
        `Suas aulas você marca pelo *portal da aluna*, que já conhece o seu plano e o seu saldo de reposição:\n${WA_PORTAL_URL}\n\n` +
        `Se tiver qualquer dificuldade, me chama neste número:\n📞 ${WA_ATENDENTE}`);
    }
    // Tem ficha mas ainda não se matriculou (ou é ex-aluna voltando): só falta escolher o plano.
    return telaPlano(existente.name, ehExAluna(existente) ? "" : `Achei o seu cadastro, ${existente.name.split(" ")[0]}! 💚 `);
  }

  if (conv.step === "name") {
    const name = body.replace(/\s+/g, " ").trim();
    const pareceUnidade = SETTINGS.units.some((u) => u.toLowerCase() === name.toLowerCase());
    // nome completo = pelo menos duas palavras, e nada de número no meio
    const completo = name.split(" ").filter((p) => p.length >= 2).length >= 2;
    if (name.length < 5 || pareceUnidade || !completo || !/\p{L}/u.test(name))
      return waButtons(msg.from, `Preciso do seu *nome completo* (nome e sobrenome) para o cadastro 💚`, [{ id: "back:slot", title: "← Voltar" }]);
    return telaConfirmarNome(name);
  }

  if (conv.step === "nameok") {
    if (rid === "ok:name") {
      if (!conv.pendingName) return telaNome();
      return telaWpp();
    }
    if (rid === "edit:name") return telaNome("Sem problema! ");
    // digitou um nome novo em vez de tocar no botão
    const name = body.replace(/\s+/g, " ").trim();
    if (name.length >= 5 && /\p{L}/u.test(name)) return telaConfirmarNome(name);
    return telaConfirmarNome(conv.pendingName || "");
  }

  if (conv.step === "wpp") {
    if (rid === "wpp:ok") {
      await setConv({ pendingPhone: phone });
      return telaEmail();
    }
    if (rid === "wpp:outro") return waSend(msg.from, "Sem problema! Me manda o número com DDD 💚");
    const d = onlyDigits(body);
    if (d.length >= 10 && d.length <= 13) {
      await setConv({ pendingPhone: d.startsWith("55") ? d : "55" + d });
      return telaEmail();
    }
    return telaWpp("Não consegui ler o número 🤔. ");
  }

  if (conv.step === "email") {
    if (rid === "email:pular") {
      await setConv({ pendingEmail: null });
      return telaNasc();
    }
    if (!emailValido(body)) return telaEmail("Esse e-mail não parece completo 🤔. Confere pra mim? ");
    await setConv({ pendingEmail: body.trim().toLowerCase() });
    return telaNasc();
  }

  if (conv.step === "nasc") {
    const iso = parseNascimento(body, Number(todayISO().slice(0, 4)));
    if (!iso) return telaNasc("Não consegui ler essa data 🤔. Manda assim: *15/03/1990*. ");
    await setConv({ pendingBirthday: iso });
    conv = { ...conv, pendingBirthday: iso };
    return telaPlano(conv.pendingName || "");
  }

  // Plano de mensalista escolhido (1x a 4x): pede os outros horários da semana, ou cobra
  const seguirComPlano = async (freq) => {
    await setConv({ weeklyFreq: freq, extraSlots: "[]" });
    conv = { ...conv, weeklyFreq: freq, extraSlots: "[]" };
    if (freq >= 2) {
      const slot1 = conv.slotId ? await prisma.slot.findUnique({ where: { id: conv.slotId } }) : null;
      if (slot1) return telaHorarioExtra(slot1);
    }
    return cadastrarECobrar(freq);
  };

  if (conv.step === "plano") {
    // aceita a linha da lista ("plano:3") ou o número digitado — ver waFluxo.js
    const escolha = planoEscolhido(rid, body);
    // na volta da ex-aluna não há avulsa (volta.js)
    if (escolha === "avulso" && ehExAluna(await fichaDaConversa()))
      return telaPlano(conv.pendingName || "", "Para voltar às aulas, escolha um dos planos 💚\n\n");
    if (escolha === "avulso") return telaConfirmarAvulsa();
    if (!escolha) return telaPlano(conv.pendingName || "", "Não entendi 🤔. ");
    return seguirComPlano(escolha);
  }

  if (conv.step === "avulsaok") {
    const r = respostaAvulsaOk(rid, body);
    if (r === "avulsa" && ehExAluna(await fichaDaConversa()))
      return telaPlano(conv.pendingName || "", "Para voltar às aulas, escolha um dos planos 💚\n\n");
    if (r === "avulsa") return cadastrarECobrar("avulso");
    if (r === "planos") return telaPlano(conv.pendingName || "");
    // tocou num plano da lista anterior ou digitou o número ("1", "2x"): segue com ele
    const escolha = planoEscolhido(rid, body);
    if (escolha && escolha !== "avulso") return seguirComPlano(escolha);
    return telaConfirmarAvulsa("Não entendi 🤔. Toque em uma das opções abaixo.\n\n");
  }

  /* Escolhendo os horários da semana além do 1º (o nome do passo ficou "slot2"
     de quando só existia o 2x). Cada escolha é guardada e a tela pergunta o
     próximo, até completar o plano. */
  if (conv.step === "slot2") {
    const freq = freqDoPlano(conv.weeklyFreq);
    const escolhidos = extrasDaConversa();
    if (rid === "slot2:pular" || body.trim().toLowerCase() === "pular" || body.trim().toLowerCase() === "depois") {
      return cadastrarECobrar(freq, escolhidos);
    }
    const slot1 = conv.slotId ? await prisma.slot.findUnique({ where: { id: conv.slotId } }) : null;
    if (rid.startsWith("slot2:")) {
      const id = Number(rid.replace("slot2:", ""));
      // toque repetido numa lista antiga não conta duas vezes
      if (id && id !== slot1?.id && !escolhidos.includes(id)) {
        const agora = [...escolhidos, id];
        await setConv({ extraSlots: JSON.stringify(agora) });
        conv = { ...conv, extraSlots: JSON.stringify(agora) };
      }
      if (slot1) return telaHorarioExtra(slot1);
      return cadastrarECobrar(freq, extrasDaConversa());
    }
    if (slot1) return telaHorarioExtra(slot1, "Toque em uma das opções da lista para escolher. ");
    return cadastrarECobrar(freq, escolhidos);
  }

  if (conv.step === "cupom") {
    const r = respostaCupom(rid, body);
    if (r === "nao") return seguirSemCodigo();
    if (r === "sim") return telaDigitarCodigo();
    if (!body || rid) return telaCupom("Não entendi 🤔. ");
    // digitou direto o código, sem tocar em "Tenho um código": confere já
    await setConv({ step: "cupomcod" });
    conv = { ...conv, step: "cupomcod" };
  }

  /* Ela digita o código; o robô confere (sem ocupar vaga ainda), mostra o que
     muda e pede confirmação. A vaga na campanha só é ocupada junto da reserva. */
  if (conv.step === "cupomcod") {
    if (rid === "cupom:nao") return seguirSemCodigo();
    if (rid === "cupom:ok" && conv.voucher?.startsWith("?")) {
      const codigo = conv.voucher.slice(1);
      await setConv({ voucher: codigo });
      conv = { ...conv, voucher: codigo };
      return cadastrarECobrar(freqDaConversa(), extrasDaConversa());
    }
    if (rid === "cupom:sim") return telaDigitarCodigo();
    if (!body) return telaDigitarCodigo("Não entendi 🤔. ");
    const slot = conv.slotId ? await prisma.slot.findUnique({ where: { id: conv.slotId } }) : null;
    if (!slot) return telaUnidade("Esse horário expirou. ");
    const freq = freqDaConversa();
    const avulsa = freq === "avulso";
    const v = await buscarVoucher(body);
    try {
      await conferirVoucher(v, { contexto: avulsa ? "avulsa" : "matricula", freq: avulsa ? null : freq, unidade: slot.unit, cpf: conv.cpf });
    } catch (e) {
      await setConv({ voucher: null });
      return waButtons(msg.from, `${e.message}\n\nConfira e digite de novo, ou siga sem código 👇`, [
        { id: "cupom:nao", title: "Seguir sem código" },
      ]);
    }
    const p = primeiroPagamentoComVoucher(v, {
      avulsa,
      mensalidade: avulsa ? 0 : valorDoPlano(freq),
      taxa: avulsa ? 0 : taxaMatriculaAtual(),
      valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
    });
    await setConv({ voucher: "?" + v.codigo });
    return waButtons(msg.from,
      `🎟️ Código *${v.codigo}* válido!${v.descricao ? "\n" + v.descricao : ""}\n\n` +
      descreverBeneficios(v).map((t) => `• ${t}`).join("\n") + "\n\n" +
      (p.pacote
        ? `Pagamento de hoje: *${moedaBR(p.total)}* — o pacote (${p.pacote.meses} × ${moedaBR(p.pacote.mensalidade)}${p.taxa ? ` + taxa de matrícula ${moedaBR(p.taxa)}` : ""}), no lugar da 1ª mensalidade. ` +
          `A próxima mensalidade vence em ${p.pacote.volta}, no mesmo dia do mês de hoje.\n\nPosso usar este código?`
        : `Pagamento de hoje: de ~${moedaBR(p.totalSem)}~ por *${moedaBR(p.total)}*.\n\nPosso usar este código?`),
      [
        { id: "cupom:ok", title: "✅ Usar o código" },
        { id: "cupom:nao", title: "Seguir sem código" },
      ]);
  }

  /* Aguardando o Pix. A conversa não avança sozinha: quem move daqui é o
     webhook do Sicredi (avisarMatriculaConfirmada) ou o prazo estourando. */
  if (conv.step === "cobranca") {
    const b = conv.bookingId ? await prisma.booking.findUnique({ where: { id: conv.bookingId } }) : null;
    if (b && b.paid) {
      await setConv({ step: "done", bookingId: null, slotId: null });
      return waButtons(
        msg.from,
        `Seu pagamento já está confirmado e sua vaga garantida! 💚\n\n` +
        `📱 *Acesse o Portal da Aluna:*\n${WA_PORTAL_URL}\n\n` +
        `Entre com seu CPF e cadastre seu *PIN de 4 dígitos* para gerenciar suas aulas e acompanhar seu plano.`,
        [{ id: "new", title: "🔄 Marcar outra aula" }]
      );
    }
    return waButtons(msg.from, "Ainda não vi o pagamento cair por aqui. Assim que cair, eu te aviso na hora. 💚", [
      { id: "duvida:pix", title: "💠 Reenviar o Pix" },
      { id: "humano", title: "Falar com atendente" },
    ]);
  }

  return telaUnidade();
}

/* ---------- CLIENTS ---------- */
app.post(
  "/api/clients",
  wrap(async (req, res) => {
    const { phone, email, cpf, unit, tags, notes, birthday, level, firstClass, plan, mensalistaTipo, monthlyValue, billingDay } = req.body;
    const name = padronizarNome(req.body.name);
    if (!name) return res.status(400).json({ error: "name é obrigatório" });
    const cpfDigits = onlyDigits(cpf);
    if (cpfDigits && !validarCPF(cpfDigits))
      return res.status(400).json({ error: "CPF inválido. Verifique os números digitados." });
    const unidade = unit || UNITS[0];
    if (!SETTINGS.units.includes(unidade)) return res.status(400).json({ error: "Escolha uma unidade válida." });
    const client = await withEnrollment(prisma, db => createEnrollment(db, {
      name, phone: phone || "", email: (email || "").trim() || null, cpf: cpfDigits || null,
      unit: unidade, tags: JSON.stringify(tags || []), notes: notes || "",
      birthday: birthday || null, level: level || null, firstClass: !!firstClass,
      plan: plan === "mensalista" ? "mensalista" : "avulso",
      mensalistaTipo: mensalistaTipo === "escala" ? "escala" : "fixo",
      monthlyValue: monthlyValue === "" || monthlyValue == null ? null : Number(monthlyValue),
      billingDay: billingDay === "" || billingDay == null ? null : Math.min(28, Math.max(1, parseInt(billingDay, 10) || 0)) || null,
    }));
    res.json(client);
  })
);

app.patch(
  "/api/clients/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const { name, phone, email, cpf, unit, tags, notes, birthday, level, firstClass, plan, mensalistaTipo, status, monthlyValue, billingDay } = req.body;
    const data = {};
    if (name !== undefined) data.name = padronizarNome(name);
    if (phone !== undefined) data.phone = phone;
    if (email !== undefined) data.email = (email || "").trim() || null;
    if (cpf !== undefined) {
      const cpfDigits = onlyDigits(cpf);
      if (cpfDigits && !validarCPF(cpfDigits))
        return res.status(400).json({ error: "CPF inválido. Verifique os números digitados." });
      data.cpf = cpfDigits || null;
    }
    if (unit !== undefined) {
      if (!SETTINGS.units.includes(unit)) return res.status(400).json({ error: "Escolha uma unidade válida." });
      data.unit = unit;
    }
    if (tags !== undefined) data.tags = JSON.stringify(tags);
    if (notes !== undefined) data.notes = notes;
    if (birthday !== undefined) data.birthday = birthday || null;
    if (level !== undefined) data.level = level || null;
    if (firstClass !== undefined) data.firstClass = !!firstClass;
    if (plan !== undefined) data.plan = plan === "mensalista" ? "mensalista" : "avulso";
    // fixo = dia e hora fixos (agenda montada pela Inêz) | escala = ela marca durante a semana.
    // podeSabado e podeNoite não entram aqui: continuam na tabela como histórico,
    // mas não governam nada desde que as regras de sábado (30/08) e das 18h
    // (26/08) foram removidas.
    if (mensalistaTipo !== undefined) data.mensalistaTipo = mensalistaTipo === "escala" ? "escala" : "fixo";
    // "cancelado" = rompeu com o curso; perde o direito a reposição
    if (status !== undefined) data.status = status === "cancelado" ? "cancelado" : "ativo";
    // reativada pela ficha: a volta pelo autoatendimento pela metade é descartada (volta.js)
    if (data.status === "ativo") Object.assign(data, SEM_VOLTA);
    if (monthlyValue !== undefined) data.monthlyValue = monthlyValue === "" || monthlyValue == null ? null : Number(monthlyValue);
    if (billingDay !== undefined) data.billingDay = billingDay === "" || billingDay == null ? null : Math.min(28, Math.max(1, parseInt(billingDay, 10) || 0)) || null;

    const { client, antes, trocouNome } = await withEnrollment(prisma, async tx => {
      const antes = await tx.client.findUnique({ where: { id } });
      if (!antes) throw Object.assign(new Error("Cadastro não encontrado."), { status: 404 });
      await checkEnrollmentChange(tx, antes, data);
      const trocouNome = !!data.name && data.name !== antes.name;
      if (trocouNome || (data.unit !== undefined && data.unit !== antes.unit)) {
        await bindPortalBookingScope(tx, antes, { allowUniqueName: true });
        await tx.booking.updateMany({
          where: bookingWhere(antes),
          data: { clientId: id, ...(trocouNome ? { clientName: data.name } : {}) },
        });
        if (trocouNome) {
          await tx.waitlist.updateMany({
            where: { name: antes.name, phone: antes.phone || "", ...(antes.unit ? { slot: { unit: antes.unit } } : {}) },
            data: { name: data.name },
          });
        }
      }
      const client = await tx.client.update({ where: { id }, data });
      return { client, antes, trocouNome };
    });
    if (trocouNome) console.log(`[nome] "${antes.name}" → "${data.name}" (aulas e lista de espera atualizadas)`);

    /* Virou INATIVA agora: a agenda e a cobrança dela param junto. Sem isso, a
       aluna que sai continua ocupando vaga nas turmas e recebendo cobranças.
       Todas as aulas futuras são removidas da grade e todas as mensalidades
       pendentes são canceladas automaticamente. */
    let encerrado = null;
    if (data.status === "cancelado" && antes && antes.status !== "cancelado") {
      encerrado = await encerrarAluna(client);
    }
    if (data.mensalistaTipo === "escala" && antes && antes.mensalistaTipo !== "escala") {
      await limparGradeRecorrenteAoVirarEscala(client);
    }
    /* Mexeu no status: a tela precisa dizer o que acontece com a cobrança.
       Inativou → nenhuma mensalidade nova nasce enquanto ela estiver assim, e
       `cobranca` diz qual seria a próxima quando reativar. Reativou → é a data
       em que a cobrança volta de fato. */
    const mudouStatus = data.status !== undefined && antes && data.status !== antes.status;
    const cobranca = mudouStatus ? await proximaCobranca(client) : undefined;
    res.json({
      ...client,
      encerrado,
      ...(mudouStatus ? { cobranca, cobrancaSuspensa: client.status === "cancelado" } : {}),
    });
  })
);

/* Quando a aluna vira "escala", ela não participa mais de grade fixa replicada.
   As aulas da semana corrente são preservadas (para ela não perder a aula que já
   iria frequentar), e todas as aulas futuras recorrentes das semanas seguintes
   são removidas do banco, liberando as vagas na turma. */
async function limparGradeRecorrenteAoVirarEscala(client) {
  const hoje = todayISO();
  const d = new Date(hoje + "T00:00Z");
  const fimSemana = addDays(hoje, 6 - ((d.getUTCDay() + 6) % 7));

  const removidas = await prisma.booking.deleteMany({
    where: {
      ...bookingWhere(client),
      date: { gt: fimSemana },
      status: { not: "cancelada" },
      paymentMethod: PGTO_PLANO,
    },
  });

  if (removidas.count > 0) {
    console.log(`[escala] ${client.name} virou escala: ${removidas.count} aula(s) futuras recorrentes removidas (após ${fimSemana}).`);
  }
  return removidas.count;
}

/* Derruba o que estava marcado para a frente quando a aluna sai do curso.
   Exclui as aulas da grade sem deixar registros fantasmas/cancelados poluindo turmas,
   e salva snapshot completo no undoManager para suporte ao Ctrl+Z. */
async function encerrarAluna(client) {
  const t = todayISO();
  // 1. Coleta todas as aulas futuras da aluna para backup antes de excluir
  const aulasParaRemover = await prisma.booking.findMany({
    where: { ...bookingWhere(client), date: { gte: t } },
  });

  // 2. Exclui definitivamente as aulas futuras da grade sem deixar registros fantasmas
  const deletadas = await prisma.booking.deleteMany({
    where: { ...bookingWhere(client), date: { gte: t } },
  });

  // 3. Cancela todas as mensalidades pendentes da aluna (mês atual e futuros)
  const mensalidadesPendentes = await prisma.invoice.findMany({
    where: { clientId: client.id, status: "pendente" },
  });
  if (mensalidadesPendentes.length > 0) {
    /* O QR guardado sai junto: ele é fechado no banco logo abaixo, e se a
       inscrição for reativada a mensalidade volta sem ele e ganha uma via nova
       (o txid fica, para a via seguinte não repetir número). */
    await prisma.invoice.updateMany({
      where: { id: { in: mensalidadesPendentes.map((i) => i.id) } },
      data: { status: "cancelado", pixCode: null, pixExpiresOn: null, encargosAte: null },
    });
    for (const i of mensalidadesPendentes) await fecharPixDaMensalidade(i, "aluna inativada");
  }

  // 4. Salva no undoManager (backup da aluna + histórico de Ctrl+Z)
  undoManager.saveClientBackup(client.id, {
    client: { ...client },
    bookings: aulasParaRemover,
    invoiceIds: mensalidadesPendentes.map((i) => i.id),
  });

  undoManager.pushAction({
    type: "inativar_aluna",
    description: `Inativação de ${client.name}`,
    client: { ...client },
    bookings: aulasParaRemover,
    invoiceIds: mensalidadesPendentes.map((i) => i.id),
  });

  // Aula extra comprada e ainda não usada fica pendurada — o valor foi pago e
  // não é devolvido, então quem decide o que fazer com ela é a Inêz.
  const extrasPagas = await prisma.extraPass.count({ where: { clientId: client.id, status: "pago" } });
  console.log(`[encerramento] ${client.name}: ${deletadas.count} aula(s) excluídas da grade sem deixar registro e ${mensalidadesPendentes.length} mensalidade(s) canceladas.`);
  return { aulas: deletadas.count, mensalidades: mensalidadesPendentes.length, extrasPagas, canUndo: true };
}

async function reativarAlunaComManutencao(clientId) {
  const client = await prisma.client.findUnique({ where: { id: clientId } });
  if (!client) throw new Error("Aluna não encontrada");

  // 1. Atualiza status de volta para ativo (e descarta a volta pelo
  //    autoatendimento que estivesse pela metade — volta.js)
  const atualizada = await prisma.client.update({
    where: { id: clientId },
    data: { status: "ativo", ...SEM_VOLTA },
  });

  // 2. Busca o backup de aulas salvas
  const backup = undoManager.getClientBackup(clientId);
  let aulasRestauradas = 0;

  if (backup && Array.isArray(backup.bookings) && backup.bookings.length > 0) {
    for (const b of backup.bookings) {
      if (fechadoParaRestaurar(b)) continue;
      let targetSlotId = b.slotId;
      const slotExiste = await prisma.slot.findUnique({ where: { id: targetSlotId } });
      if (!slotExiste) {
        // Se a turma foi excluída por completo no meio tempo, recria o slot
        const slotNovo = await prisma.slot.create({
          data: {
            date: b.date,
            time: b.time,
            unit: b.unit,
            prof: b.prof || profFor(b.unit),
            capacity: CAPACITY_PADRAO,
          },
        });
        targetSlotId = slotNovo.id;
      }

      await prisma.booking.create({
        data: {
          clientName: b.clientName,
          phone: b.phone || client.phone || "",
          unit: b.unit,
          date: b.date,
          time: b.time,
          prof: b.prof,
          slotId: targetSlotId,
          seriesId: b.seriesId,
          status: b.status === "cancelada" ? "confirmada" : (b.status || "confirmada"),
          attendance: b.attendance || "",
          absenceReason: "",
          value: b.value ?? 80,
          taxaMatricula: b.taxaMatricula,
          paid: b.paid ?? false,
          paymentMethod: b.paymentMethod,
          paymentDate: b.paymentDate,
        },
      });
      aulasRestauradas++;
    }

    /* Reativa mensalidades que foram canceladas no encerramento. Sem QR: o
       antigo foi fechado no banco na inativação, e um código morto na tela é
       pior que nenhum — o portal (ou o botão do painel) emite uma via nova. */
    if (Array.isArray(backup.invoiceIds) && backup.invoiceIds.length > 0) {
      await prisma.invoice.updateMany({
        where: { id: { in: backup.invoiceIds }, status: "cancelado" },
        data: { status: "pendente", pixCode: null, pixExpiresOn: null, encargosAte: null },
      });
    }
  }

  /* A cobrança volta junto com o cadastro. Dizer QUANDO é o que fecha a conta
     para quem reativa: enquanto ela estava inativa nada nascia, e a pergunta
     seguinte é sempre "e a mensalidade dela, cai quando?". */
  const cobranca = await proximaCobranca(atualizada);
  return {
    ok: true,
    client: atualizada,
    aulasRestauradas,
    cobranca,
    message:
      `${client.name} reativada com sucesso! ${aulasRestauradas} aula(s) restauradas na agenda.` +
      (cobranca
        ? ` Mensalidade de ${compPorExtenso(cobranca.competencia)}: ${cobranca.naProximaRodada ? "pode ser gerada agora" : `gerada em ${dataBR(cobranca.geraEm)}`}.`
        : ""),
  };
}

async function reverterUltimoUndo() {
  const action = undoManager.popAction();
  if (!action) {
    return { ok: false, message: "Nenhuma ação recente para desfazer." };
  }

  if (action.type === "inativar_aluna") {
    const r = await reativarAlunaComManutencao(action.client.id);
    return {
      ok: true,
      undone: true,
      actionType: action.type,
      message: `Inativação desfeita! ${action.client.name} reativada e ${r.aulasRestauradas} aula(s) restauradas na agenda.`,
    };
  }

  if (action.type === "excluir_aluna") {
    // Recria a aluna excluída
    const { id, createdAt, ...clientData } = action.client;
    const novoClient = await withEnrollment(prisma, async tx => {
      const restored = await createEnrollment(tx, { ...clientData, status: "ativo" });
      await tx.booking.updateMany({ where: { clientId: id }, data: { clientId: restored.id } });
      return restored;
    });

    let aulasRestauradas = 0;
    if (Array.isArray(action.bookings)) {
      for (const b of action.bookings) {
        if (fechadoParaRestaurar(b)) continue;
        let targetSlotId = b.slotId;
        const slotExiste = await prisma.slot.findUnique({ where: { id: targetSlotId } });
        if (!slotExiste) {
          const slotNovo = await prisma.slot.create({
            data: {
              date: b.date,
              time: b.time,
              unit: b.unit,
              prof: b.prof || profFor(b.unit),
              capacity: CAPACITY_PADRAO,
            },
          });
          targetSlotId = slotNovo.id;
        }

        await prisma.booking.create({
          data: {
            clientId: novoClient.id,
            clientName: novoClient.name,
            phone: novoClient.phone || b.phone || "",
            unit: b.unit,
            date: b.date,
            time: b.time,
            prof: b.prof,
            slotId: targetSlotId,
            seriesId: b.seriesId,
            status: b.status === "cancelada" ? "confirmada" : (b.status || "confirmada"),
            attendance: b.attendance || "",
            absenceReason: "",
            value: b.value ?? 80,
            taxaMatricula: b.taxaMatricula,
            paid: b.paid ?? false,
            paymentMethod: b.paymentMethod,
            paymentDate: b.paymentDate,
          },
        });
        aulasRestauradas++;
      }
    }

    return {
      ok: true,
      undone: true,
      actionType: action.type,
      message: `Exclusão desfeita! Cadastro de ${novoClient.name} recriado com ${aulasRestauradas} aula(s) restauradas na agenda.`,
    };
  }

  return { ok: false, message: `Tipo de ação desconhecido: ${action.type}` };
}

app.post(
  "/api/undo",
  wrap(async (req, res) => {
    const result = await reverterUltimoUndo();
    res.json(result);
  })
);

app.get(
  "/api/undo/status",
  wrap(async (req, res) => {
    res.json(undoManager.getStatus());
  })
);

app.post(
  "/api/clients/:id/reativar",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const result = await reativarAlunaComManutencao(id);
    res.json(result);
  })
);

/* CÓDIGO DE CAMPANHA na baixa da lead (26/11/2026): a aluna nova que pagou por
   fora (ex.: o PACOTEVERAO em dinheiro) entra exatamente como se o Pix da
   matrícula com o código tivesse caído — o valor é o da campanha, calculado
   aqui (nunca o digitado), e a matrícula segue por registrarMatriculaPaga →
   confirmarVoucherDaReserva, que grava os meses do pacote.
   O código vem da tela ou da própria reserva (ela começou pelo site com o
   código e o Pix venceu). `semCodigo`: a Inêz tirou o código — o uso da
   reserva é cancelado e a vaga volta para a campanha.
   `reservar`: false só confere (prévia da tela). */
async function codigoDaBaixaDaLead(client, booking, { codigo = "", semCodigo = false, reservar = false, pagoEm = null } = {}) {
  const usoDaReserva = booking
    ? await prisma.voucherUso.findFirst({
        where: { bookingId: booking.id, contexto: "matricula", status: { in: ["reservado", "expirado"] } },
        include: { voucher: true }, orderBy: { id: "desc" },
      })
    : null;
  const pedido = String(codigo || "").trim();
  if (semCodigo || (!pedido && !usoDaReserva)) {
    if (reservar && usoDaReserva) await prisma.voucherUso.update({ where: { id: usoDaReserva.id }, data: { status: "cancelado" } });
    return null;
  }
  if (!booking)
    throw erroVoucher(`Marque a aula de matrícula de ${client.name} na agenda antes de dar baixa com o código — o pacote nasce da matrícula.`, 400);
  const freq = freqDoPlano(client.weeklyFreq);
  let v = usoDaReserva?.voucher || null;
  let uso = usoDaReserva;
  if (pedido) {
    const outro = await buscarVoucher(pedido);
    if (!outro) throw erroVoucher("Código não encontrado. Confira se digitou certinho.", 404);
    if (!v || v.id !== outro.id) { v = outro; uso = null; }
  }
  const pagamento = primeiroPagamentoComVoucher(v, {
    avulsa: false, mensalidade: valorDoPlano(freq), taxa: taxaMatriculaAtual(),
    valorAvulsa: Number(SETTINGS.valorAvulsa) || 40,
  });
  /* A campanha vale no DIA DO PAGAMENTO (pagou em 30/11, a baixa ficou para
     01/12: o código vale). Data no futuro não adianta nada: vale hoje. */
  const hoje = todayISO();
  const diaDaRegra = /^\d{4}-\d{2}-\d{2}$/.test(String(pagoEm || "")) && pagoEm < hoje ? pagoEm : hoje;
  const regra = { contexto: "matricula", freq, unidade: booking.unit || client.unit || null, hoje: diaDaRegra };
  if (!uso) {
    if (!reservar) {
      await conferirVoucher(v, { ...regra, clientId: client.id, cpf: client.cpf });
    } else {
      // trocou de código: o da reserva sai e devolve a vaga
      if (usoDaReserva) await prisma.voucherUso.update({ where: { id: usoDaReserva.id }, data: { status: "cancelado" } });
      uso = await reservarUsoVoucher(v, regra, {
        clientId: client.id, nome: client.name, cpf: onlyDigits(client.cpf) || null,
        contexto: "matricula", bookingId: booking.id, descontoCents: pagamento.descontoCents,
        resumo: descreverBeneficios(v).join(" · ").slice(0, 300),
      });
    }
  }
  return { v, uso, pagamento, daReserva: !!usoDaReserva && usoDaReserva.voucherId === v.id };
}

/* Prévia da baixa com código: a tela mostra o valor da campanha antes de confirmar. */
app.post("/api/clients/:id/baixa-lead/previa", wrap(async (req, res) => {
  const client = await prisma.client.findUnique({ where: { id: Number(req.params.id) } });
  if (!client) return res.status(404).json({ error: "Aluno não encontrado." });
  const bookings = await prisma.booking.findMany({ where: { ...bookingWhere(client) }, orderBy: { id: "desc" } });
  const bk = bookings.find((b) => ehPagamentoDeMatricula(b.paymentMethod) || b.status === "aguardando") || bookings[0] || null;
  try {
    const r = await codigoDaBaixaDaLead(client, bk, { codigo: req.body?.codigo, semCodigo: !!req.body?.semCodigo, pagoEm: req.body?.paymentDate });
    if (!r) return res.json({ codigo: null });
    res.json({
      codigo: r.v.codigo, nome: r.v.nome, daReserva: r.daReserva, beneficios: descreverBeneficios(r.v),
      pagamento: r.pagamento,
      pacote: temPacote(r.v) ? { ...mesesDoPacote(r.v), volta: nomeMes(mesesDoPacote(r.v).volta) } : null,
    });
  } catch (e) {
    res.status(Number(e.code) || 409).json({ error: e.message });
  }
}));

/* Dar baixa manual em Lead (1ª aula avulsa ou matrícula/mensalidade paga por fora).
   - Atualiza o status do cliente para "ativo" (sai da lista de Leads)
   - Confirma a reserva e registra o pagamento
   - Se aula avulsa: marca firstClass: true (vai para aba 1ª Aula Pagas) e cria a fatura quitada no financeiro
   - Se mensalista: confirma matrícula e converte em mensalista
*/
app.post(
  "/api/clients/:id/baixa-lead",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const client = await prisma.client.findUnique({ where: { id } });
    if (!client) return res.status(404).json({ error: "Aluno não encontrado." });

    const dataPgto = req.body?.paymentDate || todayISO();
    const formaPgto = req.body?.paymentMethod || "Pix";
    const compAtualStr = competenciaAtual();

    // Busca reservas associadas ao cliente
    const bookings = await prisma.booking.findMany({
      where: { ...bookingWhere(client) },
      orderBy: { id: "desc" },
    });

    const isMensalista = client.plan === "mensalista" || client.matriculaStatus === "pendente" || (client.weeklyFreq && client.weeklyFreq > 0);
    let valorFinal = req.body?.value !== undefined && req.body?.value !== null && req.body?.value !== ""
      ? Number(req.body.value)
      : null;

    let bookingAtualizado = null;
    let matriculaConvertida = null;
    let reativouAula = false;
    let comCodigoLog = null;

    if (isMensalista) {
      // Caso Mensalista / Matrícula
      const valorPadrao = Number(valorDoPlano(client.weeklyFreq)) || PRECOS_PADRAO[`valorPlano${freqDoPlano(client.weeklyFreq)}x`];
      if (valorFinal === null) valorFinal = valorPadrao;

      // Procura reserva de matrícula ou a mais recente
      const bkMatricula = bookings.find((b) => ehPagamentoDeMatricula(b.paymentMethod) || b.status === "aguardando") || bookings[0];
      // Código de campanha (ex.: pacote pago por fora): o valor é o da campanha
      let comCodigo = null;
      try {
        comCodigo = await codigoDaBaixaDaLead(client, bkMatricula || null, {
          codigo: req.body?.codigo, semCodigo: !!req.body?.semCodigo, reservar: true, pagoEm: dataPgto,
        });
      } catch (e) {
        return res.status(Number(e.code) || 409).json({ error: e.message });
      }
      if (comCodigo) { valorFinal = comCodigo.pagamento.total; comCodigoLog = comCodigo.v.codigo; }
      if (bkMatricula) {
        bookingAtualizado = await prisma.booking.update({
          where: { id: bkMatricula.id },
          data: {
            paid: true,
            status: "confirmada",
            paymentMethod: ehPagamentoDeMatricula(bkMatricula.paymentMethod) ? bkMatricula.paymentMethod : MARCA_MATRICULA,
            paymentDate: dataPgto,
            holdUntil: null,
            absenceReason: "",
            value: valorFinal,
            // com código, a taxa é a que a campanha deixou (0 na isenção) — é ela
            // que separa a mensalidade do pagamento (mensalidadeDaReserva)
            ...(comCodigo ? { taxaMatricula: comCodigo.pagamento.taxa || null } : {}),
          },
        });
        matriculaConvertida = await registrarMatriculaPaga(bookingAtualizado);
        if (comCodigo) {
          await anotarNaFicha(client.id,
            `💵 ${fmtDiaBR(dataPgto)}: matrícula com o código ${comCodigo.v.codigo} paga por fora (${formaPgto}), ${moedaBR(valorFinal)} — baixa manual${req.admin?.username ? ` de ${req.admin.username}` : ""}.`);
        }
        await avisarMatriculaConfirmada(bookingAtualizado);
      } else {
        // Sem booking prévio: atualiza cliente diretamente
        await prisma.client.update({
          where: { id: client.id },
          data: {
            status: "ativo",
            matriculaStatus: "paga",
            matriculaAt: dataPgto,
            plan: "mensalista",
          },
        });
      }

      // Garante fatura quitada no Financeiro
      const jaExisteInv = await prisma.invoice.findFirst({
        where: { clientId: client.id, competencia: compAtualStr },
      });
      if (!jaExisteInv) {
        await prisma.invoice.create({
          data: {
            clientId: client.id,
            competencia: compAtualStr,
            amountCents: Math.round(valorFinal * 100),
            dueDate: dataPgto,
            status: "pago",
            paidAt: dataPgto,
            baixaManual: true,
          },
        });
      } else if (jaExisteInv.status !== "pago") {
        await prisma.invoice.update({
          where: { id: jaExisteInv.id },
          data: { status: "pago", paidAt: dataPgto, baixaManual: true },
        });
        await fecharPixDaMensalidade(jaExisteInv, "baixa manual do lead");
      }
    } else {
      // Caso Aula Avulsa
      /* O pagamento da avulsa fica registrado NA AULA (não há mais fatura).
         Sem aula marcada, o dinheiro não teria onde ficar. */
      if (!bookings.length)
        return res.status(400).json({ error: `Marque a aula avulsa de ${client.name} na agenda antes de dar baixa — o pagamento fica registrado na aula.` });
      const valorPadrao = Number(SETTINGS.valorAvulsa) || 40;
      if (valorFinal === null) {
        valorFinal = bookings[0]?.value ? Number(bookings[0].value) : valorPadrao;
      }

      // Atualiza o cliente para ativo e firstClass: true (assim ele vai para a aba "1ª Aula (Pagas)")
      await prisma.client.update({
        where: { id: client.id },
        data: {
          status: "ativo",
          firstClass: true,
          matriculaStatus: "nao_aplica",
          plan: "avulso",
        },
      });

      // Se houver reserva da aluna:
      const bk = bookings[0];
      if (bk) {
        let deveReativar = bk.status === "aguardando";
        if (bk.status === "cancelada" && bk.date >= todayISO()) {
          const slot = await prisma.slot.findUnique({ where: { id: bk.slotId } });
          const occ = await occupancy(bk.slotId);
          if (slot && !semVaga(slot, occ)) {
            deveReativar = true;
            reativouAula = true;
          }
        }

        bookingAtualizado = await prisma.booking.update({
          where: { id: bk.id },
          data: {
            paid: true,
            status: deveReativar ? "confirmada" : bk.status,
            paymentMethod: formaPgto,
            paymentDate: dataPgto,
            holdUntil: null,
            ...(deveReativar ? { absenceReason: "" } : {}),
            value: valorFinal,
          },
        });
        await avisarMatriculaConfirmada(bookingAtualizado);
      }
      /* Sem fatura: a avulsa não é mensalidade (ver registrarAulaAvulsaPaga).
         O dinheiro fica na reserva e sai em Vendas como aula avulsa. */
    }

    /* Pagou por fora: o QR da reserva de entrada (avulsa ou matrícula) não pode
       continuar pagável no banco. `bookings` é a foto de ANTES da baixa, então
       pega também a reserva que acabou de ser quitada aqui. */
    await fecharPixDasReservas(bookings, "baixa manual do lead");

    const clientAtualizado = await prisma.client.findUnique({ where: { id: client.id } });
    console.log(`[baixa lead] ${client.name} (id ${client.id}) ativado com pagamento ${formaPgto} R$ ${valorFinal}${comCodigoLog ? ` com o código ${comCodigoLog}` : ""}.`);

    res.json({
      ok: true,
      client: clientAtualizado,
      booking: bookingAtualizado,
      reativouAula,
      message: `Baixa registrada com sucesso! ${client.name} agora está ativa.`,
    });
  })
);

app.delete(
  "/api/clients/:id",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const cli = await prisma.client.findUnique({ where: { id } });
    if (!cli) return res.json({ ok: true });

    // Salva snapshot para Ctrl+Z
    const aulas = await prisma.booking.findMany({
      where: { ...bookingWhere(cli), date: { gte: todayISO() } },
    });
    const invoices = await prisma.invoice.findMany({
      where: { clientId: id },
    });

    undoManager.pushAction({
      type: "excluir_aluna",
      description: `Exclusão do cadastro de ${cli.name}`,
      client: { ...cli },
      bookings: aulas,
      invoices: invoices,
    });

    // remove as aulas futuras e a lista de espera da pessoa; o histórico passado é mantido
    await prisma.booking.deleteMany({ where: { ...bookingWhere(cli), date: { gte: todayISO() } } });
    await prisma.waitlist.deleteMany({ where: { name: cli.name, phone: cli.phone || "", ...(cli.unit ? { slot: { unit: cli.unit } } : {}) } });
    await prisma.client.delete({ where: { id } }); // mensalidades caem junto (cascade)
    res.json({ ok: true, canUndo: true });
  })
);

/* ---------- WAITLIST ---------- */
app.post(
  "/api/slots/:id/waitlist",
  wrap(async (req, res) => {
    const slotId = Number(req.params.id);
    const name = padronizarNome(req.body.name);
    const { phone } = req.body;
    if (!name) return res.status(400).json({ error: "name é obrigatório" });
    const slot = await prisma.slot.findUnique({ where: { id: slotId } });
    if (turmaFechada(slot)) return res.status(409).json({ error: TURMA_FECHADA });
    const entry = await prisma.waitlist.create({ data: { slotId, name, phone: phone || "" } });
    res.json(entry);
  })
);

app.delete(
  "/api/waitlist/:id",
  wrap(async (req, res) => {
    await prisma.waitlist.delete({ where: { id: Number(req.params.id) } });
    res.json({ ok: true });
  })
);

app.post(
  "/api/waitlist/:id/promote",
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    const w = await prisma.waitlist.findUnique({ where: { id }, include: { slot: true } });
    if (!w) return res.status(404).json({ error: "Entrada não encontrada" });
    if (barrarFeriado(res, w.slot.date, w.slot.unit)) return;
    if (turmaFechada(w.slot)) return res.status(409).json({ error: TURMA_FECHADA });
    const occ = await occupancy(w.slotId);
    if (occ >= w.slot.capacity) return res.status(409).json({ error: "Turma ainda está lotada." });
    const client = await ensureClient(w.name, w.phone, w.slot.unit, []);
    const booking = await prisma.booking.create({
      data: {
        clientId: client.id,
        clientName: client.name,
        phone: w.phone || "",
        unit: w.slot.unit,
        date: w.slot.date,
        time: w.slot.time,
        prof: w.slot.prof,
        slotId: w.slotId,
        status: "aguardando",
        value: 0,
      },
    });
    await prisma.waitlist.delete({ where: { id } });
    res.json(booking);
  })
);

/* ---------- PORTAL DO ALUNO (identificado pelo WhatsApp) ---------- */
app.get(
  "/api/portal/:phone",
  wrap(async (req, res) => {
    const phone = onlyDigits(req.params.phone);
    if (phone.length < 8) return res.status(400).json({ error: "Número de WhatsApp inválido." });
    const [allBookings, clients, slots] = await Promise.all([
      prisma.booking.findMany({ orderBy: [{ date: "asc" }, { time: "asc" }] }),
      prisma.client.findMany(),
      prisma.slot.findMany(),
    ]);
    const mine = allBookings.filter((b) => onlyDigits(b.phone) === phone);
    const cli = clients.find((c) => onlyDigits(c.phone) === phone) || null;
    const t = todayISO();
    const occ = {};
    allBookings.filter((b) => b.status !== "cancelada").forEach((b) => { occ[b.slotId] = (occ[b.slotId] || 0) + 1; });
    const available = slots
      // feriado não é oferecido: a escola não abre naquele dia
      .filter((s) => s.date >= t && !feriadoNoDia(s.date, s.unit) && !semVaga(s, occ[s.id] || 0))
      .map((s) => ({ id: s.id, date: s.date, time: s.time, unit: s.unit, prof: s.prof || profFor(s.unit), vagas: s.capacity - (occ[s.id] || 0) }))
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    res.json({
      found: !!cli || mine.length > 0,
      client: cli
        ? { name: cli.name, phone: cli.phone, unit: cli.unit }
        : (mine[0] ? { name: mine[0].clientName, phone: mine[0].phone, unit: mine[0].unit } : null),
      bookings: mine,
      available,
      meta: { units: SETTINGS.units, valorPadrao: SETTINGS.valorPadrao, pixKey: SETTINGS.pixKey, pixName: SETTINGS.pixName },
    });
  })
);

app.post(
  "/api/portal/:phone/book",
  wrap(async (req, res) => {
    const client = req.portalClient;
    const slot = await prisma.slot.findUnique({ where: { id: Number(req.body.slotId) } });
    if (!slot) return res.status(404).json({ error: "Horário não encontrado." });
    if (client.unit && client.unit !== slot.unit) return res.status(403).json({ error: "A aula pertence a outra unidade." });
    if (barrarFeriado(res, slot.date, slot.unit)) return;
    if (turmaFechada(slot)) return res.status(409).json({ error: TURMA_FECHADA });
    if ((await occupancy(slot.id)) >= slot.capacity) return res.status(409).json({ error: "Esta turma acabou de lotar. Escolha outro horário." });
    const booking = await prisma.booking.create({
      data: { clientId: client.id, clientName: client.name, phone: client.phone, unit: slot.unit, date: slot.date, time: slot.time, prof: slot.prof, slotId: slot.id, status: "aguardando", value: 0 },
    });
    res.json(booking);
  })
);

async function ownedBooking(client, bookingId) {
  const b = await prisma.booking.findUnique({ where: { id: Number(bookingId) } });
  if (!ownsPortalBooking(client, b)) return null;
  return b;
}

app.post(
  "/api/portal/:phone/cancel/:bookingId",
  wrap(async (req, res) => {
    const b = await ownedBooking(req.portalClient, req.params.bookingId);
    if (!b) return res.status(403).json({ error: "Marcação não encontrada para este WhatsApp." });
    const cancelada = await prisma.booking.update({ where: { id: b.id }, data: { status: "cancelada" } });
    await fecharPixDasReservas([b], "reserva cancelada pela aluna");
    res.json(cancelada);
  })
);

app.post(
  "/api/portal/:phone/absence/:bookingId",
  wrap(async (req, res) => {
    const b = await ownedBooking(req.portalClient, req.params.bookingId);
    if (!b) return res.status(403).json({ error: "Marcação não encontrada para este WhatsApp." });
    res.json(await prisma.booking.update({ where: { id: b.id }, data: { attendance: "falta", absenceReason: (req.body.reason || "").slice(0, 500) } }));
  })
);

/* ---------- FERIADOS ----------
   O calendário (`feriados`) é o que vale na porta da escola: nacionais
   calculados + o que a Inêz cadastrou. `manuais` é só o que ela digitou, que é
   o que a tela de Configurações deixa editar. */
/* Estado e chave do feriado no próprio dia da agenda. O nome vem do calendário
   automático; a chave só decide se aquela UNIDADE terá aulas. */
app.get("/api/feriados-dia", wrap(async (req, res) => {
  const date = String(req.query?.date || "").slice(0, 10);
  const unit = String(req.query?.unit || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !unit)
    return res.status(400).json({ error: "Informe data e unidade." });
  const nome = feriadoDe(FERIADOS_BASE_POR_UNIDADE[unit], date);
  const hasClasses = !nome || !feriadoNoDia(date, unit);
  res.json({ date, unit, nome, hasClasses, isHoliday: !!nome });
}));

app.post("/api/feriados-dia", wrap(async (req, res) => {
  const date = String(req.body?.date || "").slice(0, 10);
  const unit = String(req.body?.unit || "");
  const hasClasses = !!req.body?.hasClasses;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !unit)
    return res.status(400).json({ error: "Informe data e unidade." });
  const nome = feriadoDe(FERIADOS_BASE_POR_UNIDADE[unit], date);
  if (!nome) return res.status(409).json({ error: "Esta data não é feriado nesta unidade." });
  if (hasClasses) {
    await prisma.holidayOverride.upsert({
      where: { date_unit: { date, unit } },
      update: { hasClasses: true },
      create: { date, unit, hasClasses: true },
    });
  } else {
    await prisma.holidayOverride.deleteMany({ where: { date, unit } });
  }
  await loadFeriados();
  const aulas = hasClasses ? [] : await prisma.booking.findMany({
    where: { date, unit, status: { not: "cancelada" } },
    orderBy: [{ time: "asc" }, { clientName: "asc" }],
  });
  res.json({ date, unit, nome, hasClasses, aulas });
}));

app.get("/api/feriados", wrap(async (_req, res) => {
  const manuais = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
  res.json({
    feriados: FERIADOS,
    feriadosPorUnidade: FERIADOS_POR_UNIDADE,
    feriadosBasePorUnidade: FERIADOS_BASE_POR_UNIDADE,
    aberturas: ABERTURAS_FERIADO,
    manuais,
  });
}));

/* Aulas ATIVAS marcadas num período — quem seria atingida se os dias fecharem.
   Não cancela nada: quem decide é a Inêz, olhando a lista.

   Só de hoje em diante e sem chamada feita: aula que já aconteceu (ou passou)
   não se cancela — o histórico não se reescreve, como na turma fechada. Cada
   aula sai marcada com `recesso` (vai virar crédito) e com `fechado` (o dia
   está mesmo fechado naquela unidade — com "Terá aula" ligado, não está). */
async function aulasDoPeriodo(dias, unit = "") {
  if (!dias.length) return [];
  const hoje = todayISO();
  const aulas = await prisma.booking.findMany({
    where: {
      date: { in: dias.filter((d) => d >= hoje) },
      ...(unit ? { unit } : {}),
      status: { not: "cancelada" },
    },
    orderBy: [{ date: "asc" }, { time: "asc" }, { clientName: "asc" }],
  });
  return aulas
    .filter((b) => !b.attendance && feriadoNoDia(b.date, b.unit))
    .map((b) => ({ ...b, recesso: recessoNoDia(b.date, b.unit) }));
}

// { dias, erro } a partir de `date` (início) e `fim` (opcional)
function periodoDoPedido(inicio, fim) {
  const ini = String(inicio || "").slice(0, 10);
  const ate = String(fim || "").slice(0, 10) || ini;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ini)) return { erro: "Data inválida — use AAAA-MM-DD." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ate)) return { erro: "Data final inválida — use AAAA-MM-DD." };
  if (ate < ini) return { erro: "A data final vem antes da inicial." };
  const dias = diasDoPeriodo(ini, ate);
  if (dias.length > PERIODO_MAX_DIAS) return { erro: `Período longo demais — no máximo ${PERIODO_MAX_DIAS} dias de uma vez.` };
  return { dias };
}

// '' = todas as unidades; senão tem que ser uma unidade cadastrada
function unidadeDoPedido(u) {
  const unit = String(u || "").trim();
  if (!unit || unit === "Todas") return { unit: "" };
  const unidades = SETTINGS.units?.length ? SETTINGS.units : UNITS;
  return unidades.includes(unit) ? { unit } : { erro: "Unidade desconhecida." };
}

/* Cadastrar (ou atualizar) feriado/recesso manual, de um dia ou de um PERÍODO
   (Vitor, 30/11/2026: o recesso de fim de ano não se cadastra dia a dia).

   `date` = início, `fim` = último dia (opcional), `unit` = '' para todas.
   `remove: true` marca o contrário: neste feriado a escola ABRE.
   `recesso: true` = a escola decidiu fechar — as aulas do período viram
   crédito garantido quando forem canceladas (ver RECESSO GERA CRÉDITO em
   feriados.js). Feriado comum continua sem crédito.

   A resposta traz as aulas já marcadas no período — a tela mostra a lista e
   pergunta se cancela. Nada é cancelado aqui. */
app.post("/api/feriados", wrap(async (req, res) => {
  const p = periodoDoPedido(req.body?.date, req.body?.fim);
  if (p.erro) return res.status(400).json({ error: p.erro });
  const u = unidadeDoPedido(req.body?.unit);
  if (u.erro) return res.status(400).json({ error: u.erro });
  const remove = !!req.body?.remove;
  const recesso = !remove && !!req.body?.recesso;
  const nome = String(req.body?.nome || "").trim().slice(0, 120) || (remove ? "A escola abre" : recesso ? "Recesso" : "Feriado");
  /* Num período, o feriado oficial que cai no meio (o Natal no recesso de fim
     de ano) fica de fora: já está fechado, continua com o próprio nome e não
     vira crédito. Só pula se for oficial em TODAS as unidades atingidas. */
  const alvo = u.unit ? [u.unit] : (SETTINGS.units?.length ? SETTINGS.units : UNITS);
  const oficial = (d) => alvo.every((x) => feriadoDe(FERIADOS_OFICIAIS_POR_UNIDADE[x], d));
  const gravar = remove || p.dias.length === 1 ? p.dias : p.dias.filter((d) => !oficial(d));
  const pulados = p.dias.filter((d) => !gravar.includes(d)).map((d) => ({ date: d, nome: feriadoDe(FERIADOS_OFICIAIS_POR_UNIDADE[alvo[0]], d) }));
  // Por callback: a auditoria (dataAudit.js) recusa a transação em lista, e a tela não salvava nada.
  await prisma.$transaction(async (tx) => {
    for (const date of gravar)
      await tx.holiday.upsert({
        where: { date_unit: { date, unit: u.unit } },
        update: { nome, remove, recesso },
        create: { date, unit: u.unit, nome, remove, recesso },
      });
  }, { maxWait: 5000, timeout: 15000 }); // até PERIODO_MAX_DIAS dias
  await loadFeriados();
  console.log(`[feriados] ${p.dias[0]}${p.dias.length > 1 ? ` a ${p.dias.at(-1)}` : ""} (${u.unit || "todas"}): ${remove ? "abre" : recesso ? "recesso" : "feriado"} — ${nome}.`);
  res.json({
    ok: true,
    dias: gravar.length,
    pulados,
    feriados: FERIADOS,
    // só faz sentido avisar quando o dia VIROU feriado
    aulas: remove ? [] : await aulasDoPeriodo(p.dias, u.unit),
  });
}));

/* Tirar da lista manual (o dia volta a valer o que o calendário nacional disser).
   `?unit=` tira só a linha daquela unidade ('' = a linha geral); sem o
   parâmetro, tira todas as linhas da data (compatível com a tela antiga).
   `?fim=` tira o período inteiro. Créditos já dados continuam — a aula foi
   cancelada e não volta sozinha. */
app.delete("/api/feriados/:date", wrap(async (req, res) => {
  const p = periodoDoPedido(req.params.date, req.query?.fim);
  if (p.erro) return res.status(400).json({ error: p.erro });
  const porUnidade = req.query?.unit !== undefined ? { unit: String(req.query.unit || "") } : {};
  const r = await prisma.holiday.deleteMany({ where: { date: { in: p.dias }, ...porUnidade } });
  await loadFeriados();
  res.json({ ok: true, removidos: r.count, feriados: FERIADOS });
}));

// As aulas que ainda estão marcadas num feriado/período (para a tela reabrir o aviso)
app.get("/api/feriados/:date/aulas", wrap(async (req, res) => {
  const p = periodoDoPedido(req.params.date, req.query?.fim);
  if (p.erro) return res.status(400).json({ error: p.erro });
  const u = unidadeDoPedido(req.query?.unit);
  if (u.erro) return res.status(400).json({ error: u.erro });
  res.json({ aulas: await aulasDoPeriodo(p.dias, u.unit) });
}));

/* Cancelar as aulas de um feriado ou de um período fechado.

   FERIADO: cancela SEM crédito de reposição — Vitor, 02/09/2026. O que a aluna
   contrata é a grade da escola, e a grade não tem aula em feriado: a
   mensalidade já é calculada sobre os dias em que a porta abre. Creditar o
   feriado pagaria a aluna duas vezes pelo mesmo dia.

   RECESSO: cancela COM compensação — Vitor, 30/11/2026. Foi a escola que
   fechou, então cada aluna recebe o que receberia se a turma fosse fechada
   pela escola (compensarAluna / destinoNaTurmaFechada): crédito garantido
   para a aula do plano, a reposição devolve o crédito gasto, o presente volta,
   a aula extra volta.

   A decisão é aula a aula, pelo dia e pela unidade DELA: num período que mistura
   Natal (feriado) e recesso, o Natal sai sem crédito e o resto com. */
app.post("/api/feriados/:date/cancelar-aulas", wrap(async (req, res) => {
  const p = periodoDoPedido(req.params.date, req.body?.fim);
  if (p.erro) return res.status(400).json({ error: p.erro });
  const u = unidadeDoPedido(req.body?.unit);
  if (u.erro) return res.status(400).json({ error: u.erro });
  const aulas = await aulasDoPeriodo(p.dias, u.unit);
  if (!aulas.length) {
    if (p.dias.length === 1 && !feriadoNoDia(p.dias[0], u.unit))
      return res.status(409).json({ error: "Este dia não está marcado como feriado." });
    return res.json({ ok: true, canceladas: 0, creditos: [], alunas: [] });
  }

  const quem = (req.admin?.nome || req.admin?.username || "a escola").slice(0, 60);
  const hoje = todayISO();
  const nomes = [...new Set(aulas.map((b) => b.clientName))];
  const fichas = nomes.length ? await prisma.client.findMany({ where: { name: { in: nomes } } }) : [];
  const alunas = [];
  for (const b of aulas) {
    const nome = feriadoNoDia(b.date, b.unit);
    const recesso = recessoNoDia(b.date, b.unit);
    // updateMany com o status na condição: duas abas clicando juntas não compensam duas vezes
    const r0 = await prisma.booking.updateMany({
      where: { id: b.id, status: { not: "cancelada" } },
      data: {
        status: "cancelada",
        holdUntil: null,
        absenceReason: (recesso
          ? `Recesso da escola: ${nome} — a aula foi compensada.`
          : `Feriado: ${nome} — a escola não abre.`).slice(0, 500),
      },
    });
    if (!r0.count) continue;
    await fecharPixDasReservas([b], recesso ? "recesso da escola" : "feriado");
    if (!recesso) {
      alunas.push({ bookingId: b.id, clientName: b.clientName, date: b.date, unit: b.unit, recesso: false, tipo: "nada", texto: "feriado — sem crédito" });
      continue;
    }
    const client = resolveBookingClient(b, fichas);
    let r;
    try {
      // A validade conta do dia em que a escola volta a abrir (01/12/2026)
      const volta = retornoDoRecesso(b.unit ? FERIADOS_POR_UNIDADE[b.unit] : FERIADOS, b.date);
      r = await compensarAluna(client, b, { date: b.date, time: b.time, unit: b.unit }, quem, {
        validadeDesde: volta,
        motivo: `Recesso da escola: aula de ${fmtTurma(b)}`,
      });
    } catch (e) {
      console.error(`[recesso] ${b.clientName}: aula de ${b.date} cancelada, mas a compensação falhou: ${e.message}`);
      r = { tipo: "erro", texto: "aula cancelada, mas não consegui registrar o crédito — confira na ficha" };
    }
    if (client && r.tipo !== "erro")
      await anotarNaFicha(client.id, `🏖️ ${fmtDiaBR(hoje)}: recesso da escola (${nome}) — aula de ${fmtTurma(b)} cancelada por ${quem}; ${r.texto}.`);
    alunas.push({ bookingId: b.id, clientId: client?.id || null, clientName: b.clientName, date: b.date, unit: b.unit, recesso: true, ...r });
  }
  const creditos = alunas.filter((a) => a.recesso && a.tipo !== "nada" && a.tipo !== "erro");
  console.log(`[feriados] ${p.dias[0]}${p.dias.length > 1 ? ` a ${p.dias.at(-1)}` : ""}: ${alunas.length} aula(s) cancelada(s), ${creditos.length} compensada(s), por ${quem}.`);
  res.json({ ok: true, canceladas: alunas.length, creditos, alunas });
}));

/* ---------- SETTINGS ---------- */
app.get("/api/settings", wrap(async (req, res) => res.json(SETTINGS)));

app.put(
  "/api/settings",
  wrap(async (req, res) => {
    const b = req.body;
    const data = {};
    if (b.valorPadrao !== undefined) data.valorPadrao = Number(b.valorPadrao) || SETTINGS.valorPadrao;
    if (b.capacidadePadrao !== undefined) data.capacidadePadrao = Math.max(1, parseInt(b.capacidadePadrao, 10) || SETTINGS.capacidadePadrao);
    if (Array.isArray(b.units)) data.units = JSON.stringify(b.units.filter((u) => u && u.trim()));
    if (Array.isArray(b.profs)) data.profs = JSON.stringify(b.profs.filter((p) => p && p.trim()));
    if (b.horarioFunc !== undefined) data.horarioFunc = String(b.horarioFunc);
    if (b.horarioUnidades !== undefined && b.horarioUnidades !== null && typeof b.horarioUnidades === "object") data.horarioUnidades = JSON.stringify(b.horarioUnidades);
    if (b.pixKey !== undefined) data.pixKey = String(b.pixKey);
    if (b.pixName !== undefined) data.pixName = String(b.pixName);
    if (b.mensalidadeValor !== undefined) data.mensalidadeValor = Number(b.mensalidadeValor) || 0;
    if (b.vencimentoDia !== undefined) data.vencimentoDia = Math.min(28, Math.max(1, parseInt(b.vencimentoDia, 10) || 10));
    /* Tabela de preços — 0 é valor válido (ex.: mês de cortesia), por isso não
       usa ||. Em `taxaMatricula`, zero é mais que válido: é o botão de desligar
       a taxa, sem precisar de deploy. */
    for (const k of ["valorPlano1x", "valorPlano2x", "valorPlano3x", "valorPlano4x", "valorAvulsa", "taxaMatricula"]) {
      if (b[k] !== undefined) { const n = Number(b[k]); data[k] = Number.isFinite(n) && n >= 0 ? n : SETTINGS[k]; }
    }
    if (b.duracaoAulaMin !== undefined) data.duracaoAulaMin = Math.min(600, Math.max(15, parseInt(b.duracaoAulaMin, 10) || SETTINGS.duracaoAulaMin));
    // travas de cobrança (desligadas até a Inêz confirmar)
    for (const k of ["pixExpira", "cobrarEncargos", "geracaoAuto", "waAvisosAuto"]) if (b[k] !== undefined) data[k] = !!b[k];
    await prisma.settings.upsert({ where: { id: 1 }, update: data, create: { id: 1, ...data } });
    await loadSettings();
    res.json(SETTINGS);
  })
);

/* ---------- AUTH DO PAINEL ADMIN (usuário + senha) ---------- */

// Gestão de usuários, perfis e sessões: accessControl.js.

/* ---------- AUTH (PIN de 4 dígitos) ---------- */

/* Só pode acessar o portal da aluna quem já é cadastrado e que já fez o pagamento. */
function clientPodeAcessarPortal(client) {
  if (!client) return { ok: false, motivo: "Cadastro não encontrado." };
  /* Ex-aluna: o portal não abre, mas a porta de volta está ali mesmo — a tela
     mostra "Quero voltar às aulas" (volta.js). Antes ela só ouvia "fale com a
     escola", e reativar era trabalho da Inêz. */
  if (client.status === "cancelado") {
    return {
      ok: false,
      exAluna: true,
      motivo: "Que bom te ver de novo! 💚 A sua matrícula está encerrada, mas você pode voltar quando quiser: " +
        "escolha a unidade, o horário e o plano, e o seu cadastro volta a ficar ativo assim que o Pix da 1ª mensalidade for confirmado. " +
        "Na volta não há taxa de matrícula.",
    };
  }
  if (client.status === "lead" || client.matriculaStatus === "pendente") {
    return {
      ok: false,
      leadPendente: true,
      // Lead que voltou: o caminho dela é refazer a entrada (ver ehLead), não esperar.
      motivo: "O portal da aluna abre assim que a matrícula é paga, e o seu pagamento ainda não foi identificado. 💚 " +
        "Se você acabou de fazer o Pix, aguarde alguns instantes pela confirmação. " +
        "Se não chegou a pagar, toque em “Agendar aula” na página inicial (ou chame a gente no WhatsApp) para escolher o seu horário e concluir.",
    };
  }
  return { ok: true };
}

// Cada sessão usa o ID da ficha da unidade selecionada.
async function clientByCpf(cpf, unit) {
  return selectPortalEnrollment(await portalEnrollments(prisma, cpf), unit);
}

app.post("/api/auth/check", wrap(async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (onlyDigits(req.body.cpf).length !== 11) return res.status(400).json({ error: "Informe um CPF válido (11 dígitos)." });
  const clients = await portalEnrollments(prisma, req.body.cpf);
  const units = [...new Set(clients.map(client => client.unit))];
  if (units.length > 1 && !req.body.unit) return res.json({ exists: true, units });
  let client = selectPortalEnrollment(clients, req.body.unit);
  if (!client) return res.json({ exists: false, hasPin: false });

  // Auto-cura: se estiver como lead/pendente mas já tiver aula paga, ativa antes de verificar
  if (client.status === "lead" || client.matriculaStatus === "pendente") {
    const bookingPaga = await prisma.booking.findFirst({
      where: { ...bookingWhere(client), paid: true },
      orderBy: { id: "desc" },
    });

    if (bookingPaga) {
      if (ehPagamentoDeMatricula(bookingPaga.paymentMethod) || client.plan === "mensalista" || (client.weeklyFreq && client.weeklyFreq > 0)) {
        await registrarMatriculaPaga(bookingPaga);
      } else {
        await registrarAulaAvulsaPaga(bookingPaga);
      }
      const atualizado = await prisma.client.findUnique({ where: { id: client.id } });
      if (atualizado) client = atualizado;
    }
  }

  /* Ex-aluna com a volta em curso: se o Pix dela já caiu e o aviso do banco
     ainda não chegou, pergunta ao Sicredi antes de dizer que a ficha está
     inativa. Só as reservas desta volta (createdAt depois de voltaDesde). */
  if (ehExAluna(client) && client.voltaDesde) {
    const daVolta = (await prisma.booking.findMany({
      where: { ...bookingWhere(client), status: "aguardando", paid: false, paymentMethod: MARCA_MATRICULA, txid: { not: null } },
    })).filter((b) => ehPagamentoDaVolta(client, b));
    for (const b of daVolta) await confirmarPagamentoPorTxid(b.txid).catch(() => false);
    if (daVolta.length) client = (await prisma.client.findUnique({ where: { id: client.id } })) || client;
  }

  const pode = clientPodeAcessarPortal(client);
  if (!pode.ok) {
    return res.status(403).json({
      exAluna: !!pode.exAluna,
      error: pode.motivo,
      leadPendente: pode.leadPendente || false,
      unit: client.unit,
      exists: true,
      hasPin: !!client.pin,
    });
  }
  res.json({ exists: true, hasPin: !!client.pin, clientId: client.id, unit: client.unit });
}));

// Criação, login, logout e redefinição segura do PIN: portalAuth.js.

/* ===================== DEPOIMENTOS ===================== */

// Servir fotos de depoimentos (fallback caso Vite não esteja rodando)
app.use("/depoimentos", express.static(DEPO_DIR));

// Listar depoimentos (público — usado pela landing page)
app.get("/api/testimonials", wrap(async (_req, res) => {
  const list = await prisma.testimonial.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  res.json(list);
}));

// Criar depoimento
app.post("/api/testimonials", wrap(async (req, res) => {
  const { role = "", text, active = true, order = 0 } = req.body;
  const name = padronizarNome(req.body.name);
  if (!name || !text) return res.status(400).json({ error: "name e text são obrigatórios." });
  const t = await prisma.testimonial.create({ data: { name, role, text, active, order } });
  res.status(201).json(t);
}));

// Atualizar depoimento
app.patch("/api/testimonials/:id", wrap(async (req, res) => {
  const { name, role, text, active, order } = req.body;
  const t = await prisma.testimonial.update({
    where: { id: Number(req.params.id) },
    data: { ...(name !== undefined && { name }), ...(role !== undefined && { role }), ...(text !== undefined && { text }), ...(active !== undefined && { active }), ...(order !== undefined && { order }) },
  });
  res.json(t);
}));

// Upload de foto
app.post("/api/testimonials/:id/photo", depoUpload.single("photo"), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Nenhuma imagem enviada." });
  const t = await prisma.testimonial.update({
    where: { id: Number(req.params.id) },
    data: { photo: req.file.filename },
  });
  res.json(t);
}));

// Excluir depoimento
app.delete("/api/testimonials/:id", wrap(async (req, res) => {
  await prisma.testimonial.delete({ where: { id: Number(req.params.id) } });
  res.status(204).end();
}));

/* ===================== FUNIL DE LEADS (Vitor, 14/10/2026) =====================
   Do primeiro "oi" até a matrícula. As regras (etapa, marcos, origem) estão
   em src/funil.js, com teste; aqui só o banco e as rotas.

   Por onde uma lead nasce:
   • WhatsApp — quem escreve e não é aluna (registrarLeadDoWhatsApp);
   • site     — a 1ª aula marcada no /agendar, com a UTM da visita (registrarLeadDoSite);
   • painel   — a equipe anota quem chamou no Instagram, ligou, passou na porta;
   • ficha    — toda ficha que passa pela entrada e ainda não tem lead (as de
                antes do funil, e as criadas pelo painel ou pelo tablet da sala)
                entra na sincronização. É ela que faz a carga inicial sozinha
                no primeiro boot: nenhum script precisa rodar na produção.

   A sincronização roda a cada 5 minutos, a cada minuto com o painel aberto
   (/api/state) e na hora em que a tela do funil abre. */
const quemFez = (req) => String(req.admin?.nome || req.admin?.username || "painel").slice(0, 80);
const parseUtm = (s) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
const dataISO = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) ? String(s) : null);
const ROTULO_ORIGEM = {
  anuncio: "anúncio", redes: "Instagram/Facebook", indicacao: "indicação", google: "Google",
  porta: "passou na escola", evento: "evento", outro: "outra origem",
};
/* A pessoa desta ficha já é aluna em outra unidade? Busca as fichas do mesmo
   CPF ou do mesmo telefone e pergunta à regra de funil.js. */
async function jaAlunaEmOutraUnidade(client) {
  if (!client) return null;
  const cpf = onlyDigits(client.cpf);
  // O telefone pode estar gravado com máscara: o filtro do banco é largo e a
  // regra confere o número inteiro (chaveTelefone).
  const fim = onlyDigits(client.phone).slice(-4);
  const ou = [...(cpf.length === 11 ? [{ cpf }] : []), ...(fim.length === 4 ? [{ phone: { endsWith: fim } }] : [])];
  if (!ou.length) return null;
  try {
    const fichas = await prisma.client.findMany({ where: { id: { not: client.id }, OR: ou }, select: SELECT_FICHA_FUNIL });
    return alunaEmOutraUnidade(client, fichas);
  } catch (e) {
    // Quem chama está confirmando pagamento ou reserva: na dúvida, segue como antes.
    console.warn(`[funil] fichas da mesma pessoa (${client.id}): ${e.message}`);
    return null;
  }
}

const SELECT_FICHA_FUNIL = {
  id: true, name: true, phone: true, unit: true, status: true, plan: true, matriculaStatus: true,
  matriculaAt: true, matriculaPainelAt: true, trialDate: true, firstClass: true, weeklyFreq: true,
  origem: true, createdAt: true, cpf: true,
};
const SELECT_RESERVA_FUNIL = {
  clientId: true, unit: true, clientName: true, paymentMethod: true, value: true, status: true, paid: true, paymentDate: true,
  date: true, time: true, attendance: true, createdAt: true,
};
const SELECT_CONVERSA_FUNIL = { phone: true, step: true, clientId: true, lastInboundAt: true };

function eventoLead(leadId, tipo, texto, { por = null, em = null } = {}) {
  return prisma.leadEvento.create({
    data: { leadId, tipo, texto: String(texto || "").slice(0, 1000), por, ...(em ? { createdAt: em } : {}) },
  });
}

// Por onde a ficha entrou, quando a lead nasce dela (e não de um gancho)
function canalDaFicha(c) {
  if (c.origem === "whatsapp") return "whatsapp";
  if (c.origem === "site") return "site";
  if (c.origem === "portal" || c.matriculaPainelAt) return "escola";
  return null;
}

/* Recalcula uma lead e grava só o que mudou. Cada troca de etapa vira linha
   no histórico. `nova`: lead que acabou de nascer de uma ficha antiga — a
   etapa dela começou no marco (o dia em que matriculou, por exemplo), não
   agora; senão a carga inicial inteira apareceria como "há 0 dias". */
async function atualizarLead(l, { ficha, reservas, conversa, hoje, nova = false }) {
  const s = situacaoDaLead({ lead: l, client: ficha, reservas, conversa, hoje });
  const patch = {};
  if (l.clientId && !ficha) patch.clientId = null; // a ficha foi apagada
  if (s.etapa !== l.etapa) {
    patch.etapa = s.etapa;
    const marco = nova ? { matriculada: s.ganhaAt, marcada: s.marcouAt, aula: s.pagouAt || s.marcouAt }[s.etapa] : null;
    if (!nova) patch.etapaDesde = new Date();
    else if (marco) patch.etapaDesde = new Date(`${marco}T12:00:00-03:00`);
  }
  const det = s.detalhe ? s.detalhe.slice(0, 160) : null;
  if (det !== (l.detalhe || null)) patch.detalhe = det;
  for (const k of ["marcouAt", "pagouAt", "ganhaAt"]) if ((s[k] || null) !== (l[k] || null)) patch[k] = s[k] || null;
  if (ficha) {
    if (ficha.name && ficha.name !== l.nome) patch.nome = ficha.name.slice(0, 120);
    if (ficha.unit && ficha.unit !== l.unit) patch.unit = ficha.unit;
    const fone = telefoneDaLead(ficha.phone);
    if (fone && fone !== l.phone) { patch.phone = fone; patch.phoneKey = chaveTelefone(fone) || null; }
  }
  // matriculou depois de dada como perdida: a perda deixa de valer
  if (s.etapa === "matriculada" && l.perdidaAt) { patch.perdidaAt = null; patch.motivoPerda = null; }
  if (!Object.keys(patch).length) return l;
  const atual = await prisma.lead.update({ where: { id: l.id }, data: patch });
  if (patch.etapa && !nova) await eventoLead(l.id, "etapa", `${ETAPA_TEXTO[s.etapa]}${det ? ` — ${det}` : ""}`);
  if (patch.etapa && nova) await eventoLead(l.id, "etapa", `Etapa hoje: ${ETAPA_TEXTO[s.etapa]}${det ? ` — ${det}` : ""}`);
  return atual;
}

async function conversaDoTelefone(phoneKey) {
  if (!phoneKey) return null;
  const convs = await prisma.waConversation.findMany({
    where: { phone: { endsWith: phoneKey.slice(-8) } }, select: SELECT_CONVERSA_FUNIL,
  });
  return convs.find((c) => chaveTelefone(c.phone) === phoneKey) || null;
}

async function recalcularLead(id) {
  const l = await prisma.lead.findUnique({ where: { id } });
  if (!l) return null;
  const ficha = l.clientId ? await prisma.client.findUnique({ where: { id: l.clientId }, select: SELECT_FICHA_FUNIL }) : null;
  const reservas = ficha ? await prisma.booking.findMany({ where: bookingWhere(ficha), select: SELECT_RESERVA_FUNIL }) : [];
  const conversa = ficha ? null : await conversaDoTelefone(l.phoneKey);
  return atualizarLead(l, { ficha, reservas, conversa, hoje: todayISO() });
}

/* Duas linhas para a mesma pessoa (falou com o robô por um número e se
   cadastrou com outro, por exemplo). Fica a mais antiga — o primeiro contato
   é o que diz a origem — com o que a outra sabia a mais. */
async function mesclarLeads(a, b) {
  const [fica, sai] = new Date(a.createdAt) <= new Date(b.createdAt) ? [a, b] : [b, a];
  const patch = {};
  for (const k of ["origem", "origemDetalhe", "utm", "canal", "unit", "phone", "phoneKey"]) if (!fica[k] && sai[k]) patch[k] = sai[k];
  if (!fica.clientId && sai.clientId) patch.clientId = sai.clientId;
  const prox = [fica.proximoContato, sai.proximoContato].filter(Boolean).sort()[0] || null;
  if (prox !== (fica.proximoContato || null)) patch.proximoContato = prox;
  if (sai.ultimoContatoAt && (!fica.ultimoContatoAt || new Date(sai.ultimoContatoAt) > new Date(fica.ultimoContatoAt))) patch.ultimoContatoAt = sai.ultimoContatoAt;
  await prisma.leadEvento.updateMany({ where: { leadId: sai.id }, data: { leadId: fica.id } });
  await prisma.lead.delete({ where: { id: sai.id } }); // antes do update: o clientId é único
  const atual = Object.keys(patch).length ? await prisma.lead.update({ where: { id: fica.id }, data: patch }) : fica;
  await eventoLead(fica.id, "sistema", `🔗 Juntei com outro registro da mesma pessoa (${sai.nome}, de ${fmtDiaBR(diaBR(sai.createdAt))}).`);
  return { fica: atual, sai };
}

let funilSync = null;
let funilSyncEm = 0;
function sincronizarFunilSePreciso(idadeMaxMs = 60_000) {
  if (funilSync) return funilSync;
  if (Date.now() - funilSyncEm < idadeMaxMs) return Promise.resolve();
  funilSync = sincronizarFunil()
    .catch((e) => console.warn("[funil] sincronização:", e.message))
    .finally(() => { funilSync = null; funilSyncEm = Date.now(); });
  return funilSync;
}

async function sincronizarFunil() {
  const inicio = Date.now();
  const hoje = todayISO();
  const [leadsDb, clients, convs] = await Promise.all([
    prisma.lead.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.client.findMany({ select: SELECT_FICHA_FUNIL }),
    prisma.waConversation.findMany({ select: SELECT_CONVERSA_FUNIL }),
  ]);
  let leads = leadsDb;
  const troca = (atual) => { leads = leads.map((x) => (x.id === atual.id ? atual : x)); };
  const fichaPorId = new Map(clients.map((c) => [c.id, c]));
  const convPorChave = new Map();
  for (const cv of convs) { const k = chaveTelefone(cv.phone); if (k) convPorChave.set(k, cv); }
  const leadPorFicha = new Map(leads.filter((l) => l.clientId).map((l) => [l.clientId, l]));
  const removidas = new Set();
  const novas = new Set();
  /* Quem já é aluna em outra unidade não é lead nova: a ficha daqui não entra
     no funil (ver alunaEmOutraUnidade). */
  const jaAlunaEm = (c) => alunaEmOutraUnidade(c, clients);
  const fichaDoFunil = (c) => entraNoFunil(c) && !jaAlunaEm(c);

  /* 1. Lead sem ficha: a ficha nasceu? A conversa do robô guarda a ficha que
        criou; sem ela, vale o telefone de uma ficha NOVA (de depois do
        contato) — ficha antiga com o mesmo número pode ser a mãe, não ela. */
  for (const l of [...leads]) {
    if (l.clientId || removidas.has(l.id)) continue;
    const cv = l.phoneKey ? convPorChave.get(l.phoneKey) : null;
    let ficha = cv?.clientId ? fichaPorId.get(cv.clientId) || null : null;
    if (ficha && !fichaDoFunil(ficha)) ficha = null;
    if (!ficha && l.phoneKey) {
      const desde = new Date(l.createdAt).getTime() - 86400_000;
      ficha = clients.find((c) => chaveTelefone(c.phone) === l.phoneKey && fichaDoFunil(c) && new Date(c.createdAt).getTime() >= desde) || null;
    }
    if (!ficha) continue;
    const dona = leadPorFicha.get(ficha.id);
    if (dona && dona.id !== l.id) {
      const { fica, sai } = await mesclarLeads(dona, l);
      removidas.add(sai.id);
      leadPorFicha.set(ficha.id, fica);
      troca(fica);
      continue;
    }
    const atual = await prisma.lead.update({ where: { id: l.id }, data: { clientId: ficha.id } });
    await eventoLead(l.id, "sistema", `📝 Ficha criada: ${ficha.name}.`);
    leadPorFicha.set(ficha.id, atual);
    troca(atual);
  }

  /* 2. Fichas que passaram pela entrada e ainda não têm lead: as de antes do
        funil (carga inicial) e as criadas por caminho sem gancho. */
  for (const c of clients) {
    if (leadPorFicha.has(c.id) || !fichaDoFunil(c)) continue;
    const l = await prisma.lead.create({
      data: {
        nome: c.name.slice(0, 120), phone: telefoneDaLead(c.phone), phoneKey: chaveTelefone(c.phone) || null,
        unit: c.unit || null, clientId: c.id, canal: canalDaFicha(c),
        createdAt: c.createdAt, etapaDesde: c.createdAt,
      },
    });
    await eventoLead(l.id, "sistema", `📥 Entrou no funil pela ficha (cadastro de ${fmtDiaBR(diaBR(c.createdAt))}).`, { em: c.createdAt });
    leadPorFicha.set(c.id, l);
    leads.push(l);
    novas.add(l.id);
  }
  if (novas.size) console.log(`[funil] ${novas.size} lead(s) criada(s) a partir das fichas.`);

  // 3. Etapa e marcos de todas
  const nomes = [...new Set([...leadPorFicha.keys()].map((id) => fichaPorId.get(id)?.name).filter(Boolean))];
  const reservas = nomes.length
    ? await prisma.booking.findMany({ where: { clientName: { in: nomes } }, select: SELECT_RESERVA_FUNIL })
    : [];
  const reservasPorNome = new Map();
  for (const r of reservas) {
    if (!reservasPorNome.has(r.clientName)) reservasPorNome.set(r.clientName, []);
    reservasPorNome.get(r.clientName).push(r);
  }
  for (let l of leads) {
    if (removidas.has(l.id)) continue;
    const ficha = l.clientId ? fichaPorId.get(l.clientId) || null : null;
    // Lead que já estava ligada a essa ficha sai das contas, com o motivo à vista.
    const outra = ficha && !l.perdidaAt && !virouAluna(ficha) ? jaAlunaEm(ficha) : null;
    if (outra) {
      l = await prisma.lead.update({ where: { id: l.id }, data: { perdidaAt: hoje, motivoPerda: "ja_aluna" } });
      await eventoLead(l.id, "sistema", `🎓 Já é aluna em ${outra.unit}: saiu das contas do funil.`);
    }
    await atualizarLead(l, {
      ficha,
      reservas: ficha ? (reservasPorNome.get(ficha.name) || []).filter(b =>
        b.clientId != null ? b.clientId === ficha.id : (!ficha.unit || b.unit === ficha.unit)) : [],
      conversa: !ficha && l.phoneKey ? convPorChave.get(l.phoneKey) || null : null,
      hoje,
      nova: novas.has(l.id),
    });
  }
  const ms = Date.now() - inicio;
  if (ms > 2000) console.warn(`[funil] sincronização de ${leads.length} lead(s) levou ${ms} ms.`);
}

/* Quem escreveu no WhatsApp e não é aluna vira lead no primeiro "oi". Era o
   topo que sumia: a conversa que parava antes do CPF não deixava rastro em
   tela nenhuma. Aluna e ex-aluna (ficha com o mesmo telefone que não é lead)
   não entram — a mensagem delas vai para as notificações por outro caminho
   (WaRecebida). Lead perdida que volta a escrever é reaberta, menos a que a
   equipe marcou como "não era lead". */
const leadWaEmCurso = new Set(); // duas mensagens seguidas não criam duas leads
async function registrarLeadDoWhatsApp(msg) {
  if (ehEventoSemConteudo(msg.type)) return;
  const phone = normalizePhone(msg.from);
  const key = chaveTelefone(phone);
  if (!key || leadWaEmCurso.has(key)) return;
  leadWaEmCurso.add(key);
  try {
    const anuncio = origemDoAnuncioWa(msg.referral);
    const lead = await prisma.lead.findFirst({ where: { phoneKey: key }, orderBy: { createdAt: "asc" } });
    if (lead) {
      const patch = {};
      if (anuncio && !lead.origem) {
        patch.origem = anuncio.origem;
        if (!lead.origemDetalhe && anuncio.detalhe) patch.origemDetalhe = anuncio.detalhe;
        if (!lead.utm) patch.utm = utmParaGravar(anuncio.utm);
      }
      const reabre = !!lead.perdidaAt && !FORA_DAS_CONTAS.includes(lead.motivoPerda) && lead.etapa !== "matriculada";
      if (reabre) { patch.perdidaAt = null; patch.motivoPerda = null; }
      if (Object.keys(patch).length) await prisma.lead.update({ where: { id: lead.id }, data: patch });
      if (reabre) {
        await eventoLead(lead.id, "reaberta", "💬 Voltou a falar pelo WhatsApp — lead reaberta.");
        await recalcularLead(lead.id);
      }
      return;
    }
    const fichas = (await prisma.client.findMany({
      where: { phone: { not: null } }, select: { id: true, name: true, phone: true, status: true, plan: true },
    })).filter((c) => chaveTelefone(c.phone) === key);
    if (fichas.some((c) => c.status !== "lead" || c.plan === "mensalista")) return; // aluna ou ex-aluna
    if (fichas.length) {
      /* Lead que já tinha ficha (veio pelo site semana passada): a lead nasce
         da ficha, com a data do cadastro — é a sincronização que faz isso. */
      await sincronizarFunilSePreciso(0);
      const daFicha = await prisma.lead.findUnique({ where: { clientId: fichas[0].id } });
      if (daFicha) await eventoLead(daFicha.id, "sistema", "💬 Escreveu no WhatsApp da escola.");
      return;
    }
    const nova = await prisma.lead.create({
      data: {
        nome: String(msg.name || "").trim().slice(0, 120) || "Contato do WhatsApp",
        phone: telefoneDaLead(phone), phoneKey: key, canal: "whatsapp",
        origem: anuncio?.origem || null, origemDetalhe: anuncio?.detalhe || null,
        utm: anuncio ? utmParaGravar(anuncio.utm) : null,
      },
    });
    const veio = anuncio ? ` — veio ${anuncio.origem === "anuncio" ? "do anúncio" : "da publicação"}${anuncio.detalhe ? ` “${anuncio.detalhe}”` : ""}` : "";
    await eventoLead(nova.id, "sistema", `💬 Primeiro contato pelo WhatsApp${msg.name ? ` (perfil: ${msg.name})` : ""}${veio}.`);
    await recalcularLead(nova.id);
  } finally {
    leadWaEmCurso.delete(key);
  }
}

/* A 1ª aula marcada pelo site (/agendar): a lead ganha a ficha e a origem da
   visita — o que o site guardou do link (UTM do anúncio, fbclid, de onde
   veio). Se ela já estava no funil (falou antes com o robô), a origem que já
   existia fica: o primeiro contato é o que conta. */
async function registrarLeadDoSite(client, { utm, unit, sessao } = {}) {
  const u = limparUtm(utm);
  const key = chaveTelefone(client.phone) || null;
  const origem = origemDaUtm(u);
  let lead = await prisma.lead.findUnique({ where: { clientId: client.id } });
  if (!lead && key) lead = await prisma.lead.findFirst({
    where: { phoneKey: key, clientId: null, OR: [{ unit: client.unit || unit || null }, { unit: null }] },
    orderBy: { createdAt: "asc" },
  });
  /* A lead do passo "Seus dados" DESTA visita (fase 2). O telefone que ela
     digitou ali pode não ser o da ficha: quem volta com o mesmo CPF cai na
     ficha antiga, que tem outro número. Sem isto, a lead do site ficava solta
     em "Primeiro contato" mesmo depois de ela marcar. */
  const visita = SESSAO_RE.test(String(sessao || "")) ? await prisma.siteVisita.findUnique({ where: { id: String(sessao) } }) : null;
  const daVisita = visita?.leadId ? await prisma.lead.findUnique({ where: { id: visita.leadId } }) : null;
  if (daVisita && !daVisita.clientId && (!daVisita.unit || daVisita.unit === client.unit) && daVisita.id !== lead?.id) {
    lead = lead ? (await mesclarLeads(lead, daVisita)).fica : daVisita;
    await prisma.siteVisita.update({ where: { id: visita.id }, data: { leadId: lead.id } });
  }
  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        nome: client.name.slice(0, 120), phone: telefoneDaLead(client.phone), phoneKey: key,
        unit: client.unit || unit || null, clientId: client.id, canal: "site", origem, utm: utmParaGravar(u),
      },
    });
    await eventoLead(lead.id, "sistema", `🌐 Marcou a 1ª aula pelo site${origem ? ` (${ROTULO_ORIGEM[origem]})` : ""}.`);
  } else {
    const patch = {};
    if (!lead.clientId) patch.clientId = client.id;
    if (!lead.canal) patch.canal = "site";
    if (u && !lead.utm) patch.utm = utmParaGravar(u);
    if (origem && !lead.origem) patch.origem = origem;
    const reabre = !!lead.perdidaAt; // marcou de novo: está interessada, seja qual for o motivo anotado
    if (reabre) { patch.perdidaAt = null; patch.motivoPerda = null; }
    if (Object.keys(patch).length) lead = await prisma.lead.update({ where: { id: lead.id }, data: patch });
    await eventoLead(lead.id, reabre ? "reaberta" : "sistema", `🌐 Marcou a 1ª aula pelo site${reabre ? " — lead reaberta" : ""}.`);
  }
  await recalcularLead(lead.id);
}

/* ===================== /agendar: QUEM DESISTE NO SITE (fase 2, 14/10/2026) =====================
   O /agendar ganhou o passo "Seus dados" (nome + WhatsApp) logo depois do
   horário, ANTES do plano e do preço. Quem deixa o WhatsApp vira lead na
   hora; se não chegar ao Pix, o cartão fica em "Primeiro contato" dizendo
   onde parou e a aula que tinha escolhido. Quem gera o Pix é a mesma lead
   que ganha a ficha (registrarLeadDoSite acha pelo telefone).

   À parte, cada visita guarda o passo mais longe a que chegou (SiteVisita,
   anônima) — é o que mostra quem sai ANTES de deixar o WhatsApp. */
const SESSAO_RE = /^[a-z0-9-]{8,40}$/i;
const AGENDAR_PASSOS_IP = new Map();
const AGENDAR_CONTATO_IP = new Map();
/* Limite de chamadas por IP numa janela — as duas rotas são públicas. Folgado
   de propósito: no 4G, muitos celulares saem pelo MESMO IP da operadora. */
function excedeuPorIp(mapa, req, limite, janelaMs = 10 * 60_000) {
  const ip = String(req.headers["x-forwarded-for"] || req.ip || "").split(",")[0].trim() || "?";
  const agora = Date.now();
  const lista = (mapa.get(ip) || []).filter((t) => agora - t < janelaMs);
  lista.push(agora);
  mapa.set(ip, lista);
  if (mapa.size > 5000) mapa.clear();
  return lista.length > limite;
}

app.post("/api/agendar/passo", wrap(async (req, res) => {
  // estourou o limite: ignora calado — é só contagem, a tela não depende disto
  if (excedeuPorIp(AGENDAR_PASSOS_IP, req, 300)) return res.json({ ok: true });
  const b = req.body || {};
  const sessao = String(b.sessao || "");
  if (!SESSAO_RE.test(sessao) || !PASSOS_SITE.includes(b.passo)) return res.status(400).json({ error: "Passo inválido." });
  const unit = String(b.unit || "").trim().slice(0, 100) || null;
  const atual = await prisma.siteVisita.findUnique({ where: { id: sessao } });
  if (!atual) {
    await prisma.siteVisita.create({
      data: { id: sessao, dia: todayISO(), passo: b.passo, unit, origem: origemDaUtm(limparUtm(b.utm)) },
    }).catch(() => {}); // duas chamadas juntas da mesma aba: a segunda perde, tanto faz
  } else {
    const passo = passoMaisLonge(atual.passo, b.passo);
    if (passo !== atual.passo || (unit && unit !== atual.unit)) {
      await prisma.siteVisita.update({ where: { id: sessao }, data: { passo, ...(unit ? { unit } : {}) } });
    }
  }
  res.json({ ok: true });
}));

/* Nome + WhatsApp do passo "Seus dados". Responde sempre o mesmo `ok`: a rota
   é pública e não pode servir para descobrir se um telefone é de aluna. */
app.post("/api/agendar/contato", wrap(async (req, res) => {
  if (excedeuPorIp(AGENDAR_CONTATO_IP, req, 20))
    return res.status(429).json({ error: "Muitas tentativas. Espere alguns minutos e tente de novo. 💚" });
  const b = req.body || {};
  const nome = padronizarNome(String(b.nome || "").trim()).slice(0, 120);
  const phone = telefoneDaLead(b.phone);
  if (nome.length < 2 || !phone) return res.status(400).json({ error: "Preencha seu nome e o WhatsApp com DDD. 💚" });
  const slot = Number(b.slotId) ? await prisma.slot.findUnique({ where: { id: Number(b.slotId) } }) : null;
  const sessao = SESSAO_RE.test(String(b.sessao || "")) ? String(b.sessao) : null;
  await registrarContatoDoSite({ nome, phone, slot, unit: b.unit, utm: b.utm, sessao })
    .catch((e) => console.warn("[funil agendar]", e.message));
  res.json({ ok: true });
}));

async function registrarContatoDoSite({ nome, phone, slot, unit, utm, sessao }) {
  const key = chaveTelefone(phone);
  if (!key) return;
  const fichas = (await prisma.client.findMany({
    where: { phone: { not: null } }, select: { id: true, status: true, plan: true, phone: true },
  })).filter((c) => chaveTelefone(c.phone) === key);
  // aluna e ex-aluna não são lead (a matrícula delas é barrada adiante, com o aviso de sempre)
  if (fichas.some((c) => c.status !== "lead" || c.plan === "mensalista")) return;
  if (fichas.length) await sincronizarFunilSePreciso(0); // a ficha de lead ganha a lead dela antes
  const u = limparUtm(utm);
  const origem = origemDaUtm(u);
  const aula = descreverAulaSite(slot);
  let lead = await prisma.lead.findFirst({ where: { phoneKey: key }, orderBy: { createdAt: "asc" } });
  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        nome, phone, phoneKey: key, unit: slot?.unit || String(unit || "").trim().slice(0, 100) || null,
        canal: "site", origem, utm: utmParaGravar(u), siteAula: aula, siteEm: new Date(),
      },
    });
    await eventoLead(lead.id, "sistema", `🌐 Começou a marcar pelo site e deixou o WhatsApp${aula ? ` — aula escolhida: ${aula}` : ""}.`);
  } else {
    // voltou/avançou e voltou no mesmo site em poucos minutos: não repete o histórico
    const repetido = lead.siteEm && Date.now() - new Date(lead.siteEm).getTime() < 30 * 60_000 && lead.siteAula === aula;
    const reabre = !!lead.perdidaAt && lead.etapa !== "matriculada"; // está tentando marcar: interessada de novo
    const patch = { siteAula: aula, siteEm: new Date() };
    if (!lead.canal) patch.canal = "site";
    if (u && !lead.utm) patch.utm = utmParaGravar(u);
    if (origem && !lead.origem) patch.origem = origem;
    // o nome do perfil do WhatsApp ("Contato do WhatsApp", apelido) dá lugar ao nome que ela digitou
    if (!lead.clientId && lead.canal === "whatsapp" && lead.nome !== nome) patch.nome = nome;
    if (reabre) { patch.perdidaAt = null; patch.motivoPerda = null; }
    lead = await prisma.lead.update({ where: { id: lead.id }, data: patch });
    if (!repetido || reabre) {
      await eventoLead(lead.id, reabre ? "reaberta" : "sistema",
        `🌐 Começou a marcar pelo site${aula ? ` — aula escolhida: ${aula}` : ""}${reabre ? " — lead reaberta" : ""}.`);
    }
  }
  if (sessao) await prisma.siteVisita.updateMany({ where: { id: sessao }, data: { leadId: lead.id } });
  await recalcularLead(lead.id);
}

/* Relatório "onde param no /agendar": de cada visita no período, até que
   passo ela chegou. Quem chegou ao Pix também passou pelo horário — por isso a
   contagem é de quem chegou ATÉ cada passo, e só desce. */
app.get("/api/funil/site", wrap(async (req, res) => {
  const de = dataISO(req.query.de), ate = dataISO(req.query.ate);
  if (!de || !ate) return res.status(400).json({ error: "Período inválido." });
  const visitas = await prisma.siteVisita.findMany({
    where: { dia: { gte: de, lte: ate } }, select: { passo: true, unit: true, origem: true },
  });
  const chegou = (i) => visitas.filter((v) => PASSOS_SITE.indexOf(v.passo) >= i).length;
  const primeira = await prisma.siteVisita.findFirst({ orderBy: { dia: "asc" }, select: { dia: true } });
  res.json({
    desde: primeira?.dia || null,
    total: visitas.length,
    passos: PASSOS_SITE.map((p, i) => ({ passo: p, n: chegou(i) })),
  });
}));

/* Para as notificações (vão no /api/state): retorno marcado até hoje e lead
   que chegou nos últimos 3 dias — só as em aberto. Falhar aqui não pode
   derrubar o painel inteiro. */
async function avisosDoFunil() {
  try {
    const hoje = todayISO();
    const abertas = { etapa: { notIn: ["matriculada", "perdida"] } };
    const select = { id: true, nome: true, phone: true, etapa: true, detalhe: true, canal: true, origem: true, proximoContato: true, ultimoContatoAt: true, siteEm: true, createdAt: true };
    const [retornos, novas, semRetorno] = await Promise.all([
      prisma.lead.findMany({ where: { ...abertas, proximoContato: { lte: hoje } }, select, orderBy: { proximoContato: "asc" }, take: 60 }),
      prisma.lead.findMany({ where: { ...abertas, createdAt: { gte: new Date(Date.now() - 3 * 86400_000) } }, select, orderBy: { createdAt: "desc" }, take: 60 }),
      prisma.lead.count({ where: { ...abertas, proximoContato: null } }),
    ]);
    return { retornos, novas, semRetorno };
  } catch (e) {
    console.warn("[funil] avisos:", e.message);
    return null;
  }
}

/* A tela do funil sempre abre em dia: a baixa que a Inêz acabou de dar em
   Alunos tem que aparecer como "matriculada" já, não no minuto seguinte. Duas
   telas abertas ao mesmo tempo dividem a mesma rodada (sincronizarFunilSePreciso). */
app.get("/api/funil", wrap(async (_req, res) => {
  await sincronizarFunilSePreciso(0);
  const leads = await prisma.lead.findMany({ orderBy: { createdAt: "desc" } });
  res.json({ hoje: todayISO(), leads: leads.map((l) => ({ ...l, utm: parseUtm(l.utm) })) });
}));

app.get("/api/funil/:id(\\d+)", wrap(async (req, res) => {
  await recalcularLead(Number(req.params.id));
  const lead = await prisma.lead.findUnique({
    where: { id: Number(req.params.id) },
    include: { eventos: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 300 } },
  });
  if (!lead) return res.status(404).json({ error: "Lead não encontrada." });
  res.json({ ...lead, utm: parseUtm(lead.utm) });
}));

// O mesmo WhatsApp já é lead, aluna ou ex-aluna? Devolve a frase da recusa.
async function telefoneJaConhecido(key, ignorarLeadId = null) {
  if (!key) return null;
  const ja = await prisma.lead.findFirst({ where: { phoneKey: key, ...(ignorarLeadId ? { id: { not: ignorarLeadId } } : {}) }, orderBy: { createdAt: "asc" } });
  if (ja) return { error: `Esse WhatsApp já está no funil: ${ja.nome} (${ETAPA_TEXTO[ja.etapa]}).`, leadId: ja.id };
  const aluna = (await prisma.client.findMany({
    where: { phone: { not: null } }, select: { name: true, phone: true, status: true, plan: true },
  })).find((c) => chaveTelefone(c.phone) === key && (c.status !== "lead" || c.plan === "mensalista"));
  if (aluna) return { error: `Esse WhatsApp é da ${aluna.status === "cancelado" ? "ex-aluna" : "aluna"} ${aluna.name}.` };
  return null;
}

// Lead anotada pela equipe: chamou no Instagram, ligou, passou na porta…
app.post("/api/funil", wrap(async (req, res) => {
  const b = req.body || {};
  const nome = String(b.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (nome.length < 2) return res.status(400).json({ error: "Escreva o nome da lead." });
  const phone = telefoneDaLead(b.phone);
  if (String(b.phone || "").replace(/\D/g, "") && !phone)
    return res.status(400).json({ error: "WhatsApp incompleto: escreva com o DDD, ex.: (31) 99999-8888." });
  if (b.origem && !ORIGENS.includes(b.origem)) return res.status(400).json({ error: "Origem desconhecida." });
  const key = phone ? chaveTelefone(phone) : null;
  // a ficha de lead com o mesmo número ganha a lead dela antes da conferência
  if (key) await sincronizarFunilSePreciso(0);
  const conhecido = await telefoneJaConhecido(key);
  if (conhecido) return res.status(409).json(conhecido);
  const por = quemFez(req);
  const lead = await prisma.lead.create({
    data: {
      nome, phone, phoneKey: key, unit: String(b.unit || "").trim().slice(0, 100) || null, canal: "escola",
      origem: b.origem || null, origemDetalhe: String(b.origemDetalhe || "").trim().slice(0, 200) || null,
      proximoContato: dataISO(b.proximoContato),
    },
  });
  await eventoLead(lead.id, "sistema", `✍️ Anotada no painel${b.origem ? ` (${ROTULO_ORIGEM[b.origem]})` : ""}.`, { por });
  if (String(b.nota || "").trim()) await eventoLead(lead.id, "nota", String(b.nota).trim(), { por });
  if (lead.proximoContato) await eventoLead(lead.id, "sistema", `⏰ Retorno marcado para ${fmtDiaBR(lead.proximoContato)}.`, { por });
  res.json(await recalcularLead(lead.id));
}));

app.patch("/api/funil/:id", wrap(async (req, res) => {
  const l = await prisma.lead.findUnique({ where: { id: Number(req.params.id) } });
  if (!l) return res.status(404).json({ error: "Lead não encontrada." });
  const b = req.body || {};
  const por = quemFez(req);
  const patch = {};
  const eventos = [];
  // Nome, telefone e unidade de quem já tem ficha vêm da ficha (é lá que se corrige).
  if (!l.clientId) {
    if ("nome" in b) {
      const nome = String(b.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
      if (nome.length < 2) return res.status(400).json({ error: "Escreva o nome da lead." });
      if (nome !== l.nome) patch.nome = nome;
    }
    if ("phone" in b) {
      const phone = telefoneDaLead(b.phone);
      if (String(b.phone || "").replace(/\D/g, "") && !phone)
        return res.status(400).json({ error: "WhatsApp incompleto: escreva com o DDD." });
      const key = phone ? chaveTelefone(phone) : null;
      if (key !== l.phoneKey) {
        const conhecido = await telefoneJaConhecido(key, l.id);
        if (conhecido) return res.status(409).json(conhecido);
      }
      if (phone !== l.phone) { patch.phone = phone; patch.phoneKey = key; }
    }
    if ("unit" in b) patch.unit = String(b.unit || "").trim().slice(0, 100) || null;
  }
  if ("origem" in b) {
    const o = b.origem || null;
    if (o && !ORIGENS.includes(o)) return res.status(400).json({ error: "Origem desconhecida." });
    if (o !== l.origem) { patch.origem = o; eventos.push(["sistema", `📍 Origem: ${o ? ROTULO_ORIGEM[o] : "não informada"}.`]); }
  }
  if ("origemDetalhe" in b) patch.origemDetalhe = String(b.origemDetalhe || "").trim().slice(0, 200) || null;
  if ("proximoContato" in b) {
    const p = b.proximoContato ? dataISO(b.proximoContato) : null;
    if (b.proximoContato && !p) return res.status(400).json({ error: "Data do retorno inválida." });
    if (p !== (l.proximoContato || null)) {
      patch.proximoContato = p;
      eventos.push(["sistema", p ? `⏰ Retorno marcado para ${fmtDiaBR(p)}.` : "⏰ Retorno desmarcado."]);
    }
  }
  if (!Object.keys(patch).length) return res.json(l);
  const atual = await prisma.lead.update({ where: { id: l.id }, data: patch });
  for (const [tipo, texto] of eventos) await eventoLead(l.id, tipo, texto, { por });
  res.json(patch.phoneKey !== undefined ? await recalcularLead(l.id) : atual);
}));

// Anotação ou contato feito (com o próximo retorno, se a equipe marcar)
app.post("/api/funil/:id/eventos", wrap(async (req, res) => {
  const l = await prisma.lead.findUnique({ where: { id: Number(req.params.id) } });
  if (!l) return res.status(404).json({ error: "Lead não encontrada." });
  const b = req.body || {};
  const tipo = b.tipo === "contato" ? "contato" : "nota";
  const texto = String(b.texto || "").trim().slice(0, 1000) || (tipo === "contato" ? "Falei com ela." : "");
  if (!texto) return res.status(400).json({ error: "Escreva a anotação." });
  const por = quemFez(req);
  const patch = {};
  if (tipo === "contato") patch.ultimoContatoAt = new Date();
  let p;
  if ("proximoContato" in b) {
    p = b.proximoContato ? dataISO(b.proximoContato) : null;
    if (b.proximoContato && !p) return res.status(400).json({ error: "Data do retorno inválida." });
    if (p !== (l.proximoContato || null)) patch.proximoContato = p;
  }
  await eventoLead(l.id, tipo, texto, { por });
  if ("proximoContato" in patch) await eventoLead(l.id, "sistema", p ? `⏰ Retorno marcado para ${fmtDiaBR(p)}.` : "⏰ Retorno desmarcado.", { por });
  res.json(Object.keys(patch).length ? await prisma.lead.update({ where: { id: l.id }, data: patch }) : l);
}));

app.post("/api/funil/:id/perder", wrap(async (req, res) => {
  const l = await prisma.lead.findUnique({ where: { id: Number(req.params.id) } });
  if (!l) return res.status(404).json({ error: "Lead não encontrada." });
  const { motivo } = req.body || {};
  if (!MOTIVOS_PERDA[motivo]) return res.status(400).json({ error: "Escolha o motivo." });
  if (l.etapa === "matriculada") return res.status(400).json({ error: "Ela já é aluna — não dá para dar como perdida." });
  const texto = String(req.body?.texto || "").trim().slice(0, 500);
  await prisma.lead.update({ where: { id: l.id }, data: { perdidaAt: todayISO(), motivoPerda: motivo, proximoContato: null } });
  await eventoLead(l.id, "perdida", `✖ Perdida: ${MOTIVOS_PERDA[motivo]}${texto ? ` — ${texto}` : ""}`, { por: quemFez(req) });
  res.json(await recalcularLead(l.id));
}));

app.post("/api/funil/:id/reabrir", wrap(async (req, res) => {
  const l = await prisma.lead.findUnique({ where: { id: Number(req.params.id) } });
  if (!l) return res.status(404).json({ error: "Lead não encontrada." });
  if (!l.perdidaAt)
    return res.status(400).json({ error: l.etapa === "perdida" ? "A ficha dela está inativada — reative a aluna em Alunos › Ex-Alunos." : "Esta lead não está como perdida." });
  await prisma.lead.update({ where: { id: l.id }, data: { perdidaAt: null, motivoPerda: null } });
  await eventoLead(l.id, "reaberta", "↩️ Lead reaberta.", { por: quemFez(req) });
  res.json(await recalcularLead(l.id));
}));

setInterval(() => { sincronizarFunilSePreciso(0); }, 5 * 60 * 1000);
setTimeout(() => { sincronizarFunilSePreciso(0); }, 45_000);

app.get("/api/health", (req, res) => res.json({ ok: true }));

/* Migração leve e idempotente: cria as colunas que o código novo espera, se o
   banco ainda não as tiver. Não substitui as migrations do Prisma — existe
   porque este servidor sobe em máquina onde ninguém vai rodar `prisma migrate`
   antes de o telefone tocar, e uma coluna faltando derruba o webhook do
   WhatsApp inteiro. Cada linha é conferida antes de ser criada. */
const COLUNAS_ESPERADAS = [
  // replicação de turma
  ["Slot", "seriesId", "VARCHAR(40) NULL"],
  // funil: quem deixou o WhatsApp no /agendar e não gerou o Pix (14/10/2026)
  ["Lead", "siteAula", "VARCHAR(80) NULL"],
  ["Lead", "siteEm", "DATETIME(3) NULL"],
  /* Cadastro da aluna pela conversa do WhatsApp (01/09/2026): a conversa passou
     a começar pelo CPF e guarda os dados até a ficha ficar completa. */
  ["WaConversation", "pendingEmail", "VARCHAR(255) NULL"],
  ["WaConversation", "pendingBirthday", "VARCHAR(10) NULL"],
  ["WaConversation", "pendingPhone", "VARCHAR(20) NULL"],
  ["WaConversation", "clientId", "INT NULL"],
  ["WaConversation", "humanoPedidos", "INT NOT NULL DEFAULT 0"],
  ["WaConversation", "voucher", "VARCHAR(30) NULL"],
  ["Voucher", "aulasExtras", "INT NOT NULL DEFAULT 0"],
  // pacote nas campanhas (24/11/2026)
  ["Voucher", "pacoteInicio", "VARCHAR(7) NULL"],
  ["Voucher", "pacoteGratis", "INT NOT NULL DEFAULT 0"],
  ["Voucher", "pacotePagos", "INT NOT NULL DEFAULT 0"],
  ["Voucher", "pacoteVenceEm", "VARCHAR(10) NULL"],
  ["Voucher", "waTemplate", "VARCHAR(512) NULL"],
  ["Invoice", "descricao", "VARCHAR(200) NULL"],
  // disparo para leads do funil sem ficha (25/11/2026); o clientId vira opcional no db push
  ["WaDisparoItem", "leadId", "INT NULL"],
  ["ExtraPass", "voucherUsoId", "INT NULL"],
  ["WaConversation", "lastInboundAt", "DATETIME(3) NULL"],
  // "Cadastro via WhatsApp" no painel
  ["Client", "origem", "VARCHAR(20) NULL"],
  ["Client", "aniversarioMsgAt", "VARCHAR(10) NULL"],
  /* Taxa de matrícula, de volta em 01/09/2026: quanto a escola cobra hoje
     (Settings) e quanto foi cobrado daquela aluna (Booking). Ver a migration
     20260901140000 para o porquê de serem duas. */
  ["Settings", "taxaMatricula", "DOUBLE NOT NULL DEFAULT 20"],
  ["Booking", "taxaMatricula", "DOUBLE NULL"],
  // matrícula de aluna nova pelo painel/portal (08/10/2026)
  ["Client", "matriculaPainelAt", "VARCHAR(10) NULL"],
  // volta da ex-aluna pelo autoatendimento (19/10/2026) — ver volta.js
  ["Client", "voltaDesde", "DATETIME(3) NULL"],
  ["Client", "voltaFreq", "INT NULL"],
  ["Client", "voltaTipo", "VARCHAR(10) NULL"],
  ["Client", "voltaAt", "VARCHAR(10) NULL"],
];

/* Tabelas inteiras que o código novo espera. Mesmo espírito das colunas acima:
   `CREATE TABLE IF NOT EXISTS` é idempotente e não briga com a migration do
   Prisma que cria a mesma tabela. Sem `Holiday`, toda checagem de feriado
   quebraria — e a checagem roda em todo caminho de marcação. */
const TABELAS_ESPERADAS = [
  /* Funil de leads (14/10/2026). O `prisma db push` do container já cria as
     duas; ficam aqui para o backend que sobe sem ele. */
  ["Lead", `CREATE TABLE IF NOT EXISTS \`Lead\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`nome\` VARCHAR(120) NOT NULL,
      \`phone\` VARCHAR(20) NULL,
      \`phoneKey\` VARCHAR(12) NULL,
      \`unit\` VARCHAR(100) NULL,
      \`clientId\` INTEGER NULL,
      \`canal\` VARCHAR(12) NULL,
      \`origem\` VARCHAR(12) NULL,
      \`origemDetalhe\` VARCHAR(200) NULL,
      \`utm\` VARCHAR(1000) NULL,
      \`etapa\` VARCHAR(12) NOT NULL DEFAULT 'contato',
      \`etapaDesde\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`detalhe\` VARCHAR(160) NULL,
      \`marcouAt\` VARCHAR(10) NULL,
      \`pagouAt\` VARCHAR(10) NULL,
      \`ganhaAt\` VARCHAR(10) NULL,
      \`proximoContato\` VARCHAR(10) NULL,
      \`ultimoContatoAt\` DATETIME(3) NULL,
      \`perdidaAt\` VARCHAR(10) NULL,
      \`motivoPerda\` VARCHAR(20) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updatedAt\` DATETIME(3) NOT NULL,
      UNIQUE INDEX \`Lead_clientId_key\`(\`clientId\`),
      INDEX \`Lead_phoneKey_idx\`(\`phoneKey\`),
      INDEX \`Lead_etapa_idx\`(\`etapa\`),
      INDEX \`Lead_createdAt_idx\`(\`createdAt\`),
      INDEX \`Lead_proximoContato_idx\`(\`proximoContato\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["SiteVisita", `CREATE TABLE IF NOT EXISTS \`SiteVisita\` (
      \`id\` VARCHAR(40) NOT NULL,
      \`dia\` VARCHAR(10) NOT NULL,
      \`passo\` VARCHAR(12) NOT NULL,
      \`unit\` VARCHAR(100) NULL,
      \`origem\` VARCHAR(12) NULL,
      \`leadId\` INTEGER NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updatedAt\` DATETIME(3) NOT NULL,
      INDEX \`SiteVisita_dia_idx\`(\`dia\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["LeadEvento", `CREATE TABLE IF NOT EXISTS \`LeadEvento\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`leadId\` INTEGER NOT NULL,
      \`tipo\` VARCHAR(12) NOT NULL,
      \`texto\` VARCHAR(1000) NOT NULL,
      \`por\` VARCHAR(80) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      INDEX \`LeadEvento_leadId_idx\`(\`leadId\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`LeadEvento_leadId_fkey\` FOREIGN KEY (\`leadId\`) REFERENCES \`Lead\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  /* Campanhas com código (30/09/2026). O `prisma db push` do container já
     cria as duas; ficam aqui também para o backend que sobe sem ele. */
  ["Voucher", `CREATE TABLE IF NOT EXISTS \`Voucher\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`codigo\` VARCHAR(20) NOT NULL,
      \`nome\` VARCHAR(120) NOT NULL,
      \`descricao\` VARCHAR(500) NULL,
      \`publico\` VARCHAR(10) NOT NULL DEFAULT 'novas',
      \`isentaMatricula\` BOOLEAN NOT NULL DEFAULT false,
      \`descontoTipo\` VARCHAR(12) NULL,
      \`descontoValor\` DOUBLE NULL,
      \`descontoMeses\` INTEGER NOT NULL DEFAULT 1,
      \`aulaExperimental\` BOOLEAN NOT NULL DEFAULT false,
      \`valorExperimental\` DOUBLE NOT NULL DEFAULT 0,
      \`aulasExtras\` INTEGER NOT NULL DEFAULT 0,
      \`premio\` VARCHAR(200) NULL,
      \`planos\` VARCHAR(40) NOT NULL DEFAULT '[]',
      \`unidade\` VARCHAR(100) NULL,
      \`inicio\` VARCHAR(10) NULL,
      \`fim\` VARCHAR(10) NULL,
      \`limiteUsos\` INTEGER NULL,
      \`ativo\` BOOLEAN NOT NULL DEFAULT true,
      \`criadoPor\` VARCHAR(60) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`Voucher_codigo_key\`(\`codigo\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["VoucherUso", `CREATE TABLE IF NOT EXISTS \`VoucherUso\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`voucherId\` INTEGER NOT NULL,
      \`clientId\` INTEGER NULL,
      \`nome\` VARCHAR(120) NOT NULL,
      \`cpf\` VARCHAR(14) NULL,
      \`contexto\` VARCHAR(12) NOT NULL,
      \`bookingId\` INTEGER NULL,
      \`invoiceId\` INTEGER NULL,
      \`status\` VARCHAR(12) NOT NULL DEFAULT 'reservado',
      \`descontoCents\` INTEGER NOT NULL DEFAULT 0,
      \`resumo\` VARCHAR(300) NULL,
      \`meses\` VARCHAR(2000) NOT NULL DEFAULT '[]',
      \`premioEntregueAt\` VARCHAR(10) NULL,
      \`confirmadoAt\` VARCHAR(10) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      INDEX \`VoucherUso_voucherId_idx\`(\`voucherId\`),
      INDEX \`VoucherUso_clientId_idx\`(\`clientId\`),
      INDEX \`VoucherUso_bookingId_idx\`(\`bookingId\`),
      INDEX \`VoucherUso_invoiceId_idx\`(\`invoiceId\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`VoucherUso_voucherId_fkey\` FOREIGN KEY (\`voucherId\`)
        REFERENCES \`Voucher\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["Holiday", `CREATE TABLE IF NOT EXISTS \`Holiday\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`date\` VARCHAR(10) NOT NULL,
      \`nome\` VARCHAR(120) NOT NULL DEFAULT 'Feriado',
      \`remove\` BOOLEAN NOT NULL DEFAULT false,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`Holiday_date_key\`(\`date\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  /* Entrega das mensagens que a escola inicia (08/09/2026). Sem esta tabela o
     webhook de status não tem onde escrever e a escola volta a ficar cega. */
  ["WaMessage", `CREATE TABLE IF NOT EXISTS \`WaMessage\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`wamid\` VARCHAR(160) NOT NULL,
      \`phone\` VARCHAR(20) NOT NULL,
      \`kind\` VARCHAR(40) NOT NULL,
      \`invoiceId\` INTEGER NULL,
      \`status\` VARCHAR(20) NOT NULL DEFAULT 'enviado',
      \`errorCode\` INTEGER NULL,
      \`errorMsg\` VARCHAR(400) NULL,
      \`sentAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`WaMessage_wamid_key\`(\`wamid\`),
      INDEX \`WaMessage_phone_idx\`(\`phone\`),
      INDEX \`WaMessage_invoiceId_idx\`(\`invoiceId\`),
      INDEX \`WaMessage_status_idx\`(\`status\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  /* Disparo em massa (20/09/2026). Antes vivia só na memória do processo: um
     deploy no meio levava junto "quem recebeu e quem não". */
  ["WaDisparo", `CREATE TABLE IF NOT EXISTS \`WaDisparo\` (
      \`id\` VARCHAR(40) NOT NULL,
      \`por\` VARCHAR(60) NOT NULL,
      \`modo\` VARCHAR(12) NOT NULL,
      \`template\` VARCHAR(80) NULL,
      \`texto\` TEXT NULL,
      \`inicioEm\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`fimEm\` DATETIME(3) NULL,
      INDEX \`WaDisparo_inicioEm_idx\`(\`inicioEm\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["WaDisparoItem", `CREATE TABLE IF NOT EXISTS \`WaDisparoItem\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`disparoId\` VARCHAR(40) NOT NULL,
      \`clientId\` INTEGER NOT NULL,
      \`nome\` VARCHAR(120) NOT NULL,
      \`phone\` VARCHAR(30) NOT NULL DEFAULT '',
      \`situacao\` VARCHAR(12) NOT NULL DEFAULT 'na fila',
      \`motivo\` VARCHAR(200) NULL,
      \`wamid\` VARCHAR(160) NULL,
      INDEX \`WaDisparoItem_disparoId_idx\`(\`disparoId\`),
      INDEX \`WaDisparoItem_wamid_idx\`(\`wamid\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`WaDisparoItem_disparoId_fkey\` FOREIGN KEY (\`disparoId\`)
        REFERENCES \`WaDisparo\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  /* Aula de presente dada pela ADMIN (05/10/2026). Sem esta tabela o /api/state
     quebra — e com ele o painel inteiro. */
  ["AulaPresente", `CREATE TABLE IF NOT EXISTS \`AulaPresente\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`clientId\` INTEGER NOT NULL,
      \`expiresOn\` VARCHAR(10) NOT NULL,
      \`status\` VARCHAR(12) NOT NULL DEFAULT 'disponivel',
      \`motivo\` VARCHAR(200) NULL,
      \`dadoPor\` VARCHAR(60) NULL,
      \`usedBookingId\` INTEGER NULL,
      \`usedAt\` VARCHAR(10) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      INDEX \`AulaPresente_clientId_idx\`(\`clientId\`),
      INDEX \`AulaPresente_usedBookingId_idx\`(\`usedBookingId\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`AulaPresente_clientId_fkey\` FOREIGN KEY (\`clientId\`)
        REFERENCES \`Client\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  /* Madrinha de turma (30/11/2026). Sem elas o menu e a rodada mensal quebram. */
  ["Madrinha", `CREATE TABLE IF NOT EXISTS \`Madrinha\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`clientId\` INTEGER NOT NULL,
      \`turma\` VARCHAR(120) NULL,
      \`obs\` VARCHAR(200) NULL,
      \`ativa\` BOOLEAN NOT NULL DEFAULT true,
      \`desde\` VARCHAR(10) NOT NULL,
      \`encerradaEm\` VARCHAR(10) NULL,
      \`criadoPor\` VARCHAR(60) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`Madrinha_clientId_key\`(\`clientId\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`Madrinha_clientId_fkey\` FOREIGN KEY (\`clientId\`)
        REFERENCES \`Client\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["MadrinhaEnvio", `CREATE TABLE IF NOT EXISTS \`MadrinhaEnvio\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`madrinhaId\` INTEGER NOT NULL,
      \`clientId\` INTEGER NOT NULL,
      \`competencia\` VARCHAR(7) NOT NULL,
      \`presenteId\` INTEGER NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`MadrinhaEnvio_clientId_competencia_key\`(\`clientId\`, \`competencia\`),
      INDEX \`MadrinhaEnvio_madrinhaId_idx\`(\`madrinhaId\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`MadrinhaEnvio_madrinhaId_fkey\` FOREIGN KEY (\`madrinhaId\`)
        REFERENCES \`Madrinha\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`MadrinhaEnvio_clientId_fkey\` FOREIGN KEY (\`clientId\`)
        REFERENCES \`Client\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
  ["HolidayOverride", `CREATE TABLE IF NOT EXISTS \`HolidayOverride\` (
      \`id\` INTEGER NOT NULL AUTO_INCREMENT,
      \`date\` VARCHAR(10) NOT NULL,
      \`unit\` VARCHAR(100) NOT NULL,
      \`hasClasses\` BOOLEAN NOT NULL DEFAULT true,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`HolidayOverride_date_unit_key\`(\`date\`, \`unit\`),
      INDEX \`HolidayOverride_date_idx\`(\`date\`),
      PRIMARY KEY (\`id\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`],
];

async function ensureSchema() {
  await prisma.$executeRawUnsafe(DATA_AUDIT_TABLE_SQL);
  for (const [tabela, sql] of TABELAS_ESPERADAS) {
    await prisma.$executeRawUnsafe(sql);
    void tabela;
  }
  for (const [tabela, coluna, tipo] of COLUNAS_ESPERADAS) {
    const rows = await prisma.$queryRawUnsafe(
      "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
      tabela, coluna
    );
    if (Number(rows?.[0]?.n)) continue;
    await prisma.$executeRawUnsafe(`ALTER TABLE \`${tabela}\` ADD COLUMN \`${coluna}\` ${tipo}`);
    console.log(`Migração aplicada: coluna ${tabela}.${coluna} criada.`);
  }
}

const PORT = process.env.PORT || 4000;
ensureSchema()
  .catch((e) => console.error("Falha ao garantir schema:", e.message))
  .then(() => retomarDisparos())
  .catch((e) => console.error("Falha ao retomar disparos interrompidos:", e.message))
  .then(() => loadSettings())
  .catch((e) => console.error("Falha ao carregar configurações:", e.message))
  .then(() => loadFeriados())
  .catch((e) => console.error("Falha ao carregar feriados:", e.message))
  .then(() => sincronizarLeadsPagos())
  .catch((e) => console.error("Falha ao sincronizar leads pagos:", e.message))
  .finally(() => {
    app.listen(PORT, () => console.log(`API Fios que Curam rodando em http://localhost:${PORT}`));
    /* Sentinela da invariante "reposição é aula única": qualquer aula de
       reposição futura que nenhum crédito reivindica só pode ter vindo de uma
       cópia. Aqui só avisa — quem limpa é a Inêz, por
       POST /api/makeup/duplicadas/limpar, depois de ver a lista. */
    setTimeout(() => {
      varrerReposicoesOrfas()
        .then(({ orfas }) => {
          if (orfas.length) console.warn(`[reposição] ${orfas.length} aula(s) de reposição sem crédito — confira em GET /api/makeup/duplicadas.`);
        })
        .catch((e) => console.warn("[reposição] varredura falhou:", e.message));
      /* A outra ponta: crédito em aberto cuja aula de origem voltou para a
         agenda. A tela já não oferece esse crédito; aqui só avisa que ele
         continua ocupando linha no banco. */
      varrerCreditosRessuscitados()
        .then(({ creditos }) => {
          if (creditos.length) console.warn(`[reposição] ${creditos.length} crédito(s) com a aula de origem de volta — confira em GET /api/makeup/aula-de-volta.`);
        })
        .catch((e) => console.warn("[reposição] varredura de créditos falhou:", e.message));
    }, 15_000);
  });
