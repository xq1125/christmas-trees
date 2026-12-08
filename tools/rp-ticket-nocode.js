/*
 * 四棵树统一改成"截图即凭证"：券面上不再显示兑换码。
 *
 * 做五件事：
 *  1) 券面删掉「兑 换 码」标题与码文本，并把生成时间精确到秒
 *     —— 去掉码之后，时间戳就是唯一凭证，只到分钟会撞
 *  2) 删掉「复制兑换码」按钮与它的处理函数
 *  3) 「提交兑奖 Issue」的正文不再带码，改成金额 + 时间 + 来源页
 *  4) 重置对话框：凭证从"兑换码"改成"这张券的截图"，按钮改成「先存截图」
 *  5) 兑奖说明文案同步
 *
 * 只做精确子串替换，命中数不为 1 就中止不写盘；行数按量级护栏。
 * 用法：node tools/rp-ticket-nocode.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const EDITS = [
  /* 1) 券面：删掉码标题与码文本 */
  [`    <div class="rp-ck">兑 换 码</div>
    <div class="rp-code" id="rpCode">XMAS-0000-88</div>
    <div class="rp-ts" id="rpTs">—</div>`,
   `    <div class="rp-ts" id="rpTs">—</div>`],

  /* 兑奖说明：一次一码 → 一张券一次 */
  [`      <div class="shot">📸 截图这张券发给 <b>@xq1125</b> 就能兑奖 · 一次一码</div>`,
   `      <div class="shot">📸 <b>截图这张券</b>发给 @xq1125 就能兑奖 · 一张券一次</div>`],

  /* 2) 删掉复制兑换码按钮 */
  [`      <button class="rp-btn" id="rpCopy" type="button">复制兑换码</button>
      <button class="rp-btn" id="rpIssue" type="button">提交兑奖 Issue</button>`,
   `      <button class="rp-btn" id="rpIssue" type="button">提交兑奖 Issue</button>`],

  /* 删掉 show() 里给码赋值那行 */
  [`    if (c) c.textContent = last.code;
    if (t) t.textContent = '生成时间 ' + last.ts;`,
   `    if (t) t.textContent = '生成时间 ' + last.ts;`],

  /* show() 里不再需要取 rpCode */
  [`        c = document.getElementById('rpCode'),
        t = document.getElementById('rpTs'),`,
   `        t = document.getElementById('rpTs'),`],

  /* 时间戳加到秒：去掉码之后它就是唯一凭证 */
  [`    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());`,
   `    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());`],

  /* 2) 删掉 bCopy 的取用与监听 */
  [`  var bCopy = document.getElementById('rpCopy'),
      bIssue = document.getElementById('rpIssue'),
      bClose = document.getElementById('rpClose');
  if (bCopy) bCopy.addEventListener('click', function () {
    if (!last) return;
    copyText(last.code + '｜' + last.amount.toFixed(1) + '元｜' + last.ts,
      function () { toast('兑换码已复制，去发给 @xq1125 吧'); },
      function () { toast('复制失败，请手动选中兑换码'); });
  });`,
   `  var bIssue = document.getElementById('rpIssue'),
      bClose = document.getElementById('rpClose');`],

  /* 3) Issue 正文不带码 */
  [`    var url = 'https://github.com/xq1125/christmas-trees/issues/new' +
      '?title=' + encodeURIComponent('兑奖 ' + last.code) +
      '&body=' + encodeURIComponent('兑换码：' + last.code + '\\n金额：' + last.amount.toFixed(1) +
        ' 元\\n生成时间：' + last.ts + '\\n来源页面：' + String(location.pathname || '').split('/').pop() +
        '\\n\\n（请把兑奖券截图拖进来作为凭证）');
    try { window.open(url, '_blank'); } catch (e) { toast('浏览器拦住了新窗口，兑换码是 ' + last.code); }`,
   `    var url = 'https://github.com/xq1125/christmas-trees/issues/new' +
      '?title=' + encodeURIComponent('兑奖 ' + last.amount.toFixed(1) + ' 元 · ' + last.ts) +
      '&body=' + encodeURIComponent('金额：' + last.amount.toFixed(1) + ' 元\\n生成时间：' + last.ts +
        '\\n来源页面：' + String(location.pathname || '').split('/').pop() +
        '\\n\\n（请把兑奖券截图拖进来说明里，截图就是凭证）');
    try { window.open(url, '_blank'); } catch (e) { toast('浏览器拦住了新窗口，截图发给 @xq1125 也行'); }`],

  /* 4) 重置对话框：凭证改成"截图" */
  [`      html += '<div class="rs-warn">⚠️ 你有一张<b>还没兑奖的兑奖券</b>。兑换码只存在这台设备上，' +
        '重置后就找不回来了 —— 建议先复制走。<div class="rs-code">' + t.code + '</div>' +
        '<div class="rs-amt">' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + ' 元' : '') +
        (t.ts ? ' · ' + t.ts : '') + '</div></div>';`,
   `      html += '<div class="rs-warn">⚠️ 你有一张<b>还没兑奖的兑奖券</b>。它只存在这台设备上，' +
        '重置后就找不回来了 —— 建议先把券<b>截图存好</b>（截图就是凭证）。' +
        '<div class="rs-amt">' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + ' 元' : '') +
        (t.ts ? ' · ' + t.ts : '') + '</div></div>';`],

  [`      (t ? '<button class="rs-b" id="rsCopy" type="button">复制兑换码</button>' : '') +`,
   `      (t ? '<button class="rs-b" id="rsCopy" type="button">先存截图</button>' : '') +`],

  /* 复制按钮的行为：改成提示去截图 */
  [`    var cp = document.getElementById('rsCopy');
    if (cp && t) cp.addEventListener('click', function () {
      var txt = t.code + '｜' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + '元' : '') + '｜' + (t.ts || '');
      var ok = function () { cp.textContent = '已复制 ✓'; };`,
   `    var cp = document.getElementById('rsCopy');
    if (cp && t) cp.addEventListener('click', function () {
      /* 券面已经没有兑换码，截图就是凭证：这里帮忙把券打开，方便截图 */
      cp.textContent = '请截图这张券';
      close();
      setTimeout(function () { try { replayTicket(); } catch (e) {} }, 320);
      return;
      var txt = t.code + '｜' + (typeof t.amount === 'number' ? t.amount.toFixed(1) + '元' : '') + '｜' + (t.ts || '');
      var ok = function () { cp.textContent = '已复制 ✓'; };`],

  /* 凭证胶囊的提示语 */
  [`  tktChip.title = '重新打开我的兑奖券（兑换码不会丢）';`,
   `  tktChip.title = '重新打开我的兑奖券（截图就是凭证，券不会丢）';`],

  /* 重置按钮 title */
  [`  r.title = '彻底重置这一页（含礼盒记录与兑换码）';`,
   `  r.title = '彻底重置这一页（含礼盒记录与兑奖券）';`],

  /* 组件头注释 */
  [`   · 因为兑换码只存在本地、清掉就找不回来，重置对话框会先把当前兑换码
     显示出来并提供「复制兑换码」，避免一键弄丢凭证`,
   `   · 兑奖凭证就是券面截图（券上没有兑换码了）。重置对话框会提醒先把券
     截图存好，并提供「先存截图」直接把券打开，避免一键弄丢凭证`],

  [`     —— 进度、礼盒记录、兑奖券和兑换码全部清空`,
   `     —— 进度、礼盒记录与兑奖券全部清空`],
];

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const RECENT = 90 * 1000;
  const age = Date.now() - fs.statSync(p).mtimeMs;
  if (age < RECENT) { console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，跳过`); bad++; continue; }

  let s = fs.readFileSync(p, 'utf8');
  const before = (s.match(/\n/g) || []).length;
  if (s.includes('rp-code" id="rpCode"') === false && s.includes('复制兑换码') === false) {
    console.log(`- ${f}: 已经是无兑换码版，跳过`); continue;
  }

  let ok = true;
  for (let i = 0; i < EDITS.length; i++) {
    const [o, n] = EDITS[i];
    const c = s.split(o).length - 1;
    if (c !== 1) {
      console.log(`✗ ${f}: 第 ${i + 1} 处命中 ${c} 次（应为 1）：${o.split('\n')[0].trim().slice(0, 46)}`);
      ok = false; break;
    }
    s = s.split(o).join(n);
  }
  if (!ok) { bad++; continue; }

  const after = (s.match(/\n/g) || []).length;
  const drop = before - after;
  if (drop > 40 || drop > before * 0.01) { console.log(`✗ ${f}: 行数 ${before} → ${after}（掉 ${drop}）超护栏，不写入`); bad++; continue; }
  fs.writeFileSync(p, s, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行，券面已去掉兑换码`);
}
console.log(bad ? `\n${bad} 页未处理` : '\n四棵树的兑奖券都改成"截图即凭证"了');
process.exit(bad ? 1 : 0);
