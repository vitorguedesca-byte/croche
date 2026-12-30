// Limite de tentativas dos logins (portal e painel), na memória do processo.
import net from "node:net";

const JANELA_MS = 15 * 60 * 1000;
const MAX_ENTRADAS = 20000;

const internos = new net.BlockList();
for (const [rede, bits] of [["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["127.0.0.0", 8], ["100.64.0.0", 10], ["169.254.0.0", 16]]) internos.addSubnet(rede, bits, "ipv4");
internos.addAddress("::1", "ipv6");
internos.addSubnet("fc00::", 7, "ipv6");
internos.addSubnet("fe80::", 10, "ipv6");

/* De quem é a conexão, para efeito de LIMITE. O Traefik e o nginx acrescentam
   endereços à direita do X-Forwarded-For; o que vem à esquerda o próprio
   visitante pode ter inventado. Vale, então, o último endereço que não é da rede
   interna. (ipDaVisita, em cadastroAluna.js, lê o primeiro: serve para registro,
   não para limite.) Sem nenhum endereço externo, sobra o da conexão. */
export function ipDoLimite(req) {
  const cadeia = String(req.headers["x-forwarded-for"] || "").split(",").map(ip => ip.trim().replace(/^::ffff:/i, "").replace(/%.*$/, "")).filter(ip => net.isIP(ip));
  const externo = cadeia.findLast(ip => !internos.check(ip, net.isIPv6(ip) ? "ipv6" : "ipv4"));
  if (!externo) return req.ip;
  if (!net.isIPv6(externo)) return externo;
  // No IPv6 cada casa recebe uma faixa /64 inteira: o limite é da faixa.
  const [inicio, fim = ""] = new URL(`http://[${externo}]`).hostname.slice(1, -1).split("::");
  const esquerda = inicio ? inicio.split(":") : [], direita = fim ? fim.split(":") : [];
  return [...esquerda, ...Array(8 - esquerda.length - direita.length).fill("0"), ...direita].slice(0, 4).join(":") + "::/64";
}

export function criarTentativas({ now = Date.now, fail }) {
  const mapa = new Map();
  return {
    // Reserve ANTES de qualquer await, inclusive bcrypt: assim duas chamadas
    // simultâneas não contornam o teto.
    reservar(chave, maximo) {
      for (const [k, v] of mapa) if (v.expiraEm <= now()) mapa.delete(k);
      let entrada = mapa.get(chave);
      if (!entrada) {
        if (mapa.size >= MAX_ENTRADAS) fail(503, "Acesso temporariamente indisponível. Tente novamente em alguns minutos.");
        entrada = { count: 0, expiraEm: now() + JANELA_MS };
        mapa.set(chave, entrada);
      }
      if (entrada.count >= maximo) fail(429, "Muitas tentativas. Aguarde 15 minutos e tente novamente.");
      entrada.count++;
      return entrada;
    },
    esquecer: chave => mapa.delete(chave),
  };
}
