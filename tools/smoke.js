/*
 * 运行时冒烟测试台 v2
 * 解析 HTML 生成真实的元素树（id / class / input value），再用 DOM + Canvas + WebAudio 桩
 * 执行页面内联脚本，跑若干帧并派发合成事件，抓 node --check 抓不到的运行时错误。
 * 用法: node smoke.js <html文件>
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const file = process.argv[2];
if (!file) { console.log('用法: node smoke.js <html>'); process.exit(2); }

const html = fs.readFileSync(file, 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter((m) => !/\bsrc\s*=/i.test(m[1]))
  .map((m) => m[2]);

if (!scripts.length) { console.log(`${path.basename(file)}: 没有内联脚本，跳过`); process.exit(0); }

/* ============================ Canvas 2D 桩 ============================ */
const CTX_METHODS = [
  'save','restore','scale','rotate','translate','transform','setTransform','resetTransform',
  'clearRect','fillRect','strokeRect','beginPath','closePath','moveTo','lineTo','bezierCurveTo',
  'quadraticCurveTo','arc','arcTo','ellipse','rect','roundRect','fill','stroke','clip',
  'fillText','strokeText','setLineDash','getLineDash','drawImage','createLinearGradient',
  'createRadialGradient','createConicGradient','createPattern','measureText','isPointInPath',
  'isPointInStroke','putImageData','getImageData','createImageData','getTransform',
];
function makeCtx(owner) {
  const c = {};
  for (const m of CTX_METHODS) {
    c[m] = function () {
      if (m === 'createLinearGradient' || m === 'createRadialGradient' || m === 'createConicGradient') return { addColorStop() {} };
      if (m === 'measureText') return { width: 12 };
      if (m === 'getImageData' || m === 'createImageData') return { data: new Uint8ClampedArray(4), width: 1, height: 1 };
      if (m === 'getLineDash') return [];
      if (m === 'createPattern') return { setTransform() {} };
      if (m === 'getTransform') return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
      return undefined;
    };
  }
  ['fillStyle','strokeStyle','lineWidth','globalCompositeOperation','font','textAlign','textBaseline',
   'shadowColor','shadowOffsetX','shadowOffsetY','lineCap','lineJoin','miterLimit','filter',
   'direction','lineDashOffset'].forEach((k) => { c[k] = ''; });
  c.globalAlpha = 1;
  c.canvas = owner;
  return c;
}

/* ============================ 元素桩 ============================ */
const VOID = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const listeners = new WeakMap();

function addLis(el, t, fn) {
  if (typeof fn !== 'function') return;
  if (!listeners.has(el)) listeners.set(el, {});
  const m = listeners.get(el);
  (m[t] = m[t] || []).push(fn);
}

