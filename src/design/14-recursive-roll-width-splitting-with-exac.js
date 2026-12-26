/* ----- 6. RECURSIVE ROLL-WIDTH SPLITTING WITH EXACT INTERVAL PRESERVATION ----- */
function clipPolyWithMeta(pts, metaArr, fnVal, intersectPt, splitMetaFactory) {
  const outPts = [], outMeta = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = pts[i], b = pts[j], m = metaArr[i];
    const va = fnVal(a), vb = fnVal(b);
    const inA = va >= -1e-7, inB = vb >= -1e-7;
    if (inA && inB) {
      outPts.push([a[0], a[1]]);
      outMeta.push({ ...m });
    } else if (inA && !inB) {
      const denom = va - vb;
      const u = Math.abs(denom) > 1e-10 ? clamp(va / denom, 0, 1) : 0;
      const hit = intersectPt(a, b, u);
      const tMid = m.t0 + (m.t1 - m.t0) * u;
      outPts.push([a[0], a[1]]);
      outMeta.push({ ...m, t1: tMid });
      if (v2.dist(a, hit) > 1e-5) {
        outPts.push(hit);
        outMeta.push(splitMetaFactory(hit));
      } else {
        outMeta[outMeta.length - 1] = splitMetaFactory(hit);
      }
    } else if (!inA && inB) {
      const denom = vb - va;
      const u = Math.abs(denom) > 1e-10 ? clamp(-va / denom, 0, 1) : 0;
      const hit = intersectPt(a, b, u);
      const tMid = m.t0 + (m.t1 - m.t0) * u;
      outPts.push(hit);
      outMeta.push({ ...m, t0: tMid });
    }
  }
  // Remove near-duplicate vertices while preserving edge metadata
  const cPts = [], cMeta = [];
  for (let i = 0; i < outPts.length; i++) {
    const prev = cPts[cPts.length - 1];
    if (!prev || v2.dist(prev, outPts[i]) > 1e-4) {
      cPts.push(outPts[i]); cMeta.push(outMeta[i]);
    } else {
      cMeta[cMeta.length - 1] = outMeta[i];
    }
  }
  if (cPts.length > 2 && v2.dist(cPts[0], cPts[cPts.length - 1]) < 1e-4) {
    cPts.pop(); cMeta.pop();
  }
  return { pts: cPts, meta: cMeta };
}

function clipLineX(line, xL, xR) {
  const out = []; let run = [];
  const flush = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0];
    let u0 = 0, u1 = 1;
    if (Math.abs(dx) < 1e-9) { if (a[0] < xL - 1e-6 || a[0] > xR + 1e-6) { flush(); continue; } }
    else {
      const p = (xL - a[0]) / dx, q = (xR - a[0]) / dx;
      u0 = Math.max(0, Math.min(p, q)); u1 = Math.min(1, Math.max(p, q));
      if (u1 - u0 < 1e-9) { flush(); continue; }
    }
    const at = u => [a[0] + dx * u, a[1] + (b[1] - a[1]) * u];
    if (u0 > 0) flush();
    if (!run.length) run.push(at(u0));
    run.push(at(u1));
    if (u1 < 1) flush();
  }
  flush(); return out;
}

