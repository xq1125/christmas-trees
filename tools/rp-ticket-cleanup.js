/*
 * 收尾清理：去掉"截图即凭证"改造后留下的死代码与一个可访问性隐患。
 *  1) rsCopy 处理器里 return 之后那段永远走不到的剪贴板代码，整段换成干净实现
 *  2) 已无人使用的 copyText 函数
 *  3) 已无人使用的 .rp-ck CSS 规则（券面不再有"兑 换 码"标题）
 *  4) 发牌动画用了 animation-fill-mode: both —— 一旦用户开了"减少动效"，
 *     六张牌会一直停在透明的起始帧。补一条 prefers-reduced-motion 兜底。
 * 只做精确子串替换，命中数不为 1 就中止不写盘。
 * 用法：node tools/rp-ticket-cleanup.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const OLD_RS = `    var cp = document.getElementById('rsCopy');
    if (cp && t) cp.addEventListener('click', function () {
      /* 券面已经没有兑换码，截图就是凭证：这里帮忙把券打开，方便截图 */
      cp.textContent = '请截图这张券';
      close();
      setTimeout(function () { try { replayTicket(); } catch (e) {} }, 320);
      return;
      var txt = t.code + '｜' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + '元' : '') + '｜' + (t.ts || '');
      var ok = function () { cp.textContent = '已复制 ✓'; };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(ok, function () { legacy(); });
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
          ok();
        } catch (e) { cp.textContent = '复制失败，请手动选中'; }
      }
    });`;

const NEW_RS = `    var cp = document.getElementById('rsCopy');
    if (cp && t) cp.addEventListener('click', function () {
      /* 券面已经没有兑换码，截图本身就是凭证：关掉对话框、把券重新打开，
         让玩家直接截这张券，不再走剪贴板。 */
      close();
      setTimeout(function () { try { replayTicket(); } catch (e) {} }, 320);
    });`;

const EDITS = [
  [OLD_RS, NEW_RS],

  /* 2) 删掉已无人使用的 copyText */
  `  function copyText(txt, ok, fail) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(ok, function () { legacyCopy(txt, ok, fail); });
        return;
      }
    } catch (e) {}
    legacyCopy(txt, ok, fail);
  }
  function legacyCopy(txt, ok, fail) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      ok();
    } catch (e) { if (fail) fail(); }
  }

`,

  /* 3) 删掉已无人使用的 .rp-ck 规则 */
  `    '.rp-ck{margin-top:14px;font-size:11px;letter-spacing:.26em;color:#ffcfa8;text-align:center}' +
`,
];

/* 4) 减少动效兜底：追加到发牌动画规则之后 */
const DEAL_ANCHOR = "    '.rp-env.dealing{animation:rpDeal .5s cubic-bezier(.2,.9,.25,1) both}' +";
const DEAL_FIX = DEAL_ANCHOR + "\n" +
  "    '@media (prefers-reduced-motion:reduce){.rp-env.dealing{animation:none}' +\n" +
  "      '.rp-card,.rp-env{transition-duration:.01ms}}' +";

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const age = Date.now() - fs.statSync(p).mtimeMs;
  if (age < 90 * 1000) { console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，跳过`); bad++; continue; }

  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;

  for (let i = 0; i < EDITS.length; i++) {
    const pair = EDITS[i];
    const o = Array.isArray(pair) ? pair[0] : pair;
    const n = Array.isArray(pair) ? pair[1] : '';
    const c = s.split(o).length - 1;
    if (c !== 1) { console.log(`✗ ${f}: 第 ${i + 1} 处命中 ${c} 次（应为 1）：${o.split('\n')[0].trim().slice(0, 44)}`); bad++; break; }
    s = s.split(o).join(n);
  }

  if (!s.includes('prefers-reduced-motion')) {
    const c = s.split(DEAL_ANCHOR).length - 1;
    if (c !== 1) { console.log(`✗ ${f}: 发牌动画锚点命中 ${c} 次`); bad++; continue; }
    s = s.split(DEAL_ANCHOR).join(DEAL_FIX);
  }

  const after = (s.match(/\n/g) || []).length;
  if (before - after > 40) { console.log(`✗ ${f}: 行数 ${before} → ${after} 掉太多，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行`);
}
console.log(bad ? `\n${bad} 页未处理` : '\n死代码已清、减少动效兜底已加');
process.exit(bad ? 1 : 0);