function makeEl(tag, opts) {
  opts = opts || {};
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    id: opts.id || '',
    _classes: new Set((opts.class || '').split(/\s+/).filter(Boolean)),
    children: [],
    parentNode: null,
    parentElement: null,
    style: {},
    dataset: opts.dataset || {},
    textContent: '',
    innerHTML: '',
    outerHTML: '',
    value: opts.value !== undefined ? String(opts.value) : '',
    checked: !!opts.checked,
    type: opts.type || '',
    min: opts.min, max: opts.max, step: opts.step,
    width: opts.width || 800,
    height: opts.height || 600,
    offsetWidth: 800, offsetHeight: 600, clientWidth: 800, clientHeight: 600,
    scrollTop: 0, scrollLeft: 0, scrollHeight: 800, scrollWidth: 800,
    hidden: false, disabled: false, tabIndex: 0,
    _attrs: Object.assign({}, opts.attrs || {}),
    appendChild(c) { this.children.push(c); if (c) { c.parentNode = this; c.parentElement = this; } return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    insertBefore(c) { this.children.unshift(c); return c; },
    setAttribute(k, v) {
      this._attrs[k] = String(v);
      if (k === 'class') this._classes = new Set(String(v).split(/\s+/).filter(Boolean));
      if (k === 'id') this.id = String(v);
      if (k === 'value') this.value = String(v);
      if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v);
    },
    getAttribute(k) {
      if (k === 'class') return [...this._classes].join(' ');
      if (k === 'id') return this.id || null;
      return k in this._attrs ? this._attrs[k] : null;
    },
    removeAttribute(k) { delete this._attrs[k]; },
    hasAttribute(k) { return k in this._attrs || (k === 'class' && this._classes.size) || (k === 'id' && !!this.id); },
    addEventListener(t, fn) { addLis(this, t, fn); },
    removeEventListener(t, fn) { const m = listeners.get(this); if (m && m[t]) m[t] = m[t].filter((f) => f !== fn); },
    dispatchEvent(e) { fire(this, e); return true; },
    querySelector(sel) { return qsa(this, sel)[0] || null; },
    querySelectorAll(sel) { return qsa(this, sel); },
    closest(sel) { let n = this; while (n) { if (matchesSimple(n, sel)) return n; n = n.parentNode; } return null; },
    focus() {}, blur() {}, select() {},
    click() { fire(this, { type: 'click', target: this }); },
    getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON() {} }; },
    getContext() { const c = makeCtx(this); this._ctx = c; return c; },
    toDataURL() { return 'data:,'; },
    play() { return Promise.resolve(); }, pause() {}, load() {}, remove() {},
    animate() { return { cancel() {}, finish() {}, play() {}, pause() {}, onfinish: null }; },
    getAnimations() { return []; },
    insertAdjacentHTML() {}, scrollIntoView() {},
    contains(n) { let x = n; while (x) { if (x === this) return true; x = x.parentNode; } return false; },
    matches(sel) { return matchesSimple(this, sel); },
    cloneNode() { return makeEl(this.tagName.toLowerCase(), { id: this.id, class: [...this._classes].join(' '), value: this.value }); },
    setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture() { return false; },
    requestFullscreen() { return Promise.resolve(); },
    _ctx: null,
  };
  Object.defineProperty(el, 'className', {
    get() { return [...this._classes].join(' '); },
    set(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); },
  });
  Object.defineProperty(el, 'firstChild', { get() { return this.children[0] || null; } });
  Object.defineProperty(el, 'lastChild', { get() { return this.children[this.children.length - 1] || null; } });
  Object.defineProperty(el, 'nextSibling', { get() { return null; } });
  Object.defineProperty(el, 'classList', {
    get() {
      const self = this;
      return {
        get length() { return self._classes.size; },
        add(...a) { a.forEach((x) => self._classes.add(x)); },
        remove(...a) { a.forEach((x) => self._classes.delete(x)); },
        toggle(x, f) { const on = f === undefined ? !self._classes.has(x) : !!f; on ? self._classes.add(x) : self._classes.delete(x); return on; },
        contains(x) { return self._classes.has(x); },
        item(i) { return [...self._classes][i] || null; },
        replace(a, b) { if (self._classes.has(a)) { self._classes.delete(a); self._classes.add(b); } },
      };
    },
  });
  return el;
}

