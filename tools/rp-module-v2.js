/* =====================================================================
   圣诞红包模块 RP v2 —— 四棵树，每棵一个，共 4 个
   一台设备在一棵树里只能拆 1 次，四棵加起来最多 4 次，不按天重置。
   页面只负责"红包怎么出现"，调用 RP.open() 即可开奖。
   ===================================================================== */
var RP = (function () {
  'use strict';

  var TOTAL_TREES = 4;                 // 四棵树，每棵一个
  var REAL = [6.6, 8.8];               // 实际只会中这两个
  var REAL_W = [0.62, 0.38];
  var K_DONE = 'xmas_rp_done_';        // + 树的编号，值 '1' 表示这棵已拆过
  var K_ALL = 'xmas_rp_all';           // 累计拆过几个（展示用）

  /* 当前是哪棵树：从文件名里取前两位数字，取不到就当 '00' */
  var TREE = (function () {
    try {
      /* 优先读页面上显式声明的编号：文件改名、换域名、本地双击都不会认错树 */
      var b = document.body;
      var d = b && b.getAttribute && b.getAttribute('data-rp-tree');
      if (d && /^\d{2}$/.test(d)) return d;
      var m = String(location.pathname || '').match(/(\d{2})[a-z-]*\.html/i);
      if (m) return m[1];
    } catch (e) {}
    return '00';
  })();

  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function done(t) { return get(K_DONE + t, '') === '1'; }
  function drawnCount() {
    var n = 0;
    for (var i = 1; i <= TOTAL_TREES; i++) { if (done(('0' + i).slice(-2))) n++; }
    return n;
  }

  var wrap = document.getElementById('rpWrap');
  var toastEl = document.getElementById('rpToast');
  var timer = 0, last = null, openFlag = false;

  function toast(m) {
    if (!toastEl) return;
    toastEl.textContent = m;
    toastEl.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
  }

  function pick() {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < REAL.length; i++) { acc += REAL_W[i]; if (r <= acc) return REAL[i]; }
    return REAL[0];
  }
  function code(a) {
    var cs = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    for (var i = 0; i < 4; i++) s += cs[Math.floor(Math.random() * cs.length)];
    /* 编号进码里，一眼能看出是哪家树中的 */
    return 'XMAS' + TREE + '-' + s + '-' + String(a).replace('.', '');
  }
  function stamp() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function show(amount, title) {
    var a = document.getElementById('rpAmt'),
        n = document.getElementById('rpNote'),
        c = document.getElementById('rpCode'),
        t = document.getElementById('rpTs'),
        h = document.getElementById('rpTitle');
    if (a) a.textContent = amount.toFixed(1);
    if (n) n.textContent = amount >= 8.8 ? '手气爆棚！这是大奖 🎉' : '手气不错，见者有份 🧧';
    if (h) h.textContent = title || '树上掉下个红包';
    if (c) c.textContent = last.code;
    if (t) t.textContent = '生成时间 ' + last.ts + ' · 四棵树各一个，已拆 ' + drawnCount() + '/' + TOTAL_TREES;
    if (!wrap) return;
    wrap.classList.add('on');
    requestAnimationFrame(function () { wrap.classList.add('in'); });
    openFlag = true;
  }
  function hide() {
    if (!wrap) return;
    wrap.classList.remove('in');
    openFlag = false;
    setTimeout(function () { wrap.classList.remove('on'); }, 280);
  }

  function copyText(txt, done2, fail) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done2, function () { legacy(); });
        return;
      }
    } catch (e) {}
    legacy();
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done2();
      } catch (e) { if (fail) fail(); }
    }
  }

  var bCopy = document.getElementById('rpCopy'),
      bIssue = document.getElementById('rpIssue'),
      bClose = document.getElementById('rpClose');
  if (bCopy) bCopy.addEventListener('click', function () {
    if (!last) return;
    copyText(last.code + '｜' + last.amount.toFixed(1) + '元｜' + last.ts,
      function () { toast('兑换码已复制，去发给 @xq1125 吧'); },
      function () { toast('复制失败，请手动选中兑换码'); });
  });
  if (bIssue) bIssue.addEventListener('click', function () {
    if (!last) return;
    var url = 'https://github.com/xq1125/christmas-trees/issues/new' +
      '?title=' + encodeURIComponent('兑奖 ' + last.code) +
      '&body=' + encodeURIComponent('兑换码：' + last.code + '\n金额：' + last.amount.toFixed(1) +
        ' 元\n生成时间：' + last.ts + '\n来源页面：' + String(location.pathname || '').split('/').pop() +
        '\n\n（请把兑奖券截图拖进来作为凭证）');
    try { window.open(url, '_blank'); } catch (e) { toast('浏览器拦住了新窗口，兑换码是 ' + last.code); }
  });
  if (bClose) bClose.addEventListener('click', hide);
  if (wrap) wrap.addEventListener('pointerdown', function (e) { if (e.target === wrap) hide(); });

  return {
    /* ---- 本页（这棵树）的额度 ---- */
    available: function () { return !done(TREE); },
    left: function () { return done(TREE) ? 0 : 1; },
    max: 1,
    tree: TREE,
    /* ---- 全站四棵树的总进度 ---- */
    globalLeft: function () { return Math.max(0, TOTAL_TREES - drawnCount()); },
    globalMax: TOTAL_TREES,
    drawn: drawnCount,
    /* 兼容旧调用 */
    used: drawnCount,
    total: drawnCount,
    isOpen: function () { return openFlag; },
    close: hide,
    toast: toast,
    /* 真正的开奖。title 每棵树自定义 */
    open: function (title) {
      if (done(TREE)) {
        toast('这棵树的红包你已经拆过啦，去另外三棵看看 🎄');
        return false;
      }
      var amount = pick();
      set(K_DONE + TREE, '1');
      set(K_ALL, drawnCount());
      last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE };
      show(amount, title);
      return true;
    }
  };
})();
