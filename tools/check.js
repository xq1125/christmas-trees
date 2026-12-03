/* 校验四个圣诞树页面：JS 语法、外部资源、必备标签、返回链接。用法：node tools/check.js */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const dir = path.join(__dirname, '..');   // 页面都在仓库根目录
const files = [
  'index.html',
  'gyff.html',   // 01 装饰圣诞树 · 时代少年团 · 上岸
  'ycx.html',    // 02 雪花玻璃球 · ENHYPEN · 上岸
  'hjy.html',    // 03 接礼物大作战 · ENHYPEN + 李羲承 · 天天开心
  'djl.html',    // 04 3D 灯光树 · 出国 · 一路顺风
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-check-'));
let fail = 0;

for (const f of files) {
  const p = path.join(dir, f);
  const problems = [];
  if (!fs.existsSync(p)) {
    console.log(`\n=== ${f}: 文件不存在 ===`);
    fail++;
    continue;
  }
  const html = fs.readFileSync(p, 'utf8');

  // 1) 抽出所有内联 <script> 做语法检查
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  scripts.forEach((m, i) => {
    const attrs = m[1] || '';
    if (/\bsrc\s*=/i.test(attrs)) problems.push(`script#${i + 1} 外链了 src 资源`);
    if (/type\s*=\s*["']?(application\/json|text\/template)/i.test(attrs)) return;
    const js = m[2];
    const tmpJs = path.join(tmp, `${f.replace(/\W/g, '_')}.${i}.js`);
    fs.writeFileSync(tmpJs, js, 'utf8');
    try {
      execFileSync(process.execPath, ['--check', tmpJs], { stdio: 'pipe' });
    } catch (e) {
      problems.push(`script#${i + 1} 语法错误: ${String(e.stderr || e.message).split('\n').slice(0, 4).join(' | ')}`);
    }
  });
  if (scripts.length === 0) problems.push('没有内联 script');

  // 2) 禁止任何外部网络资源
  const ext = [...html.matchAll(/(?:src|href)\s*=\s*["'](https?:)?\/\/[^"']*/gi)];
  ext.forEach((m) => problems.push(`外部资源引用: ${m[0].slice(0, 70)}`));
  if (/<link\b[^>]*stylesheet/i.test(html) && /href\s*=\s*["']https?:/i.test(html)) problems.push('外链样式表');
  if (/\bfetch\s*\(|XMLHttpRequest|@import\s+url\(|url\(\s*["']?https?:/i.test(html)) problems.push('疑似运行时网络请求');

  // 3) 必备标签
  if (!/charset=["']?utf-8/i.test(html)) problems.push('缺少 charset');
  if (!/name=["']viewport["']/i.test(html)) problems.push('缺少 viewport');
  if (!/<html[^>]*lang=["']zh-CN["']/i.test(html)) problems.push('缺少 lang="zh-CN"');
  if (!/<!DOCTYPE html>/i.test(html)) problems.push('缺少 DOCTYPE');

  // 4) 子页面要有返回入口的链接
  if (f !== 'index.html' && !/href=["']index\.html["']/i.test(html)) problems.push('缺少返回 index.html 的链接');

  // 5) 禁用 API
  if (/\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(/.test(html)) problems.push('使用了 eval / new Function / document.write');

  const kb = (fs.statSync(p).size / 1024).toFixed(1);
  const lines = html.split('\n').length;
  if (problems.length === 0) {
    console.log(`\n=== ${f}  OK  (${lines} 行, ${kb} KB, ${scripts.length} 个 script) ===`);
  } else {
    fail++;
    console.log(`\n=== ${f}  FAIL  (${lines} 行, ${kb} KB) ===`);
    problems.forEach((x) => console.log('   - ' + x));
  }
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n结果: ${fail === 0 ? '全部通过' : fail + ' 个文件有问题'}`);
process.exit(fail === 0 ? 0 : 1);
