/*
 * 验证选红包的六张牌在各种宽度下都不溢出视口、槽位均匀不重叠。
 *
 * 坑：showPicker 把牌从"叠在中间"滑到各自槽位是靠一次 requestAnimationFrame，
 *     而本项目 headless 的 --virtual-time-budget 几乎不泵 rAF。所以这里自己数帧，
 *     等够帧再读；同时把"页面自己的 rAF 到底跑了几帧"一起报出来，避免把
 *     "测试没跑到"误判成"功能坏了"。
 * 用法：node tools/test-picker-fit.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pkfit-'));

const PROBE = `
window.__pkFrames = 0;
window.__errs = [];
window.onerror = function (msg, src, line) { window.__errs.push(msg + '@' + line); };
(function tick() { window.__pkFrames++; requestAnimationFrame(tick); })();

function pkRead() {
  var out = [];
  try {
    var p = document.querySelector('.rp-pick');
    if (p) { p.style.transition = 'none'; p.style.opacity = '1'; }
    var cs = Array.prototype.slice.call(document.querySelectorAll('.rp-env'));
    for (var z = 0; z < cs.length; z++) cs[z].style.transition = 'none';
    var row = document.querySelector('.rp-pick-row');
    var rowW = row.clientWidth;
    var cw = cs.length ? cs[0].offsetWidth : 0;
    var xs = [];
    for (var i = 0; i < cs.length; i++) {
      var m = /([-0-9.]+)px/.exec(cs[i].style.left || '');
      xs.push(m ? parseFloat(m[1]) : NaN);
    }
    var mn = Math.min.apply(null, xs), mx = Math.max.apply(null, xs);
    var sorted = xs.slice().sort(function (a, b) { return a - b; });
    var gaps = [];
    for (var k = 1; k < sorted.length; k++) gaps.push(Math.round(sorted[k] - sorted[k - 1]));
    var uniq = {};
    for (var g = 0; g < gaps.length; g++) uniq[gaps[g]] = 1;
    out.push('vw=' + window.innerWidth);
    out.push('rowW=' + rowW);
    out.push('cardW=' + cw);
    out.push('n=' + cs.length);
    out.push('frames=' + window.__pkFrames);
    out.push('rightMost=' + Math.round(mx + cw));
    out.push('overflowRow=' + Math.round(mx + cw - rowW));
    out.push('overflowVp=' + Math.round(mx + cw - window.innerWidth));
    out.push('gaps=' + gaps.join(','));
    out.push('uniqGaps=' + Object.keys(uniq).length);
    out.push('placed=' + (mx > mn ? 'yes' : 'no'));
    out.push('errs=' + (window.__errs.length ? window.__errs.join(';') : 'none'));
    document.title = out.join(' | ');
  } catch (e) { document.title = 'ERR ' + e.message; }
}

window.addEventListener('load', function () {
  setTimeout(function () {
    try {
      RP.open('宽度适配测试');
      var p = document.querySelector('.rp-pick');
      if (p) { p.classList.add('on', 'in'); p.style.opacity = '1'; p.style.transition = 'none'; }
    } catch (e) { document.title = 'ERR open ' + e.message; return; }
    /* 发牌位置靠 showPicker 里那次 requestAnimationFrame 才从"叠在中间"滑到
       各自槽位。虚拟时间下 rAF 时机不稳定，所以反复重读，直到真的分散为止。 */
    var tries = 0;
    (function poll() {
      tries++;
      var cs = Array.prototype.slice.call(document.querySelectorAll('.rp-env'));
      var xs = [];
      for (var i = 0; i < cs.length; i++) {
        var m = /([-0-9.]+)px/.exec(cs[i].style.left || '');
        xs.push(m ? parseFloat(m[1]) : NaN);
      }
      var spread = Math.max.apply(null, xs) > Math.min.apply(null, xs);
      if (spread || tries > 40) { pkRead(); return; }
      setTimeout(poll, 50);
    })();
  }, 2200);
});`;

const src = fs.readFileSync(path.join(root, 'djl.html'), 'utf8');
const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

let bad = 0;
for (const w of [500, 640, 800, 1024, 1280]) {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'p' + w)}`,
    '--virtual-time-budget=20000', '--dump-dom',
    `--window-size=${w},780`,
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = /<title>([\s\S]*?)<\/title>/.exec(dom);
  const t = m ? m[1] : '(no title)';
  const fr = /frames=(\d+)/.exec(t);
  const ovVp = /overflowVp=(-?\d+)/.exec(t);
  const ovRow = /overflowRow=(-?\d+)/.exec(t);
  const ug = /uniqGaps=(\d+)/.exec(t);
  const frames = fr ? parseInt(fr[1], 10) : 0;
  /* overflow 为负 = 没溢出、还留着余量，这是好事；只有正数才是问题。
     允许 2px 的四舍五入误差。 */
  const ok = ovVp && ovRow &&
             parseInt(ovVp[1], 10) <= 2 &&
             parseInt(ovRow[1], 10) <= 2 &&
             ug && parseInt(ug[1], 10) === 1 &&
             /placed=yes/.test(t);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${t}${frames <= 1 ? '  ← rAF 没跑，槽位未生效（测试环境限制）' : ''}`);
}
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(bad ? `\n${bad} 档未通过` : '\n各宽度下六张牌都在视口内、槽位均匀不重叠');
process.exit(bad ? 1 : 0);
