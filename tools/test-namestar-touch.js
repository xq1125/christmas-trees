/*
 * 实测 ycx.html 夜空「袁晨曦」星群的三层交互。
 * 用 headless 真实页面 + 派发 pointermove / pointerdown 事件验证。
 *
 * 三层：① 靠近唤醒（非对称缓动）② 划过轻推（弹簧回位 + 硬上限）
 *       ③ 点击名字 → 光「顺着笔画」一颗一颗传下去点亮整片名字（不是炸开），
 *          传完三个字同时亮一下 → 回落 + 祝福浮字。
 *
 * 为什么不是「等时间自然走到」：本项目已查实 headless 的 --virtual-time-budget 几乎不泵
 * rAF（实测只有 2~6 帧），靠 setTimeout 卡时间根本走不到「传光完成」「祝福淡出」这些阶段。
 * 所以状态推进统一走页面里的 window.namestarDebug(dt) 探针手动走帧（页面自身调用时不传参，
 * 行为完全不变），结果写进 document.title 用 --dump-dom 读回。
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

    var d0 = D();
    if (!d0 || !d0.n) { document.title = JSON.stringify({ err: '星群没生成' }) + ' ## fail'; return; }
    var box = d0.box;
    out.n = d0.n; out.rad = d0.rad; out.maxOff = d0.maxOff; out.sp = d0.sp; out.box = box.map(Math.round);
    out.baseAwake = d0.awakeAvg; out.baseAwakeMax = d0.awakeMax;
    out.baseLight = d0.lightMax; out.basePosErr = d0.posErr;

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
    }

    // —— ④ 点击名字外的空白夜空：不该开始传光 ——
    fire('pointerdown', farX, farY);
    fire('pointerup', farX, farY);
    var fd = D();
    out.farRun = !!(fd && fd.run >= 0);

    // —— ⑤ 点在第一颗（笔画起手那颗星）上：传光开始，且传播顺序就是缓存的笔画顺序 ——
    var head = o.ord[0];
    var hx0 = o.sx[head], hy0 = o.sy[head];
    fire('pointermove', hx0, hy0);
    fire('pointerdown', hx0, hy0);
    var bd = D();
    out.sawRun = !!(bd && bd.run >= 0);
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
    var fullAt = -1, glowPeak = 0;
    var pkBack = 0, lastPk = -1, finalPk = -1, nplayed = 0, scaleLen = 0, pkSeen = [];
    while (guard++ < 500) {
      var s = D(0.016);
      if (!s) break;
      frames++;
      if (s.globeSpeed > maxGlobe) maxGlobe = s.globeSpeed;
      if (s.lit > litPeak) litPeak = s.lit;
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
    out.maxGlobe = maxGlobe; out.litPeak = litPeak; out.glowPeak = glowPeak;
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
    out.apFrozen = (tail && tail2) ? Math.abs(tail.apSum - tail2.apSum) : -1;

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
    '--virtual-time-budget=12000', '--window-size=1280,900', '--dump-dom',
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
const checks = [
  ['星群已生成（星数不变）', R.n > 100 && R.n < 900, `n=${R.n} 颗，包围盒 ${JSON.stringify(R.box)}，星间距 ${R.sp.toFixed(1)}px`],
  ['静止时 awake / 传光亮度 ≈ 0', R.baseAwake < 0.02 && R.baseLight === 0 && R.basePosErr < 0.001,
    `awake均值=${R.baseAwake.toFixed(4)}，lightMax=${R.baseLight}，位置误差=${R.basePosErr.toExponential(1)}px`],
  ['靠近是「逐渐」亮起来（不是突变）', R.jump1 >= 0 && R.jump1 < 0.55,
    `走 1 帧后最亮星 awake=${R.jump1.toFixed(3)}（<0.55）`],
  ['① 光标移到名字附近 → awake 明显升高', R.nearAwakeMax > 0.8 && R.nearAwakeAvg > 0.08,
    `最亮星 awakeMax=${R.nearAwakeMax.toFixed(3)}，均值=${R.nearAwakeAvg.toFixed(3)}，半径=${R.rad.toFixed(0)}px`],
  ['② 划过时星星被轻轻推开（幅度小、有硬上限）', R.nearOff > 0.5 && R.nearOff <= R.maxOff * 1.2 + 0.01,
    `最大位移=${R.nearOff.toFixed(2)}px ≤ 硬上限 ${R.maxOff.toFixed(2)}px`],
  ['① 离开后 awake 平滑回落（不是瞬间熄灭）', R.leaveAwakeMax6 > 0.15 && R.afterAwakeMax < 0.05,
    `离开 6 帧=${R.leaveAwakeMax6.toFixed(3)} → 260 帧后=${R.afterAwakeMax.toFixed(4)}`],
  ['② 弹簧把星推回采样点', R.afterOff < 0.15, `残余位移=${R.afterOff.toFixed(3)}px`],
  ['③ 笔画顺序是「紧挨着走」，不是随机乱跳', os.shortFrac > 0.9 && os.p90 <= R.sp * 2.4,
    `${(os.shortFrac * 100).toFixed(1)}% 的相邻间距 ≤ 2.2×星间距（P90=${os.p90.toFixed(1)}px，均值=${os.mean.toFixed(1)}px）；同样统计随机顺序只有 ${(rs.shortFrac * 100).toFixed(1)}%（均值=${rs.mean.toFixed(1)}px）`],
  ['③ 笔画顺序整体从左到右（三段平均 x 递增）', R.thirdsX && R.thirdsX[0] < R.thirdsX[1] && R.thirdsX[1] < R.thirdsX[2],
    `三个字分段平均 x = ${JSON.stringify(R.thirdsX)}`],
  ['③ 笔画顺序整体从上到下（三段平均 y 递增）', R.thirdsY && R.thirdsY[0] <= R.thirdsY[1] && R.thirdsY[1] <= R.thirdsY[2],
    `三个字分段平均 y = ${JSON.stringify(R.thirdsY)}`],
  ['④ 点击名字外空白夜空 → 不传光', R.farRun === false, `farRun=${R.farRun}`],
  ['⑤ 点名字起手那颗星 → 进入传光，且它就是光的起点', R.sawRun === true && R.startIsHead === true,
    `sawRun=${R.sawRun}，startStar=${R.startStar}（=ord[0]）`],
  ['⑤ 传播顺序 = 缓存的笔画顺序（逐帧核对 lastStar == seq[cur-1]）', R.seqOK === true && R.seqSamples > 60,
    `核对 ${R.seqSamples} 帧，全部吻合=${R.seqOK}`],
  ['⑤ 波前整体从左扫到右（后 1/4 比前 1/4 平均右移）', R.headSamples > 8 && R.headProg > R.box[2] * 0.4,
    `波前 x：${R.headFirstX} → ${R.headLastX}，后 1/4 比前 1/4 平均右移 ${R.headProg}px（名字宽 ${R.box[2]}px；换字/换笔时回跳 ${R.headBackSteps}/${R.headSamples} 次属正常）`],
  ['⑤ 点亮先后与「从左到右」坐标排序一致', R.orderAgree > 0.72,
    `隔 1/4 程的两颗星中后者更靠右的比例 = ${(R.orderAgree * 100).toFixed(1)}%（随机乱跳的对照 ${(R.randAgree * 100).toFixed(1)}%）`],
  ['⑤ 传光时长在 1.6~2.4 秒', R.fullSec > 1.5 && R.fullSec < 2.6,
    `第 ${R.fullFrames} 帧传完 ≈ ${R.fullSec.toFixed(2)}s（配置 ${R.runDur.toFixed(2)}s）`],
  ['⑤ 音阶克制：每 6~10 颗一个音、总共 20~45 个音', R.noteEvery >= 6 && R.noteEvery <= 10 && R.notes >= 20 && R.notes <= 45,
    `每 ${R.noteEvery} 颗一个音，共 ${R.notes} 个音（音高沿 namestarSCALE 逐级升高）`],
  ['⑤ 旋律真的从头爬到顶（不是开头就冲顶、后面全是同一个音）',
    R.pkBack === 0 && R.finalPk === R.scaleLen - 1 && R.nplayed === R.notes && R.pkSpan.length === R.scaleLen,
    `发音 ${R.nplayed}/${R.notes} 个，音级爬过 ${JSON.stringify(R.pkSpan)}（0→${R.finalPk}），中途回落 ${R.pkBack} 次`],
  ['⑤ 传完瞬间整片同时亮一下', R.glowPeak > 0.9 && R.litPeak > R.n * 0.8,
    `glow 峰值=${R.glowPeak.toFixed(3)}，同帧点亮星数峰值=${R.litPeak}/${R.n}`],
  ['⑤ 点名字没有触发摇球（球速量很小）', R.runGlobe < 3 && R.maxGlobe < 3,
    `globeSpeed 峰值=${R.maxGlobe.toFixed(3)}`],
  ['⑥ 传完后祝福浮字出现过（取自已有文案池）', R.sawBless === true && R.blessText.length > 0, `「${R.blessText}」`],
  ['⑥ 祝福淡出后自动收干净', R.blessCleared === true, `blessCleared=${R.blessCleared}`],
  ['⑥ 传完后所有星完全回到原始状态（亮度硬 0、位置误差 ≈ 0）',
    R.residLight === 0 && R.residGlow === 0 && R.residSrc === 0 && R.residPos < 0.001 && R.residRun === -1,
    `冲高+余亮=${R.residLight}，整片提亮=${R.residGlow}，起点=${R.residSrc}，位置误差=${R.residPos.toExponential(1)}px，run=${R.residRun}`],
  ['⑥ 复原后 awake/偏移 ≈ 0，且闪烁相位不再漂移',
    R.residAwake < 0.05 && R.residOff < 0.15 && R.apFrozen < 1e-4,
    `awakeMax=${R.residAwake.toFixed(4)}，残余位移=${R.residOff.toFixed(4)}px，60 帧内相位变化=${R.apFrozen.toExponential(1)}`],
];

console.log(`\n=== ${target} 星群交互（headless 真实页面 + pointer 事件） ===`);
let bad = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}  →  ${detail}`);
}
console.log(bad ? `\n${bad} 项不通过` : '\n星群三层交互全部通过：唤醒平滑渐亮渐暗、轻推弹簧回位、点击沿笔画传光点亮整片名字 + 祝福浮字，传完完全复原，且不抢摇球与点选物件');
process.exit(bad ? 1 : 0);
