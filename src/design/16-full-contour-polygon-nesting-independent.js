/* ----- 8. FULL-CONTOUR POLYGON NESTING & INDEPENDENT VERIFIER ----- */
function simplifyPoly(P, maxPts = 24) {
  if (!P || P.length <= maxPts) return P || [];
  const out = [];
  const step = P.length / maxPts;
  for (let i = 0; i < maxPts; i++) out.push(P[Math.floor(i * step)]);
  return out;
}
function transformPoly(poly, w, h, deg, flip, cx, cy) {
  const rad = deg * Math.PI / 180;
  const co = Math.round(Math.cos(rad)), si = Math.round(Math.sin(rad));
  const raw = poly.map(([x, y]) => {
    const fx = flip ? w - x : x;
    const rx = fx * co - y * si;
    const ry = fx * si + y * co;
    return [rx, ry];
  });
  // Keep the same panel origin for CUT, SEW, notches, zipper, and grainline.
  const minX=Math.min(0,w*co)+Math.min(0,-h*si);
  const minY=Math.min(0,w*si)+Math.min(0,h*co);
  return raw.map(([x,y])=>[x-minX+cx,y-minY+cy]);
}
function polyBBox(poly) { return polyBounds(poly); }
function bboxDist(a, b) {
  const dx = Math.max(0, a[0] - b[2], b[0] - a[2]);
  const dy = Math.max(0, a[1] - b[3], b[1] - a[3]);
  return Math.hypot(dx, dy);
}

// Exact polygon-to-polygon clearance check (works for concave & convex!)
function exactPolyClearanceOk(polyA, boxA, polyB, boxB, gap) {
  const clearance=Math.max(gap,0.0001);
  if (bboxDist(boxA, boxB) >= clearance-1e-8) return true;
  if (pointInPoly(polyA[0], polyB) || pointInPoly(polyB[0], polyA)) return false;
  // Also test centroid/midpoints in case concave vertex touches without corner[0] inside
  const cA = polyCentroid(polyA), cB = polyCentroid(polyB);
  if (pointInPoly(cA, polyB) || pointInPoly(cB, polyA)) return false;
  const na = polyA.length, nb = polyB.length;
  for (let i = 0; i < na; i++) {
    const a1 = polyA[i], a2 = polyA[(i + 1) % na];
    for (let j = 0; j < nb; j++) {
      const b1 = polyB[j], b2 = polyB[(j + 1) % nb];
      if (segSegDist(a1, a2, b1, b2) < clearance-1e-8) return false;
    }
  }
  return true;
}

// Independent full-contour verifier! Never uses simplified polygons!
function verifyNestingRoll(placed, parts, rollW, gap, rotAllowed) {
  const errors = [];
  const expectedCounts = {};
  for (const p of parts) expectedCounts[p.id] = (expectedCounts[p.id] || 0) + (p.qty || 1);
  const actualCounts = {};
  const verifiedItems = [];

  for (const it of placed) {
    actualCounts[it.part.id] = (actualCounts[it.part.id] || 0) + 1;
    if (!rotAllowed && (it.deg === 90 || it.deg === 270)) {
      errors.push(`Rotasi dilarang pada ${it.part.id} (deg=${it.deg}°, grainline terkunci).`);
    }
    const full = it.fullPoly || transformPoly(it.part.cut, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y);
    const fb = polyBBox(full);
    if (fb[0] < -0.05 || fb[2] > rollW + 0.05 || fb[1] < -0.05) {
      errors.push(`Potongan ${it.part.id} keluar batas lebar rol (${fmt(fb[2], 1)} > ${fmt(rollW, 1)} cm).`);
    }
    verifiedItems.push({ ...it, fullPoly: full, fullBox: fb });
  }

  for (const [pid, need] of Object.entries(expectedCounts)) {
    const got = actualCounts[pid] || 0;
    if (got !== need) errors.push(`Jumlah salinan ${pid} tidak cocok: ditempatkan ${got}, dibutuhkan ${need}.`);
  }
  for (const [pid, got] of Object.entries(actualCounts)) {
    if (!expectedCounts[pid]) errors.push(`Salinan berlebih / tidak dikenal: ${pid} (${got}).`);
  }

  let overlapCount = 0;
  for (let i = 0; i < verifiedItems.length; i++) {
    for (let j = i + 1; j < verifiedItems.length; j++) {
      const A = verifiedItems[i], B = verifiedItems[j];
      if (!exactPolyClearanceOk(A.fullPoly, A.fullBox, B.fullPoly, B.fullBox, gap)) {
        overlapCount++;
        errors.push(`Tumpang tindih / jarak < ${fmt(gap, 1)} cm antara ${A.part.id} dan ${B.part.id} (kontur penuh).`);
      }
    }
  }
  return { ok: errors.length === 0, overlapCount, errors, placed: verifiedItems };
}

