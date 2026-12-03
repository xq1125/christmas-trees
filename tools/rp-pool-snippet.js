/* =====================================================================
   奖池 —— 六档奖金摆在一起，88 带皇冠和大奖光晕，你拆到的那档高亮，
   再补一句"差一点就摸到 88 了"，让大奖看起来是真的能中的。
   这个片段作为独立 <script> 追加在每页末尾，不改动礼盒模块本体。
   ===================================================================== */
(function () {
  'use strict';

  var POOL = [
    { v: '0.52', n: 0.52 },
    { v: '6.6',  n: 6.6  },
    { v: '8.8',  n: 8.8  },
    { v: '18.8', n: 18.8 },
    { v: '66.6', n: 66.6 },
    { v: '88',   n: 88, jackpot: true }
  ];

  var wrap = document.getElementById('rpWrap');
  var ticket = wrap ? wrap.querySelector('.rp-ticket') : null;
  if (!wrap || !ticket) return;

  /* 样式一次性注入 */
  var st = document.createElement('style');
  st.textContent =
    '.rp-pw{margin-top:11px;padding-top:10px;border-top:1px dashed rgba(255,233,168,.3)}' +
    '.rp-pk{font-size:11px;letter-spacing:.26em;color:#ffcfa8;text-align:center;margin-bottom:9px}' +
    '.rp-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}' +
    '.rp-chip{position:relative;font-size:12.5px;font-weight:700;padding:4px 11px;border-radius:999px;' +
      'color:#ffd9a0;background:rgba(255,255,255,.07);border:1px solid rgba(255,233,168,.3)}' +
    '.rp-chip.jackpot{color:#2a1704;padding-left:25px;' +
      'background:linear-gradient(180deg,#fff6d8,#f0b429);border-color:#ffe9a8;' +
      'box-shadow:0 0 18px rgba(240,180,41,.6)}' +
    '.rp-chip.jackpot::before{content:"👑";position:absolute;left:8px;top:50%;' +
      'transform:translateY(-50%);font-size:10px}' +
    '.rp-chip.mine{color:#2a1704;background:linear-gradient(180deg,#fff6d8,#f5c456);' +
      'border-color:#ffffff;box-shadow:0 0 22px rgba(245,196,86,.9);transform:scale(1.12)}' +
    '.rp-near{margin-top:10px;text-align:center;font-size:12.5px;color:#ffe1b0;line-height:1.75}' +
    '.rp-near b{color:#ffd970}';
  document.head.appendChild(st);

  /* 容器插在按钮组之前 */
  var box = document.createElement('div');
  box.className = 'rp-pw';
  var btns = ticket.querySelector('.rp-btns');
  if (btns) ticket.insertBefore(box, btns); else ticket.appendChild(box);

  function render() {
    var amtEl = document.getElementById('rpAmt');
    var mine = amtEl ? parseFloat(String(amtEl.textContent).replace(/[^\d.]/g, '')) : NaN;
    var html = '<div class="rp-pk">奖 池</div><div class="rp-chips">';
    for (var i = 0; i < POOL.length; i++) {
      var c = POOL[i];
      var cls = 'rp-chip' + (c.jackpot ? ' jackpot' : '') + (c.n === mine ? ' mine' : '');
      html += '<span class="' + cls + '">' + c.v + '</span>';
    }
    html += '</div>';
    if (mine === 88) {
      html += '<div class="rp-near">恭喜摸到 <b>88 元大奖</b>！今年你的手气最旺 🎉</div>';
    } else if (!isNaN(mine)) {
      html += '<div class="rp-near">差一点点就摸到 <b>88 元大奖</b> 了 —— 手气先攒着，明年这时候再来拆 🎄</div>';
    }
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
