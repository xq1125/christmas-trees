/*
 * 把页面里的 RP 模块从 v1 换成 v2 —— 只做「精确子串匹配」，匹配不到就跳过并报错。
 * 绝不用宽松正则：上一版用 [\s\S]*? 把 01 和 03 的正文吃掉了十几万字符。
 * 用法：node tools/rp-swap-v2.js 04-aurora-3d-tree.html [...]
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const ALL = ['01-ornament-tree.html', '02-snow-globe.html', '03-gift-catcher.html', '04-aurora-3d-tree.html'];
const pages = process.argv.length > 2 ? process.argv.slice(2) : ALL;

/* v2 新内容 */
const neu = fs.readFileSync(path.join(root, 'tools', 'rp-module-v2.js'), 'utf8').replace(/\s+$/, '');

/* v1 旧内容：从 rp-module.txt 的 JS 区块里取 <script>…</script> 之间的原文 */
const txt = fs.readFileSync(path.join(root, 'tools', 'rp-module.txt'), 'utf8');
const block = txt.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/);
if (!block) { console.error('无法从 rp-module.txt 提取 v1 模块原文'); process.exit(1); }
const old = block[1].replace(/\s+$/, '');

/* 先自检：v1 原文必须是模块自己的代码，不能长到离谱 */
if (old.length > 20000) { console.error(`v1 提取异常，长度 ${old.length}，中止`); process.exit(1); }
console.log(`v1 模块 ${old.length} 字符，v2 模块 ${neu.length} 字符\n`);

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) { console.log(`${f}: 文件不存在`); bad++; continue; }
  const before = fs.readFileSync(p, 'utf8');
  const linesBefore = before.split('\n').length;
  const idx = before.indexOf(old);
  if (idx < 0) {
    console.log(`${f}: 没有精确匹配到 v1 模块（可能已是 v2，或文本有出入）—— 跳过`);
    bad++;
    continue;
  }
  if (before.indexOf(old, idx + old.length) >= 0) {
    console.log(`${f}: 匹配到多处 v1 模块 —— 为安全起见跳过`);
    bad++;
    continue;
  }
  const after = before.slice(0, idx) + neu + before.slice(idx + old.length);
  const linesAfter = after.split('\n').length;
  /* 护栏：行数只允许小幅变化，暴跌说明匹配范围异常 */
  if (linesAfter < linesBefore - 40) {
    console.log(`${f}: 行数 ${linesBefore} → ${linesAfter}，跌幅异常，中止且不写入`);
    bad++;
    continue;
  }
  fs.writeFileSync(p, after, 'utf8');
  console.log(`${f}: 已换成 v2（${linesBefore} 行 → ${linesAfter} 行）`);
}
console.log(bad ? `\n${bad} 个文件未处理，请人工确认` : '\n完成');
process.exit(bad ? 1 : 0);
