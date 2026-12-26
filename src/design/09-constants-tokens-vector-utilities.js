/* ----- 1. CONSTANTS, TOKENS & VECTOR UTILITIES ----- */
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const hyp = Math.hypot;
const YARD = 0.9144;
const round2 = x => Math.round((Number(x) || 0) * 100) / 100;
const round3 = x => Math.round((Number(x) || 0) * 1000) / 1000;
const round4 = x => Math.round((Number(x) || 0) * 10000) / 10000;
const fmt = (n, d = 1) => Number.isFinite(Number(n))
  ? Number(n).toFixed(d).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, d > 0 ? '' : '.')
  : '—';
const rp = n => Number.isFinite(Number(n))
  ? 'Rp ' + Math.round(Number(n)).toLocaleString('id-ID')
  : 'Rp —';
const esc = s => String(s ?? '').replace(/[&<>"']/g, a => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));

// Strict finite coordinate helpers
const isFiniteNum = x => typeof x === 'number' && Number.isFinite(x);
function validateCoords(pts, dim) {
  if (!Array.isArray(pts) || pts.length < 3) return { ok: false, reason: 'Jumlah titik kurang dari 3.' };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (!Array.isArray(p) || p.length !== dim) {
      return { ok: false, reason: `Koordinat titik #${i + 1} berdimensi salah (${Array.isArray(p) ? p.length : typeof p}, seharusnya ${dim}).` };
    }
    for (let k = 0; k < dim; k++) {
      if (!isFiniteNum(p[k])) return { ok: false, reason: `Koordinat titik #${i + 1} mengandung NaN/Infinity.` };
    }
    const next = pts[(i + 1) % pts.length];
    if (Array.isArray(next) && next.length === dim) {
      let d2 = 0;
      for (let k = 0; k < dim; k++) d2 += (next[k] - p[k]) ** 2;
      if (Math.sqrt(d2) < 1e-4) return { ok: false, reason: `Titik berulang / sisi nol antara #${i + 1} dan #${((i + 1) % pts.length) + 1}.` };
    }
  }
  return { ok: true, reason: '' };
}

const v2 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, s) => [a[0] * s, a[1] * s],
  cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  len: a => Math.hypot(a[0], a[1]),
  dist: (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]),
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
};
const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]),
  unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; },
  mix: (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]
};
const signedArea2D = P => P.reduce((sum, p, i) => sum + v2.cross(p, P[(i + 1) % P.length]), 0) / 2;
const polyPerimeter = P => P.reduce((sum, p, i) => sum + v2.dist(p, P[(i + 1) % P.length]), 0);
const polyBounds = P => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of P) {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
  }
  return [minX, minY, maxX, maxY];
};
const polyCentroid = P => {
  if (!P.length) return [0, 0];
  let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; }
  return [x / P.length, y / P.length];
};
const ptsStr = P => P.map(a => `${round3(a[0])},${round3(a[1])}`).join(' ');
const shoelaceXZ = pts => Math.abs(pts.reduce((sum, p, i) => {
  const n = pts[(i + 1) % pts.length];
  return sum + p[0] * n[2] - n[0] * p[2];
}, 0)) / 2e4; // cm² -> m²

