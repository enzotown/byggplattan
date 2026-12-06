/* Byggplattan — en pixlig byggplatta där barnet fyller en ritning med klossar.
   Välj trä, sten eller löv, tryck (eller dra) på de streckade rutorna.
   När ritningen är full blir det en färdig sak: en pall, en bro, en koja, en eldstad.
   Inget kan gå förlorat: fel kloss studsar bara tillbaka, och allt går att ta bort igen. */
'use strict';

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');

/* ---------------- palett ---------------- */
const COL = {
  bg1: '#f7ead0', bg2: '#f1dcb4',
  ink: '#4a3f39', dim: '#8a7a6d', cream: '#fffaf3', cream2: '#fdf3e2',
  sand: '#efddba', sandD: '#d9c39a', sandL: '#f8ecd2',
  wood: '#d08b4a', woodL: '#efbe7d', woodD: '#a5642c', woodDD: '#7d4718',
  stone: '#aab3b9', stoneL: '#d6dde1', stoneD: '#7d868d',
  leaf: '#79c169', leafL: '#a9e096', leafD: '#4c8d43',
  star: '#f7c948', starD: '#dfa616',
  mint: '#7bcbb6', mintD: '#4fae94',
  fire: '#f2913f', fireL: '#ffd166', fireD: '#d96b2f'
};
const MATS = {
  tra: { namn: 'trä', bas: COL.wood, ljus: COL.woodL, mork: COL.woodD },
  sten: { namn: 'sten', bas: COL.stone, ljus: COL.stoneL, mork: COL.stoneD },
  lov: { namn: 'löv', bas: COL.leaf, ljus: COL.leafL, mork: COL.leafD }
};
const MAT_ORDER = ['tra', 'sten', 'lov'];

/* ---------------- ritningar (8x8) ---------------- */
const RECIPES = [
  {
    namn: 'Pallen', sager: 'En pall!', kind: 'pall', rows: [
      '........',
      '........',
      '........',
      '..TTTT..',
      '..S..S..',
      '........',
      '........',
      '........']
  },
  {
    namn: 'Bron', sager: 'En bro!', kind: 'bro', rows: [
      '........',
      '........',
      '........',
      '.TTTTTT.',
      '.S....S.',
      '........',
      '........',
      '........']
  },
  {
    namn: 'Kojan', sager: 'En koja!', kind: 'koja', rows: [
      '........',
      '........',
      '...LL...',
      '..LLLL..',
      '..TTTT..',
      '..T..T..',
      '........',
      '........']
  },
  {
    namn: 'Eldstaden', sager: 'En eldstad!', kind: 'eld', rows: [
      '........',
      '........',
      '........',
      '..SSSS..',
      '.S.TT.S.',
      '..SSSS..',
      '........',
      '........']
  }
];

function parseRecipe(rec) {
  const map = [], req = { tra: 0, sten: 0, lov: 0 };
  for (let r = 0; r < 8; r++) {
    const row = [];
    for (let c = 0; c < 8; c++) {
      const ch = rec.rows[r].charAt(c);
      const m = ch === 'T' ? 'tra' : ch === 'S' ? 'sten' : ch === 'L' ? 'lov' : null;
      row.push(m);
      if (m) req[m]++;
    }
    map.push(row);
  }
  rec.map = map;
  rec.req = req;
  // bounding box, för att rita objektet på ritningens plats
  let r0 = 8, r1 = -1, c0 = 8, c1 = -1;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (map[r][c]) {
    r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
  }
  rec.box = { r0, r1, c0, c1 };
  return rec;
}
RECIPES.forEach(parseRecipe);

/* ---------------- läge ---------------- */
let W = 0, H = 0, DPR = 1;
const L = {
  topH: 0, grid: { x: 0, y: 0, side: 0 }, cell: 0, panel: { x: 0, y: 0, w: 0, h: 0 },
  pal: { x: 0, y: 0, w: 0, h: 0 }, pbtn: [], home: null, tom: null,
  play: null, fri: null, igen: null, kotten: { x: 0, y: 0, s: 0 }, landscape: true
};

const G = {
  screen: 'intro', mode: 'spela',
  ri: 0, blocks: [], sel: 'tra',
  t: 0, last: 0,
  build: null, flash: null, bubble: null,
  sparks: [], confetti: [],
  stars: 0, total: 0,
  hits: [], down: false, lastCell: null,
  wave: 0, idle: 0, hintT: 0
};

/* Skolappar's snippet (index.html): each blueprint is a round and a level, for a teacher's class mode */
const report = (name, value) => window.skolappar?.event(name, value);
const felRutor = new Set();   // cells of this blueprint that got a wrong block first
function nyRitning() {
  felRutor.clear();
  report('round_start');
  report('level', G.ri + 1);
}

function newBlocks() {
  G.blocks = [];
  for (let r = 0; r < 8; r++) G.blocks.push([null, null, null, null, null, null, null, null]);
}

