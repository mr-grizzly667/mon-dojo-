// Mon Dojo : rappels et usage sans réseau. (Page hors ligne : version 3)
const PAGES = "pages-1", STATIQUE = "statique-1";
// En développement, les fichiers changent sans changer de nom : on ne garde rien.
const DEV = self.location.hostname.endsWith("localhost") && self.location.port === "3000";
const GARDEES = /^\/($|objectifs(\/[0-9a-f-]{36})?$|evolution$|seance\/[0-9a-f-]{36}$)/;
const FIXE = /^\/(_next\/static\/|icone-\d+\.png$)/;

self.addEventListener("install", (e) => { self.skipWaiting(); if (!DEV) e.waitUntil(caches.open(STATIQUE).then((c) => c.addAll(["/hors-ligne.html", "/icone-192.png"]))); });
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![PAGES, STATIQUE].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

async function limiter(nom, max) { const c = await caches.open(nom), l = await c.keys(); for (const k of l.slice(0, Math.max(0, l.length - max))) if (!k.url.endsWith("/hors-ligne.html")) await c.delete(k); }

/** Garde une page seulement si c'est la vraie : jamais la page de connexion ni une erreur. */
async function garderPage(url, r) {
  if (!r.ok || r.redirected || !r.headers.get("content-type")?.includes("text/html")) return;
  const c = await caches.open(PAGES);
  await c.delete(url.pathname); await c.put(url.pathname, r);
  await limiter(PAGES, 40);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (DEV || e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (FIXE.test(url.pathname)) {
    e.respondWith((async () => {
      const deja = await caches.match(url.pathname);
      if (deja) return deja;
      const r = await fetch(e.request);
      if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(STATIQUE).then((c) => c.put(url.pathname, copie)).then(() => limiter(STATIQUE, 200))); }
      return r;
    })());
  } else if (e.request.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(e.request);
        if (GARDEES.test(url.pathname) && !url.search) e.waitUntil(garderPage(url, r.clone()));
        return r;
      } catch { return (await caches.match(url.pathname, { cacheName: PAGES })) ?? (await caches.match("/hors-ligne.html")) ?? Response.error(); }
    })());
  }
});

self.addEventListener("message", (e) => {
  if (e.data?.type !== "garder" || DEV) return;
  e.waitUntil((async () => {
    for (const a of e.data.adresses.slice(0, 12)) {
      const url = new URL(a, self.location.origin);
      if (url.origin !== self.location.origin || !GARDEES.test(url.pathname)) continue;
      try {
        const r = await fetch(url.pathname, { credentials: "same-origin" });
        const texte = await r.clone().text();
        await garderPage(url, r);
        // Garde aussi les fichiers dont la page a besoin pour fonctionner.
        const c = await caches.open(STATIQUE);
        for (const f of new Set(texte.match(/\/_next\/static\/[^"'\\\s?)]+/g))) if (!(await c.match(f))) { const s = await fetch(f); if (s.ok) await c.put(f, s); }
      } catch {}
    }
  })());
});

self.addEventListener("push", (e) => {
  let n = { titre: "Mon Dojo", texte: "Ta mission du jour t'attend.", url: "/" };
  try { n = { ...n, ...e.data.json() }; } catch {}
  e.waitUntil(self.registration.showNotification(n.titre, { body: n.texte, icon: "/icone-192.png", badge: "/icone-192.png", tag: n.sujet ?? "rappel", renotify: true, lang: "fr", data: n.url }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => (l[0] ? l[0].focus().then((c) => c.navigate(url.href)) : self.clients.openWindow(url.href))));
});
