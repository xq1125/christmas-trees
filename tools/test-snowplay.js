/*
 * 实测 gyff 前景冰地的「一片片雪 / 推开露冰 / 砸冰 / 自愈」（snowplay + snowname 新模型）
 *
 * 覆盖的判据（对应任务里第 9 条）：
 *   0) 静止：dirty=false 且 idleExtraDraws=0；初始雪片覆盖率落在 65%~80%
 *   1) 名字可读性：在**完全露出的冰面层**上量对比度 / 点亮率 / 行列对齐度，
 *      另外量"初始状态下名字被雪盖住多少"，两头都要成立
 *   2) 划过雪带 → 该处雪被推开、露冰面积显著增加
 *   3) 在已露出的冰上快点 → 裂纹数 > 0、碎冰数 > 0
 *   4) 在还盖着雪的地方快点 → 一条裂纹都不许有（走推雪分支）
 *   5) 树上拖动仍走灯带 / 挂饰品，没被雪地抢走
 *   6) 静置若干秒 → 场归零、覆盖率回到初始值、整带像素指纹回到初始值（名字没被玩歪）
 *
 * 用 headless Chrome 跑真实页面，派发真实 pointer 事件 + 手动走帧推进状态，
 * 结果写进 document.title，再用 --dump-dom 读回。
 * ⚠️ 名字可读性是在 snowname.ice 这张静态层的像素上量的，不是靠肉眼；
 *    量之前先确认遮罩确实是「高尹非非」四个字（独立数一遍墨迹连通块）。
 * 用法：node tools/test-snowplay.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const chrome = process.env.NG_CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const src = fs.readFileSync(path.join(root, 'gyff.html'), 'utf8');

// 判据阈值
const LIMITS = {
  coverLo: 0.65, coverHi: 0.80,     // 初始雪片覆盖冰面的比例
  contrast: 0.12,                   // 蚀刻相对周围冰的平均偏离幅度（暗槽 + 亮棱两色一起算）
  darkContrast: 0.18,               // 其中"更暗"那半边单独也要够
  rimLift: 8,                       // 槽边冰棱要比周围冰亮这么多（0~255）
  litRate: 0.85,                    // 墨迹格子里"真的刻出来了"的比例
  contig: 0.80,                     // 笔画连续性：退化成孤立点阵会掉下去
  rowAlign: 0.90,                   // 四个字贴在一条基线上
  colAlign: 0.55,                   // 四个字横向间距大致均匀
  chars: 4,                         // 墨迹四等分后每一片都得真的有字
  iou: 0.72,                        // 页面遮罩 vs 本测试独立重画的「高尹非非」的交并比
  // 名字自己的覆盖率。注意任务里"65%~80%"那条量的是**雪片覆盖冰面的比例**（整带，
  // 由 coverLo/coverHi 守），不是名字；名字这条守的是"大部分盖住但边缘隐约可辨"：
  // 再高玩家就看不见线索、不知道要去推雪，再低就没有发现的乐趣。
  nameCoverLo: 0.50, nameCoverHi: 0.85,
  exposeGain: 0.03,                 // 划过之后露冰面积至少增加这么多（占整带）
  healTol: 0.004                    // 自愈后整带像素指纹的相对偏差上限
};

const PROBE = `<script>
window.addEventListener('load', function () {
  setTimeout(function () {
    var out = [], cv = document.getElementById('stage'), dbg = window.snowplayDbg;
    if (!dbg) { document.title = 'FAIL: 没有 snowplayDbg 探针'; return; }
    try { RUN(); } catch (E) { out.push('THROW:' + (E && E.message || E)); out.push('AT:' + String(E && E.stack || '').split('\\n').slice(1, 3).join(' < ')); document.title = out.join(' | '); }
    function RUN() {
    var LIMITS = ${JSON.stringify(LIMITS)};   // 阈值从 Node 侧注入：浏览器里读不到外层 const
    function fire(type, x, y, id) {
      try {
        cv.dispatchEvent(new PointerEvent(type, {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
          pointerId: id || 7, pointerType: 'mouse', isPrimary: true,
          button: 0, buttons: (type === 'pointerup' ? 0 : 1)
        }));
      } catch (e) { out.push('evfail:' + e.message); }
    }
    function num(v) { return (typeof v === 'number') ? v : -1; }
    function sweep(times, y) {   // 来回划几趟，把雪推开
      for (var p = 0; p < times; p++) {
        var xa = p % 2 ? 820 : 400, xb = p % 2 ? 400 : 820;
        fire('pointerdown', xa, y);
        for (var k = 1; k <= 18; k++) { fire('pointermove', Math.round(xa + (xb - xa) * k / 18), y); dbg.tick(0.016); }
        fire('pointerup', xb, y);
      }
    }

    /* —— 0) 完全静止：脏标记必须 false，且一帧都不许多画 —— */
    dbg.tick(0.016);
    var s0 = dbg.stats(), d0 = s0.draws;
    for (var w = 0; w < 12; w++) dbg.tick(0.016);
    var s0b = dbg.stats();
    out.push('idleDirty=' + s0b.dirty);
    out.push('idleExtraDraws=' + (s0b.draws - d0));
    out.push('grid=' + s0b.cols + 'x' + s0b.rows + ' band=' + s0b.top + '~' + s0b.bot +
             ' ice=' + s0b.ice + ' baked=' + s0b.baked + ' patches=' + s0b.patches);
    var cover0 = s0b.coverInit;
    out.push('cover0=' + cover0.toFixed(4));
    var y = Math.round((s0b.top + s0b.bot) / 2);
    // ⚠️ 初始像素指纹必须在**任何交互之前**取：第 6 版一开始把它放在 reset 之后，
    // 于是 hash0 里还带着没衰减完的痕迹，"自愈后回到初始"就永远对不上（实测差 1%）。
    var hash0 = dbg.bandHash();

    /* —— 1) 名字可读性：在完全露出的冰面层上量，另外量初始被盖住多少 —— */
    var leg = (function () {
      var g = dbg.geom(), ip = dbg.icePix();
      if (!g) return 'NA:no-geom';
      if (!ip) return 'NA:no-icePix';
      var mc = g.mask;
      // 注意：getImageData 在 2D context 上，不在 canvas 元素上 —— 拿 canvas.getContext 判就行
      if (!mc || !mc.width || !mc.getContext) return 'NA:no-mask';
      var q = g.q, top = g.top;
      var mw = mc.width, mh = mc.height;
      var md;
      try { md = mc.getContext('2d').getImageData(0, 0, mw, mh); } catch (e) { return 'NA:mask-getimagedata'; }
      if (!md || !md.data || md.width !== mw || md.height !== mh) return 'NA:mask-len';
      var id = ip.d, iw = ip.w, ih = ip.h;
      // 遮罩层贴在冰层上的设备像素原点
      var ox = Math.round(g.layerX * q), oy = Math.round((g.layerY - top) * q);
      var cell = 4;                                   // 采样格 = 4 设备像素
      var gw = Math.floor(mw / cell), gh = Math.floor(mh / cell);
      if (gw < 8 || gh < 4) return 'NA:grid-' + gw + 'x' + gh;
      var cov = new Float32Array(gw * gh);
      var gy, gx, x, yy, s, o;
      for (gy = 0; gy < gh; gy++)
        for (gx = 0; gx < gw; gx++) {
          s = 0;
          for (yy = 0; yy < cell; yy++)
            for (x = 0; x < cell; x++) {
              o = ((gy * cell + yy) * mw + gx * cell + x) * 4 + 3;
              if (md.data[o] > s) s = md.data[o];
            }
          cov[gy * gw + gx] = s / 255;
        }
      function covAt(a, b) { return (a >= 0 && b >= 0 && a < gw && b < gh) ? cov[b * gw + a] : 0; }
      function lumAt(a, b) {                          // 格子中心 -> 冰层像素亮度
        var px = ox + a * cell + (cell >> 1), py = oy + b * cell + (cell >> 1);
        if (px < 0 || py < 0 || px >= iw || py >= ih) return -1;
        o = (py * iw + px) * 4;
        return (id[o] + id[o + 1] + id[o + 2]) / 3;
      }
      var INK = 0.30, OUT = 0.10;
      var inSum = 0, inN = 0, outSum = 0, outN = 0, rimSum = 0, rimN = 0;
      var inkCells = 0, strong = [];
      for (gy = 0; gy < gh; gy++)
        for (gx = 0; gx < gw; gx++) {
          var own = covAt(gx, gy), L = lumAt(gx, gy);
          if (L < 0) continue;
          if (own > INK) {
            inkCells++; inSum += L; inN++;
            if (own > 0.55) strong.push([gx, gy]);
          } else if (own <= OUT) {
            var far = 1;
            for (dy = -3; dy <= 3 && far; dy++)
              for (dx = -3; dx <= 3; dx++)
                if (covAt(gx + dx, gy + dy) > INK) { far = 0; break; }
            if (far) { outSum += L; outN++; }
          } else {
            rimSum += L; rimN++;                      // 0.10~0.30 那一圈 = 槽边冰棱
          }
        }
      var outMean = outN ? outSum / outN : 0;
      var inMean = inN ? inSum / inN : 0;
      var rimMean = rimN ? rimSum / rimN : 0;
      // 冰蚀是「暗槽 + 亮棱」两色组成的，所以对比度取**偏离周围冰的幅度的均值**，
      // 不能只量单向的"更暗"：只量更暗的话，亮棱那批格子全算不合格，
      // 指标会严重低估肉眼实际读到的东西（第一版就是这么误判成"名字糊"的）。
      var devSum = 0, lit = 0, cnt = 0, darkSum = 0, darkN = 0, brightN = 0;
      var nb2 = 0, contig = 0;
      for (gy = 0; gy < gh; gy++)
        for (gx = 0; gx < gw; gx++) {
          if (covAt(gx, gy) <= INK) continue;
          var Lv = lumAt(gx, gy);
          if (Lv < 0) continue;
          cnt++;
          var dv = Lv - outMean;
          devSum += Math.abs(dv);
          if (Math.abs(dv) >= 8) lit++;
          if (dv < 0) { darkSum += -dv; darkN++; } else brightN++;
          // 笔画连续性：八邻域里还有几个墨迹格。点阵/钻石画会留下一堆孤立点
          var nn = 0;
          for (var ddy = -1; ddy <= 1; ddy++)
            for (var ddx = -1; ddx <= 1; ddx++)
              if ((ddx || ddy) && covAt(gx + ddx, gy + ddy) > INK) nn++;
          if (nn >= 2) contig++;
          nb2++;
        }
      var contrast = (outMean && cnt) ? +(devSum / cnt / outMean).toFixed(4) : 0;
      var darkContrast = (outMean && darkN) ? +((darkSum / darkN) / outMean).toFixed(4) : 0;
      var litRate = cnt ? +(lit / cnt).toFixed(4) : 0;
      var contigRate = nb2 ? +(contig / nb2).toFixed(4) : 0;
      // —— 独立复算：用同样的字体、同样的逐字抖动序列，在本测试自己的画布上重画一遍「高尹非非」，
      //    再和页面给的遮罩做 IoU。这一步证明"刻的确实是这四个字、位置也对"，
      //    完全不依赖页面自己的分组逻辑。
      function vn(s){ var x = Math.sin(s*127.1 + 311.7)*43758.5453; return x - Math.floor(x); }
      var chars = ['高', '尹', '非', '非'];
      var nW = g.nameW*q, nH = g.nameH*q, fsD = g.fs*q, ky = g.ysq;
      var pX = g.padX*q, pY = g.padY*q;
      var iw = Math.round(nW + pX*2), ih = Math.round(nH + pY*2);
      var icv = document.createElement('canvas');
      icv.width = iw; icv.height = ih;
      var i2 = icv.getContext('2d');
      i2.clearRect(0, 0, iw, ih);
      i2.fillStyle = '#ffffff'; i2.textBaseline = 'alphabetic';
      i2.font = '700 ' + fsD + 'px "STXingkai","华文行楷","KaiTi","楷体","Microsoft YaHei",sans-serif';
      var adv = nW/chars.length, baseY = ih - pY - fsD*0.09;
      for (var ci2 = 0; ci2 < chars.length; ci2++){
        var sd = ci2*17.31 + 3.7;
        var rot = (vn(sd*1.71) - 0.5)*0.10;
        var sxc = 0.95 + 0.11*vn(sd*2.33);
        var syc = sxc*(0.93 + 0.15*vn(sd*3.17));
        i2.save();
        i2.translate(pX + adv*(ci2 + 0.5) + (vn(sd*4.73) - 0.5)*fsD*0.05,
                     baseY + (vn(sd*5.91) - 0.5)*fsD*0.10);
        i2.rotate(rot); i2.scale(sxc, syc*ky);
        i2.fillText(chars[ci2], -fsD*0.5, 0);
        i2.restore();
      }
      var idat = null;
      try { idat = i2.getImageData(0, 0, iw, ih); } catch (e) { idat = null; }
      var iou = -1;
      if (idat && idat.data && idat.width === iw && idat.height === ih && iw === mw && ih === mh){
        var inter = 0, uni = 0;
        for (gy = 0; gy < gh; gy++)
          for (gx = 0; gx < gw; gx++) {
            var a1 = covAt(gx, gy) > INK ? 1 : 0, s2v = 0;
            for (var yy2 = 0; yy2 < cell; yy2++)
              for (var xx2 = 0; xx2 < cell; xx2++) {
                var v2 = idat.data[((gy*cell + yy2)*iw + gx*cell + xx2)*4 + 3];
                if (v2 > s2v) s2v = v2;
              }
            var a2 = (s2v/255) > INK ? 1 : 0;
            if (a1 && a2) inter++;
            if (a1 || a2) uni++;
          }
        iou = uni ? +(inter/uni).toFixed(4) : 0;
      }
      // 行列对齐度：把墨迹 x 范围四等分，各片自己的 y 重心要贴在一条基线上（rowAlign），
      // 各片带墨的列数要大致相当（colAlign，四个字排得匀、不是一边挤一边散）。
      var loX = gw, hiX = -1, upY = gh, dnY = -1;
      for (gy = 0; gy < gh; gy++)
        for (gx = 0; gx < gw; gx++)
          if (covAt(gx, gy) > INK){
            if (gx < loX) loX = gx; if (gx > hiX) hiX = gx;
            if (gy < upY) upY = gy; if (gy > dnY) dnY = gy;
          }
      var rowAlign = 0, colAlign = 0, charsFound = 0;
      if (hiX > loX && dnY > upY){
        var spanX = hiX - loX + 1, spanY = dnY - upY + 1;
        var cys = [], cws = [];
        for (var sl = 0; sl < 4; sl++){
          var x0s = loX + Math.floor(spanX*sl/4), x1s = loX + Math.floor(spanX*(sl + 1)/4) - 1;
          var sy = 0, sn = 0, wn = 0;
          for (gy = upY; gy <= dnY; gy++)
            for (gx = x0s; gx <= x1s; gx++)
              if (covAt(gx, gy) > INK){ sy += gy; sn++; }
          for (gx = x0s; gx <= x1s; gx++)
            for (gy = upY; gy <= dnY; gy++)
              if (covAt(gx, gy) > INK){ wn++; break; }
          if (sn){ cys.push(sy/sn); cws.push(wn); }
        }
        charsFound = cys.length;
        function mean(a){ var t = 0; for (var i = 0; i < a.length; i++) t += a[i]; return t/a.length; }
        var my = mean(cys), vy = 0;
        for (var ii = 0; ii < cys.length; ii++) vy += (cys[ii] - my)*(cys[ii] - my);
        vy = Math.sqrt(vy/cys.length);
        rowAlign = +(1 - vy/Math.max(2, spanY*0.5)).toFixed(4);
        var mwn = mean(cws), vw = 0;
        for (ii = 0; ii < cws.length; ii++) vw += (cws[ii] - mwn)*(cws[ii] - mwn);
        vw = Math.sqrt(vw/cws.length);
        colAlign = +(1 - vw/Math.max(1, mwn)).toFixed(4);
      }
      // 初始状态下名字被雪盖住多少：按墨迹格子查 cov0（要"大部分盖住但边缘隐约可辨"）
      var covered = 0, tot = 0;
      if (dbg.cov0At) {
        for (gy = 0; gy < gh; gy++)
          for (gx = 0; gx < gw; gx++) {
            if (covAt(gx, gy) <= INK) continue;
            tot++;
            var sxp = (ox + gx * cell + 2) / q, syp = (oy + gy * cell + 2) / q + top;
            if (dbg.cov0At(sxp, syp) > 0.5) covered++;
          }
      }
      return {
        inkCells: inkCells, chars: charsFound, iou: iou,
        contrast: contrast, darkContrast: darkContrast,
        inMean: +inMean.toFixed(1), outMean: +outMean.toFixed(1),
        rimLift: +(rimMean - outMean).toFixed(1),
        litRate: litRate, contig: contigRate,
        rowAlign: rowAlign, colAlign: colAlign,
        nameCover: tot ? +(covered / tot).toFixed(4) : -1
      };
    })();
    out.push('leg=' + (leg ? JSON.stringify(leg) : 'NA'));

    /* —— 2) 划过雪带：雪被推开、露冰面积显著增加 —— */
    var before = dbg.stats().coverNow;
    sweep(3, y);
    var s1 = dbg.stats();
    out.push('dig=' + s1.dig + ' pile=' + s1.pile + ' wet=' + s1.wet);
    out.push('coverBefore=' + before.toFixed(4) + ' coverAfter=' + s1.coverNow.toFixed(4) +
             ' expose=' + (before - s1.coverNow).toFixed(4));
    out.push('dragDirty=' + s1.dirty);

    /* —— 3) 在已露出的冰上快点：裂纹数 > 0、碎冰数 > 0 —— */
    var tx = 640;
    out.push('snowAtIce=' + dbg.snowAt(tx, y) + ' iceMax=' + dbg.iceMax);
    fire('pointerdown', tx, y, 11); fire('pointerup', tx, y, 11);
    var s2 = dbg.stats();
    out.push('bursts=' + s2.bursts + ' chips=' + s2.chips + ' ck=' + s2.crack);

    /* —— 4) 在还盖着雪的地方快点：一条裂纹都不许有 —— */
    dbg.reset();
    var sx = -1, sy = y, tries = 0;
    while (tries < 400 && sx < 0) {
      tries++;
      var cx2 = 60 + ((tries * 37) % (Math.round(cv.clientWidth) - 120));
      var cy2 = s0b.top + 8 + ((tries * 53) % Math.max(8, Math.round((s0b.bot - s0b.top) - 16)));
      if (dbg.take(cx2, cy2) && dbg.snowAt(cx2, cy2) > 0.7) { sx = cx2; sy = cy2; }
    }
    out.push('snowSpot=' + (sx >= 0 ? sx + ',' + sy + ' snowAt=' + dbg.snowAt(sx, sy) : '找不到'));
    if (sx >= 0) { fire('pointerdown', sx, sy, 15); fire('pointerup', sx, sy, 15); }
    var s3 = dbg.stats();
    out.push('onSnowBursts=' + s3.bursts + ' onSnowChips=' + s3.chips + ' onSnowDig=' + s3.dig);

    /* —— 5) 树上（非雪带）拖动 / 轻点：灯带与挂饰品照常，没被雪地抢走 —— */
    var cx = Math.round(window.innerWidth / 2);
    var lights0 = num(+(document.getElementById('lights') || { textContent: -1 }).textContent);
    var cnt0 = num(+(document.getElementById('cnt') || { textContent: -1 }).textContent);
    var ty = Math.round(window.innerHeight * 0.48);
    fire('pointerdown', cx - 80, ty, 9);
    for (var j = 1; j <= 4; j++) fire('pointermove', cx - 80 + j * 40, ty, 9);
    fire('pointerup', cx + 80, ty, 9);
    var lights1 = num(+(document.getElementById('lights') || { textContent: -1 }).textContent);
    fire('pointerdown', cx, Math.round(window.innerHeight * 0.30), 10);
    fire('pointerup', cx, Math.round(window.innerHeight * 0.30), 10);
    var cnt1 = num(+(document.getElementById('cnt') || { textContent: -1 }).textContent);
    out.push('treeLights=' + lights0 + '->' + lights1 + ' treeCnt=' + cnt0 + '->' + cnt1);
    out.push('treeKept=' + ((lights1 > lights0 && cnt1 > cnt0) ? 'yes' : 'no'));

    /* —— 6) 静置若干秒：场归零、覆盖率与整带像素指纹回到初始 —— */
    dbg.reset();
    for (var t = 0; t < 400; t++) dbg.step(0.033);   // ≈13.2s
    var s4 = dbg.stats();
    out.push('heal=' + (s4.dig + s4.pile + s4.wet + s4.crack).toFixed(3));
    out.push('healBursts=' + s4.bursts + ' healChips=' + s4.chips + ' healDirty=' + s4.dirty);
    out.push('coverBack=' + (Math.abs(s4.coverNow - cover0) < 1e-6 ? 'exact' :
             s4.coverNow.toFixed(4) + ' vs ' + cover0.toFixed(4)));
    dbg.tick(0.016);
    var hash1 = dbg.bandHash();
    var dHash = (hash0 && hash1 && hash0.n) ? Math.abs(hash1.sum - hash0.sum) / hash0.sum : 9;
    var dDark = (hash0 && hash1 && hash0.dark) ? Math.abs(hash1.dark - hash0.dark) / hash0.dark : 9;
    out.push('bandDiff=' + dHash.toFixed(6) + '/' + dDark.toFixed(4));
    var nb = dbg.nameBox();
    out.push('nameBox=' + (nb ? nb.cx.toFixed(1) + ',' + nb.cy.toFixed(1) : 'NA'));

    var pass =
      s0b.dirty === false && (s0b.draws - d0) === 0 &&
      cover0 >= LIMITS.coverLo && cover0 <= LIMITS.coverHi &&
      leg && leg.contrast >= LIMITS.contrast && leg.darkContrast >= LIMITS.darkContrast &&
      leg.rimLift >= LIMITS.rimLift && leg.litRate >= LIMITS.litRate &&
      leg.contig >= LIMITS.contig && leg.rowAlign >= LIMITS.rowAlign &&
      leg.colAlign >= LIMITS.colAlign && leg.chars === LIMITS.chars &&
      leg.iou >= LIMITS.iou &&
      leg.nameCover >= LIMITS.nameCoverLo && leg.nameCover <= LIMITS.nameCoverHi &&
      (before - s1.coverNow) >= LIMITS.exposeGain && s1.dig > 0 && s1.pile > 0 && s1.dirty === true &&
      dbg.iceMax > 0 && s2.bursts > 0 && s2.chips > 0 &&
      sx >= 0 && s3.bursts === 0 && s3.chips === 0 && s3.dig > 0 &&
      lights1 > lights0 && cnt1 > cnt0 &&
      s4.dig === 0 && s4.pile === 0 && s4.wet === 0 && s4.crack === 0 &&
      s4.bursts === 0 && s4.chips === 0 && s4.dirty === false &&
      Math.abs(s4.coverNow - cover0) < 1e-9 &&
      dHash < LIMITS.healTol && dDark < 0.01;
    out.push(pass ? 'ALL-PASS' : 'SOME-FAIL');
    document.title = out.join(' | ');
    }
  }, 6000);
});
</script></body>`;

const tmp = path.join(root, '_probe_snowplay.html');
// 页面会把饰品和灯带存进 localStorage，同一个 profile 连跑两次第二次一上来树就是满的，
// "树上拖动还能拖出新灯带"这条会被环境本身卡掉（实测 28->28）。
// 所以在第一个 <script>（主脚本，boot() 在里面同步执行）之前先清一次存档，保证每次都是干净树。
const cleared = src.replace('<script>',
  '<script>try{window.localStorage.clear();}catch(e){}</script>\n<script>');
fs.writeFileSync(tmp, cleared.replace('</body>', PROBE), 'utf8');
let dom = '';
try {
  dom = execFileSync(chrome, [
    '--headless=new', '--disable-gpu', '--no-sandbox',
    `--user-data-dir=${process.env.TEMP}\\snowplay-probe`,
    '--virtual-time-budget=12000', '--window-size=1280,900', '--dump-dom',
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { encoding: 'utf8', maxBuffer: 1 << 26 });
} finally {
  fs.unlinkSync(tmp);
}
const m = dom.match(/<title>([\s\S]*?)<\/title>/);
const line = m ? m[1] : '(没读到 title)';
console.log(line.replace(/ \| /g, '\n  '));
const ok = /ALL-PASS/.test(line);
console.log(ok ? '\n冰地交互与名字可读性：全部通过' : '\n冰地交互：有未通过项');
process.exit(ok ? 0 : 1);
