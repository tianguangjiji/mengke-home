/* 萌可之家 Service Worker
   职责：离线缓存 + 运行时 stale-while-revalidate
   账号存档全部在 localStorage / IndexedDB，本 SW 只缓存静态资源与静态游戏数据，
   绝不触碰任何含用户状态的请求。缓存版本升级只需改 CACHE 常量。 */
const CACHE = 'mk-cache-v3';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.map(function (k) {
      if (k !== CACHE) { return caches.delete(k); }
      return null;
    }));
    await self.clients.claim();
  })());
});

function isStatic(url) {
  if (url.origin !== self.location.origin) { return false; }
  var p = url.pathname.toLowerCase();
  return /\.(png|jpe?g|gif|webp|svg|js|css|json|webmanifest|woff2?|mp3|wav|ogg)$/.test(p);
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) { return; }

  var accept = req.headers.get('accept') || '';
  var isHtml = accept.indexOf('text/html') !== -1;

  // 页面：cache-first + 后台静默更新（stale-while-revalidate）
  // 命中即秒回（离线也能进），后台 fetch 刷新缓存，下次导航拿到最新版。
  // 这样各页面“秒进”，同时部署新版本后下一次进入自动变新。
  if (isHtml) {
    e.respondWith((async function () {
      var c = await caches.open(CACHE);
      var cached = await c.match(req);
      if (cached) {
        fetch(req).then(function (r) {
          if (r && r.status === 200 && r.type === 'basic') { c.put(req, r.clone()); }
        }).catch(function () {});
        return cached;
      }
      try {
        var net = await fetch(req);
        if (net && net.status === 200 && net.type === 'basic') { c.put(req, net.clone()); }
        return net;
      } catch (err) {
        return cached || new Response('离线状态且此页面尚未缓存', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    })());
    return;
  }

  // 静态游戏数据：stale-while-revalidate（秒回 + 后台更新）
  if (/\/data\/[\w-]+\.json$/.test(url.pathname)) {
    e.respondWith((async function () {
      var c = await caches.open(CACHE);
      var cached = await c.match(req);
      if (cached) {
        fetch(req).then(function (r) {
          if (r && r.status === 200) { c.put(req, r.clone()); }
        }).catch(function () {});
        return cached;
      }
      try {
        var net = await fetch(req);
        if (net && net.status === 200) { c.put(req, net.clone()); }
        return net;
      } catch (err) {
        return cached || new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  if (!isStatic(url)) { return; }

  // 其余静态资源：stale-while-revalidate（首次浏览即自动进缓存，越用越离线）
  e.respondWith((async function () {
    var c = await caches.open(CACHE);
    var cached = await c.match(req);
    if (cached) {
      fetch(req).then(function (r) {
        if (r && r.status === 200 && r.type === 'basic') { c.put(req, r.clone()); }
      }).catch(function () {});
      return cached;
    }
    try {
      var net = await fetch(req);
      if (net && net.status === 200) { c.put(req, net.clone()); }
      return net;
    } catch (err) {
      return cached || Response.error();
    }
  })());
});
