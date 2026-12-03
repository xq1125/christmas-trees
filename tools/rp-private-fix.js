/*
 * 撤掉所有"还有四棵树 / 全站进度"的痕迹，并把兑奖券上啰嗦的说明精简掉。
 * 每棵树都是给一个人的独立礼物，收件人不该在券里看到另外三棵。
 *
 * 只做精确子串替换（LF / CRLF 两种都试），任何一条找不到就报警，绝不写坏文件。
 * 用法：node tools/rp-private-fix.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

/* ---------- 1. 兑奖券：三步说明 + 长注释 → 一行 ---------- */
const HOW_OLD = `    <div class="rp-how">
      <ol>
        <li><b>截图</b>这张兑奖券（要拍到金额和兑换码）</li>
        <li>发给创作者 <b>@xq1125</b>：开个 Issue 或私信都行</li>
        <li>核对兑换码无误后，礼物按金额发放</li>
      </ol>
      <div class="shot">📸 截图即凭证 —— 一次一码，重复提交同一码只兑一次。四棵树各藏一个礼盒，实际到手 6.6 或 8.8 元。</div>
    </div>`;
const HOW_NEW = `    <div class="rp-how">
      <div class="shot">📸 截图这张券发给 <b>@xq1125</b> 就能兑奖 · 一次一码</div>
    </div>`;

/* ---------- 2. 生成时间后面那串"四棵树各一个，已拆 x/4" ---------- */
const TS_OLD = `if (t) t.textContent = '生成时间 ' + last.ts + ' · 四棵树各一个，已拆 ' + drawnCount() + '/' + TOTAL_TREES;`;
const TS_NEW = `if (t) t.textContent = '生成时间 ' + last.ts;`;

/* ---------- 3. 拆过之后的提示 ---------- */
const TOAST_OLD = `toast('这棵树的礼盒你已经拆过啦，去另外三棵看看 🎄');`;
const TOAST_NEW = `toast('这份礼物已经拆过啦 🎁');`;

/* ---------- 4. 奖池组件：只留六档，删掉"其它三棵树"和剩余数 ---------- */
const POOL_OLD = `    html += '</div>';
    html += '<div class="rp-mine-note">你拆到的是 <b>' + (mine || '—') + '</b> 元 · 其余档位为奖池展示</div>';

    html += '<div class="rp-pk" style="margin-top:13px">其 它 三 棵 树</div><div class="rp-trees">';
    for (i = 0; i < TREES.length; i++) {
      t = TREES[i];
      if (t.id === myId) {
        html += '<span class="rp-tree me">🎁 ' + t.name + '（这里）</span>';
      } else if (got(t.id)) {
        html += '<span class="rp-tree got">✓ ' + t.name + '</span>';
      } else {
        html += '<a class="rp-tree" href="' + t.href + '">🧧 ' + t.name + '</a>';
      }
    }
    html += '</div>';
    html += '<div class="rp-mine-note">还有 <b>' + left + '</b> 个礼物藏在别的树里 —— 每棵树的玩法不一样</div>';`;
const POOL_NEW = `    html += '</div>';`;

const POOL_HEAD_OLD = `   1) 奖池六档，你中的那一档高亮
   2) 四棵树各自的红包状态，还剩几个、分别藏在哪一棵`;
const POOL_HEAD_NEW = `   奖池六档，你拆到的那一档高亮。不提其它树 —— 每棵树都是给一个人的独立礼物。`;