/* ---------------- hjälp ---------------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function rr(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function el(cx, cy, rx, ry, col) {
  ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), 0, 0, Math.PI * 2);
  ctx.fillStyle = col; ctx.fill();
}
function ci(cx, cy, r, col) {
  ctx.beginPath(); ctx.arc(cx, cy, Math.abs(r), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
}
function text(str, x, y, size, col, align, weight) {
  ctx.font = (weight || 'bold') + ' ' + Math.round(size) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = col;
  ctx.fillText(str, x, y);
}
function mw(str, size, weight) {
  ctx.font = (weight || 'bold') + ' ' + Math.round(size) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  return ctx.measureText(str).width;
}
function star(cx, cy, r, col, col2) {
  ctx.save(); ctx.translate(cx, cy); ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
    i ? ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = col2 || col; ctx.stroke();
  ctx.restore();
}

/* ---------------- ljud ---------------- */
let actx = null;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol || 0.05, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
const NOTES = { tra: 330, sten: 233, lov: 440 };
const sfx = {
  pick: () => tone(520, 0.07, 'triangle', 0.035, 0, 660),
  place: (m) => { tone(NOTES[m] || 330, 0.12, 'triangle', 0.055, 0, (NOTES[m] || 330) * 1.35); tone((NOTES[m] || 330) * 0.5, 0.1, 'sine', 0.03); },
  remove: () => tone(240, 0.1, 'triangle', 0.035, 0, 170),
  nope: () => { tone(190, 0.09, 'sine', 0.04); tone(160, 0.1, 'sine', 0.03, 0.09); },
  star: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'sine', 0.045, i * 0.08)); },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.05, i * 0.12)); },
  pop: () => tone(600, 0.1, 'sine', 0.04, 0, 900)
};

/* ---------------- röst ---------------- */
let voice = null, voiceTried = false;
function speak(str) {
  /* rösten är en inspelad mp3-fil (Shipholm TTS) – saknas den är appen tyst */
  if (!str) return;
  if (window.__rost && window.__rost(str)) return;
}

/* ---------------- spara ---------------- */
function loadTotal() {
  try { G.total = parseInt(localStorage.getItem('byggplattan-byggt') || '0', 10) || 0; } catch (e) { G.total = 0; }
}
function saveTotal() {
  try { localStorage.setItem('byggplattan-byggt', String(G.total)); } catch (e) { /* privat läge */ }
}

/* ---------------- layout ---------------- */
function layout() {
  const pad = Math.max(8, Math.min(W, H) * 0.026);
  L.topH = clamp(H * 0.10, 52, 92);
  L.landscape = W >= H;
  L.pbtn = [];
  if (L.landscape) {
    const panelW = clamp(W * 0.31, 250, 420);
    L.panel = { x: W - pad - panelW, y: L.topH + pad * 0.4, w: panelW, h: H - L.topH - pad * 1.4 };
    const palH = clamp(H * 0.16, 72, 116);
    const areaW = W - panelW - pad * 3;
    const availH = H - L.topH - pad * 2.2 - palH;
    const side = Math.max(120, Math.min(areaW, availH));
    L.grid = { x: pad + (areaW - side) / 2, y: L.topH + pad * 0.4 + (availH - side) / 2, side };
    L.pal = { x: pad, y: L.grid.y + side + pad * 0.7, w: areaW, h: palH };
  } else {
    const panelH = clamp(H * 0.175, 108, 200);
    L.panel = { x: pad, y: L.topH + pad * 0.3, w: W - pad * 2, h: panelH };
    const palH = clamp(H * 0.115, 76, 110);
    const availH = H - L.topH - panelH - palH - pad * 3.2;
    const side = Math.max(120, Math.min(W - pad * 2, availH));
    L.grid = { x: (W - side) / 2, y: L.panel.y + panelH + pad * 0.6, side };
    L.pal = { x: pad, y: L.grid.y + side + pad * 0.7, w: W - pad * 2, h: palH };
  }
  L.cell = L.grid.side / 8;

  // materialknappar
  const bs = Math.min(L.pal.h * 0.72, L.pal.w / 4.4);
  const gap = Math.min(bs * 0.28, L.pal.w * 0.05);
  const totalW = MAT_ORDER.length * bs + (MAT_ORDER.length - 1) * gap;
  const x0 = L.pal.x + (L.pal.w - totalW) / 2;
  const y0 = L.pal.y + (L.pal.h - bs) / 2 - bs * 0.05;
  MAT_ORDER.forEach((m, i) => {
    L.pbtn.push({ id: 'mat:' + m, mat: m, x: x0 + i * (bs + gap), y: y0, w: bs, h: bs });
  });

  // hemknapp och stjärnor i toppen
  const hr = clamp(L.topH * 0.26, 18, 30);
  L.home = { id: 'hem', x: W - pad - hr, y: L.topH / 2, r: hr };
  L.starBox = { x: W - pad - hr * 2 - 14, y: L.topH / 2 };

  // kotten i toppen – hall 80×80-hornet uppe till vanster fritt at Skolappars Kotten
  const ks = clamp(L.topH * 0.80, 34, 84);
  L.kotten = { x: Math.max(pad + ks * 0.5, 84 + ks * 0.5), y: L.topH - 4, s: ks };

  // knappar
  const cr = clamp(Math.min(W, H) * 0.085, 38, 64);
  L.play = { id: 'play', x: W / 2, y: H * 0.66, r: cr };
  L.fri = { id: 'fri', x: W / 2, y: H * 0.66 + cr + 72, w: Math.min(W * 0.62, 300), h: 54 };
  L.igen = { id: 'igen', x: W / 2, y: H * 0.68, r: cr };
  // TÖM-knapp i panelen
  if (L.landscape) {
    const tw = Math.min(L.panel.w * 0.52, 168), th = 46;
    L.tom = { id: 'tom', x: L.panel.x + L.panel.w / 2 - tw / 2, y: L.panel.y + L.panel.h - th - 12, w: tw, h: th };
  } else {
    const tw = Math.min(L.panel.w * 0.22, 120), th = 38;
    L.tom = { id: 'tom', x: L.panel.x + L.panel.w - tw - 12, y: L.panel.y + L.panel.h - th - 10, w: tw, h: th };
  }
}

