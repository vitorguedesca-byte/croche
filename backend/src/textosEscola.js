/* Textos que a escola manda para a aluna — escritos pela Inêz, guardados aqui
   para que o bot, o painel e um eventual e-mail digam exatamente a mesma coisa.

   Regra de ouro deste arquivo: o que está escrito aqui é PROMESSA. Se um número
   mudar (as 6 horas de aviso, as 2 reposições por mês), ele muda em
   `regrasAula.js` e o texto tem que acompanhar — texto e código dizendo coisas
   diferentes é o jeito mais rápido de perder a confiança da aluna. */

import { REPO_MAX_MES, REPO_HORAS_MIN } from "./regrasAula.js";

/* WhatsApp da escola para atendimento humano. É o número que a Inêz atende de
   verdade — diferente do número do bot, que só conversa. */
export const WA_ATENDENTE = "+55 31 98496-6403";

/* Portal da aluna — onde ela marca aula, vê a mensalidade e o saldo de
   reposição. É para onde o bot manda quem já é aluna: lá as regras do plano
   (teto da semana, janela da escala) são aplicadas, e na conversa não seriam. */
export const WA_PORTAL_URL = process.env.WA_PORTAL_URL || "https://fiosquecuram.com.br/portal";

/* As regras completas, mandadas UMA vez: logo depois de a matrícula ser
   confirmada. É o momento em que a aluna está lendo com atenção e ainda não
   marcou nada de errado.

   Sobre "até 23:59 do dia anterior": a Inêz escreveu "até 00h do dia anterior",
   que é o mesmo prazo dito de outro jeito. Aqui vai a redação que casa com o
   código (`prazoLiberacao` em server.js), para não haver dúvida na hora de a
   aluna reclamar de um crédito que não veio. */
export const REGRAS_REPOSICAO = `*Como funciona a reposição de aulas?*
A reposição é um benefício que oferecemos às nossas alunas sempre que possível, mas ela não faz parte da carga horária obrigatória do curso.

Por esse motivo, não reservamos vagas para reposições. Elas acontecem somente quando uma aluna comunica sua ausência com antecedência mínima de ${REPO_HORAS_MIN} horas, liberando sua vaga para outra pessoa.

Para as aulas da manhã, a ausência deve ser informada até 23:59 do dia anterior.

Para manter a organização das turmas e garantir oportunidades para todas, cada aluna poderá realizar até ${REPO_MAX_MES} reposições por mês, mesmo que existam mais vagas liberadas pela mesma.

Além disso, essas reposições deverão ser agendadas e realizadas até, no máximo, o mês seguinte. Após esse período, elas não poderão mais ser utilizadas.

Quem tem horário fixo durante a semana faz a reposição de segunda a sexta. Quem tem aula regular a partir das 18h ou já tem sábado na grade também pode repor no sábado, conforme a disponibilidade de vagas.

Obs: válido somente para alunos(as) que estão em vigência com o curso e mensalidade em dia.

Também não repomos reposição: se marcar reposição e faltar, não remarcamos, mesmo avisando com antecedência.

Em feriado a escola não abre, e esses dias não geram crédito de reposição: a mensalidade já é calculada sobre os dias em que temos aula.

Agradecemos pela compreensão e parceria. Essas regras nos ajudam a manter um ambiente organizado, respeitoso e acolhedor para todas. 💕`;

/* Mensagem de agradecimento + confirmação + regras, enviada quando o Pix do 1º
   pagamento cai. `quando` já vem formatado ("sexta, 05/09 às 14:00").

   `taxa` chega formatada ("R$ 20,00") quando houve taxa de matrícula, e vazia
   quando não houve. A promessa de devolução muda com ela: com taxa, volta a
   mensalidade e a taxa fica. Isto é REPETIÇÃO do que ela leu antes de pagar, de
   propósito — a hora de descobrir o que não volta não é a hora de pedir de
   volta. */
/* `aulas`: as aulas da semana da matrícula (plano 2x a 4x), já formatadas.
   Com mais de uma, sai a lista — antes a mensagem citava só a 1ª aula, e a
   aluna de 3x ficava sem saber se os outros horários tinham entrado.
   `repetem`: aluna de horário fixo — os horários valem toda semana. */
/* `gratis`: o código de promoção zerou o pagamento — não houve Pix, então
   "recebemos o seu pagamento" seria mentira. */
