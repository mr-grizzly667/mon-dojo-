// Mon Dojo : reçoit les rappels.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let n = { titre: "Mon Dojo", texte: "Ta mission du jour t'attend.", url: "/" };
  try { n = { ...n, ...e.data.json() }; } catch {}
  e.waitUntil(self.registration.showNotification(n.titre, { body: n.texte, icon: "/icone-192.png", badge: "/icone-192.png", tag: "rappel", renotify: true, lang: "fr", data: n.url }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((l) => (l[0] ? l[0].focus().then((c) => c.navigate(url.href)) : self.clients.openWindow(url.href))));
});
