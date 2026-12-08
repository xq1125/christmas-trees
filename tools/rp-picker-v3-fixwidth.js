/*
 * 修 rp-picker-v3 的一个真 bug：pickMeasure() 在浮层还是 display:none 时读
 * clientWidth 得到 0，退到 520 兜底值，窄屏下牌缩不下来、直接溢出视口。
 * 改法：先 classList.add('on') 让浮层可见，再量宽。
 * 只做精确子串替换，命中数不为 1 就中止不写盘。
 * 用法：node tools/rp-picker-v3-fixwidth.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const OLD_A = "    pickMeasure();\n    pickSetSub(PICK_SUB_SHOW);";
const NEW_A = "    /* 必须先让浮层可见再量宽：display:none 时 clientWidth 是 0，\n" +
              "       会退到 520 的兜底值，窄屏下牌就缩不下来、直接溢出视口 */\n" +
              "    pickWrap.classList.add('on');\n    pickMeasure();\n    pickSetSub(PICK_SUB_SHOW);";
const OLD_B = "    pickWrap.classList.add('on');\n    requestAnimationFrame(function () {";
const NEW_B = "    requestAnimationFrame(function () {";

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;

  if (s.includes(NEW_A)) { console.log(`- ${f}: 已修过，跳过`); continue; }

  const ca = s.split(OLD_A).length - 1;
  if (ca !== 1) { console.log(`✗ ${f}: 锚点 A 命中 ${ca} 次（应为 1），不动`); bad++; continue; }
  s = s.split(OLD_A).join(NEW_A);

  const cb = s.split(OLD_B).length - 1;
  if (cb !== 1) { console.log(`✗ ${f}: 锚点 B 命中 ${cb} 次（应为 1），不动`); bad++; continue; }
  s = s.split(OLD_B).join(NEW_B);

  const after = (s.match(/\n/g) || []).length;
  if (after < before) { console.log(`✗ ${f}: 行数 ${before} → ${after} 减少，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行，量宽顺序已修正`);
}
console.log(bad ? `\n${bad} 页未处理` : '\n窄屏缩牌现在会真正生效');
process.exit(bad ? 1 : 0);
