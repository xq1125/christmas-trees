/*
 * 实测 ycx.html 夜空「袁晨曦」星群的三层交互 + 多种点击效果。
 * 用 headless 真实页面 + 派发 pointermove / pointerdown 事件验证。
 *
 * 三层：① 靠近唤醒（非对称缓动）② 划过轻推（弹簧回位 + 硬上限）
 *       ③ 点击名字 → 从 5 种效果里随机挑一种（不连续重复）：
 *          A 沿笔画传光（原有）/ B 流星扫过 / C 涟漪扩散 / D 星座连线自绘 / E 群星呼吸，
 *          每种都接同一套祝福浮字，并且都必须完全复原。
 *
 * 两条硬规矩（都是用户点名要的，改坏了要被这里抓住）：
 *   ⑨ 一次交互的总时长：从点击那一刻到「效果本体 + 全部余辉 + 祝福浮字」彻底归零、
 *      画面恢复静止，五种效果各自都必须 ≤ 3.0 秒。浮字在效果走到 70% 时就起跳（重叠，
 *      不是接在后面），所以链路 = max(本体+余辉, 浮字起点+浮字时长)，而不是两者相加。
 *   ⑩ 星位必须抖出网格：量「行列对齐度」（点阵对格距的空间自相关），并现场算一个
 *      正对照 —— 把每颗星吸附回它自己的格心，就是改动前那幅钻石画，应当 ≈ 1.000。
 *      同时守住抖动不能把字形抖散、不能扎堆，以及 ⑪ 抖动是确定性伪随机（resize 重算
 *      逐位一致，不洗牌、不闪烁）。
 *
 * 为什么不是「等时间自然走到」：本项目已查实 headless 的 --virtual-time-budget 几乎不泵
 * rAF（实测只有 2~6 帧），靠 setTimeout 卡时间根本走不到「效果完成」「祝福淡出」这些阶段。
 * 所以状态推进统一走页面里的 window.namestarDebug(dt) 探针手动走帧（页面自身调用时不传参，
 * 行为完全不变），结果写进 document.title 用 --dump-dom 读回。
 * 指定效果用 window.namestarForceFx(k)（-1 取消），随机轮换本身不受影响。
 *
 * 用法：node tools/test-namestar-touch.js [页面文件名，默认 ycx.html]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const target = process.argv[2] || 'ycx.html';

const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = { err: '' };
    var cv = document.querySelector('canvas');
    function D(dt) { try { return window.namestarDebug(dt); } catch (e) { out.err += 'dbg:' + e.message + ';'; return null; } }
    function fire(type, x, y) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 7, pointerType: 'mouse', isPrimary: true,
          button: 0, buttons: (type === 'pointerup' || type === 'pointerout') ? 0 : 1
        }));
      } catch (e) { out.err += 'evt:' + e.message + ';'; }
    }
    function steps(k) { var last = null; for (var i = 0; i < k; i++) last = D(0.016); return last; }
    // 点击名字并一路跑到「画面完全恢复静止」：记下浮字起跳那一帧与链路归零那一帧
    function runOnce(x, y, cap) {
      var s;
      fire('pointermove', x, y);
      fire('pointerdown', x, y);
      fire('pointerup', x, y);
      var r = { efx: -1, frames: 0, bless: false, btext: '', globe: 0, lit: 0, glow: 0,
                lineA: 0, bre: 0, mcnt: 0, rings: 0, headMin: 1e9, headMax: -1e9, run: false,
                resid: 0, posErr: 0, lightMax: 0, cur: 0, blessAt: -1, staticAt: -1 };
      var guard = 0;
      while (guard++ < (cap || 420)) {
        s = D(0.016);
        if (!s) break;
        r.frames++;
        if (r.efx < 0 && s.efx >= 0) { r.efx = s.efx; r.key = s.efxKey; }
        if (s.run >= 0) r.run = true;
        if (s.globeSpeed > r.globe) r.globe = s.globeSpeed;
        if (s.lit > r.lit) r.lit = s.lit;
        if (s.glow > r.glow) r.glow = s.glow;
        if (s.lineA > r.lineA) r.lineA = s.lineA;
        if (s.bre > r.bre) r.bre = s.bre;
        if (s.mcnt > r.mcnt) r.mcnt = s.mcnt;
        if (s.cur > r.cur) r.cur = s.cur;
        if (s.headX < r.headMin) r.headMin = s.headX;
        if (s.headX > r.headMax) r.headMax = s.headX;
        if (s.bless >= 0) { r.bless = true; if (s.btext) r.btext = s.btext; if (r.blessAt < 0) r.blessAt = r.frames; }
        /* 「完全静止」= 没有在跑的效果、没有笔画波前、整片提亮与逐星冲高/余亮都落到硬 0、
         * 新增效果字段全为 0、祝福浮字也淡出收干净。光标唤醒层（①②）跟着光标走，
         * 不属于这条点击链路，另有断言在挪开光标之后核对它归零。 */
        if (r.efx >= 0 && s.efx < 0 && s.run < 0 && s.glow === 0 && s.lightMax === 0 &&
            s.fxResid === 0 && s.bless < 0) { r.staticAt = r.frames; break; }
      }
      // 收尾：光标挪开，等所有状态落干
      fire('pointermove', 1268, 888);
      fire('pointerout', 1268, 888);
      var t = steps(300);
      if (t) { r.resid = t.fxResid; r.posErr = t.posErr; r.lightMax = t.lightMax;
               r.awake = t.awakeMax; r.off = t.offMax; r.run2 = t.run; r.efx2 = t.efx;
               r.bless2 = t.bless; }
      return r;
    }

    var d0 = D();
    if (!d0 || !d0.n) { document.title = JSON.stringify({ err: '星群没生成' }) + ' ## fail'; return; }
    var box = d0.box;
    out.n = d0.n; out.rad = d0.rad; out.maxOff = d0.maxOff; out.sp = d0.sp; out.box = box.map(Math.round);
    out.baseAwake = d0.awakeAvg; out.baseAwakeMax = d0.awakeMax;
    out.baseLight = d0.lightMax; out.basePosErr = d0.posErr;
    out.baseResid = d0.fxResid; out.pcnt = d0.pcnt;
    out.baseGlobe = d0.globeSpeed;

    var cxm = box[0] + box[2] / 2, cym = box[1] + box[3] / 2;
    var farX = Math.min(1268, box[0] + box[2] + 430), farY = Math.min(888, box[1] + box[3] + 430);

    // —— ① 靠近唤醒：必须「逐渐」亮起来，不能一帧到位 ——
    fire('pointermove', cxm, cym);
    var one = D(0.016);                       // 只走 1 帧
    out.jump1 = one ? one.awakeMax : -1;      // 应该只是小幅上升
    var near = steps(70);                     // 再走 70 帧到平衡
    out.nearAwakeMax = near ? near.awakeMax : -1;
    out.nearAwakeAvg = near ? near.awakeAvg : -1;
    out.nearOff = near ? near.offMax : -1;

    // —— ② 离开：平滑回落到接近 0，弹簧把星推回采样点 ——
    fire('pointermove', farX, farY);
    fire('pointerout', farX, farY);
    var q1 = steps(6);                        // 刚离开几帧：还没暗到底（证明是渐变不是突变）
    out.leaveAwakeMax6 = q1 ? q1.awakeMax : -1;
    var far = steps(260);
    out.afterAwakeMax = far ? far.awakeMax : -1;
    out.afterAwakeAvg = far ? far.awakeAvg : -1;
    out.afterOff = far ? far.offMax : -1;

    // —— ③ 笔画传播顺序本身：只在初始化算一次，必须「紧挨着走」而不是随机乱跳 ——
    var o = null;
    try { o = window.namestarOrder(); } catch (e) { out.err += 'ord:' + e.message + ';'; }
    if (o && o.n) {
      var n = o.n, sp = o.sp, k, i, j;
      function stepStats(list) {
        var arr = [], short = 0, mx = 0, sum = 0;
        for (var t = 0; t + 1 < list.length; t++) {
          i = list[t]; j = list[t + 1];
          var d = Math.sqrt((o.sx[i] - o.sx[j]) * (o.sx[i] - o.sx[j]) + (o.sy[i] - o.sy[j]) * (o.sy[i] - o.sy[j]));
          arr.push(d); sum += d; if (d > mx) mx = d;
          if (d <= sp * 2.2) short++;
        }
        arr.sort(function (a, b) { return a - b; });
        return { mean: sum / arr.length, p90: arr[Math.floor(arr.length * 0.9)],
                 max: mx, shortFrac: short / arr.length };
      }
      out.ordStep = stepStats(o.ord);
      // 随机顺序做对照：同样统计一遍，看「沿笔画」到底比乱跳好多少
      var rnd = o.ord.slice();
      for (t = rnd.length - 1; t > 0; t--) { var r2 = (Math.random() * (t + 1)) | 0, tmp = rnd[t]; rnd[t] = rnd[r2]; rnd[r2] = tmp; }
      out.randStep = stepStats(rnd);
      // 三段（三个字）的平均 x 必须严格递增 —— 整体是从左到右点过去的
      var th = [];
      for (var g = 0; g < 3; g++) {
        var a = Math.floor(n * g / 3), b = Math.floor(n * (g + 1) / 3), s = 0;
        for (k = a; k < b; k++) s += o.sx[o.ord[k]];
        th.push(s / Math.max(1, b - a));
      }
      out.thirdsX = th.map(function (v) { return Math.round(v); });
      // 三段（三个字）的平均 y 也必须递增 —— 自上而下
      var th2 = [];
      for (g = 0; g < 3; g++) {
        var a2 = Math.floor(n * g / 3), b2 = Math.floor(n * (g + 1) / 3), s2 = 0;
        for (k = a2; k < b2; k++) s2 += o.sy[o.ord[k]];
        th2.push(s2 / Math.max(1, b2 - a2));
      }
      out.thirdsY = th2.map(function (v) { return Math.round(v); });

      /* —— 行列对齐度（「钻石画 / LED 点阵」的客观指标，思路同 hjy 的 nameglow）——
       * 量点阵对屏幕格距 sp 的空间自相关：align = max(|mean e^(2πi·x/sp)|, 同样 y 方向)。
       * 星位落在网格上 → 1.000；抖开 ≥0.5 格 → 远小于 1（±j 格均匀抖动的理论值是
       * |sin(2πj)/2πj|）。正对照不靠理论值：直接把每颗星吸附回「它自己的格心」，
       * 那正是改动前那幅钻石画，现场算出来应当 ≈ 1.000，指标本身因此才是标定过的。 */
      function alignOf(xs, ys, sp2) {
        if (!xs || xs.length < 40) return 0;
        var sx = 0, sy = 0, cx = 0, cy = 0;
        for (var z = 0; z < xs.length; z++) {
          sx += Math.cos(6.283185307 * xs[z] / sp2); sy += Math.sin(6.283185307 * xs[z] / sp2);
          cx += Math.cos(6.283185307 * ys[z] / sp2); cy += Math.sin(6.283185307 * ys[z] / sp2);
        }
        var rx = Math.sqrt(sx * sx + sy * sy) / xs.length, ry = Math.sqrt(cx * cx + cy * cy) / xs.length;
        return Math.max(rx, ry);
      }
      out.align = +alignOf(o.sx, o.sy, sp).toFixed(4);
      out.alignSnap = +alignOf(o.hx, o.hy, sp).toFixed(4);
      // 抖动不能把字形抖散：每颗星离「它自己那一格墨」有多远
      var hm = 0, over1 = 0;
      for (var z2 = 0; z2 < n; z2++) {
        var hd = Math.sqrt(Math.pow(o.sx[z2] - o.hx[z2], 2) + Math.pow(o.sy[z2] - o.hy[z2], 2));
        if (hd > hm) hm = hd;
        if (hd > sp) over1++;
      }
      out.homeMax = +(hm / sp).toFixed(3); out.homeOver1 = over1;
      // 扎堆检查：全体最近邻里最小的那个（相对星间距）
      var nn = 1e9;
      for (var a3 = 0; a3 < n; a3++) {
        var best2 = 1e9;
        for (var b3 = 0; b3 < n; b3++) {
          if (a3 === b3) continue;
          var ddx3 = o.sx[a3] - o.sx[b3], ddy3 = o.sy[a3] - o.sy[b3], dd3 = ddx3 * ddx3 + ddy3 * ddy3;
          if (dd3 < best2) best2 = dd3;
        }
        if (best2 < nn) nn = best2;
      }
      out.nnMinKSp = +(Math.sqrt(nn) / sp).toFixed(3);
      // 大小层次：幂律长尾要保留（最亮最大的那颗 vs 中位）
      out.spCells = sp;
    }

    // —— ④ 点击名字外的空白夜空：不该开始任何效果 ——
    fire('pointerdown', farX, farY);
    fire('pointerup', farX, farY);
    var fd = D();
    out.farRun = !!(fd && (fd.run >= 0 || fd.efx >= 0));

    // —— ⑤ 效果 A：指定「沿笔画传光」，点在第一颗（笔画起手那颗星）上 ——
    var head = o.ord[0];
    var hx0 = o.sx[head], hy0 = o.sy[head];
    try { window.namestarForceFx(0); } catch (e) { out.err += 'force:' + e.message + ';'; }
    fire('pointermove', hx0, hy0);
    fire('pointerdown', hx0, hy0);
    var bd = D();
    out.sawRun = !!(bd && bd.run >= 0);
    out.aEfx = bd ? bd.efx : -1;
    out.startStar = bd ? bd.startStar : -1;
    out.startIsHead = bd ? (bd.startStar === head) : false;
    out.runGlobe = bd ? bd.globeSpeed : 999;
    out.runDur = bd ? bd.runDur : 0;
    out.noteEvery = bd ? bd.noteEvery : 0;
    out.notes = bd ? bd.notes : 0;
    fire('pointerup', hx0, hy0);

    // 逐帧走完整段传光：记录波前、点亮数、以及「最后点亮的那颗星是不是 seq[cur-1]」
    var o2 = window.namestarOrder();
    var seqOK = true, seqSamples = 0, maxGlobe = 0, litPeak = 0, frames = 0;
    var headX = [], headT = [], sawBless = false, blessText = '', blessFrames = 0, guard = 0;
    var fullAt = -1, glowPeak = 0, onPeak = 0;
    var pkBack = 0, lastPk = -1, finalPk = -1, nplayed = 0, scaleLen = 0, pkSeen = [];
    while (guard++ < 500) {
      var s = D(0.016);
      if (!s) break;
      frames++;
      if (s.globeSpeed > maxGlobe) maxGlobe = s.globeSpeed;
      if (s.lit > litPeak) litPeak = s.lit;
      if (s.onCount > onPeak) onPeak = s.onCount;
      if (s.glow > glowPeak) glowPeak = s.glow;
      if (s.cur > 0 && s.lastStar !== o2.seq[s.cur - 1]) seqOK = false;
      if (s.cur > 0) seqSamples++;
      if (s.npk >= 0) {
        if (s.npk < lastPk) pkBack++;          // 音阶只许往上爬，不许往回掉
        lastPk = s.npk; finalPk = s.npk; nplayed = s.nplayed; scaleLen = s.scaleLen;
        if (pkSeen.indexOf(s.npk) < 0) pkSeen.push(s.npk);
      }
      if (s.run >= 0 && s.wf > 1) {
        if (frames % 6 === 0) { headX.push(s.headX); headT.push(s.wf / s.n); }
      }
      if (fullAt < 0 && s.run < 0 && s.bless >= 0) fullAt = frames;
      if (s.bless >= 0) { sawBless = true; if (s.btext) blessText = s.btext; blessFrames++; }
      if (sawBless && blessFrames > 40) break;
    }
    out.seqOK = seqOK; out.seqSamples = seqSamples;
    out.maxGlobe = maxGlobe; out.litPeak = litPeak; out.glowPeak = glowPeak; out.onPeak = onPeak;
    out.fullFrames = fullAt; out.fullSec = fullAt * 0.016;
    out.pkBack = pkBack; out.finalPk = finalPk; out.nplayed = nplayed;
    out.scaleLen = scaleLen; out.pkSpan = pkSeen.slice().sort(function(a,b){return a-b;});
    // 波前 x 是否整体向右（起点在最左，所以传完应该跑到最右附近）
    var hxFirst = headX[0], hxLast = headX[headX.length - 1];
    var back = 0;
    for (var z = 1; z < headX.length; z++) if (headX[z] < headX[z - 1] - box[2] * 0.10) back++;
    out.headFirstX = Math.round(hxFirst); out.headLastX = Math.round(hxLast);
    out.headBackSteps = back; out.headSamples = headX.length;
    var q4 = Math.max(1, Math.floor(headX.length / 4)), sA = 0, sB = 0;
    for (z = 0; z < q4; z++) sA += headX[z];
    for (z = headX.length - q4; z < headX.length; z++) sB += headX[z];
    out.headProg = Math.round(sB / q4 - sA / q4);
    // 点亮先后 vs「从左到右」的坐标排序一致性（Kendall 式：隔 1/4 程的一对里后者更靠右的比例）
    if (o && o.n) {
      var gap = (o.n / 4) | 0, ag = 0, tt = 0, a3, iA, iB;
      for (a3 = 0; a3 + gap < o.n; a3++) {
        iA = o.ord[a3]; iB = o.ord[a3 + gap]; tt++;
        if (o.sx[iB] > o.sx[iA]) ag++;
      }
      out.orderAgree = ag / tt;
      var rr = o.ord.slice();
      for (var t9 = rr.length - 1; t9 > 0; t9--) {
        var r9 = (Math.random() * (t9 + 1)) | 0, tp = rr[t9]; rr[t9] = rr[r9]; rr[r9] = tp;
      }
      var ag2 = 0, tt2 = 0;
      for (a3 = 0; a3 + gap < o.n; a3++) {
        var iC = rr[a3], iD = rr[a3 + gap]; tt2++;
        if (o.sx[iD] > o.sx[iC]) ag2++;
      }
      out.randAgree = ag2 / tt2;
    }
    out.sawBless = sawBless; out.blessText = blessText;

    // —— ⑥ 传完之后：先把光标挪开（挪开之后 ① ② 也该回位），再核对完全复原 ——
    fire('pointermove', farX, farY);
    fire('pointerout', farX, farY);
    var tail = steps(400);
    var tail2 = steps(60);                      // 再走 60 帧：闪烁相位必须已经冻住（awake=0 就不再加）
    out.blessCleared = !!(tail && tail.bless < 0);
    out.residLight = tail ? tail.lightMax : -1;
    out.residGlow = tail ? tail.glow : -1;
    out.residSrc = tail ? tail.srcGlow : -1;
    out.residPos = tail ? tail.posErr : -1;
    out.residAwake = tail ? tail.awakeMax : -1;
    out.residOff = tail ? tail.offMax : -1;
    out.residRun = tail ? tail.run : -2;
    out.residEfx = tail ? tail.efx : -2;
    out.residFx = tail ? tail.fxResid : -1;
    out.apFrozen = (tail && tail2) ? Math.abs(tail.apSum - tail2.apSum) : -1;

    // —— ⑦ 五种效果逐个跑一遍：各自要有自己的样子，跑完都必须归零 + 出祝福 ——
    try { window.namestarForceFx(-1); } catch (e) {}
    out.perFx = [];
    var KEYS = ['A', 'B', 'C', 'D', 'E'];
    for (var e5 = 0; e5 < 5; e5++) {
      try { window.namestarForceFx(e5); } catch (e) { out.err += 'force:' + e.message + ';'; }
      var px5 = o.sx[o.ord[(e5 * 37) % o.n]], py5 = o.sy[o.ord[(e5 * 37) % o.n]];
      var r5 = runOnce(px5, py5, 460);
      r5.key = KEYS[e5];
      r5.sec = +(r5.blessAt * 0.016).toFixed(2);    // 浮字起跳那一帧（= 效果本体走到 blessAt）
      r5.chain = +(r5.staticAt * 0.016).toFixed(2); // 点击 → 画面完全恢复静止（整条链路）
      r5.total = r5.chain;
      out.perFx.push(r5);
    }

    // —— ⑧ 连点 20 次（不指定）：至少 4 种不同效果，且不许连续两次相同 ——
    var seq20 = [], g20 = 0, bless20 = 0;
    for (var c20 = 0; c20 < 20; c20++) {
      var idx = (c20 * 53 + 11) % o.n;
      var px20 = o.sx[idx], py20 = o.sy[idx];
      fire('pointermove', px20, py20);
      fire('pointerdown', px20, py20);
      fire('pointerup', px20, py20);
      var s20 = D(), gg = 0, sawB = false;
      while (gg++ < 420) {
        s20 = D(0.016);
        if (!s20) break;
        if (s20.globeSpeed > g20) g20 = s20.globeSpeed;
        if (s20.bless >= 0) sawB = true;
        if (s20.efx < 0 && s20.glow <= 0 && s20.lightMax === 0 && s20.fxResid === 0) break;
      }
      if (s20) seq20.push(s20.lastFx);
      if (sawB) bless20++;
      fire('pointermove', farX, farY);
      fire('pointerout', farX, farY);
      steps(320);                                 // 等这一轮的余辉与弹簧彻底落干再点下一次
    }
    out.seq20 = seq20;
    out.kinds20 = seq20.filter(function (v, ix) { return seq20.indexOf(v) === ix; }).length;
    var rep = 0;
    for (var w9 = 1; w9 < seq20.length; w9++) if (seq20[w9] === seq20[w9 - 1]) rep++;
    out.repeats20 = rep;
    out.bless20 = bless20;
    out.globe20 = g20;
    var dEnd = D();
    out.endResid = dEnd ? dEnd.fxResid : -1;
    out.endPos = dEnd ? dEnd.posErr : -1;
    out.endLight = dEnd ? dEnd.lightMax : -1;

    // —— ⑪ 确定性：星位必须来自确定性伪随机，resize 重算要逐位一致（不洗牌、不闪烁） ——
    // 页面内部函数不在全局（script#1 是 IIFE），所以只能派发 resize 让它自己重算一遍。
    var oR = null;
    try { window.dispatchEvent(new Event('resize')); } catch (e) { out.err += 'rsz:' + e.message + ';'; }
    try { oR = window.namestarOrder(); } catch (e) { out.err += 'ord2:' + e.message + ';'; }
    out.resizeN = oR ? oR.n : -1;
    out.resizeDiff = 0;
    if (oR && o && oR.n === o.n) {
      for (var zR = 0; zR < oR.n; zR++) {
        if (oR.sx[zR] !== o.sx[zR] || oR.sy[zR] !== o.sy[zR] ||
            oR.hx[zR] !== o.hx[zR] || oR.hy[zR] !== o.hy[zR]) out.resizeDiff++;
      }
    } else out.resizeDiff = -1;

    document.title = JSON.stringify(out) + ' ## ok';
  }, 1500);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_nst_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');