function splitPanelToRoll(p, rollW, splitSA, rotAllowed, state, depth = 0) {
  if (p.invalidCoords || !p.cut || p.cut.length < 3 || depth > 5) return [p];
  const canFitStraight = p.w <= rollW - 0.1;
  const canFitRot = rotAllowed && p.h <= rollW - 0.1;
  if (canFitStraight || canFitRot) return [p];
  if (rollW <= splitSA * 2 + 4) return [p];

  const useRot = false; // potongan sambung mempertahankan arah serat panel induk
  const orient = Math.sign(signedArea2D(p.stitch)) || 1;
  const srcStitch = useRot ? p.stitch.map(([x, y]) => [y, p.w - x]) : p.stitch.map(pt => [pt[0], pt[1]]);
  const srcMeta = p.segMeta ? p.segMeta.map(m => ({ ...m })) : srcStitch.map((_, si) => ({
    originPanelId: p.originPanelId || p.id, originEdgeIdx: si, seamGroupId: `e:${si}`, role: 'A',
    func: 'seam', orient: 1, t0: 0, t1: 1, parentLen: 1, type: 'std', sa: state.sa, sag: 0, kind: null, isSplit: false, splitMate: null
  }));
  // Keep winding consistent if rotated
  const curOrient = Math.sign(signedArea2D(srcStitch)) || 1;
  const sPts = curOrient !== orient ? [...srcStitch].reverse() : srcStitch;
  const sMeta = curOrient !== orient
    ? srcMeta.map((_, i) => {
        const origIdx = (srcStitch.length - 2 - i + srcStitch.length) % srcStitch.length;
        const m = srcMeta[origIdx];
        return { ...m, t0: m.t1, t1: m.t0 };
      })
    : srcMeta;

  const [sMinX, , sMaxX] = polyBounds(sPts);
  const stitchW = sMaxX - sMinX;
  const edgeExtra = Math.max(2, (p.w - stitchW));
  const effRoll = Math.max(12, rollW - splitSA - Math.min(edgeExtra * 0.55, 4));
  const n = Math.max(2, Math.min(8, Math.ceil(stitchW / effRoll)));
  const dx = stitchW / n;

  const partsOut = [];
  const baseTag = p.id;
  for (let k = 0; k < n; k++) {
    const xL = sMinX + k * dx;
    const xR = sMinX + (k + 1) * dx;
    const rightSplitGroup = `SPLIT:${baseTag}:${k + 1}`;
    const leftSplitGroup = `SPLIT:${baseTag}:${k}`;

    let curP = sPts, curM = sMeta;
    if (k > 0) {
      const resL = clipPolyWithMeta(
        curP, curM,
        pt => pt[0] - xL,
        (a, b, u) => [xL, a[1] + (b[1] - a[1]) * u],
        () => ({
          originPanelId: baseTag, originEdgeIdx: -1,
          seamGroupId: leftSplitGroup, role: 'B', func: 'split', orient: 1,
          t0: 0, t1: 0, parentLen: 0, type: 'flat', sa: splitSA, sag: 0, kind: null,
          isSplit: true, splitMate: `${baseTag}~${k}`
        })
      );
      curP = resL.pts; curM = resL.meta;
    }
    if (k < n - 1) {
      const resR = clipPolyWithMeta(
        curP, curM,
        pt => xR - pt[0],
        (a, b, u) => [xR, a[1] + (b[1] - a[1]) * u],
        () => ({
          originPanelId: baseTag, originEdgeIdx: -1,
          seamGroupId: rightSplitGroup, role: 'A', func: 'split', orient: 1,
          t0: 0, t1: 0, parentLen: 0, type: 'flat', sa: splitSA, sag: 0, kind: null,
          isSplit: true, splitMate: `${baseTag}~${k + 2}`
        })
      );
      curP = resR.pts; curM = resR.meta;
    }
    if (curP.length < 3) continue;

    // Assign exact shared canonical y-interval [yMin, yMax] to newly generated split segments
    for (let i = 0; i < curP.length; i++) {
      if (curM[i].isSplit && curM[i].parentLen === 0) {
        const a = curP[i], b = curP[(i + 1) % curP.length];
        curM[i].t0 = a[1]; curM[i].t1 = b[1];
        curM[i].parentLen = Math.abs(b[1] - a[1]);
      }
    }

    const segSA = curM.map(m => m.isSplit ? splitSA : m.sa);
    const { cut: rawCut, invalidSA } = offsetPolylineWithMeta(curP, segSA);
    if (rawCut.length < 3) continue;
    const [cMinX, cMinY, cMaxX, cMaxY] = polyBounds(rawCut);
    const shift = pt => [pt[0] - cMinX, pt[1] - cMinY];
    const cut = rawCut.map(shift);
    const stitch = curP.map(shift);

    // Group contiguous segments belonging to the same logical edge (seamGroupId + isSplit + role)
    const grouped = [];
    for (let i = 0; i < curP.length; i++) {
      const m = curM[i];
      const a = curP[i], b = curP[(i + 1) % curP.length];
      const segLen = v2.dist(a, b);
      if (segLen < 1e-5) continue;
      const gKey = `${m.isSplit ? 'S' : 'E'}|${m.seamGroupId}|${m.originEdgeIdx}|${m.role}`;
      const prev = grouped[grouped.length - 1];
      if (prev && prev.gKey === gKey) {
        prev.pts.push(b);
        prev.len += segLen;
        prev.tMin = Math.min(prev.tMin, m.t0, m.t1);
        prev.tMax = Math.max(prev.tMax, m.t0, m.t1);
      } else {
        grouped.push({
          gKey, m, pts: [a, b], len: segLen,
          tMin: Math.min(m.t0, m.t1), tMax: Math.max(m.t0, m.t1)
        });
      }
    }
    // Wrap-around merge if last & first belong to same logical edge
    if (grouped.length > 1 && grouped[0].gKey === grouped[grouped.length - 1].gKey) {
      const last = grouped.pop();
      grouped[0].pts = [...last.pts, ...grouped[0].pts.slice(1)];
      grouped[0].len += last.len;
      grouped[0].tMin = Math.min(grouped[0].tMin, last.tMin);
      grouped[0].tMax = Math.max(grouped[0].tMax, last.tMax);
    }

    const pOrient = Math.sign(signedArea2D(curP)) || 1;
    const childId = `${baseTag}~${k + 1}`;
    const childEdges = [];
    const childNotches = [];
    const stretchPct = state[p.mat + 'Stretch'] || 0;

    grouped.forEach((g, idx) => {
      const m = g.m;
      // Recompute exact stitch length directly from coordinates (never cached!)
      const exactStitchLen = polyLen2D(g.pts, false);
      const parentEdge = !m.isSplit && m.originEdgeIdx >= 0 ? p.edges.find(e => e.originEdgeIdx === m.originEdgeIdx) : null;
      childEdges.push({
        idx,
        path: g.pts.map(shift), forward: g.m.t1>=g.m.t0, eId: `${childId}_E${idx + 1}`,
        originPanelId: m.originPanelId,
        originEdgeIdx: m.originEdgeIdx,
        vA: m.isSplit ? 'splitA' : (parentEdge?.vA || ''),
        vB: m.isSplit ? 'splitB' : (parentEdge?.vB || ''),
        seamGroupId: m.seamGroupId,
        pairKey: m.seamGroupId,
        role: m.role,
        func: m.func,
        orient: m.orient,
        s0: g.tMin, s1: g.tMax,
        parentLen: m.parentLen || exactStitchLen,
        paired: !!(parentEdge?.paired || m.isSplit),
        chordLen: v2.dist(g.pts[0], g.pts[g.pts.length - 1]),
        curve3D: m.isSplit ? exactStitchLen : (parentEdge ? parentEdge.curve3D * (exactStitchLen / Math.max(1e-6, parentEdge.stitch2D)) : exactStitchLen),
        stitch2D: exactStitchLen,
        compLen: exactStitchLen * (1 + stretchPct / 100),
        sag: m.sag, kind: m.kind,
        type: m.isSplit ? 'flat' : m.type,
        sa: m.isSplit ? splitSA : m.sa,
        isSplit: m.isSplit,
        splitMate: m.splitMate,
        cutLen: exactStitchLen
      });
    });

    const w = cMaxX - cMinX, h = cMaxY - cMinY;
    const mapLines = lines => (lines || []).flatMap(l => clipLineX(useRot ? l.map(([x, y]) => [y, p.w - x]) : l,
      k > 0 ? xL : -Infinity, k < n - 1 ? xR : Infinity)).map(l => l.map(shift));
    const cutArea = Math.abs(signedArea2D(cut)) / 1e4;
    const stitchArea = Math.abs(signedArea2D(stitch)) / 1e4;
    const gLen = Math.min(26, h * 0.45);
    const child = {
      id: childId, code: childId,
      name: `${p.name} (Bagian ${k + 1}/${n})`,
      mat: p.mat, qty: p.qty,
      w, h, cut, stitch, sew: stitch,
      edges: childEdges,
      segMeta: curM,
      allowances: childEdges.map(e => e.sa),
      types: childEdges.map(e => e.type),
      notches: childNotches,
      folds: mapLines(p.folds), zipPaths: mapLines(p.zipPaths),
      grainline: [[w / 2, h / 2 - gLen / 2], [w / 2, h / 2 + gLen / 2]],
      area: cutArea, cutArea, stitchArea, seamArea: Math.max(0, cutArea - stitchArea),
      distortPct: p.distortPct,
      selfInt: hasSelfIntersection(cut),
      invalidSA,
      invalidCoords: false, coordError: '',
      isSplitChild: true, parentId: baseTag, originPanelId: p.originPanelId || p.id,
      copySeams: p.copySeams || null,
      virtualSeams: [],
      info: `Dipecah otomatis dari ${baseTag} agar muat rol ${fmt(rollW, 0)} cm (kampuh sambung ${fmt(splitSA, 1)} cm).`
    };
    partsOut.push(...splitPanelToRoll(child, rollW, splitSA, rotAllowed, state, depth + 1));
  }
  return partsOut.length ? partsOut : [p];
}

