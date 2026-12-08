/*
 * gyff 前景雪地性能实测：静止 / 交互中两种状态的每帧耗时。
 * 探针在 </body> 前注入，boot() 已在页面脚本里同步跑完，所以这里直接量。
 * ⚠️ 不开 --virtual-time-budget（虚拟时间下 performance.now 与 Date.now 在同步 JS 里都不走表），
 *    并且每次 render 后用 getImageData 强制 flush，否则量到的是「提交」而不是「绘制」。
 * 用法：node tools/ice-perf.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const file = process.argv[2] || 'gyff.html';
const src = fs.readFileSync(path.join(root, file), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'iceperf-'));

const PROBE = `
(function () {
  function emit(s) {
    var p = document.getElementById('perf');
    if (!p) { p = document.createElement('pre'); p.id = 'perf';
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  try {
    window.requestAnimationFrame = function () { return 0; };   // 停掉主循环，免得帧数翻倍
    // 页面主脚本在 IIFE 里，update/render 不是全局；只走 snowplayDbg.tick 这个官方入口
    var dbg = window.snowplayDbg;
    if (!dbg) { emit('ERR 没有 snowplayDbg 探针'); return; }
    var cv = document.getElementById('stage');
    var g2 = cv.getContext('2d');
    var N = 90;
    function bench(label, out) {
      // 先跑 20 帧热身（JIT + 静态层就绪）
      for (var i = 0; i < 20; i++) dbg.tick(0.016);
      g2.getImageData(0, 0, 1, 1);
      var t0 = performance.now();
      for (var k = 0; k < N; k++) { dbg.tick(0.016); g2.getImageData(0, 0, 1, 1); }
      var t1 = performance.now();
      out[label] = +((t1 - t0) / N).toFixed(3);
    }
    var out = {};
    bench('idle', out);
    // 交互中：在雪带里来回拖，边拖边量
    var s0 = dbg.stats();
    var y = Math.round((s0.top + s0.bot) / 2);
    function fire(type, x, yy) {
      cv.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true,
        clientX: x, clientY: yy, pointerId: 7, pointerType: 'mouse', isPrimary: true,
        button: 0, buttons: (type === 'pointerup' ? 0 : 1) }));
    }
    fire('pointerdown', 300, y);
    for (var s = 0; s < 3; s++) {
      for (var i2 = 0; i2 < 30; i2++) fire('pointermove', 300 + i2 * 20, y + Math.round(Math.sin(i2 * 0.4) * 8));
      for (var i3 = 0; i3 < 30; i3++) fire('pointermove', 900 - i3 * 20, y - Math.round(Math.sin(i3 * 0.4) * 8));
    }
    bench('active', out);
    fire('pointerup', 300, y);
    // 砸冰瞬间（裂纹 + 碎冰最多的一帧）
    fire('pointerdown', 640, y + 10); fire('pointerup', 640, y + 10);
    bench('burst', out);
    if (dbg) { var st = dbg.stats(); out.draws = st.draws; out.dirty = st.dirty; }
    emit(JSON.stringify(out));
  } catch (e) { emit('ERR ' + (e && e.message || e)); }
})();`;

const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', '<script>' + PROBE + '</script></body>'), 'utf8');
const dom = execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
  `--user-data-dir=${path.join(tmpDir, 'prof')}`,
  '--dump-dom', '--window-size=1280,900',
  'file:///' + tmp.replace(/\\/g, '/'),
], { encoding: 'utf8', maxBuffer: 1 << 27, timeout: 180000 });
const m = dom.match(/<pre id="perf"[^>]*>([\s\S]*?)<\/pre>/);
console.log(m ? m[1] : '(没读到 perf)');
fs.rmSync(tmpDir, { recursive: true, force: true });
