/* ----- 2. STATE, PRESETS & SAFE MIGRATION (V4 -> V5.2) ----- */
function applyFabric(s, role, idx) {
  const [, g, w, price, stretch, rot] = FABRICS[clamp(idx, 0, FABRICS.length - 1)];
  s[role + 'Type'] = idx;
  s[role + 'G'] = g;
  s[role + 'Width'] = w;
  s[role + 'Stretch'] = stretch;
  s[role + 'Rot'] = rot;
  if (s[role + 'Price'] === undefined) s[role + 'Price'] = price;
}

function cleanCalib(o) {
  const out = {};
  for (const [k, c] of Object.entries(o && typeof o === 'object' ? o : {})) {
    if (/^F\d+$/.test(k) && c && ['ew','ef'].every(x => Number.isFinite(c[x]) && c[x] >= 0 && c[x] <= 1))
      out[k] = { ew: c.ew, ef: c.ef, eb: Number.isFinite(c.eb) ? c.eb : null, load: Number(c.load) || 0,
        wet: c.wet === 'basah' ? 'basah' : 'kering', date: String(c.date || '').slice(0, 10) };
  }
  return out;
}
function calibLib() {
  try { return cleanCalib(JSON.parse(localStorage.getItem('shelter_calib_v62'))); } catch (e) { return {}; }
}
function preset(model = 'pt', n = 1) {
  const isPT = model === 'pt', isP = model === 'p', isT = model === 't', duo = n === 2;
  const s = {
    version: '6.3',
    calib: calibLib(),
    model: isPT ? 'pt' : model,
    n: isPT ? 1 : (duo ? 2 : 1),
    name: isPT ? 'ProTrail 1P' : ({ a: 'Aruna', p: 'Puncak', t: 'Langit' }[model] || 'Tenda') + ' ' + (duo ? '2P' : '1P'),
    tone: isPT ? 1 : (isP ? 2 : isT ? 3 : 0),
    L: isP ? 284 : isT ? 280 : 230,
    W: isP ? (duo ? 248 : 215) : (duo ? 196 : 156),
    H: isP ? 160 : (duo ? 118 : 110),
    G: isT ? 20 : 10,
    V: 65, Vrear: 38, asym: false, backDoor: false, fold: false,
    ridge: isPT ? 9 : 2, skirt: isT ? 3 : 1.5,
    sideDoor: 0, doorScale: 1, doorPos: 0,
    floor: !isT, FL: 215, FW: isP ? (duo ? 132 : 88) : (duo ? 132 : 88), B: 12,
    net: isT ? false : true, NH: isP ? 140 : 102,
    poleTilt: 0, footTilt: 0,
    vent: true, ventW: 25, ventH: 12,
    seamUnit: 'cm',
    sa: 1.5, hem: 2.0, zip: 2.0, splitSA: 1.5,
    seamProfile: 'flat',
    customSeamOverrides: {},
    cord: 40, run: 105, tail: 25, patch: 10,
    gap: 0.6, waste: 5,
    showCost: true, yard: false, includePole: false,
    pegG: 10, poleG: 205, lineG: 2.1, zipG: 14, loopG: 2, sliderG: 4,
    buckleG: 3.5, hookG: 1.5, shockG: 6, tapeG: 8, sackG: 16, extraG: 18,
    pegRp: 8000, poleRp: 350000, lineRp: 4500, zipRp: 32000, loopRp: 2500, sliderRp: 8500,
    buckleRp: 6000, hookRp: 3000, shockRp: 5000, tapeRp: 12000, sackRp: 28000, extraRp: 45000,
    cutSewRp: 250000, packRp: 25000, discountRp: 0, marginPct: 25,
    fit: {
      height: 172, sitting: 87, shoulder: 45, head: 20, hip: 36, thick: 24,
      padL: 183, padW: 55, padH: 6, loft: 6,
      pose: 'lie', users: duo ? 2 : 1, shoulder: 42,
      packOn: false, packL: 55, packW: 32, packH: 26
    },
    protrail: {
      P0: { L: 230, px: 155, bw: 100, fw: 75, w0: 60, w1: 60, H: 120, hf: 38, cap: 35, tub: 13, peg: 45, poleTilt: 0, footTilt: 0 },
      gap: 8, clear: 10, ridge: 9, mode: 'out'
    }
  };
  const fabMap = { fly: 1, floor: 4, net: 8, solid: 4, rein: 9 };
  for (const [role, idx] of Object.entries(fabMap)) {
    applyFabric(s, role, idx);
    s[role + 'Price'] = FABRICS[idx][3];
    s[role + 'Flip'] = true;
  }
  return s;
}

