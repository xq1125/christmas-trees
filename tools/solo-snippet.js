/* =====================================================================
   单人模式 —— 从某棵树点「退出」回到这里时，地址带 ?to=<名字>，
   于是只显示那一棵树的那张卡片，把另外三个人的名字、链接、剩余计数
   和 1-4 快捷跳转全部收起来。直接打开总览页（没有 ?to=）时不受影响，
   送礼人照样能看到完整四张。
   ===================================================================== */
(function () {
  'use strict';

  var NAMES = ['gyff', 'ycx', 'hjy', 'djl'];
  var to = '';
  try { to = String((location.search.match(/[?&]to=([a-zA-Z]+)/) || [])[1] || '').toLowerCase(); } catch (e) {}
  if (NAMES.indexOf(to) < 0) return;                       // 不是从树里退出来的，保持完整总览

  var LABEL = { gyff: 'gyff', ycx: 'ycx', hjy: 'hjy', djl: 'djl' };

  /* 布局：单张卡片居中收窄 */
  var st = document.createElement('style');
  st.textContent = '.grid{max-width:360px;margin-left:auto;margin-right:auto}' +
                   '.wrap{padding-top:clamp(48px,9vh,96px)}';
  document.head.appendChild(st);

  /* 只留自己那张 */
  var cards = document.querySelectorAll('.card');
  for (var i = 0; i < cards.length; i++) {
    var href = (cards[i].getAttribute('href') || '').toLowerCase();
    if (href.indexOf(to + '.html') < 0) cards[i].style.display = 'none';
  }

  /* 标题区改成单人说法，不提"四棵""四个人" */
  var h1 = document.querySelector('h1');
  if (h1) h1.textContent = '你的圣诞树';
  var sub = document.querySelector('.sub');
  if (sub) sub.innerHTML = '这一棵是专门给 <b>' + (LABEL[to] || to) + '</b> 的 🎄<br>' +
                           '回去玩：点下面那张卡片就行。纯前端手写，零依赖。';
  var eb = document.querySelector('.eyebrow');
  if (eb) eb.textContent = 'Merry Christmas';
  document.title = '你的圣诞树 · Merry Christmas';

  /* 底部：只留 MERRY CHRISTMAS 那条缎带，其余（1-4 跳转说明、离线说明、
     剩余计数）全部收起来——不然等于告诉收件人还有别的树 */
  var chip = document.querySelector('.rpchip');
  if (chip) chip.style.display = 'none';
  var fb = document.querySelector('footer');
  if (fb && fb.children) {
    for (var j = 0; j < fb.children.length; j++) {
      if (fb.children[j].classList.contains('ribbon')) continue;
      fb.children[j].style.display = 'none';
    }
  }

  /* 禁掉 1-4 快捷跳转（捕获阶段拦下，避免跳到别人的树） */
  document.addEventListener('keydown', function (e) {
    if (['1', '2', '3', '4'].indexOf(e.key) >= 0) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
})();
