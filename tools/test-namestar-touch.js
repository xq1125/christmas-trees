/*
 * 实测 ycx.html 夜空「袁晨曦」星群的三层交互。
 * 用 headless 真实页面 + 派发 pointermove / pointerdown 事件验证。
 *
 * 为什么不是「等时间自然走到」：本项目已查实 headless 的 --virtual-time-budget 几乎不泵
 * rAF（实测只有 2~6 帧），靠 setTimeout 卡时间根本走不到「重聚完成」「祝福淡出」这些阶段。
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
    out.n = d0.n; out.rad = d0.rad; out.maxOff = d0.maxOff; out.box = box.map(Math.round);
    out.baseAwake = d0.awakeAvg; out.baseAwakeMax = d0.awakeMax;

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

    // —— ③ 点击名字外的空白夜空：不该炸开 ——
    fire('pointerdown', farX, farY);
    fire('pointerup', farX, farY);
    var fd = D();
    out.farBurst = !!(fd && fd.burst >= 0);

    // —— ④ 点击名字包围盒内：炸开重聚，且不能触发摇球 ——
    fire('pointermove', cxm, cym);
    fire('pointerdown', cxm, cym);
    var bd = D();
    out.sawBurst = !!(bd && bd.burst >= 0);
    out.burstGlobe = bd ? bd.globeSpeed : 999;
    fire('pointerup', cxm, cym);

    var midCurve = 0, maxGlobe = 0, sawBless = false, blessText = '', blessFrames = 0, guard = 0;
    while (guard++ < 400) {
      var s = D(0.016);
      if (!s) break;
      if (s.globeSpeed > maxGlobe) maxGlobe = s.globeSpeed;
      if (s.burst >= 0 && s.curve > midCurve) midCurve = s.curve;
      if (s.bless >= 0) { sawBless = true; if (s.btext) blessText = s.btext; blessFrames++; }
      if (sawBless && blessFrames > 40) break;
    }
    out.midCurve = midCurve; out.maxGlobe = maxGlobe;
    out.sawBless = sawBless; out.blessText = blessText;

    // —— ⑤ 祝福淡出后自动收干净 ——
    var tail = steps(400);
    out.blessCleared = !!(tail && tail.bless < 0);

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

const checks = [
  ['星群已生成（星数不变）', R.n > 100 && R.n < 900, `n=${R.n} 颗，包围盒 ${JSON.stringify(R.box)}`],
  ['静止时 awake ≈ 0', R.baseAwake < 0.02 && R.baseAwakeMax < 0.02,
    `均值=${R.baseAwake.toFixed(4)}，最大=${R.baseAwakeMax.toFixed(4)}`],
  ['靠近是「逐渐」亮起来（不是突变）', R.jump1 >= 0 && R.jump1 < 0.55,
    `走 1 帧后最亮星 awake=${R.jump1.toFixed(3)}（<0.55）`],
  ['① 光标移到名字附近 → awake 明显升高', R.nearAwakeMax > 0.8 && R.nearAwakeAvg > 0.08,
    `最亮星 awakeMax=${R.nearAwakeMax.toFixed(3)}，均值=${R.nearAwakeAvg.toFixed(3)}，半径=${R.rad.toFixed(0)}px`],
  ['② 划过时星星被轻轻推开（幅度小、有硬上限）', R.nearOff > 0.5 && R.nearOff <= R.maxOff * 1.2 + 0.01,
    `最大位移=${R.nearOff.toFixed(2)}px ≤ 硬上限 ${R.maxOff.toFixed(2)}px`],
  ['① 离开后 awake 平滑回落（不是瞬间熄灭）', R.leaveAwakeMax6 > 0.15 && R.afterAwakeMax < 0.05,
    `离开 6 帧=${R.leaveAwakeMax6.toFixed(3)} → 260 帧后=${R.afterAwakeMax.toFixed(4)}`],
  ['② 弹簧把星推回采样点', R.afterOff < 0.15, `残余位移=${R.afterOff.toFixed(3)}px`],
  ['③ 点击名字外空白夜空 → 不炸开', R.farBurst === false, `farBurst=${R.farBurst}`],
  ['④ 点击名字包围盒内 → 进入炸开重聚', R.sawBurst === true && R.midCurve > 0.5,
    `sawBurst=${R.sawBurst}，散开峰值 curve=${R.midCurve.toFixed(3)}`],
  ['④ 点名字没有触发摇球（球速量很小）', R.burstGlobe < 3 && R.maxGlobe < 3,
    `globeSpeed 峰值=${R.maxGlobe.toFixed(3)}`],
  ['④ 重聚后祝福浮字出现过（取自已有文案池）', R.sawBless === true && R.blessText.length > 0,
    `「${R.blessText}」`],
  ['⑤ 祝福淡出后自动收干净', R.blessCleared === true, `blessCleared=${R.blessCleared}`],
];

console.log(`\n=== ${target} 星群交互（headless 真实页面 + pointer 事件） ===`);
let bad = 0;
for (const [name, ok, detail] of checks) {
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${name}  →  ${detail}`);
}
console.log(bad ? `\n${bad} 项不通过` : '\n星群三层交互全部通过：唤醒平滑渐亮渐暗、轻推弹簧回位、点击炸开重聚 + 祝福浮字，且不抢摇球与点选物件');
process.exit(bad ? 1 : 0);