export const textoMatriculaConfirmada = ({ nome, unidade, quando, aulas = [], repetem = false, taxa, portalUrl, isAvulso, gratis = false, volta = false }) => {
  const urlPortal = portalUrl || WA_PORTAL_URL;
  const primeiro = String(nome || "").split(" ")[0];
  const abertura = gratis
    ? `Tudo certo, ${primeiro}! 🎟️ Sua vaga foi confirmada pelo código de promoção.`
    : null;
  const linhaQuando = aulas.length > 1
    ? `🗓️ Suas aulas desta semana:\n${aulas.map((a) => `• ${a}`).join("\n")}` +
      (repetem ? `\n\nEsses horários se repetem toda semana — já estão reservados para você.` : "")
    : `🗓️ ${quando}`;
  if (isAvulso) {
    return `${abertura || `Obrigada, ${primeiro}! 🙏 Recebemos o seu pagamento da *Aula Avulsa*.`}

*Confirmação de agendamento*
📍 ${unidade}
🗓️ ${quando}

Sua vaga está garantida! 💚

${gratis ? "_Se não puder vir, avise por aqui para liberarmos a vaga para outra aluna._" : "_OBS: não devolveremos o valor da aula avulsa em caso de falta._"}

Seja muito bem-vinda ao ateliê! Se você amar a aula e quiser continuar conosco como mensalista, converse com a professora ou nos avise por aqui! 🧶`;
  }
  /* Ex-aluna que voltou sozinha (volta.js): ela já conhece a escola e já tem
     cadastro — o texto da aluna nova (criar PIN, devolução depois da 1ª aula,
     taxa de matrícula) não vale para ela. As regras vão de novo: a volta é o
     melhor momento para relembrar. */
  if (volta) {
    return `Que bom ter você de volta, ${primeiro}! 💚 Recebemos o seu pagamento e o seu cadastro está *ativo de novo*.

*Confirmação de agendamento*
📍 ${unidade}
${linhaQuando}

Sua vaga está garantida!

📱 No *Portal da Aluna* você acompanha as suas aulas e pagamentos: ${urlPortal}
Entre com o seu CPF e o seu PIN de 4 dígitos (se ainda não tiver um, você cria na hora).

---
Para relembrar as regras 👇

${REGRAS_REPOSICAO}`;
  }
  return `${abertura || `Obrigada, ${primeiro}! 🙏 Recebemos o seu pagamento.`}

*Confirmação de agendamento*
📍 ${unidade}
${linhaQuando}

Sua vaga está garantida! 💚

📱 *Seu próximo passo: Acesse o Portal da Aluna*
Para gerenciar suas aulas e acompanhar seus pagamentos:
1️⃣ Acesse o portal: ${urlPortal}
2️⃣ Digite o seu CPF
3️⃣ Crie o seu *PIN de 4 dígitos* (sua senha de acesso exclusiva)

Pelo portal você acompanha sua matrícula, agenda novas aulas e reposições e acessa seus pagamentos via Pix.

---
Antes da primeira aula, leia com calma as regras abaixo — é rapidinho e evita mal-entendido depois. 👇

${taxa
  ? `💬 Caso você decida não continuar após a primeira aula, devolvemos a *mensalidade integralmente* — a taxa de matrícula de ${taxa} não é devolvida.`
  : `💬 Caso você decida não continuar após a primeira aula, esse valor será devolvido integralmente.`}
🧵 Se desejar seguir conosco, a matrícula e a mensalidade já estarão pagas.

Em caso de falta sem aviso prévio de no mínimo ${REPO_HORAS_MIN} horas, não devolvemos o valor da matrícula.

${REGRAS_REPOSICAO}`;
};

/* Pix do 1º pagamento, com o prazo da vaga dito na cara — é o que faz a aluna
   pagar agora em vez de deixar para depois.

   Quando há taxa de matrícula, o valor vem QUEBRADO: mensalidade, taxa e total.
   O QR do Pix traz o total, e um número no texto diferente do número no app do
   banco é o que trava a aluna na hora de pagar — ela para para conferir, e
   quem para não paga. Discriminar também deixa claro que a taxa é uma vez só. */
/* `cupom` (opcional): a linha do código de promoção aplicado, já pronta —
   ex.: "Código OUTUBRO10: Isenção da taxa de matrícula". */
