/*
 * 把四棵树彻底变成互不相干的独立礼物：
 *   1) 删掉左上角返回总览的小箭头
 *   2) Esc 不再跳总览，改成"关闭兑奖券"
 *   3) 清掉界面上所有「总览 / 四棵树」字样
 *   4) 清掉源码注释里的「四棵树共用」等痕迹
 * 只做精确子串替换（LF / CRLF 都试），逐条报告命中数。
 * 用法：node tools/rp-standalone.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const ANCHOR = `<a class="back" href="index.html" title="回到四棵树总览（Esc）" aria-label="回到四棵树总览"><span class="bk-a">←</span><span class="bk-t">四棵树</span></a>`;
const ANCHOR_HJY = `<a class="corner" id="back" href="index.html" title="回到四棵树总览（Esc）" aria-label="回到四棵树总览"><span class="bk-a">←</span><span class="bk-t">四棵树</span></a>`;
const NAV_OLD = `    window.location.href = 'index.html';`;
const NAV_NEW = `    if (typeof RP !== 'undefined' && RP.isOpen && RP.isOpen()) RP.close();`;

const COMMON = [
  // Esc 脚本的注释与行为
  [`/* Esc = 回到四棵树总览。在输入框里打字时不抢按键。 */`, `/* Esc = 关闭兑奖券。在输入框里打字时不抢按键。 */`],
  [`/* Esc = 回到四棵树总览。在许愿框里打字时不抢按键。 */`, `/* Esc = 关闭兑奖券。在许愿框里打字时不抢按键。 */`],
  [`/* Esc = 回到四棵树总览；与其它四页保持一致 */`, `/* Esc = 关闭兑奖券 */`],
  [NAV_OLD, NAV_NEW],
  // 源码注释里的"四棵树"
  [`四棵树共用`, `各页共用`],
  [`圣诞红包模块 RP v2 —— 四棵树，每棵一个，共 4 个`, `圣诞红包模块 RP v2 —— 每棵树各一个，拆过就没有了`],
  [`var TOTAL_TREES = 4;                 // 四棵树，每棵一个`, `var TOTAL_TREES = 4;                 // 内部计数，界面上不展示`],
  [`/* ---- 四棵树的额度记账 ---- */`, `/* ---- 本页额度记账 ---- */`],
];

const PER_PAGE = {
  'gyff.html': [
    [ANCHOR, ''],
    [` · <kbd>Esc</kbd> 总览`, ``],
    [`<!-- ===== 圣诞红包模块：兑奖券 + 轻提示（rp 前缀，各页共用） ===== -->`,
     `<!-- ===== 兑奖券 + 轻提示（rp 前缀） ===== -->`],
  ],
  'ycx.html': [
    [ANCHOR, ''],
    [` · <kbd>Esc</kbd> 回总览 `, ` `],
  ],
  'hjy.html': [
    [ANCHOR_HJY, ''],
    [`'空格 暂停 / 继续，回车 开始，Esc 回四棵树总览'`, `'空格 暂停 / 继续，回车 开始'`],
    [`   圣诞红包模块 RP v2 —— 完整嵌入（页面最后一个 <script>，在 Esc 回总览脚本之后）
   四棵树，每棵一个，共 4 个；一台设备在一棵树里只能拆 1 次，不按天重置。`,
     `   圣诞红包模块 RP v2 —— 完整嵌入（页面最后一个 <script>）
   每棵树各一个；一台设备在这一棵里只能拆 1 次，不按天重置。`],
  ],
  'djl.html': [
    [ANCHOR, ''],
    [` · <kbd>Esc</kbd> 总览`, ``],
    [` · Esc 回总览`, ``],
  ],
};

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

let problems = 0;
for (const f of Object.keys(PER_PAGE)) {
  const p = path.join(root, f);
  let src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  const log = [];

  for (const [o, n] of COMMON.concat(PER_PAGE[f])) {
    const [s2, c] = rep(src, o, n);
    src = s2;
    if (c) log.push(c);
  }
  const after = src.split('\n').length;

  /* 必须真的没有返回箭头和跳转了 */
  if (src.includes('href="index.html"') || src.includes(`location.href = 'index.html'`)) {
    console.log(`✗ ${f}: 仍有指向 index.html 的引用`); problems++;
  }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: 命中 ${log.join(',')}  （${before} → ${after} 行）`);
}

/* check.js 不再要求子页面有返回链接 */
const ck = path.join(root, 'tools', 'check.js');
let cks = fs.readFileSync(ck, 'utf8');
const [c2, n2] = rep(cks,
  `  // 4) 子页面要有返回入口的链接
  if (f !== 'index.html' && !/href=["']index\\.html["']/i.test(html)) problems.push('缺少返回 index.html 的链接');`,
  `  // 4) 四棵树是各自独立的礼物，故意不链接回总览页`);
cks = c2;
if (!n2) { console.log('⚠ tools/check.js: 返回链接规则未匹配，请手工确认'); problems++; }
fs.writeFileSync(ck, cks, 'utf8');
console.log(`tools/check.js: 返回链接规则已移除 x${n2}`);

/* 终检 */
const BANNED = ['四棵树', '总览', 'index.html', '全站', '别的树'];
for (const f of Object.keys(PER_PAGE)) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const hit = BANNED.filter(w => s.includes(w));
  console.log(hit.length ? `⚠ ${f}: 仍含 ${hit.join(' / ')}` : `✓ ${f}: 完全独立`);
  if (hit.length) problems++;
}
console.log(problems ? `\n${problems} 处需要关注` : '\n四棵树彻底独立，互相看不见');
process.exit(problems ? 1 : 0);
