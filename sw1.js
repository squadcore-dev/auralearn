const CACHE_NAME = "auralearn-v32-cache-v17";
const FILES = ["./", "./index.html", "./style1.css", "./auralearn-prompt1.js", "./ui-translations1.js", "./app1.js", "./manifest1.json", "./AuraLearn-logo1.png", "./auralearn-logo-1801.png", "./auralearn-logo-1921.png", "./auralearn-logo-5121.png"];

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
        .filter((key) => key.startsWith("auralearn-v32-cache-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
      ))
    ])
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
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
