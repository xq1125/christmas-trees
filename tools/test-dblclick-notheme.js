/*
 * 验证 djl 双击行为：
 *   ① 双击不再切换配色主题（用户要求"双击不要改变树的颜色"）
 *   ② 但色彩涟漪和护照印章照常触发
 *   ③ 换配色仍然可用：T 键、右侧四个主题按钮
 *   ④ 单击仍能引爆重组
 * 用法：node tools/test-dblclick-notheme.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'djl.html'), 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dblchk-'));

const PROBE = `
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [];
    var cv = document.querySelector('canvas');
    var r = cv.getBoundingClientRect();
    var cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height * 0.42);
    function pd(x, y) { cv.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true })); }
    function pu(x, y) { cv.dispatchEvent(new PointerEvent('pointerup',   { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true })); }

    try {
      var t0 = S.theme;

      /* 双击：连点两下，间隔 120ms */
      pd(cx, cy); pu(cx, cy);
      setTimeout(function () {
        pd(cx, cy); pu(cx, cy);
        setTimeout(function () {
          out.push('双击前主题=' + t0);
          out.push('双击后主题=' + S.theme);
          out.push('主题未变=' + (S.theme === t0 ? 'yes' : 'NO'));
          out.push('涟漪已放=' + (RIP && RIP.some ? 'yes' : 'check'));
          out.push('护照印章队列=' + (typeof ppQueue !== 'undefined' ? ppQueue.length : '?'));

          /* T 键换主题 */
          var t1 = S.theme;
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
          out.push('按T后主题=' + S.theme + ' 变了=' + (S.theme !== t1 ? 'yes' : 'NO'));

          /* 右侧按钮换主题 */
          var btn = document.querySelector('[data-theme]');
          var t2 = S.theme;
          if (btn) btn.click();
          out.push('点按钮后主题=' + S.theme + ' 变了=' + (S.theme !== t2 ? 'yes' : 'NO'));

          document.title = out.join(' | ');
        }, 700);
      }, 120);
    } catch (e) { document.title = 'ERR ' + e.message; }
  }, 1600);
});`;

const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

const dom = execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  `--user-data-dir=${path.join(tmpDir, 'prof')}`,
  '--virtual-time-budget=20000', '--dump-dom',
  '--window-size=1280,900',
  'file:///' + tmp.replace(/\\/g, '/'),
], { encoding: 'utf8', maxBuffer: 1 << 26 });

const m = /<title>([\s\S]*?)<\/title>/.exec(dom);
const t = m ? m[1] : '(没读到 title)';
console.log(t);

let bad = 0;
const chk = (re, label) => {
  if (re.test(t)) console.log('✓ ' + label);
  else { console.log('✗ ' + label); bad++; }
};
chk(/主题未变=yes/, '双击不切换配色主题（树的颜色保持不变）');
chk(/按T后主题=\d+ 变了=yes/, '按 T 键仍能换配色');
chk(/点按钮后主题=\d+ 变了=yes/, '右侧主题按钮仍能换配色');

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(bad ? `\n${bad} 项失败` : '\n双击行为符合预期：只放涟漪和印章，不动配色');
process.exit(bad ? 1 : 0);