function matchesSimple(el, sel) {
  const s = String(sel).trim();
  if (!s) return false;
  return s.split(',').some((part) => {
    const last = part.trim().split(/\s+/).pop();
    const m = last.match(/^([a-zA-Z]*)((?:[#.][\w-]+)*)$/);
    if (!m) return false;
    if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
    for (const tok of m[2].match(/[#.][\w-]+/g) || []) {
      if (tok[0] === '#') { if (el.id !== tok.slice(1)) return false; }
      else if (!el._classes.has(tok.slice(1))) return false;
    }
    return true;
  });
}

/* ============================ 解析 HTML 建元素树 ============================ */
const all = [];
const byId = new Map();
const root = makeEl('body');
const stack = [root];

function register(el) {
  all.push(el);
  if (el.id && !byId.has(el.id)) byId.set(el.id, el);
}
register(root);

// 只解析 body 内的标签（跳过 style / script 内容）
const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i);
const bodyHtml = (bodyMatch ? bodyMatch[1] : html)
  .replace(/<script\b[\s\S]*?<\/script>/gi, '')
  .replace(/<style\b[\s\S]*?<\/style>/gi, '')
  .replace(/<!--[\s\S]*?-->/g, '');

const tagRe = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^>]*?)?)(\/?)>/g;
let mm;
while ((mm = tagRe.exec(bodyHtml))) {
  const [, closing, rawTag, rawAttrs, selfClose] = mm;
  const tag = rawTag.toLowerCase();
  if (closing) {
    if (stack.length > 1 && stack[stack.length - 1].tagName === tag.toUpperCase()) stack.pop();
    continue;
  }
  const attrs = {};
  const dataset = {};
  for (const a of rawAttrs.matchAll(/([\w:@-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    const k = a[1].toLowerCase();
    const v = a[3] !== undefined ? a[3] : (a[4] !== undefined ? a[4] : (a[5] !== undefined ? a[5] : ''));
    attrs[k] = v;
    if (k.startsWith('data-')) dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = v;
  }
  const el = makeEl(tag, {
    id: attrs.id, class: attrs.class, value: attrs.value, type: attrs.type,
    min: attrs.min, max: attrs.max, step: attrs.step,
    checked: 'checked' in attrs, dataset, attrs,
  });
  if (tag === 'canvas') { el.width = +(attrs.width || 800); el.height = +(attrs.height || 600); }
  stack[stack.length - 1].appendChild(el);
  register(el);
  if (!VOID.has(tag) && !selfClose) stack.push(el);
}

function qsa(scope, sel) {
  const s = String(sel).trim();
  const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
  const out = [];
  const walk = (n) => { for (const c of n.children) { if (parts.some((p) => matchesSimple(c, p))) out.push(c); walk(c); } };
  walk(scope);
  return out;
}

/* ============================ document / window ============================ */
const doc = {
  documentElement: makeEl('html'),
  head: makeEl('head'),
  body: root,
  title: '',
  visibilityState: 'visible',
  hidden: false,
  activeElement: root,
  createElement: (t) => makeEl(t),
  createElementNS: (ns, t) => makeEl(t),
  createTextNode: (t) => ({ textContent: t }),
  createDocumentFragment: () => makeEl('fragment'),
  getElementById: (id) => byId.get(id) || null,
  querySelector: (sel) => qsa(root, sel)[0] || (matchesSimple(doc.documentElement, sel) ? doc.documentElement : null),
  querySelectorAll: (sel) => qsa(root, sel),
  getElementsByTagName: (t) => all.filter((e) => e.tagName === t.toUpperCase()),
  getElementsByClassName: (c) => all.filter((e) => e._classes.has(c)),
  addEventListener(t, fn) { addLis(doc, t, fn); },
  removeEventListener(t, fn) { const m = listeners.get(doc); if (m && m[t]) m[t] = m[t].filter((f) => f !== fn); },
  dispatchEvent(e) { fire(doc, e); return true; },
  elementFromPoint: () => root,
  fullscreenElement: null,
  exitFullscreen: () => Promise.resolve(),
};

function fire(el, ev) {
  const m = listeners.get(el);
  if (!m) return;
  const fns = m[ev.type] || [];
  if (!fns.length) return;
  const isInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
  let cx = 400, cy = 300;
  const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  if (r && r.width) { cx = Math.round(r.left + r.width / 2); cy = Math.round(r.top + r.height / 2); }
  const base = {
    type: ev.type, target: el, currentTarget: el, srcElement: el,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {},
    clientX: cx, clientY: cy, pageX: cx, pageY: cy, screenX: cx, screenY: cy, offsetX: cx, offsetY: cy,
    x: cx, y: cy, movementX: 0, movementY: 0,
    pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1,
    deltaY: -100, deltaX: 0, detail: 1,
    key: 'Enter', code: 'Enter', which: 13, keyCode: 13, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false,
    touches: [], changedTouches: [], targetTouches: [],
    deltaYMode: 0,
  };
  const e = Object.assign(base, ev);
  if (isInput && (e.target === el || e.target === undefined)) { /* value 由测试用例设定 */ }
  for (const fn of fns) fn(e);
}

let rafQueue = [];
let store = {};
try { store = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'smoke-store.json'), 'utf8')); } catch (e) { store = {}; }

function audioNode() {
  const param = () => ({
    value: 0, defaultValue: 0, minValue: -3.4e38, maxValue: 3.4e38,
    setValueAtTime() { return this; }, linearRampToValueAtTime() { return this; },
    exponentialRampToValueAtTime() { return this; }, setTargetAtTime() { return this; },
    setValueCurveAtTime() { return this; }, cancelScheduledValues() { return this; },
    cancelAndHoldAtTime() { return this; },
  });
  const n = {
    connect(x) { return x || n; }, disconnect() {}, start() {}, stop() {},
    gain: param(), frequency: param(), detune: param(), Q: param(), delayTime: param(),
    playbackRate: param(), pan: param(), threshold: param(), knee: param(), ratio: param(),
    attack: param(), release: param(),
    type: 'sine', buffer: null, loop: false, loopStart: 0, loopEnd: 0,
    channelCount: 2, context: null, numberOfInputs: 1, numberOfOutputs: 1,
    onended: null, setPeriodicWave() {},
  };
  return n;
}
function makeAudioCtx() {
  const c = audioNode();
  c.currentTime = 0; c.state = 'running'; c.sampleRate = 44100; c.baseLatency = 0.01;
  c.destination = audioNode();
  c.resume = () => { c.state = 'running'; return Promise.resolve(); };
  c.suspend = () => { c.state = 'suspended'; return Promise.resolve(); };
  c.close = () => { c.state = 'closed'; return Promise.resolve(); };
  c.createOscillator = () => { const x = audioNode(); x.frequency.value = 440; return x; };
  c.createGain = () => { const x = audioNode(); x.gain.value = 1; return x; };
  c.createBiquadFilter = () => audioNode();
  c.createDelay = () => { const x = audioNode(); x.delayTime.value = 0.2; return x; };
  c.createDynamicsCompressor = () => audioNode();
  c.createStereoPanner = () => audioNode();
  c.createWaveShaper = () => audioNode();
  c.createConvolver = () => audioNode();
  c.createBufferSource = () => audioNode();
  c.createChannelMerger = () => audioNode();
  c.createChannelSplitter = () => audioNode();
  c.createAnalyser = () => Object.assign(audioNode(), {
    fftSize: 2048, frequencyBinCount: 1024,
    getByteFrequencyData(a) { if (a) a.fill(0); }, getByteTimeDomainData(a) { if (a) a.fill(128); },
    getFloatFrequencyData() {}, getFloatTimeDomainData() {},
  });
  c.createPeriodicWave = () => ({});
  c.createBuffer = (ch, len, rate) => ({
    length: len, sampleRate: rate, numberOfChannels: ch, duration: len / rate,
    getChannelData() { return new Float32Array(len); },
    copyToChannel() {}, copyFromChannel() {},
  });
  return c;
}

const win = {
  innerWidth: 900, innerHeight: 760, devicePixelRatio: 2,
  document: doc,
  location: { href: 'file:///' + path.basename(file), search: '', hash: '', protocol: 'file:', origin: 'null', reload() {}, assign() {} },
  history: { length: 1, pushState() {}, replaceState() {}, back() {} },
  navigator: { userAgent: 'node-smoke', vibrate() { return true; }, maxTouchPoints: 0, language: 'zh-CN', platforms: ['Win32'], clipboard: { writeText: () => Promise.resolve() }, share: undefined },
  localStorage: {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
    clear() { store = {}; },
    key(i) { return Object.keys(store)[i] ?? null; },
    get length() { return Object.keys(store).length; },
  },
  sessionStorage: { getItem: () => null, setItem() {}, removeItem() {}, clear() {} },
  requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length; },
  cancelAnimationFrame() {},
  setTimeout(fn, ms) { return setTimeout(() => fn(), Math.min(ms || 0, 3)); },
  clearTimeout(id) { clearTimeout(id); },
  setInterval(fn, ms) { return setInterval(() => fn(), Math.min(ms || 16, 3)); },
  clearInterval(id) { clearInterval(id); },
  queueMicrotask(fn) { queueMicrotask(fn); },
  addEventListener(t, fn) { addLis(win, t, fn); },
  removeEventListener(t, fn) { const m = listeners.get(win); if (m && m[t]) m[t] = m[t].filter((f) => f !== fn); },
  dispatchEvent(e) { fire(win, e); return true; },
  matchMedia(q) { return { matches: false, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } }; },
  getComputedStyle() { const p = { getPropertyValue: () => '' }; return new Proxy(p, { get: (t, k) => (k in t ? t[k] : '0px') }); },
  AudioContext: makeAudioCtx,
  webkitAudioContext: makeAudioCtx,
  Image: function () { return makeEl('img'); },
  Audio: function () { return makeEl('audio'); },
  OffscreenCanvas: function (w, h) { const c = makeEl('canvas'); c.width = w; c.height = h; return c; },
  Path2D: function () { return { addPath() {}, moveTo() {}, lineTo() {}, arc() {}, closePath() {}, rect() {} }; },
  DOMParser: function () { return { parseFromString: () => doc }; },
  MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
  ResizeObserver: function () { return { observe() {}, unobserve() {}, disconnect() {} }; },
  IntersectionObserver: function () { return { observe() {}, unobserve() {}, disconnect() {} }; },
  alert() {}, confirm() { return true; }, prompt() { return '圣诞快乐'; },
  scrollTo() {}, open() { return null; },
  URL: global.URL, Blob: global.Blob,
};
win.window = win; win.self = win; win.top = win; win.parent = win; win.globalThis = win;
win.console = console;
win.performance = (typeof performance !== 'undefined') ? performance : { now: () => Date.now() };
win.requestIdleCallback = (cb) => setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 10 }), 1);
win.cancelIdleCallback = (id) => clearTimeout(id);

