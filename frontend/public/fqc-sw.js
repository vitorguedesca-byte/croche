const appUrl = new URL(self.registration.scope);
const portal = appUrl.pathname === "/portal";
const icon = `/pwa/${portal ? "alunas" : "equipe"}-192.png?v=2`;
// Símbolo da barra de status do Android: só a transparência conta, por isso é uma silhueta.
const badge = "/pwa/notificacao-96.png";

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate" || new URL(event.request.url).pathname.replace(/\/$/, "") !== appUrl.pathname) return;
  event.respondWith(fetch(event.request).catch(() => new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Fios que Curam</title><body style="font:1rem system-ui;color:#225646;background:#f4f7f2;padding:2rem"><h1>Sem conexão</h1><p>Conecte-se à internet para consultar os dados e continuar.</p><a href="${appUrl.pathname}">Tentar novamente</a></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});

self.addEventListener("push", event => {
  let message = {};
  try { message = event.data?.json() || {}; } catch {}
  const data = !portal && message.aba === "recebimentos" ? {
    aba: "recebimentos",
    competencia: /^\d{4}-(0[1-9]|1[0-2])$/.test(message.competencia) ? message.competencia : undefined,
  } : undefined;
  event.waitUntil(self.registration.showNotification(portal ? "Fios que Curam · Alunas" : "Fios que Curam · Equipe", {
    body: message.body || "Abra o app para consultar o aviso.",
    icon,
    badge,
    tag: message.tag || undefined,
    data,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const destino = !portal && event.notification.data?.aba === "recebimentos" ? event.notification.data : undefined;
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = clients.find(client => new URL(client.url).pathname.replace(/\/$/, "") === appUrl.pathname);
    if (existing) {
      existing.postMessage({ type: "fqc-refresh", ...destino });
      return existing.focus();
    }
    const url = new URL(appUrl);
    if (destino) url.hash = destino.competencia ? `recebimentos?competencia=${destino.competencia}` : "recebimentos";
    return self.clients.openWindow(url.href);
  })());
});
