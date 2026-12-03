/*
 * 给 hjy.html 装"选红包"环节（第三版）。
 * hjy 是混合行尾（多数 LF、夹少量 CRLF），所以：
 *   · 匹配统一在 LF 化的文本上做
 *   · 写回时只替换模块块本身，其余字节原样保留
 * 用法：node tools/rp-picker-hjy.js
 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'hjy.html');

const raw = fs.readFileSync(p, 'utf8');
const src = raw.replace(/\r\n/g, '\n');          // 只在内存里归一，用于定位与匹配

const A_START = '/* =====================================================================\n   圣诞礼盒模块 RP v2';
const A_END = '\n})();\n</script>';

const i = src.indexOf(A_START);
if (i < 0) { console.error('✗ 找不到模块块起点'); process.exit(1); }
const j = src.indexOf(A_END, i);
if (j < 0) { console.error('✗ 找不到模块块终点'); process.exit(1); }
const BLOCK = src.slice(i, j + A_END.length);
console.log(`hjy 模块块 ${BLOCK.length} 字符 / ${BLOCK.split('\n').length} 行`);
if (BLOCK.includes('showPicker')) { console.log('已经装过，跳过'); process.exit(0); }

/* 复用 rp-picker.js 里的组件文本，避免两份实现走偏 */
const pickerSrc = fs.readFileSync(path.join(__dirname, 'rp-picker.js'), 'utf8');
const PICKER = pickerSrc.match(/const PICKER = `([\s\S]*?)`;\n\nconst INS/)[1];

const INS = [
  ['  function show(amount, title) {', PICKER + '  function show(amount, title) {'],
  ['  function hide() {\n    if (!wrap) return;',
   '  function hide() {\n    if (pickWrap && pickWrap.classList.contains(\'on\')) { hidePicker(); openFlag = false; return; }\n    if (!wrap) return;'],
  [`      var amount = pick();\n      set(K_DONE + TREE, '1');\n      set(K_ALL, drawnCount());\n      last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE };\n      show(amount, title);\n      return true;`,
   `      showPicker(title);\n      return true;`],
];

function rep(s, o, n) { const c = s.split(o).length - 1; return [s.split(o).join(n), c]; }

let NEW = BLOCK;
for (const [o, n] of INS) {
  const [s, c] = rep(NEW, o, n);
  if (c !== 1) { console.error(`✗ 插入命中 ${c} 次（应为 1）：${o.split('\n')[0].trim().slice(0, 44)}`); process.exit(1); }
  NEW = s;
  console.log(`  插入 ok：${o.split('\n')[0].trim().slice(0, 46)}`);
}

/* 写回：用 LF 化的整篇文本替换模块块，再原样落盘。
   顺带把混合行尾统一成 LF —— 浏览器无差别，且以后不会再踩这个坑。 */
const out = src.slice(0, i) + NEW + src.slice(j + A_END.length);
const beforeLF = (raw.match(/\n/g) || []).length;
const afterLF = (out.match(/\n/g) || []).length;
if (afterLF <= beforeLF) { console.error(`✗ 行数 ${beforeLF} → ${afterLF} 没增加，不写入`); process.exit(1); }
fs.writeFileSync(p, out, 'utf8');
console.log(`✓ hjy.html: ${beforeLF} → ${afterLF} 行，已装选红包环节（行尾统一为 LF）`);
