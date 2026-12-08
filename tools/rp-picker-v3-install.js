/*
 * 把四页 RP 模块里的"选红包"整块换成 v3：
 *   发牌 → 亮出六个奖池档位 → 翻面 → 洗牌（多轮互换槽位）→ 可抽
 *   → 抽中的那张牌面换成真实金额再翻回来 → 兑奖券
 * 同时红包/档位牌的美术整体重做（3D 翻面、封口弧、金带、印章）。
 *
 * 做法：用起止锚点定位整块，切片拼接。不用跨行正则。
 * 命中数不为 1、或行数暴跌，一律中止不写盘。
 * ⚠️ 运行前确认没有其它会话正在改这些文件（有 90 秒新鲜度护栏）。
 * 用法：node tools/rp-picker-v3-install.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];
const A_START = "  var PICK_N = 6, pickWrap = null, pickCells = [], pendingTitle = '';";
const A_END = '\n  function show(amount, title) {';
const NEW = fs.readFileSync(path.join(root, 'tools', 'rp-picker-v3-block.js'), 'utf8').replace(/\s+$/, '');
const RECENT_MS = 90 * 1000;

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const st = fs.statSync(p);
  const age = Date.now() - st.mtimeMs;
  if (age < RECENT_MS) {
    console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，可能有其它会话在改，跳过。稍后重跑。`);
    bad++; continue;
  }

  const src = fs.readFileSync(p, 'utf8');
  const before = (src.match(/\n/g) || []).length;

  /* 已经是 v3 且与母本逐字一致才跳过；不一致就整块重装（母本会迭代） */
  const i0s = src.indexOf(A_START);
  if (src.includes('startShuffle') && src.includes('PICK_FACE') && i0s >= 0) {
    const i1s = src.indexOf(A_END, i0s);
    if (i1s > i0s && src.slice(i0s, i1s) === NEW + '\n') {
      console.log(`- ${f}: 已是 v3 且与母本一致，跳过`);
      continue;
    }
  }

  const i0 = src.indexOf(A_START);
  if (i0 < 0) { console.log(`✗ ${f}: 找不到起点锚（PICK_N 那行）`); bad++; continue; }
  if (src.indexOf(A_START, i0 + 1) >= 0) { console.log(`✗ ${f}: 起点锚出现多次，不敢动`); bad++; continue; }
  const i1 = src.indexOf(A_END, i0);
  if (i1 < 0) { console.log(`✗ ${f}: 找不到终点锚（function show）`); bad++; continue; }
  if (src.indexOf(A_END, i1 + 1) >= 0) { console.log(`✗ ${f}: 终点锚出现多次，不敢动`); bad++; continue; }

  const oldBlock = src.slice(i0, i1);
  const out = src.slice(0, i0) + NEW + src.slice(i1);
  const after = (out.match(/\n/g) || []).length;
  /* 护栏防的是"整段正文被吃掉"那种灾难（本项目发生过 146KB→26KB），
     不是禁止合理的小幅缩减——替换整块本来就可能让行数有来有回。
     所以按量级判：掉超过 40 行或超过 1% 就拒绝。 */
  const drop = before - after;
  if (drop > 40 || drop > before * 0.01) {
    console.log(`✗ ${f}: 行数 ${before} → ${after}（掉 ${drop} 行）超出护栏，不写入`);
    bad++; continue;
  }

  fs.writeFileSync(p, out, 'utf8');
  console.log(`✓ ${f}: 替换 ${oldBlock.split('\n').length} 行旧块 → 新块，${before} → ${after} 行`);
}
console.log(bad ? `\n${bad} 页未处理，请稍后重跑` : '\n四棵树的选红包都换成"亮金额 → 洗牌 → 抽"了');
process.exit(bad ? 1 : 0);