/* ---------------- rita kloss ---------------- */
function drawBlock(x, y, s, mat, opt) {
  opt = opt || {};
  const m = MATS[mat]; if (!m) return;
  const p = Math.max(1, s * 0.045);
  ctx.save();
  if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
  if (opt.scale != null && opt.scale !== 1) {
    ctx.translate(x + s / 2, y + s / 2); ctx.scale(opt.scale, opt.scale); ctx.translate(-s / 2, -s / 2);
    x = 0; y = 0;
  }
  rr(x + p, y + p, s - p * 2, s - p * 2, s * 0.14);
  ctx.fillStyle = m.bas; ctx.fill();
  // ljus kant uppe till vänster
  ctx.save(); rr(x + p, y + p, s - p * 2, s - p * 2, s * 0.14); ctx.clip();
  ctx.fillStyle = m.ljus;
  ctx.fillRect(x + p, y + p, s - p * 2, s * 0.16);
  ctx.fillRect(x + p, y + p, s * 0.14, s - p * 2);
  ctx.fillStyle = m.mork;
  ctx.fillRect(x + p, y + s - p - s * 0.15, s - p * 2, s * 0.15);
  ctx.fillRect(x + s - p - s * 0.14, y + p, s * 0.14, s - p * 2);
  // materialmönster
  if (mat === 'tra') {
    ctx.strokeStyle = m.mork; ctx.lineWidth = Math.max(1, s * 0.035); ctx.globalAlpha = (opt.alpha || 1) * 0.55;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.16, y + s * (0.28 + i * 0.2));
      ctx.lineTo(x + s * 0.84, y + s * (0.28 + i * 0.2) - s * 0.03);
      ctx.stroke();
    }
  } else if (mat === 'sten') {
    ctx.fillStyle = m.ljus; ctx.globalAlpha = (opt.alpha || 1) * 0.7;
    ci(x + s * 0.36, y + s * 0.40, s * 0.075, m.ljus);
    ci(x + s * 0.64, y + s * 0.62, s * 0.055, m.ljus);
    ci(x + s * 0.55, y + s * 0.30, s * 0.04, m.ljus);
  } else {
    ctx.fillStyle = m.ljus; ctx.globalAlpha = (opt.alpha || 1) * 0.85;
    ci(x + s * 0.34, y + s * 0.42, s * 0.09, m.ljus);
    ci(x + s * 0.64, y + s * 0.56, s * 0.10, m.ljus);
    ci(x + s * 0.58, y + s * 0.28, s * 0.06, m.ljus);
    ctx.strokeStyle = m.mork; ctx.lineWidth = Math.max(1, s * 0.03); ctx.globalAlpha = (opt.alpha || 1) * 0.6;
    ctx.beginPath(); ctx.moveTo(x + s * 0.5, y + s * 0.16); ctx.lineTo(x + s * 0.5, y + s * 0.86); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* ---------------- rita färdig sak ---------------- */
function drawObj(kind, cx, cy, s) {
  const u = s / 100;
  const R = (x, y, w, h, col, rad) => {
    rr(cx + (x - 50) * u, cy + (y - 50) * u, w * u, h * u, (rad || 0) * u);
    ctx.fillStyle = col; ctx.fill();
  };
  if (kind === 'pall') {
    el(cx, cy + 45 * u, 46 * u, 8 * u, 'rgba(74,63,57,.13)');
    R(12, 24, 76, 14, COL.woodL, 3);
    R(12, 36, 76, 8, COL.woodD, 3);
    R(20, 42, 9, 20, COL.woodD, 2);
    R(71, 42, 9, 20, COL.woodD, 2);
    R(14, 60, 20, 10, COL.stone, 3);
    R(66, 60, 20, 10, COL.stoneD, 3);
  } else if (kind === 'bro') {
    el(cx, cy + 48 * u, 48 * u, 7 * u, 'rgba(74,63,57,.12)');
    R(4, 44, 92, 9, COL.wood, 2);
    R(4, 38, 92, 7, COL.woodL, 2);
    R(12, 52, 11, 32, COL.stone, 3);
    R(77, 52, 11, 32, COL.stoneD, 3);
    R(9, 20, 5, 20, COL.woodD, 2);
    R(86, 20, 5, 20, COL.woodD, 2);
    R(9, 18, 82, 5, COL.wood, 2);
  } else if (kind === 'koja') {
    el(cx, cy + 47 * u, 44 * u, 7 * u, 'rgba(74,63,57,.13)');
    R(20, 40, 60, 46, COL.wood, 3);
    ctx.strokeStyle = COL.woodD; ctx.lineWidth = Math.max(1, 2 * u);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(cx + (20 + i * 15 - 50) * u, cy + (40 - 50) * u);
      ctx.lineTo(cx + (20 + i * 15 - 50) * u, cy + (86 - 50) * u); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 42 * u, cy - 4 * u); ctx.lineTo(cx, cy - 40 * u); ctx.lineTo(cx + 42 * u, cy - 4 * u);
    ctx.closePath(); ctx.fillStyle = COL.leaf; ctx.fill();
    ctx.strokeStyle = COL.leafD; ctx.lineWidth = Math.max(1.5, 3 * u); ctx.stroke();
    R(44, 66, 14, 20, COL.woodDD, 2);
    ci(cx + 55 * u, cy + 76 * u, 1.4 * u, COL.star);
  } else if (kind === 'eld') {
    el(cx, cy + 40 * u, 44 * u, 8 * u, 'rgba(74,63,57,.12)');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      el(cx + Math.cos(a) * 34 * u, cy + Math.sin(a) * 15 * u + 26 * u, 8 * u, 6 * u,
        i % 2 ? COL.stone : COL.stoneL);
    }
    R(26, 34, 48, 8, COL.woodD, 3);
    R(32, 27, 36, 8, COL.wood, 3);
    ctx.beginPath();
    ctx.moveTo(cx - 9 * u, cy + 20 * u); ctx.quadraticCurveTo(cx - 2 * u, cy - 16 * u, cx + 3 * u, cy + 20 * u);
    ctx.closePath(); ctx.fillStyle = COL.fire; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 3 * u, cy + 20 * u); ctx.quadraticCurveTo(cx + 2 * u, cy - 4 * u, cx + 7 * u, cy + 20 * u);
    ctx.closePath(); ctx.fillStyle = COL.fireL; ctx.fill();
  }
}

