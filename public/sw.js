// Only immutable/public fallback resources. Never cache navigations or API responses.
const namePrefix = "zhixing-pocket-offline-";
const version = namePrefix + "1";
const files = [
  "/mobile/offline.html",
  "/mobile/offline.js",
  "/mobile/outbox.js",
  "/mobile/icon-180.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(namePrefix) && key !== version)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const r = event.request;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin || r.method !== "GET") return;
  if (r.mode === "navigate" && /^\/app(?:\/|$)/.test(url.pathname)) {
    event.respondWith(
      fetch(r).catch(() =>
        caches.open(version).then((c) => c.match("/mobile/offline.html")),
      ),
    );
  } else if (files.includes(url.pathname) && !url.search) {
    event.respondWith(
      caches.open(version).then(async (c) => (await c.match(r)) || fetch(r)),
    );
  }
});
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("知行 · 随身书房", {
      body: "留一点时间，回看自己的思考。",
      tag: "zhixing-review",
      icon: "/mobile/icon-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/app/growth"));
});
