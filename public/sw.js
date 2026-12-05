/* Kivora service worker. Caches only static files and an offline page. It never caches pages, API calls, admin or sign-in, so nobody sees stale or someone else's data. */
const V = "kv-v1", STATIC = V + "-static", OFFLINE = "/offline";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png", "/brand/kivora-logo.png"]).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !k.startsWith(V)).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
const isStatic = (u) => u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/") || u.pathname.startsWith("/brand/") || u.pathname.startsWith("/images/");
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET") return; const u = new URL(r.url); if (u.origin !== location.origin) return;
  if (r.mode === "navigate") { e.respondWith(fetch(r).catch(() => caches.match(OFFLINE).then((x) => x || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })))); return; }
  if (isStatic(u)) { e.respondWith(caches.open(STATIC).then((c) => c.match(r).then((hit) => { const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; }))); }
});