/* ---------------- ritning i panelen ---------------- */
function drawPattern(box, rec, placed) {
  const u = Math.min(box.w / 8, box.h / 8);
  const ox = box.x + (box.w - u * 8) / 2, oy = box.y + (box.h - u * 8) / 2;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const m = rec.map[r][c]; if (!m) continue;
    const done = placed && placed[r][c] === m;
    drawBlock(ox + c * u, oy + r * u, u, m, { alpha: done ? 1 : 0.55 });
  }
}

/* ---------------- skärmar ---------------- */
function frame(now) {
  const dt = Math.min(0.05, (now - (G.last || now)) / 1000);
  G.last = now;
  G.t += dt;
  update(dt);

  // bakgrund
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, COL.bg1); bg.addColorStop(1, COL.bg2);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // små prickar i bakgrunden
  ctx.fillStyle = 'rgba(160,132,94,.10)';
  const step = Math.max(28, W / 26);
  for (let y = step; y < H; y += step) for (let x = (Math.round(y / step) % 2 ? step / 2 : step); x < W; x += step) ci(x, y, 1.6, 'rgba(160,132,94,.14)');

  G.hits = [];

  if (G.screen === 'intro') drawIntro();
  else if (G.screen === 'klar') drawKlar();
  else drawSpel();

  drawBubble();
  drawParticles();

  if (G.hintT > 0) G.hintT -= dt;
}

