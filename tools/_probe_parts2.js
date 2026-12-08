/* 临时诊断 v2：
 *  A) 猛摇 25 次，看有没有粒子穿过「p.v < FLOOR_V」这个洞跑到单位圆外
 *  B) 冻结时间，只改指针位置，看球外像素和是否随「高光被拖到边缘」而变化
 * 用法：node tools/_probe_parts2.js [页面]   PP_SIZE=390,844 */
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
    out.R = RR;

    // —— A) 25 次猛摇，逐次记录是否出现 d>1 ——
    var esc = 0, escMax = 0, samples = [];
    for (var s = 0; s < 25; s++) {
      var ang = s * 0.51;
      var x0 = CX + Math.cos(ang) * RR * 0.15, y0 = CY + Math.sin(ang) * RR * 0.15;
      pe('pointerdown', x0, y0);
      for (var k = 1; k <= 5; k++) { pe('pointermove', x0 + Math.cos(ang) * 60 * k, y0 + Math.sin(ang) * 60 * k); dbg(1); }
      pe('pointerup', x0 + Math.cos(ang) * 300, y0 + Math.sin(ang) * 300);
      var dd = dbg(24);
      if (dd.parts.out > 0) { esc++; if (dd.parts.maxd > escMax) escMax = dd.parts.maxd; samples.push([s, dd.parts.out, dd.parts.maxd, dd.parts.worst]); }
    }
    out.escapeRounds = esc; out.escapeMaxD = escMax; out.escapeSamples = samples.slice(0, 6);
    var dA = dbg(0);
    out.partsAfter25 = { n: dA.parts.n, maxd: dA.parts.maxd, out: dA.parts.out, overClip: dA.parts.overClip };

    // —— B) 冻结时间，只挪指针，看球外像素和 ——
    function outsideSum() {
      var img = g2.getImageData(0, 0, cv.width, cv.height);
      var d = img.data, s = 0, step = 1;
      var rr = (RR + 2) * (RR + 2);
      for (var y = 0; y < cv.height; y += step) {
        var dyy = y / DP - CY;
        for (var x = 0; x < cv.width; x += step) {
          var dxx = x / DP - CX;
          if (dxx * dxx + dyy * dyy <= rr) continue;
          var o = (y * cv.width + x) * 4;
          s += d[o] + d[o + 1] + d[o + 2];
        }
      }
      return s;
    }
    dbg(1);                                  // 让画面稳定一帧
    pe('pointermove', CX, CY);               // 指针在球心
    dbg(1);
    var a0 = outsideSum();
    pe('pointermove', CX + RR * 2.2, CY + RR * 2.2);   // 拖到球外右下
    dbg(1);
    var a1 = outsideSum();
    pe('pointermove', CX - RR * 2.2, CY - RR * 2.2);   // 拖到球外左上
    dbg(1);
    var a2 = outsideSum();
    pe('pointermove', CX, CY);
    dbg(1);
    var a3 = outsideSum();
    pe('pointermove', CX + RR * 2.2, CY + RR * 2.2);
    dbg(1);
    var a4 = outsideSum();
    out.outside = { center: a0, dragRightDown: a1, dragLeftUp: a2, backToCenter: a3, againRD: a4,
                    spillRD: a1 - a0, spillLU: a2 - a0, drift: a3 - a0, spillRD2: a4 - a0 };
    var dB = dbg(0);
    out.hoverLen = dB.hoverLen; out.hlOuter = dB.hlOuter; out.rimPx = dB.rimPx;
    document.title = JSON.stringify(out) + ' ## ok';
  }, 900);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_pp2_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(os.tmpdir(), 'pp2-prof')}`,
    '--virtual-time-budget=30000', `--window-size=${process.env.PP_SIZE || '390,844'}`, '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 200); } finally { fs.unlinkSync(tmp); }
try { const i = title.lastIndexOf(' ## '); console.log(JSON.stringify(JSON.parse(title.slice(0, i)), null, 1)); }
catch (e) { console.log(title); }
