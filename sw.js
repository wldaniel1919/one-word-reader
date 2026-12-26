// Keeps the whole app on the device so it opens without a connection.
// Change VERSION whenever any file below changes.
const VERSION = 'reader-660d836874';
const FILES = [
  './',
  'slipstream/',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'lib/pdf.min.js',
  'lib/pdf.worker.min.js',
  'lib/jszip.min.js',
  'lib/atkinson-400.woff2',
  'lib/atkinson-700.woff2',
  'slipstream/app.js',
  'slipstream/engine.js',
  'slipstream/literata.woff2',
  'slipstream/instrument.woff2',
  'slipstream/manifest.webmanifest',
  'slipstream/icon-180.png',
  'slipstream/icon-192.png',
  'slipstream/icon-512.png'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('reader-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // the removed experimental page sends people back to the reader
  if (e.request.mode === 'navigate' && new URL(e.request.url).pathname.includes('/lab')) return e.respondWith(Response.redirect('./'));
  e.respondWith(caches.open(VERSION).then(c =>
    c.match(e.request.mode === 'navigate' ? (new URL(e.request.url).pathname.includes('/slipstream') ? 'slipstream/' : './') : e.request, {ignoreSearch: true})).then(hit => hit || fetch(e.request)));
});
