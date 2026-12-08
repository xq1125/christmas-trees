/* 临时诊断：摇球后粒子是否跑到玻璃球外（物理逃逸 / 绘制映射 / 光晕溢出）
 * 用法：node tools/_probe_parts.js [页面] [pumpFrames] —— 结果写进 document.title */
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
    if (!d0) { document.title = JSON.stringify({ err: out.err }) + ' ## fail'; return; }
    out.R = d0.R; out.cx = d0.cx; out.cy = d0.cy; out.W = d0.W; out.H = d0.H; out.DPR = d0.DPR;
    out.floorV = d0.floorV; out.floorU = d0.floorU;
    var cx = d0.cx, cy = d0.cy, R = d0.R;

    for (var s = 0; s < 5; s++) {
      var ang = s * 1.27;
      var x0 = cx + Math.cos(ang) * R * 0.2, y0 = cy + Math.sin(ang) * R * 0.2;
      pe('pointerdown', x0, y0);
      for (var k = 1; k <= 6; k++) {
        pe('pointermove', x0 + Math.cos(ang) * 46 * k, y0 + Math.sin(ang) * 46 * k);
        dbg(1);
      }
      pe('pointerup', x0 + Math.cos(ang) * 280, y0 + Math.sin(ang) * 280);
      dbg(70);
    }
    out.afterShakes = dbg(0);

    // 静置十秒：逃逸的粒子是被清掉了，还是永远卡在外面
    out.after10s = dbg(600);

    // —— 屏幕像素：球外区域在「有粒子 / 无粒子」两种状态下是否有差异 ——
    function outsideSum() {
      var img = g2.getImageData(0, 0, cv.width, cv.height);
      var d = img.data, s = 0, step = 2;
      var rr = (R + 4) * (R + 4);
      for (var y = 0; y < cv.height; y += step) {
        var dyy = y / d0.DPR - cy;
        for (var x = 0; x < cv.width; x += step) {
          var dxx = x / d0.DPR - cx;
          if (dxx * dxx + dyy * dyy <= rr) continue;
          var o = (y * cv.width + x) * 4;
          s += d[o] + d[o + 1] + d[o + 2];
        }
      }
      return s;
    }
    dbg(1);
    var withP = outsideSum();
    out.withP = withP;
    dbg(240);            // 再走 4 秒，让逃逸粒子飘一飘
    var withP2 = outsideSum();
    out.outsideDrift = withP2 - withP;
    out.later = dbg(0);

    var d3 = dbg(0);
    out.hoverLen = d3.hoverLen; out.hlOuter = d3.hlOuter; out.rimPx = d3.rimPx;

    document.title = JSON.stringify(out) + ' ## ok';
  }, 900);
});
`;

const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_pp_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(os.tmpdir(), 'pp-prof')}`,
    '--virtual-time-budget=25000', `--window-size=${process.env.PP_SIZE || '390,844'}`, '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 200); } finally { fs.unlinkSync(tmp); }
try {
  const i = title.lastIndexOf(' ## ');
  const R = JSON.parse(title.slice(0, i));
  console.log(JSON.stringify(R, null, 1));
} catch (e) { console.log(title); }
