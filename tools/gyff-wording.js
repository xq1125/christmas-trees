/*
 * gyff.html 收尾：把残留的 23 处"红包/🧧"清成"礼盒/🎁"，与其它三棵树对齐。
 * 其中两处是用户可见的（兑奖券默认标题、券里那句"见者有份"），其余是注释。
 * 只做精确子串替换。用法：node tools/gyff-wording.js
 */
const fs = require('fs');
const path = require('path');
const p = path.join(__dirname, '..', 'gyff.html');

const PAIRS = [
  // —— 用户可见
  [`<h2 class="rp-title" id="rpTitle">树上掉下个红包</h2>`, `<h2 class="rp-title" id="rpTitle">树上掉下个礼盒</h2>`],
  [`if (h) h.textContent = title || '树上掉下个红包';`, `if (h) h.textContent = title || '树上掉下个礼盒';`],
  [`'手气不错，见者有份 🧧'`, `'手气不错，见者有份 🎁'`],
  // —— 注释与说明
  [`/* ============ 圣诞红包模块（rp- 前缀，各页共用） ============ */`, `/* ============ 圣诞礼盒模块（rp- 前缀，各页共用） ============ */`],
  [`// 轻点优先级：红包 > 树顶星星 > 挂饰品`, `// 轻点优先级：礼盒 > 树顶星星 > 挂饰品`],
  [`// 里程碑不再掉红包；礼盒改由摇树触发`, `// 里程碑不再掉礼盒；礼盒改由摇树触发`],
  [`// 新增玩法：星光烟花计时 + 红包钟摆与撕开动画`, `// 新增玩法：星光烟花计时 + 礼盒钟摆与开盖动画`],
  [`rpDraw();                                 // 树冠里的红包，与饰品同层`, `rpDraw();                                 // 树冠里的礼盒，与饰品同层`],
  [`// 新增：树上是否有一个未拆红包（旧存档没这个字段，load() 会安全跳过）`, `// 新增：树上是否有一个未拆礼盒（旧存档没这个字段，load() 会安全跳过）`],
  [`// 新增：红包存档字段校验。旧存档没有 rp / 字段类型不对，一律当作「树上没有红包」，`, `// 新增：礼盒存档字段校验。旧存档没有 rp / 字段类型不对，一律当作「树上没有礼盒」，`],
  [`// 不报错、不凭空造红包；有额度时由 rpUpdate() 在 RP 就绪后把它放回树冠。`, `// 不报错、不凭空造礼盒；有额度时由 rpUpdate() 在 RP 就绪后把它放回树冠。`],
  [`rpUpdateQuota();   // 新增：同步 HUD 上的红包额度胶囊`, `rpUpdateQuota();   // 新增：同步 HUD 上的礼盒额度胶囊`],
  [`// 新增：树上的红包跟着一起缩放，保持构图`, `// 新增：树上的礼盒跟着一起缩放，保持构图`],
  [`/* ---------------------------- 15.5 星光烟花 + 圣诞红包 ---------------------------- */`, `/* ---------------------------- 15.5 星光烟花 + 圣诞礼盒 ---------------------------- */`],
  [` * 点击优先级：红包 > 树顶星星 > 挂饰品（见 onPointerUp 里的接入点）。`, ` * 点击优先级：礼盒 > 树顶星星 > 挂饰品（见 onPointerUp 里的接入点）。`],
  [` * 红包不进 ornaments 数组：不计饰品数、不占上限、不影响里程碑与撤销。 */`, ` * 礼盒不进 ornaments 数组：不计饰品数、不占上限、不影响里程碑与撤销。 */`],
  [`/* ===== 圣诞红包：里程碑掉进树冠，点它拆开 ===== */`, `/* ===== 圣诞礼盒：摇树掉进树冠，点它拆开 ===== */`],
  [`var rpEnv = null;        // 树上那个未拆的红包`, `var rpEnv = null;        // 树上那个未拆的礼盒`],
  [`var rpPending = null;    // 旧存档里读到的红包位置，等 RP 脚本就绪后再落地`, `var rpPending = null;    // 旧存档里读到的礼盒位置，等 RP 脚本就绪后再落地`],
  [`var s = w;                 // 盒身宽（沿用红包的尺寸基准）`, `var s = w;                 // 盒身宽（沿用原有的尺寸基准）`],
  [` * 两者都不计入饰品 / 灯串 / 里程碑 / 红包的任何数值。 */`, ` * 两者都不计入饰品 / 灯串 / 里程碑 / 礼盒的任何数值。 */`],
  [`   圣诞红包模块 RP v2 —— 每棵树各一个，拆过就没有了`, `   圣诞礼盒模块 RP v2 —— 每棵树各一个，拆过就没有了`],
  [`   页面只负责"红包怎么出现"，调用 RP.open() 即可开奖。`, `   页面只负责"礼盒怎么出现"，调用 RP.open() 即可开奖。`],
];

function rep(src, o, n) {
  let c = 0;
  for (const [a, b] of [[o, n], [o.replace(/\n/g, '\r\n'), n.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(a);
    while (i >= 0) { src = src.slice(0, i) + b + src.slice(i + a.length); c++; i = src.indexOf(a, i + b.length); }
  }
  return [src, c];
}

let src = fs.readFileSync(p, 'utf8');
const before = src.split('\n').length;
let total = 0, missed = [];
for (const [o, n] of PAIRS) {
  const [s2, c] = rep(src, o, n);
  src = s2; total += c;
  if (!c) missed.push(o.slice(0, 40));
}
const after = src.split('\n').length;
if (after !== before) { console.log(`✗ 行数 ${before} → ${after} 有变化，中止不写入`); process.exit(1); }
fs.writeFileSync(p, src, 'utf8');
const left = (src.match(/红包|🧧/g) || []).length;
console.log(`gyff.html: 命中 ${total} 处，剩余 ${left} 处${missed.length ? '，未匹配：' + missed.join(' | ') : ''}`);
