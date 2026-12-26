/* ----- 10. HUMAN FIT & CLEARANCE EVALUATION ----- */
function evaluateHumanFit(s, ptGeo) {
  const f = s.fit;
  const users = s.model === 'pt' ? 1 : f.users;
  const padL = f.padL, padW = f.padW, padH = f.padH;
  const bodyH = padH + (f.pose === 'sit' ? f.sitting : f.pose === 'side' ? (f.shoulder || 42) + f.loft : f.thick + f.loft);
  const items = [];
  let minHeadClear = null, minFootClear = null, minSideClear = null;
  let innerLen = 0, innerWid = 0, innerPeakH = 0, vestArea = 0, vestH = 0, vestW = 0;
  let poleCollision = false, floorOutOfInner = false, innerOutOfFly = false;

  if (s.model === 'pt' && ptGeo) {
    const I = ptGeo.I, O = ptGeo.O, cfg = ptGeo.cfg;
    innerLen = I.h0[0] - I.c0[0];
    const widthAtX = x => {
      if (x <= I.back[0]) {
        const t = clamp((x - I.c1[0]) / Math.max(1e-3, I.back[0] - I.c1[0]), 0, 1);
        return Math.abs(I.c1[2]) * (1 - t) + Math.abs(I.back[2]) * t;
      }
      const t = clamp((x - I.back[0]) / Math.max(1e-3, I.h1[0] - I.back[0]), 0, 1);
      return Math.abs(I.back[2]) * (1 - t) + Math.abs(I.h1[2]) * t;
    };
    const roofAtX = x => {
      if (x <= I.A[0]) {
        const t = clamp((x - I.F[0]) / Math.max(1e-3, I.A[0] - I.F[0]), 0, 1);
        return I.F[1] + (I.A[1] - I.F[1]) * t;
      }
      const t = clamp((x - I.A[0]) / Math.max(1e-3, I.h0[0] - I.A[0]), 0, 1);
      return I.A[1] * (1 - t);
    };
    innerWid = widthAtX(I.back[0]);
    innerPeakH = I.A[1];
    vestArea = ptGeo.vestibuleArea;
    vestH = O.A[1] * 0.52;
    vestW = Math.abs(O.V[2] - O.c0[2]);
    const headX = clamp(I.A[0] - 10, 60, I.h0[0] - 15);
    const toeX = Math.max(I.c0[0] + 6, headX - padL);
    const midX = (toeX + headX) / 2;
    // Actual wall width slopes inward with height — interpolate linearly at sleeping height!
    const wAtBody = (x, yh) => {
      const wg = widthAtX(x), rh = Math.max(1, roofAtX(x));
      return wg * clamp(1 - yh / rh * 0.55, 0.25, 1);
    };
    minHeadClear = roofAtX(headX) - bodyH;
    minFootClear = roofAtX(toeX) - (padH + f.loft + 22);
    minSideClear = Math.min(wAtBody(headX, padH + 10), wAtBody(toeX, padH + 10), wAtBody(midX, padH + 10)) - padW;
    // Pole collision check against pad footprint
    const poleX = ptGeo.poles[0].base[0], poleZ = ptGeo.poles[0].base[2];
    if (poleX > toeX + 2 && poleX < headX - 2 && Math.abs(poleZ) < padW * 0.5 && Math.abs(poleZ) > 3) poleCollision = true;
    innerOutOfFly = cfg.gap < 3 || (O.A[1] - I.A[1]) < 2;
    floorOutOfInner = innerLen < 120 || innerWid < 40;
  } else {
    innerLen = s.floor ? s.FL : s.L;
    innerWid = s.floor ? s.FW : s.W;
    innerPeakH = s.net ? s.NH : s.H;
    const hMax = s.net ? s.NH : s.H;
    vestH = (s.H - s.G) * 0.55;
    vestW = s.model === 'p' ? (s.W - innerWid) / 2 : s.V;
    vestArea = s.model === 'a' ? (s.V * s.W / 2e4) : (s.model === 'p' ? (Math.max(0, s.W - innerWid) * s.L / 2e4) : 0);
    const totalPadW = padW * users + (users === 2 ? 4 : 0);
    minSideClear = innerWid - totalPadW;
    minHeadClear = hMax - bodyH;
    minFootClear = s.model === 'p' ? (hMax * 0.65 - (padH + 22)) : (hMax - (padH + 24));
    // Check central pole collision on Pyramid when 1 user sits right at center
    if (s.model === 'p' && users === 1 && totalPadW > innerWid * 0.55) poleCollision = true;
    if (s.floor) {
      floorOutOfInner = s.FL > s.L || s.FW > s.W;
      innerOutOfFly = s.net && (s.NH >= s.H - 1 || s.B >= s.H - 10);
    }
  }

  const pushFit = (label, val, warnAt, badAt, unit = 'cm') => {
    if (!Number.isFinite(val)) {
      items.push({ label, val: NaN, status: 'gray', note: 'Belum diukur (nilai tak terdefinisi).' });
      return;
    }
    const status = val < badAt ? 'red' : (val < warnAt ? 'yellow' : 'green');
    items.push({ label, val, unit, status, note: val < badAt ? 'Sempit / bersentuhan' : (val < warnAt ? 'Pas, minim ruang' : 'Nyaman & lega') });
  };
  pushFit('Panjang ruang tidur vs matras', innerLen - padL, 18, 4);
  pushFit('Lebar efektif bahu vs matras', minSideClear, 12, 0);
  pushFit(`Tinggi ${f.pose === 'sit' ? 'duduk (kepala)' : f.pose === 'side' ? 'tidur menyamping (bahu)' : 'tidur (kepala)'}`, minHeadClear, 10, 0);
  pushFit('Tinggi ruang kaki', minFootClear, 10, 0);
  if (f.packOn) {
    pushFit('Lebar tas vs vestibule', vestW - f.packW, 8, 0);
    pushFit('Tinggi tas vs vestibule', vestH - f.packH, 8, 0);
  }
  if (poleCollision) items.push({ label: 'Benturan tiang vs matras', val: 0, unit: '', status: 'red', note: 'Tiang berpotensi menyentuh/memotong jalur tidur!' });
  if (floorOutOfInner) items.push({ label: 'Lantai di luar flysheet', val: 0, unit: '', status: 'red', note: 'Ukuran lantai melebihi batas flysheet.' });
  if (innerOutOfFly) items.push({ label: 'Inner terlalu dekat flysheet', val: 0, unit: '', status: 'red', note: 'Celah inner-flysheet < batas aman (kondensasi/benturan).' });

  const overall = items.some(i => i.status === 'gray') ? 'gray'
    : items.some(i => i.status === 'red') ? 'red'
    : items.some(i => i.status === 'yellow') ? 'yellow' : 'green';
  return { items, overall, innerLen, innerWid, innerPeakH, vestArea, minHeadClear, minFootClear, minSideClear, bodyH, poleCollision, floorOutOfInner, innerOutOfFly };
}

