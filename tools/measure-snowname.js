/*
 * 客观量 gyff 雪地刻字的真实包围盒：它到底居不居中、糊到什么程度。
 * 用注入探针读 snowname 的真实几何值，并把结果写进 document.title。
 * 用法：node tools/measure-snowname.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snowm-'));

const PROBE = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    try {
      var g = window.snownameDebug ? window.snownameDebug() : null;
      out.push('debug=' + (g ? 'yes' : 'no'));
      if (g) {
        out.push('W=' + g.W);
        out.push('nameCx=' + (g.cx !== undefined ? Math.round(g.cx) : '?'));
        out.push('canvasCx=' + (g.W !== undefined ? Math.round(g.W / 2) : '?'));
        out.push('off=' + (g.cx !== undefined && g.W !== undefined ? Math.round(g.cx - g.W / 2) : '?'));
        out.push('x0=' + Math.round(g.x0) + ' x1=' + Math.round(g.x1));
        out.push('nameW=' + Math.round(g.w) + ' pct=' + (g.w / g.W * 100).toFixed(1) + '%');
        out.push('leftMargin=' + Math.round(g.x0) + ' rightMargin=' + Math.round(g.W - g.x1));
        out.push('asym=' + Math.round((g.W - g.x1) - g.x0));
      }
    } catch (e) { out.push('ERR ' + e.message); }
    document.title = out.join(' | ');
  }, 1500);
});`;

const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

for (const size of ['1280,900', '800,600']) {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + size.replace(',', ''))}`,
    '--virtual-time-budget=12000', '--dump-dom',
    '--window-size=' + size,
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  console.log(`窗口 ${size} →`, m ? m[1] : '(没读到 title)');
}

fs.rmSync(tmpDir, { recursive: true, force: true });