const sandbox = Object.assign(Object.create(null), win);
vm.createContext(sandbox);

const errors = [];
function run(label, fn) {
  try { fn(); return true; }
  catch (e) { errors.push(`${label}: ${e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`); return false; }
}

scripts.forEach((code, i) => {
  run(`脚本${i + 1} 顶层执行`, () => vm.runInContext(code, sandbox, { filename: `${path.basename(file)}#${i + 1}`, timeout: 8000 }));
});

function pump(n) {
  for (let s = 0; s < n; s++) {
    const q = rafQueue; rafQueue = [];
    for (const fn of q) run(`第${s + 1}帧`, () => fn(win.performance.now()));
  }
}
pump(40);

/* 给 range / checkbox 赋一个真实范围内的值，模拟用户拉动滑杆 */
function setRangeValue(el, frac) {
  const min = parseFloat(el.min !== undefined ? el.min : 0);
  const max = parseFloat(el.max !== undefined ? el.max : 100);
  const lo = isNaN(min) ? 0 : min, hi = isNaN(max) ? 100 : max;
  el.value = String(Math.round((lo + (hi - lo) * frac) * 100) / 100);
}
const ranges = all.filter((e) => e.tagName === 'INPUT' && (e.type === 'range' || (!e.type && e.min !== undefined)));
const checks = all.filter((e) => e.tagName === 'INPUT' && e.type === 'checkbox');
const texts = all.filter((e) => e.tagName === 'INPUT' || e.tagName === 'TEXTAREA');
const selects = all.filter((e) => e.tagName === 'SELECT');

