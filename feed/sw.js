// 오프라인에서도 앱이 열리도록 화면 파일만 보관 (사진은 IndexedDB에 따로)
// 앱 파일을 고치거나 새 파일을 넣으면: FILES에 추가하고 VERSION 숫자를 올린다 → 폰이 새 버전을 받음
const VERSION = "pmfeed-v6";  // v5: 파일 나누기(리팩터링) / v4: 작업 중 형태 바꾸기 / v3: 기본 형태 / v2: 현장 목록
const FILES = [
  "./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png",
  "./css/app.css",
  "./js/util.js", "./js/formats.js", "./js/store.js", "./js/engine.js", "./js/format-magazine.js", "./js/editor.js", "./js/app.js",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 인터넷이 되면 새 파일, 안 되면 보관본
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});
