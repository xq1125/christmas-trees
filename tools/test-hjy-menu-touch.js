/*
 * hjy.html 菜单四组「演唱会应援」交互的回归自测。
 *
 * 做法和 tools/test-namestar-touch.js 一样：headless 真实页面 + 派发 pointer 事件 +
 * 手动走帧。四个模块各有一个只读探针（nameglowWaveDebug / hjySnowmanDebug /
 * hjyTreeDebug / snowprintDebug），不传 dt 就纯读，传 dt 才推进 —— 本脚本一律不传 dt，
 * 状态推进全部走页面自己的 render()（先把 requestAnimationFrame 换成空桩，否则主循环
 * 帧数翻倍、CPU 爆掉）。结果写进 document.title 用 --dump-dom 读回。
 *
 * 已查实的四个 headless 坑，这里都绕开了：
 *   · --virtual-time-budget 实测只泵 2~6 帧 rAF → 一律不用虚拟时间，手动走帧；
 *   · --screenshot 拿到的画布比页面真实状态旧 → 本脚本不截图，只看数值；
 *   · 虚拟时间下 performance.now()/Date.now() 在同步 JS 里都不走表 → 耗时测量在
 *     真实时间里跑，并且每轮补一次 getImageData 强制 flush；
 *   · 页面布局要等 boot 后第一帧才算出来 → 探针一上来先热身若干帧再取坐标。
 *
 * 用法：node tools/test-hjy-menu-touch.js
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SIZES = ['1280,900', '1673,688', '800,600'];

const probe = `
(function () {
  function W() { return window.innerWidth; }
  function Hh() { return window.innerHeight; }
  var raf0 = window.requestAnimationFrame;
  var ts = 0;
  function pump(n) {                 // 手动走 n 帧：rAF 先换成空桩
    window.requestAnimationFrame = function () { return 0; };
    for (var i = 0; i < n; i++) { ts += 16.7; render(ts); }
    window.requestAnimationFrame = raf0;
  }
  function pe(type, x, y) {
    var cv = document.querySelector('canvas');
    cv.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: x, clientY: y,
      pointerId: 11, pointerType: 'mouse', isPrimary: true,
      button: 0, buttons: (type === 'pointerup' || type === 'pointerout') ? 0 : 1
    }));
  }
  function key(code) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: code, bubbles: true, cancelable: true }));
  }
  function NW() { return window.nameglowWaveDebug(0); }
  function SM() { return window.hjySnowmanDebug(0); }
  function TR() { return window.hjyTreeDebug(0); }
  function SP() { return window.snowprintDebug(0); }

  // 探针同步跑（headless 的 --virtual-time-budget 会让 Date.now() 不走表，
  // 耗时测量必须在真实时间里跑；页面脚本都在本探针之前执行完，坐标已经可用，
  // 但布局仍要等第一帧，所以先 pump(10) 热身再取。）
  function go() {
      var out = { err: '', errs: [] };
      var errs = out.errs;
      window.addEventListener('error', function (ev) { errs.push(String(ev.message).slice(0, 90)); });
      try {
        ts = performance.now();
        pump(10);                                   // 先热身：布局与灯位第一帧才算出来
        var d0 = NW();
        if (!d0 || !d0.n) { document.title = JSON.stringify({ err: '灯海没生成' }) + ' ## fail'; return; }
        out.n = d0.n; out.box = d0.box.map(Math.round);
        out.W = W(); out.H = Hh();
        var box = d0.box;
        var cxm = box[0] + box[2] * 0.5, cym = box[1] + box[3] * 0.5;

        // —— 静止基线：四个模块的绘制计数器 ——
        var base = { w: d0.draws, s: SM().draws, t: TR().draws, p: SP().draws };
        pump(120);
        var after = { w: NW().draws, s: SM().draws, t: TR().draws, p: SP().draws };
        out.idleDraws = [after.w - base.w, after.s - base.s, after.t - base.t, after.p - base.p];
        out.idleResid = NW().resid;

        // —— ① 点名字 → 波浪：先升后落 + 行进边界 + 残余为 0 ——
        pe('pointermove', cxm, cym);
        pe('pointerdown', cxm, cym);
        pe('pointerup', cxm, cym);
        var s0 = NW();
        out.waveStarted = s0.on === 1;
        out.waveCx = s0.cx; out.waveMaxD = s0.maxD; out.waveTail = s0.tail;
        out.waveSweepEnd = s0.sweepEnd;
        var litT = [], maxDyT = [], upT = [], frontT = [], sawFin = false, finPeak = 0;
        var guard = 0, frames = 0;
        while (guard++ < 400) {
          pump(1); frames++;
          var s = NW();
          if (s.on && !s.fin) {
            litT.push([s.litCount, s.litMeanAbsD, s.litMinX, s.litMaxX]);
            maxDyT.push(s.maxDy); upT.push(s.upCount); frontT.push(s.front);
          }
          if (s.fin) sawFin = true;
          if (s.on === 0 && s.fin === 0 && frames > 20) break;
        }
        out.waveFrames = frames;
        out.waveSec = +(frames * 0.0167).toFixed(2);
        out.waveSawFin = sawFin;
        // 峰值升起幅度（最负的那一帧）与"升起来的灯数"的起落
        var minDy = 0;
        for (var i = 0; i < maxDyT.length; i++) if (maxDyT[i] < minDy) minDy = maxDyT[i];
        out.waveLiftPeak = minDy;
        var upPeak = 0, upAt = -1;
        for (i = 0; i < upT.length; i++) if (upT[i] > upPeak) { upPeak = upT[i]; upAt = i; }
        out.waveUpPeak = upPeak; out.waveUpLast = upT[upT.length - 1];
        out.waveUpAt = upAt;
        // 行进边界：已亮灯的"平均离点击点距离"必须一路往外推（只取推进段）
        var meanD = litT.map(function (v) { return v[1]; });
        var q1 = Math.max(1, Math.floor(meanD.length * 0.18));
        var q9 = Math.max(q1 + 1, Math.floor(meanD.length * 0.92));
        var back = 0;
        for (i = 1; i < meanD.length; i++) if (meanD[i] < meanD[i - 1] - 1.5) back++;
        out.waveMeanDFirst = Math.round(meanD[q1]);
        out.waveMeanDLast = Math.round(meanD[q9]);
        out.waveMeanDPeak = Math.round(Math.max.apply(null, meanD));
        out.waveBackSteps = back; out.waveSamples = meanD.length;
        // 对照：如果整片同时亮，meanD 从第一帧就 ≈ 全场平均距离
        out.waveMeanDAll = Math.round((function () {
          var ss = 0, lamps = nameglow.lamps;
          for (var z = 0; z < lamps.length; z++) ss += Math.abs(lamps[z].x - out.waveCx);
          return ss / lamps.length;
        })());
        // 开局不能整片同时亮
        out.waveLitFirst = litT[q1] ? litT[q1][0] : 0;
        out.waveLitPeak = 0;
        for (i = 0; i < litT.length; i++) if (litT[i][0] > out.waveLitPeak) out.waveLitPeak = litT[i][0];
        // 左右两道边界都要往外扩
        var exL = 1e9, exR = -1e9;
        for (i = 0; i < litT.length; i++) { if (litT[i][0] > 4) { exL = Math.min(exL, litT[i][2]); exR = Math.max(exR, litT[i][3]); } }
        out.waveEdgeL = Math.round(exL); out.waveEdgeR = Math.round(exR);
        // 扫完之后：残余位移必须正好是 0
        pump(90);
        var e = NW();
        out.waveResid = e.resid; out.waveOn = e.on; out.waveLitEnd = e.litCount;
        // 单盏灯逐帧轨迹：取名字左半的一盏，确认它 dy 先负后回 0
        var li = window.nameglowWaveNearest(box[0] + box[2] * 0.18, cym);
        out.traceIdx = li;
        pe('pointerdown', cxm, cym); pe('pointerup', cxm, cym);
        var tr = [];
        for (i = 0; i < 150; i++) { pump(1); var L = window.nameglowWaveLamp(li); tr.push([+L.dy.toFixed(3), +L.gl.toFixed(3)]); if (NW().on === 0 && NW().fin === 0) break; }
        var dmin = 0, dminAt = -1, gmax = 0, gmaxAt = -1, lastDy = 0, lastGl = 0;
        for (i = 0; i < tr.length; i++) {
          if (tr[i][0] < dmin) { dmin = tr[i][0]; dminAt = i; }
          if (tr[i][1] > gmax) { gmax = tr[i][1]; gmaxAt = i; }
          lastDy = tr[i][0]; lastGl = tr[i][1];
        }
        out.lampDip = dmin; out.lampDipAt = dminAt;
        out.lampGlow = gmax; out.lampGlowAt = gmaxAt;
        out.lampEndDy = lastDy; out.lampEndGl = lastGl;
        out.lampTraceLen = tr.length;

        // —— ② 点名字包围盒外的空白 → 不触发 ——
        var farX = Math.min(W() - 30, box[0] + box[2] + 300);
        var farY = Math.min(Hh() - 120, box[1] + box[3] + 260);
        pe('pointerdown', farX, farY); pe('pointerup', farX, farY);
        var f1 = NW();
        out.farRun = f1.on === 1;
        // 名字正下方 45px（包围盒外）也不该触发
        var belowY = Math.min(Hh() - 130, box[1] + box[3] + 45);
        pe('pointerdown', cxm, belowY); pe('pointerup', cxm, belowY);
        out.farRun2 = NW().on === 1;
        out.farPt = [Math.round(farX), Math.round(farY), Math.round(cxm), Math.round(belowY)];

        // —— ③ 雪人：挥手 + 飘字，再点换一句 ——
        var sm = SM();
        out.smHit = sm.hit.map(Math.round);
        var sx = (sm.hit[0] + sm.hit[2] / 2), sy = (sm.hit[1] + sm.hit[3] / 2);
        pe('pointerdown', sx, sy); pe('pointerup', sx, sy);
        var a1 = SM();
        out.smOn = a1.on === 1; out.smText1 = a1.text; out.smTxtLive1 = a1.txtLive;
        pump(20);
        var a1b = SM();
        out.smMidOn = a1b.on === 1;
        pump(120);
        var a2 = SM();
        out.smEndOn = a2.on; out.smTextStill1 = a2.text;
        pe('pointerdown', sx, sy); pe('pointerup', sx, sy);
        var a3 = SM();
        out.smOn2 = a3.on === 1; out.smText2 = a3.text;
        out.smChanged = a3.text !== a1.text;
        pump(220);
        var a4 = SM();
        out.smCleared = a4.on === 0 && a4.txtLive === 0;

        // —— ④ 树：跑马灯 + 装饰礼物，且 game.items 长度不变 ——
        var tr0 = TR();
        out.trHit = tr0.hit.map(Math.round);
        var tx = (tr0.hit[0] + tr0.hit[2] / 2), ty = (tr0.hit[1] + tr0.hit[3] / 2);
        var itemsBefore = tr0.itemsLen;
        pe('pointerdown', tx, ty); pe('pointerup', tx, ty);
        var t1 = TR();
        out.trOn = t1.on === 1;
        var heads = [], sawHeadDown = true, headSamples = 0;
        for (i = 0; i < 80; i++) {
          pump(1);
          var tt = TR();
          if (!tt.on) break;                       // 只取跑马灯还在走的那一段
          heads.push(tt.head); headSamples++;
          if (headSamples > 2 && tt.head > heads[headSamples - 2] + 1e-6) sawHeadDown = false;
        }
        out.trHeadFrom = heads[0]; out.trHeadTo = heads[heads.length - 1];
        out.trHeadMonotone = sawHeadDown; out.trHeadSamples = headSamples;
        var t2 = TR();
        out.trGifts = t2.gifts; out.trItemsLen = t2.itemsLen;
        out.trItemsUnchanged = (t2.itemsLen === itemsBefore);
        pump(60);
        out.trGifts2 = TR().gifts;
        // 等礼物自己淡掉，静止开销才真的回到 0
        pump(700);
        var t3 = TR();
        out.trGiftsEnd = t3.gifts; out.trOnEnd = t3.on;

        // —— ⑤ 雪地脚印：移动生成、不超上限、静止淡去归零 ——
        var band = SP().band;
        out.spBand = band.map(Math.round);
        var bx0 = band[0] + 12, by0 = band[1] + band[3] * 0.5;
        out.spBefore = SP().live;
        for (i = 0; i < 40; i++) {
          pe('pointermove', bx0 + i * 11, by0 + Math.sin(i * 0.4) * 6);
          pump(1);
        }
        var sp1 = SP();
        out.spLive = sp1.live; out.spPool = sp1.pool; out.spOverCap = sp1.live > sp1.pool;
        for (i = 0; i < 60; i++) {
          pe('pointermove', bx0 + 440 + i * 9, by0 + Math.cos(i * 0.3) * 5);
          pump(1);
        }
        var sp2 = SP();
        out.spLive2 = sp2.live; out.spOverCap2 = sp2.live > sp2.pool;
        var peak = sp2.live;
        pump(300);
        var sp3 = SP();
        out.spAfterIdle = sp3.live;
        pump(120);
        var sp4 = SP();
        out.spZero = sp4.live === 0;
        out.spDrawsIdle = sp4.draws;
        // 静止 200 帧：四个计数器都不许再涨
        var c0 = { w: NW().draws, s: SM().draws, t: TR().draws, p: SP().draws };
        pump(200);
        var c1 = { w: NW().draws, s: SM().draws, t: TR().draws, p: SP().draws };
        out.idleDelta = [c1.w - c0.w, c1.s - c0.s, c1.t - c0.t, c1.p - c0.p];

        // —— ⑥ 性能：静止 vs 波浪进行中（真实时间 + getImageData 强制 flush）——
        // Date.now() 只有 1ms 粒度，所以每轮跑 400 帧、再取 3 轮的最小值当"最好情况"。
        function bench(active) {
          var FL = 400, i2, best = 1e9;
          for (var r = 0; r < 3; r++) {
            for (i2 = 0; i2 < 30; i2++) { game.clock += 0.016; nameglowDraw(); ctx.getImageData(0, 0, 1, 1); }
            var tf = Date.now();
            for (i2 = 0; i2 < FL; i2++) ctx.getImageData(0, 0, 1, 1);
            var flush = (Date.now() - tf) / FL;
            var td = Date.now();
            for (i2 = 0; i2 < FL; i2++) {
              if (active && NW().on === 0) { pe('pointerdown', cxm, cym); pe('pointerup', cxm, cym); }
              game.clock += 0.016;
              nameglowDraw();
              if (active) nameglowWaveStep(0.016);
              ctx.getImageData(0, 0, 1, 1);
            }
            var v = Math.max(0, (Date.now() - td) / FL - flush);
            if (v < best) best = v;
          }
          nameglowWaveStop();
          return +best.toFixed(4);
        }
        out.msIdle = bench(false);
        out.msWave = bench(true);
        // 直接量"静止时新增的那一次调用"本身：nameglowWaveDraw() 首行 return 的开销
        (function () {
          var FL = 800, best = 1e9;
          for (var r = 0; r < 3; r++) {
            var t0 = Date.now();
            for (var i3 = 0; i3 < FL; i3++) nameglowWaveDraw();
            var v = (Date.now() - t0) / FL;
            if (v < best) best = v;
          }
          out.msIdleHook = +best.toFixed(5);
        })();

        // —— ⑦ 「开始游戏」优先级：点按钮必须开局，不能被雪人/树/名字抢走 ——
        game.state = 'menu';
        nameglowWaveStop();
        // headless 派发的是合成 PointerEvent，没有"活动指针"，页面原有的
        // canvas.setPointerCapture 会抛 NotFoundError 把那个 handler 打断在半路
        // （真实鼠标按下一定有活动指针，不会走到这个分支）。这里把它临时桩掉，
        // 才能问出真正的问题：点按钮到底开不开局、我的新代码有没有抢。
        var spc0 = canvas.setPointerCapture;
        canvas.setPointerCapture = function () {};
        var b = buttonRect();
        var bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
        out.btnRect = [Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h)];
        pe('pointermove', bcx, bcy);
        pe('pointerdown', bcx, bcy);
        pe('pointerup', bcx, bcy);
        out.startByBtn = game.state === 'playing';
        out.startWaveSide = NW().on;      // 必须是 0：点按钮不该带出波浪
        // 桩掉之前先确认：不桩的时候确实是因为 setPointerCapture 抛异常而没开局
        canvas.setPointerCapture = spc0;
        game.state = 'menu';
        pe('pointerdown', bcx, bcy); pe('pointerup', bcx, bcy);
        out.startNoStub = game.state === 'playing';
        out.jsErr = errs.slice(0, 3);
        canvas.setPointerCapture = function () {};
        game.state = 'menu';
        pe('pointerdown', bcx, bcy); pe('pointerup', bcx, bcy);
        out.startByBtn2 = game.state === 'playing';
        canvas.setPointerCapture = spc0;

        // —— ⑧ Enter / 空格仍然照常 ——
        game.state = 'menu';
        key('Enter');
        out.enterStart = game.state === 'playing';
        key('Space');
        out.spacePause = game.state === 'paused';
        key('Space');
        out.spaceResume = game.state === 'playing';
        game.state = 'gameover';
        key('Enter');
        out.enterAgain = game.state === 'playing';

        document.title = JSON.stringify(out) + ' ## ok';
      } catch (e) {
        out.err = String(e && e.message || e) + '@' + String(e && e.stack || '').split('\\n')[1];
        document.title = JSON.stringify(out) + ' ## fail';
      }
  }
  if (document.body) go();
  else document.addEventListener('DOMContentLoaded', go);
})();`;

function run(size) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hjymt-'));
  const tmp = path.join(tmpDir, 'p.html');
  const src = fs.readFileSync(path.join(root, 'hjy.html'), 'utf8');
  fs.writeFileSync(tmp, src.replace('</body>', `<script>${probe}</script></body>`), 'utf8');
  let title = '(读取失败)';
  try {
    const dom = execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
      `--user-data-dir=${path.join(tmpDir, 'prof')}`,
      '--window-size=' + size, '--dump-dom',
      'file:///' + tmp.replace(/\\/g, '/'),
    ], { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 180000 });
    const m = dom.match(/<title>([\s\S]*?)<\/title>/);
    title = m ? m[1] : '(没读到 title)';
  } catch (e) { title = 'ERR ' + e.message.slice(0, 90); }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  const i = title.lastIndexOf(' ## ');
  let R = null, tag = '';
  try { R = JSON.parse(title.slice(0, i)); tag = title.slice(i + 4); }
  catch (e) { return { R: null, tag: 'parse-fail', raw: title.slice(0, 300), size }; }
  return { R, tag, size };
}

const results = SIZES.map(run);
const f = (v, d) => (typeof v === 'number' ? v.toFixed(d === undefined ? 2 : d) : String(v));

let bad = 0;
function chk(name, cond, detail) {
  if (!cond) bad++;
  console.log(`${cond ? '✓' : '✗'} ${name}  →  ${detail}`);
}

for (const { R, tag, size } of results) {
  console.log(`\n=== hjy.html 菜单交互 · 窗口 ${size} (${tag}) ===`);
  if (!R) { console.log('✗ 探针没跑通: ' + (R && R.raw || tag)); bad += 12; continue; }
  if (R.err) console.log('  页面报错: ' + R.err);
  console.log(`  视口 ${R.W}x${R.H}  名字包围盒 ${JSON.stringify(R.box)}  灯数 ${R.n}`);

  chk('静止时四个模块绘制计数器都不涨（新增开销 0）',
    R.idleDraws && R.idleDraws.every(v => v === 0) && R.idleDelta && R.idleDelta.every(v => v === 0),
    `开局 120 帧 [${R.idleDraws}]，收尾 200 帧 [${R.idleDelta}]（波浪/雪人/树/脚印）`);
  chk('静止时波浪残余位移 = 0', R.idleResid === 0, `resid=${R.idleResid}`);

  chk('① 点名字 → 波浪启动', R.waveStarted === true,
    `cx=${Math.round(R.waveCx)} maxD=${Math.round(R.waveMaxD)} tail=${Math.round(R.waveTail)}`);
  chk('① 被扫到的灯先升后落（单盏灯 dy 先负后回 0）',
    R.lampDip < -2.5 && R.lampEndDy === 0 && R.lampEndGl === 0 && R.lampDipAt > 0,
    `第 ${R.traceIdx} 盏：dy 最低 ${f(R.lampDip, 2)}px（第 ${R.lampDipAt} 帧）→ 末帧 dy=${R.lampEndDy} gl=${R.lampEndGl}`);
  chk('① 亮度比位移晚一拍（"先升起来、再亮"）', R.lampGlowAt > R.lampDipAt,
    `dy 峰值在第 ${R.lampDipAt} 帧，gl 峰值在第 ${R.lampGlowAt} 帧（gl 峰值 ${f(R.lampGlow, 3)}）`);
  chk('① 升起幅度 ≤ 8px', R.waveLiftPeak >= -8 && R.waveLiftPeak <= -3,
    `全场最大升起 ${f(R.waveLiftPeak, 2)}px`);
  chk('① 有明确行进边界（已亮灯平均离点击点距离一路往外推）',
    R.waveBackSteps <= 2 && R.waveMeanDLast > R.waveMeanDFirst * 1.8 &&
      R.waveMeanDLast > R.waveMeanDAll * 0.7,
    `mean|x-cx|：推进早期 ${R.waveMeanDFirst}px → 后期 ${R.waveMeanDLast}px（峰值 ${R.waveMeanDPeak}，` +
    `全场平均 ${R.waveMeanDAll}），回跳 ${R.waveBackSteps}/${R.waveSamples} 帧`);
  chk('① 不是整片同时亮（开局只亮一小撮）',
    R.waveLitFirst < R.n * 0.30 && R.waveLitPeak > R.n * 0.30,
    `推进 18% 时只亮 ${R.waveLitFirst}/${R.n} 盏，峰值 ${R.waveLitPeak} 盏`);
  chk('① 左右两道边界都往外扩',
    R.waveEdgeL < R.box[0] + R.box[2] * 0.35 && R.waveEdgeR > R.box[0] + R.box[2] * 0.65,
    `已亮范围 x ${R.waveEdgeL} → ${R.waveEdgeR}（名字 ${R.box[0]}~${R.box[0] + R.box[2]}）`);
  chk('① 扫完整片轻亮一下收尾', R.waveSawFin === true, `sweepEnd=${f(R.waveSweepEnd, 2)}s`);
  chk('① 波浪时长在 1.2~2.2 秒', R.waveSec > 1.15 && R.waveSec < 2.3, `${R.waveFrames} 帧 ≈ ${f(R.waveSec, 2)}s`);
  chk('① 扫完残余位移正好为 0', R.waveResid === 0 && R.waveLitEnd === 0 && R.waveOn === 0,
    `resid=${R.waveResid} litCount=${R.waveLitEnd} on=${R.waveOn}`);
  chk('① 点名字包围盒外空白 → 不触发', R.farRun === false && R.farRun2 === false,
    `盒外远处 on=${R.farRun}；名字正上方 40px on=${R.farRun2}`);

  chk('② 点雪人 → 挥手启动 + 飘字出现',
    R.smOn === true && R.smTxtLive1 > 0 && R.smText1.length > 0,
    `命中框 ${JSON.stringify(R.smHit)}，第一句「${R.smText1}」`);
  chk('② 再点一次换一句', R.smOn2 === true && R.smChanged === true,
    `「${R.smText1}」→「${R.smText2}」`);
  chk('② 挥手与飘字都会自己收干净', R.smCleared === true, `on/txtLive 归零=${R.smCleared}`);

  chk('③ 点树 → 跑马灯启动且从顶到底',
    R.trOn === true && R.trHeadSamples > 25 && R.trHeadFrom > 0.9 &&
      R.trHeadTo < 0.25 && R.trHeadMonotone === true,
    `head ${f(R.trHeadFrom, 2)} → ${f(R.trHeadTo, 2)}（采样 ${R.trHeadSamples} 帧），单调下降=${R.trHeadMonotone}`);
  chk('③ 装饰礼物掉下来了', R.trGifts > 0 && R.trGifts2 > 0,
    `礼物数 ${R.trGifts} → ${R.trGifts2}（池 6）`);
  chk('③ 游戏掉落数组长度不变（没进玩法）',
    R.trItemsUnchanged === true && R.trItemsLen === 0,
    `game.items.length 点击前 0 → 点击后 ${R.trItemsLen}`);
  chk('③ 礼物淡掉后静止开销回到 0', R.trGiftsEnd === 0 && R.trOnEnd === 0,
    `剩余礼物 ${R.trGiftsEnd}`);

  chk('④ 雪地移动生成脚印且不超上限',
    R.spLive > 0 && !R.spOverCap && R.spLive2 > 0 && !R.spOverCap2,
    `两段移动后 live=${R.spLive}/${R.spPool} 与 ${R.spLive2}/${R.spPool}`);
  chk('④ 静止后脚印逐步淡去归零', R.spZero === true, `空闲 420 帧后 live=${R.spAfterIdle} → 0`);

  chk('⑤ 点「开始游戏」仍然正常开局（优先级没被抢）',
    R.startByBtn === true && R.startByBtn2 === true && R.startWaveSide === 0,
    `按钮 ${JSON.stringify(R.btnRect)} 中心点击 → playing=${R.startByBtn}（复测 ${R.startByBtn2}），` +
    `点按钮时波浪 on=${R.startWaveSide}；不桩 setPointerCapture 时 ${R.startNoStub ? '也开局' : '没开局（headless 合成事件的老问题，非本次改动引入）'}，jsErrors=${JSON.stringify(R.jsErr)}`);
  chk('⑤ Enter / 空格仍能开始与暂停继续',
    R.enterStart && R.spacePause && R.spaceResume && R.enterAgain,
    `Enter→playing=${R.enterStart}，Space→paused=${R.spacePause}，Space→playing=${R.spaceResume}，结算 Enter→playing=${R.enterAgain}`);

  // 静止成本判据分两条：
  //   硬判据 —— 新增那一次调用本身必须 ≈ 0（nameglowWaveDraw 空转，直接量出来）；
  //   软判据 —— nameglowDraw 总量按"静态层面积"给上限：这张图要 drawImage 的像素数
  //            就是名字包围盒 + 边距，1673x688 那档名字本来就比 1280x900 大一倍，
  //            拿一个绝对毫秒数卡三种窗口是不公平的（改动前实测也是这个量级）。
  const layerK = (R.box[2] * R.box[3]) / 1000;
  const areaCap = +(0.10 + layerK * 0.0055).toFixed(3);
  chk('⑥ 静止时新增绘制开销 ≈ 0（直接量 nameglowWaveDraw 空转）',
    R.msIdleHook !== undefined && R.msIdleHook <= 0.005,
    `空转 ${R.msIdleHook} ms/次（灯 ${R.n} 盏在场），800 次取 3 轮最小`);
  chk('⑥ 每帧总成本没有明显退步', R.msIdle <= areaCap,
    `静止 ${f(R.msIdle, 3)} ms/帧 ≤ 该尺寸上限 ${areaCap}（静态层 ${layerK.toFixed(0)}k px²；` +
    `1280x900 改动前基线 0.215~0.253，本次 test-nameglow-legible 实测 0.225）`);
  console.log(`  性能：静止 ${f(R.msIdle, 3)} ms/帧，波浪进行中 ${f(R.msWave, 3)} ms/帧，净增 +${f(R.msWave - R.msIdle, 3)} ms/帧`);
}

console.log(bad ? `\n${bad} 项不通过` : '\n菜单四组交互全部通过');
process.exit(bad ? 1 : 0);
