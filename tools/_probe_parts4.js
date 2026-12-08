/* 临时诊断 v4：把「拖指针后球壁外发生变化的像素」逐个列出来，认一认是谁画的 */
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
    function dbg(p) { try { return window.namestarPartsDbg(p); } catch (e) { out.err += 'dbg:' + e.message + ';'; return null; } }
    function pe(t, x, y) {
      cv.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y,
        pointerId: 5, pointerType: 'touch', isPrimary: true, button: 0, buttons: (t === 'pointerup') ? 0 : 1 }));
    }
    var d0 = dbg(30);
    var CX = d0.cx, CY = d0.cy, RR = d0.R, DP = d0.DPR;
    out.shakeOff = d0.shakeOff;
    var PAD = 30;
    var bx = Math.max(0, Math.round((CX - RR - PAD) * DP));
    var by = Math.max(0, Math.round((CY - RR - PAD) * DP));
    var bw = Math.min(cv.width - bx, Math.round((RR * 2 + PAD * 2) * DP));
    var bh = Math.min(cv.height - by, Math.round((RR * 2 + PAD * 2) * DP));
    pe('pointermove', CX, CY); dbg(-1);
    var A = g2.getImageData(bx, by, bw, bh).data;
    pe('pointermove', CX - RR * 2.4, CY - RR * 2.4); dbg(-1);
    var B = g2.getImageData(bx, by, bw, bh).data;
    dbg(-1);                                   // 对照：指针不动，再抓一帧
    var C = g2.getImageData(bx, by, bw, bh).data;
    out.control = (function () {
      var n = 0, mx = 0;
      for (var yy = 0; yy < bh; yy++) {
        var pyy = (by + yy) / DP - CY;
        for (var xx = 0; xx < bw; xx++) {
          var pxx = (bx + xx) / DP - CX;
          var rr = Math.sqrt(pxx * pxx + pyy * pyy);
          if (rr <= RR + 1) continue;
          var ii = (yy * bw + xx) * 4;
          var d3 = Math.abs(B[ii] - C[ii]) + Math.abs(B[ii + 1] - C[ii + 1]) + Math.abs(B[ii + 2] - C[ii + 2]);
          if (d3 > 12) n++;
          if (d3 > mx) mx = d3;
        }
      }
      return { over12: n, maxAbs: mx };
    })();
    var list = [];
    for (var y = 0; y < bh; y++) {
      var py = (by + y) / DP - CY;
      for (var x = 0; x < bw; x++) {
        var px = (bx + x) / DP - CX;
        var r = Math.sqrt(px * px + py * py);
        if (r <= RR + 1) continue;
        var i = (y * bw + x) * 4;
        var dd = (B[i] - A[i]) + (B[i + 1] - A[i + 1]) + (B[i + 2] - A[i + 2]);
        if (Math.abs(dd) > 12) list.push({ x: bx + x, y: by + y, rR: +(r / RR).toFixed(3),
          deg: Math.round(Math.atan2(py, px) * 180 / Math.PI), d: dd,
          a: [A[i], A[i+1], A[i+2]], b: [B[i], B[i+1], B[i+2]] });
      }
    }
    list.sort(function (p, q) { return Math.abs(q.d) - Math.abs(p.d); });
    out.count = list.length;
    out.top = list.slice(0, 10);
    // 名字星群包围盒，用来判断变化点是不是星星
    var ns = null;
    try { ns = window.namestarDebug(0).box; } catch (e) { out.err += 'ns:' + e.message + ';'; }
    out.nameBox = ns;
    out.R = RR; out.CX = CX; out.CY = CY;
    document.title = JSON.stringify(out) + ' ## ok';
  }, 900);
});
`;
const src = fs.readFileSync(path.join(root, target), 'utf8');
const tmp = path.join(root, `_pp4_${target}`);
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
let title = '(读取失败)';
try {
  const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(os.tmpdir(), 'pp4-prof')}`, '--virtual-time-budget=20000',
    `--window-size=${process.env.PP_SIZE || '390,844'}`, '--dump-dom', 'file:///' + tmp.replace(/\\/g, '/')],
    { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/); title = m ? m[1] : '(没读到 title)';
} catch (e) { title = 'ERR ' + e.message.slice(0, 150); } finally { fs.unlinkSync(tmp); }
try { const i = title.lastIndexOf(' ## '); console.log(JSON.stringify(JSON.parse(title.slice(0, i)), null, 1)); }
catch (e) { console.log(title); }
