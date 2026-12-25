const CACHE_NAME = "auralearn-v34-cache-v30";
const FILES = [
  "./",
  "./index.html",
  "./style1.css",
  "./auralearn-prompt1.js",
  "./auralearn-v34-engine.js",
  "./learning-profile1.js",
  "./ui-translations1.js",
  "./firebase-config.js",
  "./firebase.js",
  "./auth/auth-bootstrap.js",
  "./auth/auth-service.js",
  "./auth/sign-in-flow.mjs",
  "./auth/recovery-flow.mjs",
  "./auth/initial-save-policy.mjs",
  "./auth/data-service.js",
  "./auth/versioned-write.mjs",
  "./auth/stable-json.mjs",
  "./auth/versioned-document-write.mjs",
  "./auth/realtime-buffer.mjs",
  "./auth/realtime-events.mjs",
  "./auth/realtime-listeners.mjs",
  "./auth/realtime-state.mjs",
  "./auth/conflict-merge.mjs",
  "./auth/conflict-draft.mjs",
  "./session-message-deletion.mjs",
  "./gemini-interactions.mjs",
  "./assessment-utils.mjs",
  "./app1.js",
  "./manifest1.json",
  "./auralearn-app-icon-500.png",
  "./auralearn-app-icon-180.png",
  "./auralearn-app-icon-192.png",
  "./auralearn-app-icon-512.png",
  "./assets/robots/robot-thinking.png",
  "./assets/robots/robot-celebrate.png",
  "./assets/robots/robot-guide.png",
  "./assets/robots/robot-progress.png"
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

function withPopupCompatibleOpenerPolicy(response) {
  if (!response || !response.ok || response.type === "opaque") return response;
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  const isDocumentNavigation = event.request.mode === "navigate";

  event.respondWith(
    fetch(event.request, requestUrl.pathname.includes("/auth/")
      ? { cache: "no-store" }
      : undefined)
      .then((response) => {
        if (response && response.ok) {
          if (!requestUrl.pathname.includes("/auth/")) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
        }
        return isDocumentNavigation ? withPopupCompatibleOpenerPolicy(response) : response;
      })
      .catch(async () => {
        if (requestUrl.pathname.includes("/auth/")) {
          return new Response("Authentication script unavailable.", {
            status: 503,
            statusText: "Authentication unavailable",
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        }
        const response = await caches.match(event.request);
        return isDocumentNavigation ? withPopupCompatibleOpenerPolicy(response) : response;
      })
  );
});