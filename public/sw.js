// Service worker APEX PURSUIT (Tahap 10, PWA).
// Menyimpan file aplikasi agar bisa dibuka lagi saat offline. Ini PWA, bukan APK.
// Permintaan WebSocket (multiplayer) tidak pernah disimpan.
const CACHE_PREFIX = 'apex-pursuit-';
const CACHE = 'apex-pursuit-v2';
const SHELL = ['./', './index.html', './download.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Hanya file dari situs yang sama. Permintaan lintas asal dibiarkan lewat tanpa disimpan.
  if (url.origin !== self.location.origin) return;
  // Jangan menyimpan file APK/unduhan besar ke cache offline.
  if (url.pathname.includes('/downloads/')) return;

  if (req.mode === 'navigate') {
    // Halaman: jaringan dulu, cadangan dari cache bila offline
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))),
    );
    return;
  }

  // Aset lain: tampilkan dari cache lalu perbarui di latar belakang
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
