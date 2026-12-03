/*
 * 给四棵树的开奖流程插入"选红包"环节：
 *   礼盒拆开 → 一排 6 个红包，玩家自己挑一个 → 挑中的那个撕开 → 才弹金额与兑换码
 *
 * 做法：用两个精确锚点从页面里原样切出 RP 模块块（不用贪婪正则），
 * 校验四页一致后，对这块文本做三处定点插入，再整体写回。
 * 用法：node tools/rp-picker.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const A_START = '<script>\n/* =====================================================================\n   圣诞礼盒模块 RP v2';
const A_END = '\n})();\n</script>';

/* ---------- 从文本里按锚点切出模块块，返回 [整块, 起, 止] ---------- */
function slice(src, nl) {
  const s = A_START.replace(/\n/g, nl), e = A_END.replace(/\n/g, nl);
  const i = src.indexOf(s);
  if (i < 0) return null;
  const j = src.indexOf(e, i);
  if (j < 0) return null;
  return [src.slice(i, j + e.length), i, j + e.length];
}

/* ---------- 三处定点插入 ---------- */
const PICKER = `
  /* ============ 抽红包：礼盒里一排红包，玩家自己挑一个 ============ */
  var PICK_N = 6, pickWrap = null, pickCells = [], pendingTitle = '';

  var pickCss = document.createElement('style');
  pickCss.textContent =
    '.rp-pick{position:fixed;inset:0;z-index:59;display:none;align-items:center;justify-content:center;' +
      'padding:20px;background:radial-gradient(120% 90% at 50% 45%,rgba(4,12,24,.6),rgba(2,7,14,.9));' +
      'backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}' +
    '.rp-pick.on{display:flex}.rp-pick.in{opacity:1}' +
    '.rp-pick-box{width:min(540px,94vw);text-align:center}' +
    '.rp-pick-t{font-size:20px;font-weight:800;color:#fff6d8;text-shadow:0 2px 10px rgba(0,0,0,.6);margin-bottom:8px}' +
    '.rp-pick-s{font-size:13px;color:#ffcfa8;margin-bottom:20px;line-height:1.75}' +
    '.rp-pick-s b{color:#ffd970}' +
    '.rp-pick-row{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}' +
    '.rp-env{position:relative;width:74px;height:96px;border-radius:9px;cursor:pointer;' +
      'background:linear-gradient(168deg,#d8443a,#b0241f 55%,#8f1f1c);' +
      'border:1.5px solid rgba(255,233,168,.75);' +
      'box-shadow:0 8px 20px -8px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.22);' +
      'transition:transform .22s cubic-bezier(.2,.9,.25,1),box-shadow .22s,opacity .35s}' +
    '.rp-env::before{content:"";position:absolute;inset:5px;border:1px dashed rgba(255,233,168,.35);border-radius:6px}' +
    '.rp-env::after{content:"";position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;' +
      'border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff6d8,#f5c456 60%,#cf8f1c);' +
      'box-shadow:0 0 10px rgba(245,196,86,.6)}' +
    '.rp-env .fu{position:absolute;left:50%;top:50%;transform:translate(-50%,-54%);z-index:2;' +
      'font-size:13px;font-weight:800;color:#8f1f1c}' +
    '.rp-env:hover{transform:translateY(-7px) rotate(-2deg);' +
      'box-shadow:0 16px 28px -10px rgba(245,196,86,.7),inset 0 1px 0 rgba(255,255,255,.25)}' +
    '.rp-env.gone{opacity:0;transform:scale(.86) translateY(10px);pointer-events:none}' +
    '.rp-env.picked{animation:rpTear .64s ease forwards;pointer-events:none}' +
    '@keyframes rpTear{0%{transform:translateY(0) rotate(0)}' +
      '22%{transform:translateY(-12px) rotate(-6deg) scale(1.1)}' +
      '46%{transform:translateY(4px) rotate(4deg) scale(1.18)}' +
      '100%{transform:translateY(-6px) rotate(0deg) scale(1.36);opacity:0}}' +
    '.rp-pick-x{margin-top:18px;font-size:12px;color:#8fa8c6}' +
    '@media (max-width:520px){.rp-env{width:58px;height:78px}}';
  document.head.appendChild(pickCss);

  pickWrap = document.createElement('div');
  pickWrap.className = 'rp-pick';
  pickWrap.innerHTML =
    '<div class="rp-pick-box">' +
      '<div class="rp-pick-t">礼盒里躺着一排红包</div>' +
      '<div class="rp-pick-s">挑一个拆开 —— 这六个里面藏着 <b>88 元大奖</b><br>手气好不好，就看你点哪个</div>' +
      '<div class="rp-pick-row"></div>' +
      '<div class="rp-pick-x">点红包即可拆开 · 按 Esc 先不拆</div>' +
    '</div>';
  document.body.appendChild(pickWrap);

  function showPicker(title) {
    var row = pickWrap.querySelector('.rp-pick-row');
    row.innerHTML = '';
    pickCells = [];
    for (var i = 0; i < PICK_N; i++) {
      var e = document.createElement('div');
      e.className = 'rp-env';
      e.innerHTML = '<span class="fu">福</span>';
      e.addEventListener('click', function () { choose(this); });
      row.appendChild(e);
      pickCells.push(e);
    }
    pendingTitle = title;
    openFlag = true;                       /* 让页面知道开奖流程进行中（暂停、收礼盒） */
    pickWrap.classList.add('on');
    requestAnimationFrame(function () { pickWrap.classList.add('in'); });
  }
  function hidePicker() {
    pickWrap.classList.remove('in');
    setTimeout(function () { pickWrap.classList.remove('on'); }, 260);
  }
  function choose(el) {
    if (done(TREE)) { toast('这份礼物已经拆过啦 🎁'); hidePicker(); openFlag = false; return; }
    for (var i = 0; i < pickCells.length; i++) { if (pickCells[i] !== el) pickCells[i].classList.add('gone'); }
    el.classList.add('picked');
    var amount = pick();
    set(K_DONE + TREE, '1');
    set(K_ALL, drawnCount());
    last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE };
    setTimeout(function () { hidePicker(); show(amount, pendingTitle); }, 660);
  }

`;

