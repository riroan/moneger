// 신호가 끊겨도 앱이 열리게 한다(전에는 브라우저의 흰 오류 화면이었고, 다시 연결돼도 그대로였다).
//
// - 화면(HTML): 늘 서버가 먼저. 답이 없거나 서버 오류거나 1초 넘게 늦을 때만 지난번에 받아 둔 틀을 쓴다. 틀에는 누구의 정보도 없다.
// - 코드·글꼴(/_next/static): 이름에 내용의 해시가 있어 바뀌지 않는다. 받아 둔 것을 쓴다.
// - 데이터(/api): 건드리지 않는다. 금액은 이 기기에 저장하지 않는다.

const PAGES = 'moneger-pages-v1';
const FILES = 'moneger-files-v1';
const PAGE_LIMIT = 30;
const FILE_LIMIT = 300;
// 신호가 좋으면 늘 서버가 먼저 온다(배포한 새 화면이 바로 보인다). 약할 때는 빈 화면으로 기다리지 않고, 새 틀은 뒤에서 받아 다음에 쓴다
const SLOW_MS = 1000;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name !== PAGES && name !== FILES).map((name) => caches.delete(name)));
      // 이 워커가 깨어나는 동안에도 화면 요청이 먼저 떠나게 한다
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

/** 넣은 순서대로 오래된 것부터 지운다 — 배포할 때마다 코드 파일 이름이 바뀌어 쌓인다 */
async function store(cacheName, request, response, limit) {
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

async function page(event) {
  const { request } = event;
  // 주소의 조건(?month=…)이 달라도 틀은 같다
  const key = new URL(request.url).pathname;
  const cached = await caches.open(PAGES).then((cache) => cache.match(key));

  const network = (async () => {
    const response = (await event.preloadResponse) || (await fetch(request));
    const isPage = (response.headers.get('content-type') || '').includes('text/html');
    if (response.ok && isPage && !response.redirected) {
      event.waitUntil(store(PAGES, key, response.clone(), PAGE_LIMIT).catch(() => {}));
    }
    return response;
  })();

  if (!cached) return network.catch(() => offlinePage());
  const slow = new Promise((resolve) => setTimeout(() => resolve(cached), SLOW_MS));
  event.waitUntil(network.catch(() => {}));
  // 배포하는 몇 초 동안 앞단 서버가 대신 답한 502도 오류 화면 대신 틀로
  return Promise.race([network.then((response) => (response.status >= 500 ? cached : response), () => cached), slow]);
}

async function file(event) {
  const { request } = event;
  const cached = await caches.match(request, { cacheName: FILES });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) event.waitUntil(store(FILES, request, response.clone(), FILE_LIMIT).catch(() => {}));
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(event));
  else if (url.pathname.startsWith('/_next/static/') || url.pathname === '/logo.svg') event.respondWith(file(event));
});

/** 한 번도 연 적 없는 화면을 끊긴 채로 열었을 때. 연결되면 스스로 다시 연다 */
function offlinePage() {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>연결 끊김 - Moneger</title><style>
:root{color-scheme:dark;--bg:#0a0a0f;--card:#1a1a24;--text:#f8fafc;--sub:#cbd5e1;--button:#12121a}
[data-theme=light]{color-scheme:light;--bg:#e2e8f0;--card:#fff;--text:#0f172a;--sub:#475569;--button:#e8eef4}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--text);font-family:system-ui,sans-serif;word-break:keep-all}
main{box-sizing:border-box;width:calc(100% - 2rem);max-width:24rem;padding:2rem 1.25rem;border-radius:20px;background:var(--card);text-align:center}
h1{margin:0;font-size:1.25rem}p{margin:.5rem 0 1.5rem;font-size:.875rem;color:var(--sub)}
button{width:100%;min-height:3rem;border:0;border-radius:12px;background:var(--button);color:var(--text);font:inherit;font-weight:500}
</style></head><body><script>try{if(localStorage.getItem('theme')==='light')document.documentElement.setAttribute('data-theme','light')}catch(e){}addEventListener('online',function(){location.reload()})</script><main><h1>인터넷 연결이 끊겼습니다</h1><p>연결되면 이 화면을 다시 엽니다</p><button onclick="location.reload()">다시 시도</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
