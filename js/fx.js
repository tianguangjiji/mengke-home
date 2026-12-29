/* 点击光效：涟漪光环 + 卡片脉冲
   在首页 .wrap 上做事件委托，对主要可点击卡片/按钮触发，不依赖任何外部库。 */
(function () {
  'use strict';
  function init() {
    var root = document.querySelector('.wrap');
    if (!root) { return; }
    var glowSel = '.big, .pcard, .bookcard, .card, .petcard';
    var pulseSel = '.big, .pcard, .bookcard, .card, .petcard, .swap, .allbtn, .coin, .snd, .btn, .bcgo';

    root.addEventListener('click', function (e) {
      var t = e.target.closest(pulseSel);
      if (!t) { return; }

      // 卡片内涟漪光环
      if (t.matches(glowSel)) {
        var r = t.getBoundingClientRect();
        var g = document.createElement('span');
        g.className = 'fx-glow';
        var size = Math.max(r.width, r.height) * 1.1;
        g.style.width = g.style.height = size + 'px';
        g.style.left = (e.clientX - r.left - size / 2) + 'px';
        g.style.top = (e.clientY - r.top - size / 2) + 'px';
        // 确保被点元素自身是定位上下文，否则 fx-glow(absolute) 会相对上层定位祖先偏移，光效位置错
        if (getComputedStyle(t).position === 'static') { t.style.position = 'relative'; }
        t.appendChild(g);
        setTimeout(function () { if (g.parentNode) { g.parentNode.removeChild(g); } }, 620);
      }

      // 脉冲发光
      t.classList.remove('fx-pulse');
      void t.offsetWidth; // 强制重排以重启动画
      t.classList.add('fx-pulse');
      setTimeout(function () { t.classList.remove('fx-pulse'); }, 340);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
