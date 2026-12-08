/*
 * 四页模块对账：每个模块标明它"应当出现在哪几页"，其余页必须为 0。
 * 另有一组"应当已被清除"的残留检查，四页都必须为 0。
 * 用法：node tools/status.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const PAGES = ['gyff', 'ycx', 'hjy', 'djl'];

/* [名称, 计数子串, 应当存在的页面（空数组 = 四页都要有）] */
const FEATS = [
  ['RP 礼盒模块', 'var RP = (function', []],
  ['选红包 v3 洗牌', 'startShuffle', []],
  ['v3 位置同步写 left', 'el.style.left = pickSlotX', []],
  ['兑奖券凭证', 'xmas_rp_ticket_', []],
  ['彻底重置', '退出 + 彻底重置', []],
  ['🎁 线索', 'gh-btn', []],
  ['减少动效兜底', 'prefers-reduced-motion', []],
  ['snowname 沟槽刻字', 'snownameErode', ['gyff']],
  ['snowplay 推雪', 'snowplayStep', ['gyff']],
  ['wishfw 祝福烟花', 'wishfwStart', ['gyff']],
  ['namestar 星空', 'namestarBuild', ['ycx']],
  ['namestar 点星传光', 'namestarStrokeOrder', ['ycx']],
  ['nameglow 灯海', 'nameglowDraw', ['hjy']],
  ['rp520 直接开奖', 'rp520Update', ['hjy']],
  ['hjyFandom 追星掉落', 'hjyFandomShouldSpawn', ['hjy']],
  ['snowflake 雪花拼字', 'snowflakeDust', ['djl']],
  ['纸飞机变雪人', 'rpStage', ['djl']],
];

/* 改造后应当彻底消失的东西，四页都必须为 0 */
const GONE = [
  ['券面兑换码元素', 'rpCode'],
  ['复制兑换码按钮', '复制兑换码'],
  ['.rp-ck 规则', 'rp-ck'],
  ['copyText 函数', 'function copyText'],
  ['rsCopy 不可达代码', 'var txt = t.code'],
  ['旧拉烟署名', 'contrail'],
];

let problems = 0;
const lines = [];

for (const p of PAGES) {
  const s = fs.readFileSync(path.join(root, p + '.html'), 'utf8');
  const row = [];
  const count = needle => s.split(needle).length - 1;

  row.push(`【${p}.html】 ${(s.match(/\n/g) || []).length} 行 / ${(s.length / 1024).toFixed(1)} KB`);

  for (const [name, needle, owners] of FEATS) {
    const should = owners.length === 0 || owners.includes(p);
    const n = count(needle);
    if (should && n === 0) { row.push(`   ✗ ${name.padEnd(22, ' ')} 缺失`); problems++; }
    else if (!should && n > 0) { row.push(`   ✗ ${name.padEnd(22, ' ')} ${n} ← 不该出现在这页`); problems++; }
    else if (should) { row.push(`   ✓ ${name.padEnd(22, ' ')} ${n}`); }
  }

  for (const [name, needle] of GONE) {
    const n = count(needle);
    if (n !== 0) { row.push(`   ✗ ${name.padEnd(22, ' ')} ${n} ← 残留`); problems++; }
  }
  lines.push(row.join('\n'));
}

console.log('=== 四页模块对账 ===\n');
console.log(lines.join('\n\n'));
console.log('\n' + (problems ? `${problems} 项异常` : '✓ 四页模块齐全，无残留'));
process.exit(problems ? 1 : 0);
