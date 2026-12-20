const CACHE_NAME = "perangkat-guru-cache-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./firebase-config.js",
  "./script.js",
  "./manifest.webmanifest",
  "./assets/icon-192.svg",
  "./assets/icon-512.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.url.includes("firestore.googleapis.com") || event.request.url.includes("identitytoolkit")) return;
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
