const CACHE_NAME = "auralearn-v34-cache-v1";
const FILES = [
  "./",
  "./index.html",
  "./style1.css",
  "./auralearn-prompt1.js",
  "./auralearn-v34-engine.js",
  "./learning-profile1.js",
  "./ui-translations1.js",
  "./app1.js",
  "./manifest1.json",
  "./auralearn-app-icon-500.png",
  "./auralearn-app-icon-180.png",
  "./auralearn-app-icon-192.png",
  "./auralearn-app-icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("auralearn-v34-cache-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
    ])
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});