export const textoCobrancaReserva = ({ nome, unidade, quando, valor, mensalidade, taxa, minutos, isAvulso, cupom = "" }) => {
  const linhaCupom = cupom ? `🎟️ ${cupom}\n` : "";
  if (isAvulso) {
    return `Quase lá, ${String(nome || "").split(" ")[0]}! 💚

📍 ${unidade}
🗓️ ${quando}
${linhaCupom}🧺 *Aula Avulsa: ${valor}*

_OBS: não devolveremos o valor da aula avulsa em caso de falta._

Copie o código Pix abaixo e pague pelo app do seu banco. Assim que o pagamento cair, sua vaga é confirmada automaticamente e eu te mando a confirmação por aqui.

⏳ Consigo segurar essa vaga por ${minutos} minutos.`;
  }

  return `Quase lá, ${String(nome || "").split(" ")[0]}! 💚

📍 ${unidade}
🗓️ ${quando}
${linhaCupom}${taxa
  ? `💰 1ª mensalidade: ${mensalidade}\n🎟️ Taxa de matrícula (uma vez só): ${taxa}\n*Total a pagar: ${valor}*`
  : `💰 1ª mensalidade: ${valor}`}

Copie o código Pix abaixo e pague pelo app do seu banco. Assim que o pagamento cair, sua vaga é confirmada automaticamente e eu te mando a confirmação por aqui.

⏳ Consigo segurar essa vaga por ${minutos} minutos.`;
};

/* "Só a avulsa mesmo?" — texto da Inêz (08/10/2026). Sai quando a aluna
   escolhe a aula avulsa, antes do Pix. `planos` vem de comparativoPorAula
   (waFluxo.js); `moeda` formata em reais. */
export const textoConfirmarAvulsa = ({ nome, valorAvulsa, duracaoMin = 120, planos = [], moeda }) => {
  const primeiro = String(nome || "").split(" ")[0];
  const h = Number(duracaoMin) / 60;
  const duracao = Number.isInteger(h) ? `${h} hora${h === 1 ? "" : "s"}` : `${duracaoMin} minutos`;
  const linhas = planos
    .map((p) => `• *${p.freq}x por semana* — ${moeda(p.valor)}/mês ÷ ${p.aulas} aulas = *${moeda(p.porAula)} por aula*`)
    .join("\n");
  return `Só confirmando${primeiro ? ", " + primeiro : ""}: você quer pagar *somente a aula avulsa* (${moeda(valorAvulsa)} por uma aula de ${duracao})? 🧺
${linhas ? `
Na opção *mensalista na escala*, você escolhe entre os horários disponíveis para usar as aulas do seu pacote. As marcações abrem no dia seguinte ao vencimento, com a mensalidade paga, e as aulas do pacote vão até a véspera do próximo vencimento.

${linhas}
` : ""}
Se quiser continuar como aluna depois da avulsa, é só pagar a matrícula e a mensalidade normalmente. 💚`;
};

/* Resposta a "qual o valor?" em qualquer passo da conversa (08/10/2026).
   Antes, fora da tela de planos, a pergunta recebia "toque em Ver horários".
   `planos` vem de comparativoPorAula com os quatro planos; a escala só existe
   em 1x e 2x, e o texto diz isso. */
export const textoValores = ({ valorAvulsa, duracaoMin = 120, planos = [], taxa = 0, moeda }) => {
  const h = Number(duracaoMin) / 60;
  const duracao = Number.isInteger(h) ? `${h} hora${h === 1 ? "" : "s"}` : `${duracaoMin} minutos`;
  return `💰 *Nossos valores*

🧺 *Aula avulsa* — ${moeda(valorAvulsa)} (uma aula de ${duracao})

📅 *Mensalista* — a 1ª aula já está inclusa:
${planos.map((p) => `• *${p.freq}x por semana* — ${moeda(p.valor)}/mês (${p.aulas} aulas · ${moeda(p.porAula)} por aula)`).join("\n")}

1x e 2x podem ser na *escala* (você escolhe os horários no seu ciclo pago) ou em horário *fixo*. Os planos 3x e 4x são de horário fixo.${taxa ? `
No primeiro pagamento do plano entra a taxa de matrícula de ${moeda(taxa)}, cobrada uma vez só.` : ""}`;
};

