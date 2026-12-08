import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Voice } from './voice.js';

/* ============================================================
   基本設定
   ============================================================ */
const $ = s => document.querySelector(s);
const T = 0.76;                      // 主機板上表面高度（1 單位 = 1 公分）
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeInOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const isTouch = matchMedia('(pointer: coarse)').matches;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const isMobile = isTouch || Math.min(screen.width, screen.height) < 600;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let quality = 'auto';
try { quality = localStorage.getItem('mb3d.quality') || 'auto'; } catch { /* 忽略 */ }
let prScale = 1;   // 自動畫質：依效能動態調整解析度
function maxPR() { return quality === 'high' ? 2 : quality === 'low' ? 1 : (isMobile ? 1.5 : 2); }
function applyPR() { renderer.setPixelRatio(Math.max(.75, Math.min(devicePixelRatio, maxPR()) * prScale)); }
applyPR();
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1220);
scene.fog = new THREE.Fog(0x0b1220, 130, 280);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 600);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 5;
controls.maxDistance = 150;
controls.maxPolarAngle = Math.PI * 0.485;
controls.zoomSpeed = 1.1;
controls.rotateSpeed = isTouch ? 0.75 : 0.9;

// 燈光
scene.add(new THREE.HemisphereLight(0xc6dcff, 0x1d150c, 0.55));
const key = new THREE.DirectionalLight(0xfff4e6, 2.3);
key.position.set(22, 48, 28);
key.castShadow = true;
key.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 5, far: 130 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.03;
scene.add(key);
renderer.shadowMap.autoUpdate = false;   // 只在畫面有變動時更新陰影，節省效能
function applyQuality() { key.castShadow = quality !== 'low'; renderer.shadowMap.needsUpdate = true; prScale = 1; applyPR(); }
applyQuality();
const rim = new THREE.DirectionalLight(0x7fb2ff, 0.9);
rim.position.set(-35, 22, -30);
scene.add(rim);

/* ============================================================
   材質與幾何輔助
   ============================================================ */
