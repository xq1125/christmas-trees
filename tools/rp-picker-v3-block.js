  var PICK_N = 6, pickWrap = null, pickCells = [], pendingTitle = '';
  /* 牌面展示的六个奖池档位（只是"奖池里有什么"，不代表每张牌的值） */
  var PICK_FACE = ['0.52', '6.6', '8.8', '18.8', '66.6', '88'];
  var pickPhase = 'idle';      /* idle → deal → show → flip → shuffle → ready → picked */
  var pickTimers = [];
  var pickSlot = [];           /* 第 i 张牌当前占的槽位 */
  var pickGeo = { cw: 76, ch: 100, gap: 12, x0: 0 };

  function pickLater(fn, ms) { pickTimers.push(setTimeout(fn, ms)); }
  function pickClear() {
    for (var i = 0; i < pickTimers.length; i++) clearTimeout(pickTimers[i]);
    pickTimers.length = 0;
  }

  var pickCss = document.createElement('style');
  pickCss.textContent =
    '.rp-pick{position:fixed;inset:0;z-index:59;display:none;align-items:center;justify-content:center;' +
      'padding:20px;background:radial-gradient(120% 90% at 50% 45%,rgba(4,12,24,.62),rgba(2,7,14,.9));' +
      'backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}' +
    '.rp-pick.on{display:flex}.rp-pick.in{opacity:1}' +
    '.rp-pick-box{width:min(560px,94vw);text-align:center}' +
    '.rp-pick-t{font-size:20px;font-weight:800;color:#fff6d8;text-shadow:0 2px 10px rgba(0,0,0,.6);margin-bottom:8px}' +
    '.rp-pick-s{font-size:13px;color:#ffcfa8;margin-bottom:18px;line-height:1.75;min-height:2.6em}' +
    '.rp-pick-s b{color:#ffd970}' +
    /* 牌桌：绝对定位，方便做发牌 / 洗牌位移 */
    '.rp-pick-row{position:relative;height:112px;margin:0 auto}' +
    /* 每张牌：外层负责位置与抬起，内层负责 3D 翻转。
       位置走 left（同步写入），不走"先叠中间再等 rAF 挪开"——那样一旦标签页
       在后台、rAF 不触发，六张牌就会永远叠在一起。入场错落交给 CSS animation。 */
    '.rp-env{position:absolute;top:0;left:0;width:76px;height:100px;cursor:default;' +
      'transition:left .26s cubic-bezier(.3,.8,.3,1),transform .26s cubic-bezier(.3,.8,.3,1),opacity .3s ease;' +
      'perspective:640px;-webkit-perspective:640px}' +
    '@keyframes rpDeal{from{opacity:0;transform:translateY(46px) scale(.86)}' +
      'to{opacity:1;transform:translateY(0) scale(1)}}' +
    '.rp-env.dealing{animation:rpDeal .5s cubic-bezier(.2,.9,.25,1) both}' +
    /* 减少动效兜底：dealing 用了 fill-mode: both，开了 reduce 的用户在错落
       delay 期间会停在透明的 from 帧。浏览器不会自动禁用 CSS 动画，必须自己关。
       注意：这条一定要留在母本里 —— 之前它只打在页面上、没回写母本，
       结果一次整块重装就把它冲掉了。 */
    '@media (prefers-reduced-motion:reduce){.rp-env.dealing{animation:none}' +
      '.rp-card,.rp-env{transition-duration:.01ms}}' +
    '.rp-card{position:absolute;inset:0;transform-style:preserve-3d;-webkit-transform-style:preserve-3d;' +
      'transition:transform .5s cubic-bezier(.35,.85,.3,1)}' +
    '.rp-env.down .rp-card{transform:rotateY(180deg)}' +
    '.rp-face,.rp-back{position:absolute;inset:0;border-radius:11px;backface-visibility:hidden;' +
      '-webkit-backface-visibility:hidden;overflow:hidden}' +
    /* 正面：奖池档位牌 */
    '.rp-face{background:linear-gradient(168deg,#f3f7ff,#dfe9f7 58%,#c6d6ea);' +
      'border:1.5px solid rgba(255,233,168,.8);' +
      'box-shadow:0 8px 20px -8px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.9)}' +
    '.rp-face::before{content:"";position:absolute;inset:5px;border:1px solid rgba(143,31,28,.28);border-radius:7px}' +
    '.rp-face .rp-tag{position:absolute;left:0;right:0;top:7px;font-size:9.5px;letter-spacing:.16em;color:#a8352c}' +
    '.rp-face .rp-amt{position:absolute;left:0;right:0;top:50%;transform:translateY(-52%);' +
      'font:800 21px/1 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#8f1f1c;' +
      'text-shadow:0 1px 0 rgba(255,255,255,.85)}' +
    '.rp-face .rp-amt i{font-style:normal;font-size:11px;margin-left:2px;opacity:.75}' +
    '.rp-face .rp-jp{position:absolute;left:0;right:0;bottom:8px;font-size:10px;color:#c08a24;letter-spacing:.1em}' +
    /* 背面：红包 */
    '.rp-back{transform:rotateY(180deg);' +
      'background:linear-gradient(168deg,#e0574a 0%,#c22f26 46%,#8f1f1c 100%);' +
      'border:1.5px solid rgba(255,233,168,.8);' +
      'box-shadow:0 8px 20px -8px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.28)}' +
    '.rp-back::before{content:"";position:absolute;inset:5px;border:1px dashed rgba(255,233,168,.4);border-radius:7px}' +
    /* 红包封口的那道弧 + 金带，让它更像红包而不是一块红纸 */
    '.rp-back::after{content:"";position:absolute;left:0;right:0;top:0;height:34px;' +
      'background:linear-gradient(180deg,rgba(255,233,168,.22),rgba(255,233,168,0));' +
      'border-bottom:1px solid rgba(255,233,168,.34);' +
      'border-radius:11px 11px 46% 46%/11px 11px 18px 18px}' +
    '.rp-seal{position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);z-index:2;' +
      'width:30px;height:30px;border-radius:50%;' +
      'background:radial-gradient(circle at 34% 30%,#fff6d8,#f5c456 58%,#c9861b);' +
      'box-shadow:0 2px 8px rgba(0,0,0,.45),0 0 12px rgba(245,196,86,.55);' +
      'font:800 15px/30px "PingFang SC","Microsoft YaHei",serif;color:#8f1f1c;text-align:center}' +
    /* 抬起 / 洗牌 / 选中 */
    '.rp-env.lift{z-index:5}' +
    '.rp-env.ready{cursor:pointer}' +
    '.rp-env.ready:hover .rp-card{transform:rotateY(180deg) translateY(-9px) rotate(-2.5deg) scale(1.05)}' +
    '.rp-env.ready:hover{z-index:6}' +
    '.rp-env.gone{opacity:0;transform:translateY(14px) scale(.9);pointer-events:none}' +
    '.rp-env.win .rp-card{transform:rotateY(0deg) translateY(-14px) scale(1.16)}' +
    '.rp-env.win{z-index:8;transition:transform .3s}' +
    '.rp-env.win .rp-face{box-shadow:0 18px 34px -12px rgba(245,196,86,.85),inset 0 1px 0 rgba(255,255,255,.9);' +
      'border-color:#ffe9a8}' +
    '.rp-pick-x{margin-top:16px;font-size:12px;color:#8fa8c6;min-height:1.5em}' +
    '.rp-pick-x b{color:#ffd970;font-weight:700}' +
    '@keyframes rpBob{0%,100%{margin-top:0}50%{margin-top:-4px}}' +
    '.rp-env.ready .rp-card{animation:rpBob 2.6s ease-in-out infinite}' +
    '@media (max-width:520px){.rp-pick-row{height:92px}.rp-env{width:58px;height:78px}' +
      '.rp-face .rp-amt{font-size:16px}.rp-seal{width:24px;height:24px;font-size:12px;line-height:24px}' +
      '.rp-back::after{height:26px}}';
  document.head.appendChild(pickCss);

  pickWrap = document.createElement('div');
  pickWrap.className = 'rp-pick';
  pickWrap.innerHTML =
    '<div class="rp-pick-box">' +
      '<div class="rp-pick-t">礼盒里躺着一排红包</div>' +
      '<div class="rp-pick-s"></div>' +
      '<div class="rp-pick-row"></div>' +
      '<div class="rp-pick-x"></div>' +
    '</div>';
  document.body.appendChild(pickWrap);

  var PICK_SUB_SHOW = '六个档位都在里面，最大 <b>88 元</b><br>看清楚 —— 待会儿翻过来洗乱，摸到哪张看手气';
  var PICK_SUB_SHUF = '洗牌中…<b>盯紧了</b> 😌';
  var PICK_SUB_READY = '挑一个拆开 —— 这六个里面藏着 <b>88 元大奖</b><br>手气好不好，就看你点哪个';

  function pickSetSub(html) { var el = pickWrap.querySelector('.rp-pick-s'); if (el) el.innerHTML = html; }
  function pickSetX(html) { var el = pickWrap.querySelector('.rp-pick-x'); if (el) el.innerHTML = html; }

  /* 量一次牌桌，算出每张牌的宽度与槽位横坐标 */
  function pickMeasure() {
    var row = pickWrap.querySelector('.rp-pick-row');
    var w = row.clientWidth || row.offsetWidth || 520;
    var narrow = w < 430;
    var cw = narrow ? 58 : 76, gap = narrow ? 8 : 12;
    while (cw > 40 && (cw * PICK_N + gap * (PICK_N - 1)) > w) { cw -= 2; gap = Math.max(6, gap - 1); }
    var total = cw * PICK_N + gap * (PICK_N - 1);
    pickGeo = { cw: cw, ch: Math.round(cw * 100 / 76), gap: gap, x0: Math.max(0, (w - total) / 2) };
    row.style.height = (pickGeo.ch + 14) + 'px';
  }
  function pickSlotX(s) { return pickGeo.x0 + s * (pickGeo.cw + pickGeo.gap); }
  function pickPlace(el, s, lift) {
    el.style.left = pickSlotX(s).toFixed(1) + 'px';
    el.style.transform = lift ? 'translateY(-16px) scale(1.06)' : 'translateY(0) scale(1)';
  }

  function showPicker(title) {
    var row = pickWrap.querySelector('.rp-pick-row');
    row.innerHTML = '';
    pickCells = []; pickSlot = [];
    pickClear();
    pickPhase = 'deal';
    pendingTitle = title;
    openFlag = true;                       /* 让页面知道开奖流程进行中（暂停、收礼盒） */

    /* 必须先让浮层可见再量宽：display:none 时 clientWidth 是 0，
       会退到 520 的兜底值，窄屏下牌就缩不下来、直接溢出视口 */
    pickWrap.classList.add('on');
    pickMeasure();
    pickSetSub(PICK_SUB_SHOW);
    pickSetX('');

    for (var i = 0; i < PICK_N; i++) {
      var e = document.createElement('div');
      e.className = 'rp-env';
      e.innerHTML =
        '<div class="rp-card">' +
          '<div class="rp-face">' +
            '<div class="rp-tag">奖池档位</div>' +
            '<div class="rp-amt">' + PICK_FACE[i] + '<i>元</i></div>' +
            (PICK_FACE[i] === '88' ? '<div class="rp-jp">👑 大奖</div>' : '') +
          '</div>' +
          '<div class="rp-back"><span class="rp-seal">福</span></div>' +
        '</div>';
      /* 位置同步写入槽位；入场错落用 CSS animation 的 delay 做，
         不依赖 requestAnimationFrame —— 后台标签页里 rAF 不跑，
         靠 rAF 设位置会让六张牌永远叠在一起 */
      e.style.width = pickGeo.cw + 'px';
      e.style.height = pickGeo.ch + 'px';
      e.style.animationDelay = (i * 70) + 'ms';
      e.classList.add('dealing');
      pickPlace(e, i, false);
      e.addEventListener('click', function () { if (pickPhase === 'ready') choose(this); });
      row.appendChild(e);
      pickCells.push(e);
      pickSlot.push(i);
    }

    requestAnimationFrame(function () { pickWrap.classList.add('in'); });

    /* 发牌 → 亮牌面 → 翻面 → 洗牌 → 可抽 */
    pickLater(function () { pickPhase = 'show'; }, 760);
    pickLater(function () {
      pickPhase = 'flip';
      pickSetSub(PICK_SUB_SHUF);
      for (var i = 0; i < pickCells.length; i++) {
        (function (el, d) { pickLater(function () { el.classList.add('down'); }, d); })(pickCells[i], i * 70);
      }
    }, 2100);
    pickLater(function () { startShuffle(); }, 2100 + 620 + (PICK_N - 1) * 70);
  }

  /* 洗牌：快、乱。一轮同时换两组（偶尔来一次三张循环），两张牌交错起飞、
     飞行中抬起高度和旋转角度各不相同，所以画面是"搅在一起"而不是"从容对调"。
     靠 transition 的缓动走弧线，不用逐帧算，每帧零开销。 */
  function pickFly(el, slot, liftAmt, rot) {
    el.style.left = pickSlotX(slot).toFixed(1) + 'px';
    el.style.transform = 'translateY(' + (-liftAmt).toFixed(1) + 'px) rotate(' + rot.toFixed(1) + 'deg) scale(1.07)';
  }

  /* 注意索引方向：pickSlot 是"第 i 张牌当前占的槽位"，而随机抽到的是槽位号，
     所以必须先用 indexOf 把槽位号换成牌序号，不能直接当数组下标用。 */
  function swapPair(sa, sb, delay) {
    var ia = pickSlot.indexOf(sa), ib = pickSlot.indexOf(sb);
    if (ia < 0 || ib < 0 || ia === ib) return;
    var ea = pickCells[ia], eb = pickCells[ib];
    pickSlot[ia] = sb; pickSlot[ib] = sa;
    pickLater(function () {
      /* 两张牌抬得不一样高、往相反方向歪，交叉着飞 */
      var h = 14 + Math.random() * 14;
      var d = Math.random() < 0.5 ? 1 : -1;
      ea.classList.add('lift'); eb.classList.add('lift');
      pickFly(ea, sb, h, 7 * d);
      pickFly(eb, sa, h * (0.6 + Math.random() * 0.7), -7 * d);
      pickLater(function () {
        ea.classList.remove('lift'); eb.classList.remove('lift');
        pickPlace(ea, sb, false); pickPlace(eb, sa, false);
      }, 105);
    }, delay);
  }

  function cycleThree(sA, sB, sC) {
    var iA = pickSlot.indexOf(sA), iB = pickSlot.indexOf(sB), iC = pickSlot.indexOf(sC);
    if (iA < 0 || iB < 0 || iC < 0 || iA === iB || iB === iC || iA === iC) return;
    /* 三张牌的槽位轮转一圈：A→B→C→A */
    pickSlot[iA] = sC; pickSlot[iB] = sA; pickSlot[iC] = sB;
    var cells = [pickCells[iA], pickCells[iB], pickCells[iC]];
    var slots = [pickSlot[iA], pickSlot[iB], pickSlot[iC]];
    for (var q = 0; q < 3; q++) {
      (function (cell, slot, d) {
        pickLater(function () {
          cell.classList.add('lift');
          pickFly(cell, slot, 16 + Math.random() * 14, (Math.random() - 0.5) * 16);
          pickLater(function () {
            cell.classList.remove('lift');
            pickPlace(cell, slot, false);
          }, 105);
        }, d);
      })(cells[q], slots[q], q * 22);
    }
  }

  function startShuffle() {
    pickPhase = 'shuffle';
    var rounds = 9, per = 150;
    for (var r = 0; r < rounds; r++) {
      pickLater((function () {
        return function () {
          if (Math.random() < 0.28) {
            /* 偶尔三张循环，比单纯对调更乱 */
            var p = [];
            while (p.length < 3) {
              var x = Math.floor(Math.random() * PICK_N);
              if (p.indexOf(x) < 0) p.push(x);
            }
            cycleThree(p[0], p[1], p[2]);
          } else {
            /* 一轮两组，第二组晚 28ms 起飞，避免整齐同步 */
            var a = Math.floor(Math.random() * PICK_N);
            var b = Math.floor(Math.random() * PICK_N);
            if (a === b) b = (b + 1 + Math.floor(Math.random() * (PICK_N - 1))) % PICK_N;
            swapPair(a, b, 0);
            var c = Math.floor(Math.random() * PICK_N);
            var d = Math.floor(Math.random() * PICK_N);
            if (c !== d) swapPair(c, d, 28);
          }
        };
      })(), r * per);
    }
    pickLater(function () {
      pickPhase = 'ready';
      pickSetSub(PICK_SUB_READY);
      pickSetX('点红包即可拆开 · 按 <b>Esc</b> 先不拆');
      for (var i = 0; i < pickCells.length; i++) pickCells[i].classList.add('ready');
    }, rounds * per + 300);
  }

  function hidePicker() {
    pickClear();
    pickPhase = 'idle';
    pickSetX('');
    pickWrap.classList.remove('in');
    setTimeout(function () { pickWrap.classList.remove('on'); }, 260);
  }

  function choose(el) {
    if (done(TREE)) { toast('这份礼物已经拆过啦 🎁'); hidePicker(); openFlag = false; return; }
    pickPhase = 'picked';
    pickClear();
    pickSetX('');

    var amount = pick();
    var txt = amount.toFixed(2).replace(/\.?0+$/, '');
    /* 抽中的这张：牌面换成真实结果，再翻回来 —— 洗牌已经把位置打乱，
       所以这里翻出来的就是"你摸到的那张"，不会和刚才亮的档位对不上 */
    var amt = el.querySelector('.rp-amt');
    if (amt) amt.innerHTML = txt + '<i>元</i>';
    var tag = el.querySelector('.rp-tag');
    if (tag) tag.textContent = '你摸到的';
    var jp = el.querySelector('.rp-jp');
    if (jp) jp.parentNode.removeChild(jp);

    for (var i = 0; i < pickCells.length; i++) {
      if (pickCells[i] !== el) { pickCells[i].classList.remove('ready'); pickCells[i].classList.add('gone'); }
    }
    el.classList.remove('ready');
    el.classList.remove('down');
    el.classList.add('win');

    set(K_DONE + TREE, '1');
    set(K_ALL, drawnCount());
    last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE, title: pendingTitle };
    saveTicket();
    setTimeout(function () { hidePicker(); show(amount, pendingTitle); }, 900);
  }
