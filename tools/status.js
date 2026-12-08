/*
 * 四页功能对账表：一眼看出每页有哪些模块、行数多少。
 * 用法：node tools/status.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const PAGES = ['gyff', 'ycx', 'hjy', 'djl'];

/* 每页应当存在的模块标志（用函数名/关键串，不用中文，避免编码问题） */
const FEATS = [
  ['RP 礼盒模块', 'var RP = (function'],
  ['选红包 v3 洗牌', 'startShuffle'],
  ['v3 位置同步写 left', 'el.style.left = pickSlotX'],
  ['兑奖券凭证', 'xmas_rp_ticket_'],
  ['彻底重置', '退出 + 彻底重置'],
  ['🎁 线索', 'gh-btn'],
  ['snowname 沟槽刻字', 'snownameErode'],
  ['snowplay 推雪', 'snowplayStep'],
  ['wishfw 祝福烟花', 'wishfwStart'],
  ['namestar 星空', 'namestarBuild'],
  ['namestar 传光', 'namestarStrokeOrder'],
  ['nameglow 灯海', 'nameglowDraw'],
  ['rp520 直接开奖', 'rp520Ceremony|rp520Update'],
  ['hjyFandom 追星掉落', 'hjyFandomShouldSpawn'],
  ['snowflake 雪花拼字', 'snowflakeDust'],
  ['纸飞机变雪人', 'rpStage'],
];

const rows = [];
for (const p of PAGES) {
  const s = fs.readFileSync(path.join(root, p + '.html'), 'utf8');
  const line = { page: p, lines: (s.match(/\n/g) || []).length, bytes: s.length };
  /* 纯子串计数：needle 里常有 ( ) . 这类正则元字符，不能用 RegExp */
  for (const [name, needle] of FEATS) {
    let n = 0;
    for (const alt of needle.split('|')) n += s.split(alt).length - 1;
    line[name] = n;
  }
  rows.push(line);
}

console.log('=== 四页模块对账 ===\n');
for (const r of rows) {
  console.log(`【${r.page}.html】 ${r.lines} 行 / ${(r.bytes / 1024).toFixed(1)} KB`);
  for (const [name] of FEATS) {
    const v = r[name];
    console.log(`   ${v > 0 ? '✓' : '·'} ${name.padEnd(22, ' ')} ${v}`);
  }
  console.log('');
}