function runPolygonNestingPass(items, rollW, gap, rotAllowed, flipAllowed) {
  const angles = rotAllowed ? [0, 90, 180, 270] : [0, 180];
  const flips = flipAllowed ? [false, true] : [false];
  const placed = [];
  let maxY = 0;
  let unplaced = 0;

  for (const p of items) {
    if (p.invalidCoords || !p.cut || p.cut.length < 3) { unplaced++; continue; }
    const simp = simplifyPoly(p.cut, 24);
    let best = null;
    for (const flip of flips) {
      for (const deg of angles) {
        const baseSimp = transformPoly(simp, p.w, p.h, deg, flip, 0, 0);
        const bb = polyBBox(transformPoly(p.cut,p.w,p.h,deg,flip,0,0));
        const pw = bb[2] - bb[0], ph = bb[3] - bb[1];
        if (pw > rollW + 1e-7) continue;

        const baseFull = transformPoly(p.cut, p.w, p.h, deg, flip, 0, 0);
        const xs = new Set([0]);
        for (const o of placed) {
          const rx = o.fullBox[2] + gap;
          if (rx + pw <= rollW + 0.05) xs.add(+rx.toFixed(1));
          const lx = o.fullBox[0] - pw - gap;
          if (lx >= 0) xs.add(+lx.toFixed(1));
        }
        const gridStep = Math.max(4, Math.min(20, (rollW - pw) / 14));
        for (let gx = 0; gx <= rollW - pw + 0.05; gx += gridStep) xs.add(+Math.min(rollW - pw, gx).toFixed(1));

        for (const x of xs) {
          if(x<0 || x+pw>rollW+1e-7)continue;
          let y = 0;
          // Fast bottom-left placement using simplified polygon first
          for (let iter = 0; iter < 120; iter++) {
            const cSimp = baseSimp.map(([px, py]) => [px + x, py + y]);
            const cBox = [x, y, x + pw, y + ph];
            let collide = null;
            for (const o of placed) {
              if (!exactPolyClearanceOk(cSimp, cBox, o.simpPoly, o.simpBox, gap)) {
                if (!collide || o.fullBox[3] > collide.fullBox[3]) collide = o;
              }
            }
            if (!collide) break;
            y = collide.fullBox[3] + gap + 0.15;
          }
          // Refine candidate against FULL unsimplified contours so zero concave overlap survives!
          for (let iter = 0; iter < 80; iter++) {
            const cFull = baseFull.map(([px, py]) => [px + x, py + y]);
            const cFBox = polyBBox(cFull);
            let collide = null;
            for (const o of placed) {
              if (!exactPolyClearanceOk(cFull, cFBox, o.fullPoly, o.fullBox, gap)) {
                if (!collide || o.fullBox[3] > collide.fullBox[3]) collide = o;
              }
            }
            if (!collide) break;
            y = Math.max(y + 0.8, collide.fullBox[3] + gap + 0.15);
          }
          const score = (y + ph) * 1.0 + y * 0.18 + x * 0.01;
          if (!best || score < best.score) best = { x, y, pw, ph, deg, flip, score, baseSimp, baseFull };
        }
      }
    }
    if (!best) { unplaced++; continue; }
    const simpPoly = best.baseSimp.map(([px, py]) => [px + best.x, py + best.y]);
    const fullPoly = best.baseFull.map(([px, py]) => [px + best.x, py + best.y]);
    const fullBox = polyBBox(fullPoly);
    placed.push({
      part: p, copy: p._copy,
      x: fullBox[0], y: fullBox[1], w: fullBox[2] - fullBox[0], h: fullBox[3] - fullBox[1],
      deg: best.deg, flip: best.flip,
      simpPoly, simpBox: polyBBox(simpPoly),
      fullPoly, fullBox,
      poly: fullPoly
    });
    if (fullBox[3] > maxY) maxY = fullBox[3];
  }
  const finalCheck = verifyNestingRoll(placed, items.reduce((acc, it) => {
    if (!acc.some(q => q.id === it.id)) acc.push({ ...it, qty: items.filter(z => z.id === it.id).length });
    return acc;
  }, []), rollW, gap, rotAllowed);

  return {
    placed: finalCheck.placed,
    height: maxY,
    unplaced,
    overlapCount: finalCheck.overlapCount,
    verifyOk: finalCheck.ok,
    verifyErrors: finalCheck.errors
  };
}

function nestMaterial(parts, mat, rollW, gap, rotAllowed, flipAllowed) {
  const expanded = [];
  parts.filter(p => p.mat === mat).forEach(p => {
    for (let c = 0; c < (p.qty || 1); c++) expanded.push({ ...p, _copy: c + 1 });
  });
  if (!expanded.length) {
    return { mat, rollW, height: 0, placed: [], unplaced: 0, overlapCount: 0, verifyOk: true, verifyErrors: [], cutAreaM2: 0, rollAreaM2: 0, wasteAreaM2: 0, efficiencyPct: 0 };
  }
  const orders = [
    [...expanded].sort((a, b) => b.area - a.area),
    [...expanded].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h)),
    [...expanded].sort((a, b) => b.h - a.h || b.w - a.w)
  ];
  let best = null;
  for (const ord of orders) {
    const res = runPolygonNestingPass(ord, rollW, gap, rotAllowed, flipAllowed);
    if (!best || (res.verifyOk && !best.verifyOk) || (res.verifyOk === best.verifyOk && res.unplaced < best.unplaced) || (res.verifyOk === best.verifyOk && res.unplaced === best.unplaced && res.height < best.height)) {
      best = res;
    }
  }
  const usedArea = best.placed.reduce((t, it) => t + (it.part.cutArea || 0), 0);
  const rollArea = (rollW * best.height) / 1e4;
  return {
    mat, rollW,
    height: best.height,
    placed: best.placed,
    unplaced: best.unplaced,
    overlapCount: best.overlapCount,
    verifyOk: best.verifyOk,
    verifyErrors: best.verifyErrors,
    cutAreaM2: usedArea,
    rollAreaM2: rollArea,
    wasteAreaM2: Math.max(0, rollArea - usedArea),
    efficiencyPct: rollArea > 0 ? Math.min(100, usedArea / rollArea * 100) : 0
  };
}

