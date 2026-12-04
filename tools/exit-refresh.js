/*
 * 把四棵树里内嵌的"退出 + 重置"组件换成 tools/exit-snippet.js 的最新内容。
 * 做法：定位含标记的那个 <script> 块，整块替换内部文本。
 * 只做 indexOf / lastIndexOf 定位 + 切片拼接，不用跨行正则。
 * 用法：node tools/exit-refresh.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const MARK = '退出 + 重置 —— 每棵树都是独立礼物';
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const body = fs.readFileSync(path.join(root, 'tools', 'exit-snippet.js'), 'utf8').replace(/\s+$/, '');

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const src = fs.readFileSync(p, 'utf8');
  const before = (src.match(/\n/g) || []).length;

  const at = src.indexOf(MARK);
  if (at < 0) { console.log(`✗ ${f}: 找不到组件标记`); bad++; continue; }
  const i0 = src.lastIndexOf('<script>', at);
  const i1 = src.indexOf('\n</script>', at);
  if (i0 < 0 || i1 < 0) { console.log(`✗ ${f}: 组件块边界不完整`); bad++; continue; }

  const out = src.slice(0, i0) + '<script>\n' + body + src.slice(i1);
  const after = (out.match(/\n/g) || []).length;
  if (after < before - 10) { console.log(`✗ ${f}: 行数 ${before} → ${after} 跌太多，不写入`); bad++; continue; }

  fs.writeFileSync(p, out, 'utf8');
  /* 断言：内嵌块必须与母本逐字一致（不写死具体透明度，免得改样式就误报） */
  const at2 = out.indexOf(MARK);
  const i20 = out.lastIndexOf('<script>', at2);
  const i21 = out.indexOf('\n</script>', at2);
  const embedded = out.slice(i20 + '<script>\n'.length, i21).replace(/\s+$/, '');
  const same = embedded === body;
  console.log(`${same ? '✓' : '⚠'} ${f}: ${before} → ${after} 行，内嵌组件与母本${same ? '一致' : '不一致'}`);
  if (!same) bad++;
}
console.log(bad ? `\n${bad} 处问题` : '\n四棵树的退出/重置组件已与母本同步');
process.exit(bad ? 1 : 0);
