/*
 * 验证"彻底重置"对话框：是否渲染、是否列出礼盒记录、有未兑奖券时是否显示兑换码
 * 与"复制兑换码"按钮、点确认是否真的清掉了礼盒 key。
 * 用法：node tools/test-full-reset.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fullreset-'));

const PAGES = { 'ycx.html': '02', 'gyff.html': '01', 'hjy.html': '03', 'djl.html': '04' };

function run(file, probe, tag) {
  const src = fs.readFileSync(path.join(root, file), 'utf8');
  const tmp = path.join(tmpDir, `p-${tag}.html`);
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + tag)}`,
    '--virtual-time-budget=16000', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const m = dom.match(/<title>([\s\S]*?)<\/title>/);
  return m ? m[1] : '(没读到 title)';
}

/* 先塞一张"已拆"的兑奖券，再打开重置对话框，读它显示了什么 */
const PROBE = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    try {
      var T = document.body.getAttribute('data-rp-tree');
      localStorage.setItem('xmas_rp_done_' + T, '1');
      localStorage.setItem('xmas_rp_ticket_' + T, JSON.stringify({
        amount: 6.6, code: 'XMAS' + T + '-TEST-66', ts: '2026-12-04 16:00', tree: T
      }));
      var btns = document.querySelectorAll('.ex-btn');
      out.push('btns=' + btns.length);
      var reset = null;
      for (var i = 0; i < btns.length; i++) if (btns[i].textContent.indexOf('重置') >= 0) reset = btns[i];
      out.push('resetBtn=' + (reset ? 'yes' : 'NO'));
      if (reset) reset.click();
      setTimeout(function () {
        var mask = document.querySelector('.rs-mask');
        out.push('dialog=' + (mask && mask.classList.contains('on') ? 'open' : 'NO'));
        var txt = mask ? mask.textContent.replace(/\\s+/g, ' ') : '';
        /* 用户要求"不要写这么多"：现在只有一句话 + 取消/确认两个按钮 */
        out.push('只有两个按钮=' + (mask && mask.querySelectorAll('.rs-b').length === 2 ? 'yes' : 'NO'));
        out.push('有取消=' + (document.getElementById('rsCancel') ? 'yes' : 'NO'));
        out.push('有确认=' + (document.getElementById('rsGo') ? 'yes' : 'NO'));
        out.push('不该有第三按钮=' + (document.getElementById('rsCopy') ? 'NO' : 'yes'));
        out.push('不该有清单=' + (/rs-list|<li>/.test(mask ? mask.innerHTML : '') ? 'NO' : 'yes'));
        out.push('不该有码=' + (/XMAS\\d{2}-/.test(txt) ? 'NO' : 'yes'));
        out.push('提到清空=' + (/清空/.test(txt) ? 'yes' : 'NO'));
        out.push('字数=' + txt.length);
        document.title = out.join(' | ');
      }, 600);
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 1300);
});`;

let bad = 0;
for (const f of Object.keys(PAGES)) {
  const r = run(f, PROBE, PAGES[f]);
  const ok = /dialog=open/.test(r) && /只有两个按钮=yes/.test(r) &&
             /有取消=yes/.test(r) && /有确认=yes/.test(r) &&
             /不该有第三按钮=yes/.test(r) && /不该有清单=yes/.test(r) &&
             /不该有码=yes/.test(r) && /提到清空=yes/.test(r);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${f} → ${r}`);
}

/* 确认重置会 location.reload()，headless 下会无限重载。
   所以改成：记录 removeItem 实际清掉了哪些 key，写进 localStorage，
   重载后的第二次加载再把它读出来写进 title —— 这样绕开重载问题。 */
const PROBE_GO = `
window.addEventListener('load', function () {
  var prev = null;
  try { prev = localStorage.getItem('__probe_cleared'); } catch (e) {}
  if (prev) {
    setTimeout(function () {
      var dlg = 'no';
      try { dlg = localStorage.getItem('__probe_dialog') || 'no'; } catch (e) {}
      document.title = 'dialog=' + dlg + ' cleared=' + prev;
    }, 300);
    return;
  }
  var realRemove = Storage.prototype.removeItem;
  /* 每清一个 key 就立刻落盘，这样即使随后 reload 也能查到清过哪些 */
  Storage.prototype.removeItem = function (k) {
    try {
      var acc = JSON.parse(localStorage.getItem('__probe_cleared') || '[]');
      acc.push(String(k));
      localStorage.setItem('__probe_cleared', JSON.stringify(acc));
    } catch (e) {}
    return realRemove.call(this, k);
  };
  setTimeout(function () {
    try {
      var T = document.body.getAttribute('data-rp-tree');
      localStorage.setItem('xmas_rp_done_' + T, '1');
      localStorage.setItem('xmas_rp_ticket_' + T, JSON.stringify({ amount: 6.6, code: 'XMAS-GO-66', ts: 'x' }));
      localStorage.setItem('xmas_rp_all', '3');
      var btns = document.querySelectorAll('.ex-btn'), reset = null;
      for (var i = 0; i < btns.length; i++) if (btns[i].textContent.indexOf('重置') >= 0) reset = btns[i];
      if (reset) reset.click();
      setTimeout(function () {
        var go = document.getElementById('rsGo');
        if (!go) { document.title = 'NO 确认按钮'; return; }
        try { localStorage.setItem('__probe_dialog', 'ok'); } catch (e) {}
        go.click();
      }, 500);
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 1300);
});`;

console.log('\n--- 点确认重置后实际清掉了哪些 key（ycx）---');
const r2 = run('ycx.html', PROBE_GO, 'go');
console.log('  ' + r2);
let list = [];
const mm = /cleared=(\[[\s\S]*?\])/.exec(r2);
if (mm) { try { list = JSON.parse(mm[1]); } catch (e) {} }
const T = '02';
const need = ['xmas_rp_done_' + T, 'xmas_rp_ticket_' + T, 'xmas_rp_all'];
const clicked = /dialog=ok/.test(r2);
const missing = need.filter(k => !list.includes(k));
const cleared = clicked && missing.length === 0;
console.log('  实际 removeItem 调用: ' + JSON.stringify(list));
console.log(cleared ? '  ✓ 礼盒记录与兑换码确实被清空' : `  ✗ 未清空，缺少 ${JSON.stringify(missing)}（dialog=${clicked}）`);
if (!cleared) bad++;

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(bad ? `\n${bad} 处问题` : '\n彻底重置：对话框、兑换码提示、复制按钮、实际清空 全部正常');
process.exit(bad ? 1 : 0);
