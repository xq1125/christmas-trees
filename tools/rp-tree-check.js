/*
 * 验证改名后四棵树的红包额度依然各自独立：
 * 每页应报出自己的编号 01..04，并且用的是不同的 localStorage 键。
 * 用法：node tools/rp-tree-check.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const pages = ['gyff.html', 'ycx.html', 'hjy.html', 'djl.html'];
const expect = { 'gyff.html': '01', 'ycx.html': '02', 'hjy.html': '03', 'djl.html': '04' };

let fail = 0;
const seen = new Map();

for (const f of pages) {
  const html = fs.readFileSync(path.join(root, f), 'utf8');

  // 1) body 上有没有声明编号
  const bodyTag = (html.match(/<body[^>]*>/i) || [''])[0];
  const attr = (bodyTag.match(/data-rp-tree="(\d{2})"/) || [])[1];

  // 2) 真的把 RP 模块跑起来，看它自报的编号
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  const modSrc = scripts.find(s => /var RP = \(function/.test(s));
  if (!modSrc) { console.log(`✗ ${f}: 找不到 RP 模块`); fail++; continue; }

  const store = {};
  /* 模块会 document.createElement('style') 注入凭证胶囊样式，桩里得给上 */
  function fakeEl() {
    const el = {
      type: '', className: '', textContent: '', innerHTML: '',
      style: {}, dataset: {}, children: [],
      classList: { add() {}, remove() {}, contains: () => false, toggle: () => false },
      appendChild(c) { el.children.push(c); return c; },
      insertBefore(c) { el.children.unshift(c); return c; },
      removeChild(c) { const i = el.children.indexOf(c); if (i >= 0) el.children.splice(i, 1); return c; },
      setAttribute(k, v) { el.dataset[k] = String(v); },
      getAttribute(k) { return k in el.dataset ? el.dataset[k] : null; },
      addEventListener() {}, removeEventListener() {},
      querySelector: () => null, querySelectorAll: () => [],
    };
    return el;
  }
  const head = fakeEl(), bodyEl = fakeEl();
  bodyEl.getAttribute = (k) => (k === 'data-rp-tree' ? attr : null);
  const sandbox = {
    console,
    document: {
      body: bodyEl,
      head: head,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      addEventListener() {},
    },
    location: { pathname: '/christmas-trees/' + f },
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
    },
    setTimeout, clearTimeout, Math, JSON, String, Number, Object, Array, RegExp, Date,
  };
  vm.createContext(sandbox);
  let tree;
  try {
    vm.runInContext(modSrc + '\n;globalThis.__tree = RP.tree; globalThis.__avail = RP.available();', sandbox, { timeout: 5000 });
    tree = sandbox.__tree;
  } catch (e) {
    console.log(`✗ ${f}: 模块执行失败 ${e.message}`);
    fail++;
    continue;
  }

  const ok = tree === expect[f] && attr === expect[f];
  if (seen.has(tree)) { console.log(`✗ ${f}: 编号 ${tree} 与 ${seen.get(tree)} 撞了！`); fail++; }
  else seen.set(tree, f);
  if (!ok) { console.log(`✗ ${f}: 属性=${attr} 模块=${tree} 期望=${expect[f]}`); fail++; }
  else console.log(`✓ ${f} → 编号 ${tree}（键 xmas_rp_done_${tree}），初始可拆 ${sandbox.__avail}`);
}

console.log(fail ? `\n${fail} 处问题` : '\n四棵树编号互不相同，改名后额度没有串号');
process.exit(fail ? 1 : 0);