/* Quem JÁ É aluna e escreve no número do robô (08/10/2026). Quase sempre é
   resposta a um aviso da escola ("vou faltar", "minha tia vai pagar") — antes
   ela caía no menu de aluna nova e a mensagem se perdia. Agora a mensagem fica
   registrada no painel e ela é mandada ao portal para o que dá para resolver
   sozinha. `midia`: "o seu áudio" etc., quando ela mandou algo que o robô não
   consegue abrir. */
export const textoAluna = ({ nome, portalUrl, midia }) => {
  const primeiro = String(nome || "").split(" ")[0];
  return `Oi${primeiro ? ", " + primeiro : ""}! 💚 Recebi sua mensagem.
${midia ? `\nPor aqui eu só consigo ler texto — não consigo abrir ${midia}. Se puder, escreva em uma mensagem.\n` : ""}
Ela ficou registrada para a Inêz e a equipe, que te respondem pelo WhatsApp da escola (📞 ${WA_ATENDENTE}) em horário comercial.

📱 No *Portal da Aluna* você resolve na hora: marcar e remarcar aulas, avisar falta, ver a mensalidade e pegar o Pix:
${portalUrl || WA_PORTAL_URL}`;
};

/* EX-ALUNA (ficha inativada) escreve no robô (19/10/2026 — ver volta.js).
   Antes ela recebia o texto de aluna, que manda para o portal — e o portal
   recusava a ficha inativa. Agora ela pode voltar ali mesmo, com um botão.
   A mensagem fica registrada para a equipe do mesmo jeito. */
export const textoExAluna = ({ nome, midia }) => {
  const primeiro = String(nome || "").split(" ")[0];
  return `Oi${primeiro ? ", " + primeiro : ""}! 💚 Que bom te ver por aqui de novo.
${midia ? `\nPor aqui eu só consigo ler texto — não consigo abrir ${midia}. Se puder, escreva em uma mensagem.\n` : ""}
A sua matrícula está encerrada, mas você pode *voltar quando quiser* — e dá para fazer tudo por aqui mesmo: escolher a unidade, o horário e o plano.

Assim que o Pix da 1ª mensalidade cair, o seu cadastro volta a ficar ativo, com o seu histórico. Na volta *não há taxa de matrícula*. 🧶

Se a sua mensagem era outro assunto, ela ficou registrada para a equipe, que responde pelo WhatsApp da escola (📞 ${WA_ATENDENTE}) em horário comercial.`;
};

/* A tela do plano na volta da ex-aluna: só os planos (a avulsa é a porta de
   quem está conhecendo a escola) e sem taxa — o 1º Pix é só a mensalidade.
   `planos`: [{ freq, valor }] com o valor já formatado. */
export const textoPlanoVolta = ({ nome, planos, prefixo = "" }) => {
  const primeiro = String(nome || "").split(" ")[0];
  const emoji = { 1: "1️⃣", 2: "2️⃣", 3: "3️⃣", 4: "4️⃣" };
  return `${prefixo}${prefixo ? "" : `Que bom ter você de volta${primeiro ? ", " + primeiro : ""}! 💚 `}Escolha o seu plano:

${planos.map((p) => `${emoji[p.freq] || "•"} *${p.freq}x por semana* — ${p.valor} por mês`).join("\n")}

O 1º Pix é só a mensalidade deste mês — *sem taxa de matrícula*. A próxima vence no mês que vem, no mesmo dia, e os seus horários ficam reservados toda semana.`;
};

/* Lead mandou áudio/foto/figurinha. */
export const textoMidiaNaoLida = ({ midia }) =>
`Por aqui eu só consigo ler texto — não consigo abrir ${midia}. 😅

Se for uma dúvida, escreva em uma mensagem que eu te ajudo. Também deixei registrado para a equipe dar uma olhada. 💚`;

/* Texto livre que o robô não soube responder (no menu de unidade/horário). */
export const textoDuvidaRegistrada = () =>
`Essa eu não consegui responder por aqui 🤔. Deixei a sua mensagem registrada para a equipe, que responde pelo WhatsApp da escola em horário comercial.

Enquanto isso, posso te ajudar com 👇`;

/* Último toque, a poucos minutos do fim do prazo. É a única mensagem entre o
   Pix e a vaga sair, então ela é curta: no prazo de 10 minutos não há espaço
   para conversa, só para destravar o que travou. */
