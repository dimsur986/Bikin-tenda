/* ----- 3. PRECISION CURVE, POLYGON & OFFSET ENGINE ----- */
function catenarySag1D(span, sag) {
  if (!sag || span < 1e-4) return { at: () => 0, arc: span };
  let lo = 0, hi = 1.5;
  for (let i = 0; i < 48; i++) {
    const u = (lo + hi) / 2;
    if (span * Math.sinh(u / 2) ** 2 / u < sag) lo = u; else hi = u;
  }
  const u = (lo + hi) / 2, a = span / (2 * u);
  return { at: t => 2 * a * Math.sinh(t * u) * Math.sinh((1 - t) * u), arc: 2 * a * Math.sinh(u) };
}

function parabolaLen2D(chord, h, steps = 40) {
  if (h <= 1e-6 || chord <= 1e-6) return chord;
  let total = 0, px = 0, py = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, x = chord * t, y = 4 * h * t * (1 - t);
    total += Math.hypot(x - px, y - py);
    px = x; py = y;
  }
  return total;
}

function solveSagAmplitudeForArc(chord, targetArc, steps = 40) {
  if (targetArc <= chord + 1e-5) return 0;
  let lo = 0, hi = Math.max(2, Math.sqrt(chord * (targetArc - chord)) * 1.4 + 2);
  while (parabolaLen2D(chord, hi, steps) < targetArc && hi < chord * 2) hi *= 1.8;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (parabolaLen2D(chord, mid, steps) < targetArc) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

function polyLen3D(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += v3.dist(pts[i - 1], pts[i]);
  return L;
}
function polyLen2D(pts, closed = false) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += v2.dist(pts[i - 1], pts[i]);
  if (closed && pts.length > 1) L += v2.dist(pts[pts.length - 1], pts[0]);
  return L;
}

function segIntersect(a, b, c, d) {
  const r = v2.sub(b, a), s = v2.sub(d, c), den = v2.cross(r, s);
  if (Math.abs(den) < 1e-9) return false;
  const qp = v2.sub(c, a);
  const t = v2.cross(qp, s) / den, u = v2.cross(qp, r) / den;
  return t > 1e-4 && t < 1 - 1e-4 && u > 1e-4 && u < 1 - 1e-4;
}
function hasSelfIntersection(P) {
  const n = P.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segIntersect(a, b, P[j], P[(j + 1) % n])) return true;
    }
  }
  return false;
}
function pointSegDist(p, a, b) {
  const ab = v2.sub(b, a), len2 = v2.dot(ab, ab);
  if (len2 < 1e-10) return v2.dist(p, a);
  const t = clamp(v2.dot(v2.sub(p, a), ab) / len2, 0, 1);
  return v2.dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t]);
}
function segSegDist(a, b, c, d) {
  if (segIntersect(a, b, c, d)) return 0;
  return Math.min(pointSegDist(a, c, d), pointSegDist(b, c, d), pointSegDist(c, a, b), pointSegDist(d, a, b));
}
function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / ((yj - yi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

// Local-normal closed polyline offset with miter clamping, non-finite & negative guard
function offsetPolylineWithMeta(stitchPts, segSA) {
  const n = stitchPts.length;
  if (n < 3) return { cut: [], invalidSA: true };
  const invalidSA = segSA.some(x => !Number.isFinite(x) || x < 0);
  const orient = Math.sign(signedArea2D(stitchPts)) || 1;
  const dirs = [], shifted = [];
  for (let i = 0; i < n; i++) {
    const a = stitchPts[i], b = stitchPts[(i + 1) % n];
    const d = v2.sub(b, a), len = v2.len(d) || 1e-6;
    const u = [d[0] / len, d[1] / len];
    const outN = [u[1] * orient, -u[0] * orient];
    const sa = Number.isFinite(segSA[i]) ? Math.max(0, segSA[i]) : 0;
    dirs.push({ u, outN, sa, a, b });
    shifted.push([v2.add(a, v2.mul(outN, sa)), v2.add(b, v2.mul(outN, sa))]);
  }
  const cut = [];
  for (let i = 0; i < n; i++) {
    const j = (i - 1 + n) % n;
    const ePrev = dirs[j], eCurr = dirs[i];
    const pPrevEnd = shifted[j][1], pCurrStart = shifted[i][0];
    const den = v2.cross(ePrev.u, eCurr.u);
    const maxSA = Math.max(ePrev.sa, eCurr.sa, 0.2);
    if (Math.abs(den) < 1e-4) {
      cut.push(v2.mix(pPrevEnd, pCurrStart, 0.5));
    } else {
      const t = v2.cross(v2.sub(pCurrStart, shifted[j][0]), eCurr.u) / den;
      const cand = v2.add(shifted[j][0], v2.mul(ePrev.u, t));
      const miterDist = v2.dist(cand, stitchPts[i]);
      if (miterDist > maxSA * 3.2 || !Number.isFinite(cand[0]) || !Number.isFinite(cand[1])) {
        cut.push(pPrevEnd);
        cut.push(pCurrStart);
      } else {
        cut.push(cand);
      }
    }
  }
  const cleaned = [];
  for (const p of cut) {
    if (!cleaned.length || v2.dist(p, cleaned[cleaned.length - 1]) > 0.015) cleaned.push(p);
  }
  if (cleaned.length > 2 && v2.dist(cleaned[0], cleaned[cleaned.length - 1]) < 0.015) cleaned.pop();
  return { cut: cleaned, invalidSA };
}

function getEffectiveEdgeAllowance(state, panelId, edgeIdx, defaultType, defaultCM) {
  const key = `${panelId}:${edgeIdx}`;
  const ov = state.customSeamOverrides?.[key];
  if (ov && Object.hasOwn(SEAM_TYPES, ov.type)) {
    const cm = ov.type === 'custom' ? (Number.isFinite(Number(ov.cm)) ? clamp(Number(ov.cm), 0, 8) : -1) : SEAM_TYPES[ov.type].cm;
    return { type: ov.type, cm };
  }
  return { type: defaultType, cm: Number.isFinite(defaultCM) ? Math.max(0, defaultCM) : -1 };
}

