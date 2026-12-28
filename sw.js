self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var fresh = req.mode === 'navigate'
    ? new Request(req.url, { cache: 'no-store', credentials: 'same-origin', redirect: 'follow' })
    : new Request(req, { cache: 'no-store' });

  event.respondWith(fetch(fresh));
});