export const textoLembreteHold = ({ nome, minutos }) =>
`${String(nome || "").split(" ")[0]}, sua vaga sai da reserva em ${minutos} minuto${minutos === 1 ? "" : "s"}. ⏳

Se o Pix não chegou ou deu algum problema, me fala agora que eu resolvo. 💚`;

/* Prazo estourado: a vaga volta para a fila, sem drama e com a porta aberta.

   A última linha não é gentileza à toa — é a informação que evita o pior caso
   deste fluxo. Com prazo de 10 minutos, é bem possível que ela pague poucos
   segundos depois de a vaga sair, e o sistema aceita esse pagamento (ver
   confirmarPagamentoPorTxid). Quem leu que "o dinheiro não se perde" não entra
   em pânico nem paga duas vezes. */
export const textoHoldExpirado = ({ nome, quando }) =>
`${String(nome || "").split(" ")[0]}, o prazo da sua reserva de ${quando} terminou e a vaga voltou para a lista. 😔

Se você acabou de pagar, fica tranquila: o seu dinheiro não se perde. Me chama aqui que eu confirmo e a gente acerta o seu horário. 💚`;

/* Lembrete da aula, na véspera.

   É a mensagem de maior retorno prático da escola: falta sem aviso é justamente
   o que a regra das ${REPO_HORAS_MIN} horas tenta evitar, e ninguém falta de
   propósito — esquece. Um toque na véspera transforma falta em vaga liberada:
   crédito de reposição justo para ela, vaga para outra aluna, turma cheia.

   Por isso o texto diz o prazo em vez de só pedir presença: quem lê "avise até
   tal hora" ainda tem tempo de avisar. */
export const textoLembreteAula = ({ nome, unidade, quando }) =>
`Oi, ${String(nome || "").split(" ")[0]}! 🧶 Passando para lembrar da sua aula:

📍 ${unidade}
🗓️ ${quando}

Se não puder vir, me avise por aqui com pelo menos ${REPO_HORAS_MIN} horas de antecedência: a vaga fica livre para outra aluna e você ganha o crédito de reposição. 💚`;

/* Conversa parada no meio. A aluna começou a marcar e sumiu — quase sempre
   porque a vida atravessou, não porque desistiu. O texto retoma de onde parou e
   diz o que falta, para ela não ter que rolar a conversa para lembrar.

   Sai UMA vez por abandono. Insistir com quem não respondeu é o caminho curto
   para o bloqueio, e um número bloqueado não agenda mais ninguém. */
export const textoConversaParada = ({ nome, pendencia }) =>
`${nome ? nome.split(" ")[0] + ", v" : "V"}ocê ainda está por aí? 💚

Sua conversa parou ${pendencia}. Posso continuar de onde paramos — é rapidinho.

Se preferir recomeçar, é só digitar *menu*.`;

/* O que falta, por passo da conversa. Frases curtas porque entram no meio da
   mensagem acima ("Sua conversa parou ___"). */
export const PENDENCIA_POR_PASSO = {
  unit: "na escolha da unidade",
  slot: "na escolha do horário",
  confirm: "na confirmação do horário",
  cpf: "no seu CPF, que é como eu encontro (ou crio) o seu cadastro",
  name: "no seu nome completo",
  nameok: "na confirmação do seu nome",
  wpp: "no WhatsApp de contato",
  email: "no seu e-mail",
  nasc: "na sua data de nascimento",
  plano: "na escolha do plano",
  avulsaok: "na confirmação da aula avulsa",
  cupom: "na pergunta sobre o código de promoção",
  cupomcod: "no código de promoção",
};

/* Boas-vindas. É a primeira frase que a escola diz para alguém que talvez nunca
   tenha falado com a gente — então ela precisa fazer três coisas em quatro
   linhas: dizer quem está falando, dizer o que dá para resolver aqui e deixar
   claro que tem gente atrás disso. Nada de "digite 1 para...".

   Sai uma vez por conversa: no primeiro contato e depois que a conversa expira
   (12h de silêncio). Voltar ao menu no meio do papo não repete o texto. */
