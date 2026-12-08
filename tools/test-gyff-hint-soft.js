/*
 * 实测 gyff 摇树进度胶囊：摇不同次数后读 HUD 文字，确认不再出现任何数字。
 * 用法：node tools/test-gyff-hint-soft.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gyfthint-'));

function run(shakes, tag) {
  const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    for (var i = 0; i < ${shakes}; i++) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    }
    setTimeout(function () {
      var el = document.getElementById('giftProg');
      var q = document.getElementById('rpQuota');
      document.title = 'n=${shakes} prog=' + (el ? (el.style.display === 'none' ? '(隐藏)' : el.textContent) : '(无元素)')
        + ' quota=' + (q ? q.textContent : '(无)');
    }, 400);
  }, 1300);
});`;
  const tmp = path.join(tmpDir, 'p' + tag + '.html');
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof' + tag)}`,
    '--virtual-time-budget=14000', '--dump-dom',
    '--window-size=1280,900',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = /<title>([\s\S]*?)<\/title>/.exec(dom);
  return m ? m[1] : '(没读到 title)';
}

let bad = 0;
for (const n of [1, 2, 4, 6, 8]) {
  const r = run(n, String(n));
  // 胶囊文字里不能出现数字或斜杠
  const prog = /prog=(.+?) quota=/.exec(r);
  const txt = prog ? prog[1] : '';
  const hasDigit = /[0-9０-９]/.test(txt);
  const ok = !hasDigit;
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${r}`);
}
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(bad ? `\n${bad} 处仍带数字` : '\n进度胶囊已不含任何数字，只给感觉');
process.exit(bad ? 1 : 0);
