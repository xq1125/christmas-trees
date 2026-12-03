# 🎄 四棵圣诞树 · Four Interactive Christmas Trees

四棵性格完全不同的可交互圣诞树，全部是**单文件、零依赖**的纯前端页面。
点开就能玩，关掉网络也能玩。

> **在线体验：** https://xq1125.github.io/christmas-trees/

## 四棵树 · 四个链接

一棵树一条网址，直接点开就能玩，不用先经过首页，适合单独分享给不同的人：

| 树 | 直链 |
|---|------|
| 🎄 01 装饰圣诞树 | https://xq1125.github.io/christmas-trees/01-ornament-tree.html |
| 🔮 02 雪花玻璃球 | https://xq1125.github.io/christmas-trees/02-snow-globe.html |
| 🎁 03 接礼物大作战 | https://xq1125.github.io/christmas-trees/03-gift-catcher.html |
| ✨ 04 3D 灯光树 | https://xq1125.github.io/christmas-trees/04-aurora-3d-tree.html |
| 🏠 总览首页 | https://xq1125.github.io/christmas-trees/ |

每条链接都是**完全独立**的：单独打开任意一条，所有玩法、音效、存档都照常工作，不依赖首页。进了树里想回总览，按左上角那个几乎看不见的小箭头，或者直接按 <kbd>Esc</kbd>。

---

## 这四棵树分别是什么

| # | 页面 | 一句话 | 怎么玩 |
|---|------|--------|--------|
| 01 | [装饰圣诞树](01-ornament-tree.html) | 这棵树由你亲手打扮 | 点树身挂彩球 · 拖拽绕出灯带 · 空格摇树 · 右键摘掉饰品 · 一键「帮我装饰」 |
| 02 | [雪花玻璃球](02-snow-globe.html) | 抱在怀里摇的那种 | 甩动鼠标/手指摇球 · 雪花会沉降堆成积雪 · 写下愿望让它飘进球里 · 切换夜色与极光 |
| 03 | [接礼物大作战](03-gift-catcher.html) | 真的能上头的小游戏 | ← → 或拖动控制雪橇 · 接礼物躲煤炭 · 攒连击提倍率 · 磁铁/护盾/双倍分道具 · 空格暂停 |
| 04 | [3D 灯光树](04-aurora-3d-tree.html) | 几千个光点手写的三维树 | 拖拽 360° 旋转 · 滚轮缩放 · 点一下炸开再重组 · 五种灯光秀 · 换配色主题 |

每一棵都带**合成音效**（Web Audio 现场生成，不加载任何音频文件），并且可以在页面里一键静音。

## 圣诞夜美术规范

五个页面共用一套视觉语言，全部 Canvas 2D / CSS 手绘，没有任何图片素材：

- **配色**：夜空三段渐变 `#04101c → #0a2136 → #123a4a` + 暗角；暖金 `#f5c456`、圣诞红 `#d8352b`、松绿 `#1f7a4d`、雪 `#eef6ff` 配淡蓝阴影，糖果粉与冰蓝作点缀。
- **场景层次**：星月 → 远山雪线 → 双层松林剪影 → 亮窗小村庄（窗光错相位呼吸闪烁）→ 起伏雪原（边缘高光 + 星芒闪点）→ 前景分层飘雪（近大虚、远小实）。
- **圣诞元素**：画面边缘垂挂灯串（灯座 + 玻璃泡高光 + 径向光晕，逐颗呼吸）、冬青叶与红果、十字缎带蝴蝶结礼物盒、拐杖糖斜纹、雪花剪纸、雪压松枝压角、驯鹿雪橇剪影定期掠过月面。
- **UI 质感**：面板统一做成木质挂牌 / 礼物包装——暖金描边、内侧高光、顶部红绿缎带压边、柔和外发光；按钮带丝带高光，选中态金色描边 + 光晕；标题为金色渐变字。
- **性能**：所有静态装饰离屏预渲染、只在 resize 时重建；每帧零对象、零渐变新建，新增数据一律用定长 `Float32Array`。04 页在 2200 粒子下 headless FPS 从 51 提升到 55。

## 回到总览

四棵树各自左上角有一个**几乎看不见**的小箭头 `←`（16% 透明度，不抢画面）。鼠标移上去或 Tab 聚焦，它会展开成「← 四棵树」胶囊，配色跟着每棵树的主题走；也可以直接按 <kbd>Esc</kbd> 回到总览页。不想用按钮的话，总览页的四张卡片就是四个入口链接。

## 本地打开

不用装任何东西，也不用起服务器：

```bash
git clone https://github.com/xq1125/christmas-trees.git
cd christmas-trees
# 直接双击 index.html，或者：
open index.html        # macOS
start index.html       # Windows
xdg-open index.html    # Linux
```

想用一个本地静态服务器也可以：

```bash
npx serve .
```

## 技术说明

- **零依赖**：没有 CDN、没有 npm 包、没有图片、没有网络字体。所有画面都是 Canvas 2D 或 CSS 画出来的。
- **04 的三维是自己手写的**：旋转矩阵 + 透视除法 + 画家算法排序，没有用 Three.js。粒子位置/速度存在 `Float32Array` 里，光点用离屏 canvas 预渲染成 sprite 再 `drawImage`，配合 `globalCompositeOperation = 'lighter'` 做叠加发光，4000 粒子也能流畅跑。
- **音效是合成的**：铃铛、音乐盒、琶音全部由振荡器 + 增益包络实时生成。`AudioContext` 只在第一次用户手势时创建，不会有自动播放被拦截的报错。
- **移动端可用**：统一用 Pointer Events，触摸和鼠标一套代码；支持双指缩放、长按删除；`viewport` 已适配。
- **高清屏**：canvas 按 `devicePixelRatio` 缩放，resize 时重建。
- **会记住你的成果**：装饰树的饰品、玻璃球里的愿望、游戏的最高分都存在 `localStorage`，全部包了 `try/catch`，隐私模式下也不会崩。
- **无障碍**：尊重 `prefers-reduced-motion`，首页在减少动效时只画静态雪。

## 目录结构

```
christmas-trees/
├── index.html              # 入口首页（飘雪背景 + 四张卡片）
├── 01-ornament-tree.html   # 装饰圣诞树
├── 02-snow-globe.html      # 雪花玻璃球
├── 03-gift-catcher.html    # 接礼物小游戏
├── 04-aurora-3d-tree.html  # 3D 灯光树
├── tools/
│   ├── check.js            # 静态校验：JS 语法 / 外部资源 / 必备标签
│   └── smoke.js            # 运行时冒烟：DOM+Canvas+WebAudio 桩执行每页脚本
└── README.md
```

## 自测

仓库自带两个零依赖的校验脚本（需要本机有 Node）：

```bash
node tools/check.js      # 五个页面全部 OK = 语法通过、无任何外部资源引用
node tools/smoke.js 04-aurora-3d-tree.html   # 用 DOM/Canvas/WebAudio 桩跑 45 类事件 + 拉遍所有滑杆
```

`smoke.js` 会解析 HTML 建出真实元素树，执行内联脚本、跑上百帧动画、派发鼠标/触摸/键盘/滚轮事件、把每个滑杆拉到最小和最大，任何未捕获异常都会被列出来。四个页面当前全部通过。

## 许可

MIT — 随便用，拿去改来给你的朋友也挺好的。

---

Merry Christmas 🎅