function drawHeader() {
  KOTTEN.drawAtFeet(ctx, L.kotten.x, L.kotten.y, L.kotten.s, { wave: Math.sin(G.t * 2.2) > 0.55 ? 0.55 : 0.1 });
  const tx = L.kotten.x + L.kotten.s * 0.5 + 10;
  const titleSize = clamp(Math.min(L.topH * 0.28, (L.starBox.x - 3 * clamp(L.topH * 0.13, 9, 15) * 2.5 - 20 - tx) / 5.4), 13, 27);
  /* namnet får inte gå in under stjärnorna – får det inte plats (smal telefon) står det bara på startskärmen */
  const sr0 = clamp(L.topH * 0.13, 9, 15);
  ctx.font = 'bold ' + Math.round(titleSize) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  if (tx + ctx.measureText('Byggplattan').width < L.starBox.x - 3 * sr0 * 2.5 - sr0 - 8) text('Byggplattan', tx, L.topH * 0.48, titleSize, COL.ink, 'left');
  // stjärnor för omgången
  const sr = clamp(L.topH * 0.13, 9, 15);
  const gap = sr * 2.5;
  for (let i = 0; i < 4; i++) {
    const x = L.starBox.x - (3 - i) * gap;
    if (i < G.stars) star(x, L.starBox.y, sr, COL.star, COL.starD);
    else { ci(x, L.starBox.y, sr * 0.82, 'rgba(255,250,243,.75)'); ctx.strokeStyle = 'rgba(74,63,57,.18)'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  // hemknapp
  const h = L.home;
  ci(h.x, h.y, h.r, 'rgba(255,250,243,.85)');
  ctx.strokeStyle = 'rgba(74,63,57,.16)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.stroke();
  const s = h.r;
  ctx.fillStyle = COL.ink;
  ctx.beginPath();
  ctx.moveTo(h.x - s * 0.52, h.y + s * 0.02);
  ctx.lineTo(h.x, h.y - s * 0.45);
  ctx.lineTo(h.x + s * 0.52, h.y + s * 0.02);
  ctx.closePath(); ctx.fill();
  rr(h.x - s * 0.36, h.y - s * 0.02, s * 0.72, s * 0.46, s * 0.08); ctx.fill();
  G.hits.push({ id: 'hem', x: h.x, y: h.y, w: h.r * 2.6, h: h.r * 2.6 });
}

function drawIntro() {
  drawHeader();
  const cy = H * 0.33;
  const ks = clamp(Math.min(W, H) * 0.26, 90, 220);
  KOTTEN.drawAtFeet(ctx, W / 2, cy + ks * 0.55, ks, { wave: Math.sin(G.t * 2) > 0.3 ? 0.5 : 0.1 });
  text('Bygg med klossar!', W / 2, cy + ks * 0.55 + Math.min(H * 0.10, 64), clamp(Math.min(W, H) * 0.055, 20, 40), COL.ink);
  if (G.total > 0) {
    text('Du har byggt ' + G.total + (G.total === 1 ? ' sak' : ' saker'), W / 2, cy + ks * 0.55 + Math.min(H * 0.10, 64) + clamp(H * 0.05, 20, 38), clamp(H * 0.024, 12, 18), COL.dim, 'center', 'normal');
  }
  drawBigButton(L.play, 'play', COL.mint, COL.mintD, 1 + 0.03 * Math.sin(G.t * 4));
  text('BYGG', W / 2, L.play.y + L.play.r + 22, clamp(L.play.r * 0.42, 13, 19), COL.ink);
  // bygg själv
  const f = L.fri;
  rr(f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, f.h / 2);
  ctx.fillStyle = 'rgba(255,250,243,.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(74,63,57,.18)'; ctx.lineWidth = 2; ctx.stroke();
  text('BYGG SJÄLV', f.x, f.y, clamp(f.h * 0.34, 13, 18), COL.ink);
  G.hits.push({ id: 'fri', x: f.x, y: f.y, w: f.w, h: f.h });
}

function drawBigButton(b, id, col, colD, pulse) {
  const r = b.r * (pulse || 1);
  el(b.x, b.y + r * 0.16, r * 0.95, r * 0.22, 'rgba(74,63,57,.12)');
  ci(b.x, b.y, r, colD);
  ci(b.x, b.y, r * 0.93, col);
  // play-ikon
  ctx.beginPath();
  ctx.moveTo(b.x - r * 0.24, b.y - r * 0.36);
  ctx.lineTo(b.x + r * 0.38, b.y);
  ctx.lineTo(b.x - r * 0.24, b.y + r * 0.36);
  ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.fill();
  G.hits.push({ id: id, x: b.x, y: b.y, w: r * 2.3, h: r * 2.3 });
}

function drawKlar() {
  drawHeader();
  text('Du byggde allt!', W / 2, H * 0.20, clamp(Math.min(W, H) * 0.07, 22, 46), COL.ink);
  const recs = RECIPES;
  const sz = clamp(Math.min(W * 0.18, H * 0.16), 44, 110);
  const gap = sz * 0.28;
  const totalW = recs.length * sz + (recs.length - 1) * gap;
  const y = H * 0.40;
  recs.forEach((rec, i) => {
    const x = W / 2 - totalW / 2 + sz / 2 + i * (sz + gap);
    const bob = Math.sin(G.t * 2 + i) * sz * 0.03;
    drawObj(rec.kind, x, y + bob, sz);
  });
  drawBigButton(L.igen, 'igen', COL.mint, COL.mintD, 1 + 0.03 * Math.sin(G.t * 4));
  text('IGEN', W / 2, L.igen.y + L.igen.r + 22, clamp(L.igen.r * 0.4, 13, 18), COL.ink);
  const f = { id: 'fri', x: W / 2, y: L.igen.y + L.igen.r + 74, w: Math.min(W * 0.55, 260), h: 50 };
  rr(f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, f.h / 2);
  ctx.fillStyle = 'rgba(255,250,243,.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(74,63,57,.18)'; ctx.lineWidth = 2; ctx.stroke();
  text('BYGG SJÄLV', f.x, f.y, clamp(f.h * 0.32, 12, 17), COL.ink);
  G.hits.push({ id: 'fri', x: f.x, y: f.y, w: f.w, h: f.h });

  if (G.confetti.length === 0 && G.stars > 0) burstConfetti();
}

/* ---------------- spelplanen ---------------- */
function drawSpel() {
  drawHeader();
  const rec = (G.mode === 'fri') ? null : RECIPES[G.ri];

  // plattan
  const g = L.grid;
  rr(g.x - 6, g.y - 6, g.side + 12, g.side + 12, 18);
  ctx.fillStyle = COL.sandD; ctx.fill();
  rr(g.x, g.y, g.side, g.side, 14);
  ctx.fillStyle = COL.sandL; ctx.fill();
  ctx.save(); rr(g.x, g.y, g.side, g.side, 14); ctx.clip();
  ctx.strokeStyle = 'rgba(150,118,78,.16)'; ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(g.x + i * L.cell, g.y); ctx.lineTo(g.x + i * L.cell, g.y + g.side); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(g.x, g.y + i * L.cell); ctx.lineTo(g.x + g.side, g.y + i * L.cell); ctx.stroke();
  }
  ctx.restore();

  // ritning + placerade klossar
  const bp = rec ? rec.map : null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const x = g.x + c * L.cell, y = g.y + r * L.cell, s = L.cell;
    const want = bp ? bp[r][c] : null;
    const has = G.blocks[r][c];
    if (want && !has && !G.build) {
      const m = MATS[want];
      rr(x + s * 0.09, y + s * 0.09, s * 0.82, s * 0.82, s * 0.14);
      ctx.fillStyle = m.bas; ctx.globalAlpha = 0.20; ctx.fill(); ctx.globalAlpha = 1;
      ctx.save();
      ctx.setLineDash([Math.max(3, s * 0.10), Math.max(3, s * 0.09)]);
      ctx.strokeStyle = m.mork; ctx.lineWidth = Math.max(1.5, s * 0.05);
      rr(x + s * 0.09, y + s * 0.09, s * 0.82, s * 0.82, s * 0.14);
      ctx.stroke();
      ctx.restore();
    }
    if (has && !G.build) {
      let sc = 1;
      if (G.flash && G.flash.r === r && G.flash.c === c && G.flash.bad) sc = 1 + Math.sin(G.flash.t * 40) * 0.05;
      drawBlock(x, y, s, has, { scale: sc });
    }
    if (G.build) {
      // klossarna lyfter och bleknar medan saken byggs
      const t = G.build.t;
      if (has && t < 0.9) {
        const k = clamp(t / 0.9, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1 - k;
        const bob = Math.sin(G.t * 14 + r + c) * s * 0.06 * k;
        drawBlock(x, y - k * s * 0.5 + bob, s, has, { scale: 1 - k * 0.35 });
        ctx.restore();
      }
    }
  }

  // den färdiga saken
  if (G.build) {
    const t = G.build.t;
    const rec2 = RECIPES[G.build.ri];
    const b = rec2.box;
    const cw = (b.c1 - b.c0 + 1) * L.cell, ch = (b.r1 - b.r0 + 1) * L.cell;
    const cx = g.x + (b.c0 + b.c1 + 1) * L.cell / 2;
    const cy = g.y + (b.r0 + b.r1 + 1) * L.cell / 2;
    const base = Math.max(cw, ch) * 1.5;
    if (t > 0.55) {
      const k = clamp((t - 0.55) / 0.6, 0, 1);
      const sc = 0.5 + 0.5 * k + Math.sin(clamp((t - 0.55) / 0.5, 0, 1) * Math.PI) * 0.12;
      drawObj(rec2.kind, cx, cy, base * sc * k);
    }
  }

  // panelen
  drawPanel(rec);

  // färgknappar
  drawPalette(rec);

  // stjärnor som flyger
  if (G.build && G.build.t > 1.0 && !G.build.starred) {
    G.build.starred = true;
    sfx.star();
    const b = RECIPES[G.build.ri].box;
    const cx = g.x + (b.c0 + b.c1 + 1) * L.cell / 2;
    const cy = g.y + (b.r0 + b.r1 + 1) * L.cell / 2;
    for (let i = 0; i < 10; i++) {
      G.sparks.push({
        x: cx + (Math.random() - 0.5) * L.cell * 5, y: cy - Math.random() * L.cell * 3,
        vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 180 - 40,
        r: 6 + Math.random() * 9, life: 1.2, t: 0, star: i % 3 === 0
      });
    }
  }
}

function drawChip(m, got, n, x, y, rowH) {
  const iconS = Math.min(rowH * 0.92, 40);
  drawBlock(x, y - iconS / 2, iconS, m);
  const fs = clamp(rowH * 0.60, 12, 22);
  text(got + '/' + n, x + iconS + 8, y, fs, got >= n ? COL.leafD : COL.ink, 'left');
  // små rutor som visar hur många som är kvar – lättare att se än siffran
  const sq = Math.min(11, rowH * 0.26);
  const sx = x + iconS + 8 + mw(n + '/' + n, fs) + 12;
  for (let k = 0; k < n && k < 8; k++) {
    rr(sx + k * (sq + 4), y - sq / 2, sq, sq, 2.5);
    ctx.fillStyle = k < got ? MATS[m].bas : 'rgba(74,63,57,.13)';
    ctx.fill();
  }
  return sx + Math.min(n, 8) * (sq + 4);
}

function drawPanel(rec) {
  const p = L.panel;
  rr(p.x, p.y, p.w, p.h, 20);
  ctx.fillStyle = 'rgba(255,250,243,.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(74,63,57,.12)'; ctx.lineWidth = 2; ctx.stroke();

  if (G.mode === 'fri') {
    const cy = p.y + p.h * 0.30;
    text('BYGG SJÄLV', p.x + p.w / 2, cy, clamp(p.w * 0.05, 13, 20), COL.dim, 'center');
    text('Välj en kloss och tryck på plattan.', p.x + p.w / 2, cy + clamp(p.h * 0.12, 24, 40),
      clamp(p.w * 0.038, 11, 16), COL.dim, 'center', 'normal');
  } else {
    const mats = MAT_ORDER.filter(m => rec.req[m] > 0);
    const placed = countPlaced();
    if (L.landscape) {
      const box = { x: p.x + p.w * 0.16, y: p.y + p.h * 0.05, w: p.w * 0.68, h: Math.min(p.w * 0.68, p.h * 0.36) };
      drawPattern(box, rec, G.blocks);
      text(rec.namn.toUpperCase(), p.x + p.w / 2, box.y + box.h + 24, clamp(p.w * 0.055, 13, 21), COL.ink);
      const rowH = clamp(p.h * 0.12, 26, 42);
      let y = box.y + box.h + 56;
      const left = p.x + p.w * 0.12;
      mats.forEach(m => {
        drawChip(m, Math.min(placed[m] || 0, rec.req[m]), rec.req[m], left, y, rowH);
        y += rowH + 6;
      });
    } else {
      const side = Math.min(p.h * 0.72, p.w * 0.26);
      const box = { x: p.x + 12, y: p.y + (p.h - side) / 2, w: side, h: side };
      drawPattern(box, rec, G.blocks);
      const tx = box.x + side + 16;
      text(rec.namn.toUpperCase(), tx, p.y + 22, clamp(p.h * 0.10, 12, 18), COL.ink, 'left');
      const rowH = Math.min(p.h * 0.17, 30);
      let x = tx;
      mats.forEach(m => {
        x = drawChip(m, Math.min(placed[m] || 0, rec.req[m]), rec.req[m], x, p.y + p.h * 0.52, rowH) + 22;
      });
    }
  }

  // TÖM
  const t = L.tom;
  rr(t.x, t.y, t.w, t.h, t.h / 2);
  ctx.fillStyle = '#f6e3c4'; ctx.fill();
  ctx.strokeStyle = 'rgba(74,63,57,.16)'; ctx.lineWidth = 2; ctx.stroke();
  text('TÖM', t.x + t.w / 2, t.y + t.h / 2, clamp(t.h * 0.36, 12, 17), COL.ink);
  G.hits.push({ id: 'tom', x: t.x + t.w / 2, y: t.y + t.h / 2, w: t.w, h: t.h });
}

function countPlaced() {
  const out = { tra: 0, sten: 0, lov: 0 };
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const m = G.blocks[r][c];
    if (m) out[m] = (out[m] || 0) + 1;
  }
  return out;
}

