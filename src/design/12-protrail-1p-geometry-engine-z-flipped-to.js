/* ----- 4. PROTRAIL 1P GEOMETRY ENGINE (Z-FLIPPED TO MATCH PHOTO) ----- */
/* +X = Foot LEFT (x=0) -> Apex RIGHT (x=px) -> Head FAR RIGHT (x=L)
 * +Y = Up | +Z = Toward Camera (Front Door & Vestibule V at +Z; Back at -Z) */
const PT_HEM_IDS = ['c0', 'c1', 'back', 'h1', 'h0', 'V', 'T'];
const PT_SAG_MAP = { AF: 1.0, Ah1: 0.6, Ah0: 0.6 };

function ptEdgeCurve3D(ka, kb, a, b, cfg) {
  const sagFactor = PT_SAG_MAP[ka + kb] ?? PT_SAG_MAP[kb + ka] ?? 0;
  const s = sagFactor * (cfg.ridge || 0);
  const arch = (PT_HEM_IDS.includes(ka) && PT_HEM_IDS.includes(kb) && a[1] > 0.5 && b[1] > 0.5)
    ? (cfg.clear || 0) * 0.35 : 0;
  const chord = v3.dist(a, b);
  const steps = (s > 0 || arch > 0) ? 40 : 1;
  if (arch > 0) {
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, p = v3.mix(a, b, t);
      p[1] += 4 * arch * t * (1 - t);
      return p;
    });
    return { depth: arch, kind: 'hem', pts, chord, arc3D: polyLen3D(pts) };
  }
  if (s > 0) {
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, p = v3.mix(a, b, t);
      p[1] -= 4 * s * t * (1 - t);
      return p;
    });
    return { depth: s, kind: 'ridge', pts, chord, arc3D: polyLen3D(pts) };
  }
  return { depth: 0, kind: null, pts: [a, b], chord, arc3D: chord };
}

function ptOffset3D(P, panels, g) {
  const keys = Object.keys(P);
  const mid = [0, 1, 2].map(i => keys.reduce((t, k) => t + P[k][i], 0) / keys.length);
  const tris = ids => ids.length === 3 ? [ids] : [[ids[0], ids[1], ids[2]], [ids[0], ids[2], ids[3]]];
  const faces = panels.flatMap(([, ids]) => tris(ids)).map(t => {
    const [a, b, c] = t.map(k => P[k]);
    let n = v3.unit(v3.cross(v3.sub(b, a), v3.sub(c, a)));
    if (v3.dot(n, v3.sub(a, mid)) < 0) n = n.map(v => -v);
    return { t, n };
  });
  const out = {};
  for (const k of keys) {
    const ax = P[k][1] === 0 ? [0, 2] : [0, 1, 2];
    const N = faces.filter(q => q.t.includes(k)).map(q => ax.map(i => q.n[i]));
    const M = ax.map((_, r) => [
      ...ax.map((_, c) => N.reduce((t, n) => t + n[r] * n[c], 0) + (r === c ? 0.02 : 0)),
      N.reduce((t, n) => t + n[r] * g, 0)
    ]);
    for (let i = 0; i < M.length; i++) {
      for (let r = 0; r < M.length; r++) {
        if (r === i) continue;
        const m = M[r][i] / M[i][i];
        M[r] = M[r].map((v, c) => v - m * M[i][c]);
      }
    }
    out[k] = [...P[k]];
    ax.forEach((a, i) => { out[k][a] += M[i][M.length] / M[i][i]; });
  }
  return out;
}

