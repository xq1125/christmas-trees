/*
 * 清掉"截图即凭证"改造后剩下的两处死代码（四页）：
 *   1) .rp-ck 规则 —— 券面已经没有「兑 换 码」标题
 *   2) copyText 函数 —— 复制兑换码按钮已删，没人再调它
 * 上一版脚本的 bug：循环里 break 之后没有跳过写盘，导致"部分修改被写入"。
 * 这一版任何一处命中数不为 1 就整页不写。
 * 用法：node tools/rp-ticket-cleanup2.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const OLD_CK = `  .rp-ck{text-align:center;font-size:11px;letter-spacing:.26em;color:#ffcfa8}\n`;
const OLD_COPY = `  function copyText(txt, done2, fail) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done2, function () { legacy(); });
        return;
      }
    } catch (e) {}
    legacy();
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done2();
      } catch (e) { if (fail) fail(); }
    }
  }

`;

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const age = Date.now() - fs.statSync(p).mtimeMs;
  if (age < 90 * 1000) { console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，跳过`); bad++; continue; }

  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;

  /* 先全部校验命中数，一处不对就整页不动 */
  const checks = [[OLD_CK, ''], [OLD_COPY, '']];
  let ok = true;
  for (const [o] of checks) {
    const c = s.split(o).length - 1;
    if (c !== 1) { console.log(`✗ ${f}: 命中 ${c} 次（应为 1）：${o.split('\n')[0].trim().slice(0, 44)}`); ok = false; }
  }
  if (!ok) { bad++; continue; }

  for (const [o, n] of checks) s = s.split(o).join(n);

  const after = (s.match(/\n/g) || []).length;
  if (before - after > 40) { console.log(`✗ ${f}: 行数 ${before} → ${after} 掉太多，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行`);
}
console.log(bad ? `\n${bad} 页未处理` : '\n死代码清干净了');
process.exit(bad ? 1 : 0);
