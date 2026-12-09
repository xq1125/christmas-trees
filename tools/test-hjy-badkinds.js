/*
 * hjy.html 坏东西精简（只留冰锥 + 炸弹）的行为与密度回归。
 *
 * 三件事必须同时成立：
 *   ① 生成出来的坏东西 kind/type 只有 icicle 与 bomb；
 *   ② "这一发生成的是坏东西"的总概率和改动前一致 —— 难度不能因为少了三种坏东西
 *      就静默下降。判据不是拍脑袋：把 Math.random 换成同种子确定性 PRNG，
 *      同一串随机数分别喂给改动前 / 改动后两个文件，跑同样多次 spawnItem，
 *      比坏东西占总掉落的百分比；
 *   ③ 冰锥与炸弹各自的结算行为原样保留（扣分 / 扣命 / 护盾 / 震动 / 闪白）。
 *
 * 用法：
 *   node tools/test-hjy-badkinds.js                       # 只验 ①③ + ②的解析式对照
 *   node tools/test-hjy-badkinds.js --base <改动前文件>    # ②再补一次同随机流的实测对比
 * 基线文件自己取（不入库）：git show <坏东西精简之前那个 commit>:hjy.html > _base_hjy.html
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const argv = process.argv.slice(2);
const bi = argv.indexOf('--base');
const baseFile = bi >= 0 ? argv[bi + 1] : null;

const probe = `
(function () {
  function emit(o) {
    var p = document.getElementById('badk'); if (!p) { p = document.createElement('pre'); p.id = 'badk';
      p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = JSON.stringify(o);
  }
  // 同种子确定性 PRNG：两个文件吃的是同一串随机数，百分比才可直接比
  function mkRnd(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function run() {
    var out = { kinds: {}, byLevel: {}, badShare: {}, total: 0, bad: 0 };
    try {
      var realRandom = Math.random;
      var N = 40000;
      var levels = [1, 2, 3, 5, 8];
      for (var li = 0; li < levels.length; li++) {
        var lv = levels[li];
        game.level = lv; game.state = 'playing';
        game.items.length = 0;
        hjySpawnedThisGame = 0; hjyCardSpawned = false;
        penlightSpawnedThisGame = 0;
        player.x = 300;
        Math.random = mkRnd(20251225 + lv * 977);
        for (var i = 0; i < N; i++) spawnItem();
        Math.random = realRandom;
        var items = game.items, nBad = 0, n = items.length, k;
        var local = {};
        for (i = 0; i < n; i++) {
          var it = items[i];
          // 追星向五种 kind 仍是 'good'，靠 fandom 标记区分 —— 按 type 记，才看得出它们没被牵连
          var key = it.kind === 'bomb' ? 'bomb'
                  : (it.kind === 'bad' ? String(it.type)
                  : (it.fandom ? String(it.type) : it.kind));
          local[key] = (local[key] || 0) + 1;
          if (it.kind === 'bad' || it.kind === 'bomb') nBad++;
          out.kinds[key] = (out.kinds[key] || 0) + 1;
        }
        out.byLevel['lv' + lv] = local;
        out.badShare['lv' + lv] = +(nBad / n).toFixed(5);
        out.total += n; out.bad += nBad;
      }
      out.badShareAll = +(out.bad / out.total).toFixed(5);

      // —— ③ 冰锥 / 炸弹各自的结算行为 ——
      function tryCatch(make) {
        var r = {};
        // 无护盾
        game.state = 'playing'; game.score = 200; game.lives = 3; game.combo = 7;
        game.shakeT = 0; game.shakeMag = 0; game.flashA = 0; powers.shield = 0;
        var it = make();
        handleCatch(it);
        r.score = game.score; r.lives = game.lives; r.combo = game.combo;
        r.shakeT = +game.shakeT.toFixed(2); r.shakeMag = game.shakeMag; r.flashA = game.flashA;
        // 有护盾
        game.score = 200; game.lives = 3; game.combo = 7;
        game.shakeT = 0; game.shakeMag = 0; game.flashA = 0; powers.shield = 10;
        handleCatch(make());
        r.shieldLeft = powers.shield; r.scoreShielded = game.score; r.livesShielded = game.lives;
        return r;
      }
      out.icicle = tryCatch(function () {
        return { kind: 'bad', type: 'icicle', x: 300, y: 400, r: 15, pts: -25 };
      });
      out.bomb = tryCatch(function () {
        return { kind: 'bomb', type: 'bomb', x: 300, y: 400, r: 16 };
      });
      out.ok = 1;
    } catch (e) { out.err = String(e && e.message || e); }
    emit(out);
  }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})();`;

function measure(file) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hjybad-'));
  const tmp = path.join(tmpDir, 'p.html');
  const src = fs.readFileSync(path.resolve(root, file), 'utf8');
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  let r = null;
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      `--user-data-dir=${path.join(tmpDir, 'prof')}`,
      '--window-size=1280,900', '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 120000 });
    const m = dom.match(/<pre id="badk"[^>]*>([\s\S]*?)<\/pre>/);
    if (m) r = JSON.parse(m[1]);
  } catch (e) { r = { err: e.message.slice(0, 80) }; }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return r;
}

const cur = measure('hjy.html');
const base = baseFile ? measure(baseFile) : null;

let bad = 0;
function chk(name, cond, detail) {
  if (!cond) bad++;
  console.log(`${cond ? '✓' : '✗'} ${name}  →  ${detail}`);
}
console.log('\n=== hjy.html 坏东西精简（只留冰锥 + 炸弹） ===');
if (!cur || !cur.ok) { console.log('探针没拿到数据：' + (cur ? cur.err : 'dump-dom 里找不到 badk')); process.exit(1); }
if (cur.err) console.log('  页面报错: ' + cur.err);

const ks = Object.keys(cur.kinds).sort();
const badKs = ks.filter(k => k === 'coal' || k === 'snowball' || k === 'scalper');
chk('① 坏东西只剩 icicle 与 bomb 两种',
  badKs.length === 0 && cur.kinds.icicle > 0 && cur.kinds.bomb > 0,
  `全部 kind/type 计数 ${JSON.stringify(cur.kinds)}`);
chk('① 五种好东西一个都没被牵连（追星向仍在掉）',
  ['card', 'layla', 'bento', 'cd', 'pick'].every(k => cur.kinds[k] > 0),
  `小卡 ${cur.kinds.card} / Layla ${cur.kinds.layla} / 便当 ${cur.kinds.bento} / CD ${cur.kinds.cd} / 拨片 ${cur.kinds.pick}`);
chk('① 应援棒 / 小鹿 / 道具 / 普通好东西都还在',
  cur.kinds.penlight > 0 && cur.kinds.deer > 0 && cur.kinds.power > 0 && cur.kinds.good > 0,
  `应援棒 ${cur.kinds.penlight}，小鹿 ${cur.kinds.deer}，道具 ${cur.kinds.power}，普通好东西 ${cur.kinds.good}`);

const share = cur.badShare;
chk('② 坏东西占总掉落的比例逐关都等于 badChance 曲线（难度没变）',
  Object.keys(share).every(lv => {
    const L = parseInt(lv.slice(2), 10);
    const want = Math.min(0.36, 0.10 + L * 0.022);
    return Math.abs(share[lv] - want) < 0.012;
  }),
  Object.keys(share).map(lv => `${lv}: 实测 ${(share[lv] * 100).toFixed(2)}% / 曲线 ${(Math.min(0.36, 0.10 + parseInt(lv.slice(2), 10) * 0.022) * 100).toFixed(2)}%`).join('，'));

if (base && base.ok) {
  const cmp = Object.keys(share).map(lv => {
    const a = base.badShare[lv], b = share[lv];
    return `${lv}: ${(a * 100).toFixed(2)}% → ${(b * 100).toFixed(2)}%`;
  });
  chk('② 同一条随机流下，改动前后坏东西占比一致',
    Object.keys(share).every(lv => Math.abs(base.badShare[lv] - share[lv]) < 0.006),
    cmp.join('，') + `（合计 ${(base.badShareAll * 100).toFixed(2)}% → ${(cur.badShareAll * 100).toFixed(2)}%）`);
  chk('② 改动前确实有五种坏东西（对照组成立）',
    ['coal', 'snowball', 'scalper', 'icicle', 'bomb'].every(k => base.kinds[k] > 0),
    `改动前 ${JSON.stringify(base.kinds)}`);
} else if (baseFile) {
  chk('② 基线文件没能测出数据', false, String(base && base.err || '无'));
}

chk('③ 冰锥：扣 25 分 / 扣 1 命 / 断连击 / 轻震动，护盾可挡',
  cur.icicle.score === 175 && cur.icicle.lives === 2 && cur.icicle.combo === 0 &&
  cur.icicle.shakeT === 0.18 && cur.icicle.shakeMag === 5 &&
  cur.icicle.shieldLeft === 0 && cur.icicle.scoreShielded === 200 && cur.icicle.livesShielded === 3,
  `无护盾：分数 ${cur.icicle.score} 命 ${cur.icicle.lives} 连击 ${cur.icicle.combo} 震动 ${cur.icicle.shakeT}/${cur.icicle.shakeMag}；` +
  `护盾：剩余 ${cur.icicle.shieldLeft}，分数 ${cur.icicle.scoreShielded}，命 ${cur.icicle.livesShielded}`);
chk('③ 炸弹：不扣分 / 扣 1 命 / 断连击 / 强震动 + 闪白，护盾可挡',
  cur.bomb.score === 200 && cur.bomb.lives === 2 && cur.bomb.combo === 0 &&
  cur.bomb.shakeT === 0.45 && cur.bomb.shakeMag === 14 && cur.bomb.flashA === 0.85 &&
  cur.bomb.shieldLeft === 0 && cur.bomb.livesShielded === 3,
  `无护盾：分数 ${cur.bomb.score} 命 ${cur.bomb.lives} 连击 ${cur.bomb.combo} 震动 ${cur.bomb.shakeT}/${cur.bomb.shakeMag} 闪白 ${cur.bomb.flashA}；` +
  `护盾：剩余 ${cur.bomb.shieldLeft}，命 ${cur.bomb.livesShielded}`);

console.log('\n各关卡坏东西构成：');
for (const lv of Object.keys(cur.byLevel)) {
  const o = cur.byLevel[lv];
  const t = Object.keys(o).reduce((s, k) => s + o[k], 0);
  console.log('  ' + lv + '  ' + Object.keys(o).sort().map(k => `${k} ${(o[k] / t * 100).toFixed(1)}%`).join('  '));
}
console.log(bad ? `\n${bad} 项不通过` : '\n坏东西精简：全部通过（密度、构成、两种坏东西各自的结算行为都没变）');
process.exit(bad ? 1 : 0);
