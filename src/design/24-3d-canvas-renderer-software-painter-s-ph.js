/* ----- 16. 3D CANVAS RENDERER (SOFTWARE PAINTER'S + PHOTO-MATCHED PROTRAIL 1P) ----- */
function draw3D() {
  const canvas = $('canvas'); if (!canvas || !D) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(rect.width), H = Math.round(rect.height);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const s = D.s, ptGeo = D.ptGeo;
  const center = s.model === 'pt'
    ? [ptGeo.P0.L * 0.44, ptGeo.P0.H * 0.36, -ptGeo.P0.bw * 0.14]
    : [0, s.H * 0.38, 0];
  const radius = s.model === 'pt' ? 190 : Math.max(s.L, s.W) * 0.72;
  const scalePx = Math.min(W, H) * 0.56 / radius * cam.zoom;
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);

  const proj = p => {
    const x = p[0] - center[0], y = p[1] - center[1], z = p[2] - center[2];
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    const y2 = y * cp - z1 * sp;
    const z2 = y * sp + z1 * cp;
    const persp = 820 / Math.max(220, 820 - z2);
    return [W / 2 + cam.panX + x1 * scalePx * persp, H / 2 + cam.panY - y2 * scalePx * persp, z2];
  };

  // Ground grid
  ctx.strokeStyle = ui.dark ? 'rgba(255,255,255,.06)' : 'rgba(20,35,28,.07)';
  ctx.lineWidth = 1;
  const gHalf = 220, gStep = 40;
  for (let gx = -gHalf; gx <= gHalf; gx += gStep) {
    const a = proj([center[0] + gx, 0, center[2] - gHalf]), b = proj([center[0] + gx, 0, center[2] + gHalf]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  for (let gz = -gHalf; gz <= gHalf; gz += gStep) {
    const a = proj([center[0] - gHalf, 0, center[2] + gz]), b = proj([center[0] + gHalf, 0, center[2] + gz]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  const baseTone = TONES[s.tone] || TONES[1];
  const faces = [], lines = [];
  const lightDir = v3.unit([0.45, 0.85, 0.55]);
  const shadeHex = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const r = clamp(Math.round(((n >> 16) & 255) * k), 0, 255);
    const g = clamp(Math.round(((n >> 8) & 255) * k), 0, 255);
    const b = clamp(Math.round((n & 255) * k), 0, 255);
    return `rgb(${r},${g},${b})`;
  };
  const addPoly = (pts, color, alpha, stroke = null, lw = 1) => {
    if (pts.length < 3) return;
    const pp = pts.map(proj);
    const zAvg = pp.reduce((t, p) => t + p[2], 0) / pp.length;
    const n = v3.unit(v3.cross(v3.sub(pts[1], pts[0]), v3.sub(pts[2], pts[0])));
    const ndl = Math.abs(v3.dot(n, lightDir));
    const lit = 0.66 + 0.36 * ndl;
    faces.push({ z: zAvg, pp, fill: shadeHex(color, lit), alpha, stroke, lw });
  };

  if (s.model === 'pt' && ptGeo) {
    const G = ptGeo;
    if (ui.show.shadow) {
      addPoly(G.outerFootPts, ui.dark ? '#050706' : '#8b958e', ui.dark ? 0.45 : 0.25);
    }
    if (ui.show.floor) addPoly(G.floorPts, '#282f2c', 0.96, '#141917', 1.2);
    if (ui.show.inner && ui.show.net) {
      for (const q of G.inner) {
        const subM = cutPolyByY(q.ids, q.pts, G.tubH, true);
        const subB = cutPolyByY(q.ids, q.pts, G.tubH, false);
        if (subB.pts.length >= 3) addPoly(subB.pts, '#2c3430', 0.92, '#161b19', 1);
        if (subM.pts.length >= 3) addPoly(subM.pts, '#3f6d5c', 0.38, 'rgba(30,80,62,.5)', 0.9);
      }
      // Curved inner mesh zipper
      lines.push({ pts: G.zips[1].pts, color: '#6a1b9a', lw: 1.5, dash: [3, 2.5] });
    }
    // Flysheet outer (vestibule door reacts smoothly to ui.doorOpen!)
    G.outer.forEach(q => {
      if (q.isDoor && ui.doorOpen > 0.05) {
        // Partially roll back the front door panel toward A-c0/F
        const pDoor = q.pts.map((pt, i) => q.ids[i] === 'V'
          ? v3.mix(pt, [G.O.c0[0] + 15, G.O.c0[1] + 35, G.O.c0[2]], ui.doorOpen * 0.85)
          : pt);
        addPoly(pDoor, baseTone, 0.78 - ui.doorOpen * 0.14, 'rgba(30,38,34,.55)', 1.2);
      } else {
        addPoly(q.pts, baseTone, 0.88, 'rgba(30,38,34,.62)', 1.2);
      }
    });
    // Poles & guylines
    for (const pl of G.poles) lines.push({ pts: [pl.base, pl.top], color: '#1b201d', lw: 3.0 });
    if (ui.show.guys) {
      for (const gl of G.guys) lines.push({ pts: [gl.from, gl.to], color: '#e85a20', lw: 1.2, dash: [4, 3] });
    }
    // Simple mannequin sleeping inside
    if (ui.show.person) {
      const len = Math.min(s.fit.height, G.I.h0[0] - 18);
      const yB = s.fit.padH + 3;
      const hx = G.I.A[0] - 12, fx = Math.max(10, hx - len);
      addPoly([[fx, yB-2, -45],[hx, yB-2, -45],[hx, yB-2, -8],[fx, yB-2, -8]], '#d98a4a', 0.82, '#8b4d1d', 0.8);
      lines.push({ pts: [[fx+8, yB+8, -26], [hx-14, yB+9, -26]], color: '#3b4a5e', lw: 8 });
      const hp = proj([hx - 7, yB + 11, -26]);
      faces.push({ z: hp[2] - 2, circle: hp, r: 7 * cam.zoom, fill: '#f0b892', alpha: 0.95 });
    }
  } else {
    // A-Frame / Pyramid / Tarp 3D
    const L = s.L, W = s.W, H = s.H, G = s.G;
    if (ui.show.shadow) addPoly([[-L/2,0,-W/2],[L/2,0,-W/2],[L/2,0,W/2],[-L/2,0,W/2]], ui.dark?'#050706':'#8b958e', 0.22);
    if (s.floor && ui.show.floor) {
      addPoly([[-s.FL/2,1,-s.FW/2],[s.FL/2,1,-s.FW/2],[s.FL/2,1,s.FW/2],[-s.FL/2,1,s.FW/2]], '#2c3430', 0.95, '#141816', 1);
    }
    if (s.model === 'p') {
      const peak = [0, H, 0], c = [[-L/2,G,W/2],[L/2,G,W/2],[L/2,G,-W/2],[-L/2,G,-W/2]];
      addPoly([c[0], c[1], peak], baseTone, 0.85, '#2b352f', 1.2);
      addPoly([c[1], c[2], peak], baseTone, 0.88, '#2b352f', 1.2);
      addPoly([c[2], c[3], peak], baseTone, 0.85, '#2b352f', 1.2);
      const doorShift = ui.doorOpen * 0.72;
      addPoly([c[3], v3.mix(c[0], c[3], doorShift * 0.5), peak], baseTone, 0.82 - doorShift * 0.2, '#2b352f', 1.2);
      lines.push({ pts: [[0,0,0], peak], color: '#1b201d', lw: 3 });
      if (ui.show.inner && s.net) {
        const ip = [0, s.NH, 0], ic = [[-s.FL/2,s.B,s.FW/2],[s.FL/2,s.B,s.FW/2],[s.FL/2,s.B,-s.FW/2],[-s.FL/2,s.B,-s.FW/2]];
        for (let i = 0; i < 4; i++) addPoly([ic[i], ic[(i+1)%4], ip], '#3f6d5c', 0.34, '#245241', 0.9);
      }
    } else {
      const rF = [-L/2, H, 0], rB = [L/2, H, 0];
      const eL = [[-L/2,G,-W/2],[L/2,G,-W/2]], eR = [[-L/2,G,W/2],[L/2,G,W/2]];
      addPoly([eL[0], eL[1], rB, rF], baseTone, 0.88, '#2b352f', 1.2);
      addPoly([eR[0], rF, rB, eR[1]], baseTone, 0.82, '#2b352f', 1.2);
      if (s.model === 'a') {
        const vF = [-L/2 - s.V, G, 0], vB = [L/2 + (s.asym ? s.Vrear : s.V), G, 0];
        addPoly([eL[0], vF, rF], baseTone, 0.75, '#2b352f', 1.1);
        if (ui.doorOpen < 0.7) addPoly([vF, eR[0], rF], baseTone, 0.78 - ui.doorOpen * 0.4, '#2b352f', 1.1);
        addPoly([eL[1], rB, vB], baseTone, 0.78, '#2b352f', 1.1);
        addPoly([vB, rB, eR[1]], baseTone, 0.78, '#2b352f', 1.1);
      }
      lines.push({ pts: [[-L/2,0,0], rF], color: '#1b201d', lw: 2.8 });
      lines.push({ pts: [[L/2,0,0], rB], color: '#1b201d', lw: 2.8 });
      if (ui.show.inner && s.net) {
        const irF = [-s.FL/2, s.NH, 0], irB = [s.FL/2, s.NH, 0];
        addPoly([[-s.FL/2,s.B,-s.FW/2],[s.FL/2,s.B,-s.FW/2],irB,irF], '#3f6d5c', 0.34, '#245241', 0.8);
        addPoly([[-s.FL/2,s.B,s.FW/2],irF,irB,[s.FL/2,s.B,s.FW/2]], '#3f6d5c', 0.34, '#245241', 0.8);
      }
    }
    if (ui.show.guys) {
      [[-L/2-40,0,-W/2-35],[L/2+40,0,-W/2-35],[-L/2-40,0,W/2+35],[L/2+40,0,W/2+35]].forEach(to => {
        const from = [clamp(to[0],-L/2,L/2), G, clamp(to[2],-W/2,W/2)];
        lines.push({ pts: [from, to], color: '#e85a20', lw: 1.1, dash: [4,3] });
      });
    }
  }

  faces.sort((a, b) => a.z - b.z);
  for (const f of faces) {
    if (f.circle) {
      ctx.beginPath(); ctx.arc(f.circle[0], f.circle[1], f.r, 0, Math.PI * 2);
      ctx.fillStyle = f.fill; ctx.globalAlpha = f.alpha; ctx.fill(); ctx.globalAlpha = 1;
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(f.pp[0][0], f.pp[0][1]);
    for (let i = 1; i < f.pp.length; i++) ctx.lineTo(f.pp[i][0], f.pp[i][1]);
    ctx.closePath();
    ctx.globalAlpha = f.alpha; ctx.fillStyle = f.fill; ctx.fill();
    ctx.globalAlpha = 1;
    if (f.stroke) { ctx.strokeStyle = f.stroke; ctx.lineWidth = f.lw; ctx.stroke(); }
  }
  for (const l of lines) {
    ctx.beginPath();
    const p0 = proj(l.pts[0]); ctx.moveTo(p0[0], p0[1]);
    for (let i = 1; i < l.pts.length; i++) { const pi = proj(l.pts[i]); ctx.lineTo(pi[0], pi[1]); }
    ctx.strokeStyle = l.color; ctx.lineWidth = l.lw; ctx.setLineDash(l.dash || []); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (ui.show.dims && s.model === 'pt' && ptGeo) {
    const a = proj([0, 0, -ptGeo.P0.bw - 12]), b = proj([ptGeo.P0.L, 0, -ptGeo.P0.bw - 12]);
    ctx.font = '700 11px sans-serif'; ctx.fillStyle = ui.dark ? '#dce6df' : '#1f2b24';
    ctx.fillText(`L ${fmt(ptGeo.P0.L,0)} cm`, (a[0]+b[0])/2 - 22, (a[1]+b[1])/2 + 12);
    const ptTop = proj(ptGeo.O.A);
    ctx.fillText(`H ${fmt(ptGeo.O.A[1],0)} cm`, ptTop[0] + 6, ptTop[1] - 4);
  }
  drawAxes(cy, sy, cp, sp);
  window.vtx?.draw(ctx, proj);
}

function drawAxes(cy, sy, cp, sp) {
  const el = $('axes'); if (!el) return;
  const ax = [[1,0,0,'#c02a24','X'],[0,1,0,'#1d7460','Y'],[0,0,1,'#1565c0','Z']];
  el.innerHTML = ax.map(([x,y,z,col,lbl]) => {
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy, y2 = y * cp - z1 * sp;
    const ex = 34 + x1 * 22, ey = 34 - y2 * 22;
    return `<line x1="34" y1="34" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="2"/><text x="${ex + (x1>=0?3:-9)}" y="${ey + 4}" font-size="9" font-weight="700" fill="${col}">${lbl}</text>`;
  }).join('');
}

