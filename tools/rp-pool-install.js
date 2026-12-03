/*
 * 把 tools/rp-pool-snippet.js 作为新的 <script> 块插入四棵树的 </body> 之前。
 * 只做精确子串替换，绝不用跨行正则 —— 上次就是这么把正文吃掉的。
 * 用法：node tools/rp-pool-install.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];
const snippet = fs.readFileSync(path.join(root, 'tools', 'rp-pool-snippet.js'), 'utf8').replace(/\s+$/, '');

const MARK = '/* 奖池一览 —— 拆完礼物后能看见：';   // 幂等标记：已插入就跳过
let fail = 0;

for (const f of pages) {
  const p = path.join(root, f);
  const src = fs.readFileSync(p, 'utf8');
  const linesBefore = src.split('\n').length;

  if (src.indexOf(MARK) >= 0) { console.log(`- ${f}: 已插入过，跳过`); continue; }

  /* 找 </body>，两种行尾都试 */
  let out = null;
  for (const tag of ['\n</body>', '\r\n</body>']) {
    const i = src.indexOf(tag);
    if (i < 0) continue;
    if (src.indexOf(tag, i + 1) >= 0) { console.log(`✗ ${f}: 有多个 </body>，中止`); fail++; out = 'SKIP'; break; }
    out = src.slice(0, i) + '\n\n<script>\n' + snippet + '\n</script>' + src.slice(i);
    break;
  }
  if (out === null) { console.log(`✗ ${f}: 找不到 </body>`); fail++; continue; }
  if (out === 'SKIP') continue;

  const linesAfter = out.split('\n').length;
  if (linesAfter <= linesBefore) { console.log(`✗ ${f}: 行数 ${linesBefore} → ${linesAfter} 没增加，中止不写入`); fail++; continue; }

  fs.writeFileSync(p, out, 'utf8');
  console.log(`✓ ${f}: ${linesBefore} → ${linesAfter} 行，已插入奖池一览`);
}
process.exit(fail ? 1 : 0);