// Unified color & monochrome-legible line convention across UI / PDF / SVG / DXF / Guide
const MODELS = { a: 'A-Frame', p: 'Piramida', t: 'Tarp', pt: 'ProTrail 1P' };
const TONE_NAMES = ['Senja', 'Lumut', 'Pasir', 'Danau', 'Biru Tua', 'Grafit', 'Abu Muda'];
const TONES = ['#e96324', '#557b61', '#d1aa6f', '#288f90', '#406592', '#4c5256', '#c1c7c0'];
const FABRICS = [
  // [Name, gsm, widthCm, pricePerMeterRp, stretchPct, rotAllowedDefault]
  ['Silpoly 15D',     32,   150,  98000, 0.3, false],
  ['Silpoly 20D',     41,   150,  89000, 0.3, false],
  ['Silnylon 10D',    28,   148, 128000, 1.5, false],
  ['Silnylon 20D',    40,   150,  95000, 1.5, false],
  ['Silnylon 30D',    52,   150,  91000, 1.2, false],
  ['DCF 0.51 oz',     17.3, 137, 620000, 0.0, false],
  ['DCF 0.67 oz',     22.7, 137, 700000, 0.0, false],
  ['Nilon PU 40D',    68,   150,  74000, 0.8, false],
  ['No-see-um mesh',  25,   150,  63000, 0.5, true],
  ['Gridstop 210D',  140,   145,  97000, 0.1, true],
  ['Tyvek Soft',      43,   152,  57000, 0.1, true]
];
const FABRIC_ROLES = { fly: 'Flysheet', floor: 'Lantai / Bathtub', net: 'Inner Mesh', solid: 'Inner Solid', rein: 'Penguat' };
const SEAM_TYPES = {
  flat:   { label: 'Flat-felled seam',     cm: 1.5, code: 'F' },
  french: { label: 'French seam',          cm: 1.2, code: 'Fr' },
  std:    { label: 'Sambungan standar',    cm: 1.0, code: 'K' },
  hem1:   { label: 'Kelim tunggal',        cm: 1.5, code: 'L1' },
  hem2:   { label: 'Kelim ganda',          cm: 2.0, code: 'L2' },
  mesh:   { label: 'Kampuh mesh',          cm: 1.0, code: 'M' },
  bind:   { label: 'Binding / pita tepi',  cm: 0.6, code: 'B' },
  zip:    { label: 'Ritsleting',           cm: 2.0, code: 'R' },
  tub:    { label: 'Bathtub floor',        cm: 1.5, code: 'T' },
  diag:   { label: 'Sambungan diagonal',   cm: 1.8, code: 'D' },
  dcf:    { label: 'Perekat / tape DCF',   cm: 1.3, code: 'DCF' },
  raw:    { label: 'Potong langsung (0)',  cm: 0.0, code: 'X' },
  custom: { label: 'Kustom',               cm: 1.5, code: 'C' }
};
const DOORS = ['Tanpa (pintu ujung)', 'U terbalik', 'Bentuk J', 'Ritsleting tengah', 'Teras angkat'];
const TABS = [
  ['design',  'Desain', 'design'],
  ['fit',     'Ruang',  'fit'],
  ['pattern', 'Pola',   'pattern'],
  ['mat',     'Bahan',  'mat'],
  ['export',  'Ekspor', 'export']
];

const ICONS = {
  design:'M3 7h9m4 0h5M3 17h4m4 0h10M14 4v6M9 14v6',
  fit:'M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 21v-3a7 7 0 0 1 14 0v3M5 11l-2 2 2 2m14-4 2 2-2 2',
  pattern:'M3 7l8-4 9 3 1 12-8 3-10-4zM11 3l2 18M3 7l9 4 8-5',
  mat:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  export:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  undo:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  redo:'M20 4v6h-6m6 0a8 8 0 1 0-1 7',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  folder:'M2 18V6a2 2 0 0 1 2-2h5l2 3h8a2 2 0 0 1 2 2v1M2 19h17l3-9H5z',
  pencil:'M15 5l4 4M4 16l13-13q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
  plus:'M5 12h14M12 5v14',
  minus:'M5 12h14',
  check:'M5 12l5 5L20 7',
  full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  close:'M5 5l14 14M5 19 19 5',
  focus:'M4 10v-6h6m4 0h6v6m0 4v6h-6m-4 0H4v-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  ruler:'M2 15 15 2l7 7L9 22zM6 11l3 3m0-6 2 2m1-5 3 3',
  weight:'M9 8a3.5 3.5 0 1 1 6 0M6 8h12l3 13H3z',
  area:'M4 4h16v16H4zM8 16l8-8m-5 0h5v5m-8-2v5h5',
  fabric:'M2 7l10-4 10 4-10 4zM2 7v10l10 4 10-4V7m-10 4v10',
  coins:'M3 7a6 6 0 1 0 12 0A6 3 0 1 0 3 7M3 7v9c0 2 3 3 6 3m6-12v3M3 12q2 3 6 2',
  tent:'M2 20 12 4l10 16zM7 20l5-8 5 8',
  sun:'M12 4V2m0 20v-2M4 12H2m20 0h-2M5.6 5.6 4.2 4.2m15.6 15.6-1.4-1.4M18.4 5.6l1.4-1.4M4.2 19.8l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  moon:'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  shield:'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z',
  copy:'M9 9h11v11H9zM4 15V4h11',
  trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  book:'M4 19.5V5a2 2 0 0 1 2-2h14v17H6a2 2 0 0 0-2 2zM8 7h8M8 11h8',
  user:'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm-7 9v-1a7 7 0 0 1 14 0v1',
  shadow:'M4 18h16M7 14l5-9 5 9z'
};

