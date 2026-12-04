/* =====================================================================
   退出 + 重置 —— 每棵树都是独立礼物，所以：
   · 左上角一个低调的「退出」按钮，Esc 也能退出
   · 退出地址带 ?to=<自己的名字>，总览页收到就只显示这一棵
   · 旁边一个同样低调的「重置」按钮，只清这一页自己的存档
   · 兑奖券开着时，Esc 先关券，不会误退出/误重置
   · 左下角一枚很轻的按键提示（文案由 <body data-exit-hint="…"> 提供）
   需要清的 key 由 <body data-reset-keys="a,b,c"> 声明 —— 四棵树同域，
   不写清楚就会把别人的存档一起抹掉。
   本片段作为独立 <script> 追加在每页末尾，不改动页面原有逻辑。
   ===================================================================== */
(function () {
  'use strict';

  /* 我是谁：从文件名取，取不到就当空 */
  var who = '';
  try {
    var m = String(location.pathname || '').match(/([a-zA-Z]+)\.html/i);
    if (m) who = m[1].toLowerCase();
  } catch (e) {}
  var url = 'index.html' + (who ? '?to=' + encodeURIComponent(who) : '');

  var css = document.createElement('style');
  css.textContent =
    '.ex-bar{position:fixed;left:10px;top:10px;z-index:80;display:flex;gap:7px}' +
    '.ex-btn{display:inline-flex;align-items:center;height:26px;padding:0 10px 0 8px;' +
      'border-radius:999px;text-decoration:none;font:12px/1 inherit;letter-spacing:.04em;' +
      'color:#fff;background:rgba(8,18,32,.5);border:1px solid rgba(255,255,255,.14);' +
      'opacity:.2;cursor:pointer;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);' +
      'transition:opacity .25s ease,background .25s ease,border-color .25s ease}' +
    '.ex-btn:hover,.ex-btn:focus-visible{opacity:.95;background:rgba(10,22,38,.82);' +
      'border-color:rgba(245,196,86,.55);outline:none}' +
    '.ex-btn .ex-k{display:inline-block;margin-left:7px;padding:0 5px;border-radius:4px;' +
      'font-size:10px;color:#cfe3ff;background:rgba(255,255,255,.1);' +
      'border:1px solid rgba(255,255,255,.16)}' +
    '.ex-hint{position:fixed;left:12px;bottom:12px;z-index:80;pointer-events:none;' +
      'font-size:11.5px;color:#cfe3ff;background:rgba(8,18,32,.6);' +
      'border:1px solid rgba(255,255,255,.12);border-radius:999px;padding:4px 12px;' +
      'opacity:.55;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}' +
    '.ex-hint b{color:#ffd970;font-weight:700}' +
    '@media (max-width:560px){.ex-hint{font-size:10.5px;padding:3px 9px}}';
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.className = 'ex-bar';

  /* 退出 */
  var a = document.createElement('a');
  a.className = 'ex-btn';
  a.href = url;
  a.title = '退出（Esc）';
  a.innerHTML = '← 退出<span class="ex-k">Esc</span>';
  bar.appendChild(a);

  /* 重置：只清这一页声明过的 key */
  var keysRaw = (document.body.getAttribute && document.body.getAttribute('data-reset-keys')) || '';
  var keys = keysRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  if (keys.length) {
    var r = document.createElement('button');
    r.type = 'button';
    r.className = 'ex-btn';
    r.textContent = '↺ 重置';
    r.title = '清空这一页的进度，重新开始';
    r.addEventListener('click', function () {
      var ok = true;
      try {
        ok = window.confirm(
          '重置这一页的进度？\n\n' +
          '会清空：' + describe(keys) + '\n\n' +
          '不会动：你已经拆到的礼盒和兑奖码（那是礼物凭证）。\n\n' +
          '确定要重置吗？');
      } catch (e) { ok = false; }
      if (!ok) return;
      for (var i = 0; i < keys.length; i++) {
        try { localStorage.removeItem(keys[i]); } catch (e) {}
      }
      location.reload();
    });
    bar.appendChild(r);
  }

  function describe(ks) {
    var nice = {
      'xmas01.ornamentTree.v1': '树上挂的饰品和灯串',
      'christmas-snowglobe-wishes-v1': '球里挂着的许愿卡',
      'xmas_gift_best': '历史最高分',
      'xmas_gift_plays': '游玩局数',
      'xmas_djl_dest': '行李牌上的目的地'
    };
    var out = [];
    for (var i = 0; i < ks.length; i++) out.push(nice[ks[i]] || ks[i]);
    return out.join('、');
  }

  document.body.appendChild(bar);

  /* 左下角按键提示 */
  var hint = document.body.getAttribute && document.body.getAttribute('data-exit-hint');
  if (hint) {
    var chip = document.createElement('div');
    chip.className = 'ex-hint';
    chip.innerHTML = hint.replace(/(空格|Esc|P|Enter|R)/g, '<b>$1</b>');
    /* 有些页面左下角本来就有东西（比如 djl 的标题铭牌），让它自己抬高 */
    var lift = parseInt(document.body.getAttribute('data-hint-bottom') || '', 10);
    if (isFinite(lift) && lift > 0) chip.style.bottom = lift + 'px';
    document.body.appendChild(chip);
    setTimeout(function () { chip.style.transition = 'opacity 1.2s ease'; chip.style.opacity = '.18'; }, 30000);
  }

  /* Esc：券或选红包开着就先关，否则退出 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target || {};
    var tag = (t.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return;   // 打字时不抢
    e.preventDefault();
    if (typeof RP !== 'undefined' && RP.isOpen && RP.isOpen()) { RP.close(); return; }
    location.href = url;
  });
})();
