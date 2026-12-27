/* MedKey service worker: notifications only. It caches nothing and does not touch
   page loads, so a deploy is never held back by an old copy of the site. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
    let d = {};
    try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
    e.waitUntil(self.registration.showNotification(d.title || 'MedKey', {
        body: d.body || '',
        icon: '/icon-192.png',
        badge: '/favicon-32x32.png',
        tag: d.tag || undefined,
        renotify: !!d.tag,
        dir: d.dir || 'auto',
        lang: d.lang || 'ar',
        data: { url: d.url || '/' },
    }));
});

self.addEventListener('notificationclick', e => {
    e.notification.close();
    const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins => {
        for (const w of wins) {
            if (w.url.startsWith(self.location.origin) && 'focus' in w) {
                return (w.navigate ? w.navigate(url) : Promise.resolve()).then(() => w.focus());
            }
        }
        return self.clients.openWindow(url);
    }));
});
