/*
 * 券面与提示文案不再出现具体账号 @xq1125，改成"发给创作者"。
 * 注意：github.com/xq1125/christmas-trees 是提交 Issue 用的仓库地址，
 * 属于功能链接不是展示文案，这里不动它。
 * 只做精确子串替换，命中数不为 1 就整页不写。
 * 用法：node tools/ticket-anon.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const EDITS = [
  [`📸 <b>截图这张券</b>发给 @xq1125 就能兑奖 · 一张券一次`,
   `📸 <b>截图这张券</b>发给创作者就能兑奖 · 一张券一次`],
  [`toast('浏览器拦住了新窗口，截图发给 @xq1125 也行')`,
   `toast('浏览器拦住了新窗口，截图发给创作者也行')`],
];

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const age = Date.now() - fs.statSync(p).mtimeMs;
  if (age < 90 * 1000) { console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，跳过`); bad++; continue; }

  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;

  let ok = true;
  for (const [o, n] of EDITS) {
    const c = s.split(o).length - 1;
    if (c !== 1) { console.log(`✗ ${f}: 命中 ${c} 次（应为 1）：${o.slice(0, 40)}`); ok = false; }
  }
  if (!ok) { bad++; continue; }
  for (const [o, n] of EDITS) s = s.split(o).join(n);

  /* 展示文案里不该再有 @xq1125；仓库 URL 里的那一处必须还在 */
  const atHandle = s.split('@xq1125').length - 1;
  if (atHandle !== 0) { console.log(`✗ ${f}: 仍残留 ${atHandle} 处 @xq1125 展示文案，不写入`); bad++; continue; }
  const repoUrl = s.split('github.com/xq1125/christmas-trees').length - 1;
  if (repoUrl !== 1) { console.log(`✗ ${f}: 仓库 Issue 链接数量异常（${repoUrl}），不写入`); bad++; continue; }

  const after = (s.match(/\n/g) || []).length;
  if (before - after > 20) { console.log(`✗ ${f}: 行数 ${before} → ${after} 掉太多，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: 文案已匿名化，仓库 Issue 链接保留`);
}
console.log(bad ? `\n${bad} 页未处理` : '\n四棵树的券面都不再出现具体账号');
process.exit(bad ? 1 : 0);
