/* ----- 5. UNIFIED 2D FLATTENING, CURVED STITCH & TOPOLOGY ENGINE ----- */
function flatten3DPolygon(pts3D) {
  const Q = [[0, 0], [v3.dist(pts3D[0], pts3D[1]), 0]];
  for (let i = 2; i < pts3D.length; i++) {
    const a = Q[0], b = Q[i - 1];
    const ra = v3.dist(pts3D[i], pts3D[0]), rb = v3.dist(pts3D[i], pts3D[i - 1]);
    const d = v2.dist(a, b) || 1;
    const x = (ra * ra - rb * rb + d * d) / (2 * d);
    const y = Math.sqrt(Math.max(0, ra * ra - x * x));
    const u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    Q.push([a[0] + u[0] * x - u[1] * y, a[1] + u[1] * x + u[0] * y]);
  }
  return Q;
}

function panelTwist(pts) {
  if (pts.length !== 4) return 0;
  const [a, b, c, d] = pts;
  const n = v3.unit(v3.cross(v3.sub(b, a), v3.sub(c, a)));
  return Math.abs(v3.dot(n, v3.sub(d, a)));
}

function cutPolyByY(ids, pts, h, keepAbove) {
  const o = { ids: [], pts: [] };
  const put = (id, p) => {
    if (!o.pts.length || v3.dist(o.pts[o.pts.length - 1], p) >= 0.05) {
      o.ids.push(id); o.pts.push(p);
    }
  };
  pts.forEach((a, i) => {
    const j = (i + 1) % pts.length, b = pts[j];
    const A = keepAbove ? a[1] >= h - 1e-6 : a[1] <= h + 1e-6;
    const B = keepAbove ? b[1] >= h - 1e-6 : b[1] <= h + 1e-6;
    if (A) put(ids[i], a);
    if (A !== B && Math.abs(b[1] - a[1]) > 1e-7) {
      const t = (h - a[1]) / (b[1] - a[1]);
      put([ids[i], ids[j]].sort().join('+'), v3.mix(a, b, t));
    }
  });
  if (o.pts.length > 2 && v3.dist(o.pts[0], o.pts[o.pts.length - 1]) < 0.05) {
    o.ids.pop(); o.pts.pop();
  }
  return o;
}

