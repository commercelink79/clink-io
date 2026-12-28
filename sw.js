/* 입고출고 관리 — service worker for PWA installability + automatic updates.
   Only same-origin static shell files are cached; Firestore / Firebase Auth
   requests (other origins, including firestore.googleapis.com and
   identitytoolkit.googleapis.com) are never intercepted or cached.
   v33: install·navigation 모두 { cache: "no-store" }로 서버 최신본을 받아
   홈 화면 추가(PWA)로 실행해도 새 버전이 바로 반영되게 한다.
   v34: 저장 실패 정직 처리(가짜 성공·위탁 고아 등록 차단) · CACHE v34.
   v35: 무료 한도 최대화 — 원장(stock_ledger)·이력(audit_logs) 지연 로딩 · IndexedDB 영속 캐시 ·
        창고 탭 전환 재구독 제거 · CACHE v35. */
const CACHE = "clink-io-shell-v35";
const SHELL = ["./", "./index.html", "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((u) =>
        fetch(u, { cache: "no-store" })
          .then((res) => { if (res && (res.ok || res.type === "opaque")) return c.put(u, res); })
          .catch(() => {})
      )))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

function isHtmlNavigation(req, url) {
  return req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Never touch cross-origin requests (Firebase SDK, Auth, Firestore, etc.)
  if (url.origin !== self.location.origin) return;

  // v33: HTML 문서/네비게이션은 HTTP 캐시를 건너뛰고 항상 서버 최신본을 받아 캐시를 갱신한다.
  if (isHtmlNavigation(req, url)) {
    event.respondWith(
      fetch(req.url, { cache: "no-store" })
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // 정적 아이콘 등 기타 same-origin GET — network-first (HTTP 캐시도 건너뛴다)
  event.respondWith(
    fetch(req, { cache: "no-store" })
      .then((res) => {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
  );
});
