/*
 * 补上每页 <body> 上真正缺失的 data-reset-keys。
 * 之前 reset-install.js 的幂等检查用 s.includes('data-reset-keys=')，
 * 被退出组件头注释里的示例 <body data-reset-keys="a,b,c"> 误判成"已声明"，
 * 结果真实属性一直没加上，重置按钮不会出现。
 * 用法：node tools/reset-keys-fix.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const KEYS = {
  'gyff.html': 'xmas01.ornamentTree.v1',
  'ycx.html': 'christmas-snowglobe-wishes-v1',
  'hjy.html': 'xmas_gift_best,xmas_gift_plays',
  'djl.html': 'xmas_djl_dest',
};

let bad = 0;
for (const f of Object.keys(KEYS)) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');

  /* 只认真正的 <body ...> 标签行，不认注释里的示例 */
  const m = s.match(/^<body([^>]*)>$/m);
  if (!m) { console.log(`✗ ${f}: 找不到 <body> 标签`); bad++; continue; }
  if (/data-reset-keys="/.test(m[1])) { console.log(`- ${f}: body 上已有 data-reset-keys，跳过`); continue; }

  const before = s.split('\n').length;
  s = s.replace(/^<body([^>]*)>$/m, `<body data-reset-keys="${KEYS[f]}"$1>`);
  fs.writeFileSync(p, s, 'utf8');

  const check = s.match(/^<body([^>]*)>$/m)[1];
  const ok = check.includes(`data-reset-keys="${KEYS[f]}"`) && check.includes('data-rp-tree=');
  console.log(`${ok ? '✓' : '✗'} ${f}: <body${check}>  （${before} → ${s.split('\n').length} 行）`);
  if (!ok) bad++;
}
console.log(bad ? `\n${bad} 处失败` : '\n重置按钮的 key 声明已补齐');
process.exit(bad ? 1 : 0);