function buildProTrailGeometry(s) {
  const cfg = s.protrail, P0 = cfg.P0;
  const px = clamp(P0.px, 50, P0.L - 35);
  const footTopX = P0.hf * Math.tan((P0.footTilt || 0) * Math.PI/180);
  const mainTopX = px + P0.H * Math.tan((P0.poleTilt || 0) * Math.PI/180);

  const BASE = {
    c0:   [0,         0,      0],
    c1:   [0,         0, -P0.w0],
    back: [px,        0, -P0.bw],
    h1:   [P0.L,      0, -P0.w1],
    h0:   [P0.L,      0,      0],
    F:    [footTopX,  P0.hf, -P0.w0 / 2],
    A:    [mainTopX,  P0.H,   0]
  };
  const INNER_DEFS = [
    ['Belakang kaki',        ['F', 'c1', 'back', 'A'], 'net'],
    ['Belakang kepala',      ['A', 'back', 'h1'],      'net'],
    ['Ujung kepala',         ['A', 'h1', 'h0'],        'net'],
    ['Dinding depan (mesh)', ['A', 'h0', 'c0', 'F'],   'net'],
    ['Ujung kaki',           ['F', 'c0', 'c1'],        'net']
  ];
  const g = cfg.gap, mode = cfg.mode, o = mode === 'in' ? g : 0;
  const I = mode === 'in' ? BASE : ptOffset3D(BASE, INNER_DEFS, -g);
  const S = mode === 'in' ? ptOffset3D(BASE, INNER_DEFS, g) : BASE;
  const O_raw = {
    ...S,
    V: [px, 0, P0.fw + o],
    T: [-P0.cap - o, 0, -P0.w0 / 2]
  };
  const O = {};
  for (const k of Object.keys(O_raw)) {
    O[k] = PT_HEM_IDS.includes(k) ? [O_raw[k][0], cfg.clear, O_raw[k][2]] : [...O_raw[k]];
  }
  const OUTER_DEFS = [
    ['Belakang kaki',        ['F', 'c1', 'back', 'A'], false],
    ['Belakang kepala',      ['A', 'back', 'h1'],      false],
    ['Ujung kepala',         ['A', 'h1', 'h0'],        false],
    ['Vestibule kepala',     ['A', 'h0', 'V'],         true ],
    ['Vestibule kaki/pintu', ['A', 'V', 'c0', 'F'],    true ],
    ['Topi kaki depan',      ['F', 'c0', 'T'],         false],
    ['Topi kaki belakang',   ['F', 'T', 'c1'],         false]
  ];
  const inner = INNER_DEFS.map(([n, ids, mat]) => ({ n, ids, mat, pts: ids.map(k => I[k]) }));
  const outer = OUTER_DEFS.map(([n, ids, isDoor]) => ({ n, ids, isDoor, mat: 'fly', pts: ids.map(k => O[k]) }));
  const tubH = Math.max(2, Math.min(P0.tub, Math.floor((I.F[1] - 3) * 10) / 10));
  const floorIds = ['c0', 'c1', 'back', 'h1', 'h0'];
  const floorPts = floorIds.map(k => I[k]);
  const outerFootIds = ['T', 'c1', 'back', 'h1', 'h0', 'V', 'c0'];
  const outerFootPts = outerFootIds.map(k => [O[k][0], 0, O[k][2]]);
  const vestPts = [[O.c0[0],0,O.c0[2]], [O.V[0],0,O.V[2]], [O.h0[0],0,O.h0[2]]];
  const poles = [
    { id: 'pole_main', base: [px, 0, 0], top: [...O.A], len: v3.dist([px, 0, 0], O.A), label: 'Tiang Utama' },
    { id: 'pole_foot', base: [0, 0, -P0.w0 / 2], top: [...O.F], len: v3.dist([0, 0, -P0.w0 / 2], O.F), label: 'Tiang Kaki' }
  ];
  const pg = P0.peg;
  const guys = [
    { id: 'G1', label: 'Topi kaki',      from: O.T,    to: [O.T[0] - pg - 12, 0, O.T[2]] },
    { id: 'G2', label: 'Sudut kaki dpn', from: O.c0,   to: [O.c0[0] - pg * 0.7, 0, O.c0[2] + pg * 0.7] },
    { id: 'G3', label: 'Sudut kaki blk', from: O.c1,   to: [O.c1[0] - pg * 0.7, 0, O.c1[2] - pg * 0.7] },
    { id: 'G4', label: 'Sudut kpl dpn',  from: O.h0,   to: [O.h0[0] + pg * 0.7, 0, O.h0[2] + pg * 0.7] },
    { id: 'G5', label: 'Sudut kpl blk',  from: O.h1,   to: [O.h1[0] + pg * 0.7, 0, O.h1[2] - pg * 0.7] },
    { id: 'G6', label: 'Puncak blk',     from: O.A,    to: [O.A[0], 0, O.back[2] - pg * 1.4] },
    { id: 'G7', label: 'Vestibule dpn',  from: O.V,    to: [O.V[0], 0, O.V[2] + pg] },
    { id: 'G8', label: 'Sisi belakang',  from: O.back, to: [O.back[0], 0, O.back[2] - pg * 0.8] }
  ].map(l => ({ ...l, len: v3.dist(l.from, l.to) + s.tail }));

  // Inner curved zipper path (matches photo)
  const zipStart = [I.c0[0] + (I.h0[0] - I.c0[0]) * 0.16, tubH, I.c0[2]];
  const zipTop   = [I.c0[0] + (I.h0[0] - I.c0[0]) * 0.56, Math.min(I.A[1] - 8, I.F[1] + (I.A[1] - I.F[1]) * 0.65), I.c0[2]];
  const zipEnd   = [I.c0[0] + (I.h0[0] - I.c0[0]) * 0.74, tubH, I.c0[2]];
  const innerZipPts = Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const x = (1-t)*(1-t)*zipStart[0] + 2*(1-t)*t*zipTop[0] + t*t*zipEnd[0];
    const y = (1-t)*(1-t)*zipStart[1] + 2*(1-t)*t*(zipTop[1] + 18) + t*t*zipEnd[1];
    return [x, Math.max(tubH, Math.min(I.A[1] - 6, y)), I.c0[2] + 0.3];
  });
  const zips = [
    { id: 'Z_FLY', name: 'Zipper vestibule fly', pts: [O.A, O.V], len: v3.dist(O.A, O.V), kind: 'fly' },
    { id: 'Z_IN',  name: 'Zipper pintu mesh lengkung', pts: innerZipPts, len: polyLen3D(innerZipPts), kind: 'inner' }
  ];

  // Floor/vestibule/footprint areas via exact shoelace XZ
  const floorArea = shoelaceXZ(floorPts);
  const vestibuleArea = shoelaceXZ(vestPts);
  const flyFootprintArea = shoelaceXZ(outerFootPts);

  return {
    model: 'pt', I, O, inner, outer, tubH, floorIds, floorPts,
    vestPts, outerFootPts, poles, guys, zips,
    floorArea, vestibuleArea, flyFootprintArea,
    cfg, P0
  };
}