let lastMigrationMsg = '';
function migrateRawProject(raw) {
  let obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Format JSON proyek tidak valid.');
  if (obj.design && typeof obj.design === 'object') obj = obj.design;
  const migrated = [];
  if (obj.model === 'x' || obj.wisp) {
    obj = structuredClone(obj);
    obj.model = 'pt';
    if (obj.wisp && !obj.protrail) {
      obj.protrail = structuredClone(obj.wisp);
      delete obj.wisp;
    }
    if (typeof obj.name === 'string' && /wisp/i.test(obj.name)) {
      obj.name = obj.name.replace(/wisp/gi, 'ProTrail');
    }
    migrated.push('V4 Wisp → V5.2 ProTrail');
  }
  if (obj.v2 && obj.v2.a && !obj.fit) {
    obj = structuredClone(obj);
    obj.fit = {
      height: obj.v2.a.height ?? 172, sitting: obj.v2.a.sitting ?? 87, shoulder: obj.v2.a.shoulder ?? 45,
      head: obj.v2.a.head ?? 20, hip: obj.v2.a.hip ?? 36, thick: obj.v2.a.thick ?? 24,
      padL: obj.v2.a.padL ?? 183, padW: obj.v2.a.padW ?? 55, padH: obj.v2.a.padH ?? 6, loft: obj.v2.a.loft ?? 6,
      pose: obj.v2.sit ? 'sit' : 'lie', users: obj.n === 2 && !obj.v2.solo ? 2 : 1,
      packOn: !!(obj.v2.packs?.[0]?.on), packL: obj.v2.packs?.[0]?.L ?? 55, packW: obj.v2.packs?.[0]?.W ?? 32, packH: obj.v2.packs?.[0]?.H ?? 26
    };
    migrated.push('Profil ruang V2');
  }
  if (migrated.length) lastMigrationMsg = 'Migrasi otomatis berhasil: ' + migrated.join(', ');
  return cleanState(obj, true);
}

function cleanState(raw, strict = false) {
  const m = raw?.model === 'x' ? 'pt' : raw?.model;
  if (!m || !Object.hasOwn(MODELS, m)) throw new Error('Model tenda tidak dikenal: ' + String(m));
  const n = m === 'pt' ? 1 : ([1, 2].includes(raw.n) ? raw.n : 1);
  const s = preset(m, n);
  for (const k of Object.keys(s)) {
    if (['protrail', 'fit', 'customSeamOverrides', 'version'].includes(k)) continue;
    if (!(k in raw)) continue;
    const v = raw[k];
    if (typeof s[k] === 'boolean') {
      if (typeof v === 'boolean') s[k] = v;
    } else if (typeof s[k] === 'string') {
      if (typeof v === 'string') {
        if (k === 'seamUnit' && ['cm', 'mm'].includes(v)) s[k] = v;
        else if (k === 'seamProfile' && Object.hasOwn(SEAM_TYPES, v)) s[k] = v;
        else if (k === 'name' && v.trim()) s[k] = v.replace(/wisp/gi, 'ProTrail').trim().slice(0, 52);
      }
    } else if (BOUNDS[k]) {
      // Price keys explicitly permit null (unfilled) vs 0 (free)
      if ((k.endsWith('Price') || k.endsWith('Rp')) && v === null) { s[k] = null; continue; }
      const num = Number(v);
      if (strict && (!Number.isFinite(num) || v === '' || typeof v === 'boolean')) {
        throw new Error(`Nilai tidak valid pada parameter "${k}": ${String(v)}`);
      }
      if (Number.isFinite(num)) {
        const [a, b, step = 1] = BOUNDS[k];
        s[k] = +clamp(Math.round(num / step) * step, a, b).toFixed(3);
      }
    }
  }
  if (raw.calib) s.calib = { ...s.calib, ...cleanCalib(raw.calib) };
  if (Number.isInteger(raw.tone) && TONES[raw.tone]) s.tone = raw.tone;

  const ptSrc = raw.protrail || raw.wisp;
  if (ptSrc && ptSrc.P0) {
    const p0 = s.protrail.P0;
    for (const k of Object.keys(p0)) {
      if (!(k in ptSrc.P0)) continue;
      const num = Number(ptSrc.P0[k]);
      if (strict && !Number.isFinite(num)) throw new Error(`Nilai tidak valid pada protrail.P0.${k}`);
      const bk = 'pt_' + k;
      if (BOUNDS[bk] && Number.isFinite(num)) {
        const [a, b, step = 1] = BOUNDS[bk];
        p0[k] = +clamp(Math.round(num / step) * step, a, b).toFixed(3);
      }
    }
    p0.px = clamp(p0.px, 50, p0.L - 35);
    if ('gap' in ptSrc) s.protrail.gap = clamp(Number.isFinite(Number(ptSrc.gap)) ? Number(ptSrc.gap) : 8, 3, 18);
    if ('clear' in ptSrc) s.protrail.clear = clamp(Number.isFinite(Number(ptSrc.clear)) ? Number(ptSrc.clear) : 10, 0, 35);
    if ('ridge' in ptSrc) s.protrail.ridge = clamp(Number.isFinite(Number(ptSrc.ridge)) ? Number(ptSrc.ridge) : 9, 0, 18);
    s.protrail.mode = ptSrc.mode === 'in' ? 'in' : 'out';
  }
  if (raw.fit && typeof raw.fit === 'object') {
    for (const k of Object.keys(s.fit)) {
      if (!(k in raw.fit)) continue;
      if (k === 'pose') s.fit.pose = ['sit', 'side'].includes(raw.fit.pose) ? raw.fit.pose : 'lie';
      else if (k === 'users') s.fit.users = raw.fit.users === 2 ? 2 : 1;
      else if (k === 'packOn') s.fit.packOn = !!raw.fit.packOn;
      else if (BOUNDS['u_' + k]) {
        const num = Number(raw.fit[k]);
        if (Number.isFinite(num)) {
          const [a, b, step = 1] = BOUNDS['u_' + k];
          s.fit[k] = +clamp(Math.round(num / step) * step, a, b).toFixed(2);
        }
      }
    }
  }
  if (raw.customSeamOverrides && typeof raw.customSeamOverrides === 'object') {
    s.customSeamOverrides = structuredClone(raw.customSeamOverrides);
  }
  if (s.model === 'p') s.ridge = 0;
  if (!s.floor) s.net = false;
  if (s.model !== 'a') s.sideDoor = 0;
  return s;
}

