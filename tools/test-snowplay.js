/*
 * 实测 gyff 前景雪地的「推雪 / 冰裂 / 自愈」交互（snowplay）
 * 用 headless Chrome 跑真实页面，派发真实 pointer 事件 + 手动走帧推进状态，
 * 把结果写进 document.title，再用 --dump-dom 读回。
 * 用法：node tools/test-snowplay.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');

const PROBE = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [], cv = document.getElementById('stage'), dbg = window.snowplayDbg;
    if (!dbg) { document.title = 'FAIL: 没有 snowplayDbg 探针'; return; }
    function fire(type, x, y, id) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: id || 7, pointerType: 'mouse', isPrimary: true,
          button: 0, buttons: (type === 'pointerup' ? 0 : 1)
        }));
      } catch (e) { out.push('evfail:' + e.message); }
    }
    function num(v) { return (typeof v === 'number') ? v : -1; }

    /* —— 0) 完全静止：脏标记必须是 false，且一帧都不许多画 —— */
    dbg.tick(0.016);
    var s0 = dbg.stats(), d0 = s0.draws;
    for (var w = 0; w < 12; w++) dbg.tick(0.016);
    var s0b = dbg.stats();
    out.push('idleDirty=' + s0b.dirty);
    out.push('idleExtraDraws=' + (s0b.draws - d0));
    out.push('grid=' + s0.cols + 'x' + s0.rows + ' band=' + s0.top + '~' + s0.bot + ' clean=' + s0.clean);
    var ink0 = dbg.ink();
    out.push('ink0=' + (ink0 ? ink0.cx.toFixed(1) + ',' + ink0.cy.toFixed(1) + ',' + ink0.n : 'NA'));

    /* —— 1) 雪地带内按住拖动：push / cover 场必须非零 —— */
    var y = Math.round((s0.top + s0.bot) / 2);
    fire('pointerdown', 300, y);
    for (var i = 1; i <= 18; i++) fire('pointermove', 300 + i * 22, y + Math.round(Math.sin(i * 0.5) * 9));
    fire('pointerup', 300 + 18 * 22, y);
    var s1 = dbg.stats();
    out.push('push=' + s1.push + ' cover=' + s1.cover + ' dig=' + s1.dig + ' pile=' + s1.pile);
    out.push('dragDirty=' + s1.dirty);

    /* —— 2) 快速点击：裂纹对象数 > 0、碎冰屑数 > 0 —— */
    fire('pointerdown', 640, y + 16);
    fire('pointerup', 640, y + 16);
    var s2 = dbg.stats();
    out.push('bursts=' + s2.bursts + ' chips=' + s2.chips + ' crackField=' + s2.crack);

    /* —— 3) 树上（非雪地带）拖动 / 轻点：灯带与挂饰品照常，没被雪地抢走 —— */
    var cx = Math.round(window.innerWidth / 2);
    var lights0 = num(+(document.getElementById('lights') || { textContent: -1 }).textContent);
    var cnt0 = num(+(document.getElementById('cnt') || { textContent: -1 }).textContent);
    // 灯带要每段 ≥ BULB_SPACING(24) 才落灯泡，所以步长取 40px，且整段都落在树冠里
    var ty = Math.round(window.innerHeight * 0.48);
    fire('pointerdown', cx - 80, ty, 9);
    for (var j = 1; j <= 4; j++) fire('pointermove', cx - 80 + j * 40, ty, 9);
    fire('pointerup', cx + 80, ty, 9);
    var lights1 = num(+(document.getElementById('lights') || { textContent: -1 }).textContent);
    fire('pointerdown', cx, Math.round(window.innerHeight * 0.30), 10);
    fire('pointerup', cx, Math.round(window.innerHeight * 0.30), 10);
    var cnt1 = num(+(document.getElementById('cnt') || { textContent: -1 }).textContent);
    out.push('treeLights=' + lights0 + '->' + lights1 + ' treeCnt=' + cnt0 + '->' + cnt1);
    out.push('treeKept=' + ((lights1 > lights0 && cnt1 > cnt0) ? 'yes' : 'no'));

    /* —— 4) 静置若干秒：场衰减回 0、裂纹与碎屑清空 —— */
    for (var t = 0; t < 400; t++) dbg.step(0.033);   // ≈13.2s
    var s3 = dbg.stats();
    out.push('heal=' + (s3.dig + s3.pile + s3.cover + s3.push + s3.crack).toFixed(3));
    out.push('healBursts=' + s3.bursts + ' healChips=' + s3.chips + ' healDirty=' + s3.dirty);
    dbg.tick(0.016);
    var ink1 = dbg.ink();
    var dxc = (ink0 && ink1) ? Math.abs(ink1.cx - ink0.cx) : 999;
    var dyc = (ink0 && ink1) ? Math.abs(ink1.cy - ink0.cy) : 999;
    var dnn = (ink0 && ink1) ? Math.abs(ink1.n - ink0.n) / Math.max(1, ink0.n) : 9;
    out.push('inkShift=' + dxc.toFixed(2) + '/' + dyc.toFixed(2) + ' inkDrift=' + dnn.toFixed(4));

    var pass = s0b.dirty === false && (s0b.draws - d0) === 0 &&
               s1.push > 0 && s1.cover > 0 && s1.dirty === true &&
               s2.bursts > 0 && s2.chips > 0 &&
               s3.dig === 0 && s3.pile === 0 && s3.cover === 0 && s3.push === 0 && s3.crack === 0 &&
               s3.bursts === 0 && s3.chips === 0 && s3.dirty === false &&
               dxc <= 1.5 && dyc <= 1.5 && dnn < 0.02 &&
               lights1 > lights0 && cnt1 > cnt0;
    out.push(pass ? 'ALL-PASS' : 'SOME-FAIL');
    document.title = out.join(' | ');
  }, 6000);
});
</script></body>`;

const tmp = path.join(root, '_probe_snowplay.html');
fs.writeFileSync(tmp, src.replace('</body>', PROBE), 'utf8');
let dom = '';
try {
  dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${process.env.TEMP}\\snowplay-probe`,
    '--virtual-time-budget=12000', '--window-size=1280,900', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
} finally {
  fs.unlinkSync(tmp);
}
const m = dom.match(/<title>([\s\S]*?)<\/title>/);
const line = m ? m[1] : '(没读到 title)';
console.log(line.replace(/ \| /g, '\n  '));
const ok = /ALL-PASS/.test(line);
console.log(ok ? '\n雪地交互：全部通过' : '\n雪地交互：有未通过项');
process.exit(ok ? 0 : 1);