let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${process.env.TEMP}\\nst-${target}`,
    '--virtual-time-budget=20000', '--window-size=1280,900', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 80); } finally { fs.unlinkSync(tmp); }

let R = null, tag = '';
try {
  const i = title.lastIndexOf(' ## ');
  R = JSON.parse(title.slice(0, i)); tag = title.slice(i + 4);
} catch (e) { console.log(`✗ ${target}  →  ${title}`); process.exit(1); }

if (R.err) console.log('  页面报错: ' + R.err);

const os = R.ordStep || {}, rs = R.randStep || {};
const PF = R.perFx || [];
const byKey = {};
for (const p of PF) byKey[p.key] = p;
const checks = [
  ['星群已生成（星数不变）', R.n > 100 && R.n < 900, `n=${R.n} 颗，包围盒 ${JSON.stringify(R.box)}，星间距 ${R.sp.toFixed(1)}px，主角星 ${R.pcnt} 颗`],
  ['静止时 awake / 传光亮度 / 效果状态 ≈ 0', R.baseAwake < 0.02 && R.baseLight === 0 && R.basePosErr < 0.001 && R.baseResid === 0,
    `awake均值=${R.baseAwake.toFixed(4)}，lightMax=${R.baseLight}，位置误差=${R.basePosErr.toExponential(1)}px，效果残余=${R.baseResid}`],
  ['靠近是「逐渐」亮起来（不是突变）', R.jump1 >= 0 && R.jump1 < 0.55,
    `走 1 帧后最亮星 awake=${R.jump1.toFixed(3)}（<0.55）`],
  ['① 光标移到名字附近 → awake 明显升高', R.nearAwakeMax > 0.8 && R.nearAwakeAvg > 0.08,
    `最亮星 awakeMax=${R.nearAwakeMax.toFixed(3)}，均值=${R.nearAwakeAvg.toFixed(3)}，半径=${R.rad.toFixed(0)}px`],
  ['② 划过时星星被轻轻推开（幅度小、有硬上限）', R.nearOff > 0.5 && R.nearOff <= R.maxOff * 1.2 + 0.01,
    `最大位移=${R.nearOff.toFixed(2)}px ≤ 硬上限 ${R.maxOff.toFixed(2)}px`],
  ['① 离开后 awake 平滑回落（不是瞬间熄灭）', R.leaveAwakeMax6 > 0.15 && R.afterAwakeMax < 0.05,
    `离开 6 帧=${R.leaveAwakeMax6.toFixed(3)} → 260 帧后=${R.afterAwakeMax.toFixed(4)}`],
  ['② 弹簧把星推回采样点', R.afterOff < 0.15, `残余位移=${R.afterOff.toFixed(3)}px`],
  ['③ 笔画顺序是「紧挨着走」，不是随机乱跳', os.shortFrac > 0.85 && os.p90 <= R.sp * 2.6,
    `${(os.shortFrac * 100).toFixed(1)}% 的相邻间距 ≤ 2.2×星间距（P90=${os.p90.toFixed(1)}px=${(os.p90 / R.sp).toFixed(2)}格，均值=${os.mean.toFixed(1)}px）；同样统计随机顺序只有 ${(rs.shortFrac * 100).toFixed(1)}%（均值=${rs.mean.toFixed(1)}px）。星位抖开之后相邻星本来就比格心版远半格，阈值按 2.2/2.6 格放宽，靠的是与随机对照的悬殊差距`],
  ['③ 笔画顺序整体从左到右（三段平均 x 递增）', R.thirdsX && R.thirdsX[0] < R.thirdsX[1] && R.thirdsX[1] < R.thirdsX[2],
    `三个字分段平均 x = ${JSON.stringify(R.thirdsX)}`],
  ['③ 笔画顺序整体从上到下（三段平均 y 递增）', R.thirdsY && R.thirdsY[0] <= R.thirdsY[1] && R.thirdsY[1] <= R.thirdsY[2],
    `三个字分段平均 y = ${JSON.stringify(R.thirdsY)}`],
  ['④ 点击名字外空白夜空 → 不触发任何效果', R.farRun === false, `farRun=${R.farRun}`],
  ['⑤ 效果 A：点起手那颗星 → 进入传光，且它就是光的起点', R.sawRun === true && R.startIsHead === true && R.aEfx === 0,
    `sawRun=${R.sawRun}，efx=${R.aEfx}（A），startStar=${R.startStar}（=ord[0]）`],
  ['⑤ A 传播顺序 = 缓存的笔画顺序（逐帧核对 lastStar == seq[cur-1]）', R.seqOK === true && R.seqSamples > 60,
    `核对 ${R.seqSamples} 帧，全部吻合=${R.seqOK}`],
  ['⑤ A 波前整体从左扫到右（后 1/4 比前 1/4 平均右移）', R.headSamples > 8 && R.headProg > R.box[2] * 0.4,
    `波前 x：${R.headFirstX} → ${R.headLastX}，后 1/4 比前 1/4 平均右移 ${R.headProg}px（名字宽 ${R.box[2]}px；换字/换笔时回跳 ${R.headBackSteps}/${R.headSamples} 次属正常）`],
  ['⑤ A 点亮先后与「从左到右」坐标排序一致', R.orderAgree > 0.72,
    `隔 1/4 程的两颗星中后者更靠右的比例 = ${(R.orderAgree * 100).toFixed(1)}%（随机乱跳的对照 ${(R.randAgree * 100).toFixed(1)}%）`],
  ['⑤ A 传光本体压到 1.1~1.5 秒（原来 2.30 秒太长）', R.fullSec > 1.05 && R.fullSec < 1.55,
    `第 ${R.fullFrames} 帧传完 ≈ ${R.fullSec.toFixed(2)}s（配置 ${R.runDur.toFixed(2)}s）`],
  ['⑤ A 音阶跟着收紧：每 8~40 颗一个音、总共 10~24 个音（不许比画面还长）', R.noteEvery >= 8 && R.noteEvery <= 40 && R.notes >= 10 && R.notes <= 24,
    `每 ${R.noteEvery} 颗一个音，共 ${R.notes} 个音 ≈ ${(R.notes / R.fullSec).toFixed(1)} 音/秒（音高沿 namestarSCALE 逐级升高）`],
  ['⑤ A 旋律真的从头爬到顶（不是开头就冲顶、后面全是同一个音）',
    R.pkBack === 0 && R.finalPk === R.scaleLen - 1 && R.nplayed === R.notes && R.pkSpan.length === R.scaleLen,
    `发音 ${R.nplayed}/${R.notes} 个，音级爬过 ${JSON.stringify(R.pkSpan)}（0→${R.finalPk}），中途回落 ${R.pkBack} 次`],
  ['⑤ A 整片都传到了，传完瞬间同时亮一下', R.glowPeak > 0.9 && R.onPeak >= R.n * 0.99,
    `glow 峰值=${R.glowPeak.toFixed(3)}，全程点亮过 ${R.onPeak}/${R.n} 颗（同帧余亮峰值 ${R.litPeak} 颗：尾巴随 afDecay 一起收紧了，不再靠「全都还亮着」证明传过）`],
  ['⑤ 点名字没有触发摇球（球速量很小）', R.runGlobe < 3 && R.maxGlobe < 3,
    `globeSpeed 峰值=${R.maxGlobe.toFixed(3)}`],
  ['⑥ 传完后祝福浮字出现过（取自已有文案池）', R.sawBless === true && R.blessText.length > 0, `「${R.blessText}」`],
  ['⑥ 祝福淡出后自动收干净', R.blessCleared === true, `blessCleared=${R.blessCleared}`],
  ['⑥ 传完后所有星完全回到原始状态（亮度硬 0、位置误差 ≈ 0）',
    R.residLight === 0 && R.residGlow === 0 && R.residSrc === 0 && R.residPos < 0.001 && R.residRun === -1,
    `冲高+余亮=${R.residLight}，整片提亮=${R.residGlow}，起点=${R.residSrc}，位置误差=${R.residPos.toExponential(1)}px，run=${R.residRun}`],
  ['⑥ 复原后 awake/偏移 ≈ 0，且闪烁相位不再漂移',
    R.residAwake < 0.05 && R.residOff < 0.15 && R.apFrozen < 1e-4 && R.residEfx === -1 && R.residFx === 0,
    `awakeMax=${R.residAwake.toFixed(4)}，残余位移=${R.residOff.toFixed(4)}px，60 帧内相位变化=${R.apFrozen.toExponential(1)}，efx=${R.residEfx}，效果残余=${R.residFx}`],

  // —— ⑦ 五种效果各自成立 ——
  ['⑦ 五种效果都能跑起来（efx 依次是 0~4）', PF.length === 5 && PF.every((p, i) => p.efx === i),
    PF.map(p => `${p.key}:efx${p.efx}`).join(' ')],
  ['⑦ 浮字与效果重叠：每种都在本体走到 ~70% 时就起浮字（0.5~1.1 秒之间，不再串行等效果跑完）',
    PF.every(p => p.sec > 0.5 && p.sec < 1.1),
    PF.map(p => `${p.key} 浮字第 ${p.sec}s 起`).join(' ') + '（效果本体 A1.31/B1.05/C≈1.15/D1.10/E1.20 秒）'],
  ['⑦ 每种效果跑完都出现了祝福浮字', PF.every(p => p.bless && p.btext.length > 0),
    PF.map(p => `${p.key}「${p.btext}」`).join(' ')],
  ['⑦ 每种效果跑完位置/亮度/相位/新增字段全部归零',
    PF.every(p => p.posErr < 0.001 && p.lightMax === 0 && p.resid === 0 && p.efx2 === -1 && p.run2 === -1 && p.awake < 0.05 && p.off < 0.15),
    PF.map(p => `${p.key}: 位置${p.posErr.toExponential(1)}px 亮度${p.lightMax} 效果残余${p.resid} awake${(p.awake || 0).toFixed(3)}`).join(' ')],
  ['⑦ 五种效果互不相同（各自有独有的可见特征）',
    !!byKey.A && byKey.A.run === true &&
    !!byKey.B && byKey.B.mcnt >= 12 && (byKey.B.headMax - byKey.B.headMin) > R.box[2] * 0.9 &&
      byKey.B.lit > R.n * 0.15 && byKey.B.lit < R.n * 0.95 &&
    !!byKey.C && byKey.C.lit > R.n * 0.9 && byKey.C.run === false &&
    !!byKey.D && byKey.D.lineA > 0.9 && byKey.D.cur >= 8 && byKey.D.lit < R.n * 0.9 &&
    !!byKey.E && byKey.E.bre > 0.85 && byKey.E.lit === 0,
    `A 传光波前=${byKey.A ? byKey.A.run : '?'}；B 尾迹采样=${byKey.B ? byKey.B.mcnt : '?'} 颗、横扫 ${(byKey.B ? byKey.B.headMax - byKey.B.headMin : 0).toFixed(0)}px（名字宽 ${R.box[2]}px）；` +
    `C 点亮=${byKey.C ? byKey.C.lit : '?'}/${R.n} 且无笔画波前；D 连线 alpha=${byKey.D ? byKey.D.lineA.toFixed(2) : '?'} 连了 ${byKey.D ? byKey.D.cur : '?'} 颗主角星（骨架 ${R.pcnt} 颗）；` +
    `E 呼吸峰值=${byKey.E ? byKey.E.bre.toFixed(2) : '?'} 且不逐颗点亮`],
  ['⑦ 任何效果都不把星星弹开（点亮数峰值 ≤ 全部、位移峰值 ≤ 硬上限）',
    PF.every(p => p.lit <= R.n && p.off <= R.maxOff * 1.2 + 0.01),
    PF.map(p => `${p.key}: 峰值点亮${p.lit}/${R.n}，位移${(p.off || 0).toFixed(2)}px`).join(' ')],

  // —— ⑧ 随机轮换 ——
  ['⑧ 连点 20 次至少出现 4 种不同效果', R.kinds20 >= 4, `20 次里出现了 ${R.kinds20} 种：${JSON.stringify(R.seq20)}`],
  ['⑧ 连点 20 次没有连续两次相同', R.repeats20 === 0, `相邻重复 ${R.repeats20} 次`],
  ['⑧ 连点 20 次每次都浮出祝福', R.bless20 >= 18, `${R.bless20}/20 次看到祝福浮字`],
  ['⑧ 连点 20 次全程没触发摇球', R.globe20 < 3, `globeSpeed 峰值=${R.globe20.toFixed(3)}`],
  ['⑧ 连点 20 次之后仍然完全复原', R.endResid === 0 && R.endPos < 0.001 && R.endLight === 0,
    `效果残余=${R.endResid}，位置误差=${R.endPos.toExponential(1)}px，亮度残余=${R.endLight}`],

  // —— ⑨ 一次交互的总时长：用户明确要求「特效不要超过三秒」 ——
  ['⑨ 五种效果各自「点击 → 画面完全恢复静止」都 ≤ 3.0 秒（含浮字与全部余辉）',
    PF.length === 5 && PF.every(p => p.staticAt > 0 && p.chain <= 3.0),
    PF.map(p => `${p.key}=${p.chain}s`).join(' ') +
    ` ｜ 上限 3.00s；实测帧数 ${PF.map(p => p.staticAt).join('/')}（16ms/帧）` +
    ` ｜ 改动前 A4.38 / B3.36 / C4.02 / D3.49 / E3.79s`],
  ['⑨ 而且不是靠「提前掐断」压下来的：链路里效果与浮字都真的跑完了',
    PF.every(p => p.bless && p.btext.length > 0 && p.staticAt > p.blessAt && p.chain > p.sec),
    PF.map(p => `${p.key} 浮字 ${p.blessAt} 帧起、${p.staticAt} 帧收干`).join(' ')],

  // —— ⑩ 星位抖动：看不出行列，字形不散 ——
  ['⑩ 行列对齐度远低于网格（不是钻石画 / LED 点阵）', R.align < 0.35 && R.alignSnap > 0.95,
    `抖动后 align=${R.align.toFixed(3)}；正对照「吸附回自己格心」align=${R.alignSnap.toFixed(3)}（网格端 = 1.000，改动前实测 0.969）`],
  ['⑩ 抖动没把字形抖散：每颗星离自己那一格墨 ≤ 1.1 格', R.homeMax <= 1.1 && R.homeOver1 <= R.n * 0.05,
    `最远 ${R.homeMax} 格（沿笔画 0.62 / 垂直 0.38 格 + 松弛夹紧 driftK=1.05），超过 1 整格的只有 ${R.homeOver1}/${R.n} 颗，而且每一颗都还在墨迹里（拒绝采样保证）`],
  ['⑩ 星与星不扎堆：全体最近邻 ≥ 0.30 倍星间距', R.nnMinKSp >= 0.3,
    `最近邻 ${R.nnMinKSp}×sp = ${(R.nnMinKSp * R.sp).toFixed(2)}px（sp=${R.sp.toFixed(2)}px）`],

  // —— ⑪ 确定性：抖动不许是 Math.random ——
  ['⑪ resize 重算之后星位逐位一致（不洗牌、不闪烁，同一页面渲染两次同图）',
    R.resizeDiff === 0 && R.resizeN === R.n,
    `重算 ${R.resizeN} 颗星，坐标（含格心）差异 ${R.resizeDiff} 处`],
];

console.log(`\n=== ${target} 星群交互（headless 真实页面 + pointer 事件） ===`);
let bad = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}  →  ${detail}`);
}
console.log(bad ? `\n${bad} 项不通过` : '\n星群交互全部通过：唤醒平滑渐亮渐暗、轻推弹簧回位、点击随机轮换五种效果（传光/流星/涟漪/连线/呼吸）且互不重复，每种从点击到画面完全静止都 ≤3 秒（浮字与效果重叠），星位抖出网格且确定性可重算，全部完全复原，不抢摇球与点选物件');
process.exit(bad ? 1 : 0);
