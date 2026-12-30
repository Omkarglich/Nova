/* NOVA service worker: PWA shell + Web Push / local notification display.
 * Deliberately does NOT cache app files, so new deploys are never stale. */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Present so the app is installable as a PWA; network handles everything.
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'NOVA', body: event.data ? event.data.text() : 'You have a new notification.' };
  }
  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'NOVA';
  const options = {
    body: typeof payload.body === 'string' && payload.body ? payload.body : 'You have a new notification.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: typeof payload.tag === 'string' && payload.tag ? payload.tag : 'nova',
    data: { url: typeof payload.url === 'string' && payload.url ? payload.url : '/sanket' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/sanket';
  let targetUrl;
  try {
    const candidate = new URL(rawUrl, self.location.origin);
    // Never let a notification payload navigate the installed app off-origin.
    targetUrl =
      candidate.origin === self.location.origin
        ? candidate.href
        : new URL('/sanket', self.location.origin).href;
  } catch {
    targetUrl = new URL('/sanket', self.location.origin).href;
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          if ('navigate' in client) await client.navigate(targetUrl);
          if ('focus' in client) {
            await client.focus();
            return;
          }
        } catch {
          // Try the next window.
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
    })(),
  );
});
