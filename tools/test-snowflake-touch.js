/*
 * 实测 djl.html 夜空「董杰琳」雪花署名的三层交互 —— 主题「霜与风」。
 *   ① 靠近唤醒（非对称缓动：上升快 11/s、下降慢 3/s）
 *   ② 划过起风（偏移硬上限 7px + 弹簧回位，ζ≈0.41 轻微过冲）
 *   ③ 点击结霜（沿落点图 Dijkstra 最短路蔓延，逐帧核对先后顺序与距离排序的一致性）
 *   ④ 结霜时摘下 6~12 片小雪片下飘淡出
 *
 * 用 headless 真实页面 + 派发真实 pointer 事件，结果写进 document.title 用 --dump-dom 读回。
 * 为什么手动走帧：本项目已查实 headless 的 --virtual-time-budget 实测只泵 2~6 帧 rAF，
 * 靠时间自然推进根本走不到「霜花蔓延完成」「小雪片飘完」这些阶段，所以状态推进统一走
 * 页面自带的 window.snowflakeDbg(dt) 探针（页面自身从不调用它，行为完全不受影响）。
 * 另外合成 PointerEvent 没有活动指针，canvas.setPointerCapture 会抛 NotFoundError 打断
 * 页面自己的 pointerdown 处理器，所以探针里把它换成空函数 —— 只 stub 这一句无关断言的
 * 原生调用，页面逻辑一律走真实代码。
 *
 * 用法：node tools/test-snowflake-touch.js [页面文件名，默认 djl.html]
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const target = process.argv[2] || 'djl.html';
const winSize = process.argv[3] || '1280,900';

const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = { err: '' };
    var cv = document.getElementById('scene');
    if (!window.snowflakeDbg) { document.title = JSON.stringify({ err: '没有 snowflakeDbg 探针' }) + ' ## fail'; return; }
    try { cv.setPointerCapture = function () {}; cv.releasePointerCapture = function () {}; } catch (e) { out.err += 'cap:' + e.message + ';'; }
    function D(dt) { try { return window.snowflakeDbg(dt); } catch (e) { out.err += 'dbg:' + e.message + ';'; return null; } }
    function fire(type, x, y, id, ptype) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: id || 7, pointerType: ptype || 'mouse', isPrimary: true,
          button: 0, buttons: (type === 'pointerup' || type === 'pointercancel' ||
                               type === 'pointerout' || type === 'pointerleave') ? 0 : 1
        }));
      } catch (e) { out.err += 'evt:' + e.message + ';'; }
    }
    function steps(k) { var last = null; for (var i = 0; i < k; i++) last = D(0.016); return last; }
    function arr(a) { return Array.prototype.slice.call(a, 0, a.length); }
    function toastTxt() { var t = document.getElementById('toast'); return t ? t.textContent : ''; }

    // —— 0) 静止基线：一个交互字段都不许是活的，新增绘制必须为 0 ——
    var d0 = D(0);
    if (!d0 || !d0.n) { document.title = JSON.stringify({ err: '雪花没烘出来（n=' + (d0 ? d0.n : '?') + '）' }) + ' ## fail'; return; }
    out.n = d0.n; out.live = d0.live; out.dust = d0.dust; out.drop = d0.drop;
    out.rad = 96; out.cap = d0.offCap; out.box = d0.box.map(Math.round);
    out.baseWake = d0.wakeMax; out.baseOff = d0.offMax; out.baseFrost = d0.frostOn;
    out.baseDraws = d0.draws; out.baseAct = d0.actAny; out.baseShed = d0.shed;
    var gx0 = arr(d0.sx), gy0 = arr(d0.sy), gf0 = arr(d0.fam), gs0 = arr(d0.sz);

    var bx0 = d0.box[0], by0 = d0.box[1], bx1 = d0.box[2], by1 = d0.box[3];
    var cxm = Math.round((bx0 + bx1) / 2), cym = Math.round((by0 + by1) / 2);
    /* 远离点：既要在唤醒半径（96px）之外，又不能出画 */
    var farX = Math.min(Math.round(bx1 + 520), Math.round(window.innerWidth * 0.93));
    var farY = Math.min(Math.round(by1 + 420), Math.round(window.innerHeight * 0.93));
    out.far = [farX, farY];
    out.farDist = Math.round(Math.sqrt(Math.pow(farX - cxm, 2) + Math.pow(farY - cym, 2)));
    out.vp = [window.innerWidth, window.innerHeight];

    // —— ① 靠近：必须「逐渐」亮起来，不能一帧到位 ——
    fire('pointermove', cxm, cym);
    var one = D(0.016);
    out.jump1 = one ? one.wakeMax : -1;
    var near = steps(70);
    out.nearWakeMax = near.wakeMax; out.nearWakeAvg = near.wakeAvg;
    out.nearWakeN = near.wake.filter(function (v) { return v > 0.05; }).length;
    out.nearDraws = near.draws; out.nearAct = near.actAny;
    out.nearOff = near.offMax;                 // 悬停不动不该起风

    // —— ① 离开：平滑回落（不是瞬间熄灭），最终归零 ——
    fire('pointermove', farX, farY);
    var q6 = steps(6);
    out.leave6 = q6.wakeMax;                   // 刚走 6 帧：还没暗到底
    var far = steps(240);
    out.afterWake = far.wakeMax; out.afterOff = far.offMax;
    out.afterAct = far.actAny; out.afterDraws = far.draws;

    // —— ② 划过：每帧 45px 横扫过名字，偏移升高但不许越过硬上限 ——
    var sx = Math.max(24, Math.round(bx0 - 70)), sy = cym;
    fire('pointermove', sx, sy); D(0.016);
    var swipeOff = 0, overCap = 0;
    for (var i = 1; i <= 16; i++) {
      fire('pointermove', sx + i * 45, sy);
      var s = D(0.016);
      if (!s) break;
      if (s.offMax > swipeOff) swipeOff = s.offMax;
      if (s.offMax > s.offCap + 0.001) overCap++;
    }
    out.swipeOff = swipeOff; out.overCap = overCap;
    var back = steps(300);
    out.residOff = back.offMax; out.residWake = back.wakeMax;

    // —— ③ 点击名字外空白：不该起霜 ——
    fire('pointerdown', farX, farY, 5);
    fire('pointerup', farX, farY, 5);
    var fo = D(0);
    out.farFrost = !!(fo && fo.frostOn);
    out.farToast = toastTxt();

    // —— ③ 点击名字左端：进入结霜，逐帧记录波前（选左端是因为从中间点会向两侧
    //     对称扩散，"沿笔画"和"按半径"两种顺序在坐标上分不开，看不出蔓延方向）——
    var kxm = Math.round(bx0 + 34), kym = cym;
    fire('pointermove', kxm, kym); steps(4);
    fire('pointerdown', kxm, kym, 7);
    var bd = D(0);
    fire('pointerup', kxm, kym, 7);
    var ad = D(0);
    out.clickFrost = !!(ad && ad.frostOn);
    out.clickShed = ad ? ad.shed : -1;
    out.clickSrc = ad ? ad.src : -1;
    out.clickSrcNear = ad ? (function () {
      var dx = gx0[ad.src] - kxm, dy = gy0[ad.src] - (kym - d0.bgY);
      return Math.round(Math.sqrt(dx * dx + dy * dy));
    })() : -1;
    var toastBefore = toastTxt();
    tryBoom(kxm, kym);                          // 点名字那一发应该被静音
    out.muteKept = toastTxt() === toastBefore;
    out.muteToast = toastTxt();

    var peakFrame = [], curve = [], frontX = [], f = 0, guard = 0, maxLit = 0, litWhenFirst = 0, frostEndF = -1;
    var famUp = 0, szUp = 0;
    while (guard++ < 260) {
      var st = D(0.016); if (!st) break;
      f++;
      var lit = 0, fx = 0, fn = 0;
      for (var k = 0; k < st.n; k++) {
        if (st.b[k] > 0.5) {
          lit++;
          if (peakFrame[k] === undefined) peakFrame[k] = f;
          if (st.ffam[k] !== gf0[k]) famUp++;
          if (st.fsz[k] !== gs0[k]) szUp++;
        }
        if (st.b[k] > 0.3) { fx += gx0[k]; fn++; }
      }
      if (lit > maxLit) maxLit = lit;
      if (litWhenFirst === 0 && lit > 0) litWhenFirst = lit;
      if (st.frostOn && (f % 5 === 0 || f === 1)) { curve.push(lit); frontX.push(fn ? fx / fn : -1); }
      if (frostEndF < 0 && st.frostOn === 0) frostEndF = f;
      if (st.frostOn === 0 && st.shed === 0 && st.wakeMax === 0) break;
    }
    out.frostFrames = frostEndF; out.frostSec = frostEndF * 0.016;
    out.maxLit = maxLit; out.litWhenFirst = litWhenFirst; out.curve = curve;
    out.famUp = famUp > 0; out.szUp = szUp > 0;
    out.peakCount = peakFrame.filter(function (v) { return v > 0; }).length;
    out.peakSpread = peakFrame.length ? (Math.max.apply(null, peakFrame) - Math.min.apply(null, peakFrame)) : 0;
    // 波前平均 x：结霜应该从左往右爬，后半程的均值必须明显比前半程靠右
    var q = Math.max(1, Math.floor(frontX.length / 4)), fsA = 0, fsB = 0, cnA = 0, cnB = 0;
    for (i = 0; i < q; i++) if (frontX[i] > 0) { fsA += frontX[i]; cnA++; }
    for (i = frontX.length - q; i < frontX.length; i++) if (frontX[i] > 0) { fsB += frontX[i]; cnB++; }
    out.frontProg = (cnA && cnB) ? Math.round(fsB / cnB - fsA / cnA) : 0;
    out.frontFirst = cnA ? Math.round(fsA / cnA) : -1;
    out.frontLast = cnB ? Math.round(fsB / cnB) : -1;
    out.frontSamples = frontX.length;

    // 蔓延顺序 vs 到点击点的直线距离：Kendall 式一致率
    var dist = [];
    for (k = 0; k < d0.n; k++) {
      var ddx = gx0[k] - kxm, ddy = gy0[k] - (kym - d0.bgY);
      dist.push(Math.sqrt(ddx * ddx + ddy * ddy));
    }
    var agree = 0, tot = 0, inv = 0;
    for (k = 0; k < d0.n; k++) {
      for (var m = k + 1; m < d0.n; m++) {
        if (peakFrame[k] === undefined || peakFrame[m] === undefined) continue;
        if (Math.abs(dist[k] - dist[m]) < 8) continue;
        tot++;
        var okPair = dist[k] < dist[m] ? peakFrame[k] <= peakFrame[m] : peakFrame[m] <= peakFrame[k];
        if (okPair) agree++; else inv++;
      }
    }
    out.orderAgree = tot ? agree / tot : 0;
    out.orderPairs = tot; out.orderBad = inv;
    // 对照：把「先后顺序」随机打乱，同样统计一遍，看沿笔画到底比乱跳好多少
    var shuf = peakFrame.slice();
    for (k = shuf.length - 1; k > 0; k--) { var r = (Math.random() * (k + 1)) | 0, tp = shuf[k]; shuf[k] = shuf[r]; shuf[r] = tp; }
    var ag2 = 0, tt2 = 0;
    for (k = 0; k < d0.n; k++) {
      for (m = k + 1; m < d0.n; m++) {
        if (Math.abs(dist[k] - dist[m]) < 8) continue;
        tt2++;
        if (dist[k] < dist[m] ? shuf[k] <= shuf[m] : shuf[m] <= shuf[k]) ag2++;
      }
    }
    out.randAgree = tt2 ? ag2 / tt2 : 0;
    // 相邻起霜的两片之间的空间跨度：沿笔画应该都是小碎步；随机顺序做对照
    var ord = [];
    for (k = 0; k < d0.n; k++) if (peakFrame[k] !== undefined) ord.push(k);
    ord.sort(function (a, b) { return peakFrame[a] - peakFrame[b] || dist[a] - dist[b]; });
    function stepMeanOf(list) {
      var s = 0, big = 0;
      for (var z = 0; z + 1 < list.length; z++) {
        var p = list[z], q2 = list[z + 1];
        var jd = Math.sqrt((gx0[p] - gx0[q2]) * (gx0[p] - gx0[q2]) + (gy0[p] - gy0[q2]) * (gy0[p] - gy0[q2]));
        s += jd; if (jd > 60) big++;
      }
      return { mean: list.length > 1 ? s / (list.length - 1) : 0, big: big };
    }
    var sm = stepMeanOf(ord);
    var rndOrd = ord.slice();
    for (k = rndOrd.length - 1; k > 0; k--) { var r2 = (Math.random() * (k + 1)) | 0, t2 = rndOrd[k]; rndOrd[k] = rndOrd[r2]; rndOrd[r2] = t2; }
    var smR = stepMeanOf(rndOrd);
    out.stepMean = sm.mean; out.bigJump = sm.big;
    out.randStepMean = smR.mean;

    // —— ④ 结霜跑完：所有状态字段归零，落点/族别与静止基线一致 ——
    fire('pointermove', farX, farY); fire('pointerout', farX, farY); fire('pointerleave', farX, farY);
    var tail = steps(420);
    var tail2 = steps(60);
    out.endFrost = tail.frostOn; out.endFrostMax = tail.frostMax; out.endShed = tail.shed;
    out.endWake = tail.wakeMax; out.endOff = tail.offMax; out.endAct = tail.actAny; out.endDraws = tail.draws;
    out.spinFrozen = Math.abs(tail2.spinSum - tail.spinSum);
    out.geomSame = true;
    for (k = 0; k < d0.n; k++) {
      if (tail.sx[k] !== gx0[k] || tail.sy[k] !== gy0[k] || tail.fam[k] !== gf0[k]) { out.geomSame = false; break; }
    }
    out.nSame = tail.n === d0.n && tail.dust === d0.dust;

    // —— ⑤ 优先级：小雪人命中区盖在名字上 → 走礼盒流程，不走名字交互 ——
    var stage0 = rpStage;
    try { RP.open = function () { return false; }; } catch (e) { out.err += 'rp:' + e.message + ';'; }
    rpLive = 1; rpStage = 5; rpTotal = 1; rpOpenOk = 0;
    rpHX0 = cxm - 40; rpHX1 = cxm + 40; rpHY0 = cym - 40; rpHY1 = cym + 40;
    fire('pointermove', cxm, cym); D(0);
    fire('pointerdown', cxm, cym, 8);
    fire('pointerup', cxm, cym, 8);
    var gp = D(0);
    out.rpStage0 = stage0; out.rpStage1 = rpStage; out.rpFrost = gp ? gp.frostOn : -1;
    out.rpHit = rpStage === 6 && !gp.frostOn;
    rpLive = 0; rpStage = 0; rpTotal = 0;
    steps(120);

    // —— ⑥ 拖拽旋转没被名字交互抢走 ——
    var yaw0 = cam.yaw;
    fire('pointerdown', 300, 620, 11);
    for (i = 1; i <= 6; i++) fire('pointermove', 300 + i * 40, 620, 11);
    fire('pointerup', 300 + 240, 620, 11);
    out.yawDelta = cam.yaw - yaw0; out.dragEnd = cam.dragging;

    // —— ⑦ 双击不再换配色（用户要求"双击不要改变树的颜色"），但仍不抢名字交互 ——
    steps(160);
    var th0 = S.theme;
    fire('pointermove', cxm, cym); D(0);
    fire('pointerdown', cxm, cym, 12); fire('pointerup', cxm, cym, 12);
    fire('pointerdown', cxm, cym, 12); fire('pointerup', cxm, cym, 12);
    out.theme0 = th0; out.theme1 = S.theme; out.themeKept = S.theme === th0;
    out.dblFrostOnce = (function () { var s = D(0); return s.frostT; })();
    // 换配色仍然要可用：按 T 键
    var thA = S.theme;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
    out.themeT0 = thA; out.themeT1 = S.theme; out.themeViaT = S.theme !== thA;

    // —— ⑧ 点树身仍然能引爆（tryBoom 的静音只吃名字那一发）——
    steps(200);
    tryBoom(Math.round((bboxX0 + bboxX1) / 2), Math.round((bboxY0 + bboxY1) / 2));
    out.boomAfter = S.rebuild === 0;
    out.boomBox = [Math.round(bboxX0), Math.round(bboxY0), Math.round(bboxX1), Math.round(bboxY1)];
    S.rebuild = -1;

    // —— ⑨ 触屏：手指按住才算靠近，抬起就平息 ——
    steps(120);
    fire('pointerdown', cxm, cym, 13, 'touch');
    fire('pointermove', cxm, cym, 13, 'touch');
    var tw = steps(50);
    out.touchWake = tw.wakeMax;
    fire('pointerup', cxm, cym, 13, 'touch');
    var tu1 = steps(8);
    out.touchLeave8 = tu1.wakeMax;
    var tu2 = steps(240);
    out.touchAfter = tu2.wakeMax;

    // —— ⑩ 失焦：唤醒平滑归零，不卡在最亮 ——
    fire('pointermove', cxm, cym); steps(40);
    out.blurWake0 = D(0).wakeMax;
    window.dispatchEvent(new Event('blur'));
    var bl1 = steps(6);
    out.blurLeave6 = bl1.wakeMax;
    var bl2 = steps(240);
    out.blurAfter = bl2.wakeMax; out.blurAct = bl2.actAny; out.blurDraws = bl2.draws;
    window.dispatchEvent(new Event('focus'));

    document.title = JSON.stringify(out) + ' ## ok';
  }, 2500);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
