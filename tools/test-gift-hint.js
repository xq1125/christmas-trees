/*
 * 实测四棵树的「🎁 线索」：按钮是否渲染、点击后卡片是否展开、文案是否含该页正确的触发关键词。
 * 用法：node tools/test-gift-hint.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const EXPECT = {
  'gyff.html': '空格',
  'ycx.html': '上岸',
  'hjy.html': '第 3 关',
  'djl.html': '引爆',
};

let bad = 0;
for (const f of Object.keys(EXPECT)) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  const probe = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    var b = document.querySelector('.gh-btn');
    out.push('btn=' + (b ? b.textContent : '无'));
    var c = document.querySelector('.gh-card');
    out.push('closed=' + (c ? (c.classList.contains('gh-open') ? 'NO' : 'yes') : '无'));
    if (b) b.click();
    setTimeout(function () {
      var c2 = document.querySelector('.gh-card');
      out.push('open=' + (c2 && c2.classList.contains('gh-open') ? 'yes' : 'NO'));
      out.push('text=' + (c2 ? c2.textContent.replace(/\\s+/g, ' ').slice(0, 64) : '无'));
      document.title = out.join(' | ');
    }, 400);
  }, 1200);
});`;
  const tmp = path.join(root, `_gh_${f}`);
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  let title = '(读取失败)';
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      `--user-data-dir=${process.env.TEMP}\\gh-${f}`,
      '--virtual-time-budget=12000', '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = dom.match(/<title>([\s\S]*?)<\/title>/);
    title = m ? m[1] : '(没读到 title)';
  } catch (e) { title = 'ERR ' + e.message.slice(0, 50); } finally { fs.unlinkSync(tmp); }

  const ok = /btn=🎁 线索/.test(title) && /open=yes/.test(title) && title.includes(EXPECT[f]);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${f}  →  ${title}`);
}
console.log(bad ? `\n${bad} 页线索不可用` : '\n四棵树的「🎁 线索」都能点开且文案正确');
process.exit(bad ? 1 : 0);