// ProTrail 1P thumbnail: foot low LEFT, rising ridge to peak RIGHT, front vestibule open showing mesh & floor
const THUMBS = {
  pt: `<svg viewBox="0 0 96 48">
    <path d="M12 38 L18 28 L66 7 L84 32 L68 38 Z" fill="rgba(85,123,97,.22)" stroke="#3b4d42" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M18 28 L66 7 L64 38 L16 37 Z" fill="rgba(29,116,96,.25)" stroke="#1d7460" stroke-width="1"/>
    <path d="M16 37 L64 38 L84 32 L68 38 Z" fill="rgba(25,32,28,.55)"/>
    <path d="M6 39 L18 28 L66 7 L84 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    <line x1="66" y1="7" x2="64" y2="38" stroke="#1e2420" stroke-width="2"/>
    <line x1="18" y1="28" x2="17" y2="37" stroke="#1e2420" stroke-width="1.6"/>
    <path d="M35 37 Q44 19 60 15" fill="none" stroke="#111" stroke-width="1.1" stroke-dasharray="2 1.5"/>
    <path d="M66 7 L50 18 L52 24" fill="none" stroke="#e85a20" stroke-width="1.2"/>
  </svg>`,
  a: `<svg viewBox="0 0 96 48">
    <path d="M8 38 L28 11 L68 7 L86 30 L45 43 Z" fill="rgba(85,123,97,.28)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M8 38 L28 11 L45 43 Z" fill="rgba(40,55,48,.35)"/>
    <path d="M18 39 L28 19 L34 41 Z" fill="rgba(29,116,96,.35)"/>
    <path d="M28 11 L45 43 M4 40 L28 11 M68 7 L89 32" fill="none" stroke="currentColor" stroke-width="1.3"/>
  </svg>`,
  p: `<svg viewBox="0 0 96 48">
    <path d="M10 34 L48 5 L86 35 L43 43 Z" fill="rgba(85,123,97,.28)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M10 34 L48 5 L43 43 Z" fill="rgba(40,55,48,.32)"/>
    <path d="M20 36 L48 5 L30 39 Z" fill="rgba(29,116,96,.35)"/>
    <line x1="48" y1="5" x2="43" y2="43" stroke="#1e2420" stroke-width="1.6"/>
  </svg>`,
  t: `<svg viewBox="0 0 96 48">
    <path d="M6 34 L32 12 L65 6 L88 28 L54 41 L32 15 Z" fill="rgba(85,123,97,.28)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M32 12 L32 42 M65 6 L65 26 M32 12 L14 42 M65 6 L84 22" fill="none" stroke="#1e2420" stroke-width="1.3"/>
  </svg>`
};

