/*
 * hjy.html 夜空 nameglow「韩佳韵」灯海的可读性客观指标。
 *
 * 为什么要这个测试：上一轮把"像星星"误解成"整体很暗、密度很低"，
 * 灯数 2015→1314、亮度均值掉到 0.463，肉眼结果就是"看不懂是啥字了"。
 * 光靠看截图判断不了退化，所以这里从**渲染出来的画布上量**：
 *
 *   1) 用和 nameglow 完全相同的字体采样，独立算出「韩佳韵」的墨迹掩码
 *      （本测试自己的阈值：cov > 0.30 算笔画内，cov ≤ 0.13 且离任何笔画格
 *        ≥ 2 格算笔画外／暗区内），不读 nameglow 的 mark；
 *   2) 读渲染截图对应区域的像素，算笔画内平均亮度 inMean、笔画外平均亮度
 *      outMean、对比度 contrast = (inMean - outMean) / outMean；
 *   3) 算墨迹格子的点亮率：
 *        lampCover —— 几何口径：格子里（0.85 格半径内）真的落了灯的比例；
 *        litRate   —— 像素口径：格子的屏幕面积确实比周围亮的比例（更硬）；
 *   4) 反钻石画：把笔画内灯位按屏幕格距做空间自相关（点阵锁定度
 *      align = |mean(e^{2πi·x/sp})| 取横/纵较大者）。落在网格上 → 1.0，
 *      抖动撒点 → 远小于 1。同时给出"把灯位吸附回格点"的正对照 alignSnap，
 *      证明这个指标真的能分辨两种极端。
 *
 * 另外顺带守住几条硬伤：四个界面状态都要有灯、超宽窗口（1673x688）不能 0 盏、
 * 每帧 drawImage 成本不能明显退步。
 *
 * 用法：
 *   node tools/test-nameglow-legible.js                 # 量 hjy.html
 *   node tools/test-nameglow-legible.js --file a.html --label 改动前
 * 探针结果写进隐藏 <pre>，用 --dump-dom 读回（--screenshot 拿到的画布比页面
 * 真实状态旧，这里一律走 DOM 回读）。
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const argv = process.argv.slice(2);
function opt(name, dflt) {
  const i = argv.indexOf(name);
  return (i >= 0 && argv[i + 1] !== undefined) ? argv[i + 1] : dflt;
}
const target = path.resolve(opt('--file', path.join(root, 'hjy.html')));
const label = opt('--label', path.basename(target));

// 判据阈值（改错的两个方向都要能抓住）
// 标定过的两个端点：
//   失败版（dens 0.70 / bLo 0.06 / bPow 2.7）→ contrast 0.335  litRate 0.301
//     inMean 34.8  n 1314  align 0.069
//   钻石画端（把灯位吸附回格心）           → align 1.000（本测试每次现场算正对照）
//   ±0.72 格抖动撒点的理论值               → align ≈ 0.22（|sin(2πj)/(2πj)|，j=0.72）
// 所以 align 的上限取 0.35：离抖动版的 0.25 有余量，离网格的 1.00 很远，
// 一旦抖动缩回半格以内（jit ≤ 0.25 → align ≥ 0.55）立刻报警。
const LIMITS = {
  contrast: 0.55,     // 笔画必须明显比周围亮
  inMean: 55,         // 笔画不能整体太暗（0~255；失败版实测 34.8）
  litRate: 0.80,      // 墨迹格子的点亮率（像素口径）
  lampCover: 0.80,    // 墨迹格子的落灯率（几何口径）
  align: 0.35,        // 行列对齐度上限：再高就是往钻石画退
  msPerFrame: 0.35,   // 每帧成本上限（灯变多了，允许比 0.213 松一些）
  minLamps: 1500      // 灯数下限：太少字一定散
};

const PROBE = `
(function () {
  var INK_T = 0.30;     // 本测试自己的墨迹阈值（笔画内）
  var OUT_T = 0.13;     // 笔画外阈值
  var PHASES = 3;       // 取 3 个呼吸相位平均，去掉相位带来的抖动

  function emit(obj) {
    var pre = document.getElementById('ngProbe');
    if (!pre) {
      pre = document.createElement('pre');
      pre.id = 'ngProbe';
      pre.style.cssText = 'position:fixed;left:-99999px;top:0';
      document.body.appendChild(pre);
    }
    pre.textContent = JSON.stringify(obj);
  }

  function measure(NG, smp, k, sp, img, ix0, iy0, iw, ih, dpr) {
    var cov = smp.cov, gw = smp.gw, gh = smp.gh, cell = smp.cell;
    function covAt(gx, gy) {
      return (gx >= 0 && gy >= 0 && gx < gw && gy < gh) ? cov[gy * gw + gx] : 0;
    }
    // 屏幕坐标 <- 离屏格心
    function sxOf(gx) { return NG.x0 + ((gx + 0.5) * cell - smp.minX) * k; }
    function syOf(gy) { return NG.y0 + ((gy + 0.5) * cell - smp.minY) * k; }
    // 屏幕坐标 -> 离屏格号
    function gxOf(x) { return Math.floor(((x - NG.x0) / k + smp.minX) / cell); }
    function gyOf(y) { return Math.floor(((y - NG.y0) / k + smp.minY) / cell); }
    function lumAt(x, y) {
      var px = Math.floor(x * dpr) - ix0, py = Math.floor(y * dpr) - iy0;
      if (px < 0 || py < 0 || px >= iw || py >= ih) return -1;
      return img[py * iw + px];
    }

    var res = { inkCells: 0, litCells: 0, coverCells: 0, inSum: 0, inN: 0,
                outSum: 0, outN: 0, cellIn: [], cellOut: [] };

    // ---- 1) 笔画内 / 笔画外采样（步长 sp/2，覆盖整片暗区）----
    var step = sp * 0.5;
    var xA = NG.x0 - NG.w * 0.12, xB = NG.x0 + NG.w * 1.12;
    var yA = NG.y0 - NG.h * 0.30, yB = NG.y0 + NG.h * 1.30;
    for (var yy = yA; yy < yB; yy += step) {
      var gyc = gyOf(yy);
      for (var xx = xA; xx < xB; xx += step) {
        var gxc = gxOf(xx);
        var own = covAt(gxc, gyc);
        var L = lumAt(xx, yy);
        if (L < 0) continue;
        if (own > INK_T) {
          res.inSum += L; res.inN++;
        } else if (own <= OUT_T) {
          // 离任何笔画格（cov>INK_T）至少 2 格才算"笔画外的暗区"
          var near = 0;
          for (var dy = -2; dy <= 2 && !near; dy++) {
            for (var dx = -2; dx <= 2; dx++) {
              if (covAt(gxc + dx, gyc + dy) > INK_T) { near = 1; break; }
            }
          }
          if (!near) { res.outSum += L; res.outN++; }
        }
      }
    }

    // ---- 2) 墨迹格子的落灯率 / 点亮率 ----
    var lamps = NG.lamps, n = lamps.length;
    var bs = sp * 1.6, buckets = {};
    for (var i = 0; i < n; i++) {
      var bx = Math.floor(lamps[i].x / bs), by = Math.floor(lamps[i].y / bs);
      var key = bx + ',' + by;
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(i);
    }
    var coverR2 = (sp * 0.85) * (sp * 0.85);
    for (var gy = 0; gy < gh; gy++) {
      for (var gx = 0; gx < gw; gx++) {
        if (covAt(gx, gy) <= INK_T) continue;
        res.inkCells++;
        var cx = sxOf(gx), cy = syOf(gy);
        var cbx = Math.floor(cx / bs), cby = Math.floor(cy / bs);
        var found = 0;
        for (var qy = -1; qy <= 1 && !found; qy++) {
          for (var qx = -1; qx <= 1; qx++) {
            var arr = buckets[(cbx + qx) + ',' + (cby + qy)];
            if (!arr) continue;
            for (var a = 0; a < arr.length; a++) {
              var p = lamps[arr[a]], ddx = p.x - cx, ddy = p.y - cy;
              if (ddx * ddx + ddy * ddy <= coverR2) { found = 1; break; }
            }
            if (found) break;
          }
        }
        if (found) res.coverCells++;
        // 像素口径：这个格子的屏幕面积里，中位偏上的亮度是否真的高于周围
        var s = 0, c = 0;
        for (var oy = -0.5; oy <= 0.5; oy += 0.25) {
          for (var ox = -0.5; ox <= 0.5; ox += 0.25) {
            var L2 = lumAt(cx + ox * sp, cy + oy * sp);
            if (L2 >= 0) { s += L2; c++; }
          }
        }
        if (c) res.cellIn.push(s / c);
      }
    }
    return res;
  }

  function run() {
    var out = { ok: 0 };
    try {
      var cfg = nameglowCFG, NG = nameglow;
      out.state = game.state;
      out.cfg = { dens: cfg.dens, bLo: cfg.bLo, bPow: cfg.bPow, jit: cfg.jit,
                  weak: cfg.weak, ratio: cfg.ratio, mdK: cfg.mdK, tries: cfg.tries,
                  stableFrac: cfg.stableFrac, maxLamp: cfg.maxLamp };
      if (!NG.lamps || !NG.lamps.length || !(NG.w > 0)) { out.err = 'no-lamps'; emit(out); return; }

      // 复算 nameglowBuild 用的采样网格与屏幕格距（完全同一套公式）
      var smp0 = nameglowSampleCached(cfg.fs, cfg.cell0);
      var k0 = NG.w / smp0.inkW;
      var spWant = clamp(NG.w * cfg.spK, cfg.spMin, cfg.spMax);
      var cell = clamp(Math.round(spWant / k0), cfg.cellMin, cfg.cellMax);
      var smp = nameglowSampleCached(cfg.fs, cell);
      var k = NG.w / smp.inkW, sp = cell * k;
      out.rect = { x: Math.round(NG.x0), y: Math.round(NG.y0), w: Math.round(NG.w), h: Math.round(NG.h) };
      out.cell = smp.cell; out.sp = +sp.toFixed(3); out.layerBox = nameglowLayerBox;
      out.n = NG.n;

      // 灯位统计（笔画内）
      var lamps = NG.lamps, hero = 0, stable = 0, litSum = 0, litMin = 9, litMax = -9;
      var bSum = 0, bMin = 9, bMax = -9;
      for (var i = 0; i < lamps.length; i++) {
        var p = lamps[i];
        if (p.hero) hero++;
        if (p.g < 0) stable++;
        litSum += p.lit; if (p.lit < litMin) litMin = p.lit; if (p.lit > litMax) litMax = p.lit;
        bSum += p.b; if (p.b < bMin) bMin = p.b; if (p.b > bMax) bMax = p.b;
      }
      out.hero = hero; out.stable = stable;
      out.litMean = +(litSum / lamps.length).toFixed(4);
      out.litMin = +litMin.toFixed(4); out.litMax = +litMax.toFixed(4);
      out.bMean = +(bSum / lamps.length).toFixed(4);
      out.bMin = +bMin.toFixed(4); out.bMax = +bMax.toFixed(4);

      // ---- 行列对齐度：笔画内灯位对屏幕格距的空间自相关 ----
      function alignOf(pts) {
        if (pts.length < 40) return 0;
        var sx = 0, sy = 0, cx = 0, cy = 0;
        for (var i = 0; i < pts.length; i++) {
          sx += Math.cos(6.283185307 * pts[i][0] / sp); sy += Math.sin(6.283185307 * pts[i][0] / sp);
          cx += Math.cos(6.283185307 * pts[i][1] / sp); cy += Math.sin(6.283185307 * pts[i][1] / sp);
        }
        var rx = Math.sqrt(sx * sx + sy * sy) / pts.length;
        var ry = Math.sqrt(cx * cx + cy * cy) / pts.length;
        return Math.max(rx, ry);
      }
      var inInk = [], snapped = [];
      var gwx = smp.gw, gwy = smp.gh;
      for (i = 0; i < lamps.length; i++) {
        var q = lamps[i];
        // 由屏幕坐标反推离屏坐标，再判它落在哪个格
        var ox = (q.x - NG.x0) / k + smp.minX, oy = (q.y - NG.y0) / k + smp.minY;
        var cgx = Math.floor(ox / smp.cell), cgy = Math.floor(oy / smp.cell);
        if (cgx < 0 || cgy < 0 || cgx >= gwx || cgy >= gwy) continue;
        if (smp.cov[cgy * gwx + cgx] <= 0.30) continue;
        inInk.push([q.x, q.y]);
        // 正对照：把这盏灯吸附回它所属的格心（= 钻石画版本的摆法）
        snapped.push([NG.x0 + ((Math.floor(ox / smp.cell) + 0.5) * smp.cell - smp.minX) * k,
                      NG.y0 + ((Math.floor(oy / smp.cell) + 0.5) * smp.cell - smp.minY) * k]);
      }
      out.align = +alignOf(inInk).toFixed(4);
      out.alignSnap = +alignOf(snapped).toFixed(4);
      out.nInk = inInk.length;

      // ---- 渲染一帧并读像素（3 个呼吸相位平均）----
      var acc = null, iw = 0, ih = 0;
      var px0 = Math.max(0, Math.floor((NG.x0 - NG.w * 0.14) * DPR));
      var py0 = Math.max(0, Math.floor((NG.y0 - NG.h * 0.34) * DPR));
      var px1 = Math.min(canvas.width, Math.ceil((NG.x0 + NG.w * 1.14) * DPR));
      var py1 = Math.min(canvas.height, Math.ceil((NG.y0 + NG.h * 1.34) * DPR));
      iw = px1 - px0; ih = py1 - py0;
      if (!(iw > 8 && ih > 8)) { out.err = 'region-empty'; emit(out); return; }
      var gRender = render;
      // 手动补帧时把 rAF 暂时换成空桩：否则每次手动 render 都会多排一个回调，
      // 页面主循环从 1 帧/帧变成 N 帧/帧，headless 里 CPU 直接爆掉。
      var realRaf = window.requestAnimationFrame;
      window.requestAnimationFrame = function () { return 0; };
      for (var f = 0; f < PHASES; f++) {
        game.clock = 0.31 + f * 1.9;
        gRender(performance.now());
        var im = ctx.getImageData(px0, py0, iw, ih);
        if (!im || !im.data || im.data.length < iw * ih * 4) { out.err = 'imagedata-stub'; break; }
        if (!acc) acc = new Float64Array(im.data.length / 4);
        for (var q2 = 0, dq = im.data.length; q2 < dq; q2 += 4) {
          acc[q2 >> 2] += 0.299 * im.data[q2] + 0.587 * im.data[q2 + 1] + 0.114 * im.data[q2 + 2];
        }
      }
      window.requestAnimationFrame = realRaf;
      if (acc) {
        for (var q3 = 0; q3 < acc.length; q3++) acc[q3] /= PHASES;
        var m = measure(NG, smp, k, sp, acc, px0, py0, iw, ih, DPR);
        out.inkCells = m.inkCells;
        out.lampCover = m.inkCells ? +(m.coverCells / m.inkCells).toFixed(4) : 0;
        out.inMean = m.inN ? +(m.inSum / m.inN).toFixed(3) : 0;
        out.outMean = m.outN ? +(m.outSum / m.outN).toFixed(3) : 0;
        out.contrast = out.outMean > 0.5 ? +((out.inMean - out.outMean) / out.outMean).toFixed(4) : 0;
        out.inSamples = m.inN; out.outSamples = m.outN;
        // 像素口径点亮率：以 outMean 为基准，逐格判断是否真亮了
        var thr = Math.max(out.outMean * 1.45, out.outMean + 5);
        var lit = 0;
        for (i = 0; i < m.cellIn.length; i++) if (m.cellIn[i] >= thr) lit++;
        out.litRate = m.cellIn.length ? +(lit / m.cellIn.length).toFixed(4) : 0;
        out.cellThr = +thr.toFixed(2);
      }

      // ---- 每帧成本 ----
      // canvas2d 的 drawImage 只是往显示列表里录命令，不同步光栅化，直接掐表会量到
      // 0.00x ms。所以每轮都补一次 getImageData 强制 flush，再用"画+flush"减去
      // "只 flush"的固定开销，得到 nameglowDraw 的真实增量成本。
      // headless + --virtual-time-budget 下时钟不走表，本测试一律不开虚拟时间、
      // 在脚本末尾同步跑探针（见文件底部）。
      var c0 = Date.now(), cs = 0;
      for (var z = 0; z < 6e6; z++) cs += Math.sqrt(z);
      out.clockBusyMs = Date.now() - c0; out.clockSink = cs.toFixed(0);
      var FL = 200;
      for (i = 0; i < 20; i++) { game.clock += 0.016; nameglowDraw(); ctx.getImageData(0, 0, 1, 1); }
      var tf0 = Date.now();
      for (i = 0; i < FL; i++) ctx.getImageData(0, 0, 1, 1);
      var flushMs = (Date.now() - tf0) / FL;
      var td0 = Date.now();
      for (i = 0; i < FL; i++) { game.clock += 0.016; nameglowDraw(); ctx.getImageData(0, 0, 1, 1); }
      var drawMs = (Date.now() - td0) / FL;
      out.msPerFrame = Math.max(0, +(drawMs - flushMs).toFixed(4));
      out.flushMs = +flushMs.toFixed(4); out.drawFlushMs = +drawMs.toFixed(4);
      // 整帧成本（含场景 + 灯海），用来对照 16.7ms 预算
      var realRaf2 = window.requestAnimationFrame;
      window.requestAnimationFrame = function () { return 0; };
      for (i = 0; i < 10; i++) { game.clock += 0.016; gRender(performance.now()); ctx.getImageData(0, 0, 1, 1); }
      var tr0 = Date.now();
      for (i = 0; i < 60; i++) { game.clock += 0.016; gRender(performance.now()); ctx.getImageData(0, 0, 1, 1); }
      out.msFullFrame = +(((Date.now() - tr0) / 60) - flushMs).toFixed(3);
      window.requestAnimationFrame = realRaf2;
      var tb = Date.now(), tbp = performance.now();
      nameglowForget(); nameglowBuild(game.state);
      out.bakeMs = +Math.max(Date.now() - tb, performance.now() - tbp).toFixed(1);

      // ---- 四个界面状态都要有灯 ----
      var states = ['menu', 'playing', 'paused', 'gameover'], st = {};
      for (i = 0; i < states.length; i++) {
        nameglowBuild(states[i]);
        st[states[i]] = { n: nameglow.n, layer: !!nameglowLayer,
                          x: Math.round(nameglow.x0), y: Math.round(nameglow.y0),
                          w: Math.round(nameglow.w) };
      }
      out.states = st;
      nameglowBuild(game.state);
      out.ok = 1;
    } catch (e) {
      out.err = String((e && e.message) || e);
    }
    emit(out);
  }

  window.addEventListener('error', function (e) {
    emit({ ok: 0, err: 'onerror: ' + e.message + ' @line ' + e.lineno });
  });
  // 探针在脚本末尾同步跑：headless 的 --virtual-time-budget 会让 performance.now()
  // 和 Date.now() 在同步代码里都不走表，只有"不开虚拟时间 + 不等 load"才量得到真耗时。
  if (document.body) run();
  else document.addEventListener('DOMContentLoaded', run);
})();
`;

function dumpProbe(file, size, tag) {
  const dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-sandbox',
    `--user-data-dir=${path.join(tmpDir, 'prof-' + tag)}`,
    '--dump-dom',
    '--window-size=' + size,
    'file:///' + file.replace(/\\/g, '/')
  ], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 120000 });
  const m = dom.match(/<pre id="ngProbe"[^>]*>([\s\S]*?)<\/pre>/);
  if (!m) return null;
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}

if (!fs.existsSync(chrome)) { console.error('找不到 Chrome: ' + chrome); process.exit(2); }
const src = fs.readFileSync(target, 'utf8');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngleg-'));
const tmp = path.join(tmpDir, 'p.html');
fs.writeFileSync(tmp, src.replace('</body>', `<script>${PROBE}</script></body>`), 'utf8');

const main = dumpProbe(tmp, '1280,900', 'main');
const wide = dumpProbe(tmp, '1673,688', 'wide');
fs.rmSync(tmpDir, { recursive: true, force: true });

const fails = [];
function chk(cond, msg) { if (!cond) fails.push(msg); }

console.log('=== nameglow 可读性指标 · ' + label + ' ===');
if (!main || !main.ok) {
  console.log('探针没有拿到数据：' + (main ? main.err : 'dump-dom 里找不到 ngProbe'));
  process.exit(1);
}
const f = (v, d) => (typeof v === 'number' ? v.toFixed(d === undefined ? 2 : d) : String(v));
console.log('窗口 1280x900  状态 ' + main.state + '  矩形 ' + JSON.stringify(main.rect) +
  '  格距 sp=' + f(main.sp, 2) + '  cell=' + main.cell);
console.log('  灯数 n=' + main.n + '（笔画内 ' + main.nInk + '）  主角星 ' + main.hero +
  '  稳定背景星 ' + main.stable);
console.log('  配置 dens=' + main.cfg.dens + ' bLo=' + main.cfg.bLo + ' bPow=' + main.cfg.bPow +
  ' jit=' + main.cfg.jit + ' mdK=' + main.cfg.mdK + ' tries=' + main.cfg.tries +
  ' weak=' + main.cfg.weak + ' stableFrac=' + main.cfg.stableFrac);
console.log('  亮度 b: mean=' + f(main.bMean, 3) + ' min=' + f(main.bMin, 3) + ' max=' + f(main.bMax, 3) +
  '   lit: mean=' + f(main.litMean, 3) + ' min=' + f(main.litMin, 3) + ' max=' + f(main.litMax, 3));
console.log('  笔画内 inMean=' + f(main.inMean, 2) + '  笔画外 outMean=' + f(main.outMean, 2) +
  '  contrast=' + f(main.contrast, 3) + '   (样本 ' + main.inSamples + ' / ' + main.outSamples +
  '，阈值 ' + main.cellThr + ')');
console.log('  点亮率 litRate=' + f(main.litRate, 3) + '  落灯率 lampCover=' + f(main.lampCover, 3) +
  '  墨迹格 ' + main.inkCells);
console.log('  行列对齐 align=' + f(main.align, 3) + '  正对照(吸附回格点) alignSnap=' + f(main.alignSnap, 3));
console.log('  每帧 nameglowDraw 增量=' + f(main.msPerFrame, 3) + ' ms/帧  整帧=' + f(main.msFullFrame, 2) +
  ' ms  烘一层 ' + main.bakeMs + ' ms  (画+flush ' + f(main.drawFlushMs, 3) + ' − 只flush ' + f(main.flushMs, 3) +
  '，忙等标定 ' + main.clockBusyMs + ' ms)');

chk(main.contrast >= LIMITS.contrast,
  'contrast ' + f(main.contrast, 3) + ' < ' + LIMITS.contrast + '（笔画和周围分不开）');
chk(main.inMean >= LIMITS.inMean,
  'inMean ' + f(main.inMean, 1) + ' < ' + LIMITS.inMean + '（笔画整体太暗）');
chk(main.litRate >= LIMITS.litRate,
  'litRate ' + f(main.litRate, 3) + ' < ' + LIMITS.litRate + '（墨迹格子没点亮，字连不上）');
chk(main.lampCover >= LIMITS.lampCover,
  'lampCover ' + f(main.lampCover, 3) + ' < ' + LIMITS.lampCover + '（笔画里本来就缺灯）');
chk(main.align < LIMITS.align,
  'align ' + f(main.align, 3) + ' >= ' + LIMITS.align + '（行列对齐回升，往钻石画退了）');
chk(main.n >= LIMITS.minLamps, '灯数 ' + main.n + ' < ' + LIMITS.minLamps);
chk(main.msPerFrame <= LIMITS.msPerFrame,
  '每帧 ' + f(main.msPerFrame, 3) + ' ms > ' + LIMITS.msPerFrame + ' ms');
chk(main.hero >= 13 && main.hero <= 20, '主角星数量 ' + main.hero + ' 不在 13~20');
for (const s of ['menu', 'playing', 'paused', 'gameover']) {
  const v = main.states && main.states[s];
  chk(v && v.n > 60 && v.layer, '状态 ' + s + ' 没有灯海（' + JSON.stringify(v) + '）');
}
chk(wide && wide.n > 0, '超宽窗口 1673x688 灯数 0（硬伤回归）');
if (wide) {
  console.log('窗口 1673x688  灯数 n=' + wide.n + '  矩形 ' + JSON.stringify(wide.rect) +
    '  contrast=' + f(wide.contrast, 3) + '  litRate=' + f(wide.litRate, 3) +
    '  align=' + f(wide.align, 3));
}

console.log('\n结果: ' + (fails.length === 0 ? '可读性指标全部通过' : fails.length + ' 项不达标'));
fails.forEach((x) => console.log('   - ' + x));
process.exit(fails.length === 0 ? 0 : 1);