/* ---------- 5. 各页 HUD 上的额度胶囊 ---------- */
const HUD = {
  'gyff.html': [
    [`                  + ' · 全站 ' + dn + '/' + gm;`, `                  ;`],
    [`  el.textContent = (left > 0 ? '🎁 本树 ' + left + '/' + mx : '🎁 本树已拆过')`,
     `  el.textContent = (left > 0 ? '🎁 有一份小礼物' : '🎁 已拆过')`],
  ],
  'ycx.html': [
    [`  if(el) el.textContent = '本树 ' + RP.left() + '/' + RP.max + ' · 全站 ' + RP.drawn() + '/' + RP.globalMax;`,
     `  if(el) el.textContent = RP.left() > 0 ? '🎁 有一份小礼物' : '🎁 已拆过';`],
  ],
  'hjy.html': [
    [`    const rpLabel = rpDone ? '🧧 本树已拆过' : ('🧧 本树 ' + RP.left() + '/' + RP.max);
    const rpGlobal = '全站 ' + RP.drawn() + '/' + (typeof RP.globalMax === 'function' ? RP.globalMax() : RP.globalMax);
    ctx.save();
    ctx.font = '12px "PingFang SC", sans-serif';
    const rpTw = Math.max(ctx.measureText(rpLabel).width, ctx.measureText(rpGlobal).width) + 22;
    const rpCh = 32, rpX = W - 14 - rpTw, rpY = H - 14 - rpCh;`,
     `    const rpLabel = rpDone ? '🎁 已拆过' : '🎁 有一份小礼物';
    ctx.save();
    ctx.font = '12px "PingFang SC", sans-serif';
    const rpTw = ctx.measureText(rpLabel).width + 22;
    const rpCh = 26, rpX = W - 14 - rpTw, rpY = H - 14 - rpCh;`],
    [`    ctx.fillText(rpLabel, rpX + 11, rpY + 11);
    ctx.fillStyle = 'rgba(207,224,255,0.72)';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText(rpGlobal, rpX + 11, rpY + 23);`,
     `    ctx.fillText(rpLabel, rpX + 11, rpY + rpCh / 2);`],
  ],
  'djl.html': [
    [`    <div class="rp-tip">引爆重组有概率聚出红包 🧧 本树 <b id="rpQuotaN">1</b>/1 · 全站 <b id="rpGlobalN">0</b>/4</div>`,
     `    <div class="rp-tip">引爆重组有概率聚出一份小礼物 🎁</div>`],
  ],
};

/* ---------- 工具：精确替换，两种行尾都试 ---------- */
function replaceAll(src, oldS, newS) {
  let count = 0;
  for (const [o, n] of [[oldS, newS], [oldS.replace(/\n/g, '\r\n'), newS.replace(/\n/g, '\r\n')]]) {
    let i = src.indexOf(o);
    while (i >= 0) { src = src.slice(0, i) + n + src.slice(i + o.length); count++; i = src.indexOf(o, i + n.length); }
  }
  return [src, count];
}

const SHARED = [[HOW_OLD, HOW_NEW], [TS_OLD, TS_NEW], [TOAST_OLD, TOAST_NEW], [POOL_OLD, POOL_NEW], [POOL_HEAD_OLD, POOL_HEAD_NEW]];

let problems = 0;
for (const f of pages) {
  const p = path.join(root, f);
  let src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  const log = [];

  for (const [o, n] of SHARED) {
    const [s2, c] = replaceAll(src, o, n);
    src = s2;
    log.push(c ? '✓' + c : '·');
  }
  for (const [o, n] of (HUD[f] || [])) {
    const [s2, c] = replaceAll(src, o, n);
    src = s2;
    log.push(c ? 'hud✓' + c : 'hud✗');
    if (!c) problems++;
  }

  const after = src.split('\n').length;
  if (after > before + 2) { console.log(`✗ ${f}: 行数异常增加，不写入`); problems++; continue; }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: ${log.join(' ')}  （${before} → ${after} 行）`);
}

/* 同步 tools 里的母本 */
for (const [f, list] of [['tools/rp-module-v2.js', [[TS_OLD, TS_NEW], [TOAST_OLD, TOAST_NEW]]],
                         ['tools/rp-module.txt', [[HOW_OLD, HOW_NEW], [POOL_HEAD_OLD, POOL_HEAD_NEW]]],
                         ['tools/rp-pool-snippet.js', [[POOL_OLD, POOL_NEW], [POOL_HEAD_OLD, POOL_HEAD_NEW]]]]) {
  const p = path.join(root, f);
  if (!fs.existsSync(p)) continue;
  let src = fs.readFileSync(p, 'utf8');
  const hits = [];
  for (const [o, n] of list) { const [s2, c] = replaceAll(src, o, n); src = s2; hits.push(c); }
  fs.writeFileSync(p, src, 'utf8');
  console.log(`${f}: 母本同步 ${hits.join('/')}`);
}

/* 最后扫一遍：四棵树里不该再出现这些字样 */
const BANNED = ['全站', '其它三棵树', '另外三棵', '别的树', '四棵树各', '已拆 '];
for (const f of pages) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const bad = BANNED.filter(w => s.includes(w));
  if (bad.length) { console.log(`⚠ ${f}: 仍含 ${bad.join(' / ')}`); problems++; }
}
console.log(problems ? `\n${problems} 处需要关注` : '\n四棵树现在各自独立，券里不再提到其它树');
process.exit(problems ? 1 : 0);
