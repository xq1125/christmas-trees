/*
 * 给四棵树加"重置"按钮 + 兑奖券凭证找回。
 *
 * 三件事：
 *  1) 用新版 exit-snippet 替换旧版（新版多了「↺ 重置」按钮），并给每页 body
 *     声明 data-reset-keys —— 四棵树同域，不写清楚会把别人的存档一起抹掉
 *  2) 往 RP 模块里定点插入"兑奖券存证"：拆到的金额/兑换码/时间存进
 *     xmas_rp_ticket_NN，右下角出现一枚「🎫 我的兑奖券」，刷新、重置、
 *     关掉券之后都能再把它调出来（重置绝不清这个 key，凭证不会丢）
 *  3) 全程只用精确子串替换 + 锚点切块，命中数不为 1 就中止不写盘
 *
 * 用法：node tools/reset-install.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const KEYS = {
  'gyff.html': 'xmas01.ornamentTree.v1',
  'ycx.html': 'christmas-snowglobe-wishes-v1',
  'hjy.html': 'xmas_gift_best,xmas_gift_plays',
  'djl.html': 'xmas_djl_dest',
};

const newExit = fs.readFileSync(path.join(root, 'tools', 'exit-snippet.js'), 'utf8').replace(/\s+$/, '');
const MARK_NEW = '退出 + 重置 —— 每棵树都是独立礼物';
const MARK_OLD = '退出入口 —— 每棵树都是独立礼物';

/* ---------- 模块块的锚点与插入 ---------- */
const A_START = '/* =====================================================================\n   圣诞礼盒模块 RP v2';
const A_END = '\n})();\n</script>';

const CHIP = `  /* ============ 兑奖券凭证：拆到的码存下来，刷新/重置后还能找回 ============ */
  var tktChip = null;
  function storedTicket() {
    try {
      var raw = get(K_TKT + TREE, '');
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o.code !== 'string' || typeof o.amount !== 'number' || !isFinite(o.amount)) return null;
      return o;
    } catch (e) { return null; }
  }
  function saveTicket() {
    try { if (last) set(K_TKT + TREE, JSON.stringify(last)); } catch (e) {}
    paintChip();
  }
  function paintChip() {
    if (!tktChip) return;
    var t = storedTicket();
    var busy = wrap && wrap.classList.contains('on');
    if (!t || busy) { tktChip.style.display = 'none'; return; }
    tktChip.textContent = '🎫 我的兑奖券 ' + t.amount.toFixed(1) + ' 元';
    tktChip.style.display = '';
  }
  function replayTicket() {
    var t = storedTicket();
    if (!t) return;
    last = t;
    show(t.amount, t.title);
  }

  var tktCss = document.createElement('style');
  tktCss.textContent =
    '.rp-tkt-chip{position:fixed;right:12px;bottom:12px;z-index:58;display:none;' +
      'font:700 12px/1 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;' +
      'color:#2a1704;background:linear-gradient(180deg,#fff0bd,#f5c456);' +
      'border:1px solid rgba(255,233,168,.9);border-radius:999px;padding:7px 14px;cursor:pointer;' +
      'box-shadow:0 6px 16px -8px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.8);' +
      'transition:transform .2s ease,box-shadow .2s ease}' +
    '.rp-tkt-chip:hover{transform:translateY(-2px);' +
      'box-shadow:0 12px 22px -10px rgba(245,196,86,.85),inset 0 1px 0 rgba(255,255,255,.8)}';
  document.head.appendChild(tktCss);

  tktChip = document.createElement('button');
  tktChip.type = 'button';
  tktChip.className = 'rp-tkt-chip';
  tktChip.title = '重新打开我的兑奖券（兑换码不会丢）';
  tktChip.addEventListener('click', replayTicket);
  document.body.appendChild(tktChip);
  paintChip();

`;

