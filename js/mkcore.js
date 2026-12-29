/* ---------------------------------------------------------------
   MK 共享核心：星光货币 / 每日任务 / 进度统计 / 收藏读写
   所有页面共用一份，localStorage 为唯一数据源
   keys: mkCollection 收藏 | mkStars 星光 | mkDaily 每日任务 | mkStats 局数统计
--------------------------------------------------------------- */
(function () {
  'use strict';

  var K = {
    col: 'mkCollection',
    caught: 'mkCaughtAt',
    stars: 'mkStars',
    daily: 'mkDaily',
    stats: 'mkStats'
  };

  /* ---------------- 存档层：游戏进度按“存档”命名空间隔离 ----------------
     localStorage.mkSaves       = { "果果": { "mkCollection":"[...]", ... }, ... }
     localStorage.mkCurrentSave  = 当前存档名（默认“果果”）
     所有游戏数据都落在当前存档下，切换/加载存档即可整体恢复，互不串档。 */
  var SAVE_KEY = 'mkSaves', CUR_KEY = 'mkCurrentSave', DEFAULT_SAVE = '果果';
  function isArr(v) { return Object.prototype.toString.call(v) === '[object Array]'; }
  function currentSaveName() {
    var n = null;
    try { n = localStorage.getItem(CUR_KEY); } catch (e) {}
    if (!n) { n = DEFAULT_SAVE; try { localStorage.setItem(CUR_KEY, n); } catch (e) {} }
    return n;
  }
  function loadSaves() {
    try { var s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); return (s && typeof s === 'object' && !isArr(s)) ? s : {}; }
    catch (e) { return {}; }
  }
  var _saves = loadSaves(), memCache = {}, memTime = 0;
  function persistSaves() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(_saves)); } catch (e) {} }
  function slot() { var n = currentSaveName(); if (!_saves[n]) { _saves[n] = {}; persistSaves(); } return _saves[n]; }

  // 首次启动把旧版全局游戏数据并入默认存档“果果”，避免进度丢失
  (function migrateLegacy() {
    try {
      if (localStorage.getItem('mkSaveV1') === '1') { return; }
      var dest = _saves[DEFAULT_SAVE] || (_saves[DEFAULT_SAVE] = {});
      var keys = ['mkCollection', 'mkCaughtAt', 'mkStars', 'mkDaily', 'mkStats', 'mkFeed', 'mkMemBest', 'mkPhotos'];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (Object.prototype.hasOwnProperty.call(dest, k)) { continue; }
        var v = localStorage.getItem(k);
        if (v !== null) { dest[k] = v; }
      }
      persistSaves();
      localStorage.setItem('mkSaveV1', '1');
    } catch (e) {}
  })();

  /* ---------------- 基础读写（落到当前存档命名空间） ---------------- */
  function read(key, def) {
    try {
      var s = slot();
      if (!Object.prototype.hasOwnProperty.call(s, key)) { return def; }
      return JSON.parse(s[key]);
    } catch (e) { return def; }
  }

  /* 极短期读缓存：同一次渲染里重复读同一份数据只解析一次 JSON。
     任何写操作立即清空，保证刚改完的数据不会被旧值盖住。 */
  function readCached(key, def) {
    var now = Date.now();
    if (now - memTime > 100) { memCache = {}; memTime = now; }
    if (!Object.prototype.hasOwnProperty.call(memCache, key)) {
      memCache[key] = read(key, def);
    }
    return memCache[key];
  }

  function write(key, val) {
    memCache = {};
    memTime = 0;
    try { var s = slot(); s[key] = JSON.stringify(val); persistSaves(); } catch (e) {}
  }

  /* ---------------- 一次性存档迁移（v4 不连续编号 → v5 连续编号） ---------------- */
  var ID_MAP = {'mk047':'mk046','mk048':'mk047','mk049':'mk048','mk050':'mk049','mk051':'mk050','mk052':'mk051','mk053':'mk052','mk054':'mk053','mk055':'mk054','mk056':'mk055','mk057':'mk056','mk058':'mk057','mk059':'mk058','mk060':'mk059','mk061':'mk060','mk062':'mk061','mk063':'mk062','mk064':'mk063','mk065':'mk064','mk066':'mk065','mk067':'mk066','mk068':'mk067','mk069':'mk068','mk070':'mk069','mk071':'mk070','mk072':'mk071','mk073':'mk072','mk074':'mk073','mk075':'mk074','mk076':'mk075','mk077':'mk076','mk078':'mk077','mk079':'mk078','mk080':'mk079','mk081':'mk080','mk082':'mk081','mk083':'mk082','mk084':'mk083','mk109':'mk084','mk091':'mk085','mk104':'mk086','mk110':'mk087','mk093':'mk088','mk094':'mk089','mk095':'mk090','mk098':'mk091','mk111':'mk092','mk112':'mk093','mk101':'mk094','mk089':'mk095','mk092':'mk096','mk099':'mk097','mk100':'mk098','mk102':'mk099','mk103':'mk100','mk105':'mk101','mk106':'mk102','mk107':'mk103','mk108':'mk104','mk114':'mk105','mk115':'mk106','mk116':'mk107','mk117':'mk108','mk118':'mk109','mk119':'mk110','mk120':'mk111','mk121':'mk112','mk122':'mk113','mk123':'mk114','mk124':'mk115','mk125':'mk116','mk126':'mk117','mk127':'mk118','mk128':'mk119','mk129':'mk120','mk130':'mk121','mk131':'mk122','mk132':'mk123','mk133':'mk124'};

  function migrateIds() {
    try {
      if (localStorage.getItem('mkIdMapV5') === '1') { return; }

      var c = read(K.col, []);
      if (isArr(c)) {
        var nc = [];
        for (var i = 0; i < c.length; i++) {
          var id = ID_MAP[c[i]] || c[i];
          if (nc.indexOf(id) === -1) { nc.push(id); }
        }
        write(K.col, nc);
      }

      var f = read('mkFeed', {});
      if (f && typeof f === 'object' && !isArr(f)) {
        var nf = {};
        for (var k in f) {
          if (!f.hasOwnProperty(k)) { continue; }
          var nk = ID_MAP[k] || k;
          nf[nk] = (nf[nk] || 0) + f[k];
        }
        write('mkFeed', nf);
      }

      var ct = read(K.caught, {});
      if (ct && typeof ct === 'object' && !isArr(ct)) {
        var nct = {};
        for (var ck in ct) {
          if (!ct.hasOwnProperty(ck)) { continue; }
          var cid = ID_MAP[ck] || ck;
          if (!nct[cid] || ct[ck] < nct[cid]) { nct[cid] = ct[ck]; }
        }
        write(K.caught, nct);
      }

      localStorage.setItem('mkIdMapV5', '1');
    } catch (e) { }
  }

  migrateIds();

  /* ---------------- 收藏 ---------------- */
  function collection() {
    var a = readCached(K.col, []);
    return isArr(a) ? a : [];
  }

  function has(id) { return collection().indexOf(id) !== -1; }

  /* 捕捉时间：id → 毫秒时间戳。老存档没有时间戳时由图鉴按收集顺序兜底 */
  function caughtMap() {
    var m = read(K.caught, {});
    return (m && typeof m === 'object' && !isArr(m)) ? m : {};
  }

  function markCaught(id) {
    if (!id) { return; }
    var m = caughtMap();
    if (m[id]) { return; }          // 只记第一次，重复捕捉不刷新时间
    m[id] = Date.now();
    write(K.caught, m);
  }

  function caughtAt(id) { return caughtMap()[id] || 0; }

  function add(id) {
    if (!id) { return false; }
    var c = collection();
    if (c.indexOf(id) !== -1) { return false; }
    c.push(id);
    write(K.col, c);
    markCaught(id);
    return true;
  }

  /* ---------------- 星光 ---------------- */
  function stars() {
    var n = read(K.stars, 0);
    return (typeof n === 'number' && isFinite(n)) ? n : 0;
  }

  function setStars(n) {
    n = Math.max(0, Math.round(n));
    write(K.stars, n);
    syncStars();
    return n;
  }

  function addStars(n) {
    n = Math.round(n || 0);
    if (!n) { return stars(); }
    var v = setStars(stars() + n);
    floatStar(n);
    progress('star30', n);   // 「累计星光」任务靠这里累计
    return v;
  }

  function spend(n) {
    n = Math.round(n || 0);
    if (n <= 0 || stars() < n) { return false; }
    setStars(stars() - n);
    return true;
  }

  function syncStars() {
    var els = document.querySelectorAll('[data-stars]');
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = String(stars());
    }
  }

  /* ---------------- 局数统计（驱动难度曲线） ---------------- */
  function stats() {
    var s = read(K.stats, {});
    return (s && typeof s === 'object' && !isArr(s)) ? s : {};
  }

  function bump(game) {
    if (!game) { return; }
    var s = stats();
    s[game] = (s[game] || 0) + 1;
    write(K.stats, s);
  }

  function plays(game) {
    var s = stats();
    return s[game] || 0;
  }

  // 统一难度档：0 起步 / 1 进阶 / 2 挑战（面向 6 岁，封顶不给挫败感）
  function tier(game) {
    var n = plays(game);
    return n < 3 ? 0 : (n < 8 ? 1 : 2);
  }

  // 记忆配对：3 → 4 → 5 对
  function pairs() {
    var n = plays('memory');
    return n < 3 ? 3 : (n < 6 ? 4 : 5);
  }

  // 颜色分篮：5 → 6 → 8 轮
  function rounds() {
    var n = plays('sort');
    return n < 3 ? 5 : (n < 6 ? 6 : 8);
  }

  // 寻找萌可：抓到 6 只后，默认不再勾选简单模式
  function findEasyDefault() {
    return collection().length < 6;
  }

  /* ---------------- 每日任务 ---------------- */
  var TASKS = [
    { id: 'find1', need: 1, reward: 15, text: '找到 1 只萌可', link: 'find.html' },
    { id: 'find3', need: 3, reward: 20, text: '找到 3 只萌可', link: 'find.html' },
    { id: 'find5', need: 5, reward: 25, text: '找到 5 只萌可', link: 'find.html' },
    { id: 'feed5', need: 5, reward: 12, text: '喂萌可 5 次', link: 'feed.html' },
    { id: 'feedFull', need: 2, reward: 14, text: '喂饱 2 只萌可', link: 'feed.html' },
    { id: 'memory1', need: 1, reward: 12, text: '完成 1 局记忆配对', link: 'memory.html' },
    { id: 'memory3', need: 3, reward: 20, text: '完成 3 局记忆配对', link: 'memory.html' },
    { id: 'sort1', need: 1, reward: 12, text: '完成 1 局颜色分篮', link: 'sort.html' },
    { id: 'sort3', need: 3, reward: 20, text: '完成 3 局颜色分篮', link: 'sort.html' },
    { id: 'photo1', need: 1, reward: 10, text: '拍 1 张萌可合影', link: 'photo.html' },
    { id: 'photo3', need: 3, reward: 15, text: '拍 3 张萌可合影', link: 'photo.html' },
    { id: 'star30', need: 30, reward: 10, text: '累计获得 30 星光', link: 'index.html' }
  ];

  var BONUS = 20;   // 三个都完成再给 20

  function byId(id) {
    for (var i = 0; i < TASKS.length; i++) {
      if (TASKS[i].id === id) { return TASKS[i]; }
    }
    return null;
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  function pickQuests() {
    var day = Math.floor(Date.now() / 86400000);
    var pool = TASKS.slice();
    var seed = day;
    for (var i = pool.length - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      var j = seed % (i + 1);
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return [pool[0].id, pool[1].id];
  }

  function daily() {
    var s = read(K.daily, null);
    var today = todayKey();

    if (!s || typeof s !== 'object' || s.d !== today || !isArr(s.ids) || s.ids.length !== 2) {
      s = { d: today, ids: pickQuests(), p: {}, done: {}, bonus: 0 };
      write(K.daily, s);
    }
    if (!s.p) { s.p = {}; }
    if (!s.done) { s.done = {}; }
    return s;
  }

  function dailyTasks() {
    var s = daily();
    var out = [];
    for (var i = 0; i < s.ids.length; i++) {
      var t = byId(s.ids[i]);
      if (!t) { continue; }
      out.push({
        id: t.id,
        text: t.text,
        link: t.link,
        need: t.need,
        reward: t.reward,
        have: Math.min(s.p[t.id] || 0, t.need),
        done: !!s.done[t.id]
      });
    }
    return out;
  }

  function dailyAllDone() {
    var list = dailyTasks();
    for (var i = 0; i < list.length; i++) {
      if (!list[i].done) { return false; }
    }
    return list.length > 0;
  }

  // 推进任务进度；只在当日任务列表里存在时计数
  function progress(id, amount) {
    var s = daily();
    if (s.ids.indexOf(id) === -1 || s.done[id]) { return; }

    var t = byId(id);
    if (!t) { return; }

    s.p[id] = (s.p[id] || 0) + (amount || 1);

    if (s.p[id] >= t.need) {
      s.done[id] = 1;
      write(K.daily, s);
      addStars(t.reward);
      note('任务完成 · ' + t.text, '额外 +' + t.reward + ' 星光');
      reward('task', t.reward);
      checkBonus();
      return;
    }
    write(K.daily, s);
  }

  function checkBonus() {
    var s = daily();
    if (s.bonus) { return; }
    if (!dailyAllDone()) { return; }
    s.bonus = 1;
    write(K.daily, s);
    addStars(BONUS);
    note('今日任务全部完成', '再奖励 +' + BONUS + ' 星光');
    reward('star', BONUS);
  }

  /* ---------------- 浮层反馈（自带样式，不依赖页面） ---------------- */
  var styleDone = false;

  function ensureStyle() {
    if (styleDone || !document.head) { return; }
    styleDone = true;
    var css = document.createElement('style');
    css.textContent =
      'html,body{overscroll-behavior:none}' +
      'body{-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}' +
      '.mk-stack{position:fixed;right:14px;bottom:calc(env(safe-area-inset-bottom, 0px) + 86px);z-index:99;' +
      'display:flex;flex-direction:column;align-items:flex-end;gap:7px;pointer-events:none}' +
      '.mk-chip{display:inline-flex;align-items:center;gap:5px;padding:6px 12px;border-radius:99px;' +
      'font:600 12.5px/1 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;' +
      'color:#0b1020;background:linear-gradient(135deg,#ffe9a8,#ffd166);' +
      'box-shadow:0 8px 20px rgba(0,0,0,.35);animation:mkIn .3s cubic-bezier(.2,1.3,.4,1) both}' +
      '.mk-chip.sys{color:#eae7ff;background:linear-gradient(135deg,rgba(157,134,255,.92),rgba(111,242,255,.78));' +
      'display:block;text-align:right}' +
      '.mk-chip.sys b{display:block;font-size:12.5px}' +
      '.mk-chip.sys span{display:block;font-size:11px;opacity:.85;margin-top:3px;font-weight:500}' +
      '.mk-chip.out{animation:mkOut .4s ease forwards}' +
      '@keyframes mkIn{from{opacity:0;transform:translateY(-8px) scale(.92)}to{opacity:1;transform:none}}' +
      '@keyframes mkOut{to{opacity:0;transform:translateY(-10px) scale(.94)}}' +

      /* ---------- 大奖励：图标 + 圆环 + 火花，不依赖文字 ---------- */
      '#mkReward{position:fixed;inset:0;z-index:130;pointer-events:none;display:grid;place-items:center}' +
      '.mk-rw{position:relative;width:240px;height:240px;display:grid;place-items:center;' +
      'animation:rwIn .42s cubic-bezier(.2,1.6,.4,1) both}' +
      '.mk-rw .rw-ring{position:absolute;width:150px;height:150px;border-radius:50%;' +
      'border:7px solid rgba(255,255,255,.82);animation:rwRing .85s ease-out both}' +
      '.mk-rw .rw-icon{width:132px;height:132px;filter:drop-shadow(0 0 24px currentColor) drop-shadow(0 12px 30px rgba(0,0,0,.55));' +
      'animation:rwPop .75s cubic-bezier(.2,1.6,.4,1) both}' +
      '.mk-rw .rw-icon svg{width:100%;height:100%;display:block}' +
      '.mk-rw .rw-num{position:absolute;bottom:6px;font:800 26px/1 -apple-system,"PingFang SC",sans-serif;' +
      'color:#fff;text-shadow:0 3px 10px rgba(0,0,0,.65);animation:rwIn .4s .15s both}' +
      '.mk-rw .rw-sp{position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-4px 0 0 -4px;' +
      'border-radius:50%;background:#ffe9a8;animation:rwSpark .75s ease-out both}' +
      '@keyframes rwIn{from{opacity:0;transform:scale(.72)}to{opacity:1;transform:scale(1)}}' +
      '@keyframes rwPop{0%{opacity:0;transform:scale(.18) rotate(-28deg)}' +
      '55%{opacity:1;transform:scale(1.16) rotate(7deg)}100%{transform:scale(1) rotate(0)}}' +
      '@keyframes rwRing{0%{opacity:.95;transform:scale(.35);border-width:9px}' +
      '100%{opacity:0;transform:scale(1.75);border-width:1px}}' +
      '@keyframes rwSpark{0%{opacity:1;transform:rotate(var(--a)) translateY(-6px) scale(1)}' +
      '100%{opacity:0;transform:rotate(var(--a)) translateY(-82px) scale(.15)}}';
    document.head.appendChild(css);
  }

  function stack() {
    ensureStyle();
    var el = document.getElementById('mkStack');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mkStack';
      el.className = 'mk-stack';
      document.body.appendChild(el);
    }
    return el;
  }

  function killLater(el, ms) {
    setTimeout(function () {
      el.className = el.className + ' out';
      setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 420);
    }, ms);
  }

  var lastStarEl = null;
  var lastStarT = 0;
  var lastStarN = 0;

  // 短时间内多次加星合并成一个飘字，避免连点刷屏
  function floatStar(n) {
    if (n < 0) { return; }
    try {
      var now = Date.now();

      if (lastStarEl && lastStarEl.parentNode && (now - lastStarT) < 1200) {
        lastStarN += n;
        lastStarT = now;
        lastStarEl.innerHTML = '<span>★</span><span>+' + lastStarN + '</span>';
        return;
      }

      var el = document.createElement('div');
      el.className = 'mk-chip';
      el.innerHTML = '<span>★</span><span>+' + n + '</span>';
      stack().appendChild(el);
      killLater(el, 1400);
      lastStarEl = el;
      lastStarT = now;
      lastStarN = n;
    } catch (e) { }
  }

  function note(title, sub) {
    try {
      var el = document.createElement('div');
      el.className = 'mk-chip sys';
      el.innerHTML = '<b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : '');
      stack().appendChild(el);
      killLater(el, 2400);
    } catch (e) { }
  }

  /* ---------------- 大奖励动画：图标 + 圆环 + 火花 ----------------
     面向不识字的小朋友：只给图形和数字，不给句子。
     type: star / heart / unlock / friend / collect / full / task */
  var RW = {
    star: {
      c: '#ffd166',
      s: '<svg viewBox="0 0 64 64"><path d="M32 4l8.6 17.8 19.4 2.8-14 13.8 3.4 19.6L32 48.6 14.6 58l3.4-19.6-14-13.8 19.4-2.8z" fill="currentColor"/></svg>'
    },
    heart: {
      c: '#ff8fb8',
      s: '<svg viewBox="0 0 64 64"><path d="M32 56S6 38 6 22a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 16-26 34-26 34z" fill="currentColor"/></svg>'
    },
    unlock: {
      c: '#8fd7ff',
      s: '<svg viewBox="0 0 64 64"><path d="M20 30V20a12 12 0 0 1 23-5" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><rect x="12" y="28" width="40" height="30" rx="9" fill="currentColor"/><circle cx="32" cy="43" r="4.2" fill="#0b1020"/></svg>'
    },
    friend: {
      c: '#ffd166',
      s: '<svg viewBox="0 0 64 64"><path d="M32 56S6 38 6 22a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 16-26 34-26 34z" fill="currentColor"/><path d="M46 5l2.5 5.2 5.7.8-4.1 4 .9 5.7-5-2.7-5 2.7.9-5.7-4.1-4 5.7-.8z" fill="#fff"/></svg>'
    },
    collect: {
      c: '#9be9ff',
      s: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="25" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 19v26M19 32h26" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>'
    },
    full: {
      c: '#ffb56b',
      s: '<svg viewBox="0 0 64 64"><path d="M8 30h48a24 24 0 0 1-48 0z" fill="currentColor"/><path d="M22 22c0-5 4-8 8-8" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M26 40l5 5 9-11" fill="none" stroke="#0b1020" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    },
    task: {
      c: '#8ff0c9',
      s: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="currentColor"/><path d="M20 33l9 9 16-18" fill="none" stroke="#0b1020" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    }
  };

  var rwBusy = 0;
  var rwTimer = 0;

  /* 兜底清扫：移除所有超时节点，防止后台切回来定时器被冻结后残留 */
  function sweepRewards() {
    var host = document.getElementById('mkReward');
    if (!host) { return; }
    var now = Date.now();
    for (var i = host.children.length - 1; i >= 0; i--) {
      var el = host.children[i];
      var t = parseInt(el.getAttribute('data-ts') || '0', 10);
      if (!t || now - t > 1800) { host.removeChild(el); }
    }
  }

  function showReward(type, n) {
    try {
      ensureStyle();
      var host = document.getElementById('mkReward');
      if (!host) {
        host = document.createElement('div');
        host.id = 'mkReward';
        document.body.appendChild(host);
      }

      // 同一时刻只保留一个奖励，先清掉旧的（含残留）
      sweepRewards();
      host.innerHTML = '';

      var cfg = RW[type] || RW.star;
      var sp = '';
      for (var i = 0; i < 10; i++) {
        sp += '<i class="rw-sp" style="--a:' + (i * 36) + 'deg;animation-delay:' + (i * 14) + 'ms"></i>';
      }

      var el = document.createElement('div');
      el.className = 'mk-rw';
      el.setAttribute('data-ts', String(Date.now()));
      el.innerHTML =
        '<div class="rw-ring"></div>' +
        '<div class="rw-icon" style="color:' + cfg.c + '">' + cfg.s + '</div>' +
        (n ? '<div class="rw-num">+' + n + '</div>' : '') +
        sp;
      host.appendChild(el);

      var dead = false;
      function kill() {
        if (dead) { return; }
        dead = true;
        if (el.parentNode) { el.parentNode.removeChild(el); }
      }
      setTimeout(kill, 1500);
      setTimeout(sweepRewards, 2200);   // 第二道保险
    } catch (e) { sweepRewards(); }
  }

  /* 最多排 1 个；堆积过多直接丢弃，避免动画排队好几秒 */
  function reward(type, n) {
    var now = Date.now();
    sweepRewards();

    var wait = Math.max(0, rwBusy - now);
    if (wait > 950) { return; }

    rwBusy = now + wait + 850;
    if (rwTimer) { clearTimeout(rwTimer); rwTimer = 0; }

    if (wait) {
      rwTimer = setTimeout(function () { rwTimer = 0; showReward(type, n); }, wait);
    } else {
      showReward(type, n);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { sweepRewards(); }
  });
  window.addEventListener('pageshow', sweepRewards);

  /* ---------------- 亲密度（每只 0~5 心，每天最多 +1） ---------------- */
  var K_BOND = 'mkBond';
  var K_CALL = 'mkBondCall';
  var MAX_BOND = 5;

  function bonds() {
    var o = readCached(K_BOND, {});
    return (o && typeof o === 'object' && !isArr(o)) ? o : {};
  }

  function bond(id) {
    if (!id) { return { h: 0, fed: 0, shot: 0, day: '' }; }
    var b = bonds()[id];
    if (!b) { return { h: 0, fed: 0, shot: 0, day: '' }; }
    return {
      h: b.h || 0,
      fed: b.fed || 0,
      shot: b.shot || 0,
      day: b.day || ''
    };
  }

  function bondHearts(id) { return bond(id).h; }

  // 每天每只最多 +1 心；返回本次实际增加的心数
  function addBond(id, n) {
    if (!id) { return 0; }

    var all = bonds();
    var b = all[id] || { h: 0, fed: 0, shot: 0, day: '' };
    var today = todayKey();

    if (b.day === today) { return 0; }          // 今天已经加过了
    if ((b.h || 0) >= MAX_BOND) { return 0; }

    var gain = Math.min(n || 1, MAX_BOND - (b.h || 0));
    if (gain <= 0) { return 0; }

    b.h = (b.h || 0) + gain;
    b.day = today;
    all[id] = b;
    write(K_BOND, all);

    note('亲密度 +' + gain, '它更信任你了（' + b.h + ' / ' + MAX_BOND + '）');
    return gain;
  }

  // 只累计次数，不涨心（喂食次数 / 合影次数）
  function touchBond(id, field) {
    if (!id || !field) { return 0; }
    var all = bonds();
    var b = all[id] || { h: 0, fed: 0, shot: 0, day: '' };
    b[field] = (b[field] || 0) + 1;
    all[id] = b;
    write(K_BOND, all);
    return b[field];
  }

  function bondMax() {
    var all = bonds();
    var m = 0;
    for (var k in all) {
      if (all.hasOwnProperty(k) && (all[k].h || 0) > m) { m = all[k].h || 0; }
    }
    return m;
  }

  /* 每天一次的「呼唤」：需要至少一只 5 心萌可 */
  function callReady() {
    if (bondMax() < MAX_BOND) { return false; }
    var meta = read(K_CALL, {});
    return !meta || meta.day !== todayKey();
  }

  function useCall() {
    if (!callReady()) { return false; }
    write(K_CALL, { day: todayKey() });
    return true;
  }

  /* ---------------- 每日喂养额度（每只每天 5 次） ---------------- */
  var K_FEEDDAY = 'mkFeedDay';
  var FEED_MAX = 5;

  function feedDay(id) {
    if (!id) { return 0; }
    var o = readCached(K_FEEDDAY, {});
    var rec = o[id];
    if (!rec || rec.d !== todayKey()) { return 0; }
    return Math.min(rec.n || 0, FEED_MAX);
  }

  // 吃一口；吃饱后当天不再增加
  function feedTake(id) {
    if (!id) { return { ok: false, n: 0, full: false }; }

    var n = feedDay(id);
    if (n >= FEED_MAX) { return { ok: false, n: n, full: true }; }

    var o = read(K_FEEDDAY, {});   // 写路径不共用缓存引用
    var today = todayKey();
    var rec = o[id];

    if (!rec || rec.d !== today) { rec = { d: today, n: 0 }; }
    rec.n = Math.min(FEED_MAX, (rec.n || 0) + 1);
    o[id] = rec;
    write(K_FEEDDAY, o);

    return { ok: true, n: rec.n, full: rec.n >= FEED_MAX };
  }

  /* ---------------- 装扮：配饰 + 背景 ---------------- */
  var K_LOOK = 'mkLook';

  var SLOTS = [
    { key: 'bg', need: 0, name: '背景' },
    { key: 'hat', need: 1, name: '头饰' },
    { key: 'glass', need: 2, name: '眼镜' },
    { key: 'scarf', need: 3, name: '围巾' }
  ];

  var ITEMS = {
    /* 头饰：6 款 */
    hat: [
      '',
      // 1 小皇冠
      '<svg viewBox="0 0 100 58"><defs>' +
        '<linearGradient id="mkHatA" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#fff6c9"/><stop offset=".55" stop-color="#ffd15c"/><stop offset="1" stop-color="#f0a91f"/>' +
        '</linearGradient></defs>' +
        '<path d="M12 46 L19 14 L35 33 L50 7 L65 33 L81 14 L88 46 Z" fill="url(#mkHatA)" stroke="#d98f16" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<rect x="10" y="44" width="80" height="10" rx="5" fill="#ffe9a3" stroke="#d98f16" stroke-width="2.2"/>' +
        '<circle cx="50" cy="19" r="4.6" fill="#ff6fa8" stroke="#fff" stroke-width="1.6"/>' +
        '<circle cx="27" cy="30" r="3.4" fill="#8ce9ff" stroke="#fff" stroke-width="1.4"/>' +
        '<circle cx="73" cy="30" r="3.4" fill="#8ce9ff" stroke="#fff" stroke-width="1.4"/>' +
        '<path d="M28 39 L36 43" stroke="#fffbe0" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>' +
      '</svg>',
      // 2 花环
      '<svg viewBox="0 0 100 58">' +
        '<path d="M10 46 Q50 8 90 46" fill="none" stroke="#7bd88f" stroke-width="4.5" stroke-linecap="round"/>' +
        '<g fill="#ff9bc8"><circle cx="20" cy="35" r="7.5"/><circle cx="33" cy="22" r="7.5"/><circle cx="47" cy="15" r="8"/><circle cx="61" cy="19" r="7.5"/><circle cx="75" cy="30" r="7.5"/></g>' +
        '<g fill="#fff3a8"><circle cx="20" cy="35" r="3.2"/><circle cx="33" cy="22" r="3.2"/><circle cx="47" cy="15" r="3.4"/><circle cx="61" cy="19" r="3.2"/><circle cx="75" cy="30" r="3.2"/></g>' +
        '<g fill="#c3a9ff"><circle cx="28" cy="44" r="5"/><circle cx="86" cy="42" r="5"/></g>' +
        '<g fill="#9be8ff"><circle cx="13" cy="45" r="4"/><circle cx="66" cy="40" r="3.4"/></g>' +
      '</svg>',
      // 3 星星发卡
      '<svg viewBox="0 0 100 58">' +
        '<path d="M16 44 Q50 28 84 44" fill="none" stroke="#ffd76e" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M50 5 l5.6 12.4 13.4 1.7 -10 9.7 2.7 13.4L50 35.4 38.3 42.2l2.7-13.4-10-9.7 13.4-1.7z" fill="#ffe38a" stroke="#f0a91f" stroke-width="2.2" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="22" r="3.2" fill="#fff"/>' +
        '<path d="M76 10 l1.6 3.6 3.8 .5 -2.8 2.7 .7 3.8 -3.3-1.9 -3.3 1.9 .7-3.8 -2.8-2.7 3.8-.5z" fill="#fff6c9"/>' +
      '</svg>',
      // 4 兔耳朵
      '<svg viewBox="0 0 100 58">' +
        '<ellipse cx="34" cy="23" rx="11" ry="19" fill="#fff2f8" stroke="#e9b8d2" stroke-width="2.4" transform="rotate(-12 34 23)"/>' +
        '<ellipse cx="34" cy="23" rx="5" ry="12" fill="#ffc2dc" transform="rotate(-12 34 23)"/>' +
        '<ellipse cx="66" cy="23" rx="11" ry="19" fill="#fff2f8" stroke="#e9b8d2" stroke-width="2.4" transform="rotate(12 66 23)"/>' +
        '<ellipse cx="66" cy="23" rx="5" ry="12" fill="#ffc2dc" transform="rotate(12 66 23)"/>' +
        '<rect x="26" y="42" width="48" height="9" rx="4.5" fill="#ffd6e8" stroke="#e9b8d2" stroke-width="2"/>' +
      '</svg>',
      // 5 猫耳朵
      '<svg viewBox="0 0 100 58">' +
        '<path d="M24 44 L30 12 L52 32 Z" fill="#ffe0b8" stroke="#e0b077" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M76 44 L70 12 L48 32 Z" fill="#ffe0b8" stroke="#e0b077" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M31 38 L34 22 L45 33 Z" fill="#ffc2dc"/>' +
        '<path d="M69 38 L66 22 L55 33 Z" fill="#ffc2dc"/>' +
        '<rect x="22" y="40" width="56" height="9" rx="4.5" fill="#ffefd6" stroke="#e0b077" stroke-width="2"/>' +
      '</svg>',
      // 6 草莓帽
      '<svg viewBox="0 0 100 58">' +
        '<path d="M50 47c-16 0-26-10-26-20 0-8 12-13 26-13s26 5 26 13c0 10-10 20-26 20z" fill="#ff6f91" stroke="#d94a70" stroke-width="2.4"/>' +
        '<g fill="#ffe9a3"><circle cx="40" cy="26" r="2.2"/><circle cx="56" cy="24" r="2.2"/><circle cx="48" cy="35" r="2.2"/><circle cx="62" cy="33" r="1.8"/></g>' +
        '<path d="M50 14c-6-7-15-4-15 2 6 0 11 1 15 3 4-2 9-3 15-3 0-6-9-9-15-2z" fill="#6fd08c" stroke="#4aa96a" stroke-width="2"/>' +
      '</svg>'
    ],
    /* 眼镜：5 款 */
    glass: [
      '',
      // 1 圆框
      '<svg viewBox="0 0 100 42"><defs>' +
        '<linearGradient id="mkGlassA" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#ffffff" stop-opacity=".92"/><stop offset="1" stop-color="#9be8ff" stop-opacity=".55"/>' +
        '</linearGradient></defs>' +
        '<circle cx="28" cy="21" r="16" fill="url(#mkGlassA)" stroke="#5b3f6e" stroke-width="3.6"/>' +
        '<circle cx="72" cy="21" r="16" fill="url(#mkGlassA)" stroke="#5b3f6e" stroke-width="3.6"/>' +
        '<path d="M44 21h12" stroke="#5b3f6e" stroke-width="3.6" stroke-linecap="round"/>' +
        '<path d="M20 15l6-5" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".95"/>' +
        '<path d="M64 15l6-5" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".95"/>' +
      '</svg>',
      // 2 心形镜
      '<svg viewBox="0 0 100 42"><defs>' +
        '<linearGradient id="mkGlassB" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#ffd6e8"/><stop offset="1" stop-color="#ff8fb8"/>' +
        '</linearGradient></defs>' +
        '<path d="M8 15a9 9 0 0 1 15-5 9 9 0 0 1 15 5c0 8-15 15-15 15S8 23 8 15z" fill="url(#mkGlassB)" stroke="#e05e93" stroke-width="2.6"/>' +
        '<path d="M62 15a9 9 0 0 1 15-5 9 9 0 0 1 15 5c0 8-15 15-15 15S62 23 62 15z" fill="url(#mkGlassB)" stroke="#e05e93" stroke-width="2.6"/>' +
        '<path d="M38 12h24" stroke="#e05e93" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="15" cy="12" r="2.6" fill="#fff" opacity=".9"/>' +
        '<circle cx="69" cy="12" r="2.6" fill="#fff" opacity=".9"/>' +
      '</svg>',
      // 3 星星镜
      '<svg viewBox="0 0 100 42">' +
        '<path d="M27 8 l3.6 8 8.6 1 -6.4 6.2 1.7 8.6L27 27.8 18.5 31.8l1.7-8.6L13.8 17l8.6-1z" fill="#ffe38a" stroke="#e0a92f" stroke-width="2"/>' +
        '<path d="M73 8 l3.6 8 8.6 1 -6.4 6.2 1.7 8.6L73 27.8 64.5 31.8l1.7-8.6L59.8 17l8.6-1z" fill="#ffe38a" stroke="#e0a92f" stroke-width="2"/>' +
        '<path d="M40 18h20" stroke="#e0a92f" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="24" cy="15" r="1.8" fill="#fff"/><circle cx="70" cy="15" r="1.8" fill="#fff"/>' +
      '</svg>',
      // 4 太阳镜
      '<svg viewBox="0 0 100 42">' +
        '<rect x="6" y="10" width="36" height="22" rx="11" fill="#5b3f6e" opacity=".93"/>' +
        '<rect x="58" y="10" width="36" height="22" rx="11" fill="#5b3f6e" opacity=".93"/>' +
        '<path d="M44 19h14" stroke="#5b3f6e" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M12 16h10" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/>' +
        '<path d="M64 16h10" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/>' +
      '</svg>',
      // 5 单片镜
      '<svg viewBox="0 0 100 42">' +
        '<circle cx="34" cy="20" r="16" fill="rgba(200,240,255,.55)" stroke="#c3a9ff" stroke-width="3.4"/>' +
        '<path d="M50 22 Q66 34 82 26" fill="none" stroke="#c3a9ff" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 4"/>' +
        '<path d="M22 14l7-5" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>' +
      '</svg>'
    ],
    /* 颈饰：5 款 */
    scarf: [
      '',
      // 1 蝴蝶结
      '<svg viewBox="0 0 100 46">' +
        '<path d="M50 23 28 10c-7 5-7 21 0 26z" fill="#ff8fb8" stroke="#e05e93" stroke-width="2"/>' +
        '<path d="M50 23 72 10c7 5 7 21 0 26z" fill="#ff8fb8" stroke="#e05e93" stroke-width="2"/>' +
        '<path d="M44 30 36 44h13z" fill="#ff9bc8" stroke="#e05e93" stroke-width="1.6"/>' +
        '<path d="M56 30 64 44H51z" fill="#ff9bc8" stroke="#e05e93" stroke-width="1.6"/>' +
        '<circle cx="50" cy="23" r="7.5" fill="#ff5f96" stroke="#fff" stroke-width="2"/>' +
      '</svg>',
      // 2 围巾
      '<svg viewBox="0 0 100 46">' +
        '<rect x="8" y="8" width="84" height="15" rx="7.5" fill="#8ce9ff" stroke="#4fc4e0" stroke-width="2"/>' +
        '<rect x="12" y="11" width="76" height="6" rx="3" fill="#d7f7ff" opacity=".85"/>' +
        '<path d="M62 22 l10 19H52 z" fill="#6fd6f0" stroke="#4fc4e0" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M64 24 l7 14h-5z" fill="#d7f7ff" opacity=".7"/>' +
      '</svg>',
      // 3 领结
      '<svg viewBox="0 0 100 46">' +
        '<path d="M46 23 22 12c-6 4-6 18 0 22z" fill="#c3a9ff" stroke="#9a7de0" stroke-width="2"/>' +
        '<path d="M54 23 78 12c6 4 6 18 0 22z" fill="#c3a9ff" stroke="#9a7de0" stroke-width="2"/>' +
        '<circle cx="50" cy="23" r="6.5" fill="#b095f5" stroke="#fff" stroke-width="2"/>' +
      '</svg>',
      // 4 珍珠项链
      '<svg viewBox="0 0 100 46">' +
        '<path d="M18 14 Q50 40 82 14" fill="none" stroke="#dcd0e8" stroke-width="2"/>' +
        '<g fill="#fff"><circle cx="24" cy="20" r="4"/><circle cx="34" cy="27" r="4.2"/><circle cx="44" cy="32" r="4.4"/><circle cx="56" cy="32" r="4.4"/><circle cx="66" cy="27" r="4.2"/><circle cx="76" cy="20" r="4"/></g>' +
        '<g fill="#ffd6ec" opacity=".9"><circle cx="24" cy="20" r="1.6"/><circle cx="44" cy="32" r="1.8"/><circle cx="66" cy="27" r="1.7"/></g>' +
      '</svg>',
      // 5 小斗篷
      '<svg viewBox="0 0 100 46">' +
        '<path d="M50 8 16 42h68z" fill="#ffb3d1" opacity=".92" stroke="#e77aa6" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M50 8 34 42" stroke="#ffe0ee" stroke-width="2" opacity=".85"/>' +
        '<path d="M50 8 66 42" stroke="#ffe0ee" stroke-width="2" opacity=".85"/>' +
        '<circle cx="50" cy="11" r="4" fill="#fff0f8" stroke="#e77aa6" stroke-width="1.8"/>' +
      '</svg>'
    ]
  };

  var BG_NAME = ['无', '星光', '彩虹', '月夜', '泡泡', '樱花', '糖果'];

  function look(id) {
    var o = read(K_LOOK, {});
    var l = (id && o[id]) || {};
    return {
      hat: l.hat || 0,
      glass: l.glass || 0,
      scarf: l.scarf || 0,
      bg: l.bg || 0
    };
  }

  function setLook(id, slot, val) {
    if (!id) { return; }
    var o = read(K_LOOK, {});
    var l = o[id] || {};
    l[slot] = val;
    o[id] = l;
    write(K_LOOK, o);
  }

  function decoStyle() {
    if (document.getElementById('mkDecoStyle')) { return; }
    var css = document.createElement('style');
    css.id = 'mkDecoStyle';
    css.textContent =
      '.mk-deco{position:absolute;inset:0;pointer-events:none;z-index:3;overflow:visible}' +
      '#deco,#petDeco,#dDeco{position:absolute;inset:0;pointer-events:none;z-index:3}' +
      '.mk-deco > *{position:absolute;line-height:0}' +
      '.mk-deco .hat{left:50%;top:-3%;width:40%;transform:translateX(-50%)}' +
      '.mk-deco .glass{left:50%;top:27%;width:36%;transform:translateX(-50%)}' +
      '.mk-deco .scarf{left:50%;top:57%;width:46%;transform:translateX(-50%)}' +
      '.mk-deco svg{width:100%;height:auto;display:block;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))}' +
      '.mkbg-1{background:radial-gradient(circle at 50% 42%,rgba(160,200,255,.35),rgba(10,12,30,.95) 70%)!important}' +
      '.mkbg-2{background:linear-gradient(160deg,rgba(255,155,200,.45),rgba(255,209,102,.35) 40%,rgba(111,242,255,.45))!important}' +
      '.mkbg-3{background:radial-gradient(circle at 72% 22%,#fdf6c9 0%,transparent 18%),linear-gradient(180deg,#1a2140,#0a0d20)!important}' +
      '.mkbg-4{background:radial-gradient(circle at 30% 28%,rgba(180,235,255,.55),transparent 46%),radial-gradient(circle at 72% 62%,rgba(200,220,255,.42),transparent 42%),linear-gradient(180deg,#1b2a4a,#0b1224)!important}' +
      '.mkbg-5{background:radial-gradient(circle at 24% 24%,rgba(255,190,215,.55),transparent 45%),radial-gradient(circle at 76% 58%,rgba(255,215,235,.45),transparent 46%),linear-gradient(180deg,#4a2440,#24101f)!important}' +
      '.mkbg-6{background:repeating-linear-gradient(45deg,rgba(255,200,230,.16) 0 12px,rgba(200,240,255,.16) 12px 24px),linear-gradient(180deg,#3a2350,#1d1030)!important}';
    document.head.appendChild(css);
  }

  // 在立绘上方绘制配饰；背景画到它的父容器
  function paintDeco(el, id) {
    if (!el) { return; }
    decoStyle();

    el.classList.add('mk-deco');
    var l = look(id);
    var html = '';

    if (l.hat && ITEMS.hat[l.hat]) { html += '<div class="hat">' + ITEMS.hat[l.hat] + '</div>'; }
    if (l.glass && ITEMS.glass[l.glass]) { html += '<div class="glass">' + ITEMS.glass[l.glass] + '</div>'; }
    if (l.scarf && ITEMS.scarf[l.scarf]) { html += '<div class="scarf">' + ITEMS.scarf[l.scarf] + '</div>'; }
    el.innerHTML = html;

    var host = el.parentNode;
    if (host) {
      host.classList.remove('mkbg-1', 'mkbg-2', 'mkbg-3');
      if (l.bg) { host.classList.add('mkbg-' + l.bg); }
    }
  }

  /* ---------------- 配饰价格与拥有状态 ---------------- */
  var K_ITEMS = 'mkItems';
  var K_STAGE = 'mkStage';

  var ITEM_PRICE = {
    hat: [0, 60, 110, 160, 90, 130, 200],
    glass: [0, 55, 95, 80, 110, 130],
    scarf: [0, 60, 85, 100, 145, 120],
    bg: [0, 45, 90, 135, 70, 110, 160]
  };
  function itemKey(slot, idx) { return slot + '_' + idx; }

  function itemPrice(slot, idx) {
    var arr = ITEM_PRICE[slot];
    return (arr && arr[idx]) || 0;
  }

  function hasItem(slot, idx) {
    if (!idx) { return true; }             // 0 = 不戴，永远有
    var o = read(K_ITEMS, {});
    return o[itemKey(slot, idx)] === 1;
  }

  // 买一件配饰；返回 ok / 星光不足
  function buyItem(slot, idx) {
    if (hasItem(slot, idx)) { return { ok: true, owned: true }; }
    var cost = itemPrice(slot, idx);
    if (cost <= 0) {
      var free = read(K_ITEMS, {});
      free[itemKey(slot, idx)] = 1;
      write(K_ITEMS, free);
      return { ok: true, owned: true };
    }
    if (!spend(cost)) { return { ok: false, owned: false, cost: cost }; }

    var o = read(K_ITEMS, {});
    o[itemKey(slot, idx)] = 1;
    write(K_ITEMS, o);
    return { ok: true, owned: true, cost: cost };
  }

  /* ---------------- 场景（房间背景） ---------------- */
  var STAGES = [
    { id: 'starry', name: '星空夜', cost: 0, need: 0, desc: '默认的房间，夜里会发光' },
    { id: 'sakura', name: '樱花庭院', cost: 0, need: 5, desc: '收集 5 只萌可后解锁' },
    { id: 'sweet', name: '甜点屋', cost: 420, need: 0, desc: '满屋子奶油味' },
    { id: 'undersea', name: '海底世界', cost: 620, need: 0, desc: '水波纹会慢慢晃' },
    { id: 'gala', name: '星光舞台', cost: 950, need: 60, desc: '集齐 60 只才能登台' }
  ];

  function stageState() {
    var s = read(K_STAGE, null);
    if (!s || typeof s !== 'object') { s = { owned: ['starry'], cur: 'starry' }; }
    if (!isArr(s.owned)) { s.owned = ['starry']; }
    if (!s.cur) { s.cur = 'starry'; }
    return s;
  }

  function stageOwned(id) {
    var s = stageState();
    return s.owned.indexOf(id) !== -1;
  }

  function stageCur() { return stageState().cur; }

  function useStage(id) {
    var s = stageState();
    if (s.owned.indexOf(id) === -1) { return false; }
    s.cur = id;
    write(K_STAGE, s);
    return true;
  }

  function buyStage(id) {
    var st = null;
    for (var i = 0; i < STAGES.length; i++) { if (STAGES[i].id === id) { st = STAGES[i]; } }
    if (!st) { return { ok: false, msg: '没有这个场景' }; }

    var s = stageState();
    if (s.owned.indexOf(id) !== -1) { useStage(id); return { ok: true, owned: true }; }

    if (st.need && collection().length < st.need) {
      return { ok: false, msg: '要收集 ' + st.need + ' 只萌可才行' };
    }
    if (st.cost > 0 && !spend(st.cost)) {
      return { ok: false, msg: '星光不够，还差 ' + (st.cost - stars()) };
    }

    s.owned.push(id);
    s.cur = id;
    write(K_STAGE, s);
    return { ok: true, owned: true, cost: st.cost };
  }

  function stageCss() {
    var id = stageCur();
    return 'mkstage-' + id;
  }

  function stageStyle() {
    if (document.getElementById('mkStageStyle')) { return; }
    var css = document.createElement('style');
    css.id = 'mkStageStyle';
    css.textContent =
      '.mkstage-starry{background:radial-gradient(60% 45% at 50% 82%,rgba(157,134,255,.24),transparent 70%),linear-gradient(180deg,rgba(38,31,78,.9),rgba(12,10,30,.94))!important}' +
      '.mkstage-sakura{background:radial-gradient(60% 50% at 50% 88%,rgba(255,155,200,.3),transparent 72%),linear-gradient(180deg,rgba(88,44,78,.9),rgba(28,14,34,.94))!important}' +
      '.mkstage-sweet{background:radial-gradient(65% 50% at 50% 86%,rgba(255,209,102,.28),transparent 72%),linear-gradient(180deg,rgba(86,54,40,.9),rgba(34,22,18,.94))!important}' +
      '.mkstage-undersea{background:radial-gradient(65% 55% at 50% 84%,rgba(111,242,255,.26),transparent 72%),linear-gradient(180deg,rgba(14,62,84,.9),rgba(6,22,36,.95))!important}' +
      '.mkstage-gala{background:radial-gradient(60% 48% at 50% 80%,rgba(255,209,102,.3),transparent 70%),radial-gradient(90% 60% at 50% 0%,rgba(157,134,255,.35),transparent 65%),linear-gradient(180deg,rgba(52,34,96,.92),rgba(16,10,36,.95))!important}';
    document.head.appendChild(css);
  }

  /* ---------------- 今日访客 ---------------- */
  function visitorClaimed() { return !!daily().vclaim; }

  // 完成今日两件委托后领取：30 星光 + 该访客亲密度 +1
  function visitorClaim(charId) {
    var d = daily();
    if (d.vclaim) { return false; }
    if (!dailyAllDone()) { return false; }

    d.vclaim = 1;
    write(K.daily, d);

    addStars(30);
    if (charId) { addBond(charId, 1); }
    note('访客很开心', '留下 30 星光，亲密度 +1');
    return true;
  }

  /* ---------------- 儿童向提示面板：图形 + 大按钮 ---------------- */
  function helpStyle() {
    if (document.getElementById('mkHelpStyle')) { return; }
    var css = document.createElement('style');
    css.id = 'mkHelpStyle';
    css.textContent =
      '.mk-help{position:fixed;inset:0;z-index:120;display:flex;align-items:flex-end;justify-content:center;' +
        'padding:18px 18px calc(env(safe-area-inset-bottom, 0px) + 18px);background:rgba(30,12,44,.6);' +
        'opacity:0;transition:opacity .22s}' +
      '.mk-help.show{opacity:1}' +
      '.mk-help-card{width:100%;max-width:360px;padding:22px 20px 16px;border-radius:30px;text-align:center;' +
        'background:linear-gradient(180deg,#fff7fc,#ffe3f3);color:#5b2b5e;' +
        'box-shadow:0 24px 60px rgba(0,0,0,.45);transform:translateY(26px) scale(.94);' +
        'transition:transform .34s cubic-bezier(.34,1.56,.64,1)}' +
      '.mk-help.show .mk-help-card{transform:none}' +
      '.mk-help-big{display:flex;align-items:center;justify-content:center;gap:4px;margin-bottom:6px}' +
      '.mk-help-star{font-size:46px;line-height:1;color:#f7b928;text-shadow:0 3px 0 #d99416}' +
      '.mk-help-num{font-size:40px;font-weight:800;color:#e8558f;line-height:1}' +
      '.mk-help-heart{font-size:28px;color:#ff7aa8;letter-spacing:2px}' +
      '.mk-help-ico{display:flex;justify-content:center;margin-bottom:4px}' +
      '.mk-help-t{font-size:20px;font-weight:800;margin-bottom:6px}' +
      '.mk-help-s{font-size:13.5px;color:#8b6b92;line-height:1.65;margin-bottom:16px}' +
      '.mk-help-btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:58px;' +
        'border-radius:22px;text-decoration:none;font-size:17px;font-weight:800;color:#4a2350;' +
        'background:linear-gradient(135deg,#ffd0e6,#c3a9ff);box-shadow:0 6px 0 rgba(150,95,170,.38)}' +
      '.mk-help-btn:active{transform:translateY(3px);box-shadow:0 3px 0 rgba(150,95,170,.38)}' +
      '.mk-help-btn svg{width:26px;height:26px;stroke:#4a2350;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '.mk-help-close{width:100%;margin-top:10px;min-height:50px;border:0;border-radius:18px;cursor:pointer;' +
        'font-family:inherit;font-size:15px;font-weight:700;color:#8b6b92;background:rgba(150,95,170,.12)}';
    document.head.appendChild(css);
  }

  function helpPanel(opt) {
    helpStyle();

    var old = document.getElementById('mkHelp');
    if (old && old.parentNode) { old.parentNode.removeChild(old); }

    var el = document.createElement('div');
    el.id = 'mkHelp';
    el.className = 'mk-help';

    var ico = opt.ico ? ('<div class="mk-help-ico">' + opt.ico + '</div>') : '';

    if (!opt.ico && opt.type === 'stars') {
      ico = '<div class="mk-help-big"><span class="mk-help-star">★</span>' +
            '<span class="mk-help-num">' + (opt.need || 0) + '</span></div>';
    } else if (!opt.ico && opt.type === 'hearts') {
      var hs = '';
      for (var i = 0; i < (opt.need || 0); i++) { hs += '♥'; }
      ico = '<div class="mk-help-big"><span class="mk-help-heart">' + hs + '</span></div>';
    } else if (!opt.ico && opt.type === 'food') {
      ico = '<div class="mk-help-ico">' +
        '<svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#e8558f" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M4 14h16a8 8 0 0 1-16 0z"/><path d="M9 6c0 1.2 1 1.8 1 3M14 6c0 1.2 1 1.8 1 3"/></svg>' +
        '</div>';
    }

    var btnHtml = opt.href
      ? '<a class="mk-help-btn" href="' + opt.href + '">' +
          '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r="1.1"/><circle cx="18.4" cy="13.4" r="1.1"/></svg>' +
          (opt.label || '去赚星光') + '</a>'
      : '';

    el.innerHTML = '<div class="mk-help-card">' + ico +
      '<div class="mk-help-t">' + (opt.title || '') + '</div>' +
      '<div class="mk-help-s">' + (opt.sub || '') + '</div>' +
      btnHtml +
      '<button class="mk-help-close">知道啦</button>' +
      '</div>';

    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });

    function close() {
      el.classList.remove('show');
      setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 280);
    }

    el.querySelector('.mk-help-close').addEventListener('click', close);
    el.addEventListener('click', function (e) { if (e.target === el) { close(); } });
    return el;
  }

  /* ---------------- 换一只萌可（选人面板） ---------------- */
  function pickStyle() {
    if (document.getElementById('mkPickStyle')) { return; }
    var css = document.createElement('style');
    css.id = 'mkPickStyle';
    css.textContent =
      '.mk-pick{position:fixed;inset:0;z-index:130;display:flex;align-items:flex-end;justify-content:center;' +
        'padding:18px 18px calc(env(safe-area-inset-bottom, 0px) + 18px);background:rgba(30,12,44,.6);' +
        'opacity:0;transition:opacity .22s}' +
      '.mk-pick.show{opacity:1}' +
      '.mk-pick-card{width:100%;max-width:420px;max-height:74vh;overflow-y:auto;padding:18px 16px 14px;' +
        'border-radius:30px;background:linear-gradient(180deg,#fff7fc,#ffe3f3);color:#5b2b5e;' +
        'box-shadow:0 24px 60px rgba(0,0,0,.45);transform:translateY(26px);' +
        'transition:transform .34s cubic-bezier(.34,1.56,.64,1)}' +
      '.mk-pick.show .mk-pick-card{transform:none}' +
      '.mk-pick-h{font-size:18px;font-weight:800;text-align:center;margin-bottom:12px}' +
      '.mk-pick-g{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}' +
      '.mk-pick-i{border:0;background:rgba(180,120,190,.1);border-radius:18px;padding:8px 4px 7px;cursor:pointer;' +
        'font-family:inherit;color:#5b2b5e;min-height:92px;display:flex;flex-direction:column;' +
        'align-items:center;justify-content:center;gap:3px}' +
      '.mk-pick-i:active{transform:scale(.94)}' +
      '.mk-pick-i.on{background:linear-gradient(180deg,#ffd0e6,#ffb0d8);box-shadow:inset 0 0 0 3px #ff6fa8}' +
      '.mk-pick-i img{width:52px;height:52px;object-fit:contain}' +
      '.mk-pick-i span{font-size:10.5px;line-height:1.2;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.mk-pick-x{width:100%;margin-top:12px;min-height:52px;border:0;border-radius:18px;cursor:pointer;' +
        'font-family:inherit;font-size:15px;font-weight:700;color:#8b6b92;background:rgba(150,95,170,.12)}';
    document.head.appendChild(css);
  }

  // list: [{id, name}]；选中后切主宠并回调
  function petPicker(list, onPick) {
    pickStyle();

    var old = document.getElementById('mkPick');
    if (old && old.parentNode) { old.parentNode.removeChild(old); }

    var cur = home().current;
    var el = document.createElement('div');
    el.id = 'mkPick';
    el.className = 'mk-pick';

    var html = '<div class="mk-pick-card"><div class="mk-pick-h">想陪谁玩？</div><div class="mk-pick-g">';

    for (var i = 0; i < (list || []).length; i++) {
      var it = list[i];
      html += '<button class="mk-pick-i' + (it.id === cur ? ' on' : '') + '" data-id="' + it.id + '">' +
                '<img src="assets/mengke/' + it.id + '-thumb.png" alt="" ' +
                'onerror="this.onerror=null;this.src=\'assets/mengke/' + it.id + '.png\'">' +
                '<span>' + (it.name || '') + '</span>' +
              '</button>';
    }
    if (!list || !list.length) {
      html += '<p style="grid-column:1/-1;font-size:13px;color:#8b6b92;text-align:center">还没有萌可，先去捕捉一只吧</p>';
    }
    html += '</div><button class="mk-pick-x">先不换</button></div>';
    el.innerHTML = html;

    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });

    function close() {
      el.classList.remove('show');
      setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 280);
    }

    el.addEventListener('click', function (e) {
      if (e.target === el) { close(); return; }

      var btn = e.target.closest ? e.target.closest('.mk-pick-i') : null;
      if (btn) {
        var id = btn.getAttribute('data-id');
        setCurrent(id);
        close();
        if (onPick) { onPick(id); }
        return;
      }
      if (e.target.closest && e.target.closest('.mk-pick-x')) { close(); }
    });

    return el;
  }

  /* ---------------- 成就与篇章奖励 ---------------- */
  var K_ACH = 'mkAchieve';

  var ACHS = [
    { id: 'cap1', name: '第一只萌可', reward: 50, test: function (n) { return n >= 1; } },
    { id: 'cap10', name: '收集 10 只', reward: 100, test: function (n) { return n >= 10; } },
    { id: 'cap50', name: '收集 50 只', reward: 300, test: function (n) { return n >= 50; } },
    {
      id: 'bond5', name: '第一只 5 心萌可', reward: 100,
      test: function () { return bondMax() >= MAX_BOND; }
    },
    {
      id: 'deco1', name: '第一次装扮', reward: 50,
      test: function () {
        var o = read(K_ITEMS, {});
        for (var k in o) { if (o.hasOwnProperty(k) && o[k] === 1) { return true; } }
        return false;
      }
    },
    {
      id: 'stage1', name: '布置第一个房间', reward: 80,
      test: function () { return stageState().owned.length > 1; }
    }
  ];

  function achState() {
    var s = read(K_ACH, null);
    return (s && typeof s === 'object' && !isArr(s)) ? s : {};
  }

  function achDone(id) { return achState()[id] === 1; }

  // 检查并发放；返回本次新获得的成就
  function checkAchievements(list) {
    var got = collection();
    var st = achState();
    var earned = [];

    function grant(id, name, reward) {
      if (st[id]) { return; }
      st[id] = 1;
      write(K_ACH, st);
      addStars(reward);
      earned.push({ id: id, name: name, reward: reward });
    }

    for (var i = 0; i < ACHS.length; i++) {
      if (ACHS[i].test(got.length)) {
        grant(ACHS[i].id, ACHS[i].name, ACHS[i].reward);
      }
    }

    // 篇章集齐奖励
    if (list && list.length) {
      var chapters = {};
      for (var j = 0; j < list.length; j++) {
        var ch = list[j].chapter || '其他';
        if (!chapters[ch]) { chapters[ch] = { all: 0, got: 0 }; }
        chapters[ch].all++;
        if (got.indexOf(list[j].id) !== -1) { chapters[ch].got++; }
      }
      for (var c in chapters) {
        if (!chapters.hasOwnProperty(c)) { continue; }
        if (chapters[c].got >= chapters[c].all) {
          grant('ch_' + c, '集齐「' + c + '」', 150);
        }
      }
    }

    for (var k = 0; k < earned.length; k++) {
      note('成就 · ' + earned[k].name, '+' + earned[k].reward + ' 星光');
    }
    return earned;
  }

  /* ---------------- 声音开关（与大厅的喇叭一致） ---------------- */
  function soundOn() {
    try { return localStorage.getItem('mkVoice') !== '0'; } catch (e) { return true; }
  }

  /* ---------------- 返回页面时刷新数据 ----------------
     浏览器会直接从 bfcache 恢复页面，导致星光/收集数是旧值；
     这里在恢复时重载一次，保证各页数字一致。 */
  window.addEventListener('pageshow', function (e) {
    if (e.persisted && !window.__mkReloaded) {
      window.__mkReloaded = true;
      try { location.reload(); } catch (err) { }
    }
  });

  /* ================= 养成：家 / 状态 / 背包 ================= */
  var K_PET = 'mkPet';
  var K_HOME = 'mkHome';
  var K_BAG = 'mkBag';

  // 面向 5-8 岁：衰减慢、离线有保护、最低不会归零
  var OFFLINE_CAP = 10;                      // 离线衰减最多算 10 小时（覆盖一整晚）
  var FLOOR = 15;                            // 离线结算后各项最低保底
  var DECAY = { full: 3.5, mood: 2, clean: 2, energy: 2.5 };   // 每小时

  function clampNum(v) { return v < 0 ? 0 : (v > 100 ? 100 : v); }
  function roundNum(v) { return Math.round(v); }

  /* ---------------- 带在身边（图鉴就是小屋） ----------------
     图鉴 = 收集到的全部萌可；带在身边 = 可照顾的名单，最多 5 只。
     满了要送回图鉴一只，才能带新的。 */
  var MAX_RESIDENTS = 5;

  function home() {
    var h = read(K_HOME, null);
    if (!h || typeof h !== 'object') { h = { current: '', residents: [] }; }
    if (!isArr(h.residents)) { h.residents = []; }

    var got = collection();
    var changed = false;

    // 清掉没收集 / 重复的 id；老存档一次收敛到 5 个位置
    var kept = [];
    for (var i = 0; i < h.residents.length; i++) {
      var rid = h.residents[i];
      if (got.indexOf(rid) !== -1 && kept.indexOf(rid) === -1) { kept.push(rid); }
    }
    if (kept.length !== h.residents.length) { h.residents = kept; changed = true; }
    if (h.residents.length > MAX_RESIDENTS) {
      h.residents = h.residents.slice(0, MAX_RESIDENTS);
      changed = true;
    }
    if (h.current && h.residents.indexOf(h.current) === -1) {
      h.current = h.residents[0] || '';
      changed = true;
    }
    if (!h.current && h.residents.length) { h.current = h.residents[0]; changed = true; }
    if (changed) { write(K_HOME, h); }
    return h;
  }

  function setHome(h) { write(K_HOME, h); }

  function isResident(id) { return home().residents.indexOf(id) !== -1; }

  // 保留旧接口：已在身边则不动，未满则加入，满了不再自动塞人
  function addResident(id) {
    if (!id) { return false; }
    var h = home();
    if (h.residents.indexOf(id) !== -1) {
      if (!h.current) { h.current = id; setHome(h); }
      return true;
    }
    if (h.residents.length >= MAX_RESIDENTS) { return false; }
    h.residents.push(id);
    if (!h.current) { h.current = id; }
    setHome(h);
    return true;
  }

  /* 带在身边：未收集 / 已满时把决定权交给界面 */
  function adopt(id) {
    if (!id) { return { ok: false, reason: 'none' }; }
    if (collection().indexOf(id) === -1) { return { ok: false, reason: 'locked' }; }

    var h = home();
    if (h.residents.indexOf(id) !== -1) {
      setCurrent(id);
      return { ok: true, already: true };
    }
    if (h.residents.length < MAX_RESIDENTS) {
      h.residents.push(id);
      h.current = id;
      setHome(h);
      return { ok: true, adopted: true };
    }
    return { ok: false, reason: 'full', residents: h.residents.slice() };
  }

  /* 送回图鉴一只，带走新的 */
  function replaceResident(oldId, newId) {
    if (!oldId || !newId) { return false; }
    if (collection().indexOf(newId) === -1) { return false; }
    var h = home();
    var i = h.residents.indexOf(oldId);
    if (i === -1) { return false; }
    h.residents[i] = newId;
    h.current = newId;
    setHome(h);
    return true;
  }

  function setCurrent(id) {
    var h = home();
    h.current = id;
    setHome(h);
  }

  /* ---------------- 状态 ---------------- */
  function newPet() {
    return {
      full: 80, mood: 80, clean: 80, energy: 80,
      sick: 0, sickAt: 0, cure: 0, feeds: 0, plays: 0, t: Date.now()
    };
  }

  // 读取时结算离线衰减（含生病判定）
  function pet(id) {
    if (!id) { return newPet(); }

    var all = read(K_PET, {});
    var p = all[id];
    var now = Date.now();

    if (!p) {
      p = newPet();
      all[id] = p;
      write(K_PET, all);
      return p;
    }

    var awayHrs = (now - (p.t || now)) / 3600000;

    if (awayHrs > 0.02) {
      var hrs = Math.min(awayHrs, OFFLINE_CAP);

      p.full = Math.max(FLOOR, clampNum(p.full - DECAY.full * hrs));
      p.mood = Math.max(FLOOR, clampNum(p.mood - DECAY.mood * hrs * (p.sick ? 1.3 : 1)));
      p.clean = Math.max(FLOOR, clampNum(p.clean - DECAY.clean * hrs));
      p.energy = Math.max(FLOOR, clampNum(p.energy - DECAY.energy * hrs));

      // 只有「脏 + 离开很久」才会着凉，单次最多 20%
      if (!p.sick && p.clean < 40 && awayHrs > 8) {
        if (Math.random() < Math.min(0.15, 0.02 * awayHrs)) {
          p.sick = 1;
          p.sickAt = now;
          p.cure = 0;
        }
      }

      // 生病最多持续 48 小时，之后自己好，不会一直病着
      if (p.sick && p.sickAt && (now - p.sickAt) > 48 * 3600000) {
        p.sick = 0;
        p.cure = 0;
      }

      p.t = now;
      all[id] = p;
      write(K_PET, all);
    }
    return p;
  }

  function savePet(id, p) {
    if (!id) { return; }
    var all = read(K_PET, {});
    p.t = Date.now();
    all[id] = p;
    write(K_PET, all);
  }

  // act: feed / wash / play / sleep / touch / cure
  function petAct(id, act) {
    var p = pet(id);

    if (act === 'feed') {
      p.full = clampNum(p.full + 25);
      p.mood = clampNum(p.mood + 6);
      p.feeds = (p.feeds || 0) + 1;
      if (p.feeds % 5 === 0) { addBond(id, 1); }

    } else if (act === 'wash') {
      p.clean = 100;
      p.mood = clampNum(p.mood + 5);

    } else if (act === 'play') {
      p.mood = clampNum(p.mood + 20);
      p.energy = clampNum(p.energy - 8);
      p.plays = (p.plays || 0) + 1;
      if (p.sick) {
        p.cure = (p.cure || 0) + 1;
        if (p.cure >= 3) { p.sick = 0; p.cure = 0; p.sickAt = 0; }   // 陪伴三次也能好
      }

    } else if (act === 'sleep') {
      p.energy = clampNum(p.energy + 45);
      p.mood = clampNum(p.mood + 3);

    } else if (act === 'touch') {
      p.mood = clampNum(p.mood + 8);

    } else if (act === 'cure') {
      p.sick = 0;
      p.cure = 0;
      p.sickAt = 0;
      p.mood = clampNum(p.mood - 5);    // 药有点苦
    }

    savePet(id, p);
    return p;
  }

  function petNeed(p) {
    if (p.sick) { return 'sick'; }
    if (p.full < 30) { return 'hungry'; }
    if (p.clean < 30) { return 'dirty'; }
    if (p.energy < 25) { return 'sleepy'; }
    if (p.mood < 30) { return 'sad'; }
    return 'ok';
  }

  /* ---------------- 状态文案：把 4 项数值翻译成一句人话 ----------------
     返回 { key, label, tip, tone }，tone: ok / warn / bad
     优先级：生病 > 吃撑 > 饿了 > 脏 > 困 > 低落 > 开心 */
  function moodOf(id) {
    var p = pet(id);
    var eaten = feedDay(id);

    if (p.sick) {
      return { key: 'sick', label: '生病', tip: '喂药，或者多陪它玩几局', tone: 'bad' };
    }
    if (eaten >= FEED_MAX) {
      return { key: 'full', label: '吃饱', tip: '今天不再吃了，明天再来', tone: 'ok' };
    }
    if (p.clean < 30) {
      return { key: 'dirty', label: '脏了', tip: '身上有点脏，会影响心情', tone: 'warn' };
    }
    if (p.energy < 25) {
      return { key: 'sleepy', label: '困了', tip: '陪它玩一局就精神了', tone: 'warn' };
    }
    if (p.full < 30 || (eaten === 0 && p.full < 55)) {
      return { key: 'hungry', label: '饿了', tip: '拖一份点心给它', tone: 'warn' };
    }
    if (p.mood < 30) {
      return { key: 'sad', label: '低落', tip: '喂点它喜欢的东西', tone: 'warn' };
    }
    return { key: 'happy', label: '正常', tip: '', tone: 'ok' };
  }

  /* 今天还能不能涨心：未满 5 心，且今天还没涨过 */
  function bondCanGrow(id) {
    if (bondHearts(id) >= MAX_BOND) { return false; }
    return bond(id).day !== todayKey();
  }

  /* 是否已「挚友」（亲密度封顶） */
  function bondFull(id) { return bondHearts(id) >= MAX_BOND; }

  /* 下一件还没解锁的装饰（按亲密度门槛），没有则返回 null */
  function nextUnlock(id) {
    var h = bondHearts(id);
    var next = null;
    for (var i = 0; i < SLOTS.length; i++) {
      var s = SLOTS[i];
      if (s.need > h && (!next || s.need < next.need)) { next = s; }
    }
    return next;
  }

  /* ---------------- 背包 ---------------- */
  function bag() {
    var b = read(K_BAG, null);
    if (!b || typeof b !== 'object') { b = { food: 0, med: 0, day: '' }; }

    // 每天第一次打开白送 4 份点心，保证不会因为没钱而饿着
    var today = todayKey();
    if (b.day !== today) {
      b.day = today;
      b.food = (b.food || 0) + 4;
      write(K_BAG, b);
    }
    return b;
  }

  function bagSave(b) { write(K_BAG, b); }

  function bagGrant(key, n) {
    var b = bag();
    b[key] = (b[key] || 0) + (n || 1);
    bagSave(b);
    return b[key];
  }

  function bagTake(key) {
    var b = bag();
    if ((b[key] || 0) <= 0) { return false; }
    b[key] -= 1;
    bagSave(b);
    return true;
  }

  /* ---------------- 捕捉的理由 ---------------- */
  var REASONS = [
    { id: 'lost', name: '它迷路了', desc: '找不到回魔法世界的路，一直在原地打转', reward: 'star', value: 15, text: '你送它回了家 · +15 星光' },
    { id: 'miss', name: '它想见你', desc: '听同伴说有人在找它，特意跑出来', reward: 'bond', value: 1, text: '它更信任你了 · 亲密度 +1' },
    { id: 'help', name: '它的同伴病了', desc: '急着找人帮忙，身上还带着药方', reward: 'med', value: 1, text: '你给了它一份药 · 药品 +1' },
    { id: 'gift', name: '它有礼物要送', desc: '翅膀下藏着亮闪闪的东西', reward: 'star', value: 20, text: '收到它的谢礼 · +20 星光' },
    { id: 'curious', name: '它只是路过', desc: '被你的声音吸引，好奇地探出头', reward: 'star', value: 10, text: '和它打了个招呼 · +10 星光' }
  ];

  function pickReason(mainSick) {
    // 主宠生病时，更容易遇到「同伴病了」这只，形成求助的因果
    var r = Math.random();
    if (mainSick && r < 0.5) { return REASONS[2]; }
    if (r < 0.22) { return REASONS[0]; }
    if (r < 0.42) { return REASONS[1]; }
    if (r < 0.6) { return REASONS[3]; }
    return REASONS[4];
  }

  /* ---------------- 统一音效与背景音乐（纯 Web Audio 合成，离线可用） ---------------- */
  var _sndCtx = null;
  var _lastClick = 0;
  var _bgmTimer = 0;
  var _bgmStep = 0;
  var _bgmNext = 0;
  var _bgmStarted = false;

  function sndCtx() {
    if (!_sndCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { return null; }
      try { _sndCtx = new AC(); } catch (e) { return null; }
    }
    if (_sndCtx.state === 'suspended') { try { _sndCtx.resume(); } catch (e) { } }
    return _sndCtx;
  }

  function bgmOn() {
    try { return localStorage.getItem('mkBgm') !== '0'; } catch (e) { return true; }
  }
  function setBgmOn(v) {
    try { localStorage.setItem('mkBgm', v ? '1' : '0'); } catch (e) { }
    if (v && soundOn()) { bgmStart(); } else { bgmStop(); }
  }

  function playTone(ctx, freq, at, dur, vol, type) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.06), at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(ctx.destination);
    o.start(at); o.stop(at + dur + 0.03);
  }

  var SFX = {
    click:   [[880, 0.05, 0.035, 'triangle', 0], [1320, 0.04, 0.018, 'sine', 0.025]],
    back:    [[620, 0.07, 0.05, 'triangle', 0], [440, 0.09, 0.045, 'triangle', 0.06]],
    pop:     [[420, 0.07, 0.06, 'sine', 0], [840, 0.09, 0.04, 'sine', 0.04]],
    coin:    [[988, 0.09, 0.07, 'triangle', 0], [1319, 0.16, 0.07, 'sine', 0.075]],
    star:    [[784, 0.08, 0.06, 'triangle', 0], [1047, 0.09, 0.06, 'triangle', 0.07], [1568, 0.2, 0.055, 'sine', 0.14]],
    feed:    [[520, 0.08, 0.055, 'sine', 0], [660, 0.08, 0.055, 'sine', 0.06], [880, 0.14, 0.06, 'triangle', 0.12]],
    heal:    [[523, 0.28, 0.045, 'sine', 0], [659, 0.28, 0.04, 'sine', 0.02], [784, 0.34, 0.04, 'sine', 0.04]],
    win:     [[523, 0.11, 0.07, 'triangle', 0], [659, 0.11, 0.07, 'triangle', 0.09], [784, 0.11, 0.07, 'triangle', 0.18], [1047, 0.3, 0.08, 'sine', 0.27], [1568, 0.24, 0.035, 'sine', 0.32]],
    fail:    [[392, 0.12, 0.055, 'triangle', 0], [311, 0.2, 0.055, 'triangle', 0.1]],
    sparkle: [[1319, 0.1, 0.045, 'sine', 0], [1760, 0.16, 0.04, 'sine', 0.06], [2093, 0.22, 0.03, 'sine', 0.12]]
  };

  function sfx(name, arg1, arg2) {
    if (!soundOn()) { return; }
    var ctx = sndCtx();
    if (!ctx) { return; }
    var now = ctx.currentTime;
    try {
      if (name === 'blip') {
        var f = Number(arg1) || 720, d = Number(arg2) || 0.1;
        playTone(ctx, f, now, d, 0.085, 'triangle');
        playTone(ctx, f * 2, now, d * 0.7, 0.025, 'sine');
        return;
      }
      if (name === 'shutter') {
        var len = Math.floor(ctx.sampleRate * 0.045);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) { ch[i] = (Math.random() * 2 - 1) * (1 - i / len); }
        var src = ctx.createBufferSource(); src.buffer = buf;
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800;
        var gn = ctx.createGain(); gn.gain.value = 0.09;
        src.connect(bp).connect(gn).connect(ctx.destination);
        src.start(now);
        playTone(ctx, 1200, now + 0.03, 0.05, 0.03, 'sine');
        return;
      }
      var seq = SFX[name] || SFX.click;
      for (var k = 0; k < seq.length; k++) {
        playTone(ctx, seq[k][0], now + seq[k][4], seq[k][1], seq[k][2], seq[k][3]);
      }
      if (name !== 'click' && bgmOn()) { bgmStart(); }
    } catch (e) { /* 音效失败不影响游戏 */ }
  }

  // 五声部八音盒编曲：主旋律 + 对位旋律 + 七和弦铺底 + 走动低音 + 连续琶音
  // 16 小节（Cmaj7–Am7–Dm7–G7–Em7–A7–Dm7–G7–Cmaj7–Fmaj7–Fm6–Cmaj7–Dm7–G7–Em7–A7）
  // 每小节 8 拍，128 拍 ≈ 30 秒
  var BGM_BARS = [
    { b:131, p:[262,330,392,494], a:[523,659,784,988], m:[523,0,659,0,784,0,659,784], c:[0,0,0,330,0,0,392,0] },
    { b:110, p:[220,262,330,392], a:[440,523,659,784], m:[880,0,784,0,659,0,523,0],   c:[0,330,0,0,0,262,0,0] },
    { b:147, p:[294,349,440,523], a:[587,698,880,1047],m:[698,0,659,0,587,0,523,0],   c:[0,0,440,0,0,349,0,0] },
    { b: 98, p:[196,247,294,349], a:[392,494,587,698], m:[587,0,659,0,784,0,698,587], c:[0,294,0,0,0,247,0,0] },
    { b: 82, p:[165,196,247,294], a:[330,392,494,587], m:[659,0,784,0,988,0,784,0],   c:[0,0,392,0,0,330,0,0] },
    { b:110, p:[220,277,330,392], a:[440,554,659,784], m:[880,0,988,0,880,0,784,659], c:[0,330,0,0,0,277,0,0] },
    { b:147, p:[294,349,440,523], a:[587,698,880,1047],m:[698,0,880,0,1047,0,880,0],  c:[0,0,440,0,0,349,0,0] },
    { b: 98, p:[196,247,294,349], a:[392,494,587,698], m:[784,0,659,0,587,0,494,0],   c:[0,294,0,0,0,247,0,0] },
    { b:131, p:[262,330,392,494], a:[523,659,784,988], m:[1047,0,988,0,880,0,784,0],  c:[0,392,0,0,0,330,0,0] },
    { b:175, p:[175,220,262,330], a:[349,440,523,659], m:[698,0,880,0,659,0,523,0],   c:[0,0,440,0,0,349,0,0] },
    { b: 87, p:[175,220,261,349], a:[349,440,523,698], m:[698,0,659,0,523,0,440,0],   c:[0,261,0,0,0,220,0,0] },
    { b:131, p:[262,330,392,494], a:[523,659,784,988], m:[523,0,659,0,784,0,988,0],   c:[0,330,0,0,0,392,0,0] },
    { b:147, p:[294,349,440,523], a:[587,698,880,1047],m:[880,0,1047,0,880,0,698,0],  c:[0,0,440,0,0,349,0,0] },
    { b: 98, p:[196,247,294,349], a:[392,494,587,698], m:[784,0,880,0,988,0,784,0],   c:[0,294,0,0,0,247,0,0] },
    { b: 82, p:[165,196,247,294], a:[330,392,494,587], m:[659,0,784,0,659,0,587,0],   c:[0,0,392,0,0,330,0,0] },
    { b:110, p:[220,277,330,392], a:[440,554,659,784], m:[880,0,784,0,659,0,587,0],   c:[0,330,0,0,0,277,0,0] }
  ];
  var BGM_STEPS = BGM_BARS.length * 8;
  var BGM_STEP = 0.235;
  var _bgmRestored = false;

  // 跨页面记住播放进度：切页时接着上一拍继续，不会从头开始或静止
  function bgmSavePos() {
    try {
      sessionStorage.setItem('mkBgmPos', JSON.stringify({ step: _bgmStep, t: Date.now() }));
    } catch (e) { }
  }
  function bgmRestorePos() {
    if (_bgmRestored) { return; }
    _bgmRestored = true;
    try {
      var raw = sessionStorage.getItem('mkBgmPos');
      if (!raw) { return; }
      var p = JSON.parse(raw);
      var age = (Date.now() - (p.t || 0)) / 1000;
      if (age >= 0 && age < 120) {
        _bgmStep = (p.step || 0) + Math.floor(age / BGM_STEP);
      }
    } catch (e) { }
  }

  function bgmTick() {
    var ctx = sndCtx();
    if (!ctx || !soundOn() || !bgmOn()) { bgmStop(); return; }
    while (_bgmNext < ctx.currentTime + 0.45) {
      var s = _bgmStep % BGM_STEPS;
      var bar = Math.floor(s / 8), beat = s % 8;
      var ch = BGM_BARS[bar];

      // 主旋律：八音盒音色（基频 + 二、三次泛音）
      var m = ch.m[beat];
      if (m) {
        playTone(ctx, m, _bgmNext, 0.55, 0.027, 'sine');
        playTone(ctx, m * 2, _bgmNext, 0.24, 0.008, 'sine');
        playTone(ctx, m * 3, _bgmNext, 0.12, 0.0025, 'sine');
      }
      // 对位旋律：轻声和声衬托
      var c = ch.c[beat];
      if (c) { playTone(ctx, c, _bgmNext, 0.42, 0.009, 'sine'); }
      // 七和弦铺底：每小节一次柔和长音
      if (beat === 0) {
        for (var p = 0; p < ch.p.length; p++) {
          playTone(ctx, ch.p[p], _bgmNext, 1.95, 0.0065, 'sine');
        }
      }
      // 走动低音：根音 → 五度 → 经过音
      if (beat === 0) {
        playTone(ctx, ch.b, _bgmNext, 0.95, 0.02, 'sine');
        playTone(ctx, ch.b * 2, _bgmNext, 0.42, 0.004, 'triangle');
      } else if (beat === 4) {
        playTone(ctx, ch.b * 1.5, _bgmNext, 0.7, 0.013, 'sine');
      } else if (beat === 6) {
        playTone(ctx, ch.b * 1.125, _bgmNext, 0.32, 0.008, 'sine');
      }
      // 连续琶音：每逢反拍轻拨，增添流动感
      if (beat % 2 === 1) {
        var ai = (beat + bar) % ch.a.length;
        playTone(ctx, ch.a[ai], _bgmNext, 0.24, 0.009, 'triangle');
      }
      // 乐段收尾星光铃
      if ((bar === 7 || bar === 15) && beat === 7) {
        playTone(ctx, 1568, _bgmNext, 0.6, 0.007, 'sine');
      }

      _bgmStep = (_bgmStep + 1) % BGM_STEPS;
      if (_bgmStep % 16 === 0) { bgmSavePos(); }
      _bgmNext += BGM_STEP;
    }
  }
  function bgmStart() {
    if (_bgmTimer || !soundOn() || !bgmOn()) { return; }
    var ctx = sndCtx();
    if (!ctx) { return; }
    bgmRestorePos();
    _bgmNext = ctx.currentTime + 0.05;
    _bgmTimer = setInterval(bgmTick, 160);
    _bgmStarted = true;
    bgmTick();
  }
  function bgmStop() {
    if (_bgmTimer) { clearInterval(_bgmTimer); _bgmTimer = 0; }
    bgmSavePos();
    _bgmStarted = false;
  }

  // 页面一加载就尝试续播；iOS 首次触摸必须在手势内同步 resume AudioContext
  function bgmUnlock() {
    if (!soundOn() || !bgmOn()) { return; }
    var ctx = sndCtx();
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
    bgmStart();
  }
  bgmUnlock();
  document.addEventListener('pointerdown', bgmUnlock, { passive: true });
  document.addEventListener('touchstart', bgmUnlock, { passive: true });
  document.addEventListener('keydown', bgmUnlock);
  window.addEventListener('pagehide', bgmSavePos);
  window.addEventListener('beforeunload', bgmSavePos);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { bgmSavePos(); } else { bgmUnlock(); }
  });

  // 全局轻点音效：所有链接和按钮都有反馈，游戏内专用音效照常叠加
  document.addEventListener('click', function (e) {
    if (!soundOn()) { return; }
    bgmUnlock();
    var t = e.target;
    if (!t || !t.closest || t.closest('[data-nosfx]')) { return; }
    if (!t.closest('a,button')) { return; }
    var now = Date.now();
    if (now - _lastClick < 55) { return; }
    _lastClick = now;
    sfx('click');
  }, true);

  /* ---------------- 统一的「大厅」返回按钮 ----------------
     各页原本只有一个 ←，玩家分不清是"返回上一页"还是"回大厅"。
     这里统一改成带文字的胶囊，点击一律回 index.html。 ---------------- */
  function injectChrome() {
    if (document.getElementById('mkChrome')) { return; }
    var css = document.createElement('style');
    css.id = 'mkChrome';
    css.textContent =
      'a.back,a.home-back{' +
        'width:auto!important;height:32px!important;min-width:0!important;' +
        'padding:0 12px!important;display:inline-flex!important;align-items:center;justify-content:center;' +
        'gap:4px;font-size:14px!important;line-height:1;color:#eae7ff!important;' +
        'background:rgba(20,17,43,.74)!important;border:1px solid rgba(255,255,255,.2)!important;' +
        'border-radius:999px!important;text-decoration:none!important;flex:none;' +
        '-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);}' +
      'a.back::after,a.home-back::after{content:"大厅";font-size:11.5px;letter-spacing:.02em;opacity:.9}' +
      'a.back svg,a.home-back svg{width:14px!important;height:14px!important}' +
      // 禁用双击放大（iOS 会忽略 user-scalable=no），保留双指缩放
      'html,body,button,a{touch-action:manipulation;-webkit-touch-callout:none}';
    document.head.appendChild(css);
    // 兜底拦截双击产生的缩放/选中，不影响单击
    document.addEventListener('dblclick', function (e) { e.preventDefault(); }, true);
  }

  injectChrome();

  /* ---------------- 导出 ---------------- */
  window.MK = {
    // 收藏
    collection: collection,
    has: has,
    add: add,
    caughtMap: caughtMap,
    caughtAt: caughtAt,
    markCaught: markCaught,

    // 星光
    stars: stars,
    addStars: addStars,
    spend: spend,
    syncStars: syncStars,

    // 统计与难度
    stats: stats,
    bump: bump,
    plays: plays,
    tier: tier,
    pairs: pairs,
    rounds: rounds,
    findEasyDefault: findEasyDefault,

    // 每日任务
    daily: daily,
    dailyTasks: dailyTasks,
    dailyAllDone: dailyAllDone,
    progress: progress,
    tasks: TASKS,

    // 反馈
    note: note,
    floatStar: floatStar,
    reward: reward,

    // 亲密度
    bond: bond,
    bondHearts: bondHearts,
    addBond: addBond,
    touchBond: touchBond,
    bondMax: bondMax,
    maxBond: MAX_BOND,
    callReady: callReady,
    useCall: useCall,

    // 喂养额度
    feedDay: feedDay,
    moodOf: moodOf,
    bondCanGrow: bondCanGrow,
    bondFull: bondFull,
    nextUnlock: nextUnlock,
    feedTake: feedTake,
    feedMax: FEED_MAX,

    // 装扮
    slots: SLOTS,
    items: ITEMS,
    bgName: BG_NAME,
    look: look,
    setLook: setLook,
    paintDeco: paintDeco,
    itemPrice: itemPrice,
    hasItem: hasItem,
    buyItem: buyItem,

    // 场景
    stages: STAGES,
    stageOwned: stageOwned,
    stageCur: stageCur,
    stageCss: stageCss,
    stageStyle: stageStyle,
    useStage: useStage,
    buyStage: buyStage,

    // 访客
    visitorClaimed: visitorClaimed,
    visitorClaim: visitorClaim,

    // 成就
    achievements: ACHS,
    checkAchievements: checkAchievements,
    achDone: achDone,

    // 养成
    home: home,
    setHome: setHome,
    addResident: addResident,
    maxResidents: MAX_RESIDENTS,
    isResident: isResident,
    adopt: adopt,
    replaceResident: replaceResident,
    setCurrent: setCurrent,
    pet: pet,
    petAct: petAct,
    petNeed: petNeed,
    bag: bag,
    bagGrant: bagGrant,
    bagTake: bagTake,
    reasons: REASONS,
    pickReason: pickReason,

    // 儿童向提示面板
    helpPanel: helpPanel,
    petPicker: petPicker,

    // 设置与音效
    soundOn: soundOn,
    sfx: sfx,
    bgmOn: bgmOn,
    setBgmOn: setBgmOn,
    bgmStart: bgmStart,
    bgmStop: bgmStop,
    bgmStarted: function () { return _bgmStarted; },

    // 存档（默认“果果”，所有游戏进度按命名空间隔离，切换即整体恢复）
    saveName: function () { return currentSaveName(); },
    saves: function () { return Object.keys(_saves); },
    switchSave: function (name) {
      if (!name || !_saves[name]) { return false; }
      try { localStorage.setItem(CUR_KEY, name); } catch (e) {}
      memCache = {}; memTime = 0;
      return true;
    },
    newSave: function (name) {
      if (!name || _saves[name]) { return false; }
      _saves[name] = {}; persistSaves();
      try { localStorage.setItem(CUR_KEY, name); } catch (e) {}
      memCache = {}; memTime = 0;
      return true;
    },
    renameSave: function (oldN, newN) {
      if (!oldN || !_saves[oldN] || !newN || _saves[newN]) { return false; }
      _saves[newN] = _saves[oldN];
      delete _saves[oldN];
      persistSaves();
      if (currentSaveName() === oldN) { try { localStorage.setItem(CUR_KEY, newN); } catch (e) {} }
      memCache = {}; memTime = 0;
      return true;
    },
    deleteSave: function (name) {
      if (!name || !_saves[name] || name === currentSaveName()) { return false; }
      delete _saves[name];
      persistSaves();
      memCache = {}; memTime = 0;
      return true;
    },
    get: function (key, def) { return read(key, def); },
    set: function (key, val) { write(key, val); },
    // 清空当前存档的全部游戏进度（保留存档本身，可重新开始）
    resetSave: function () {
      var n = currentSaveName();
      _saves[n] = {};
      persistSaves();
      memCache = {}; memTime = 0;
      return n;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncStars);
  } else {
    syncStars();
  }
})();