const evs = [
  ['pointerdown', {}], ['pointermove', {}], ['pointerup', {}], ['pointercancel', {}],
  ['pointerdown', { clientX: 300, clientY: 200, button: 2 }],
  ['contextmenu', {}], ['click', {}], ['dblclick', {}],
  ['mousedown', {}], ['mousemove', {}], ['mouseup', {}],
  ['touchstart', {}], ['touchmove', {}], ['touchend', {}],
  ['wheel', { deltaY: -120 }], ['wheel', { deltaY: 120 }],
  ['keydown', { key: ' ', code: 'Space' }],
  ['keydown', { key: 'ArrowLeft' }], ['keydown', { key: 'ArrowRight' }], ['keydown', { key: 'ArrowUp' }], ['keydown', { key: 'ArrowDown' }],
  ['keydown', { key: 'Enter' }], ['keydown', { key: 'Escape' }], ['keydown', { key: 'Tab' }],
  ['keydown', { key: 'r' }], ['keydown', { key: 'z' }], ['keydown', { key: 'm' }], ['keydown', { key: 's' }],
  ['keydown', { key: 'd' }], ['keydown', { key: 'c' }], ['keydown', { key: '1' }], ['keydown', { key: '5' }],
  ['keydown', { key: 'a' }], ['keydown', { key: 'A', shiftKey: true }],
  ['keyup', { key: 'ArrowLeft' }], ['keypress', { key: 'Enter' }],
  ['resize', {}], ['orientationchange', {}], ['blur', {}], ['focus', {}],
  ['visibilitychange', {}], ['scroll', {}], ['selectstart', {}], ['dragstart', {}],
  ['gamepadconnected', {}],
];
for (const [type, extra] of evs) {
  for (const el of [doc, win, ...all, doc.body, sandbox.document.body]) {
    run(`事件 ${type}`, () => fire(el, Object.assign({ type }, extra)));
  }
  pump(4);
}

