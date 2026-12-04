const cacheName = __ODO_CACHE_NAME__;
const assets = new Set(__ODO_ASSETS__);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map(path => new Request(path, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('odo-') && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      client.postMessage({ kind: 'odo-offline-ready' });
    }
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.match('/index.html', { cacheName }).then(response => response ?? fetch(event.request)));
  } else if (assets.has(url.pathname)) {
    event.respondWith(caches.match(url.pathname, { cacheName }).then(response => response ?? fetch(event.request)));
  }
});

self.addEventListener('push', event => {
  let message = {};
  try { message = event.data?.json() ?? {}; } catch { /* Show the fallback title. */ }
  const title = typeof message.title === 'string' ? message.title : 'Odo';
  event.waitUntil(self.registration.showNotification(title, {
    tag: typeof message.id === 'string' ? message.id : 'odo-service',
    body: typeof message.body === 'string' ? message.body : '',
    icon: '/icons/odo-192.png',
    badge: '/icons/odo-192.png',
    data: { route: '/#service' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const route = new URL('/#service', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length > 0) {
      await windows[0].navigate(route);
      await windows[0].focus();
    } else {
      await self.clients.openWindow(route);
    }
  })());
});
