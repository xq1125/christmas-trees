/* =====================================================================
   退出入口 —— 每棵树都是独立礼物，所以：
   · 左上角一个低调的「退出」按钮，Esc 也能退出
   · 跳转地址带 ?to=<自己的名字>，总览页收到这个参数就只显示这一棵，
     不会让收件人看见另外三个人
   · 兑奖券开着时，Esc 先关券，不会误退出
   · 左下角一枚很轻的按键提示（文案由 <body data-exit-hint="…"> 提供）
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
    '.ex-btn{position:fixed;left:10px;top:10px;z-index:80;display:inline-flex;align-items:center;' +
      'height:26px;padding:0 10px 0 8px;border-radius:999px;text-decoration:none;' +
      'font-size:12px;letter-spacing:.04em;color:#fff;background:rgba(8,18,32,.5);' +
      'border:1px solid rgba(255,255,255,.14);opacity:.2;' +
      'transition:opacity .25s ease,background .25s ease,border-color .25s ease;' +
      'backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}' +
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

  /* 退出按钮 */
  var a = document.createElement('a');
  a.className = 'ex-btn';
  a.href = url;
  a.title = '退出（Esc）';
  a.innerHTML = '← 退出<span class="ex-k">Esc</span>';
  document.body.appendChild(a);

  /* 左下角按键提示（文案由页面自己声明，没写就用通用的一句） */
  var hint = document.body.getAttribute && document.body.getAttribute('data-exit-hint');
  if (hint) {
    var chip = document.createElement('div');
    chip.className = 'ex-hint';
    chip.innerHTML = hint.replace(/(空格|Esc|P|Enter|R)/g, '<b>$1</b>');
    document.body.appendChild(chip);
    /* 30 秒后自己淡出，不一直挡画面 */
    setTimeout(function () { chip.style.transition = 'opacity 1.2s ease'; chip.style.opacity = '.18'; }, 30000);
  }

  /* Esc：券开着就先关券，否则退出 */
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