function drawPalette(rec) {
  const bs = L.pbtn.length ? L.pbtn[0].w : 60;
  L.pbtn.forEach(b => {
    const sel = G.sel === b.mat;
    const lift = sel ? bs * 0.06 : 0;
    ci(b.x + bs / 2, b.y + bs / 2 + bs * 0.10, bs * 0.46, 'rgba(74,63,57,.10)');
    if (sel) {
      rr(b.x - 7, b.y - 7 - lift, bs + 14, bs + 14, bs * 0.24);
      ctx.fillStyle = 'rgba(255,250,243,.95)'; ctx.fill();
      ctx.strokeStyle = COL.ink; ctx.lineWidth = 3; ctx.stroke();
    }
    drawBlock(b.x, b.y - lift, bs, b.mat);
    text(MATS[b.mat].namn.toUpperCase(), b.x + bs / 2, b.y + bs + bs * 0.19, clamp(bs * 0.20, 10, 15), sel ? COL.ink : COL.dim);
    G.hits.push({ id: 'mat:' + b.mat, x: b.x + bs / 2, y: b.y + bs / 2, w: bs + 18, h: bs + 18 });
  });
}

/* ---------------- bubbla och partiklar ---------------- */
function drawBubble() {
  if (!G.bubble || G.bubble.t <= 0) return;
  const b = G.bubble;
  const a = clamp(b.t / 0.5, 0, 1);
  const fs = clamp(Math.min(W, H) * 0.030, 12, 18);
  const tw = mw(b.text, fs) + 34;
  const kx = L.kotten.x + L.kotten.s * 0.9, ky = L.topH + 6;
  const x = clamp(kx, 8, W - tw - 8), y = ky;
  ctx.save();
  ctx.globalAlpha = a;
  rr(x, y, tw, fs * 2.1, fs * 0.9);
  ctx.fillStyle = 'rgba(255,250,243,.97)'; ctx.fill();
  ctx.strokeStyle = 'rgba(74,63,57,.15)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 18, y); ctx.lineTo(x + 30, y - fs * 0.7); ctx.lineTo(x + 42, y);
  ctx.closePath(); ctx.fillStyle = 'rgba(255,250,243,.97)'; ctx.fill();
  text(b.text, x + tw / 2, y + fs * 1.05, fs, COL.ink, 'center', 'bold');
  ctx.restore();
}
function say(str, sec) {
  G.bubble = { text: str, t: sec || 2.4 };
}

