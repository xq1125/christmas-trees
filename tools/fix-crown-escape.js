/* 修掉四棵树奖池组件里那处非法八进制转义：CSS 的 \1F451 直接写成字面 👑 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const OLD = 'content:"\\1F451"';      // 源码里是 \1F451，在 JS 字符串中属非法八进制转义
const NEW = 'content:"\u{1F451}"';    // 直接用字面皇冠字符，CSS 完全合法

for (const f of ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html']) {
  const p = path.join(root, f);
  let s = fs.readFileSync(p, 'utf8');
  const n = s.split(OLD).length - 1;
  s = s.split(OLD).join(NEW);
  fs.writeFileSync(p, s, 'utf8');
  console.log(`${f}: 替换 ${n} 处，剩余 \\1F451 = ${(s.split('\\1F451').length - 1)}`);
}
