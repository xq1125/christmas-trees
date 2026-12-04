/*
 * 真实渲染四页，数 .ex-btn 到底出现几个、分别是什么文字。
 * 用 --dump-dom 拿渲染后的 DOM，比看源码更可靠（能发现"代码在但没渲染"的情况）。
 * 用法：node tools/test-buttons.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const PROBE = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var btns = document.querySelectorAll('.ex-btn');
    var out = ['count=' + btns.length];
    for (var i = 0; i < btns.length; i++) {
      var cs = window.getComputedStyle(btns[i]);
      out.push((btns[i].textContent.trim() || '(空)') + '@op' + cs.opacity);
    }
    var b = document.body;
    out.push('resetKeys=' + (b.getAttribute('data-reset-keys') || '无'));
    document.title = out.join(' | ');
  }, 1500);
});`;

let bad = 0;
for (const f of pages) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  const tmp = path.join(root, `_btn_${f}`);
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');
  let title = '(读取失败)';
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      `--user-data-dir=${process.env.TEMP}\\btn-test-${f}`,
      '--virtual-time-budget=12000', '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = dom.match(/<title>([\s\S]*?)<\/title>/);
    title = m ? m[1] : '(没读到 title)';
  } catch (e) {
    title = 'ERR ' + e.message.slice(0, 60);
  } finally {
    fs.unlinkSync(tmp);
  }
  const ok = /count=2/.test(title) && /重置/.test(title) && /退出/.test(title);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${f}  →  ${title}`);
}
console.log(bad ? `\n${bad} 页没有两个按钮` : '\n四页都渲染出「退出」和「重置」两个按钮');
process.exit(bad ? 1 : 0);