export const textoBoasVindas = ({ nome }) =>
`Oi${nome ? ", " + nome.split(" ")[0] : ""}! Que bom te ver por aqui. 💚

Eu sou a assistente virtual da *Fios que Curam*, a escola de crochê da Inêz Pimentel. Estou aqui para te ajudar de verdade — sem espera e sem formulário.

Comigo você pode *agendar sua aula*, *tirar dúvidas sobre os planos*, *receber o Pix* e *conhecer o método*. Se em algum momento você preferir falar com uma pessoa da equipe, é só me dizer que eu te levo até lá. 🧶`;

/* Atendimento humano, em três tempos.

   A Inêz pediu para insistir no automático, e o motivo é concreto: ela é uma
   pessoa só, e quase toda pergunta que chega o bot responde na hora. Mas
   insistir sem fim vira parede — quem quer falar com gente tem que conseguir.

   Então: as duas primeiras vezes mostram o que dá para resolver aqui (a segunda
   já reconhecendo que ela pediu de novo, porque fingir que não ouviu é o que
   irrita de verdade); na TERCEIRA o número sai, sem discussão. */
export const textoAtendenteHumano = (vez = 1) => {
  if (vez <= 1)
    return `Claro, eu te ajudo! 💚 Antes de chamar alguém da equipe: aqui mesmo eu resolvo na hora *agendar sua aula*, *remarcar*, *enviar o Pix da mensalidade*, *dizer os valores dos planos* e *explicar as regras de reposição*.

Me conta o que você precisa que eu já cuido disso. 🧶`;

  if (vez === 2)
    return `Entendi que você prefere falar com uma pessoa — e tudo bem. 💚

Só que o atendimento humano é em horário comercial e às vezes demora, enquanto por aqui é na hora. Se for *agendamento*, *valores*, *Pix* ou *reposição*, eu resolvo agora mesmo: é só me dizer em uma frase.

Se ainda assim preferir a equipe, me diz de novo que eu te passo o contato.`;

  return `Sem problema! Aqui está o contato da nossa equipe: 💚

📞 ${WA_ATENDENTE}

O atendimento é em horário comercial. Enquanto isso, se mudar de ideia, eu continuo por aqui — é só me chamar. 🧶`;
};

/* Mensalidade a vencer. Lembrete, não cobrança: o tom é de quem avisa para a
   pessoa não pagar multa à toa. */
export const textoMensalidadeAVencer = ({ nome, mes, valor, vencimento, comEncargos = false }) =>
`Oi, ${String(nome || "").split(" ")[0]}! 💚 Passando só para lembrar, sem pressa:

🧾 Mensalidade de ${mes}
💰 ${valor}
📅 Vence em ${vencimento}

${comEncargos ? "Pagando até o vencimento você não paga multa nem juros. " : ""}O Pix está logo abaixo.

Se algum valor ou data acima estiver diferente do que você combinou, responda *atendente* que uma pessoa da equipe assume a conversa. 🧶`;

/* Cobrança de atraso — usada nas DUAS rodadas (1º e 2º aviso, ver
   AVISO_ATRASO_1/2 no server.js). Direta, mas sem constrangimento. "ontem" só
   sai se algum dia a 1ª rodada disparar com exatamente 1 dia; a 2ª, com 5, cai
   sempre no "há X dias". */
export const textoMensalidadeEmAtraso = ({ nome, mes, valor, dias, comEncargos = false }) =>
`Oi, ${String(nome || "").split(" ")[0]}! Sua mensalidade de ${mes} venceu ${dias === 1 ? "ontem" : `há ${dias} dias`} e ainda consta em aberto.

💰 ${comEncargos ? "Total com multa e juros" : "Valor"}: ${valor}

Segue o Pix atualizado logo abaixo. Se já tiver pago, me avisa por aqui que eu confiro.

Se algum valor ou data acima estiver diferente do que você combinou, responda *atendente* que uma pessoa da equipe assume a conversa. 💚`;

/* ===================== TODO PAGAMENTO É CONFIRMADO =====================
   Vitor, 02/09/2026. Até esta data, só a MATRÍCULA avisava a aluna quando o Pix
   caía; mensalidade e aula extra eram baixadas em silêncio. Quem pagava ficava
   sem saber se deu certo — e a dúvida sempre volta como mensagem para a Inêz
   ("caiu?"), ou pior, como um segundo pagamento.

   As duas mensagens abaixo fecham isso. Elas são curtas de propósito: pagamento
   confirmado não é assunto, é alívio. Cada uma diz O QUE foi pago e o que isso
   destravou — sem pedir nada de volta, porque a aluna acabou de fazer a parte
   dela.

   `avisarPagamento` no server.js é quem manda; ele sai em silêncio quando o
   WhatsApp não está configurado ou a aluna não tem telefone. */

