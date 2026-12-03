/*
 * 实测 gyff 的"多摇几下才掉礼盒"：
 * 用 headless Chrome 跑真实页面，按 N 次空格，读 HUD 进度文字和礼盒是否出现。
 * 用法：node tools/test-shake-gate.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');

// 注入：按 n 次空格后，把 HUD 进度 + 礼盒状态写进 document.title，供 --dump-dom 读取
function makeProbe(n) {
  const inject = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    for (var i = 0; i < ${n}; i++) {
      /* 只派发一次：真实按键落在 document 上，会自己冒泡到 window */
      document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
    }
    setTimeout(function () {
      var p = document.getElementById('giftProg');
      var q = document.getElementById('rpQuota');
      out.push('shakes=' + ${n});
      out.push('prog=' + (p ? (p.style.display === 'none' ? '隐藏' : p.textContent) : '无'));
      out.push('quota=' + (q ? q.textContent : '无'));
      out.push('toast=' + (function () { var t = document.querySelector('.toast, #toast'); return t ? t.textContent.slice(0, 24) : '无'; })());
      document.title = out.join(' | ');
    }, 500);
  }, 900);
});
</script></body>`;
  return src.replace('</body>', inject);
}

function run(n) {
  const tmp = path.join(root, `_probe_${n}.html`);
  fs.writeFileSync(tmp, makeProbe(n), 'utf8');
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox',
      `--user-data-dir=${process.env.TEMP}\\shake-probe-${n}`,   // 每轮干净档案，避免上一轮的礼盒残留
      '--virtual-time-budget=15000', '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const m = dom.match(/<title>([\s\S]*?)<\/title>/);
    return m ? m[1] : '(没读到 title)';
  } finally {
    fs.unlinkSync(tmp);
  }
}

for (const n of [1, 3, 5, 8, 12]) {
  console.log(`摇 ${n} 下 → ${run(n)}`);
}
