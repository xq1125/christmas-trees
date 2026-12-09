/*
 * hjy.html 菜单四组交互的截图自检。
 *   shots/hjyfx-idle.png      菜单基线（应与改动前一致，名字清晰）
 *   shots/hjyfx-wave-mid.png  波浪推进中途（要能看出"浪到哪儿了"）
 *   shots/hjyfx-wave-end.png  扫完整片轻轻亮一下
 *   shots/hjyfx-snowman.png   雪人挥手 + 飘字
 *   shots/hjyfx-tree.png      树跑马灯 + 掉下的小礼物
 *   shots/hjyfx-prints.png    雪地脚印
 *   shots/hjyfx-back.png      全部结束后与 idle 一致
 *
 * 不用 --screenshot（本项目已查实它拿到的画布比页面真实状态旧）：一律在页面里
 * cv.toDataURL() 塞进 <pre>，用 --dump-dom 读回 base64 解码。
 * 走帧用页面自己的 render()，先把 requestAnimationFrame 换成空桩（否则主循环帧数翻倍）。
 *
 * 用法：node tools/hjyfx-shots.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const shotsDir = path.join(root, 'shots');
if (!fs.existsSync(shotsDir)) fs.mkdirSync(shotsDir, { recursive: true });

const probe = `
(function () {
  function emit(tag, s) {
    var p = document.getElementById('shot-' + tag);
    if (!p) { p = document.createElement('pre'); p.id = 'shot-' + tag;
              p.style.cssText = 'position:fixed;left:-99999px;top:0'; document.body.appendChild(p); }
    p.textContent = s;
  }
  function crop(cv, DP, x, y, w, h, scale) {
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(w * scale));
    o.height = Math.max(1, Math.round(h * scale));
    var g = o.getContext('2d');
    g.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.fillStyle = '#000'; g.fillRect(0, 0, o.width, o.height);
    g.drawImage(cv, Math.round(x * DP), Math.round(y * DP), Math.round(w * DP), Math.round(h * DP),
                0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }
  var raf0 = window.requestAnimationFrame, ts = 0;
  function pump(n) {
    window.requestAnimationFrame = function () { return 0; };
    for (var i = 0; i < n; i++) { ts += 16.7; render(ts); }
    window.requestAnimationFrame = raf0;
  }
  function pe(type, x, y) {
    var cv = document.querySelector('canvas');
    cv.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: x, clientY: y,
      pointerId: 12, pointerType: 'mouse', isPrimary: true,
      button: 0, buttons: (type === 'pointerup' || type === 'pointerout') ? 0 : 1
    }));
  }
  function NW() { return window.nameglowWaveDebug(0); }
  function SM() { return window.hjySnowmanDebug(0); }
  function TR() { return window.hjyTreeDebug(0); }
  function SP() { return window.snowprintDebug(0); }

  function run() {
    var info = [];
    try {
      ts = performance.now();
      pump(14);                                  // 先热身：布局与灯位第一帧才算出来
      var cv = document.querySelector('canvas');
      var DP = cv.width / window.innerWidth;
      var W = window.innerWidth, H = window.innerHeight;
      var d0 = NW();
      if (!d0 || !d0.n) { emit('err', 'no-lamps'); return; }
      var box = d0.box;
      var cxm = box[0] + box[2] * 0.5, cym = box[1] + box[3] * 0.5;
      var nameR = [box[0] - 46, box[1] - 34, box[2] + 92, box[3] + 78];

      // —— ① 基线 ——
      emit('hjyfx-idle', crop(cv, DP, 0, 0, W, H, 1));
      // 「怎么玩」面板特写：确认坏东西那行与 520 那行的文案
      var L0 = menuLayout();
      emit('hjyfx-menu', crop(cv, DP, L0.cx - L0.cardW / 2 - 12, L0.cardY - 16,
                              L0.cardW + 24, L0.cardH + 24, 2));
      info.push({ tag: 'idle', n: d0.n, resid: d0.resid, draws: d0.draws });

      // —— ② 波浪推进中途 ——
      pe('pointerdown', cxm, cym); pe('pointerup', cxm, cym);
      pump(Math.round(NW().sweepEnd * 0.42 / 0.0167));
      var s1 = NW();
      emit('hjyfx-wave-mid', crop(cv, DP, nameR[0], nameR[1], nameR[2], nameR[3], 2));
      info.push({ tag: 'wave-mid', t: +s1.t.toFixed(2), front: Math.round(s1.front),
                  lit: s1.litCount, up: s1.upCount, maxDy: +s1.maxDy.toFixed(2),
                  edgeL: Math.round(s1.litMinX), edgeR: Math.round(s1.litMaxX) });

      // —— ③ 收尾那一下轻亮 ——
      var g = 0;
      while (g++ < 300) { pump(1); var s = NW(); if (s.fin && s.finT > 0.24) break; }
      var s2 = NW();
      emit('hjyfx-wave-end', crop(cv, DP, nameR[0], nameR[1], nameR[2], nameR[3], 2));
      info.push({ tag: 'wave-end', fin: s2.fin, resid: s2.resid, lit: s2.litCount });

      // 等波浪彻底落干
      g = 0; while (g++ < 300) { pump(1); if (NW().on === 0) break; }
      pump(20);

      // —— ④ 雪人 ——
      var sm = SM(), sx = sm.hit[0] + sm.hit[2] / 2, sy = sm.hit[1] + sm.hit[3] / 2;
      pe('pointerdown', sx, sy); pe('pointerup', sx, sy);
      pump(26);
      var s3 = SM();
      var smR = [sx - 130, sy - 150, 260, 210];
      emit('hjyfx-snowman', crop(cv, DP, smR[0], smR[1], smR[2], smR[3], 3));
      info.push({ tag: 'snowman', on: s3.on, t: +s3.t.toFixed(2), text: s3.text });

      // —— ⑤ 树 ——
      var tr = TR(), tx = tr.hit[0] + tr.hit[2] / 2, ty = tr.hit[1] + tr.hit[3] / 2;
      pe('pointerdown', tx, ty); pe('pointerup', tx, ty);
      pump(60);                                   // 跑马灯快到底 + 礼物正在往下掉
      var t1 = TR();
      var S = sceneGeom();
      var trR = [S.tx - S.halfW - 60, S.top - 60, S.halfW * 2 + 120, S.base - S.top + 150];
      emit('hjyfx-tree', crop(cv, DP, trR[0], trR[1], trR[2], trR[3], 1.6));
      info.push({ tag: 'tree', head: +t1.head.toFixed(2), gifts: t1.gifts, items: t1.itemsLen });

      // —— ⑥ 雪地脚印 ——
      var band = SP().band, bx = band[0] + 16, by = band[1] + band[3] * 0.5;
      for (var i = 0; i < 34; i++) {
        pe('pointermove', bx + i * 13, by + Math.sin(i * 0.45) * 7);
        pump(1);
      }
      pump(6);
      var sp = SP();
      var pR = [band[0] - 20, band[1] - 26, band[2] + 40, band[3] + 52];
      emit('hjyfx-prints', crop(cv, DP, pR[0], pR[1], pR[2], pR[3], 3));
      info.push({ tag: 'prints', live: sp.live, pool: sp.pool });

      // —— ⑦ 坏东西精简：游戏进行中，掉的坏东西只有冰锥和炸弹两种造型 ——
      // 分数刻意压在 450 以下：不然 520 开奖仪式会跳出一整屏横幅，把要看的掉落物全挡住
      startGame();
      game.level = 4; game.score = 120; game.combo = 0;
      game.banner = null; game.spawnTimer = 999;   // 别让"第 N 关"横幅和新的掉落混进这张图
      game.items.length = 0;
      for (var k2 = 0; k2 < 900; k2++) spawnItem();
      // 只留坏东西，摆成整齐两排，画面里到底有哪几种一眼看得清
      var kept = [];
      for (var k3 = 0; k3 < game.items.length; k3++) {
        var itm = game.items[k3];
        if (itm.kind === 'bad' || itm.kind === 'bomb') kept.push(itm);
        if (kept.length >= 16) break;
      }
      game.items.length = 0;
      for (var k4 = 0; k4 < kept.length; k4++) {
        kept[k4].x = 120 + (k4 % 8) * 145;
        kept[k4].y = 250 + Math.floor(k4 / 8) * 130;
        kept[k4].rot = 0;
        game.items.push(kept[k4]);
      }
      pump(3);
      emit('hjyfx-bad', crop(cv, DP, 0, 150, W, 330, 1.4));
      info.push({ tag: 'bad', kinds: (function () {
        var o = {};
        for (var z = 0; z < game.items.length; z++) {
          var q = game.items[z];
          var kk = q.kind === 'bomb' ? 'bomb' : String(q.type);
          o[kk] = (o[kk] || 0) + 1;
        }
        return o;
      })() });
      game.items.length = 0;
      game.state = 'menu';

      // —— ⑧ 全部落干：应与 idle 一致 ——
      pe('pointermove', 1260, 20); pe('pointerout', 1260, 20);
      g = 0;
      while (g++ < 1400) {
        pump(1);
        var q1 = NW(), q2 = SM(), q3 = TR(), q4 = SP();
        if (q1.on === 0 && q2.on === 0 && q2.txtLive === 0 &&
            q3.on === 0 && q3.gifts === 0 && q4.live === 0) break;
      }
      pump(30);
      var qe = NW();
      emit('hjyfx-back', crop(cv, DP, 0, 0, W, H, 1));
      info.push({ tag: 'back', resid: qe.resid, lit: qe.litCount, draws: qe.draws });
      emit('info', JSON.stringify({ W: W, H: H, box: box.map(Math.round), info: info }));
    } catch (e) {
      emit('err', 'probe:' + e.message + '@' + String(e.stack || '').split('\\n')[1]);
    }
  }
  if (document.body) run(); else document.addEventListener('DOMContentLoaded', run);
})();`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hjyfx-'));
const tmp = path.join(tmpDir, 's.html');
const src = fs.readFileSync(path.join(root, 'hjy.html'), 'utf8');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
let dom = '';
try {
  dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--user-data-dir=${path.join(tmpDir, 'prof')}`,
    '--window-size=1280,900', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 27, timeout: 240000 });
} catch (e) { console.log('!! chrome: ' + e.message.slice(0, 160)); }
fs.rmSync(tmpDir, { recursive: true, force: true });

const me = dom.match(/<pre id="shot-err"[^>]*>([\s\S]*?)<\/pre>/);
if (me) console.log('!! 探针报错: ' + me[1]);
const TAGS = ['hjyfx-idle', 'hjyfx-menu', 'hjyfx-wave-mid', 'hjyfx-wave-end', 'hjyfx-snowman',
              'hjyfx-tree', 'hjyfx-prints', 'hjyfx-bad', 'hjyfx-back'];
let ok = 0;
for (const t of TAGS) {
  const m = dom.match(new RegExp('<pre id="shot-' + t + '"[^>]*>([\\s\\S]*?)<\\/pre>'));
  if (!m || m[1].indexOf('data:image/png;base64,') !== 0) { console.log('!! ' + t + ' 没拿到图'); continue; }
  const buf = Buffer.from(m[1].slice(22), 'base64');
  fs.writeFileSync(path.join(shotsDir, t + '.png'), buf);
  console.log('  -> shots/' + t + '.png  ' + (buf.length / 1024).toFixed(0) + ' KB');
  ok++;
}
const mi = dom.match(/<pre id="shot-info"[^>]*>([\s\S]*?)<\/pre>/);
if (mi) console.log('\n' + JSON.stringify(JSON.parse(mi[1]), null, 1));
console.log('\n共 ' + ok + '/' + TAGS.length + ' 张');