const INS = [
  // 1) 在 show() 之前插入整套抽红包组件
  [`  function show(amount, title) {`, PICKER + `  function show(amount, title) {`],
  // 2) hide() 先管选红包层，Esc 才不会跳过挑选直接退出
  [`  function hide() {\n    if (!wrap) return;`,
   `  function hide() {\n    if (pickWrap && pickWrap.classList.contains('on')) { hidePicker(); openFlag = false; return; }\n    if (!wrap) return;`],
  // 3) open() 不再直接弹券，改成先让玩家挑红包
  [`    /* 真正的开奖。title 每棵树自定义 */
    open: function (title) {
      if (done(TREE)) {
        toast('这份礼物已经拆过啦 🎁');
        return false;
      }
      var amount = pick();
      set(K_DONE + TREE, '1');
      set(K_ALL, drawnCount());
      last = { amount: amount, code: code(amount), ts: stamp(), tree: TREE };
      show(amount, title);
      return true;
    }`,
   `    /* 开奖：先出一排红包让玩家挑，挑中才结算并弹兑奖券 */
    open: function (title) {
      if (done(TREE)) {
        toast('这份礼物已经拆过啦 🎁');
        return false;
      }
      showPicker(title);
      return true;
    }`],
];

function rep(src, o, n) {
  const c = src.split(o).length - 1;
  return [src.split(o).join(n), c];
}

/* ---------- 先以 gyff 为基准切出模块块 ---------- */
const g = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');
const cut = slice(g, '\n') || slice(g, '\r\n');
if (!cut) { console.error('✗ 锚点没匹配到，中止'); process.exit(1); }
const BLOCK = cut[0];
console.log(`模块块 ${BLOCK.length} 字符 / ${BLOCK.split('\n').length} 行`);

/* ---------- 三处插入，逐条必须命中 1 次 ---------- */
let NEW = BLOCK;
for (const [o, n] of INS) {
  const oo = o.replace(/\n/g, '\r\n'), nn = n.replace(/\n/g, '\r\n');
  let [s, c] = rep(NEW, o, n);
  if (!c) { [s, c] = rep(NEW, oo, nn); }
  if (c !== 1) { console.error(`✗ 插入点命中 ${c} 次（应为 1），中止：${o.slice(0, 40)}`); process.exit(1); }
  NEW = s;
  console.log(`  插入 ok：${o.split('\n')[0].trim().slice(0, 44)}`);
}

/* ---------- 写回四页 ---------- */
/* BLOCK 是从 gyff 里原样切出来的，它自带哪种行尾就以哪种为基准，
   再按目标文件的行尾做一次「先归一再转换」，避免 \r\n 被二次换成 \r\r\n */
const BLOCK_IS_CRLF = BLOCK.includes('\r\n');
const BLOCK_LF = BLOCK_IS_CRLF ? BLOCK.replace(/\r\n/g, '\n') : BLOCK;
const NEW_IS_CRLF = NEW.includes('\r\n');
const NEW_LF = NEW_IS_CRLF ? NEW.replace(/\r\n/g, '\n') : NEW;

let problems = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const src = fs.readFileSync(p, 'utf8');
  const before = src.split('\n').length;
  const nl = src.includes('\r\n') ? '\r\n' : '\n';
  const blk = nl === '\n' ? BLOCK_LF : BLOCK_LF.replace(/\n/g, '\r\n');
  const newBlk = nl === '\n' ? NEW_LF : NEW_LF.replace(/\n/g, '\r\n');
  const idx = src.indexOf(blk);
  if (idx < 0) { console.log(`✗ ${f}: 找不到模块块`); problems++; continue; }
  if (src.indexOf(blk, idx + blk.length) >= 0) { console.log(`✗ ${f}: 模块块出现多次`); problems++; continue; }
  const out = src.slice(0, idx) + newBlk + src.slice(idx + blk.length);
  const after = out.split('\n').length;
  if (after < before) { console.log(`✗ ${f}: 行数减少，不写入`); problems++; continue; }
  fs.writeFileSync(p, out, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行`);
}

/* 母本 rp-module-v2.js 是参考文档，页面已领先于它；这里不回写，避免把 <script> 头写进母本 */
console.log(problems ? `\n${problems} 处失败` : '\n四棵树都加了"选红包"环节');
process.exit(problems ? 1 : 0);