/* 临时副本必须以 .html 结尾，否则 Chrome 按纯文本 dump，读不到 <title> */
const tmp = path.join(root, `_sfx_${winSize.replace(',', 'x')}_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');

let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${process.env.TEMP}\\sfx-${target}-${winSize.replace(',', 'x')}`,
    '--virtual-time-budget=20000', '--window-size=' + winSize, '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 120); } finally { fs.unlinkSync(tmp); }

let R = null, tag = '';
try {
  const i = title.lastIndexOf(' ## ');
  R = JSON.parse(title.slice(0, i)); tag = title.slice(i + 4);
} catch (e) { console.log(`✗ ${target}  →  ${title}`); process.exit(1); }
if (R.err) console.log('  页面报错: ' + R.err);

const checks = [
  ['雪花双层已烘好（静止时交互字段全 0、新增绘制 0）',
    R.n > 20 && R.dust > 500 && R.baseWake === 0 && R.baseOff === 0 && R.baseFrost === 0 &&
    R.baseDraws === 0 && R.baseAct === 0 && R.baseShed === 0,
    `大雪花 ${R.n} 片（活雪花 ${R.live}）· 雪粉 ${R.dust} 点 · 包围盒 ${JSON.stringify(R.box)}`],
  ['① 靠近是「逐渐」醒（1 帧只升一点点）', R.jump1 >= 0 && R.jump1 < 0.55,
    `走 1 帧后最亮一片 wake=${R.jump1.toFixed(3)}（<0.55）`],
  ['① 光标停在名字上 → 唤醒值确实升高、半径内多片一起醒',
    R.nearWakeMax > 0.85 && R.nearWakeN >= 5 && R.nearAct === 1,
    `wakeMax=${R.nearWakeMax.toFixed(3)}，wake>0.05 的有 ${R.nearWakeN} 片，均值=${R.nearWakeAvg.toFixed(3)}`],
  ['① 悬停不动不起风（偏移 ≈ 0）', R.nearOff < 0.2, `偏移=${R.nearOff.toFixed(3)}px`],
  ['① 离开后平滑回落（6 帧还没暗到底）', R.leave6 > 0.15 && R.leave6 < R.nearWakeMax,
    `离开 6 帧 wakeMax=${R.leave6.toFixed(3)} → 240 帧后=${R.afterWake.toFixed(4)}`],
  ['① 离开后 wake 归零、交互层彻底停画',
    R.afterWake === 0 && R.afterOff === 0 && R.afterAct === 0 && R.afterDraws === 0,
    `wake=${R.afterWake}，off=${R.afterOff}，actAny=${R.afterAct}，新增绘制=${R.afterDraws}`],
  ['② 划过把雪花吹偏（看得见），但不超过硬上限',
    R.swipeOff > 2 && R.swipeOff <= R.cap + 0.001 && R.overCap === 0,
    `最大偏移=${R.swipeOff.toFixed(2)}px ≤ 上限 ${R.cap}px，越界 ${R.overCap} 帧`],
  ['② 离开后弹簧回位，残余偏移 ≈ 0', R.residOff < 0.02 && R.residWake === 0,
    `残余偏移=${R.residOff.toFixed(4)}px，残余 wake=${R.residWake}`],
  ['③ 点击名字外空白 → 不起霜', R.farFrost === false, `farFrost=${R.farFrost}`],
  ['③ 点击名字包围盒内 → 进入结霜，起点就是离点击最近那片',
    R.clickFrost === true && R.clickSrc >= 0 && R.clickSrcNear < 40,
    `frostOn=${R.clickFrost}，src=#${R.clickSrc}（离点击 ${R.clickSrcNear}px）`],
  ['③ 点名字那一发被静音（不弹「点在树外啦」）', R.muteKept === true, `toast 仍是「${R.muteToast}」`],
  ['③ 霜在蔓延：第一片亮时只亮一两片，波前走完时整片都结上',
    R.litWhenFirst <= 4 && R.maxLit >= R.n * 0.7 && R.peakCount >= R.n * 0.8 && R.peakSpread > 20,
    `首帧点亮 ${R.litWhenFirst} 片 → 最盛 ${R.maxLit}/${R.n} 片，起霜时刻跨度 ${R.peakSpread} 帧，逐帧曲线 ${JSON.stringify(R.curve)}`],
  ['③ 波前从左往右爬（结霜区域的平均 x 持续右移）',
    R.frontProg > (R.box[2] - R.box[0]) * 0.35 && R.frontSamples > 8,
    `结霜区平均 x：${R.frontFirst} → ${R.frontLast}，右移 ${R.frontProg}px（名字宽 ${R.box[2] - R.box[0]}px，采样 ${R.frontSamples} 帧）`],
  ['③ 蔓延顺序与「离点击的距离」排序一致（沿笔画碎步爬，不是整片同时闪）',
    R.orderAgree > 0.78 && R.orderPairs > 100 && R.stepMean < R.randStepMean * 0.45,
    `一致率=${(R.orderAgree * 100).toFixed(1)}%（${R.orderPairs} 对，乱序对照 ${(R.randAgree * 100).toFixed(1)}%）；相邻起霜平均跨度 ${R.stepMean.toFixed(1)}px，>60px 的跳跃 ${R.bigJump} 次，随机乱跳对照 ${R.randStepMean.toFixed(1)}px`],
  ['③ 结霜时长 1.2~2.0 秒', R.frostSec > 1.15 && R.frostSec < 2.05,
    `第 ${R.frostFrames} 帧收干净 ≈ ${R.frostSec.toFixed(2)}s`],
  ['③ 被霜扫到的雪花临时「长复杂」（换华丽族 / 换大档）', R.famUp === true && R.szUp === true,
    `换族与升档都发生了（frostFam/frostSize ≠ 静态 fam/size）`],
  ['③ 结霜摘下 6~12 片小雪片', R.clickShed >= 6 && R.clickShed <= 12, `shed=${R.clickShed} 片`],
  ['③ 跑完后所有状态字段归零',
    R.endFrost === 0 && R.endFrostMax === 0 && R.endShed === 0 && R.endWake === 0 &&
    R.endOff === 0 && R.endAct === 0 && R.endDraws === 0,
    `frostOn=${R.endFrost}，frostMax=${R.endFrostMax}，shed=${R.endShed}，wake=${R.endWake}，off=${R.endOff}，actAny=${R.endAct}，新增绘制=${R.endDraws}`],
  ['③ 复原后落点/族别与静止基线完全一致，转角累积不再漂移',
    R.geomSame === true && R.nSame === true && R.spinFrozen < 1e-6,
    `几何一致=${R.geomSame}，n/雪粉数一致=${R.nSame}，60 帧内转角变化=${R.spinFrozen.toExponential(1)}`],
  ['④ 小雪人优先：点它走礼盒流程，不走名字交互',
    R.rpHit === true && R.rpFrost === 0,
    `rpStage ${R.rpStage0}→${R.rpStage1}（鞠躬递礼物），frostOn=${R.rpFrost}`],
  ['⑤ 拖拽旋转照常（没被名字交互抢走）',
    Math.abs(R.yawDelta) > 1.0 && R.dragEnd === false,
    `拖 240px → cam.yaw 变化 ${R.yawDelta.toFixed(3)} rad，抬起后 dragging=${R.dragEnd}`],
  ['⑤ 双击不切换配色主题（树的颜色保持不变）',
    R.themeKept === true, `S.theme ${R.theme0} → ${R.theme1}`],
  ['⑤ 按 T 键仍能换配色（功能没丢）',
    R.themeViaT === true, `S.theme ${R.themeT0} → ${R.themeT1}`],
  ['⑤ 点树身仍然能引爆（静音只吃名字那一发）', R.boomAfter === true, `tryBoom(树身) → S.rebuild=${R.boomAfter}`],
  ['⑥ 触屏同样生效：按住唤醒、抬起平息',
    R.touchWake > 0.8 && R.touchLeave8 > 0.1 && R.touchAfter === 0,
    `按住 wakeMax=${R.touchWake.toFixed(3)} → 抬起 8 帧=${R.touchLeave8.toFixed(3)} → 240 帧=${R.touchAfter}`],
  ['⑦ 窗口失焦：唤醒平滑归零，不卡在最亮',
    R.blurWake0 > 0.8 && R.blurLeave6 > 0.1 && R.blurAfter === 0 && R.blurAct === 0 && R.blurDraws === 0,
    `失焦前=${R.blurWake0.toFixed(3)} → 6 帧=${R.blurLeave6.toFixed(3)} → 240 帧=${R.blurAfter}，actAny=${R.blurAct}，新增绘制=${R.blurDraws}`],
];

console.log(`\n=== ${target} @ ${winSize} 雪花署名「霜与风」交互（headless 真实页面 + pointer 事件） ===`);
let bad = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}  →  ${detail}`);
}
console.log(bad ? `\n${bad} 项不通过` : '\n霜与风三层交互全部通过：靠近逐渐唤醒、划过吹偏 ≤7px 弹簧回位、点击沿笔画结霜 1.5s 后完全复原，且不抢礼盒小雪人 / 拖拽，双击只放涟漪与印章、不再换配色');
process.exit(bad ? 1 : 0);