const INS = [
  ['  var K_DONE = \'xmas_rp_done_\';        // + 树的编号，值 \'1\' 表示这棵已拆过',
   '  var K_DONE = \'xmas_rp_done_\';        // + 树的编号，值 \'1\' 表示这棵已拆过\n  var K_TKT = \'xmas_rp_ticket_\';       // + 树的编号：存兑奖券，重置也不会丢'],

  ['  /* ============ 抽红包：礼盒里一排红包，玩家自己挑一个 ============ */',
   CHIP + '  /* ============ 抽红包：礼盒里一排红包，玩家自己挑一个 ============ */'],

  [`    last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE };
    setTimeout(function () { hidePicker(); show(amount, pendingTitle); }, 660);`,
   `    last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE, title: pendingTitle };
    saveTicket();
    setTimeout(function () { hidePicker(); show(amount, pendingTitle); }, 660);`],

  [`    openFlag = true;
  }
  function hide() {`,
   `    openFlag = true;
    paintChip();
  }
  function hide() {`],

  [`    setTimeout(function () { wrap.classList.remove('on'); }, 280);
  }`,
   `    setTimeout(function () { wrap.classList.remove('on'); paintChip(); }, 280);
  }`],
];

function rep(s, o, n) { const c = s.split(o).length - 1; return [s.split(o).join(n), c]; }

let problems = 0;
for (const f of Object.keys(KEYS)) {
  const p = path.join(root, f);
  const raw = fs.readFileSync(p, 'utf8');
  const src = raw.replace(/\r\n/g, '\n');                 // 匹配统一在 LF 上做
  const beforeLF = (raw.match(/\n/g) || []).length;
  let s = src;
  const log = [];

  /* 1) 换新版退出组件 */
  if (s.includes(MARK_NEW)) {
    log.push('退出组件已是新版');
  } else {
    const at = s.indexOf(MARK_OLD);
    if (at < 0) { console.log(`✗ ${f}: 找不到旧退出组件标记`); problems++; continue; }
    const i0 = s.lastIndexOf('<script>', at);          // 回溯到它所属的 script 块
    const i1 = s.indexOf('\n</script>', at);           // 再找到该块的结尾
    if (i0 < 0 || i1 < 0) { console.log(`✗ ${f}: 旧退出组件边界不完整`); problems++; continue; }
    s = s.slice(0, i0) + '<script>\n' + newExit + s.slice(i1);
    log.push('退出组件已升级');
  }

  /* 2) 声明本页要重置的 key —— 只认真正的 <body> 标签，
     不能用 s.includes('data-reset-keys=')：退出组件的头注释里有个示例，会误判成已声明 */
  const bodyTag = (s.match(/^<body([^>]*)>$/m) || ['', ''])[1];
  if (/data-reset-keys="/.test(bodyTag)) {
    log.push('reset-keys 已声明');
  } else {
    const [s2, c2] = rep(s, `<body${bodyTag}>`, `<body data-reset-keys="${KEYS[f]}"${bodyTag}>`);
    s = s2; log.push(`keys=${c2}`);
    if (!c2) { console.log(`✗ ${f}: 没找到可写的 <body> 标签`); problems++; continue; }
  }

  /* 3) 往模块块里插兑奖券凭证 */
  if (s.includes('xmas_rp_ticket_')) {
    log.push('凭证已插入');
  } else {
    const i = s.indexOf(A_START);
    const j = i < 0 ? -1 : s.indexOf(A_END, i);
    if (i < 0 || j < 0) { console.log(`✗ ${f}: 找不到模块块`); problems++; continue; }
    let BLOCK = s.slice(i, j + A_END.length);
    let ok = true;
    for (const [o, n] of INS) {
      const [bs, c] = rep(BLOCK, o, n);
      if (c !== 1) { console.log(`✗ ${f}: 模块插入命中 ${c} 次（应为1）：${o.split('\n')[0].trim().slice(0, 40)}`); ok = false; break; }
      BLOCK = bs;
    }
    if (!ok) { problems++; continue; }
    s = s.slice(0, i) + BLOCK + s.slice(j + A_END.length);
    log.push('凭证已插入');
  }

  const afterLF = (s.match(/\n/g) || []).length;
  if (afterLF <= beforeLF) { console.log(`✗ ${f}: 行数 ${beforeLF} → ${afterLF} 没增加，不写入`); problems++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${log.join(' | ')}  （${beforeLF} → ${afterLF} 行）`);
}
console.log(problems ? `\n${problems} 处失败` : '\n四棵树都有重置了，且兑奖码不会丢');
process.exit(problems ? 1 : 0);
