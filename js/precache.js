/* 离线缓存（平衡可控）
   三档模式：
     off      —— 不注册 SW、不动用缓存、无加载页。
     balanced —— 默认。进首页显示轻量"准备"加载页（仅校验/缓存核心代码与数据，约 <1MB，秒过），
                 立绘缩略图与卡片图在浏览时由 SW 运行时缓存，并在空闲时后台静默补齐（不弹进度、不抢带宽）。
     full     —— 进首页显示完整预缓存进度（核心+全部立绘，约 30MB）。
   账号存档在 localStorage，本模块完全不触碰。 */
(function () {
  'use strict';
  var CACHE = 'mk-cache-v2';
  var KEY = 'mkCacheMode';
  var MODES = ['off', 'balanced', 'full'];
  var CONCURRENCY = 8;

  function $(id) { return document.getElementById(id); }
  function getMode() {
    try { var m = localStorage.getItem(KEY); if (MODES.indexOf(m) !== -1) { return m; } } catch (e) {}
    return 'balanced';
  }
  function setMode(m) { try { localStorage.setItem(KEY, m); } catch (e) {} }

  function hideLayer(layer) {
    if (!layer) { return; }
    layer.classList.add('done');
    setTimeout(function () { layer.hidden = true; }, 520);
  }
  function showLayer(layer) {
    if (!layer) { return; }
    layer.hidden = false; layer.classList.remove('done');
  }
  function setProgress(bar, pct, tipEl, ratio, done, total) {
    var p = Math.round(ratio * 100);
    if (bar) { bar.style.width = p + '%'; }
    if (pct) { pct.textContent = p + '%'; }
    if (tipEl) { tipEl.textContent = '已准备 ' + done + ' / ' + total + ' 个资源'; }
  }
  function wiFiOk() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) { return true; }
    if (c.saveData) { return false; }
    if (c.type && c.type !== 'wifi' && c.type !== 'ethernet') { return false; }
    return true;
  }

  // 并发预缓存（固定大小 worker 池），onProgress(done/total, done, total)
  async function runPool(list, onEach, onProgress) {
    var i = 0, done = 0, total = list.length;
    async function worker() {
      while (i < list.length) {
        var idx = i++;
        try { await onEach(list[idx]); } catch (e) {}
        done++;
        if (onProgress) { onProgress(done / total, done, total); }
      }
    }
    var n = Math.min(CONCURRENCY, total || 1);
    var ws = [];
    for (var w = 0; w < n; w++) { ws.push(worker()); }
    await Promise.all(ws);
  }

  // 带全屏进度条的预缓存；autoHide=false 时跑完不自动隐藏（由调用方控制淡出时机）
  async function precacheProgress(list, label, autoHide) {
    var layer = $('precache'), bar = $('pcBar'), pct = $('pcPct'), tip = $('pcTip');
    if (!layer || !('caches' in window)) { return; }
    showLayer(layer);
    var skip = $('pcSkip'); if (skip) { skip.onclick = function () { hideLayer(layer); }; }
    if (tip) { tip.textContent = label || '正在准备离线资源'; }
    if (!list.length) { if (autoHide) { hideLayer(layer); } return; }

    var cache = await caches.open(CACHE);
    var done = 0, total = list.length;
    setProgress(bar, pct, tip, 0, 0, total);
    await runPool(list, async function (url) {
      try {
        var hit = await cache.match(url);
        if (!hit) {
          var res = await fetch(url, { cache: 'no-store' });
          if (res && res.status === 200 && res.type === 'basic') { await cache.put(url, res.clone()); }
        }
      } catch (e) {}
    }, function (r, d, t) { setProgress(bar, pct, tip, r, d, t); });

    try { localStorage.setItem('mkPreloaded', new Date().toISOString()); } catch (e) {}
    if (tip) { tip.textContent = '离线资源已就绪'; }
    setProgress(bar, pct, tip, 1, total, total);
    if (autoHide) { setTimeout(function () { hideLayer(layer); }, 600); }
  }

  // 后台静默补齐（不显示进度条），进大厅后立刻高并发缓存，让子页面尽快秒进
  function scheduleBackground(list) {
    if (!('caches' in window) || !list || !list.length) { return; }
    caches.open(CACHE).then(function (cache) {
      runPool(list, async function (url) {
        try {
          var hit = await cache.match(url);
          if (!hit) {
            var res = await fetch(url, { cache: 'no-store' });
            if (res && res.status === 200 && res.type === 'basic') { await cache.put(url, res.clone()); }
          }
        } catch (e) {}
      });
    });
  }

  async function loadList(which) {
    var m = await fetch('precache-manifest.json', { cache: 'no-store' });
    var manifest = await m.json();
    return (manifest[which] || []).slice();
  }
  async function registerSW() {
    if (!('serviceWorker' in navigator)) { return; }
    try { await navigator.serviceWorker.register('sw.js'); } catch (e) {}
  }
  async function unregisterSW() {
    if (!('serviceWorker' in navigator)) { return; }
    try {
      var regs = await navigator.serviceWorker.getRegistrations();
      for (var i = 0; i < regs.length; i++) { await regs[i].unregister(); }
    } catch (e) {}
  }

  // 平衡模式：轻量加载页（核心代码/数据，秒过）+ 后台静默补齐缩略图
  async function bootBalanced() {
    var layer = $('precache');
    if (!layer) { scheduleBackground(await loadList('thumbs')); return; }
    var t0 = Date.now();
    var ess = await loadList('essential');
    await precacheProgress(ess, '正在准备离线资源', false);
    var wait = Math.max(0, 600 - (Date.now() - t0));   // 加载页至少展示 600ms，作为进场仪式
    setTimeout(function () { hideLayer(layer); }, wait);
    scheduleBackground(await loadList('thumbs'));
  }

  async function applyMode(mode) {
    if (mode === 'off') {
      await unregisterSW();
      var layer = $('precache'); if (layer) { layer.hidden = true; layer.classList.add('done'); }
      return;
    }
    await registerSW();
    if (mode === 'full' && wiFiOk()) {
      var all = (await loadList('essential')).concat(await loadList('thumbs')).concat(await loadList('full'));
      await precacheProgress(all, '正在缓存全部图片（约 30MB）', true);
    } else {
      await bootBalanced();
    }
  }
  async function precacheAll() {
    await registerSW();
    var all = (await loadList('essential')).concat(await loadList('thumbs')).concat(await loadList('full'));
    await precacheProgress(all, '正在缓存全部图片（约 30MB）', true);
  }

  window.MKCache = {
    MODES: MODES,
    mode: getMode,
    setMode: async function (m) {
      if (MODES.indexOf(m) === -1) { return; }
      setMode(m); await applyMode(m);
    },
    precacheAll: precacheAll
  };

  // 启动：每次进首页都显示加载页并预缓存（满足"离线加载进度页 + 各页面秒进"）。
  // 若之前被关成 off（无缓存、无加载页），自动切回「平衡」以恢复秒进与加载进度。
  var initial = getMode();
  if (initial === 'off') { initial = 'balanced'; setMode('balanced'); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { applyMode(initial); });
  } else {
    applyMode(initial);
  }
})();
