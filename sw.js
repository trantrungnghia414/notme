// Đổi số phiên bản mỗi lần sửa file shell để máy người dùng lấy bản mới
const CACHE = "noteme-v2";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/app.js",
  "./js/db.js",
  "./js/auth.js",
  "./js/firebase.js",
  "./js/firebase-config.js",
  "./js/util.js",
  "./js/data.js",
  "./js/stats.js",
  "./js/notify.js",
  "./manifest.json",
  "./icon.svg?v=1",
];
const FONT = ["fonts.googleapis.com", "fonts.gstatic.com"];
const ok = (u) =>
  (u.origin === location.origin && !u.pathname.startsWith("/__/")) ||
  (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) ||
  FONT.includes(u.hostname);
const fresh = (q, u) =>
  u.origin === location.origin && q.mode !== "navigate" ? new Request(q, { cache: "no-cache" }) : q;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) => fetch(u, { cache: "no-cache" }).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => {})))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener("fetch", (e) => {
  const q = e.request;
  const u = new URL(q.url);
  if (q.method !== "GET" || !ok(u)) return;
  e.respondWith(
    fetch(fresh(q, u))
      .then((r) => {
        if (r.ok || r.type === "opaque") {
          const c = r.clone();
          caches.open(CACHE).then((h) => h.put(q, c));
        }
        return r;
      })
      .catch(() => caches.match(q).then((m) => m || (q.mode === "navigate" ? caches.match("./index.html") : Response.error()))),
  );
});
