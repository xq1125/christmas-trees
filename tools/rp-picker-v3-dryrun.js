/* 干跑：只验证 rp-picker-v3 的起止锚点在四页里各命中一次，不写任何文件 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];
const A_START = "  var PICK_N = 6, pickWrap = null, pickCells = [], pendingTitle = '';";
const A_END = '\n  function show(amount, title) {';

let bad = 0;
for (const f of pages) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const c0 = s.split(A_START).length - 1;
  const c1 = s.split(A_END).length - 1;
  const already = s.includes('startShuffle') && s.includes('PICK_FACE');
  const ok = already || (c0 === 1 && c1 === 1);
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${f}: 起点锚 ${c0} 次 / 终点锚 ${c1} 次 / 已是v3=${already}`);
  if (!already && c0 === 1 && c1 === 1) {
    const i0 = s.indexOf(A_START), i1 = s.indexOf(A_END, i0);
    console.log(`    旧块 ${s.slice(i0, i1).split('\n').length} 行，含 choose=${(s.slice(i0, i1).match(/function choose/g) || []).length} showPicker=${(s.slice(i0, i1).match(/function showPicker/g) || []).length}`);
  }
}
console.log(bad ? `\n${bad} 页锚点有问题，安装脚本会拒绝写入` : '\n锚点全部唯一命中，等代理收工就能装');
process.exit(bad ? 1 : 0);