function buildCurvedPanel(meta, state) {
  const { id, name, mat, qty, pts3D, ids } = meta;

  // Strict coordinate dimension & finiteness validation (rejects bad data instead of silencing to 0!)
  const v3Check = validateCoords(pts3D, 3);
  if (!v3Check.ok) {
    return {
      id, code: id, name, mat, qty: qty || 1, w: 0, h: 0, cut: [], stitch: [], sew: [],
      edges: [], allowances: [], types: [], notches: [], folds: [], zipPaths: [], grainline: [],
      area: 0, cutArea: 0, stitchArea: 0, seamArea: 0, distortPct: 0,
      selfInt: false, invalidSA: false, invalidCoords: true, coordError: '3D: ' + v3Check.reason,
      isSplitChild: false, parentId: id, originPanelId: id, copySeams: null, virtualSeams: [], info: meta.info || ''
    };
  }
  if (meta.pts2D) {
    const v2Check = validateCoords(meta.pts2D, 2);
    if (!v2Check.ok) {
      return {
        id, code: id, name, mat, qty: qty || 1, w: 0, h: 0, cut: [], stitch: [], sew: [],
        edges: [], allowances: [], types: [], notches: [], folds: [], zipPaths: [], grainline: [],
        area: 0, cutArea: 0, stitchArea: 0, seamArea: 0, distortPct: 0,
        selfInt: false, invalidSA: false, invalidCoords: true, coordError: '2D: ' + v2Check.reason,
        isSplitChild: false, parentId: id, originPanelId: id, copySeams: null, virtualSeams: [], info: meta.info || ''
      };
    }
  }

  const corners = meta.pts2D ? meta.pts2D.map(p => [p[0], p[1]]) : flatten3DPolygon(pts3D);
  let maxDistortPct = 0;
  for (let i = 0; i < pts3D.length; i++) {
    const j = (i + 1) % pts3D.length;
    const d3 = v3.dist(pts3D[i], pts3D[j]), d2 = v2.dist(corners[i], corners[j]);
    if (d3 > 1) maxDistortPct = Math.max(maxDistortPct, Math.abs(d2 - d3) / d3 * 100);
  }
  if (pts3D.length === 4) {
    const diag3 = v3.dist(pts3D[1], pts3D[3]), diag2 = v2.dist(corners[1], corners[3]);
    if (diag3 > 1) maxDistortPct = Math.max(maxDistortPct, Math.abs(diag2 - diag3) / diag3 * 100);
  }

  const orient = Math.sign(signedArea2D(corners)) || 1;
  const stitchRaw = [];
  const segEdgeIdx = [];
  const segSA = [];
  const segMeta = [];
  const edges = [];
  const edgeAllowances = [];
  const edgeTypes = [];
  const notches = [];

  for (let i = 0; i < corners.length; i++) {
    const j = (i + 1) % corners.length;
    const pA = corners[i], pB = corners[j];
    const chord = v2.dist(pA, pB);
    const dv = v2.sub(pB, pA);
    const u = [dv[0] / (chord || 1), dv[1] / (chord || 1)];
    const inN = [-u[1] * orient, u[0] * orient];
    const outN = [u[1] * orient, -u[0] * orient];

    const cInfo = meta.edgeCurves?.[i] || { depth: 0, kind: null, arc3D: chord };
    const targetArc3D = Math.max(chord, cInfo.arc3D || chord);
    const steps = cInfo.depth > 0 ? 40 : 1;
    const sag2D = cInfo.depth > 0 ? solveSagAmplitudeForArc(chord, targetArc3D, steps) : 0;

    const defType = meta.edgeTypes?.[i] || (mat === 'rein' ? 'raw' : state.seamProfile || 'std');
    const defCM = meta.edgeCM?.[i] ?? (defType === 'raw' ? 0 : (SEAM_TYPES[defType]?.cm ?? state.sa));
    const eff = getEffectiveEdgeAllowance(state, id, i, defType, defCM);
    edgeTypes.push(eff.type);
    edgeAllowances.push(eff.cm);

    // Canonical seam descriptor (full float precision)
    const sMeta = meta.seams?.[i] || {};
    const vA = ids?.[i] || `v${i}`, vB = ids?.[j] || `v${j}`;
    const func = sMeta.func || (mat === 'rein' ? 'rein' : (eff.type === 'hem1' || eff.type === 'hem2' ? 'hem' : 'seam'));
    const seamGroupId = sMeta.seamGroupId || (meta.pairKeys?.[i] ?? `${mat}:${[vA, vB].sort().join('-')}`);
    const canonicalOrient = sMeta.orient ?? (String(vA) <= String(vB) ? 1 : -1);
    const role = sMeta.role || 'A';

    // Sample actual curved stitch polyline
    const edgeSamplePts = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const basePt = v2.mix(pA, pB, t);
      const defl = sag2D > 0 ? 4 * sag2D * t * (1 - t) : 0;
      edgeSamplePts.push(v2.add(basePt, v2.mul(inN, defl)));
    }
    const stitch2D = polyLen2D(edgeSamplePts, false);
    const parentLen = sMeta.parentLen ?? stitch2D;
    const baseS0 = sMeta.s0 ?? 0;
    const baseS1 = sMeta.s1 ?? (baseS0 + stitch2D);

    // Track exact cumulative canonical arc-length along every segment!
    const cumArc = [0];
    for (let k = 1; k < edgeSamplePts.length; k++) cumArc.push(cumArc[k - 1] + v2.dist(edgeSamplePts[k - 1], edgeSamplePts[k]));
    const eStartIdx = stitchRaw.length;
    for (let k = 0; k < steps; k++) {
      const frac0 = stitch2D > 0 ? cumArc[k] / stitch2D : 0;
      const frac1 = stitch2D > 0 ? cumArc[k + 1] / stitch2D : 1;
      const t0 = canonicalOrient >= 0 ? baseS0 + (baseS1 - baseS0) * frac0 : baseS1 - (baseS1 - baseS0) * frac0;
      const t1 = canonicalOrient >= 0 ? baseS0 + (baseS1 - baseS0) * frac1 : baseS1 - (baseS1 - baseS0) * frac1;
      stitchRaw.push(edgeSamplePts[k]);
      segEdgeIdx.push(i);
      segSA.push(eff.cm);
      segMeta.push({
        originPanelId: id,
        originEdgeIdx: i,
        seamGroupId,
        role,
        func,
        orient: canonicalOrient,
        t0, t1,
        parentLen,
        type: eff.type,
        sa: eff.cm,
        sag: cInfo.depth || 0,
        kind: cInfo.kind || null,
        isSplit: false,
        splitMate: null
      });
    }

    const stretchPct = state[mat + 'Stretch'] || 0;
    const compLen = stitch2D * (1 + stretchPct / 100);
    edges.push({
      path: edgeSamplePts, idx: i,
      eId: `${id}_E${i + 1}`,
      originPanelId: id,
      originEdgeIdx: i,
      vA, vB,
      seamGroupId,
      pairKey: seamGroupId,
      role,
      func,
      orient: canonicalOrient,
      s0: baseS0, s1: baseS1,
      parentLen,
      paired: !!sMeta.paired,
      chordLen: chord,
      curve3D: targetArc3D,
      stitch2D,
      compLen,
      sag: cInfo.depth || 0,
      sag2D,
      kind: cInfo.kind || null,
      type: eff.type,
      sa: eff.cm,
      isSplit: false,
      startIdx: eStartIdx,
      steps,
      cutLen: 0
    });
  }

  const { cut: cutRaw, invalidSA } = offsetPolylineWithMeta(stitchRaw, segSA);
  if (cutRaw.length < 3) {
    return {
      id, code: id, name, mat, qty: qty || 1, w: 0, h: 0, cut: [], stitch: [], sew: [],
      edges, allowances: edgeAllowances, types: edgeTypes, notches: [], folds: [], zipPaths: [], grainline: [],
      area: 0, cutArea: 0, stitchArea: 0, seamArea: 0, distortPct: round2(maxDistortPct),
      selfInt: true, invalidSA: true, invalidCoords: true, coordError: 'Offset kampuh menghasilkan kontur kurang dari 3 titik.',
      isSplitChild: false, parentId: id, originPanelId: id, copySeams: null, virtualSeams: [], info: meta.info || ''
    };
  }
  const [minX, minY, maxX, maxY] = polyBounds(cutRaw);
  const shift = p => [p[0] - minX, p[1] - minY];
  const cut = cutRaw.map(shift);
  const stitch = stitchRaw.map(shift);
  const sew = corners.map(shift);
  edges.forEach(e => { e.path=e.path.map(shift); });
  const movedNotches = [];
  const folds = (meta.folds2D || []).map(f => f.map(shift));
  const zipPaths = (meta.zipPaths2D || []).map(z => z.map(shift));

  const totalCutPerim = polyPerimeter(cut);
  const totalStitchPerim = polyPerimeter(stitch);
  edges.forEach(e => {
    e.cutLen = totalStitchPerim > 0 ? totalCutPerim * (e.stitch2D / totalStitchPerim) : e.stitch2D;
  });

  const w = maxX - minX, h = maxY - minY;
  const cutArea = Math.abs(signedArea2D(cut)) / 1e4;
  const stitchArea = Math.abs(signedArea2D(stitch)) / 1e4;
  const seamArea = Math.max(0, cutArea - stitchArea);
  const grainLen = Math.min(28, h * 0.45);
  const cx = w / 2, cy = h / 2;
  const grainline = [[cx, cy - grainLen / 2], [cx, cy + grainLen / 2]];

  return {
    id, code: id, name, mat, qty: qty || 1,
    w, h, cut, stitch, sew,
    edges,
    segMeta,
    allowances: edgeAllowances, types: edgeTypes,
    notches: movedNotches, folds, zipPaths, grainline,
    area: cutArea, cutArea, stitchArea, seamArea,
    distortPct: round2(maxDistortPct),
    selfInt: hasSelfIntersection(cut),
    invalidSA,
    invalidCoords: false,
    coordError: '',
    isSplitChild: false, parentId: id, originPanelId: id,
    copySeams: meta.copySeams || null,
    virtualSeams: (meta.virtualSeams || []).map(vs => ({ ...vs })),
    info: meta.info || ''
  };
}

