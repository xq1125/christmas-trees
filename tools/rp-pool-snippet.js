/* =====================================================================
   奖池一览 —— 拆完礼物后能看见：
   1) 奖池六档，你中的那一档高亮
   2) 四棵树各自的红包状态，还剩几个、分别藏在哪一棵
   这个片段作为独立 <script> 追加在每页末尾，不改动 RP 模块本体。
   ===================================================================== */
(function () {
  'use strict';

  var POOL = ['0.52', '6.6', '8.8', '18.8', '66.6', '88'];
  var TREES = [
    { id: '01', href: 'gyff.html', name: 'gyff · 装饰树' },
    { id: '02', href: 'ycx.html',  name: 'ycx · 玻璃球' },
    { id: '03', href: 'hjy.html',  name: 'hjy · 接礼物' },
    { id: '04', href: 'djl.html',  name: 'djl · 灯光树' }
  ];

  var wrap = document.getElementById('rpWrap');
  var ticket = wrap ? wrap.querySelector('.rp-ticket') : null;
  if (!wrap || !ticket) return;

  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function got(id) { return get('xmas_rp_done_' + id, '') === '1'; }
  function me() {
    var d = document.body && document.body.getAttribute && document.body.getAttribute('data-rp-tree');
    return /^\d{2}$/.test(d || '') ? d : '00';
  }

  /* 样式一次性注入 */
  var st = document.createElement('style');
  st.textContent =
    '.rp-pw{margin-top:11px;padding-top:10px;border-top:1px dashed rgba(255,233,168,.3)}' +
    '.rp-pk{font-size:11px;letter-spacing:.26em;color:#ffcfa8;text-align:center;margin-bottom:9px}' +
    '.rp-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}' +
    '.rp-chip{font-size:12.5px;font-weight:700;padding:4px 11px;border-radius:999px;' +
      'color:#c9a06a;background:rgba(255,255,255,.05);border:1px solid rgba(255,233,168,.2)}' +
    '.rp-chip.mine{color:#2a1704;background:linear-gradient(180deg,#fff6d8,#f5c456);' +
      'border-color:#ffe9a8;box-shadow:0 0 16px rgba(245,196,86,.55);transform:scale(1.08)}' +
    '.rp-mine-note{text-align:center;font-size:12px;color:#ffe1b0;margin-top:8px}' +
    '.rp-trees{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px}' +
    '.rp-tree{font-size:12px;padding:4px 10px;border-radius:9px;text-decoration:none;' +
      'color:#cfe3ff;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);' +
      'transition:color .2s,border-color .2s,transform .2s}' +
    '.rp-tree:hover{color:#ffe9a8;border-color:rgba(245,196,86,.6);transform:translateY(-2px)}' +
    '.rp-tree.me{color:#ffd970;border-color:rgba(245,196,86,.45);cursor:default}' +
    '.rp-tree.got{opacity:.45;text-decoration:line-through;cursor:default}' +
    '.rp-tree.got:hover{transform:none;color:#cfe3ff;border-color:rgba(255,255,255,.14)}';
  document.head.appendChild(st);

  /* 容器插在按钮组之前 */
  var box = document.createElement('div');
  box.className = 'rp-pw';
  var btns = ticket.querySelector('.rp-btns');
  if (btns) ticket.insertBefore(box, btns); else ticket.appendChild(box);

  function render() {
    var amtEl = document.getElementById('rpAmt');
    var mine = amtEl ? String(amtEl.textContent).trim() : '';
    var myId = me();
    var left = 0, i, t;
    for (i = 0; i < TREES.length; i++) { t = TREES[i]; if (t.id !== myId && !got(t.id)) left++; }

    var html = '<div class="rp-pk">奖 池</div><div class="rp-chips">';
    for (i = 0; i < POOL.length; i++) {
      html += '<span class="rp-chip' + (POOL[i] === mine ? ' mine' : '') + '">' + POOL[i] + '</span>';
    }
    html += '</div>';
    html += '<div class="rp-mine-note">你拆到的是 <b>' + (mine || '—') + '</b> 元 · 其余档位为奖池展示</div>';

    html += '<div class="rp-pk" style="margin-top:13px">其 它 三 棵 树</div><div class="rp-trees">';
    for (i = 0; i < TREES.length; i++) {
      t = TREES[i];
      if (t.id === myId) {
        html += '<span class="rp-tree me">🎁 ' + t.name + '（这里）</span>';
      } else if (got(t.id)) {
        html += '<span class="rp-tree got">✓ ' + t.name + '</span>';
      } else {
        html += '<a class="rp-tree" href="' + t.href + '">🧧 ' + t.name + '</a>';
      }
    }
    html += '</div>';
    html += '<div class="rp-mine-note">还有 <b>' + left + '</b> 个礼物藏在别的树里 —— 每棵树的玩法不一样</div>';

    box.innerHTML = html;
  }

  /* 券一打开就刷新（MutationObserver 监听 class 变化，零轮询） */
  try {
    new MutationObserver(function () {
      if (wrap.classList.contains('on')) render();
    }).observe(wrap, { attributes: true, attributeFilter: ['class'] });
  } catch (e) {
    /* 老浏览器兜底：券弹出时懒渲染一次 */
    document.addEventListener('pointerdown', function () {
      setTimeout(function () { if (wrap.classList.contains('on')) render(); }, 60);
    });
  }
})();
