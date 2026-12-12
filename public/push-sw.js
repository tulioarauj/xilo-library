// Service worker só das notificações push (escopo /push/), separado do service worker do app (sw.js).
// Recebe a mensagem do Firebase Cloud Messaging (só dados: title, body, link, tag) e mostra a notificação.
// O toque abre o app no sino (?notif=1), ou foca o app se ele já estiver aberto.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (e) { msg = {}; }
  const d = msg.data || msg;
  event.waitUntil(self.registration.showNotification(d.title || 'Xilo Lib', {
    body: d.body || '',
    icon: '/icon-192.png',
    badge: '/favicon-32.png',
    tag: d.tag || undefined,
    data: { link: typeof d.link === 'string' && d.link.startsWith('/') ? d.link : '/?notif=1' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || '/?notif=1', self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin && 'focus' in c) { await c.focus(); return c.navigate ? c.navigate(url) : undefined; }
    }
    return self.clients.openWindow(url);
  })());
});
