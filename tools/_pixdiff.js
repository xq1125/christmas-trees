/* 临时：逐像素同构回归 —— 定种子 + 钉死 rAF 时间戳 + toDataURL 读回（不用 --screenshot）
 * 用法：node tools/_pixdiff.js <文件A> <文件B> [帧数] */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const pyExe = 'C:\\Users\\zhengkaiyu01\\.leihuo-dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
const FRAMES = parseInt(process.argv[4] || '120', 10);

const seed = `
(function () {
  var a = 0x12345678;
  Math.random = function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  // 从第 0 帧起就接管 rAF：页面自己排的第一帧也会被接住，
  // 这样两个文件跑的是完全同一串时间戳，不会差在「接管前多跑了几帧」。
  window.__q = [];
  window.requestAnimationFrame = function (f) { window.__q.push(f); return 0; };
})();`;

function capture(file, outPng) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const probe = `
(function () {
  function emit(s) {
    var p = document.getElementById('pix');
    if (!p) { p = document.createElement('pre'); p.id = 'pix';
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      var cv = document.querySelector('canvas');
      if (!cv || !window.__q || !window.__q.length) { emit('ERR no-loop'); return; }
      var ts = 16.6667;
      for (var i = 0; i < ${FRAMES}; i++) {
        var q = window.__q; window.__q = [];
        for (var j = 0; j < q.length; j++) { try { q[j](ts); } catch (e) {} }
        ts += 16.6667;
      }
      try { emit(cv.toDataURL('image/png')); } catch (e) { emit('ERR ' + e.message); }
    }, 400);
  });
})();`;
  const tmp = path.join(tmpDir, path.basename(file) + '.shot.html');
  fs.writeFileSync(tmp,
    src.replace('<script>', `<script>${seed}</script><script>`)
       .replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(tmpDir, 'p' + Math.random().toString(36).slice(2, 8))}`,
    '--virtual-time-budget=12000', '--window-size=1280,900', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 27 });
  const m = dom.match(/<pre id="pix"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m || m[1].indexOf('data:image/png;base64,') !== 0) throw new Error(file + ' 没拿到图: ' + (m ? m[1].slice(0, 60) : '无 #pix'));
  fs.writeFileSync(outPng, Buffer.from(m[1].slice('data:image/png;base64,'.length), 'base64'));
  console.log('  -> ' + path.basename(outPng) + '  ' + (fs.statSync(outPng).size / 1024).toFixed(0) + ' KB');
}

const py = String.raw`
import sys, hashlib
from PIL import Image, ImageChops
a = Image.open(sys.argv[1]).convert('RGB'); b = Image.open(sys.argv[2]).convert('RGB')
print('size', a.size, b.size)
if a.size != b.size: print('SIZE DIFF'); sys.exit(0)
d = ImageChops.difference(a, b)
hist = d.convert('L').histogram()
total = a.size[0] * a.size[1]
nz = total - hist[0]
ext = d.getextrema()
print('perChannelMaxDelta', ext)
print('diffPixels %d/%d = %.6f%%' % (nz, total, 100.0 * nz / total))
print('bbox', d.getbbox())
w, h = a.size
px = d.load()
g = [[0] * 10 for _ in range(6)]
for y in range(h):
    for x in range(w):
        p = px[x, y]
        if p[0] + p[1] + p[2] > 2:
            g[int(y * 6.0 / h)][int(x * 10.0 / w)] += 1
for row in g:
    print('  ' + ' '.join('%5d' % v for v in row))
pts = []
W, H = w, h
topPad, bottomPad = 78.0, 132.0
availH = max(220.0, H - topPad - bottomPad)
R = min(W * 0.36, availH * 0.46)
R = max(90.0, min(300.0, R))
cx, cy = W * 0.5, topPad + availH * 0.5 - R * 0.06
inside = outside = 0
for y in range(h):
    for x in range(w):
        p = px[x, y]
        if p[0] + p[1] + p[2] > 2:
            r = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if r <= R: inside += 1
            else: outside += 1
            pts.append((x, y, a.getpixel((x, y)), b.getpixel((x, y))))
print('globe cx=%.1f cy=%.1f R=%.1f  diffInsideRim=%d diffOutsideRim=%d' % (cx, cy, R, inside, outside))
print('first pts:')
for t in pts[:24]:
    print('   ', t)
print('md5 a', hashlib.md5(a.tobytes()).hexdigest())
print('md5 b', hashlib.md5(b.tobytes()).hexdigest())
`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixdiff-'));
try {
  const A = path.join(tmpDir, 'a.png'), B = path.join(tmpDir, 'b.png');
  capture(process.argv[2], A);
  capture(process.argv[3], B);
  if (process.env.PIX_KEEP) {
    fs.copyFileSync(A, path.join(root, 'shots', 'pix-A.png'));
    fs.copyFileSync(B, path.join(root, 'shots', 'pix-B.png'));
    console.log('kept shots/pix-A.png shots/pix-B.png');
  }
  const s = path.join(tmpDir, 'd.py');
  fs.writeFileSync(s, py, 'utf8');
  console.log(execFileSync(pyExe, [s, A, B], { encoding: 'utf8' }));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
