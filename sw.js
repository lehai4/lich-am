// Service worker: cho app chạy khi không có mạng.
// Mỗi lần sửa app, tăng VERSION để máy đã cài nhận bản mới.
const VERSION = "v4";
const CACHE = `lich-am-${VERSION}`;
const FILES = [
  "./",
  "./index.html",
  "./lunar.js",
  "./engine.js",
  "./cloud.js",
  "./firebase-config.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // Ưu tiên bản mới trên mạng, mất mạng thì dùng bản đã lưu
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "./index.html" : req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === "navigate" ? "./index.html" : req, { ignoreSearch: true }))
  );
});

// Thông báo đẩy từ máy chủ (FCM), nhận được kể cả khi app đang đóng.
// iOS yêu cầu mỗi lần nhận đẩy phải hiện thông báo, nên luôn showNotification.
self.addEventListener("push", (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { data: { body: e.data && e.data.text() } }; }
  const d = { ...(p.notification || {}), ...(p.data || {}) };
  e.waitUntil(self.registration.showNotification(d.title || "Lịch âm", {
    body: d.body || "",
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    tag: d.tag || "lich-am",
    data: { url: d.url || "./" },
  }));
});

// Bấm vào thông báo thì mở app
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.location.href).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const c = list.find((w) => w.url.startsWith(self.registration.scope));
      return c ? c.focus() : self.clients.openWindow(url);
    })
  );
});
