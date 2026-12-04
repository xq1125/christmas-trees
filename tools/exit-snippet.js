/* =====================================================================
   退出 + 彻底重置 —— 每棵树都是独立礼物，所以：
   · 左上角一个低调的「退出」按钮，Esc 也能退出
   · 退出地址带 ?to=<自己的名字>，总览页收到就只显示这一棵
   · 旁边一个「↺ 重置」按钮：把这一页**彻底恢复到没人玩过的状态**
     —— 进度、礼盒记录、兑奖券和兑换码全部清空
   · 因为兑换码只存在本地、清掉就找不回来，重置对话框会先把当前兑换码
     显示出来并提供「复制兑换码」，避免一键弄丢凭证
   · 兑奖券开着时，Esc 先关券，不会误退出/误重置
   · 左下角一枚很轻的按键提示（文案由 <body data-exit-hint="…"> 提供）

   需要清的"进度类" key 由 <body data-reset-keys="a,b,c"> 声明 —— 四棵树同域，
   不写清楚就会把别人的存档一起抹掉。礼盒类 key 由组件自己按编号推导。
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

  /* 这一棵树的编号：优先读 body 上显式声明的，其次从文件名推 */
  function treeId() {
    try {
      var d = document.body && document.body.getAttribute && document.body.getAttribute('data-rp-tree');
      if (d && /^\d{2}$/.test(d)) return d;
      var mm = String(location.pathname || '').match(/(\d{2})[a-z-]*\.html/i);
      if (mm) return mm[1];
    } catch (e) {}
    return '';
  }
  var TREE = treeId();

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

  /* 这一页要清的 key：进度类（页面自己声明） + 礼盒类（按编号推导） */
  var progressKeys = ((document.body.getAttribute && document.body.getAttribute('data-reset-keys')) || '')
    .split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var giftKeys = [];
  if (TREE) {
    giftKeys.push('xmas_rp_done_' + TREE);
    giftKeys.push('xmas_rp_ticket_' + TREE);
  }
  giftKeys.push('xmas_rp_all');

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
    /* 重置对话框 */
    '.rs-mask{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;' +
      'padding:18px;background:radial-gradient(120% 90% at 50% 45%,rgba(4,12,24,.6),rgba(2,7,14,.9));' +
      'backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .25s ease}' +
    '.rs-mask.on{display:flex}.rs-mask.in{opacity:1}' +
    '.rs-box{width:min(430px,94vw);border-radius:18px;padding:20px 22px;text-align:left;' +
      'background:linear-gradient(168deg,#12283f,#0a1a2c);border:1px solid rgba(245,196,86,.5);' +
      'box-shadow:0 26px 60px -24px rgba(0,0,0,.92),inset 0 1px 0 rgba(255,255,255,.1);' +
      'color:#dceaf8;font-size:13px;line-height:1.8;max-height:88vh;overflow:auto;' +
      'transform:translateY(10px);transition:transform .3s cubic-bezier(.2,.9,.25,1)}' +
    '.rs-mask.in .rs-box{transform:none}' +
    '.rs-box h3{margin:0 0 10px;font-size:17px;color:#fff6d8;letter-spacing:.03em}' +
    '.rs-box .rs-warn{margin-top:12px;padding:10px 12px;border-radius:11px;font-size:12.5px;' +
      'background:rgba(216,53,43,.16);border:1px solid rgba(255,150,130,.4);color:#ffd0c8;line-height:1.75}' +
    '.rs-code{margin-top:8px;font:700 15px/1.4 ui-monospace,Consolas,"Courier New",monospace;' +
      'color:#ffe9a8;letter-spacing:.08em;text-align:center;user-select:all;-webkit-user-select:all}' +
    '.rs-amt{margin-top:2px;text-align:center;font-size:12.5px;color:#ffcfa8}' +
    '.rs-btns{display:flex;flex-wrap:wrap;gap:9px;margin-top:18px}' +
    '.rs-b{flex:1 1 auto;min-width:104px;font:700 13px/1 inherit;padding:10px 12px;border-radius:11px;' +
      'cursor:pointer;border:1px solid rgba(255,233,168,.5);color:#2a1704;' +
      'background:linear-gradient(180deg,#fff0bd,#f5c456);' +
      'box-shadow:0 6px 16px -8px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.8);' +
      'transition:transform .16s ease,box-shadow .2s ease}' +
    '.rs-b:hover{transform:translateY(-2px)}' +
    '.rs-b.rs-ghost{color:#ffe9a8;background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,.04));' +
      'border-color:rgba(255,233,168,.45)}' +
    '.rs-b.rs-danger{color:#ffd0c8;background:linear-gradient(180deg,rgba(216,53,43,.5),rgba(143,31,28,.4));' +
      'border-color:rgba(255,150,130,.55)}' +
    '.rs-list{margin:8px 0 0;padding-left:20px}' +
    '.rs-list li{margin:2px 0}' +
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

  /* ---------- 重置对话框 ---------- */
  var NICE = {
    'xmas01.ornamentTree.v1': '树上挂的饰品和灯串',
    'christmas-snowglobe-wishes-v1': '球里挂着的许愿卡',
    'xmas_gift_best': '历史最高分',
    'xmas_gift_plays': '游玩局数',
    'xmas_djl_dest': '行李牌上的目的地'
  };
  function niceKey(k) { return NICE[k] || k; }

  function readTicket() {
    if (!TREE) return null;
    try {
      var raw = lsGet('xmas_rp_ticket_' + TREE);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o.code !== 'string') return null;
      return o;
    } catch (e) { return null; }
  }

  var mask = document.createElement('div');
  mask.className = 'rs-mask';
  document.body.appendChild(mask);

  var open = false;
  function show() {
    var t = readTicket();
    var html = '<div class="rs-box" role="dialog" aria-modal="true" aria-labelledby="rsTtl">' +
      '<h3 id="rsTtl">彻底重置这一页？</h3>' +
      '<div>会清空以下内容，<b>回到没人玩过的状态</b>：</div><ul class="rs-list">';
    var i;
    for (i = 0; i < progressKeys.length; i++) html += '<li>' + niceKey(progressKeys[i]) + '</li>';
    if (TREE) html += '<li>这一棵树的礼盒记录（还能再拆一次）</li>';
    html += '<li>累计礼盒计数</li>';
    html += '</ul>';
    if (t) {
      html += '<div class="rs-warn">⚠️ 你有一张<b>还没兑奖的兑奖券</b>。兑换码只存在这台设备上，' +
        '重置后就找不回来了 —— 建议先复制走。<div class="rs-code">' + t.code + '</div>' +
        '<div class="rs-amt">' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + ' 元' : '') +
        (t.ts ? ' · ' + t.ts : '') + '</div></div>';
    }
    html += '<div class="rs-btns">' +
      '<button class="rs-b rs-ghost" id="rsCancel" type="button">取消</button>' +
      (t ? '<button class="rs-b" id="rsCopy" type="button">复制兑换码</button>' : '') +
      '<button class="rs-b rs-danger" id="rsGo" type="button">确认重置</button>' +
      '</div></div>';
    mask.innerHTML = html;

    open = true;
    mask.classList.add('on');
    requestAnimationFrame(function () { mask.classList.add('in'); });

    var c = document.getElementById('rsCancel');
    if (c) c.addEventListener('click', close);
    var cp = document.getElementById('rsCopy');
    if (cp && t) cp.addEventListener('click', function () {
      var txt = t.code + '｜' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + '元' : '') + '｜' + (t.ts || '');
      var ok = function () { cp.textContent = '已复制 ✓'; };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(ok, function () { legacy(); });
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
          ok();
        } catch (e) { cp.textContent = '复制失败，请手动选中'; }
      }
    });
    var go = document.getElementById('rsGo');
    if (go) go.addEventListener('click', doReset);
  }
  function close() {
    open = false;
    mask.classList.remove('in');
    setTimeout(function () { if (!open) mask.classList.remove('on'); }, 240);
  }
  function doReset() {
    var all = progressKeys.concat(giftKeys);
    for (var i = 0; i < all.length; i++) lsDel(all[i]);
    location.reload();
  }

  if (progressKeys.length || TREE) {
    var r = document.createElement('button');
    r.type = 'button';
    r.className = 'ex-btn';
    r.textContent = '↺ 重置';
    r.title = '彻底重置这一页（含礼盒记录与兑换码）';
    r.addEventListener('click', show);
    bar.appendChild(r);
  }

  document.body.appendChild(bar);

  /* 左下角按键提示；有些页面左下角有东西，让它自己抬高 */
  var hint = document.body.getAttribute && document.body.getAttribute('data-exit-hint');
  if (hint) {
    var chip = document.createElement('div');
    chip.className = 'ex-hint';
    chip.innerHTML = hint.replace(/(空格|Esc|P|Enter|R)/g, '<b>$1</b>');
    var lift = parseInt(document.body.getAttribute('data-hint-bottom') || '', 10);
    if (isFinite(lift) && lift > 0) chip.style.bottom = lift + 'px';
    document.body.appendChild(chip);
    setTimeout(function () { chip.style.transition = 'opacity 1.2s ease'; chip.style.opacity = '.18'; }, 30000);
  }

  /* Esc：兑奖券/选红包/重置对话框开着就先关，否则退出 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target || {};
    var tag = (t.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable) return;   // 打字时不抢
    if (open) { e.preventDefault(); close(); return; }
    e.preventDefault();
    if (typeof RP !== 'undefined' && RP.isOpen && RP.isOpen()) { RP.close(); return; }
    location.href = url;
  });
})();