// Mensalidade do mês. Diz a competência para não confundir com o mês seguinte.
export const textoMensalidadePaga = ({ nome, mes, valor }) =>
`Recebemos, ${String(nome || "").split(" ")[0]}! ✅

🧾 Mensalidade de ${mes}
💰 ${valor}

Está tudo certo por aqui, nada mais a pagar neste mês. Boas aulas! 🧶💚`;

/* Aula extra: o passe pago é o que libera a marcação, então a mensagem diz o
   próximo passo. Sem isso a aluna paga e fica esperando algo acontecer. */
export const textoAulaExtraPaga = ({ nome, valor }) =>
`Recebemos, ${String(nome || "").split(" ")[0]}! ✅

🎟️ Aula extra${valor ? ` · ${valor}` : ""}

Seu passe está liberado. É só entrar na área do aluno e escolher o dia e o horário da sua aula extra. 💚`;

/* Felicitações de aniversário automáticas enviadas no dia do aniversário da aluna */
export const textoAniversario = ({ nome }) =>
`Feliz aniversário, ${String(nome || "").split(" ")[0]}! 🎉🎂💚

Toda a equipe da Fios que Curam deseja um dia maravilhoso e muito abençoado pra você! Que este novo ciclo venha repleto de saúde, paz, muitas alegrias e lindos projetos de crochê. É um prazer enorme ter você com a gente! ✨🧶`;


/* Endereço de cada unidade — o mesmo da landing (seção "Localização e
   contato"). Mudou lá, muda aqui. Unidade nova cadastrada nas Configurações
   sem entrada aqui simplesmente sai sem endereço na mensagem. */
export const ENDERECOS_UNIDADES = {
  Ipatinga: {
    endereco: "Rua Berilo, 100 — Iguaçu, Ipatinga/MG, 35162-031",
    mapa: "https://www.google.com/maps/search/?api=1&query=Rua%20Berilo%2C%20100%2C%20Igua%C3%A7u%2C%20Ipatinga%20-%20MG%2C%2035162-031",
  },
  "Timóteo": {
    endereco: "Praça Primeiro de Maio, 290, loja 14 — Centro, Timóteo/MG, 35180-018",
    mapa: "https://www.google.com/maps/search/?api=1&query=Pra%C3%A7a%20Primeiro%20de%20Maio%2C%20290%2C%20loja%2014%2C%20Centro%2C%20Tim%C3%B3teo%20-%20MG%2C%2035180-018",
  },
};
// "Timoteo", "TIMÓTEO" e "Timóteo" são a mesma unidade
const chaveUnidade = (u) => String(u || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
export const enderecoDaUnidade = (unidade) => {
  const k = chaveUnidade(unidade);
  const nome = Object.keys(ENDERECOS_UNIDADES).find((u) => chaveUnidade(u) === k);
  return nome ? ENDERECOS_UNIDADES[nome] : null;
};

/* Material da primeira aula. Texto da Inêz (08/09/2026), com os erros de
   digitação do original corrigidos — é mensagem que vai para a aluna.

   Desde 21/09/2026 leva também o endereço da unidade em que ela se matriculou
   (pedido do Vitor), com o link do mapa. Sem unidade conhecida, sai como antes. */
export const textoMaterialPrimeiraAula = ({ unidade } = {}) => {
  const end = enderecoDaUnidade(unidade);
  return `Parte do aprendizado é saber o que comprar para a peça que você vai produzir.

Para a compra ser certeira, dentro da nossa metodologia pedimos sempre um *fio de malha premium 35 mm* e uma *agulha número 8*.

A segunda opção é um *fio de malha premium 25 mm* e uma *agulha número 7*.

Fica bem em conta, fique tranquila. 💚

Se você já faz crochê e tem material em casa, pode trazer o que tiver — mas comprar dentro dessas especificações é a sua melhor opção.
${end ? `
📍 *Endereço da unidade ${unidade}:*
${end.endereco}
${end.mapa}
` : ""}
Até mais! 🧶`;
};
