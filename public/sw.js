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

/* Push notifications. The server sends {title, body, href}; tapping opens that page. */
self.addEventListener("push", (e) => { let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {} e.waitUntil(self.registration.showNotification(d.title || "Kivora", { body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { href: d.href || "/notifications" }, tag: "kivora" })); });
self.addEventListener("notificationclick", (e) => { e.notification.close(); const href = (e.notification.data && e.notification.data.href) || "/notifications"; e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ("focus" in c) { c.navigate(href).catch(() => {}); return c.focus(); } } return self.clients.openWindow(href); })); });
