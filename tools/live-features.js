/* 线上功能实况：逐页核对关键特性到底哪些已经发布 */
const https = require('https');

const BASE = 'https://xq1125.github.io/christmas-trees/';

const FEAT = {
  'gyff': [
    ['少年徽章（第8种饰品）', 'key:\'member\''],
    ['雪地刻字 snowname', 'snownameBuild'],
    ['刻字以树轴 P.x 居中', 'snownameInkBox'],
    ['沟槽取芯与锐化', 'snownameErode'],
    ['雪坑名字内容=高尹非非', '高尹非非'],
    ['拆礼盒祝福烟花', 'wishfwStart'],
    ['摇树掉礼盒', 'giftTryDrop'],
    ['🎁 线索', 'gh-btn'],
  ],
  'ycx': [
    ['星空名字 namestar', 'namestarBuild'],
    ['名字交互（唤醒/轻推/炸开）', 'namestarStepFx'],
    ['许愿含上岸触发', 'namestarMaybeGift'],
    ['铭牌已删（应为0）', 'ycx-name'],
    ['🎁 线索', 'gh-btn'],
  ],
  'hjy': [
    ['灯海署名 nameglow', 'nameglowDraw'],
    ['520 分触发', 'RP_TARGET_SCORE = 520'],
    ['应援棒 penlight', 'penlight'],
    ['To hjy 已删（应为0）', 'To hjy'],
    ['🎁 线索', 'gh-btn'],
  ],
  'djl': [
    ['拉烟署名 contrail', 'contrailBuild'],
    ['礼物改纸飞机雪人', '雪人'],
    ['行李牌目的地', 'xmas_djl_dest'],
    ['🎁 线索', 'gh-btn'],
  ],
};

function get(u) {
  return new Promise(res => {
    https.get(u, r => {
      let d = '';
      r.setEncoding('utf8');
      r.on('data', c => { d += c; });
      r.on('end', () => res({ code: r.statusCode, body: d }));
    }).on('error', e => res({ code: 0, body: '' }));
  });
}

(async () => {
  for (const p of Object.keys(FEAT)) {
    const { code, body } = await get(`${BASE}${p}.html?v=${Date.now()}`);
    console.log(`\n=== ${p}.html  HTTP ${code}  ${body.length} 字节 ===`);
    for (const [label, needle] of FEAT[p]) {
      const n = (body.split(needle).length - 1);
      const expectZero = label.includes('应为0');
      const ok = expectZero ? n === 0 : n > 0;
      console.log(`  ${ok ? '✓' : '✗'} ${label}: ${n} 处`);
    }
  }
})();