const BOUNDS = {
  L:[80,500,0.5], W:[50,450,0.5], H:[50,260,0.5], G:[0,45,0.5],
  V:[5,200,0.5], Vrear:[5,200,0.5], ridge:[0,25,0.1], skirt:[0,25,0.1],
  sideDoor:[0,4,1], doorScale:[0.5,1.2,0.05], doorPos:[-30,30,1],
  FL:[60,420,0.5], FW:[35,380,0.5], B:[0,45,0.5], NH:[25,230,0.5],
  poleTilt:[-25,25,0.5], footTilt:[-15,15,0.5], ventW:[10,50,1], ventH:[5,25,1],
  gap:[0,5,0.1], waste:[0,35,0.5], patch:[4,30,0.5],
  sa:[0,5,0.1], hem:[0,6,0.1], zip:[0.5,6,0.1], splitSA:[0.5,4,0.1],
  cord:[15,180,1], run:[30,240,1], tail:[5,90,1],
  pt_L:[150,360,1], pt_px:[60,260,1], pt_bw:[40,220,1], pt_fw:[40,150,1],
  pt_w0:[35,110,1], pt_w1:[35,120,1], pt_H:[90,150,1], pt_hf:[20,80,1],
  pt_cap:[0,75,1], pt_tub:[3,28,0.5], pt_peg:[20,90,1],
  pt_gap:[3,18,0.5], pt_clear:[0,35,0.5], pt_ridge:[0,18,0.5],
  pt_poleTilt:[-20,20,0.5], pt_footTilt:[-15,15,0.5],
  pegG:[0,90,0.5], poleG:[0,600,1], lineG:[0,20,0.1], zipG:[0,120,0.5],
  loopG:[0,30,0.5], sliderG:[0,25,0.5], buckleG:[0,25,0.5], hookG:[0,15,0.5],
  shockG:[0,30,0.5], tapeG:[0,40,0.5], sackG:[0,80,1], extraG:[0,500,1],
  pegRp:[0,500000,100], poleRp:[0,5000000,1000], lineRp:[0,150000,100],
  zipRp:[0,300000,500], loopRp:[0,100000,100], sliderRp:[0,150000,500],
  buckleRp:[0,100000,500], hookRp:[0,50000,100], shockRp:[0,100000,100],
  tapeRp:[0,150000,500], sackRp:[0,300000,500], extraRp:[0,2000000,1000],
  cutSewRp:[0,5000000,5000], packRp:[0,1000000,1000], discountRp:[0,5000000,5000], marginPct:[0,90,1],
  u_height:[120,215,1], u_sitting:[55,115,1], u_shoulder:[30,65,1],
  u_head:[14,28,1], u_hip:[24,52,1], u_shoulder: [25, 70, 1], u_thick:[14,38,1],
  u_padL:[120,225,1], u_padW:[40,90,1], u_padH:[1,18,0.5], u_loft:[0,18,0.5],
  u_packL:[35,85,1], u_packW:[20,45,1], u_packH:[15,40,1]
};
for (const k in FABRIC_ROLES) {
  BOUNDS[k + 'Type'] = [0, FABRICS.length - 1, 1];
  BOUNDS[k + 'G'] = [5, 500, 0.1];
  BOUNDS[k + 'Width'] = [60, 320, 1];
  BOUNDS[k + 'Price'] = [0, 5000000, 100];
  BOUNDS[k + 'Stretch'] = [0, 5, 0.1];
}

const DEMOS = [
  { model:'pt', n:1, name:'ProTrail 1P Ultralight', tone:1, protrail:{ P0:{ L:230, px:155, bw:100, fw:75, w0:60, w1:60, H:120, hf:38, cap:35, tub:13, peg:45, poleTilt:0, footTilt:0 }, gap:8, clear:10, ridge:9, mode:'out' } },
  { model:'a', n:1, name:'Aruna 1P Ringkas', tone:1, L:230, W:156, H:110, G:10, V:65, Vrear:25, asym:true, backDoor:false, fold:true, ridge:2.5, skirt:1.5, floor:true, FL:215, FW:104, B:15, net:true, NH:102, sa:1.5, hem:2, zip:2 },
  { model:'a', n:2, name:'Aruna 2P Jelajah', tone:0, L:235, W:202, H:132, G:18, V:70, Vrear:38, asym:true, backDoor:true, fold:false, ridge:3, skirt:2, floor:true, FL:218, FW:166, B:19, net:true, NH:121, sa:1.5, hem:2, zip:2 },
  { model:'p', n:1, name:'Puncak 1P Solo', tone:2, L:284, W:245, H:160, G:10, V:65, Vrear:40, asym:false, backDoor:false, fold:true, ridge:0, skirt:1.5, floor:true, FL:235, FW:110, B:17, net:true, NH:142, sa:1.5, hem:2, zip:2 },
  { model:'t', n:1, name:'Langit 1P Lengkung', tone:3, L:280, W:156, H:110, G:22, V:65, Vrear:40, asym:false, backDoor:false, fold:true, ridge:4, skirt:3, floor:true, FL:215, FW:86, B:13, net:false, NH:104, sa:1.5, hem:2, zip:2 }
];

