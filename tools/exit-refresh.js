/*
 * 把四页内嵌的"退出 + 重置"组件换成 tools/exit-snippet.js 的最新内容
 * （新版：重置变成彻底重置，连礼盒记录和兑换码一起清，并在对话框里先展示兑换码）。
 *
 * 做法：定位含标记的那个 <script> 块，整块替换内部文本。
 * 只做 indexOf / lastIndexOf 定位 + 切片拼接，不用跨行正则。
 * ⚠️ 运行前请确认没有其它会话正在改这些文件。
 * 用法：node tools/exit-refresh.js
 */
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const MARK = '退出 + 彻底重置 —— 每棵树都是独立礼物';
const OLD_MARK = '退出 + 重置 —— 每棵树都是独立礼物';
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];

const body = fs.readFileSync(path.join(root, 'tools', 'exit-snippet.js'), 'utf8').replace(/\s+$/, '');

/* 简单并发保护：文件在 90 秒内被写过就跳过，避免和别的会话撞车 */
const RECENT_MS = 90 * 1000;

let bad = 0;
for (const f of pages) {
  const p = path.join(root, f);
  const st = fs.statSync(p);
  const age = Date.now() - st.mtimeMs;
  if (age < RECENT_MS) {
    console.log(`⚠ ${f}: ${Math.round(age / 1000)} 秒前刚被写过，可能有其它会话在改，跳过。稍后重跑。`);
    bad++;
    continue;
  }

  const src = fs.readFileSync(p, 'utf8');
  const before = (src.match(/\n/g) || []).length;

  const at = src.indexOf(MARK) >= 0 ? src.indexOf(MARK) : src.indexOf(OLD_MARK);
  if (at < 0) { console.log(`✗ ${f}: 找不到组件标记`); bad++; continue; }
  const i0 = src.lastIndexOf('<script>', at);
  const i1 = src.indexOf('\n</script>', at);
  if (i0 < 0 || i1 < 0) { console.log(`✗ ${f}: 组件块边界不完整`); bad++; continue; }

  const embedded = src.slice(i0 + '<script>\n'.length, i1).replace(/\s+$/, '');
  if (embedded === body) { console.log(`- ${f}: 已是最新，跳过`); continue; }

  const out = src.slice(0, i0) + '<script>\n' + body + src.slice(i1);
  const after = (out.match(/\n/g) || []).length;
  /* 护栏防的是"整段正文被吃掉"那种灾难（本项目发生过 146KB→26KB），
     不是禁止合理缩减 —— 简化对话框本来就该少几十行。
     按量级判：掉超过 60 行或超过 1.5% 才拒绝。 */
  const drop = before - after;
  if (drop > 60 || drop > before * 0.015) {
    console.log(`✗ ${f}: 行数 ${before} → ${after}（掉 ${drop}）超出护栏，不写入`);
    bad++; continue;
  }

  fs.writeFileSync(p, out, 'utf8');
  console.log(`✓ ${f}: ${before} → ${after} 行，组件已更新为"彻底重置"`);
}
console.log(bad ? `\n${bad} 页未处理，请稍后重跑` : '\n四棵树的重置已改为彻底重置');
process.exit(bad ? 1 : 0);
