/*
 * hjy.html 的 .rp-ck 规则没有前导空格（其它三页有两个），
 * 上一版按带缩进的原文匹配所以命中 0 次。这里两种缩进都试一遍。
 * 用法：node tools/rp-ticket-cleanup3.js
 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'hjy.html');

let s = fs.readFileSync(p, 'utf8');
const before = (s.match(/\n/g) || []).length;

const RULE = '.rp-ck{text-align:center;font-size:11px;letter-spacing:.26em;color:#ffcfa8}';
const variants = ['  ' + RULE + '\n', RULE + '\n', '    ' + RULE + '\n'];
let hit = -1;
for (let i = 0; i < variants.length; i++) {
  if (s.split(variants[i]).length - 1 === 1) { hit = i; break; }
}
if (hit < 0) { console.log('✗ 没找到唯一匹配的 .rp-ck 行，不动'); process.exit(1); }

s = s.split(variants[hit]).join('');
const after = (s.match(/\n/g) || []).length;
if (before - after > 40) { console.log(`✗ 行数 ${before} → ${after} 掉太多，不写入`); process.exit(1); }
fs.writeFileSync(p, s, 'utf8');
console.log(`✓ hjy.html: ${before} → ${after} 行（命中缩进变体 ${hit}），.rp-ck 已清`);