/* 拉动所有滑杆到最小 / 中间 / 最大，触发 input + change */
for (const frac of [0, 0.5, 1]) {
  for (const el of ranges) {
    run(`滑杆 ${el.id || '?'} = ${frac}`, () => {
      setRangeValue(el, frac);
      fire(el, { type: 'input' }); fire(el, { type: 'change' });
    });
  }
  pump(8);
}
for (const el of checks) {
  run(`勾选 ${el.id || '?'}`, () => { el.checked = !el.checked; fire(el, { type: 'change' }); fire(el, { type: 'click' }); });
}
for (const el of texts) {
  run(`输入 ${el.id || '?'}`, () => { el.value = '圣诞快乐 Merry Christmas'; fire(el, { type: 'input' }); fire(el, { type: 'change' }); fire(el, { type: 'keydown', key: 'Enter' }); });
}
for (const el of selects) {
  run(`选择 ${el.id || '?'}`, () => { fire(el, { type: 'change' }); });
}
/* 再点一遍所有按钮和可点击元素 */
for (const el of all.filter((e) => e.tagName === 'BUTTON' || e.tagName === 'A' || e._classes.size)) {
  run(`点击 ${el.tagName}#${el.id || [...el._classes].join('.')}`, () => fire(el, { type: 'click' }));
  run(`指针 ${el.tagName}#${el.id}`, () => { fire(el, { type: 'pointerdown' }); fire(el, { type: 'pointermove' }); fire(el, { type: 'pointerup' }); });
}
pump(80);

try { fs.writeFileSync(path.join(os.tmpdir(), 'smoke-store.json'), JSON.stringify(store)); } catch (e) {}

const name = path.basename(file);
if (errors.length) {
  console.log(`\n=== ${name}  运行时 ${errors.length} 处异常 ===`);
  const seen = new Set();
  for (const e of errors) {
    const key = e.slice(0, 150);
    if (seen.has(key)) continue;
    seen.add(key);
    console.log('   ! ' + e.slice(0, 320));
    if (seen.size >= 15) { console.log(`   ... 另有 ${errors.length - seen.size} 条`); break; }
  }
  process.exitCode = 1;
} else {
  console.log(`\n=== ${name}  运行时冒烟通过（${evs.length} 类事件 + ${ranges.length} 滑杆 + ${all.length} 元素） ===`);
}
