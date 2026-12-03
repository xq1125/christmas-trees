/*
 * 把四棵树里的奖池组件换成新版（88 带皇冠 + "差一点就摸到大奖"），
 * 并清掉所有会泄底的话术：券上那句"见者有份"、README 里"实际只会中 6.6 或 8.8"、
 * 源码注释里的"实际只会中这两个"。
 *
 * 旧组件文本从 git HEAD 取，保证逐字一致；只做精确子串替换。
 * 用法：先 git show HEAD:tools/rp-pool-snippet.js > .old-pool.js，再 node tools/pool-upgrade.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

/* 旧组件文本：直接用子进程取 git 原始字节，避免 PowerShell 重定向加 BOM / 改写行尾 */
const { execFileSync } = require('child_process');
const OLD_POOL = execFileSync('git', ['show', 'HEAD:tools/rp-pool-snippet.js'], { cwd: root, maxBuffer: 1 << 24 })
  .toString('utf8').replace(/^/, '').replace(/\s+$/, '');
const NEW_POOL = fs.readFileSync(path.join(root, 'tools', 'rp-pool-snippet.js'), 'utf8').replace(/^/, '').replace(/\s+$/, '');
if (!OLD_POOL.includes('奖池一览') && !OLD_POOL.includes('var POOL')) {
  console.error('✗ 从 git 取到的旧组件文本不对，中止'); process.exit(1);
}

const PAIRS = [
  // 券里那句"见者有份"暗示人人一样，改成"差一点就中大奖"的手气说法
  [`if (n) n.textContent = amount >= 8.8 ? '手气爆棚！这是大奖 🎉' : '手气不错，见者有份 🎁';`,
   `if (n) n.textContent = amount >= 8.8 ? '手气爆棚！今年就你摸到大奖了 🎉' : '差一点点就摸到 88 了 · 手气攒明年 🎄';`],
  // 源码注释别写"实际只会中这两个"
  [`var REAL = [6.6, 8.8];               // 实际只会中这两个`,
   `var REAL = [6.6, 8.8];               // 档位配置`],
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

let problems = 0;
for (const f of pages) {
  const p = path.join(root, f);
  let src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  const log = [];

  const [s1, c1] = rep(src, OLD_POOL, NEW_POOL);
  src = s1; log.push(`奖池x${c1}`);
  if (!c1) { console.log(`✗ ${f}: 没找到旧奖池组件`); problems++; }

  for (const [o, n] of PAIRS) {
    const [s2, c] = rep(src, o, n);
    src = s2; log.push(`${c}`);
    if (!c) {
      /* 已经改过一轮就当作完成，不再报错 */
      if (src.indexOf(n) >= 0) log.push('已应用');
      else { console.log(`⚠ ${f}: 未匹配 ${o.slice(0, 34)}…`); problems++; }
    }
  }

  const after = src.split('\n').length;
  if (after < before - 30) { console.log(`✗ ${f}: 行数 ${before} → ${after} 跌太多，不写入`); problems++; continue; }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: ${log.join(' ')}  （${before} → ${after} 行）`);
}

/* README：公开页面，绝不能写"实际只会中 6.6 或 8.8" */
const rp = path.join(root, 'README.md');
let rd = fs.readFileSync(rp, 'utf8');
const RD = [
  [`奖池展示 0.52 / 6.6 / 8.8 / 18.8 / 66.6 / 88，**实际只会中 6.6 或 8.8**，券上会把你拆到的那一档高亮出来。`,
   `奖池六档 0.52 / 6.6 / 8.8 / 18.8 / 66.6 / 88 一起摆在券上，你拆到的那一档高亮，88 带皇冠标成大奖。`],
  [`兑奖券里会显示**奖池六档**，你拆到的那一档金色高亮放大，其余档位为奖池展示。`,
   `兑奖券里会显示**奖池六档**，你拆到的那一档金色高亮放大，88 那一档带皇冠和大奖光晕，下面再补一句「差一点点就摸到 88 元大奖了 —— 手气先攒着，明年这时候再来拆 🎄」。`],
  [`券上只保留一行必要说明：「截图这张券发给 @xq1125 就能兑奖 · 一次一码」——不写冗长步骤，也**完全不提其它树的存在**，免得收件人发现这只是四份礼物之一。`,
   `券上只保留一行必要说明：「截图这张券发给 @xq1125 就能兑奖 · 一次一码」——不写冗长步骤，也**完全不提其它树的存在**，免得收件人发现这只是四份礼物之一。`],
];
let rlog = [];
for (const [o, n] of RD) { const [s2, c] = rep(rd, o, n); rd = s2; rlog.push(c); }
fs.writeFileSync(rp, rd, 'utf8');
console.log(`README.md: ${rlog.join('/')}`);

/* 模块母本里的 v1 说明也去掉泄底句 */
const mp = path.join(root, 'tools', 'rp-module.txt');
let mt = fs.readFileSync(mp, 'utf8');
const [mt2, mc] = rep(mt,
  `📸 截图即凭证 —— 一次一码，重复提交同一码只兑一次。奖池里的 0.52 / 18.8 / 66.6 / 88 是氛围展示，实际到手为 6.6 或 8.8 元。`,
  `📸 截图即凭证 —— 一次一码，重复提交同一码只兑一次。`);
mt = mt2;
const [mt3, mc2] = rep(mt, PAIRS[0][0], PAIRS[0][1]);
mt = mt3;
const [mt4, mc3] = rep(mt, `var REAL = [6.6, 8.8];             // 实际只会中这两个`, `var REAL = [6.6, 8.8];             // 档位配置`);
fs.writeFileSync(mp, mt4, 'utf8');
console.log(`tools/rp-module.txt: ${mc}/${mc2}/${mc3}`);

/* 终检 */
for (const f of pages.concat(['README.md'])) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const leak = (s.match(/只会中|实际到手|氛围展示|见者有份|奖池展示/g) || []).length;
  console.log(`${leak ? '⚠' : '✓'} ${f}: 泄底字样 ${leak} 处`);
  if (leak) problems++;
}
console.log(problems ? `\n${problems} 处需要关注` : '\n奖池看起来是真的有 88 大奖，抽到小的只会显得手气差');
