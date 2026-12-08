/*
 * 补删 hjy.html 的 copyText。
 * 之前 rp-ticket-cleanup2.js 是"一处命中不对就整页不动"，hjy 因为 .rp-ck
 * 缩进不同被整体跳过，连带 copyText 也没删掉。
 * 用法：node tools/rp-ticket-cleanup4.js
 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'hjy.html');

let s = fs.readFileSync(p, 'utf8');
const before = (s.match(/\n/g) || []).length;

const OLD = `  function copyText(txt, done2, fail) {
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

const c = s.split(OLD).length - 1;
if (c !== 1) { console.log(`✗ 命中 ${c} 次（应为 1），不动`); process.exit(1); }
s = s.split(OLD).join('');

/* 确认已无人调用 */
const calls = s.split('copyText(').length - 1;
if (calls !== 0) { console.log(`✗ 还有 ${calls} 处调用 copyText，不能删`); process.exit(1); }

const after = (s.match(/\n/g) || []).length;
if (before - after > 40) { console.log(`✗ 行数 ${before} → ${after} 掉太多，不写入`); process.exit(1); }
fs.writeFileSync(p, s, 'utf8');
console.log(`✓ hjy.html: ${before} → ${after} 行，copyText 已删且无残留调用`);
