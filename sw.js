// Keeps the whole app on the device so it opens without a connection.
// Change VERSION whenever any file below changes.
const VERSION = 'reader-voice-v3-20261227';
const FILES = [
  './',
  'app.js',
  'engine.js',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'lib/pdf.min.js',
  'lib/pdf.worker.min.js',
  'lib/jszip.min.js',
  'lib/literata.woff2',
  'lib/instrument.woff2',
  'voice/voice.js',
  'voice/speakable.js',
  'voice/worker.js',
  'voice/ort.min.mjs',
  'voice/ort-wasm-simd-threaded.mjs',
  'voice/main.onnx',
  'voice/tok.json',
  'voice/decoder.json'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('reader-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // addresses of removed versions lead here
  if (e.request.mode === 'navigate' && /\/(lab|slipstream)(\/|$)/.test(new URL(e.request.url).pathname)) return e.respondWith(Response.redirect('./'));
  e.respondWith(caches.open(VERSION).then(c =>
    c.match(e.request.mode === 'navigate' ? './' : e.request, {ignoreSearch: true})).then(hit => hit || fetch(e.request)));
});
