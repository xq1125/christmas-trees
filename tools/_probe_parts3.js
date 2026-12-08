/* 临时诊断 v3：定位「拖到罩子外面」的光到底是谁画的
 * 冻结时间，只挪指针，对球外像素做逐像素 diff，找出最大变化点的位置/半径/角度。
 * 用法：node tools/_probe_parts3.js [页面]   PP_SIZE=390,844 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const target = process.argv[2] || 'ycx.html';

const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = { err: '' };
    var cv = document.querySelector('canvas');
    var g2 = cv.getContext('2d');
    function dbg(pump) { try { return window.namestarPartsDbg(pump || 0); } catch (e) { out.err += 'dbg:' + e.message + ';'; return null; } }
    function pe(type, x, y) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: 5, pointerType: 'touch', isPrimary: true,
          button: 0, buttons: (type === 'pointerup') ? 0 : 1
        }));
      } catch (e) { out.err += 'evt:' + e.message + ';'; }
    }
    var d0 = dbg(30);
    var CX = d0.cx, CY = d0.cy, RR = d0.R, DP = d0.DPR;
    function snap() { return g2.getImageData(0, 0, cv.width, cv.height).data; }

    pe('pointermove', CX, CY); dbg(1);
    var A = snap();
    pe('pointermove', CX - RR * 2.2, CY - RR * 2.2); dbg(1);
    var B = snap();

    var nOut = 0, maxD = 0, mx = 0, my = 0, sum = 0, radii = [];
    for (var y = 0; y < cv.height; y++) {
      var dyy = y / DP - CY;
      for (var x = 0; x < cv.width; x++) {
        var dxx = x / DP - CX;
        var r = Math.sqrt(dxx * dxx + dyy * dyy);
        if (r <= RR + 1) continue;                 // 只看球壁之外
        var o = (y * cv.width + x) * 4;
        var dd = Math.abs(B[o] - A[o]) + Math.abs(B[o + 1] - A[o + 1]) + Math.abs(B[o + 2] - A[o + 2]);
        if (dd > 6) { nOut++; sum += dd; radii.push(Math.round(r)); }
        if (dd > maxD) { maxD = dd; mx = x; my = y; }
      }
    }
    out.outsidePixels = nOut;
    out.outsideSum = sum;
    out.worst = nOut ? { x: mx, y: my, rPx: +(Math.sqrt((mx / DP - CX) ** 2 + (my / DP - CY) ** 2)).toFixed(1),
                         rOverR: +(Math.sqrt((mx / DP - CX) ** 2 + (my / DP - CY) ** 2) / RR).toFixed(3),
                         deg: +(Math.atan2(my / DP - CY, mx / DP - CX) * 180 / Math.PI).toFixed(1),
                         delta: maxD } : null;
    radii.sort(function (a, b) { return a - b; });
    out.rPct = radii.length ? [radii[(radii.length * 0.1) | 0], radii[(radii.length * 0.5) | 0], radii[(radii.length * 0.9) | 0]] : [];
    out.RR = RR;

    // 对照：把指针拖到右下（弧光背向的方向）
    pe('pointermove', CX, CY); dbg(1);
    var C = snap();
    pe('pointermove', CX + RR * 2.2, CY + RR * 2.2); dbg(1);
    var E = snap();
    var n2 = 0, sum2 = 0, max2 = 0, m2x = 0, m2y = 0;
    for (var y2 = 0; y2 < cv.height; y2++) {
      for (var x2 = 0; x2 < cv.width; x2++) {
        var ax = x2 / DP - CX, ay = y2 / DP - CY;
        if (ax * ax + ay * ay <= RR * RR) continue;
        var oo = (y2 * cv.width + x2) * 4;
        var d3 = Math.abs(E[oo] - C[oo]) + Math.abs(E[oo + 1] - C[oo + 1]) + Math.abs(E[oo + 2] - C[oo + 2]);
        if (d3 > 6) { n2++; sum2 += d3; }
        if (d3 > max2) { max2 = d3; m2x = x2; m2y = y2; }
      }
    }
    out.rightDown = { pixels: n2, sum: sum2, worstR: n2 ? +(Math.sqrt((m2x / DP - CX) ** 2 + (m2y / DP - CY) ** 2) / RR).toFixed(3) : 0 };
    document.title = JSON.stringify(out) + ' ## ok';
  }, 900);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_pp3_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(os.tmpdir(), 'pp3-prof')}`,
    '--virtual-time-budget=20000', `--window-size=${process.env.PP_SIZE || '390,844'}`, '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 200); } finally { fs.unlinkSync(tmp); }
try { const i = title.lastIndexOf(' ## '); console.log(JSON.stringify(JSON.parse(title.slice(0, i)), null, 1)); }
catch (e) { console.log(title); }