function drawParticles() {
  G.sparks.forEach(p => {
    const a = clamp(1 - p.t / p.life, 0, 1);
    ctx.globalAlpha = a;
    if (p.star) star(p.x, p.y, p.r, COL.star, COL.starD);
    else ci(p.x, p.y, p.r * 0.6, p.col || COL.cream);
    ctx.globalAlpha = 1;
  });
  G.confetti.forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.globalAlpha = clamp(p.life - p.t, 0, 1);
    ctx.fillStyle = p.col;
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.restore();
    ctx.globalAlpha = 1;
  });
}

function burstConfetti() {
  const cols = [COL.mint, COL.star, COL.fire, COL.leafL, COL.woodL, '#ef9a9a'];
  for (let i = 0; i < 70; i++) {
    G.confetti.push({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.4,
      vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 90,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 5,
      w: 6 + Math.random() * 8, h: 8 + Math.random() * 10,
      col: cols[i % cols.length], life: 4, t: 0
    });
  }
}

/* ---------------- uppdatering ---------------- */
function update(dt) {
  if (G.flash) { G.flash.t -= dt; if (G.flash.t <= 0) G.flash = null; }
  if (G.bubble) { G.bubble.t -= dt; if (G.bubble.t <= 0) G.bubble = null; }
  G.sparks.forEach(p => {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt;
  });
  G.sparks = G.sparks.filter(p => p.t < p.life);
  G.confetti.forEach(p => {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.rot += p.vr * dt;
  });
  G.confetti = G.confetti.filter(p => p.t < p.life && p.y < H + 40);

  if (G.build) {
    G.build.t += dt;
    if (G.build.t > 2.7) {
      const wasLast = G.build.ri >= RECIPES.length - 1;
      G.build = null;
      if (wasLast) {
        G.screen = 'klar';
        G.confetti = [];
        speak('Du byggde allt!');
      } else {
        G.ri++;
        newBlocks();
        G.stars = Math.max(G.stars, G.ri);
        nyRitning();
        nextHint();
      }
    }
  }
}

function nextHint() {
  const rec = RECIPES[G.ri];
  G.hintT = 2.5;
  setTimeout(() => {
    if (G.screen === 'spela' && G.mode === 'spela' && RECIPES[G.ri] === rec) speak(rec.namn);
  }, 350);
}

/* ---------------- spelhändelser ---------------- */
function startGame() {
  G.screen = 'spela'; G.mode = 'spela'; G.ri = 0; G.stars = 0;
  newBlocks(); G.build = null; G.sparks = []; G.confetti = [];
  nyRitning();
  nextHint();
  say('Fyll den streckade ritningen!', 3);
}
function startFree() {
  G.screen = 'spela'; G.mode = 'fri';
  newBlocks(); G.build = null; G.sparks = []; G.confetti = [];
  say('Bygg vad du vill!', 3);
  speak('Bygg vad du vill');
}

function cellAt(px, py) {
  const g = L.grid;
  if (px < g.x || px > g.x + g.side || py < g.y || py > g.y + g.side) return null;
  return { c: clamp(Math.floor((px - g.x) / L.cell), 0, 7), r: clamp(Math.floor((py - g.y) / L.cell), 0, 7) };
}

