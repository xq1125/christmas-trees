/* =====================================================================
   礼物线索 —— 每棵树都藏着一个礼盒，但触发方式各不相同，
   而且都藏在玩法里、没有写在界面上，玩家很容易卡住不知道怎么玩。

   这个组件给每页加一枚很小的「🎁 线索」按钮：
   · 平时不主动剧透，只在右下角安静待着
   · 点一下才展开这一页的触发说明（文案由 <body data-gift-hint="…"> 提供）
   · 如果这一页的礼盒还没拆过、且玩家已经停留约 35 秒，按钮会轻轻闪两下
     提示"这里有个东西可以点"，但仍然不显示内容
   本片段作为独立 <script> 追加在每页末尾，不改动页面原有逻辑。
   ===================================================================== */
(function () {
  'use strict';

  var hint = (document.body.getAttribute && document.body.getAttribute('data-gift-hint')) || '';
  if (!hint) return;

  var css = document.createElement('style');
  css.textContent =
    '.gh-btn{position:fixed;right:12px;bottom:12px;z-index:57;display:inline-flex;align-items:center;gap:6px;' +
      'height:28px;padding:0 13px;border-radius:999px;cursor:pointer;' +
      'font:600 12px/1 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;letter-spacing:.04em;' +
      'color:#ffe9a8;background:rgba(10,22,38,.72);border:1px solid rgba(245,196,86,.42);' +
      'opacity:.5;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);' +
      'box-shadow:0 4px 14px -8px rgba(0,0,0,.8);' +
      'transition:opacity .25s ease,border-color .25s ease,transform .2s ease}' +
    '.gh-btn:hover,.gh-btn:focus-visible{opacity:1;border-color:rgba(245,196,86,.85);outline:none;transform:translateY(-1px)}' +
    '.gh-btn.gh-nudge{animation:ghPulse 1.5s ease-in-out 2}' +
    '@keyframes ghPulse{0%,100%{opacity:.5;box-shadow:0 4px 14px -8px rgba(0,0,0,.8)}' +
      '50%{opacity:1;box-shadow:0 0 20px rgba(245,196,86,.55)}}' +
    '.gh-card{position:fixed;right:12px;bottom:48px;z-index:57;width:min(330px,86vw);' +
      'padding:14px 16px;border-radius:14px;display:none;' +
      'background:linear-gradient(180deg,rgba(16,32,52,.96),rgba(8,20,34,.96));' +
      'border:1px solid rgba(245,196,86,.5);' +
      'box-shadow:0 18px 40px -18px rgba(0,0,0,.9),inset 0 1px 0 rgba(255,255,255,.12);' +
      'font-size:13px;line-height:1.85;color:#dceaf8;' +
      'opacity:0;transform:translateY(8px);transition:opacity .25s ease,transform .25s ease}' +
    '.gh-card.gh-open{display:block}' +
    '.gh-card.gh-in{opacity:1;transform:none}' +
    '.gh-card h4{margin:0 0 8px;font-size:12px;letter-spacing:.22em;color:#ffd970;font-weight:700}' +
    '.gh-card .gh-x{position:absolute;right:9px;top:7px;cursor:pointer;color:#8fa8c6;font-size:15px;line-height:1;' +
      'background:none;border:none;padding:2px 4px}' +
    '.gh-card .gh-x:hover{color:#ffe9a8}' +
    '.gh-card em{font-style:normal;color:#ffd970}' +
    '@media (max-width:560px){.gh-card{font-size:12px;padding:12px 13px}}';
  document.head.appendChild(css);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'gh-btn';
  btn.textContent = '🎁 线索';
  btn.title = '点我看这一棵树的礼盒怎么触发';

  var card = document.createElement('div');
  card.className = 'gh-card';
  card.setAttribute('role', 'note');
  card.innerHTML = '<button class="gh-x" type="button" aria-label="关闭">×</button>' +
    '<h4>这一棵树的礼盒怎么触发</h4><div>' + hint + '</div>';

  document.body.appendChild(btn);
  document.body.appendChild(card);

  /* 有些页面右下角本来就有东西（djl 的 FPS、hjy 的礼物胶囊），
     让页面自己把按钮和卡片一起抬高，免得文字叠在一起 */
  var lift = parseInt(document.body.getAttribute('data-hint-btn-bottom') || '', 10);
  if (isFinite(lift) && lift > 0) {
    btn.style.bottom = lift + 'px';
    card.style.bottom = (lift + 34) + 'px';
  }

  var open = false;
  function show() {
    open = true;
    card.classList.add('gh-open');
    requestAnimationFrame(function () { card.classList.add('gh-in'); });
    btn.classList.remove('gh-nudge');
  }
  function hide() {
    open = false;
    card.classList.remove('gh-in');
    setTimeout(function () { if (!open) card.classList.remove('gh-open'); }, 240);
  }
  btn.addEventListener('click', function () { open ? hide() : show(); });
  card.querySelector('.gh-x').addEventListener('click', hide);

  /* 卡住提示：礼盒还没拆过、且停留够久，就轻轻闪两下邀请点击（不显示内容） */
  setTimeout(function () {
    try {
      if (typeof RP !== 'undefined' && RP.available && RP.available() && !open) btn.classList.add('gh-nudge');
    } catch (e) { btn.classList.add('gh-nudge'); }
    setTimeout(function () { btn.classList.remove('gh-nudge'); }, 3200);
  }, 35000);

  /* Esc 优先关线索卡，别和退出组件抢 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) { e.stopPropagation(); hide(); }
  }, true);
})();