const std = (color, roughness = .5, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const M = {
  pcbSide: std(0x0c1510, .7, .1),
  plastic: std(0x1b1c1f, .55),
  slot: std(0x1f2023, .5),
  slotGray: std(0x9aa0a8, .5),
  metal: std(0xcfd3d9, .26, .95),
  alu: std(0xb4bcc6, .3, .9),
  darkAlu: std(0x2e333a, .36, .78),
  accent: std(0x2bb7ff, .3, .5, { emissive: 0x0b5d8f, emissiveIntensity: .7 }),
  gold: std(0xe0b045, .25, 1),
  copper: std(0xc8784a, .28, 1),
  chip: std(0x0f1012, .35, .25),
  sub: std(0x24683f, .5, .1),
  choke: std(0x3d4047, .42, .65),
  cap: std(0x2b2535, .3, .6),
  white: std(0xe9e9e9, .6),
  fan: std(0x24272d, .5, .1),
  blade: std(0x3a4049, .45, .1),
  ramPcb: std(0x163f2b, .6),
  ramSpr: std(0x23272d, .32, .82),
  gpuPcb: std(0x10261c, .6),
  shroud: std(0x1d2026, .42, .45),
  psu: std(0x1a1c20, .45, .65),
  ioShroud: std(0x2b2f36, .38, .72),
  brass: std(0xbb9c55, .35, 1),
  blue: std(0x1f62d6, .45), red: std(0xc62a2a, .45), green: std(0x23a35a, .45), pink: std(0xe36fa5, .45),
  yellow: std(0xf2c400, .45), orange: std(0xf07b1d, .45), purple: std(0x8a4fd1, .45), black: std(0x111214, .6), gray: std(0x7d8590, .5),
  paste: std(0x9aa0a6, .8, .2),
  rubber: std(0x0d0d0e, .85),
};
const gCache = new Map();
const B = (w, h, d) => { const k = `b${w},${h},${d}`; if (!gCache.has(k)) gCache.set(k, new THREE.BoxGeometry(w, h, d)); return gCache.get(k); };
const C = (r, h, seg = 24, r2) => { const k = `c${r},${h},${seg},${r2}`; if (!gCache.has(k)) gCache.set(k, new THREE.CylinderGeometry(r2 ?? r, r, h, seg)); return gCache.get(k); };
function add(parent, geo, mat, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
}
const box = (p, w, h, d, mat, x, y, z) => add(p, B(w, h, d), mat, x, y, z);
const cyl = (p, r, h, mat, x, y, z, seg = 24) => add(p, C(r, h, seg), mat, x, y, z);
function tube(parent, pts, r, mat, seg = 64) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  return add(parent, new THREE.TubeGeometry(curve, seg, r, 8, false), mat);
}
function ledMat(color) { return std(0x1a1a1a, .4, 0, { emissive: color, emissiveIntensity: 0 }); }
function group(parent = scene, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

/* ============================================================
   貼圖（程式產生，不需外部圖檔）
   ============================================================ */
function makePCBTexture() {
  const W = 2048, H = Math.round(2048 * 24.4 / 30.5);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const px = x => (x + 15.25) / 30.5 * W, pz = z => (z + 12.2) / 24.4 * H, s = v => v / 30.5 * W;
  const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, '#16231d'); grd.addColorStop(1, '#101a15');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const r = rng(11);
  // 隨機走線
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let i = 0; i < 520; i++) {
    let x = r() * W, y = r() * H;
    g.strokeStyle = `rgba(${60 + r() * 30},${110 + r() * 40},${85 + r() * 20},${.28 + r() * .3})`;
    g.lineWidth = 1.2 + r() * 2.6;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      const len = 30 + r() * 200, d = Math.floor(r() * 8) * Math.PI / 4;
      x += Math.cos(d) * len; y += Math.sin(d) * len; g.lineTo(x, y);
    }
    g.stroke();
  }
  // 匯流排走線束：CPU→記憶體、CPU→PCIe、CPU→M.2、晶片組
  const bundle = (n, f) => { for (let i = 0; i < n; i++) { g.beginPath(); f(i); g.stroke(); } };
  g.strokeStyle = 'rgba(120,190,150,.55)'; g.lineWidth = 2.2;
  bundle(30, i => { const z = -9.6 + i * 0.2; g.moveTo(px(-0.3), pz(z)); g.lineTo(px(2.4), pz(z)); g.lineTo(px(3.4), pz(z + (i % 2 ? .3 : -.3))); g.lineTo(px(4.3), pz(z + (i % 2 ? .3 : -.3))); });
  bundle(20, i => { const x = -7.5 + i * 0.18; g.moveTo(px(x), pz(-3)); g.lineTo(px(x), pz(-1.2)); g.lineTo(px(x - .6), pz(-0.6)); g.lineTo(px(x - .6), pz(2.2)); });
  bundle(14, i => { const z = 6.6 + i * 0.16; g.moveTo(px(2.8), pz(z)); g.lineTo(px(-0.2), pz(z)); g.lineTo(px(-1.2), pz(z - 1)); });
  bundle(10, i => { const x = 3.4 + i * 0.18; g.moveTo(px(x), pz(5.2)); g.lineTo(px(x), pz(3)); g.lineTo(px(x - 2), pz(1)); g.lineTo(px(x - 2), pz(-2)); });
  // 元件框線
  g.strokeStyle = 'rgba(235,240,235,.7)'; g.lineWidth = 3;
  const rect = (x0, z0, x1, z1) => g.strokeRect(px(x0), pz(z0), px(x1) - px(x0), pz(z1) - pz(z0));
  rect(-5.9, -9.2, -0.1, -2.8); rect(-10.1, -0.9, -1.1, 1.7); rect(-4.3, 6.8, -1.7, 9.2); rect(2.6, 5.2, 7.4, 9.8);
  // 絲印文字
  g.fillStyle = 'rgba(236,240,236,.9)'; g.textBaseline = 'middle';
  const text = (t, x, z, size = .5, rot = 0, align = 'left') => { g.save(); g.translate(px(x), pz(z)); g.rotate(rot); g.font = `bold ${s(size)}px "Microsoft JhengHei", sans-serif`; g.textAlign = align; g.fillText(t, 0, 0); g.restore(); };
  ['DDR5_A1', 'DDR5_A2', 'DDR5_B1', 'DDR5_B2'].forEach((t, i) => text(t, [4.6, 5.6, 6.9, 7.9][i] + .2, 3.3, .42, -Math.PI / 2));
  text('PCIEX16_1  (CPU)', -10.4, 1.95, .48); text('PCIEX1_1', -10.4, 5.75, .42); text('PCIEX16_2  (PCH x4)', -10.4, 9.95, .48);
  text('M.2_1  2280  PCIe 4.0 x4', -9.6, -1.25, .42); text('CPU_FAN', 0.9, -10.3, .38); text('EPS_8P', -11.3, -10.3, .38);
  text('ATX_24P', 12.0, -6.6, .42); text('SATA6G_1-6', 12.4, 10.4, .4); text('BAT  CR2032', -5.6, 9.6, .4); text('BIOS', -1.4, 8.6, .38);
  text('F_PANEL', 10.6, 10.8, .4); text('F_USB3', 6.4, 10.8, .4); text('HD_AUDIO', -14.6, 11.3, .4); text('CHA_FAN1', 9.2, -11.6, .38);
  text('Q-LED', 11.0, -0.9, .36);
  text('EDU-ATX 教學主機板', -14.6, 0.2, .7); text('REV 1.0   ATX 30.5 × 24.4 cm', -14.6, 0.95, .38);
  text('▲ 對準記號', -5.7, -2.4, .34);
  // 音效區隔線
  g.strokeStyle = 'rgba(200,220,200,.35)'; g.setLineDash([12, 8]); g.lineWidth = 3;
  g.beginPath(); g.moveTo(px(-15.2), pz(4.8)); g.lineTo(px(-11.2), pz(4.8)); g.lineTo(px(-11.2), pz(12.1)); g.stroke(); g.setLineDash([]);
  // 螺絲孔
  HOLES.forEach(([x, z]) => {
    g.fillStyle = '#c9a54d'; g.beginPath(); g.arc(px(x), pz(z), s(.5), 0, 7); g.fill();
    g.fillStyle = '#0b0f0d'; g.beginPath(); g.arc(px(x), pz(z), s(.22), 0, 7); g.fill();
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}
function makeWoodTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d');
  g.fillStyle = '#4a3423'; g.fillRect(0, 0, 1024, 1024);
  const r = rng(3);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(${30 + r() * 40},${18 + r() * 25},${8 + r() * 14},${.15 + r() * .25})`;
    g.lineWidth = 1 + r() * 4; const y = r() * 1024;
    g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 180 + i) * 6 + (r() - .5) * 3); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.anisotropy = 8; return t;
}
function makeMatTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 846; const g = cv.getContext('2d');
  g.fillStyle = '#26394d'; g.fillRect(0, 0, 1024, 846);
  g.strokeStyle = 'rgba(160,200,240,.13)'; g.lineWidth = 2;
  for (let x = 0; x < 1024; x += 44) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 846); g.stroke(); }
  for (let y = 0; y < 846; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.fillStyle = 'rgba(200,225,255,.35)'; g.font = 'bold 26px "Microsoft JhengHei", sans-serif';
  g.fillText('防靜電工作墊  ESD SAFE  ⏚', 30, 820);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function labelTexture(lines, w = 512, h = 256, bg = '#e8e8e8', fg = '#111') {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textBaseline = 'middle';
  lines.forEach(([t, size, y, bold]) => { g.font = `${bold ? 'bold ' : ''}${size}px "Microsoft JhengHei", sans-serif`; g.fillText(t, 24, y); });
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; return tx;
}

/* ============================================================
   場景：桌面、主機板
   ============================================================ */
const HOLES = [[-13.4, -10.6], [9.6, -10.6], [13.8, -10.6], [-13.4, 1.2], [9.6, 1.2], [13.8, 1.2], [-13.4, 11.2], [0.8, 11.2], [13.8, 11.2]];

const desk = add(scene, new THREE.PlaneGeometry(240, 170), std(0xffffff, .72, 0, { map: makeWoodTexture() }), 0, 0, 0, false);
desk.rotation.x = -Math.PI / 2;
const esd = add(scene, new THREE.PlaneGeometry(48, 39.6), std(0xffffff, .9, 0, { map: makeMatTexture() }), 0, 0.03, 0.8, false);
esd.rotation.x = -Math.PI / 2;

const boardG = group();
box(boardG, 30.5, 0.16, 24.4, M.pcbSide, 0, T - 0.08, 0);
const pcbTop = add(boardG, new THREE.PlaneGeometry(30.5, 24.4), std(0xffffff, .55, .15, { map: makePCBTexture() }), 0, T + 0.002, 0, false);
pcbTop.rotation.x = -Math.PI / 2;
HOLES.forEach(([x, z]) => { cyl(boardG, .32, T - .16, M.brass, x, (T - .16) / 2, z, 12); cyl(boardG, .38, .12, M.metal, x, T + .06, z, 16); });

// 小型 SMD 元件點綴
(function smd() {
  const keep = [[-6.5, -12, 2, -2.6], [-11.4, -10.2, -8.2, -2], [-15.3, -12.2, -11.7, -1], [3.9, -12, 8.5, 2.4], [12.8, -6.6, 14.6, -0.5],
    [-10.9, 1.9, -1, 3.3], [-10.2, -1, -1.2, 1.8], [-10.9, 5.8, -7.8, 7], [-10.9, 10, -1, 11.2], [-5.4, 6.6, -2.6, 9.4], [2.6, 5.2, 7.4, 9.8],
    [12.9, 5.5, 14.6, 10], [10.6, 11, 12.5, 12.2], [10.8, -0.6, 12.4, 1.6], [-14.6, 7, -10.8, 9]];
  const r = rng(21), dummy = new THREE.Object3D(), N = 520;
  const inst = new THREE.InstancedMesh(B(.22, .07, .12), M.chip, N), inst2 = new THREE.InstancedMesh(B(.18, .07, .1), std(0x8a6d3b, .5, .3), N);
  let a = 0, b = 0, tries = 0;
  while ((a < N || b < N) && tries++ < 8000) {
    const x = -15 + r() * 30, z = -12 + r() * 24;
    if (keep.some(k => x > k[0] && x < k[2] && z > k[1] && z < k[3])) continue;
    dummy.position.set(x, T + .035, z); dummy.rotation.y = r() < .5 ? 0 : Math.PI / 2; dummy.updateMatrix();
    if (r() < .5 && a < N) inst.setMatrixAt(a++, dummy.matrix); else if (b < N) inst2.setMatrixAt(b++, dummy.matrix);
  }
  inst.count = a; inst2.count = b; boardG.add(inst, inst2);
})();

// 音效晶片與音效電容、風扇排針、Debug LED（裝飾/指示）
box(boardG, 1.0, .12, 1.0, M.chip, -12.6, T + .06, 8);
[[-13.8, 6], [-13.8, 7], [-12.8, 6], [-11.8, 6.3]].forEach(([x, z]) => { cyl(boardG, .32, .75, M.yellow, x, T + .37, z, 16); });
function header(parent, x, z, cols, rows = 1, color = M.plastic) {
  box(parent, cols * .254 + .1, .3, rows * .254 + .1, color, x, T + .15, z);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) box(parent, .06, .55, .06, M.gold, x - (cols - 1) * .127 + i * .254, T + .45, z - (rows - 1) * .127 + j * .254);
}
header(boardG, 1.4, -10.2, 4); header(boardG, 9.4, -11.2, 4); header(boardG, 7.0, 11.5, 10, 2, M.blue);
const DBG = {};
[['CPU', 0xff3b3b], ['DRAM', 0xffc61a], ['VGA', 0xffffff], ['BOOT', 0x31e38b]].forEach(([k, c], i) => {
  const mm = ledMat(c); const m = box(boardG, .32, .16, .22, mm, 11.6, T + .08, -0.2 + i * .45); m.userData.noClone = true; DBG[k] = mm;
});

// 桌上小道具：螺絲起子、散熱膏
(function props() {
  const sd = group(scene, -22, 0.6, 13); sd.rotation.y = 0.5;
  add(sd, C(.55, 4.2, 16), M.orange, 0, 0, 0).rotation.z = Math.PI / 2;
  add(sd, C(.58, 1.2, 16), M.black, -1.9, 0, 0).rotation.z = Math.PI / 2;
  add(sd, C(.12, 5, 8), M.metal, 4.6, 0, 0).rotation.z = Math.PI / 2;
  const tp = group(scene, -24, .45, 6); tp.rotation.y = -0.3;
  add(tp, C(.45, 5, 16), M.gray, 0, 0, 0).rotation.z = Math.PI / 2;
  add(tp, C(.15, .9, 10, .45), M.gray, 2.9, 0, 0).rotation.z = -Math.PI / 2;
  add(tp, C(.5, .3, 16), M.white, -2.6, 0, 0).rotation.z = Math.PI / 2;
})();

/* ============================================================
   互動零件
   ============================================================ */
const items = {};     // id -> { def, group, mats }
const parts = {};     // 可移動零件
const fans = {};      // 風扇轉子
const flags = {};
function part(name, obj, ex = 0, axis = 'y') { parts[name] = { obj, base: obj.position[axis], axis, off: 0, ex }; return obj; }

// ---- 1. CPU 與散熱器 ----
let cpuLever;
(function buildCPU() {
  const g = group(scene, -3, T, -6); items.cpu = { group: g };
  box(g, 5.2, .35, 5.8, M.plastic, 0, .175, 0);
  box(g, 4.9, .07, .5, M.metal, 0, .38, 2.5); box(g, 4.9, .07, .5, M.metal, 0, .38, -2.5);
  box(g, .5, .07, 4.6, M.metal, 2.2, .38, 0); box(g, .5, .07, 4.6, M.metal, -2.2, .38, 0);
  cpuLever = group(g, 2.75, .42, 2.7);
  add(cpuLever, C(.07, 5.2, 8), M.metal, 0, 0, -2.6).rotation.x = Math.PI / 2;
  box(cpuLever, .5, .12, .3, M.metal, .22, 0, .05);
  // CPU 本體
  const chip = group(g);
  box(chip, 3.75, .12, 4.5, M.sub, 0, .44, 0);
  box(chip, 3.3, .26, 3.9, M.metal, 0, .63, 0);
  add(chip, C(1.1, .03, 24), M.paste, 0, .775, 0);
  part('cpuChip', chip, 4);
  // 散熱器（下吹式）
  const cool = group(g);
  box(cool, 4, .4, 4, M.copper, 0, .98, 0);
  const finGeo = B(.06, 2.6, 8.4), fins = new THREE.InstancedMesh(finGeo, M.alu, 36), d = new THREE.Object3D();
  for (let i = 0; i < 36; i++) { d.position.set(-4.2 + i * 8.4 / 35, 2.6, 0); d.updateMatrix(); fins.setMatrixAt(i, d.matrix); }
  fins.castShadow = true; fins.receiveShadow = true; fins.userData.glow = 'heat'; cool.add(fins);
  [-1.2, -.4, .4, 1.2].forEach((x, i) => {
    const zs = i < 2 ? 1 : -1;
    tube(cool, [[x, 1.05, 0], [x, 1.15, zs * 2.6], [x, 1.9, zs * 4.45], [x, 3.4, zs * 4.45], [x, 3.75, zs * 3.6]], .26, M.copper, 32);
  });
  // 風扇
  box(cool, 9, .9, .5, M.fan, 0, 4.45, 4.25); box(cool, 9, .9, .5, M.fan, 0, 4.45, -4.25);
  box(cool, .5, .9, 8, M.fan, 4.25, 4.45, 0); box(cool, .5, .9, 8, M.fan, -4.25, 4.45, 0);
  const ring = add(cool, new THREE.TorusGeometry(4.05, .22, 8, 48), M.fan, 0, 4.45, 0); ring.rotation.x = Math.PI / 2;
  const rotor = group(cool, 0, 4.45, 0);
  cyl(rotor, 1.35, .8, M.fan, 0, 0, 0);
  add(rotor, C(.95, .02, 24), M.accent, 0, .41, 0);
  for (let i = 0; i < 9; i++) {
    const p = group(rotor); p.rotation.y = i * Math.PI * 2 / 9;
    const bl = box(p, 2.75, .05, 1.45, M.blade, 2.65, 0, 0); bl.rotation.x = .42; bl.rotation.y = .18;
  }
  fans.cpu = rotor;
  part('cooler', cool, 9);
})();

// ---- 2. 記憶體 ----
const RAMX = [4.6, 5.6, 6.9, 7.9], latches = [];
const ramRGB = [];
(function buildRAM() {
  const g = group(); items.ram = { group: g };
  RAMX.forEach((x, i) => {
    const sm = i % 2 ? M.slotGray : M.slot;
    box(g, .75, .9, 13.3, sm, x, T + .45, -4.5);
    box(g, .2, .05, 13, M.chip, x, T + .905, -4.5);
    const ls = [];
    [-1, 1].forEach(end => {
      const p = group(g, x, T + .15, -4.5 + end * 6.85);
      box(p, .7, 1.25, .4, sm, 0, .62, end * .12);
      ls.push({ p, end });
    });
    latches.push(ls);
    const mod = group(g, x, 0, -4.5);
    box(mod, .1, 3.1, 13.3, M.ramPcb, 0, T + .3 + 1.55, 0);
    box(mod, .11, .3, 12.9, M.gold, 0, T + .5, 0);
    box(mod, .1, 2.75, 13.4, M.ramSpr, .13, T + 2.05, 0); box(mod, .1, 2.75, 13.4, M.ramSpr, -.13, T + 2.05, 0);
    const rgbM = std(0xffffff, .3, 0, { emissive: 0x39c6ff, emissiveIntensity: 0, transparent: true, opacity: .9 });
    const bar = box(mod, .36, .3, 13.4, rgbM, 0, T + 3.55, 0); bar.userData.noClone = true; ramRGB.push(rgbM);
    part('ram' + i, mod, 6);
  });
})();

// ---- 3. VRM 供電模組 ----
const vrmHeat = {};
(function buildVRM() {
  const g = group(); items.vrm = { group: g };
  for (let i = 0; i < 8; i++) { const c = box(g, .9, .75, .9, M.choke, -7.6 + i * 1.1, T + .375, -9.4); c.userData.glow = 'vrm'; }
  for (let i = 0; i < 6; i++) { const c = box(g, .9, .75, .9, M.choke, -8.9, T + .375, -8.2 + i * 1.1); c.userData.glow = 'vrm'; }
  for (let i = 0; i < 8; i++) box(g, .7, .2, .55, M.chip, -7.6 + i * 1.1, T + .1, -10.9);
  for (let i = 0; i < 6; i++) box(g, .55, .2, .7, M.chip, -10.4, T + .1, -8.2 + i * 1.1);
  for (let i = 0; i < 4; i++) { cyl(g, .3, .8, M.cap, -7.6, T + .4, -7.4 + i * .9, 16); }
  const hs = group(g);
  box(hs, 10.2, 1.5, 1.4, M.darkAlu, -3.6, T + .95, -11.0);
  box(hs, 1.4, 1.5, 7.2, M.darkAlu, -10.4, T + .95, -6.0);
  for (let i = 0; i < 12; i++) box(hs, .3, .3, 1.4, M.darkAlu, -8.4 + i * .85, T + 1.85, -11.0);
  for (let i = 0; i < 8; i++) box(hs, 1.4, .3, .3, M.darkAlu, -10.4, T + 1.85, -9.1 + i * .9);
  box(hs, 10.2, .08, .25, M.accent, -3.6, T + 1.72, -10.25);
  box(hs, .25, .08, 7.2, M.accent, -9.65, T + 1.72, -6.0);
  part('vrmHeat', hs, 3);
})();

// ---- 4. 電源接頭 24-pin / 8-pin ----
(function buildATX() {
  const g = group(); items.atx = { group: g };
  box(g, 1.0, 1.1, 5.4, M.plastic, 13.6, T + .55, -3.5);
  box(g, 1.9, 1.1, .9, M.plastic, -10.2, T + .55, -11.3);
  const plug = group(g);
  box(plug, 1.15, 1.25, 5.5, M.plastic, 13.6, T + 1.7, -3.5);
  box(plug, .3, .5, 1.0, M.plastic, 14.25, T + 1.5, -3.5);
  const cols = [M.yellow, M.red, M.orange, M.black, M.black, M.purple, M.green, M.gray];
  cols.forEach((m, i) => { const z = -5.9 + i * .68; tube(plug, [[13.6, T + 2.3, z], [14.4, T + 3.4, z * .6 - 1.4], [15.6, T + 5, -3.5 + (i - 3.5) * .12]], .12, m, 20); });
  tube(plug, [[15.5, T + 5, -3.5], [17.3, 9.6, -4.6], [19.0, 8.2, -5.8], [19.6, 6.0, -6.0]], .55, M.rubber, 40);
  part('atxPlug', plug, 3);
  const eps = group(g);
  box(eps, 2.0, 1.25, 1.0, M.plastic, -10.2, T + 1.7, -11.3);
  [M.yellow, M.yellow, M.black, M.black].forEach((m, i) => tube(eps, [[-10.9 + i * .45, T + 2.3, -11.3], [-10.6 + i * .2, T + 3.6, -12.4], [-10.3, T + 4.5, -13.2]], .11, m, 16));
  tube(eps, [[-10.3, T + 4.5, -13.2], [-9, 8, -15.5], [3, 9.5, -17.5], [15, 9.5, -15], [19.6, 6.0, -9.5]], .38, M.rubber, 60);
  part('epsPlug', eps, 3);
})();

// ---- 5. 電源供應器 ----
let psuSwitch, psuLed;
(function buildPSU() {
  const g = group(scene, 26.5, 0, -6); items.psu = { group: g };
  box(g, 14, 8.6, 15, M.psu, 0, 4.3, 0);
  box(g, 14.1, .25, 15.1, M.darkAlu, 0, 8.55, 0);
  [5.6, 4.4, 3.2, 2.0].forEach(r => { const t = add(g, new THREE.TorusGeometry(r, .09, 6, 64), M.metal, 0, 8.72, 0); t.rotation.x = Math.PI / 2; });
  box(g, 11.4, .1, .14, M.metal, 0, 8.74, 0); box(g, .14, .1, 11.4, M.metal, 0, 8.74, 0);
  const rotor = group(g, 0, 8.45, 0);
  cyl(rotor, 1.5, .3, M.fan, 0, 0, 0);
  for (let i = 0; i < 7; i++) { const p = group(rotor); p.rotation.y = i * Math.PI * 2 / 7; const bl = box(p, 3.7, .05, 1.8, M.blade, 3.3, 0, 0); bl.rotation.x = .4; }
  fans.psu = rotor;
  const lab = add(g, new THREE.PlaneGeometry(9, 4.5), std(0xffffff, .6, 0, { map: labelTexture([['電源供應器  650W', 46, 70, true], ['ATX 3.0　80 PLUS 金牌', 34, 135], ['AC 100–240V ～  DC +12V / +5V / +3.3V', 24, 200]], 512, 256, '#1f2329', '#e8edf2') }), -3, 4.5, 7.52, false);
  lab.position.z = 7.51; lab.position.x = 0;
  // 背面：主開關與 AC 插座
  box(g, .2, 2.6, 4.2, M.black, 7.1, 4.3, 3.5);
  psuSwitch = group(g, 7.25, 4.3, 4.6);
  box(psuSwitch, .5, 1.1, .8, M.red, 0, 0, 0);
  box(g, .3, 1.8, 2.2, M.black, 7.15, 4.3, 2.5);
  tube(g, [[7.3, 4.3, 2.5], [9.5, 3.5, 2.5], [12, 0.4, 4], [18, 0.3, 12]], .35, M.rubber, 40);
  psuLed = ledMat(0x31e38b); const l = box(g, .1, .3, .3, psuLed, 7.1, 6.8, 3.5); l.userData.noClone = true;
})();

// ---- 6. PCIe 與顯示卡 ----
let gpuRGB;
(function buildPCIe() {
  const g = group(); items.pcie = { group: g };
  box(g, 8.95, .95, .95, M.metal, -6.05, T + .47, 2.6);
  box(g, 8.8, .06, .3, M.chip, -6.05, T + .96, 2.6);
  box(g, .45, 1.0, .9, M.slot, -1.35, T + .5, 2.6);
  box(g, 2.5, .9, .85, M.slot, -9.25, T + .45, 6.4);
  box(g, 8.9, .9, .85, M.slotGray, -6.05, T + .45, 10.6);
  const gpu = group(g, 0, T, 2.6);
  box(gpu, 22.6, 10.5, .16, M.gpuPcb, -4.3, 5.7, 0);
  box(gpu, 8.5, .6, .18, M.gold, -6.05, .7, 0);
  box(gpu, 22, 10, .12, M.darkAlu, -4.3, 5.8, -.2);
  box(gpu, 21.6, 9.4, 3.0, M.shroud, -4.0, 5.9, 1.65);
  box(gpu, 21.6, .25, 3.05, M.darkAlu, -4.0, 10.6, 1.65);
  // 散熱鰭片露出（上緣）
  const fins = new THREE.InstancedMesh(B(.06, 1.1, 2.6), M.alu, 60), d = new THREE.Object3D();
  for (let i = 0; i < 60; i++) { d.position.set(-14.4 + i * .345, 11.1, 1.6); d.updateMatrix(); fins.setMatrixAt(i, d.matrix); }
  fins.castShadow = true; gpu.add(fins);
  gpuRGB = std(0xffffff, .3, 0, { emissive: 0x39c6ff, emissiveIntensity: 0 });
  const strip = box(gpu, 18, .18, .2, gpuRGB, -4.5, 1.35, 3.2); strip.userData.noClone = true;
  [-10.5, -1.0].forEach((cx, k) => {
    const rg = add(gpu, new THREE.TorusGeometry(4.1, .28, 8, 48), M.darkAlu, cx, 5.9, 3.2);
    const rotor = group(gpu, cx, 5.9, 3.3);
    add(rotor, C(1.25, .45, 24), M.fan, 0, 0, 0).rotation.x = Math.PI / 2;
    add(rotor, C(.9, .02, 24), M.accent, 0, 0, .24).rotation.x = Math.PI / 2;
    for (let i = 0; i < 9; i++) { const p = group(rotor); p.rotation.z = i * Math.PI * 2 / 9; const bl = box(p, 2.8, 1.35, .05, M.blade, 2.45, 0, 0); bl.rotation.x = .45; }
    fans['gpu' + k] = rotor;
  });
  box(gpu, .12, 12, 2.0, M.metal, -15.65, 5.3, .9);
  [[2.2, .7], [4.2, .7], [6.2, .7], [8.4, .9]].forEach(([y, w]) => box(gpu, .3, w, 1.4, M.black, -15.8, y, .9));
  box(gpu, 2.0, .8, 1.0, M.plastic, 3, 11.3, .2);
  part('gpu', gpu, 9);
})();

// ---- 7. M.2 SSD ----
(function buildM2() {
  const g = group(); items.m2 = { group: g };
  box(g, .6, .45, 2.4, M.plastic, -9.7, T + .22, .4);
  cyl(g, .2, .3, M.brass, -1.6, T + .15, .4, 12);
  const ssd = group(g);
  box(ssd, 8, .08, 2.2, std(0x0c2a1b, .6), -5.6, T + .34, .4);
  box(ssd, 1.4, .12, 1.4, M.chip, -8.0, T + .44, .4);
  box(ssd, 2.1, .12, 1.6, M.chip, -5.5, T + .44, .4);
  box(ssd, 2.1, .12, 1.6, M.chip, -3.1, T + .44, .4);
  cyl(ssd, .26, .1, M.metal, -1.6, T + .42, .4, 12);
  part('ssd', ssd, 2.5);
  const hs = group(g);
  box(hs, 8.4, .4, 2.4, M.darkAlu, -5.6, T + .72, .4);
  for (let j = 0; j < 5; j++) box(hs, 8.4, .14, .18, M.darkAlu, -5.6, T + .98, -.4 + j * .4);
  box(hs, 2.2, .03, 1.2, M.accent, -8.2, T + .935, .4);
  part('m2Heat', hs, 4.5);
})();

// ---- 8. 晶片組 ----
(function buildPCH() {
  const g = group(); items.pch = { group: g };
  box(g, 2.2, .14, 2.2, M.chip, 5, T + .07, 7.5);
  const hs = group(g);
  box(hs, 4.2, .55, 4.2, M.darkAlu, 5, T + .42, 7.5);
  for (let i = 0; i < 6; i++) box(hs, 4.2, .25, .3, M.darkAlu, 5, T + .82, 5.7 + i * .72);
  box(hs, 2.6, .05, 2.6, M.accent, 5, T + .96, 7.5);
  part('pchHeat', hs, 3);
})();

// ---- 9. SATA ----
(function buildSATA() {
  const g = group(); items.sata = { group: g };
  for (let i = 0; i < 3; i++) for (let l = 0; l < 2; l++) {
    box(g, 1.1, .5, 1.0, M.plastic, 13.75, T + .25 + l * .55, 6.3 + i * 1.3);
    box(g, .05, .22, .7, M.chip, 14.31, T + .25 + l * .55, 6.3 + i * 1.3);
  }
  const plug = group(g);
  box(plug, 1.3, .48, .95, M.red, 14.95, T + .25, 6.3);
  tube(plug, [[15.6, T + .25, 6.3], [17, .9, 6.8], [19, .35, 8.4], [21.5, .35, 9.5]], .16, M.red, 30);
  part('sataPlug', plug, 1.5);
  // 2.5 吋 SSD 放在桌上
  const drv = group(scene, 25.5, 0, 10.5); drv.rotation.y = -0.2; g.add(drv); drv.position.set(25.5, 0, 10.5);
  box(drv, 7, .7, 10, M.darkAlu, 0, .35, 0);
  const lt = add(drv, new THREE.PlaneGeometry(6, 6), std(0xffffff, .6, 0, { map: labelTexture([['2.5" SATA SSD', 48, 70, true], ['1 TB', 40, 140], ['SATA III 6Gb/s', 30, 205]], 512, 256, '#d9dde2', '#1a1e24') }), 0, .71, 0, false);
  lt.rotation.x = -Math.PI / 2;
  box(drv, 3.4, .45, .3, M.black, -.9, .35, -5.0);
})();

// ---- 10. 後方 I/O ----
const lanLed = {};
(function buildIO() {
  const g = group(); items.io = { group: g };
  box(g, 3.3, 4.0, 10.8, M.ioShroud, -13.6, T + 2.0, -6.6);
  box(g, 3.32, .08, 10.82, M.accent, -13.6, T + 3.4, -6.6);
  box(g, .08, 4.6, 15.6, M.metal, -15.4, T + 1.8, -6.0);
  const port = (z, y, w, h, m) => box(g, .9, h, w, m, -15.55, T + y, z);
  port(-11.2, .75, 1.35, .55, M.black); port(-11.2, 1.55, 1.35, .55, M.black);
  port(-9.3, .8, 1.5, .55, M.black); port(-9.3, 1.9, 1.7, .55, M.black);
  port(-7.4, .75, 1.35, .55, M.blue); port(-7.4, 1.55, 1.35, .55, M.blue); port(-7.4, 2.45, .9, .32, M.black);
  port(-5.2, 1.0, 1.6, 1.4, M.metal); port(-5.2, 2.25, 1.35, .55, M.blue);
  port(-3.2, .75, 1.35, .55, M.red); port(-3.2, 1.55, 1.35, .55, M.red);
  [[M.blue, .7], [M.green, 1.6], [M.pink, 2.5]].forEach(([m, y]) => add(g, C(.38, .9, 16), m, -15.55, T + y, -1.5).rotation.z = Math.PI / 2);
  lanLed.g = ledMat(0x31e38b); lanLed.o = ledMat(0xff9a1f);
  let a = box(g, .1, .2, .3, lanLed.g, -16.02, T + 1.5, -5.75); a.userData.noClone = true;
  a = box(g, .1, .2, .3, lanLed.o, -16.02, T + 1.5, -4.65); a.userData.noClone = true;
  const plug = group(g);
  box(plug, 1.8, 1.15, 1.4, std(0x2f7fd8, .4, 0, { transparent: true, opacity: .85 }), -16.8, T + 1.0, -5.2);
  tube(plug, [[-17.7, T + 1, -5.2], [-20, 1.2, -5], [-24, .35, -2], [-34, .35, 2]], .28, std(0x2f7fd8, .5), 40);
  part('lanPlug', plug, 1.5, 'x');
})();

// ---- 11. BIOS 晶片與 CMOS 電池 ----
(function buildBIOS() {
  const g = group(); items.bios = { group: g };
  cyl(g, 1.18, .25, M.plastic, -4, T + .12, 8.0, 32);
  const bat = group(g);
  cyl(bat, 1.0, .32, M.metal, -4, T + .4, 8.0, 32);
  add(bat, C(.85, .02, 32), std(0xdfe3e8, .2, 1), -4, T + .57, 8.0);
  part('battery', bat, 2);
  box(g, .6, .18, .55, M.chip, -.9, T + .09, 7.8);
  for (let i = 0; i < 4; i++) { box(g, .08, .06, .18, M.metal, -1.08 + i * .12, T + .03, 7.45); box(g, .08, .06, .18, M.metal, -1.08 + i * .12, T + .03, 8.15); }
  cyl(g, .06, .02, M.white, -1.08, T + .19, 7.62, 8);
})();

// ---- 12. 前面板排針與電源鍵 ----
let pwrBtn, pwrRing;
(function buildFront() {
  const g = group(); items.front = { group: g };
  header(g, 11.5, 11.6, 5, 2);
  [[M.green, 0], [M.red, 1], [M.yellow, 2]].forEach(([m, i]) => box(g, .5, .35, .55, m, 11.08 + i * .5, T + .78, 11.6));
  tube(g, [[11.1, T + .95, 11.6], [11.4, 1.8, 13.3], [11.8, .5, 15.5], [12, .35, 17]], .07, M.green, 30);
  tube(g, [[11.3, T + .95, 11.6], [11.7, 1.8, 13.3], [12.1, .5, 15.5], [12.3, .35, 17]], .07, M.white, 30);
  const cons = group(g, 12, 0, 18.6);
  box(cons, 5, 1.6, 3, M.darkAlu, 0, .8, 0);
  box(cons, 5.02, .06, 3.02, M.accent, 0, 1.58, 0);
  pwrRing = std(0x222222, .4, 0, { emissive: 0x39c6ff, emissiveIntensity: 0 });
  const ringM = add(cons, new THREE.TorusGeometry(.72, .09, 8, 32), pwrRing, 0, 1.64, 0); ringM.rotation.x = Math.PI / 2; ringM.userData.noClone = true;
  pwrBtn = group(cons, 0, 1.6, 0);
  cyl(pwrBtn, .6, .22, M.metal, 0, .1, 0, 32);
  const sym = add(pwrBtn, new THREE.TorusGeometry(.28, .04, 6, 24, Math.PI * 1.6), M.black, 0, .22, 0); sym.rotation.x = -Math.PI / 2; sym.rotation.z = -Math.PI * .3 + Math.PI / 2;
  box(pwrBtn, .06, .02, .32, M.black, 0, .225, -.18);
})();

// ---- 13. 螢幕 ----
const SCR = document.createElement('canvas'); SCR.width = 1024; SCR.height = 576;
const sctx = SCR.getContext('2d');
const screenTex = new THREE.CanvasTexture(SCR); screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 8;
let monLed;
(function buildMonitor() {
  const g = group(scene, 0, 0, -30); items.monitor = { group: g };
  box(g, 14, .5, 8, M.darkAlu, 0, .25, 0);
  box(g, 2.6, 13, 1.2, M.darkAlu, 0, 6.8, -1.3);
  box(g, 46, 27.5, 1.4, M.black, 0, 20, 0);
  box(g, 30, 18, 2.2, M.black, 0, 20, -1.4);
  const scr = add(g, new THREE.PlaneGeometry(44.2, 24.9), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, 20.25, .72, false);
  scr.userData.noClone = true;
  monLed = ledMat(0x39c6ff); const l = box(g, .5, .12, .1, monLed, 20, 6.5, .72); l.userData.noClone = true;
  tube(g, [[0, 14, -2.6], [-6, 8, -3], [-16, 3, 4], [-17.5, 5.3, 30.5], [-16.2, T + 3.5, 33.5]], .25, M.rubber, 60);
})();

/* ============================================================
   導覽員「小晶」
   ============================================================ */
const guide = (function buildGuide() {
  const root = group(scene); root.scale.setScalar(.92);
  const skin = std(0xf3c9a3, .7), suit = std(0x2a64c8, .62), vest = std(0xff8a1f, .55), dark = std(0x23272d, .7), helm = std(0xffd23a, .38, .1);
  const body = group(root);
  const legs = [-1, 1].map(s => { const hip = group(body, s * .42, 3.0, 0); add(hip, C(.3, 2.6, 12, .34), suit, 0, -1.3, 0); box(hip, .62, .38, 1.0, dark, 0, -2.78, .16); return hip; });
  add(body, C(.85, 2.6, 18, .98), suit, 0, 4.25, 0);
  add(body, C(.95, 1.7, 18, 1.02), vest, 0, 4.6, 0);
  add(body, C(1.035, .2, 18), M.white, 0, 4.35, 0);
  box(body, .5, .35, .1, M.accent, .45, 5.0, .99);
  const head = group(body, 0, 6.4, 0);
  add(head, new THREE.SphereGeometry(.85, 24, 18), skin);
  [-.3, .3].forEach(x => add(head, new THREE.SphereGeometry(.1, 10, 8), dark, x, .08, .78));
  const smile = add(head, new THREE.TorusGeometry(.22, .045, 6, 14, Math.PI), dark, 0, -.2, .77); smile.rotation.z = Math.PI;
  const mouth = add(head, new THREE.SphereGeometry(.13, 12, 8), std(0x7a2b2b, .8), 0, -.3, .74); mouth.scale.set(1, .15, .5);
  add(head, new THREE.SphereGeometry(.93, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), helm, 0, .12, 0);
  add(head, C(1.08, .08, 28), helm, 0, .14, .14);
  add(head, C(.15, .1, 8), M.white, 0, 1.0, .1);
  const arms = [-1, 1].map(s => { const sh = group(body, s * 1.12, 5.35, 0); add(sh, C(.2, 2.2, 10, .25), suit, 0, -1.1, 0); add(sh, new THREE.SphereGeometry(.28, 12, 10), skin, 0, -2.3, 0); return sh; });
  return { root, body, legs, arms, head, mouth };
})();
items.guide = { group: guide.root };

/* ============================================================
   零件資料（名稱、用途、重點、鏡頭位置）
   ============================================================ */
const DEFS = [
  { id: 'cpu', name: 'CPU 與散熱器', en: 'CPU Socket & Cooler', anchor: [-3, 7.6, -6], view: { p: [9, 17, 10], t: [-3, 2.5, -6] },
    role: 'CPU（中央處理器）是電腦的運算核心，安裝在主機板的 LGA 插槽上。上方的散熱器與風扇負責把 CPU 運算時產生的熱能帶走。',
    facts: ['LGA 插槽的針腳在主機板上，CPU 底部只有金色接點，安裝時要對準角落的三角形記號。', 'CPU 與散熱器之間要塗散熱膏，填補微小縫隙、幫助導熱。', '溫度太高時 CPU 會自動降頻（Thermal Throttling），超過極限會強制關機保護。'],
    tip: '這裡是電腦的<b>大腦</b>！開機後把負載拉高，看看溫度和風扇轉速怎麼變化。' },
  { id: 'ram', name: '記憶體與 DIMM 插槽', en: 'DDR5 Memory', anchor: [6.25, 5.6, -4.5], view: { p: [20, 14, 7], t: [6.2, 2, -4.5] },
    role: '記憶體（RAM）暫存 CPU 正在使用的程式與資料，存取速度比硬碟快很多，但關機後資料就會消失。',
    facts: ['只插兩條時，建議插在 A2、B2（灰色插槽），組成「雙通道」讓頻寬加倍。', '開機自我測試（POST）偵測不到記憶體時，DRAM 燈會亮並發出嗶聲，開機中止。', '插槽中間有防呆缺口，對準後垂直壓下，兩端卡榫會自動扣上。'],
    tip: '試著把記憶體改成 <b>0 條</b>再開機，看看會卡在哪一步！' },
  { id: 'vrm', name: '供電模組 VRM', en: 'Voltage Regulator Module', anchor: [-9.2, 3.2, -10.2], view: { p: [-17, 13, 3], t: [-6, 1, -8] },
    role: '供電模組（VRM）把電源供應器送來的 12V 轉成 CPU 需要的約 1.0～1.4V 低電壓、大電流，並隨負載即時調整。',
    facts: ['每一組「電感（灰色方塊）＋ MOSFET」稱為一相，相數越多，電流越平穩。', 'CPU 負載越高，VRM 輸出的電流越大、發熱越多，所以上方裝有散熱片。', '場景中電感發出的橘光強度，代表目前送給 CPU 的功率。'],
    tip: '把 CPU 負載調到 100%，注意 <b>VRM 電感</b>會越來越亮。' },
  { id: 'atx', name: '24-pin／8-pin 電源接頭', en: 'ATX 24-pin & EPS 8-pin', anchor: [13.6, 4.2, -3.5], view: { p: [25, 11, 5], t: [13.4, 2, -3.5] },
    role: '24-pin 是主機板的主電源接頭，提供 +12V、+5V、+3.3V 與待機 5VSB；8-pin（EPS）專門供應 CPU 所需的 12V 電力。',
    facts: ['接頭有卡扣與防呆設計，方向錯了插不進去。', '24-pin 中的綠色線（PS_ON）被主機板接地時，電源供應器才會全面送電。', '少插任何一個，電腦都無法正常開機。'],
    tip: '電源線就像主機板的<b>血管</b>。拔掉看看，按電源鍵還有沒有反應？' },
  { id: 'psu', name: '電源供應器 PSU', en: 'Power Supply Unit', anchor: [26.5, 10.6, -6], view: { p: [38, 17, 12], t: [26.5, 4, -6] },
    role: '電源供應器（PSU）把插座的 110V 交流電轉換成電腦使用的直流電（12V、5V、3.3V），再透過線材送到各個零件。',
    facts: ['主開關關閉時，連待機電力 5VSB 都沒有，按電源鍵完全沒反應。', '主機板送出 PS_ON 訊號後 PSU 才全面送電，電壓穩定後回傳 Power Good 訊號。', '80 PLUS 認證代表轉換效率，等級越高，浪費成熱的電越少。'],
    tip: '所有電力都從這裡開始，PSU 風扇轉速會跟著<b>整機功耗</b>改變喔。' },
  { id: 'pcie', name: 'PCIe 插槽與顯示卡', en: 'PCIe x16 & Graphics Card', anchor: [-4, 14.2, 4.6], view: { p: [6, 15, 27], t: [-4, 5, 4] },
    role: 'PCIe 是高速擴充匯流排。最靠近 CPU 的 x16 插槽直接連到 CPU，通常安裝顯示卡；顯示卡負責繪圖運算並把畫面輸出到螢幕。',
    facts: ['x16 表示有 16 條資料通道（lane），PCIe 4.0 x16 單向頻寬約 32 GB/s。', '有金屬強化的插槽能承受較重的顯示卡。', '移除顯示卡時，若 CPU 有內建顯示晶片，畫面可改由後方 I/O 的 HDMI 輸出。'],
    tip: '移除顯示卡後再開機，看看畫面訊號改從<b>哪裡</b>出去。' },
  { id: 'm2', name: 'M.2 固態硬碟', en: 'M.2 NVMe SSD', anchor: [-5.6, 2.0, .4], view: { p: [-5.5, 14, -7], t: [-5.6, .8, .4] },
    role: 'M.2 插槽用來安裝 NVMe 固態硬碟（SSD），存放作業系統與檔案，關機後資料仍會保存。',
    facts: ['「2280」代表寬 22 mm、長 80 mm，是最常見的規格。', 'NVMe 走 PCIe 通道，讀寫速度可達 SATA SSD 的數倍。', '要先拆下散熱片才能取出 SSD；安裝時斜插入插槽，再壓平鎖上螺絲。'],
    tip: '作業系統就裝在這裡。取出 SSD 再開機，會卡在<b>哪一步</b>呢？' },
  { id: 'pch', name: '晶片組 PCH', en: 'Platform Controller Hub', anchor: [5, 2.8, 7.5], view: { p: [12, 11, 19], t: [5, 1.5, 7.5] },
    role: '晶片組（PCH）是主機板的「交通指揮中心」，負責管理 USB、SATA、網路、音效等周邊，再透過 DMI 匯流排與 CPU 溝通。',
    facts: ['晶片組的等級決定 USB、SATA、PCIe 通道的數量與擴充能力。', 'BIOS 晶片、前面板電源鍵的訊號，也都會先經過晶片組。', '晶片組也會發熱，所以上方有一塊散熱片。'],
    tip: '很多周邊的資料會先到<b>晶片組</b>集合，再送給 CPU。' },
  { id: 'sata', name: 'SATA 連接埠', en: 'SATA 6Gb/s Ports', anchor: [13.8, 2.6, 7.6], view: { p: [24, 9, 17], t: [16, 1, 8] },
    role: 'SATA 連接埠用來連接 2.5／3.5 吋硬碟、SATA 固態硬碟或光碟機。',
    facts: ['SATA III 的傳輸速度約 600 MB/s，比 NVMe 慢，但相容性高、價格便宜。', '每個 SATA 裝置除了資料線，還需要電源供應器的 SATA 電源線。', 'L 型接頭具有防呆設計，不會插反。'],
    tip: '桌上那顆 2.5 吋 SSD，就是透過<b>紅色 SATA 線</b>接上來的。' },
  { id: 'io', name: '後方 I/O 面板', en: 'Rear I/O Panel', anchor: [-14, 6, -6.6], view: { p: [-30, 10, 1], t: [-14, 2.5, -6.5] },
    role: '後方 I/O 面板是機殼背面對外的連接埠，包括 USB、HDMI／DisplayPort 顯示輸出、網路孔與音源孔。',
    facts: ['USB 顏色常代表規格：黑色 USB 2.0、藍色 USB 3.x，紅色常為高速或充電埠。', '網路孔指示燈：綠燈代表已連線，橘燈閃爍代表正在傳輸資料。', '音源孔：綠色是喇叭輸出、粉紅色是麥克風、藍色是線路輸入。'],
    tip: '接上網路線並開機，注意網路孔旁的<b>燈號</b>會閃爍。' },
  { id: 'bios', name: 'BIOS 晶片與 CMOS 電池', en: 'UEFI BIOS & CMOS Battery', anchor: [-3, 2.2, 8], view: { p: [-2, 10, 19], t: [-2.5, 1, 8] },
    role: 'BIOS（UEFI）韌體儲存在主機板的快閃記憶體晶片中，負責開機自我測試（POST）並啟動作業系統；鈕扣電池讓主機板斷電時仍能保存時間與設定。',
    facts: ['按下電源鍵後，CPU 執行的第一段程式就來自 BIOS 晶片。', '取下 CMOS 電池可以清除 BIOS 設定，恢復成預設值。', '如果每次開機時間都跑掉，可能是 CR2032 電池沒電了。'],
    tip: '取下 <b>CMOS 電池</b>再開機，螢幕會提醒你設定被重置了。' },
  { id: 'front', name: '前面板排針與電源鍵', en: 'Front Panel Header', anchor: [12, 3.6, 17], view: { p: [18, 10, 28], t: [11.8, 1, 14] },
    role: '前面板排針連接機殼上的電源鍵、重新開機鍵、電源指示燈與硬碟指示燈。',
    facts: ['電源鍵其實只是讓兩根針腳短暫接通，通知主機板「要開機了」。', 'LED 接頭有正負極，接反只是不亮，不會損壞零件。', '開機中長按電源鍵約 4 秒，可以強制關機。'],
    tip: '按下前面的<b>電源鍵</b>，就能從頭觀察完整的開機流程！' },
  { id: 'monitor', name: '螢幕（狀態顯示）', en: 'Monitor', anchor: [0, 35.5, -30], view: { p: [0, 20, 6], t: [0, 19, -30] },
    role: '螢幕顯示開機自我測試（POST）的結果；進入系統後，會即時顯示 CPU 溫度、風扇轉速、時脈與功耗。',
    facts: ['顯示訊號要到「初始化顯示輸出」階段之後才會出現；在那之前的失敗，只能靠 Debug 燈號與嗶聲判斷。', '可以切換到 BIOS 硬體監控畫面，查看電壓、溫度與時間。'],
    tip: '螢幕上的數字會和右邊的<b>儀表板</b>同步變化。' },
];
const GUIDE_DEF = { id: 'guide', name: '導覽員 小晶', en: 'Guide', num: '人',
  role: '我是主機板導覽員小晶！點「開始導覽」，我會走到每個零件旁邊，一個一個介紹給你聽。',
  facts: ['導覽會依照「電力 → 運算 → 資料 → 輸出」的順序介紹 13 個重點零件。', '任何時候按上方「回到全景」都可以結束導覽。', '也可以直接點選任何零件，我會走過去幫你說明。'],
  tip: '嗨！我是<b>小晶</b>，點我可以開始自動導覽。' };
const DEF = {}; DEFS.forEach((d, i) => { d.num = i + 1; DEF[d.id] = d; }); DEF.guide = GUIDE_DEF;

// 登錄可點選物件、複製材質以便高亮
const glowMats = { heat: [], vrm: [] };
const pickables = [];
Object.entries(items).forEach(([id, it]) => {
  it.def = DEF[id]; it.mats = [];
  const seen = new Map();
  it.group.traverse(o => {
    if (!o.isMesh) return;
    o.userData.itemId = id; pickables.push(o);
    if (o.userData.noClone) return;
    let m = seen.get(o.material);
    if (!m) {
      m = o.material.clone(); m.userData.e0 = m.emissive.clone().multiplyScalar(m.emissiveIntensity); seen.set(o.material, m); it.mats.push(m);
    }
    o.material = m;
    if (o.userData.glow && !glowMats[o.userData.glow].includes(m)) glowMats[o.userData.glow].push(m);
  });
});

/* ============================================================
   資料流（粒子沿弧線移動）
   ============================================================ */
const FLOWS = {};
const pGeo = new THREE.SphereGeometry(.24, 10, 8);
const COL = { power: 0xffa63d, fw: 0xb07cff, data: 0x3fd5ff, disp: 0x5dff9e, store: 0xffe14d };
function PV(a) { return a.length === 2 ? new THREE.Vector3(a[0], T + .5, a[1]) : new THREE.Vector3(a[0], a[1], a[2]); }
function makeFlow(name, pts, color, lift = .28) {
  const path = new THREE.CurvePath(), V = pts.map(PV);
  for (let i = 0; i < V.length - 1; i++) {
    const a = V[i], b = V[i + 1], m = a.clone().add(b).multiplyScalar(.5); m.y += Math.max(1.6, a.distanceTo(b) * lift);
    path.add(new THREE.QuadraticBezierCurve3(a, m, b));
  }
  const len = path.getLength();
  const lineMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(path.getSpacedPoints(Math.ceil(len * 3))), lineMat);
  scene.add(line);
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const n = Math.max(4, Math.round(len / 2.2)), ps = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(pGeo, mat); m.visible = false; m.renderOrder = 5; scene.add(m); ps.push(m); }
  FLOWS[name] = { path, len, line, lineMat, mat, ps, phase: Math.random(), on: false, k: 0, speed: 1 };
}
makeFlow('btn', [[12, 1.9, 18.6], [11.5, 11.6], [5, 7.5]], COL.power);
makeFlow('psu24', [[19.6, 6.5, -6], [13.6, T + 2.4, -3.5]], COL.power);
makeFlow('psu8', [[19.6, 6.5, -9.5], [-10.2, T + 2.4, -11.3]], COL.power, .12);
makeFlow('vrm1', [[-10.2, -11.3], [-8.9, -6], [-3, -6]], COL.power);
makeFlow('vrm2', [[-3.6, -11], [-3, -6]], COL.power);
makeFlow('bios', [[-.9, 7.8], [5, 7.5], [-3, -6]], COL.fw);
makeFlow('ramW', [[-3, -6], [6.25, -4.5]], COL.data, .45);
makeFlow('ramR', [[6.25, -2.5], [-3, -4]], COL.data, .35);
makeFlow('gpu', [[-3, -6], [-4, T + 3, 2.6]], COL.data);
makeFlow('gpuMon', [[-15.8, T + 5, 3.5], [-4, 8, -29.5]], COL.disp, .2);
makeFlow('igpu', [[-3, -6], [-15.4, T + 1.4, -9.3]], COL.data);
makeFlow('igpuMon', [[-15.8, T + 1.4, -9.3], [-4, 8, -29.5]], COL.disp, .2);
makeFlow('m2', [[-5.6, .4], [-3, -6]], COL.store);
makeFlow('sata', [[13.75, 6.3], [5, 7.5], [-3, -6]], COL.store);
makeFlow('dmi', [[5, 7.5], [-3, -6]], COL.data);
makeFlow('lan', [[-15.4, T + 1, -5.2], [5, 7.5]], COL.data);
function setFlows(list) { const s = new Set(list); for (const k in FLOWS) FLOWS[k].on = s.has(k); }

/* ============================================================
   狀態
   ============================================================ */
const S = {
  psuOn: true, atx: true, cpu: true, cooler: true, fanOn: true, ram: 2, gpu: true, ssd: true, m2Heat: true, pchHeat: true, vrmHeat: true,
  battery: true, cmosReset: false, sataCable: true, lanCable: true,
  load: 30, power: 'off', powered: false, displayReady: false, bootT: 0, stage: -1, paused: false, fail: null,
  temp: 26, rpm: 0, gpuRpm: 0, psuRpm: 0, clock: 0, watts: 0, cpuW: 0, mem: 0, throttle: 1, screenMode: 'mon', hist: [],
};
const RAM_SETS = { 0: [], 1: [1], 2: [1, 3], 4: [0, 1, 2, 3] };
const STAGES = [
  { name: '按下電源鍵', talk: '按下電源鍵後，前面板排針把訊號送到晶片組，通知主機板準備開機。', dur: 1.6, focus: 'front', flows: ['btn'], check: () => (S.psuOn && S.atx) ? null : 'noPower' },
  { name: 'PSU 送電・Power Good', talk: '電源供應器收到 PS_ON 訊號，透過 24-pin 和 8-pin 電源線全面送電，電壓穩定後回傳 Power Good。', dur: 2.2, focus: 'psu', flows: ['psu24', 'psu8'] },
  { name: 'VRM 降壓供電給 CPU', talk: '供電模組 VRM 把 12 伏特轉換成 CPU 需要的一點多伏特低電壓，穩定供應給 CPU。', dur: 2.2, focus: 'vrm', flows: ['vrm1', 'vrm2'] },
  { name: 'CPU 讀取 BIOS 韌體', talk: 'CPU 重置後，從 BIOS 晶片讀取第一段韌體程式，開始開機自我測試。', dur: 2.4, focus: 'bios', flows: ['bios'], led: 'CPU', check: () => S.cpu ? null : 'noCpu' },
  { name: 'POST 偵測記憶體', talk: '自我測試檢查記憶體，確認容量與雙通道設定。', dur: 2.6, focus: 'ram', flows: ['ramW', 'ramR'], led: 'DRAM', check: () => S.ram > 0 ? null : 'noRam' },
  { name: '初始化顯示輸出', talk: '初始化顯示輸出，螢幕終於出現畫面，並發出一聲短嗶，代表自我測試通過。', dur: 2.4, focus: 'pcie', flows: () => S.gpu ? ['gpu', 'gpuMon'] : ['igpu', 'igpuMon'], led: 'VGA' },
  { name: '偵測儲存裝置', talk: '尋找可以開機的儲存裝置，例如 M.2 固態硬碟。', dur: 2.2, focus: 'm2', flows: () => S.sataCable ? ['m2', 'sata'] : ['m2'], led: 'BOOT', check: () => S.ssd ? null : 'noBoot' },
  { name: '載入作業系統', talk: '從固態硬碟把作業系統載入記憶體，交給 CPU 執行。', dur: 3.0, focus: 'monitor', flows: ['m2', 'ramW', 'dmi'] },
];
const FAIL = {
  noPower: { msg: '按下電源鍵沒有任何反應：電源供應器主開關沒開，或 24-pin／8-pin 電源線沒插好。', stage: 0 },
  noCpu: { msg: 'CPU 燈號亮起：偵測不到 CPU。風扇會轉，但螢幕沒有訊號。', stage: 3 },
  noRam: { msg: 'DRAM 燈號亮起並發出長嗶聲：偵測不到記憶體，開機中止。螢幕還沒初始化，所以沒有畫面。', stage: 4 },
  noBoot: { msg: 'BOOT 燈號亮起：找不到可開機的裝置，請確認 M.2 固態硬碟是否安裝。', stage: 6 },
  overheat: { msg: 'CPU 溫度超過 105°C，觸發過熱保護強制關機！請確認散熱器與風扇。', stage: -1 },
};
let selected = null, hovered = null, stageFocus = null, explodeK = 0, exploded = false;
let touring = false, tourIdx = 0, tourT = 0;
const TOUR = ['front', 'psu', 'atx', 'vrm', 'cpu', 'ram', 'bios', 'pch', 'pcie', 'm2', 'sata', 'io', 'monitor'];

/* ============================================================
   補間動畫
   ============================================================ */
const tweens = [];
function tween(dur, fn, done, tag, ease = easeInOut) {
  if (tag) for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].tag === tag) tweens.splice(i, 1);
  const tw = { t: 0, dur, fn, done, tag, ease }; tweens.push(tw); return tw;
}
function tweenTo(obj, key, to, dur = .8, done, tag) { const from = obj[key]; return tween(dur, k => obj[key] = from + (to - from) * k, done, tag); }
function removePart(name, dist = 12, dur = .9) { const p = parts[name]; tweenTo(p, 'off', dist, dur, () => { p.obj.visible = false; }, 'p_' + name); }
function insertPart(name, dist = 12, dur = .9) { const p = parts[name]; p.obj.visible = true; if (p.off === 0) p.off = dist; tweenTo(p, 'off', 0, dur, null, 'p_' + name); }
function setPartInstant(name, present, dist = 12) { const p = parts[name]; p.off = present ? 0 : dist; p.obj.visible = present; }
function setLatch(i, open) { latches[i].forEach(({ p, end }) => tweenTo(p.rotation, 'x', open ? end * .5 : 0, .35, null, `l${i}${end}`)); }

// 初始狀態：記憶體 2 條（A2、B2）
[0, 2].forEach(i => { setPartInstant('ram' + i, false); latches[i].forEach(({ p, end }) => p.rotation.x = end * .5); });

/* ============================================================
   音效（Web Audio，使用者開啟後才播放）
   ============================================================ */
const Snd = {
  ctx: null, on: false, fanG: null, filt: null,
  init() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 300;
    this.fanG = ctx.createGain(); this.fanG.gain.value = 0;
    src.connect(this.filt).connect(this.fanG).connect(ctx.destination); src.start();
  },
  toggle() { if (!this.ctx) this.init(); this.on = !this.on; if (this.on) this.ctx.resume(); else this.fanG.gain.setTargetAtTime(0, this.ctx.currentTime, .05); return this.on; },
  beep(freq = 1000, dur = .12, delay = 0, type = 'square', vol = .07) {
    if (!this.on) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.setValueAtTime(vol, t + dur - .01); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
  },
  click() { this.beep(1600, .03, 0, 'sine', .05); },
  update(rpm) { if (!this.on || !this.ctx) return; const t = this.ctx.currentTime; this.fanG.gain.setTargetAtTime(Math.min(.35, rpm / 2600 * .35), t, .25); this.filt.frequency.setTargetAtTime(160 + rpm * .45, t, .25); },
};

/* ============================================================
   開機流程控制
   ============================================================ */
function toast(msg, ms = 3200, speak = true) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
  if (speak) Voice.say(msg, { interrupt: !lessonBoot });
}
function startBoot() {
  Object.values(DBG).forEach(m => m.emissiveIntensity = 0);
  Object.assign(S, { power: 'booting', bootT: 0, stage: -1, paused: false, fail: null, displayReady: false, screenMode: 'mon' });
  pressButton();
  refreshUI();
}
function shutdown(reason, silent) {
  Object.assign(S, { power: 'off', powered: false, displayReady: false, stage: -1, paused: false, fail: null, throttle: 1 });
  setFlows([]); stageFocus = null;
  Object.values(DBG).forEach(m => m.emissiveIntensity = 0);
  if (reason && !silent) toast(reason);
  $('#bootMsg').textContent = reason || '已關機。';
  $('#bootMsg').classList.remove('err');
  refreshUI();
}
function failBoot(key) {
  const f = FAIL[key];
  S.fail = key; S.power = 'failed'; S.paused = false;
  if (key === 'noPower' || key === 'overheat') { S.powered = false; S.displayReady = false; }
  setFlows([]); stageFocus = null;
  $('#bootMsg').textContent = '⚠ ' + f.msg; $('#bootMsg').classList.add('err');
  if (key === 'noRam') { [0, 1, 2].forEach(i => Snd.beep(700, .6, i * .9)); }
  if (key === 'overheat') { [0, 1, 2, 3, 4].forEach(i => Snd.beep(1400 - (i % 2) * 400, .18, i * .2)); }
  if (key === 'noBoot') Snd.beep(900, .3);
  say({ noPower: '沒有電！先檢查<b>電源供應器開關</b>和<b>電源線</b>。', noCpu: '沒有 CPU，主機板找不到「大腦」，所以停在 <b>CPU 燈號</b>。', noRam: '記憶體沒插！POST 卡在 <b>DRAM</b>，還會嗶嗶叫。', noBoot: '找不到作業系統所在的<b>開機硬碟</b>。', overheat: '好燙！沒有好好散熱，CPU 觸發了<b>過熱保護</b>。' }[key], 7, false);
  Voice.say(f.msg);
  endLesson();
  refreshUI();
}
function enterStage(i) {
  const st = STAGES[i]; S.stage = i;
  if (st.led) DBG[st.led].emissiveIntensity = 2.2;
  const err = st.check && st.check();
  if (err) { failBoot(err); return false; }
  if (i > 0 && STAGES[i - 1].led) DBG[STAGES[i - 1].led].emissiveIntensity = 0;
  if (i === 1) S.powered = true;
  if (i === 5) { S.displayReady = true; Snd.beep(1000, .15); }
  setFlows(typeof st.flows === 'function' ? st.flows() : st.flows);
  stageFocus = st.focus;
  if ($('#follow').checked) flyTo(viewOf(st.focus), 1.1);
  $('#bootMsg').textContent = `步驟 ${i + 1}／${STAGES.length}：${st.name}`; $('#bootMsg').classList.remove('err');
  say(`<b>步驟 ${i + 1}</b>：${st.talk}`, 4, false);
  Voice.say(`步驟${i + 1}，${st.talk}`);
  refreshSteps();
  return true;
}
function finishBoot() {
  S.power = 'running'; S.stage = STAGES.length; stageFocus = null;
  Object.values(DBG).forEach(m => m.emissiveIntensity = 0);
  $('#bootMsg').textContent = '✔ 開機完成！試著拖動「CPU 負載」或關閉風扇，觀察溫度、轉速與時脈的變化。';
  say('開機完成！拉高 <b>CPU 負載</b>，看看溫度和風扇轉速同步變化。', 6, false);
  Voice.say(lessonBoot ? '開機完成！這堂課到這裡結束。接下來換你動手：拖動右邊的 CPU 負載，或關閉風扇，觀察溫度、風扇轉速和時脈怎麼變化；也可以拆掉記憶體再開機，看看會卡在哪一步。' : '開機完成！試著拖動 CPU 負載，或關閉風扇，觀察溫度、轉速與時脈的變化。');
  endLesson();
  refreshUI();
}
function updateBoot(dt) {
  if (S.power !== 'booting' || S.paused) return;
  // 語音教學開啟時，等目前步驟講完才進入下一步
  if (S.stage >= 0 && Voice.busy()) {
    const end = STAGES.slice(0, S.stage + 1).reduce((a, s) => a + s.dur, 0);
    if (S.bootT + dt >= end) { S.bootT = end - 1e-3; return; }
  }
  S.bootT += dt;
  let acc = 0, idx = 0;
  for (; idx < STAGES.length; idx++) { if (S.bootT < acc + STAGES[idx].dur) break; acc += STAGES[idx].dur; }
  if (idx >= STAGES.length) { finishBoot(); return; }
  while (S.stage < idx) { if (!enterStage(S.stage + 1)) return; }
}
function bootTotal() { return STAGES.reduce((a, s) => a + s.dur, 0); }
function pressButton() {
  Snd.click();
  tween(.35, k => { pwrBtn.position.y = 1.6 - Math.sin(k * Math.PI) * .15; }, null, 'btn');
}
function powerButton() {
  if (S.power === 'booting' || S.power === 'running' || (S.power === 'failed' && S.powered)) { pressButton(); shutdown('已關機。'); }
  else startBoot();
}
// 拆裝硬體前確保已斷電
function ensureOff() {
  if (S.powered || S.power === 'booting') { shutdown('已自動關機：拆裝硬體前，一定要先關機並切斷電源！'); return true; }
  if (S.power === 'failed') { S.power = 'off'; S.fail = null; }
  return false;
}

/* ============================================================
   零件操作
   ============================================================ */
const A = {
  cooler() {
    if (S.cooler) { ensureOff(); S.cooler = false; removePart('cooler', 14); toast('散熱器已拆下。試著直接開機，看看會發生什麼事？'); }
    else { if (!S.cpu) return toast('請先放回 CPU，再裝散熱器。'); S.cooler = true; insertPart('cooler', 14); }
  },
  cpu() {
    if (S.cooler) return toast('請先拆下散熱器，才能取出 CPU。');
    ensureOff();
    if (S.cpu) { S.cpu = false; tweenTo(cpuLever.rotation, 'x', 1.7, .5, () => removePart('cpuChip', 9), 'lever'); }
    else { S.cpu = true; insertPart('cpuChip', 9); setTimeout(() => tweenTo(cpuLever.rotation, 'x', 0, .5, null, 'lever'), 900); }
  },
  fan() { S.fanOn = !S.fanOn; toast(S.fanOn ? 'CPU 風扇已開啟' : 'CPU 風扇已關閉：只剩散熱片被動散熱，注意溫度！'); },
  ram(n) {
    if (n === S.ram) return;
    ensureOff();
    const want = new Set(RAM_SETS[n]);
    for (let i = 0; i < 4; i++) {
      const has = RAM_SETS[S.ram].includes(i);
      if (want.has(i) && !has) { insertPart('ram' + i, 12, .8); setTimeout(() => setLatch(i, false), 700); }
      if (!want.has(i) && has) { setLatch(i, true); setTimeout(() => removePart('ram' + i, 12, .8), 250); }
    }
    S.ram = n;
  },
  vrmHeat() { S.vrmHeat = !S.vrmHeat; S.vrmHeat ? insertPart('vrmHeat', 6) : removePart('vrmHeat', 6); },
  atx() {
    S.atx = !S.atx;
    if (S.atx) { insertPart('atxPlug', 3, .6); insertPart('epsPlug', 3, .6); }
    else {
      tweenTo(parts.atxPlug, 'off', 3, .6, null, 'p_atxPlug'); tweenTo(parts.epsPlug, 'off', 3, .6, null, 'p_epsPlug');
      if (S.powered || S.power === 'booting') shutdown('電源中斷！突然斷電可能讓未存檔的資料遺失。');
    }
  },
  psu() {
    S.psuOn = !S.psuOn;
    tweenTo(psuSwitch.rotation, 'z', S.psuOn ? 0 : .5, .25, null, 'psw'); Snd.click();
    if (!S.psuOn && (S.powered || S.power === 'booting')) shutdown('電源供應器關閉，電腦立即斷電！');
  },
  gpu() { ensureOff(); S.gpu = !S.gpu; S.gpu ? insertPart('gpu', 16, 1.1) : removePart('gpu', 16, 1.1); },
  m2Heat() { S.m2Heat = !S.m2Heat; S.m2Heat ? insertPart('m2Heat', 6) : removePart('m2Heat', 6); },
  ssd() {
    if (S.m2Heat) return toast('請先拆下 M.2 散熱片。');
    ensureOff(); S.ssd = !S.ssd; S.ssd ? insertPart('ssd', 6) : removePart('ssd', 6);
  },
  pchHeat() { S.pchHeat = !S.pchHeat; S.pchHeat ? insertPart('pchHeat', 6) : removePart('pchHeat', 6); },
  sata() { ensureOff(); S.sataCable = !S.sataCable; S.sataCable ? insertPart('sataPlug', 2.5, .5) : tweenTo(parts.sataPlug, 'off', 2.5, .5, null, 'p_sataPlug'); },
  lan() {
    S.lanCable = !S.lanCable;
    if (S.lanCable) insertPart('lanPlug', -3, .5); else tweenTo(parts.lanPlug, 'off', -3, .5, null, 'p_lanPlug');
  },
  battery() {
    S.battery = !S.battery;
    if (S.battery) insertPart('battery', 5, .7);
    else { removePart('battery', 5, .7); S.cmosReset = true; toast('已取下 CMOS 電池：BIOS 設定會恢復預設值，下次開機時注意螢幕訊息。'); }
  },
  bios() { if (S.power !== 'running') return toast('請先完成開機，才能查看 BIOS 硬體監控畫面。'); S.screenMode = S.screenMode === 'bios' ? 'mon' : 'bios'; },
  load(v) { S.load = v; $('#load').value = v; $('#loadV').textContent = v + '%'; },
};
// 每個零件的資訊卡按鈕
const ACTIONS = {
  cpu: () => [
    { label: S.cooler ? '拆下散熱器' : '裝回散熱器', fn: A.cooler, primary: true },
    { label: S.cpu ? '打開拉桿、取出 CPU' : '放回 CPU', fn: A.cpu, disabled: S.cooler },
    { label: S.fanOn ? '關閉 CPU 風扇' : '開啟 CPU 風扇', fn: A.fan },
    { label: '負載 100%', fn: () => A.load(100) },
    { note: '拆裝順序：散熱器 → 拉桿 → CPU；組回時反過來。' }],
  ram: () => [0, 1, 2, 4].map(n => ({ label: `${n} 條`, fn: () => A.ram(n), active: S.ram === n })).concat([{ note: '更換記憶體後按「播放」開機，比較單通道與雙通道的頻寬。' }]),
  vrm: () => [
    { label: S.vrmHeat ? '拆下 VRM 散熱片' : '裝回 VRM 散熱片', fn: A.vrmHeat, primary: true },
    { label: '負載 100%', fn: () => A.load(100) }, { label: '負載 10%', fn: () => A.load(10) }],
  atx: () => [{ label: S.atx ? '拔除電源線' : '插上電源線', fn: A.atx, primary: true }, { note: '開機中拔線會立刻斷電，觀察儀表板的變化。' }],
  psu: () => [{ label: S.psuOn ? '關閉主開關' : '開啟主開關', fn: A.psu, primary: true }],
  pcie: () => [{ label: S.gpu ? '移除顯示卡' : '安裝顯示卡', fn: A.gpu, primary: true }],
  m2: () => [
    { label: S.m2Heat ? '拆下散熱片' : '裝回散熱片', fn: A.m2Heat, primary: true },
    { label: S.ssd ? '取出 SSD' : '裝回 SSD', fn: A.ssd, disabled: S.m2Heat }],
  pch: () => [{ label: S.pchHeat ? '拆下晶片組散熱片' : '裝回散熱片', fn: A.pchHeat, primary: true }],
  sata: () => [{ label: S.sataCable ? '拔除 SATA 線' : '接上 SATA 線', fn: A.sata, primary: true }],
  io: () => [{ label: S.lanCable ? '拔除網路線' : '插上網路線', fn: A.lan, primary: true }],
  bios: () => [
    { label: S.battery ? '取出 CMOS 電池' : '裝回 CMOS 電池', fn: A.battery, primary: true },
    { label: S.screenMode === 'bios' ? '離開 BIOS 畫面' : '進入 BIOS 硬體監控', fn: A.bios, disabled: S.power !== 'running' }],
  front: () => [{ label: (S.power === 'off' || (S.power === 'failed' && !S.powered)) ? '⏻ 按下電源鍵（開機）' : '⏻ 按下電源鍵（關機）', fn: powerButton, primary: true }],
  monitor: () => [{ label: S.screenMode === 'bios' ? '切換到系統監控' : '切換到 BIOS 畫面', fn: A.bios, disabled: S.power !== 'running' }],
  guide: () => [{ label: touring ? '停止導覽' : '▶ 開始導覽', fn: toggleTour, primary: true }, { label: '打招呼', fn: () => { G.wave = 2.4; say('你好！一起來認識<b>主機板</b>吧！', 4); } }],
};
function statusOf(id) {
  const yes = (b, a, c) => b ? a : c;
  switch (id) {
    case 'cpu': return `CPU：${yes(S.cpu, '已安裝', '<b style="color:#ff8a8a">未安裝</b>')}　散熱器：${yes(S.cooler, '已安裝', '<b style="color:#ff8a8a">已拆下</b>')}<br>風扇：${yes(S.fanOn, '開啟', '關閉')}　溫度：${S.temp.toFixed(0)}°C　時脈：${S.clock.toFixed(1)} GHz`;
    case 'ram': { const names = RAM_SETS[S.ram].map(i => ['A1', 'A2', 'B1', 'B2'][i]).join('、') || '無'; return `已安裝 ${S.ram} 條（${names}）　${S.ram === 0 ? '<b style="color:#ff8a8a">無法開機</b>' : S.ram === 1 ? '單通道' : '雙通道'}`; }
    case 'vrm': return `CPU 供電功率：約 ${S.cpuW.toFixed(0)} W　Vcore ≈ ${S.powered && S.cpu ? (1.05 + S.load / 100 * .3).toFixed(2) : '0.00'} V`;
    case 'atx': return `電源線：${yes(S.atx, '已連接', '<b style="color:#ff8a8a">已拔除</b>')}　待機 5VSB：${yes(S.atx && S.psuOn, '有', '無')}`;
    case 'psu': return `主開關：${yes(S.psuOn, '開啟', '<b style="color:#ff8a8a">關閉</b>')}　輸出功率：${S.watts.toFixed(0)} W　風扇：${S.psuRpm.toFixed(0)} RPM`;
    case 'pcie': return `顯示卡：${yes(S.gpu, '已安裝（PCIe 4.0 x16）', '未安裝 → 改用內建顯示輸出')}　顯示卡風扇：${S.gpuRpm.toFixed(0)} RPM`;
    case 'm2': return `SSD：${yes(S.ssd, '已安裝', '<b style="color:#ff8a8a">未安裝</b>')}　散熱片：${yes(S.m2Heat, '已安裝', '已拆下')}`;
    case 'pch': return `散熱片：${yes(S.pchHeat, '已安裝', '已拆下')}　DMI 連結：${S.powered ? '運作中' : '待機'}`;
    case 'sata': return `SATA 線：${yes(S.sataCable, '已連接 2.5 吋 SSD', '未連接')}`;
    case 'io': return `網路線：${yes(S.lanCable, '已連接', '未連接')}　連線燈：${S.lanCable && S.powered ? '亮' : '暗'}`;
    case 'bios': return `CMOS 電池：${yes(S.battery, '已安裝', '<b style="color:#ff8a8a">已取下</b>')}${S.cmosReset ? '　<b style="color:#ffcf7a">設定將重置</b>' : ''}`;
    case 'front': return `系統狀態：${pillText()}`;
    case 'monitor': return `顯示：${S.displayReady ? (S.gpu ? '顯示卡輸出' : '內建顯示輸出') : '無訊號'}`;
    case 'guide': return touring ? `導覽中：${tourIdx + 1}／${TOUR.length}　${DEF[TOUR[tourIdx]].name}` : '待命中';
  }
  return '';
}

/* ============================================================
   鏡頭
   ============================================================ */
const OV = { p: new THREE.Vector3(6, 50, 42), t: new THREE.Vector3(3, 6, -8) };
let flying = false;
function aspectFactor() { const a = camera.aspect; return a < .7 ? 1.8 : a < 1.05 ? 1.4 : 1; }
function overview() { const f = aspectFactor(); return { p: OV.p.clone().sub(OV.t).multiplyScalar(f).add(OV.t), t: OV.t.clone() }; }
function viewOf(id) {
  let t, p;
  if (id === 'guide') { t = guide.root.position.clone().add(new THREE.Vector3(0, 4, 0)); const dir = camera.position.clone().sub(t).setY(0).normalize(); p = t.clone().add(dir.multiplyScalar(14)).add(new THREE.Vector3(0, 5, 0)); }
  else { const d = DEF[id].view; t = new THREE.Vector3(...d.t); p = new THREE.Vector3(...d.p); }
  p.sub(t).multiplyScalar(aspectFactor()).add(t);
  return { p, t };
}
function flyTo(v, dur = 1.4) {
  if (reduceMotion) dur *= .35;
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  // 沿弧線移動：中途稍微拉高，避免穿過零件
  const lift = Math.min(10, p0.distanceTo(v.p) * .15);
  flying = true; controls.enabled = false;
  tween(dur, k => {
    camera.position.lerpVectors(p0, v.p, k); camera.position.y += Math.sin(k * Math.PI) * lift;
    controls.target.lerpVectors(t0, v.t, k);
  }, () => { flying = false; controls.enabled = true; }, 'cam');
}

/* ============================================================
   導覽員行為
   ============================================================ */
const PW = 17.4, PD = 14.6, PER = 4 * (PW + PD);
function perPoint(s) {
  s = ((s % PER) + PER) % PER;
  if (s < 2 * PW) return [-PW + s, PD]; s -= 2 * PW;
  if (s < 2 * PD) return [PW, PD - s]; s -= 2 * PD;
  if (s < 2 * PW) return [PW - s, -PD]; s -= 2 * PW;
  return [-PW, -PD + s];
}
function perClosest(x, z) {
  const c = [[clamp(x, -PW, PW) + PW, Math.abs(z - PD)], [2 * PW + (PD - clamp(z, -PD, PD)), Math.abs(x - PW)],
    [2 * PW + 2 * PD + (PW - clamp(x, -PW, PW)), Math.abs(z + PD)], [4 * PW + 2 * PD + (clamp(z, -PD, PD) + PD), Math.abs(x + PW)]];
  c.forEach(e => { const [px, pz] = perPoint(e[0]); e[1] = Math.hypot(px - x, pz - z); });
  return c.sort((a, b) => a[1] - b[1])[0][0];
}
const G = { s: PW + 0, target: PW, yaw: 0, point: 0, wave: 3, focus: null, walkPh: 0, speakT: 0 };
// 選擇導覽員站位：靠近零件，但避開「鏡頭 → 零件」的視線，以免擋住畫面
function guideGo(id, view) {
  if (!id || id === 'guide') { G.focus = null; G.target = PW; return; }
  const a = DEF[id].anchor; G.focus = new THREE.Vector3(a[0], 0, a[2]);
  const s0 = perClosest(a[0], a[2]);
  if (!view) { G.target = s0; return; }
  const cx = view.p.x, cz = view.p.z, tx = view.t.x, tz = view.t.z;
  const segDist = (x, z) => { const dx = tx - cx, dz = tz - cz, L = dx * dx + dz * dz || 1; const k = clamp(((x - cx) * dx + (z - cz) * dz) / L, 0, 1); return Math.hypot(x - cx - dx * k, z - cz - dz * k); };
  let best = s0, bestScore = Infinity;
  [0, -5, 5, -9, 9, -14, 14].forEach(o => {
    const [x, z] = perPoint(s0 + o);
    const score = Math.hypot(x - a[0], z - a[2]) + (segDist(x, z) < 5 ? 60 : 0);
    if (score < bestScore) { bestScore = score; best = s0 + o; }
  });
  G.target = best;
}
let talking = false;
function say(html, sec = 5, speak = true, onend) {
  const b = $('#bubble'); b.innerHTML = html; G.speakT = sec;
  if (speak) Voice.say(html, { onend }); else if (onend) onend();
}
function angLerp(a, b, k) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
function updateGuide(dt, time) {
  let d = G.target - G.s; d = ((d + PER / 2) % PER + PER) % PER - PER / 2;
  const walking = Math.abs(d) > .05;
  let yawTarget;
  if (walking) {
    const step = Math.sign(d) * Math.min(Math.abs(d), 11 * dt); G.s += step;
    const [x0, z0] = perPoint(G.s - step), [x1, z1] = perPoint(G.s);
    yawTarget = Math.atan2(x1 - x0, z1 - z0); G.walkPh += dt * 11;
  } else {
    const p = guide.root.position;
    if (G.focus) yawTarget = Math.atan2(G.focus.x - p.x, G.focus.z - p.z);
    else yawTarget = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    G.walkPh *= .9;
  }
  const [x, z] = perPoint(G.s);
  guide.root.position.set(x, 0, z);
  G.yaw = angLerp(G.yaw, yawTarget, Math.min(1, dt * 8)); guide.root.rotation.y = G.yaw;
  const sw = walking ? Math.sin(G.walkPh) : 0;
  guide.legs[0].rotation.x = sw * .6; guide.legs[1].rotation.x = -sw * .6;
  guide.body.position.y = walking ? Math.abs(Math.sin(G.walkPh)) * .18 : Math.sin(time * 2) * .04;
  G.point = lerp(G.point, (!walking && G.focus) ? 1 : 0, Math.min(1, dt * 5));
  G.wave = Math.max(0, G.wave - dt);
  const R = guide.arms[0], L = guide.arms[1];
  if (G.wave > 0) { R.rotation.set(0, 0, -2.6 + Math.sin(time * 12) * .35); }
  else { R.rotation.set(-1.45 * G.point + (walking ? -sw * .5 : 0), 0, 0); }
  L.rotation.set(walking ? sw * .5 : 0, 0, G.point * .15);
  if (talking) G.speakT = Math.max(G.speakT, .4);
  guide.head.rotation.y = G.speakT > 0 ? Math.sin(time * 3) * .12 : 0;
  guide.mouth.scale.y = talking ? .25 + Math.abs(Math.sin(time * 17)) * .9 : .15;
  G.speakT -= dt;
}
let lessonBoot = false;
function setTourBtn() { $('#btnTour').classList.toggle('on', touring || lessonBoot); $('#btnTour').setAttribute('aria-pressed', touring || lessonBoot); }
function toggleTour(autoVoice = true) {
  if (lessonBoot) { endLesson(); Voice.stop(); return; }
  touring = !touring;
  if (touring) {
    if (autoVoice && Voice.supported && !Voice.on) { setVoice(true); toast('已開啟語音教學，可隨時按上方「語音」關閉。', 3500, false); }
    tourIdx = 0; tourT = 0;
    if (Voice.on) say('我們從<b>電力的起點</b>開始，一個一個認識主機板上的零件！', 4, true, () => { if (touring && tourIdx === 0) select(TOUR[0], true); });
    else select(TOUR[0], true);
  } else { Voice.stop(); say('導覽結束，你可以自由點選任何零件。', 4); refreshUI(); }
  setTourBtn();
}
function endLesson() { if (!lessonBoot) return; lessonBoot = false; setTourBtn(); }
// 導覽結束後接著示範開機
function startLessonBoot() {
  touring = false; lessonBoot = true; setTourBtn();
  shutdown(null, true);
  deselect(); $('#follow').checked = true;
  flyTo(overview(), 1.4); guideGo(null);
  say('認識完所有零件了！接下來看看<b>按下電源鍵</b>後，主機板上發生了什麼事。', 6, true, () => { if (lessonBoot) startBoot(); });
}
function lessonText(d) { return `${d.name}。${d.role}${d.facts.join('')}`; }

/* ============================================================
   選取與介面
   ============================================================ */
const infoEl = $('#info');
let curActs = [];
function select(id, fromTour = false) {
  if (!fromTour && touring && id !== 'guide') { touring = false; setTourBtn(); }
  if (!fromTour && lessonBoot) endLesson();
  selected = id;
  Snd.click();
  const v = viewOf(id);
  flyTo(v);
  guideGo(id, v);
  if (fromTour && touring) {
    tourT = 0;
    say(DEF[id].tip, 8, false);
    // 語音開啟時：講完整段介紹後自動前往下一個零件
    if (Voice.on) Voice.say(lessonText(DEF[id]), { onend: () => setTimeout(() => { if (touring && selected === id) tourStep(1); }, 1200) });
  } else {
    say(DEF[id].tip, 7, false);
    Voice.say(id === 'guide' ? DEF[id].role : `${DEF[id].name}。${DEF[id].role}`);
  }
  renderInfo(); updateHotClasses();
}
function deselect() { selected = null; renderInfo(); updateHotClasses(); }
function goHome() {
  if (touring || lessonBoot) { touring = false; endLesson(); setTourBtn(); Voice.stop(); }
  deselect(); guideGo(null); flyTo(overview(), 1.5);
}
function renderInfo() {
  const id = selected;
  document.body.classList.toggle('info-open', !!id); applyViewOffset();
  if (!id) infoEl.classList.remove('min');
  if (!id) { infoEl.classList.remove('show'); return; }
  const d = DEF[id];
  curActs = (ACTIONS[id] || (() => []))();
  infoEl.innerHTML = `<button class="x" id="infoX" aria-label="關閉">✕</button><button class="x mn" id="infoMin" aria-label="收合介紹">${infoEl.classList.contains('min') ? '▴' : '▾'}</button>
    <div class="tagrow"><span class="num ${id === 'guide' ? 'g' : ''}">${d.num}</span><span class="en">${d.en}</span>${Voice.supported ? '<button class="read" id="infoRead" title="朗讀介紹">🔊 朗讀</button>' : ''}</div>
    <h2>${d.name}</h2><p class="role">${d.role}</p>
    <div class="status" id="iStatus">${statusOf(id)}</div>
    <div class="acts">${curActs.map((a, i) => a.note ? `<div class="note">💡 ${a.note}</div>` : `<button data-a="${i}" class="${a.primary ? 'pri' : ''} ${a.active ? 'act' : ''}" ${a.disabled ? 'disabled' : ''}>${a.label}</button>`).join('')}</div>
    <h4>重點觀念</h4><ul>${d.facts.map(f => `<li>${f}</li>`).join('')}</ul>
    ${touring ? `<div class="acts" style="margin-top:12px"><button id="tourPrev">‹ 上一個</button><button id="tourNext" class="pri">下一個 ›</button><button id="tourStop">停止導覽</button></div>` : ''}`;
  infoEl.classList.add('show');
  $('#infoX').onclick = () => { if (touring) toggleTour(); deselect(); };
  $('#infoMin').onclick = () => { infoEl.classList.toggle('min'); $('#infoMin').textContent = infoEl.classList.contains('min') ? '▴' : '▾'; };
  if ($('#infoRead')) $('#infoRead').onclick = () => Voice.say(lessonText(d), { force: true });
  infoEl.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { curActs[+b.dataset.a].fn(); refreshUI(); });
  if (touring) {
    $('#tourPrev').onclick = () => tourStep(-1); $('#tourNext').onclick = () => tourStep(1); $('#tourStop').onclick = () => { toggleTour(); };
  }
}
function tourStep(dir) {
  if (dir > 0 && tourIdx === TOUR.length - 1) { startLessonBoot(); return; }
  tourIdx = (tourIdx + dir + TOUR.length) % TOUR.length; tourT = 0; select(TOUR[tourIdx], true);
}

// 編號標籤
const hotEls = {};
const labelsEl = $('#labels');
[...DEFS, GUIDE_DEF].forEach(d => {
  const b = document.createElement('button'); b.className = 'hot' + (d.id === 'guide' ? ' guide' : '');
  b.innerHTML = `<span class="n">${d.num}</span><span class="t">${d.name}</span>`;
  b.setAttribute('aria-label', d.name);
  b.onclick = e => { e.stopPropagation(); select(d.id); };
  b.onmouseenter = () => hovered = d.id; b.onmouseleave = () => { if (hovered === d.id) hovered = null; };
  labelsEl.appendChild(b); hotEls[d.id] = b;
});
function updateHotClasses() { for (const id in hotEls) { hotEls[id].classList.toggle('sel', id === selected); hotEls[id].classList.toggle('dim', !!selected && id !== selected); } }
const _v = new THREE.Vector3();
function updateLabels() {
  const w = innerWidth, h = innerHeight;
  for (const id in hotEls) {
    if (id === 'guide') _v.copy(guide.root.position).add({ x: 0, y: 8.8, z: 0 }); else _v.set(...DEF[id].anchor);
    if (id === 'cpu' && !S.cooler) _v.y = 3.6;
    _v.project(camera);
    const el = hotEls[id];
    if (_v.z > 1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2) { el.style.display = 'none'; continue; }
    el.style.display = '';
    el.style.transform = `translate(${(_v.x * .5 + .5) * w}px, ${(-_v.y * .5 + .5) * h}px) translate(-13px,-50%)`;
  }
  const b = $('#bubble');
  if (G.speakT > 0) {
    _v.copy(guide.root.position).add({ x: 0, y: 10.5, z: 0 }).project(camera);
    if (_v.z < 1) { b.style.opacity = 1; b.style.left = ((_v.x * .5 + .5) * w) + 'px'; b.style.top = ((-_v.y * .5 + .5) * h - 22) + 'px'; }
    else b.style.opacity = 0;
  } else b.style.opacity = 0;
}

// 儀表板
function pillText() { return { off: '關機', booting: S.paused ? '開機暫停' : '開機中…', running: '運作中', failed: S.fail === 'overheat' ? '過熱關機' : '開機失敗' }[S.power]; }
function refreshSteps() {
  const ol = $('#steps');
  if (!ol.children.length) ol.innerHTML = STAGES.map((s, i) => `<li><i>${i + 1}</i>${s.name}</li>`).join('');
  [...ol.children].forEach((li, i) => {
    li.className = '';
    const fs = S.fail ? FAIL[S.fail].stage : -2;
    if (S.power === 'failed' && i === fs) li.className = 'fail';
    else if (S.power === 'running' || i < S.stage) li.className = 'done';
    else if (S.power === 'booting' && i === S.stage) li.className = 'cur';
  });
}
function refreshUI() {
  const pill = $('#pwrPill'); pill.textContent = pillText();
  pill.className = 'pill ' + ({ running: 'ok', booting: 'run', failed: 'err' }[S.power] || '');
  const bp = $('#bPlay');
  bp.textContent = S.power === 'booting' ? (S.paused ? '▶ 繼續' : '⏸ 暫停') : S.power === 'running' ? '⏻ 關機' : '▶ 播放（開機）';
  $('#tFan').classList.toggle('on', S.fanOn); $('#tFan').textContent = S.fanOn ? '運轉中' : '已關閉';
  $('#tGpu').classList.toggle('on', S.gpu); $('#tGpu').textContent = S.gpu ? '已安裝' : '未安裝';
  $('#tPsu').classList.toggle('on', S.psuOn); $('#tPsu').textContent = S.psuOn ? '開啟' : '關閉';
  document.querySelectorAll('#segRam button').forEach(b => b.classList.toggle('on', +b.dataset.v === S.ram));
  refreshSteps();
  if (selected) renderInfo();
}
let dashT = 0;
function updateDash() {
  const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  set('#vTemp', S.temp.toFixed(0)); set('#vRpm', S.rpm.toFixed(0)); set('#vClk', S.clock.toFixed(1)); set('#vW', S.watts.toFixed(0)); set('#vMem', S.mem.toFixed(1));
  set('#vMemMode', S.power === 'running' ? (S.ram === 1 ? '單通道 DDR5-5600' : S.ram === 4 ? '雙通道（4 條，降至 5200）' : '雙通道 DDR5-5600') : '—');
  const bt = $('#bTemp'); bt.style.width = clamp((S.temp - 20) / 85, 0, 1) * 100 + '%'; bt.classList.toggle('hot', S.temp > 80);
  $('#bRpm').style.width = clamp(S.rpm / 2200, 0, 1) * 100 + '%';
  $('#bClk').style.width = clamp(S.clock / 5.2, 0, 1) * 100 + '%';
  $('#bW').style.width = clamp(S.watts / 450, 0, 1) * 100 + '%';
  $('#bMem').style.width = clamp(S.mem / 90, 0, 1) * 100 + '%';
  ['CPU', 'DRAM', 'VGA', 'BOOT'].forEach(k => $('#led' + k).classList.toggle('on', DBG[k].emissiveIntensity > .5));
  const prog = S.power === 'running' ? 1 : S.power === 'booting' ? S.bootT / bootTotal() : S.power === 'failed' ? (FAIL[S.fail].stage + 1) / STAGES.length : 0;
  $('#bootProg').style.width = clamp(prog, 0, 1) * 100 + '%';
  if (selected) { const st = $('#iStatus'); if (st) { const v = statusOf(selected); if (st.innerHTML !== v) st.innerHTML = v; } }
}

/* ============================================================
   物理（簡化熱模型）
   ============================================================ */
function simulate(dt) {
  const cpuActive = S.powered && S.cpu;
  const effLoad = S.power === 'running' ? S.load / 100 : S.power === 'booting' ? .3 : cpuActive ? .08 : 0;
  S.cpuW = cpuActive ? 8 + 142 * effLoad * S.throttle : 0;
  const mode = !S.cooler ? 'none' : S.fanOn ? 'fan' : 'passive';
  const R = { fan: .38, passive: .95, none: 2.6 }[mode], tau = { fan: 4.5, passive: 7, none: 1.6 }[mode];
  const target = cpuActive ? 26 + S.cpuW * R : 26;
  S.temp += (target - S.temp) * (1 - Math.exp(-dt / (cpuActive ? tau : 10)));
  if (S.temp > 95) S.throttle = Math.max(.2, S.throttle - dt * .35); else if (S.temp < 88) S.throttle = Math.min(1, S.throttle + dt * .25);
  if (S.powered && S.temp >= 105) { failBoot('overheat'); }
  if (S.power === 'running' && S.throttle < .97 && !S.throttleSaid) { S.throttleSaid = true; toast('CPU 溫度到達 95°C，開始自動降頻保護！'); }
  if (S.throttle >= 1) S.throttleSaid = false;
  const rpmT = S.powered && S.fanOn && S.cooler ? 700 + clamp((S.temp - 35) / 50, 0, 1) * 1500 : 0;
  S.rpm += (rpmT - S.rpm) * Math.min(1, dt * 1.5);
  S.clock = !cpuActive ? 0 : S.power === 'running' ? (.8 + 4.4 * Math.min(1, effLoad * 1.7 + .02)) * (S.throttle < 1 ? .25 + .75 * S.throttle : 1) : (S.power === 'booting' ? 2.0 : .8);
  const gpuW = S.powered && S.gpu ? (S.power === 'running' ? 22 + 120 * S.load / 100 : 15) : 0;
  const gT = S.powered && S.gpu ? 700 + S.load * 12 : 0; S.gpuRpm += (gT - S.gpuRpm) * Math.min(1, dt * 1.5);
  const wT = S.powered ? 32 + S.ram * 3 + S.cpuW + gpuW : (S.psuOn && S.atx ? 2 : 0);
  S.watts += (wT - S.watts) * Math.min(1, dt * 3);
  const pT = S.powered ? 450 + S.watts * 2.2 : 0; S.psuRpm += (pT - S.psuRpm) * Math.min(1, dt * 1.5);
  S.mem = S.power === 'running' ? ({ 1: 44.8, 2: 89.6, 4: 83.2 }[S.ram] || 0) * (.25 + .75 * S.load / 100) : 0;
  if (S.power === 'running') {
    const l = S.load / 100;
    FLOWS.ramW.speed = FLOWS.ramR.speed = .35 + l * 1.8;
    setFlows(['ramW', 'ramR', 'dmi', ...(S.gpu ? ['gpu', 'gpuMon'] : ['igpu', 'igpuMon']), ...(S.lanCable ? ['lan'] : []), ...(S.sataCable ? ['sata'] : [])]);
    FLOWS.ramR.on = S.ram > 1 || l > .05;
  } else { FLOWS.ramW.speed = FLOWS.ramR.speed = 1; }
}

/* ============================================================
   螢幕畫面
   ============================================================ */
const FONT = '"Microsoft JhengHei","PingFang TC","Noto Sans TC",sans-serif';
function txt(s, x, y, size, color = '#e6eef8', align = 'left', bold = false) { sctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; sctx.fillStyle = color; sctx.textAlign = align; sctx.textBaseline = 'middle'; sctx.fillText(s, x, y); }
function drawScreen(time) {
  const W = 1024, H = 576, c = sctx;
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  if (!S.powered) { monLed.emissiveIntensity = 0; screenTex.needsUpdate = true; return; }
  monLed.emissiveIntensity = 2;
  if (!S.displayReady) {
    c.fillStyle = '#0b1b33'; c.fillRect(W / 2 - 170, H / 2 - 40, 340, 80); c.strokeStyle = '#2b5c99'; c.lineWidth = 2; c.strokeRect(W / 2 - 170, H / 2 - 40, 340, 80);
    txt('無訊號  NO SIGNAL', W / 2, H / 2, 30, '#8fb6e8', 'center', true);
    screenTex.needsUpdate = true; return;
  }
  if (S.power === 'running' && S.screenMode === 'bios') return drawBIOS(time);
  if (S.power === 'running') return drawMonitor(time);
  // POST 畫面
  c.fillStyle = '#05070c'; c.fillRect(0, 0, W, H);
  txt('EDU-ATX UEFI BIOS  v2.1', 40, 44, 30, '#7cc8ff', 'left', true);
  txt('開機自我測試（POST）', 40, 86, 24, '#9fb3cc');
  const lines = [
    ['CPU', '教學用 8 核心處理器 @ 3.6 GHz', '#e6eef8'],
    ['記憶體', `${S.ram * 16} GB DDR5-${S.ram === 4 ? 5200 : 5600}（${S.ram === 1 ? '單通道' : '雙通道'}）`, '#e6eef8'],
    ['顯示', S.gpu ? '獨立顯示卡　PCIe 4.0 x16' : '內建顯示晶片（主機板 HDMI 輸出）', '#e6eef8'],
  ];
  if (S.stage >= 6 || S.power === 'failed') { lines.push(['M.2_1', S.ssd ? 'NVMe SSD 1 TB　PCIe 4.0 x4' : '未偵測到裝置', S.ssd ? '#e6eef8' : '#ff8a8a']); lines.push(['SATA6G_1', S.sataCable ? '2.5" SATA SSD 1 TB' : '未連接', '#e6eef8']); }
  lines.forEach(([k, v, col], i) => { txt(k, 60, 150 + i * 46, 24, '#7cf0c4', 'left', true); txt(v, 220, 150 + i * 46, 24, col); });
  let y = 150 + lines.length * 46 + 20;
  if (S.cmosReset) { txt('⚠ CMOS 設定已清除，已載入預設值。系統時間已重設為 2026/01/01 00:00。', 60, y, 22, '#ffcf7a'); y += 40; }
  if (S.fail === 'noBoot') {
    c.fillStyle = 'rgba(255,60,60,.12)'; c.fillRect(40, H - 130, W - 80, 80);
    txt('找不到可開機的裝置，請插入開機磁碟後按任意鍵。', W / 2, H - 90, 28, '#ff8a8a', 'center', true);
  } else if (S.stage >= 7) {
    txt('正在載入作業系統…', W / 2, H - 120, 30, '#e6eef8', 'center', true);
    const st = STAGES.slice(0, 7).reduce((a, s) => a + s.dur, 0), k = clamp((S.bootT - st) / STAGES[7].dur, 0, 1);
    c.fillStyle = '#1b2a40'; c.fillRect(262, H - 80, 500, 14); c.fillStyle = '#39c6ff'; c.fillRect(262, H - 80, 500 * k, 14);
  } else txt('按 DEL 進入設定', 40, H - 40, 20, '#6f86a3');
  screenTex.needsUpdate = true;
}
function ringGauge(cx, cy, r, v, max, col, label, unit) {
  const c = sctx, a0 = Math.PI * .75, a1 = Math.PI * 2.25;
  c.lineCap = 'round'; c.lineWidth = 22; c.strokeStyle = '#1a2a42'; c.beginPath(); c.arc(cx, cy, r, a0, a1); c.stroke();
  c.strokeStyle = col; c.beginPath(); c.arc(cx, cy, r, a0, a0 + (a1 - a0) * clamp(v / max, 0, 1)); c.stroke();
  txt(v.toFixed(0), cx, cy - 6, 78, '#fff', 'center', true); txt(unit, cx, cy + 50, 26, '#9fb3cc', 'center'); txt(label, cx, cy + r + 10, 26, '#cfe0f2', 'center', true);
}
function drawMonitor(time) {
  const c = sctx, W = 1024, H = 576;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0e2038'); g.addColorStop(1, '#060e1b'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  txt('系統監控', 36, 40, 30, '#e6eef8', 'left', true); txt('System Monitor', 170, 42, 20, '#6f86a3');
  const tc = S.temp < 70 ? '#4be39b' : S.temp < 90 ? '#ffb547' : '#ff5d5d';
  ringGauge(210, 250, 135, S.temp, 105, tc, 'CPU 溫度', '°C');
  const rows = [['CPU 風扇', `${S.rpm.toFixed(0)} RPM`, S.rpm / 2200, '#39c6ff'], ['CPU 時脈', `${S.clock.toFixed(2)} GHz`, S.clock / 5.2, '#7cf0c4'],
    ['CPU 負載', `${S.load}%`, S.load / 100, '#b07cff'], ['整機功耗', `${S.watts.toFixed(0)} W`, S.watts / 450, '#ffb547'], ['記憶體頻寬', `${S.mem.toFixed(1)} GB/s`, S.mem / 90, '#3fd5ff']];
  rows.forEach(([k, v, f, col], i) => {
    const y = 100 + i * 52; txt(k, 440, y, 22, '#9fb3cc'); txt(v, 990, y, 24, '#fff', 'right', true);
    c.fillStyle = '#1a2a42'; c.fillRect(440, y + 16, 550, 8); c.fillStyle = col; c.fillRect(440, y + 16, 550 * clamp(f, 0, 1), 8);
  });
  // 溫度歷史
  const gx = 440, gy = 380, gw = 550, gh = 150;
  c.fillStyle = 'rgba(255,255,255,.03)'; c.fillRect(gx, gy, gw, gh); c.strokeStyle = '#22385a'; c.lineWidth = 1; c.strokeRect(gx, gy, gw, gh);
  txt('溫度紀錄（最近 30 秒）', gx + 10, gy + 18, 18, '#6f86a3');
  c.strokeStyle = 'rgba(255,93,93,.4)'; c.setLineDash([6, 6]); const yy = gy + gh - (95 - 20) / 85 * gh; c.beginPath(); c.moveTo(gx, yy); c.lineTo(gx + gw, yy); c.stroke(); c.setLineDash([]);
  txt('降頻 95°C', gx + gw - 8, yy - 12, 16, '#ff8a8a', 'right');
  c.strokeStyle = tc; c.lineWidth = 3; c.beginPath();
  S.hist.forEach((v, i) => { const x = gx + gw - (S.hist.length - 1 - i) * gw / 119, y = gy + gh - clamp((v - 20) / 85, 0, 1) * gh; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  if (S.throttle < .98) { c.fillStyle = 'rgba(255,60,60,' + (.6 + .3 * Math.sin(time * 8)) + ')'; c.fillRect(36, 488, 360, 50); txt('⚠ 過熱降頻中', 216, 513, 28, '#fff', 'center', true); }
  else if (!S.fanOn || !S.cooler) { txt(!S.cooler ? '⚠ 未安裝散熱器' : '⚠ CPU 風扇停止', 216, 513, 26, '#ffb547', 'center', true); }
  screenTex.needsUpdate = true;
}
function drawBIOS(time) {
  const c = sctx, W = 1024, H = 576;
  c.fillStyle = '#0b2a6e'; c.fillRect(0, 0, W, H); c.fillStyle = '#1d4fb8'; c.fillRect(0, 0, W, 64);
  txt('EDU-ATX UEFI BIOS 設定　｜　硬體監控 Hardware Monitor', 30, 32, 26, '#fff', 'left', true);
  const vcore = (1.05 + S.load / 100 * .3 * S.throttle).toFixed(3);
  const d = new Date(); const tm = S.cmosReset ? '2026/01/01  00:' + String(Math.floor(time) % 60).padStart(2, '0') : `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}  ${d.toTimeString().slice(0, 8)}`;
  const rows = [['CPU 溫度', `${S.temp.toFixed(1)} °C`], ['CPU 風扇轉速', `${S.rpm.toFixed(0)} RPM`], ['CPU 核心電壓 Vcore', `${vcore} V`], ['+12V', '12.096 V'], ['+5V', '5.040 V'], ['+3.3V', '3.312 V'],
    ['記憶體', `${S.ram * 16} GB　${S.ram === 1 ? '單通道' : '雙通道'}`], ['系統時間', tm]];
  rows.forEach(([k, v], i) => { const y = 110 + i * 50; txt(k, 60, y, 26, '#bcd3ff'); txt(v, 600, y, 26, '#fff', 'left', true); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(40, y + 22, W - 80, 1); });
  if (S.cmosReset) txt('⚠ 時間被重設：CMOS 電池曾被取下', 60, H - 40, 22, '#ffd27a');
  else txt('F10 儲存並離開　ESC 返回', 60, H - 40, 20, '#9fb3cc');
  screenTex.needsUpdate = true;
}

/* ============================================================
   點選
   ============================================================ */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(pickables.filter(o => o.visible && isVisibleChain(o)), false);
  return hits.length ? hits[0].object.userData.itemId : null;
}
function isVisibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', e => {
  if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dtm = performance.now() - down.t; down = null;
  if (moved > 7 || dtm > 600) return;
  const id = pick(e.clientX, e.clientY);
  if (id) select(id);
});
let hoverT = 0;
canvas.addEventListener('pointermove', e => {
  if (isTouch || e.buttons) return; const now = performance.now(); if (now - hoverT < 60) return; hoverT = now;
  const id = pick(e.clientX, e.clientY); hovered = id; canvas.style.cursor = id ? 'pointer' : 'grab';
});
controls.addEventListener('start', () => { if (flying) return; });

/* ============================================================
   介面事件
   ============================================================ */
$('#btnHome').onclick = goHome;
$('#btnExplode').onclick = () => { exploded = !exploded; $('#btnExplode').classList.toggle('on', exploded); tweenTo({ get v() { return explodeK; }, set v(x) { explodeK = x; } }, 'v', exploded ? 1 : 0, 1.0, null, 'explode'); if (exploded) toast('爆炸圖：可拆零件依安裝層次抬起，再按一次收回。'); };
$('#btnTour').onclick = () => toggleTour();
// ---- 語音教學設定 ----
function setVoice(on) {
  Voice.toggle(on);
  const b = $('#btnVoice'); b.classList.toggle('on', Voice.on); b.setAttribute('aria-pressed', Voice.on);
  b.querySelector('.tx').textContent = Voice.on ? '語音：開' : '語音：關';
}
Voice.onCaption = t => { const c = $('#caption'); c.textContent = t; c.classList.toggle('show', !!t); };
Voice.onState = v => { talking = v; };
Voice.onBlocked = () => { setVoice(false); toast('瀏覽器暫時無法朗讀，已關閉語音。請按「語音」按鈕重新開啟。', 5000, false); };
Voice.onVoices = () => {
  const sel = $('#vVoice'), list = Voice.list();
  sel.innerHTML = list.map(v => `<option value="${v.voiceURI}">${v.name}（${v.lang}）</option>`).join('') || '<option>（找不到中文聲音）</option>';
  if (Voice.voice) sel.value = Voice.voice.voiceURI;
  $('#voiceNote').textContent = list.length ? (list.some(v => /zh[-_]TW/i.test(v.lang)) ? '已找到臺灣華語聲音。' : '找不到臺灣華語聲音，將使用其他中文聲音。可在系統設定中安裝「中文（台灣）」語音。') : '此裝置沒有中文語音，請在系統設定安裝「中文（台灣）」語音套件。';
};
Voice.init();
if (!Voice.supported) { $('#btnVoice').disabled = true; $('#btnVoice').title = '此瀏覽器不支援語音朗讀'; $('#voiceSet').innerHTML = '<p class="muted">此瀏覽器不支援語音朗讀（Web Speech API）。建議使用 Chrome、Edge 或 Safari。</p>'; }
$('#btnVoice').onclick = () => {
  setVoice(!Voice.on);
  if (!Voice.on) return;
  if (touring && selected) select(selected, true);   // 導覽中途開啟：重新朗讀目前零件
  else Voice.say(selected ? `${DEF[selected].name}。${DEF[selected].role}` : '語音教學已開啟。點選任何零件，我會為你說明。');
};
$('#vRate').value = Voice.rate; $('#vRateV').textContent = (+Voice.rate).toFixed(1) + '×';
$('#vRate').oninput = e => { Voice.setRate(+e.target.value); $('#vRateV').textContent = (+e.target.value).toFixed(1) + '×'; };
$('#vVoice').onchange = e => Voice.setVoice(e.target.value);
$('#vTest').onclick = () => Voice.say('你好，我是導覽員小晶。這是主機板上的中央處理器，也就是電腦的大腦。', { force: true });
// ---- 畫質 ----
function refreshQ() { document.querySelectorAll('#segQ button').forEach(b => b.classList.toggle('on', b.dataset.q === quality)); }
document.querySelectorAll('#segQ button').forEach(b => b.onclick = () => { quality = b.dataset.q; try { localStorage.setItem('mb3d.quality', quality); } catch { /* 忽略 */ } applyQuality(); refreshQ(); });
refreshQ();
$('#btnSound').onclick = () => { const on = Snd.toggle(); $('#btnSound').classList.toggle('on', on); $('#btnSound').querySelector('.ic').textContent = on ? '🔊' : '🔇'; $('#btnSound').querySelector('.tx').textContent = on ? '音效：開' : '音效：關'; if (on) Snd.beep(1200, .06, 0, 'sine'); };
$('#btnHelp').onclick = () => $('#help').classList.add('show');
$('#helpX').onclick = () => $('#help').classList.remove('show');
$('#help').onclick = e => { if (e.target.id === 'help') $('#help').classList.remove('show'); };
$('#bPlay').onclick = () => {
  if (S.power === 'booting') { S.paused = !S.paused; if (S.paused) Voice.stop(); $('#bootMsg').textContent = S.paused ? '⏸ 已暫停，粒子與流程停在目前步驟。' : `步驟 ${S.stage + 1}／${STAGES.length}：${STAGES[S.stage].name}`; refreshUI(); }
  else if (S.power === 'running') { pressButton(); shutdown('已關機。'); }
  else startBoot();
};
$('#bReplay').onclick = () => { shutdown(null, true); startBoot(); };
$('#load').oninput = e => { A.load(+e.target.value); };
$('#tFan').onclick = () => { A.fan(); refreshUI(); };
$('#tGpu').onclick = () => { A.gpu(); refreshUI(); };
$('#tPsu').onclick = () => { A.psu(); refreshUI(); };
document.querySelectorAll('#segRam button').forEach(b => b.onclick = () => { A.ram(+b.dataset.v); refreshUI(); });
$('#dashToggle').onclick = () => { $('#dash').classList.toggle('collapsed'); $('#dashToggle').textContent = $('#dash').classList.contains('collapsed') ? '▴' : '▾'; };
$('#hintX').onclick = () => { $('#hint').style.opacity = 0; setTimeout(() => $('#hint').style.display = 'none', 500); };
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'Escape') { if ($('#help').classList.contains('show')) $('#help').classList.remove('show'); else goHome(); }
  if (e.key === ' ' && (e.target === document.body || e.target === canvas)) { e.preventDefault(); $('#bPlay').click(); }
  if (touring && e.key === 'ArrowRight') tourStep(1);
  if (touring && e.key === 'ArrowLeft') tourStep(-1);
});
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('顯示晶片資源不足，畫面暫停。請重新整理頁面。', 8000, false); });

// 桌面版：畫面中心左移避開右側儀表板；手機版：資訊面板開啟時畫面上移
function applyViewOffset() {
  const w = innerWidth, h = innerHeight;
  if (w >= 820) camera.setViewOffset(w, h, w < 1180 ? 130 : 150, 0, w, h);
  else if (h <= 520 && w > h) camera.setViewOffset(w, h, 120, 0, w, h);   // 手機橫向：儀表板在右側
  else if (document.body.classList.contains('info-open')) camera.setViewOffset(w, h, 0, h * .24, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
function layout() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  // 桌面版：把畫面中心往左移，避免被右側儀表板擋住
  applyViewOffset();
  document.body.classList.toggle('compact', w < 820);
  $('#hintText').textContent = isTouch ? '單指拖曳旋轉・雙指縮放／平移・點編號看零件' : '左鍵拖曳旋轉・滾輪縮放・右鍵平移・點選零件或編號';
}
addEventListener('resize', layout);
layout();
if (innerWidth < 820) { $('#dash').classList.add('collapsed'); $('#dashToggle').textContent = '▴'; }

/* ============================================================
   主迴圈
   ============================================================ */
const clock = new THREE.Clock();
const HL = new THREE.Color(0x2aa8ff), HEAT = new THREE.Color(1, .25, .04), VRMC = new THREE.Color(1, .5, .12), tmpC = new THREE.Color();
let scrT = 0, histT = 0;
const addC = (c, o, k) => { c.r += o.r * k; c.g += o.g * k; c.b += o.b * k; };
let simTime = 0;
let perfT = 0, perfN = 0, perfSum = 0, frameNo = 0, scrBlank = false;
function frame() {
  const real = clock.getDelta();
  step(Math.min(real, .1));
  // 自動畫質：每 2 秒依平均影格時間調整解析度
  perfSum += real; perfN++; perfT += real;
  if (perfT > 2) {
    const avg = perfSum / perfN;
    if (quality === 'auto' && !document.hidden) {
      if (avg > 1 / 38 && prScale > .6) { prScale -= .15; applyPR(); }
      else if (avg < 1 / 56 && prScale < 1) { prScale = Math.min(1, prScale + .1); applyPR(); }
    }
    perfT = perfSum = perfN = 0;
  }
  requestAnimationFrame(frame);
}
function step(dt, draw = true) {
  simTime += dt; const time = simTime;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(w.ease(k)); if (k >= 1) { tweens.splice(i, 1); w.done && w.done(); } }
  updateBoot(dt);
  simulate(dt);
  // 零件位置（拆裝 + 爆炸圖）
  for (const n in parts) { const p = parts[n]; p.obj.position[p.axis] = p.base + p.off + explodeK * p.ex; }
  // 風扇
  const sp = .12 * Math.PI * 2 / 60 * dt;
  fans.cpu.rotation.y -= S.rpm * sp; fans.psu.rotation.y += S.psuRpm * sp;
  fans.gpu0.rotation.z -= S.gpuRpm * sp; fans.gpu1.rotation.z -= S.gpuRpm * sp;
  // 燈效
  const hue = (time * .08) % 1;
  ramRGB.forEach((m, i) => { m.emissive.setHSL((hue + i * .07) % 1, .9, .55); m.emissiveIntensity = S.powered ? 1.6 : 0; });
  gpuRGB.emissive.setHSL((hue + .5) % 1, .9, .55); gpuRGB.emissiveIntensity = S.powered && S.gpu ? 1.8 : 0;
  pwrRing.emissiveIntensity = S.powered ? 2 + Math.sin(time * 3) * .3 : (S.psuOn && S.atx ? .25 : 0);
  psuLed.emissiveIntensity = S.psuOn ? 2 : 0;
  lanLed.g.emissiveIntensity = S.lanCable && S.powered ? 2 : 0;
  lanLed.o.emissiveIntensity = S.lanCable && S.power === 'running' && Math.sin(time * 18 + Math.sin(time * 5) * 3) > 0 ? 2 : 0;
  // 材質高亮與發熱發光
  const pulse = .35 + .25 * Math.sin(time * 5);
  const heatK = clamp((S.temp - 55) / 45, 0, 1) * .9, vrmK = S.powered ? clamp(S.cpuW / 150, 0, 1) * .9 : 0;
  for (const id in items) {
    const it = items[id], hl = (id === selected || id === stageFocus) ? pulse : id === hovered ? .14 : 0;
    if (!hl && !it._hl && id !== 'cpu' && id !== 'vrm') continue;   // 沒有變化的零件略過
    it._hl = hl;
    for (const m of it.mats) {
      tmpC.copy(m.userData.e0);
      if (hl) addC(tmpC, HL, hl);
      m.emissive.copy(tmpC); m.emissiveIntensity = 1;
    }
  }
  glowMats.heat.forEach(m => addC(m.emissive, HEAT, heatK));
  glowMats.vrm.forEach(m => addC(m.emissive, VRMC, vrmK));
  updateFlows(dt);
  updateGuide(dt, time);
  // 導覽
  if (touring && !Voice.on) { tourT += dt; if (tourT > 11) tourStep(1); }
  // 螢幕與儀表板
  histT += dt; if (histT > .25) { histT = 0; if (S.power === 'running') { S.hist.push(S.temp); if (S.hist.length > 120) S.hist.shift(); } }
  scrT += dt;
  if (scrT > .12) { scrT = 0; if (S.powered || !scrBlank) drawScreen(time); scrBlank = !S.powered; }
  dashT += dt; if (dashT > .1) { dashT = 0; updateDash(); }
  Snd.update(S.rpm + S.gpuRpm * .5 + S.psuRpm * .3);
  controls.update();
  if (!draw) return;
  frameNo++;
  const guideMoving = Math.abs(((G.target - G.s + PER / 2) % PER + PER) % PER - PER / 2) > .05;
  if (tweens.length || guideMoving || frameNo % 20 === 0) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  updateLabels();
}
function updateFlows(dt) {
  for (const k in FLOWS) {
    const f = FLOWS[k];
    f.k += ((f.on ? 1 : 0) - f.k) * Math.min(1, dt * 4);
    const vis = f.k > .02; f.line.visible = vis; f.lineMat.opacity = .35 * f.k; f.mat.opacity = .95 * f.k;
    if (!S.paused) f.phase = (f.phase + dt * 9 * f.speed / f.len) % 1;
    const n = f.ps.length;
    for (let i = 0; i < n; i++) {
      const m = f.ps[i]; m.visible = vis;
      if (vis) { f.path.getPointAt((f.phase + i / n) % 1, m.position); m.scale.setScalar(.6 + .6 * f.k); }
    }
  }
}

// 開場：從遠處飛入全景
const ov = overview();
camera.position.set(ov.p.x + 40, ov.p.y + 40, ov.p.z + 60);
controls.target.copy(ov.t);
refreshUI();
drawScreen(0);
requestAnimationFrame(() => {
  $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 700);
  flyTo(ov, 2.6);
  setTimeout(() => say('歡迎來到<b>主機板 3D 教室</b>！點編號認識零件，或點我開始導覽。', 7), 1800);
  if (new URLSearchParams(location.search).has('tour')) setTimeout(() => { if (!touring) toggleTour(false); }, 3000);   // 從 App 捷徑「開始導覽課程」進入
  setTimeout(() => { $('#hint').style.opacity = 0; setTimeout(() => $('#hint').style.display = 'none', 600); }, 14000);
});
frame();
window.__mbReady = true;

// 測試用：網址加上 ?debug 才暴露內部狀態（瀏覽器主控台可查看）
if (new URLSearchParams(location.search).has('debug')) window.__mb = { S, select, goHome, startBoot, A, camera, controls, FLOWS, tick: (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) step(dt, false); } };