function paintAt(px, py, isDrag) {
  const cell = cellAt(px, py);
  if (!cell) return;
  const key = cell.r + ':' + cell.c;
  if (G.lastCell === key) return;
  G.lastCell = key;

  const rec = (G.mode === 'fri') ? null : RECIPES[G.ri];
  const want = rec ? rec.map[cell.r][cell.c] : G.sel;
  const has = G.blocks[cell.r][cell.c];

  if (has) {
    // ett tryck på en lagd kloss tar bort den; ett drag över den lämnar den i fred
    if (isDrag) return;
    G.blocks[cell.r][cell.c] = null;
    sfx.remove();
    G.lastCell = key + ':tog-bort'; // hindra att draget direkt lägger tillbaka
    return;
  }
  if (!want) {
    if (G.mode !== 'fri') { G.flash = { r: cell.r, c: cell.c, t: 0.35, bad: true }; }
    return;
  }
  if (G.sel !== want) {
    G.flash = { r: cell.r, c: cell.c, t: 0.5, bad: true };
    sfx.nope();
    if (!felRutor.has(key)) { felRutor.add(key); report('hint'); }
    say('Här ska det vara ' + MATS[want].namn + '.', 1.8);
    return;
  }
  G.blocks[cell.r][cell.c] = want;
  sfx.place(want);
  checkComplete();
}

function checkComplete() {
  if (G.mode !== 'spela' || G.build) return;
  const rec = RECIPES[G.ri];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const want = rec.map[r][c];
    if (want && G.blocks[r][c] !== want) return;
  }
  const rutor = rec.req.tra + rec.req.sten + rec.req.lov;
  report('round_done', Math.round(100 * (rutor - felRutor.size) / rutor));
  G.build = { t: 0, ri: G.ri };
  G.stars = G.ri + 1;
  G.total++;
  saveTotal();
  sfx.win();
  speak(rec.sager);
  say(rec.sager, 2.4);
}

function clearGrid() {
  newBlocks();
  sfx.remove();
  say('Tomt igen!', 1.4);
}

function pickMat(m) {
  G.sel = m;
  sfx.pick();
}

function doHit(h) {
  if (h.id === 'hem') { if (window.__rostStopp) window.__rostStopp(); G.screen = 'intro'; G.build = null; G.sparks = []; G.confetti = []; return; }
  if (h.id === 'play' || h.id === 'igen') { startGame(); return; }
  if (h.id === 'fri') { startFree(); return; }
  if (h.id === 'tom') { clearGrid(); return; }
  if (h.id.indexOf('mat:') === 0) { pickMat(h.id.slice(4)); return; }
}

function hitAt(p) {
  for (let i = G.hits.length - 1; i >= 0; i--) {
    const h = G.hits[i];
    if (p.x >= h.x - h.w / 2 && p.x <= h.x + h.w / 2 && p.y >= h.y - h.h / 2 && p.y <= h.y + h.h / 2) return h;
  }
  return null;
}

/* ---------------- pekare ---------------- */
function pt(e) {
  const r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  audio();
  const p = pt(e);
  G.down = true; G.lastCell = null;
  const h = hitAt(p);
  if (h) { doHit(h); return; }
  if (G.screen === 'spela' && !G.build) paintAt(p.x, p.y);
});
cv.addEventListener('pointermove', e => {
  if (!G.down) return;
  if (G.screen !== 'spela' || G.build) return;
  const p = pt(e);
  paintAt(p.x, p.y, true);
});
function up() { G.down = false; G.lastCell = null; }
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', up);
window.addEventListener('contextmenu', e => e.preventDefault());

/* ---------------- storlek ---------------- */
function resize() {
  DPR = Math.min(2.5, window.devicePixelRatio || 1);
  W = Math.max(300, window.innerWidth);
  H = Math.max(300, window.innerHeight);
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  layout();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

/* ---------------- loop ---------------- */
window.__errs = [];
function draw(now) {
  requestAnimationFrame(draw);
  // iPad kan byta storlek utan att resize-eventet hinner köra
  if (Math.abs(window.innerWidth - W) > 1 || Math.abs(window.innerHeight - H) > 1) resize();
  try { frame(now); }
  catch (e) { window.__errs.push(String(e && e.stack || e)); }
}

/* ---------------- testkrok ---------------- */
window.__bp = {
  state: () => ({
    screen: G.screen, mode: G.mode, ri: G.ri, sel: G.sel, stars: G.stars,
    build: G.build ? { t: +G.build.t.toFixed(2), ri: G.build.ri } : null,
    blocks: G.blocks.map(r => r.map(v => v || '.')),
    placed: countPlaced(),
    req: G.mode === 'spela' ? RECIPES[G.ri].req : null,
    hits: G.hits.map(h => h.id),
    errs: window.__errs.length,
    W, H, landscape: L.landscape
  }),
  pick: (m) => pickMat(m),
  tap: (c, r) => { G.lastCell = null; paintAt(L.grid.x + (c + 0.5) * L.cell, L.grid.y + (r + 0.5) * L.cell); },
  tapHit: (id) => { const h = G.hits.find(hh => hh.id === id); if (h) doHit(h); return !!h; },
  start: startGame,
  free: startFree,
  clear: clearGrid,
  solve: () => { // fyller ritningen rätt (för genomspelning)
    const rec = RECIPES[G.ri];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (rec.map[r][c] && !G.blocks[r][c]) { G.blocks[r][c] = rec.map[r][c]; }
    }
    checkComplete();
  },
  layout: () => ({ grid: L.grid, cell: L.cell, panel: L.panel, pal: L.pal, topH: L.topH, pbtn: L.pbtn })
};

/* ---------------- start ---------------- */
loadTotal();
newBlocks();
resize();
requestAnimationFrame(draw);

// Service worker bara över https – på localhost ska testet alltid se färsk kod
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}