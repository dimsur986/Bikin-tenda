/* ----- 7. COMPLETE PATTERN GENERATION FOR ALL 4 MODELS ----- */
function splitIfTwisted(ids, pts, label, mat, isDoor, maxTwist = 0.5) {
  if (ids.length === 4 && panelTwist(pts) > maxTwist) {
    const d02 = v3.dist(pts[0], pts[2]), d13 = v3.dist(pts[1], pts[3]);
    if (d02 <= d13) {
      return [
        { n: `${label} (A)`, ids: [ids[0], ids[1], ids[2]], pts: [pts[0], pts[1], pts[2]], mat, isDoor, splitFrom: label },
        { n: `${label} (B)`, ids: [ids[0], ids[2], ids[3]], pts: [pts[0], pts[2], pts[3]], mat, isDoor, splitFrom: label }
      ];
    }
    return [
      { n: `${label} (A)`, ids: [ids[0], ids[1], ids[3]], pts: [pts[0], pts[1], pts[3]], mat, isDoor, splitFrom: label },
      { n: `${label} (B)`, ids: [ids[1], ids[2], ids[3]], pts: [pts[1], pts[2], pts[3]], mat, isDoor, splitFrom: label }
    ];
  }
  return [{ n: label, ids, pts, mat, isDoor, splitFrom: null }];
}

/* V6.4: distorsi sisi lurus (tali busur) antara panel 3D dan 2D, satuan cm */
function panelDistortion(P, Q) {
  const n = P.length, N = [0, 0, 0], c = [0, 0, 0];
  let a2 = 0, max = 0, sum = 0, k = 0, dev = 0;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], q = Q[i], r = Q[(i + 1) % n];
    for (let d = 0; d < 3; d++) {
      const x = (d + 1) % 3, y = (d + 2) % 3;
      N[d] += (a[x] - b[x]) * (a[y] + b[y]) / 2; c[d] += a[d] / n;
    }
    a2 += (q[0] * r[1] - r[0] * q[1]) / 2;
    for (let j = i + 1; j < n; j++) {
      const d3 = Math.hypot(...a.map((v, d) => v - P[j][d]));
      if (d3 < 1e-9) continue;
      const e = Math.abs(Math.hypot(q[0] - Q[j][0], q[1] - Q[j][1]) - d3) / d3 * 100;
      max = Math.max(max, e); sum += e; k++;
    }
  }
  const A = Math.hypot(...N);
  if (A > 1e-9) for (const p of P) dev = Math.max(dev, Math.abs(p.reduce((t, v, d) => t + (v - c[d]) * N[d] / A, 0)));
  return { area3D: A, area2D: Math.abs(a2), areaPct: A > 1e-9 ? Math.abs(Math.abs(a2) - A) / A * 100 : 0, max, avg: k ? sum / k : 0, dev };
}

function showDistortion() {
  let el = document.getElementById('distDlg');
  if (!el) {
    el = document.createElement('dialog'); el.id = 'distDlg';
    el.style.cssText = 'width:min(96vw,720px);max-height:85dvh;padding:12px';
    el.innerHTML = '<h3>Analisis distorsi</h3><p>Batas kuning % <input id="dW" type="number" value="0.5" step="0.1" style="width:70px"> Batas merah % <input id="dR" type="number" value="2" step="0.1" style="width:70px"></p><div id="dT" style="overflow:auto"></div><p>Hanya sisi lurus antartitik; kelengkungan dan regangan kain tidak dihitung. Uji prototipe tetap diperlukan.</p><form method="dialog"><button style="min-height:44px">Tutup</button></form>';
    document.body.appendChild(el);
    el.addEventListener('input', showDistortion);
  }
  const w = +el.querySelector('#dW').value, r = +el.querySelector('#dR').value;
  el.querySelector('#dT').innerHTML = '<table style="width:100%;text-align:right"><tr><th>Panel</th><th>3D m²</th><th>2D m²</th><th>Luas %</th><th>Maks %</th><th>Rata %</th><th>Keluar bidang cm</th><th>Status</th></tr>' +
    D.parts.map(p => {
      const d = p.dist, id = String(p.id).replace(/[<&]/g, '');
      if (!d) return `<tr><td>${id}</td><td colspan="7">Tidak dihitung (panel pecahan atau tidak valid)</td></tr>`;
      const m = Math.max(d.max, d.areaPct), st = m > r ? ['#dc2626', '✖ Pecah panel / ubah bentuk'] : m > w ? ['#b45309', '▲ Periksa'] : ['#0f766e', '● Rendah'];
      return `<tr><td>${id}</td><td>${(d.area3D / 1e4).toFixed(3)}</td><td>${(d.area2D / 1e4).toFixed(3)}</td><td>${d.areaPct.toFixed(2)}</td><td>${d.max.toFixed(2)}</td><td>${d.avg.toFixed(2)}</td><td>${d.dev.toFixed(2)}</td><td style="color:${st[0]}">${st[1]}</td></tr>`;
    }).join('') + '</table>';
  if (!el.open) el.showModal();
}

function generatePatterns(s, ptGeo) {
  const parts = [];
  const push = meta => {
    const p = buildCurvedPanel(meta, s);
    if (meta.ids && !p.invalidCoords) p.p3 = meta.pts3D;
    if (!p.invalidCoords) p.dist = panelDistortion(meta.pts3D, meta.pts2D || flatten3DPolygon(meta.pts3D));
    parts.push(p);
  };
  const hemCM = s.hem;
  const seamCM = s.sa;
  const zipCM = s.zip;
  const tubCM = SEAM_TYPES.tub.cm;

  if (s.model === 'pt') {
    const G = ptGeo;
    const flyTris = G.outer.flatMap(q => splitIfTwisted(q.ids, q.pts, q.n, 'fly', q.isDoor));

    // Deterministic edge -> role map across planar fly panels
    const flyOwners = new Map();
    flyTris.forEach((tri, tIdx) => {
      tri.ids.forEach((ka, i) => {
        const kb = tri.ids[(i + 1) % tri.ids.length];
        const key = [ka, kb].sort().join('-');
        if (!flyOwners.has(key)) flyOwners.set(key, []);
        flyOwners.get(key).push(tIdx);
      });
    });

    flyTris.forEach((tri, tIdx) => {
      const id = `F0${tIdx + 1}`;
      const edgeCurves = [], edgeTypes = [], edgeCM = [], seams = [];
      for (let i = 0; i < tri.ids.length; i++) {
        const j = (i + 1) % tri.ids.length;
        const ka = tri.ids[i], kb = tri.ids[j];
        const c3 = ptEdgeCurve3D(ka, kb, tri.pts[i], tri.pts[j], G.cfg);
        edgeCurves.push(c3);
        const isHem = PT_HEM_IDS.includes(ka) && PT_HEM_IDS.includes(kb);
        const isZip = (ka === 'A' && kb === 'V') || (ka === 'V' && kb === 'A');
        const key = [ka, kb].sort().join('-');
        const owners = flyOwners.get(key) || [];
        const role = owners[0] === tIdx ? 'A' : 'B';
        const orient = ka <= kb ? 1 : -1;

        if (isZip) {
          edgeTypes.push('zip'); edgeCM.push(zipCM);
          seams.push({ seamGroupId: 'fly:' + key, role, func: 'zip', paired: true, orient });
        } else if (isHem) {
          edgeTypes.push('hem2'); edgeCM.push(hemCM);
          seams.push({ seamGroupId: 'hem:' + key, role: 'A', func: 'hem', paired: false, orient });
        } else {
          edgeTypes.push(s.seamProfile || 'flat'); edgeCM.push(seamCM);
          seams.push({ seamGroupId: 'fly:' + key, role, func: 'seam', paired: true, orient });
        }
      }
      push({ id, name: `Fly • ${tri.n}`, mat: 'fly', qty: 1, ids: tri.ids, pts3D: tri.pts, edgeCurves, edgeTypes, edgeCM, seams });
    });

    // Split INNER defs FIRST into planar triangles so mesh (N) and bathtub (B) match 100% cleanly at y = tubH!
    const innerTris = G.inner.flatMap(q => splitIfTwisted(q.ids, q.pts, q.n, 'net', false));
    const meshPolys = innerTris.map(q => ({ ...q, ...cutPolyByY(q.ids, q.pts, G.tubH, true) })).filter(q => q.pts.length >= 3);
    const tubWalls  = innerTris.map(q => ({ ...q, ...cutPolyByY(q.ids, q.pts, G.tubH, false) })).filter(q => q.pts.length >= 3);

    const meshOwners = new Map();
    meshPolys.forEach((mp, idx) => {
      mp.ids.forEach((ka, i) => {
        const kb = mp.ids[(i + 1) % mp.ids.length];
        const key = [ka, kb].sort().join('-');
        if (!meshOwners.has(key)) meshOwners.set(key, []);
        meshOwners.get(key).push(idx);
      });
    });
    const tubOwners = new Map();
    tubWalls.forEach((tw, idx) => {
      tw.ids.forEach((ka, i) => {
        const kb = tw.ids[(i + 1) % tw.ids.length];
        const key = [ka, kb].sort().join('-');
        if (!tubOwners.has(key)) tubOwners.set(key, []);
        tubOwners.get(key).push(idx);
      });
    });
    const floorEdgeKeys = new Set();
    G.floorIds.forEach((ka, i) => {
      const kb = G.floorIds[(i + 1) % G.floorIds.length];
      floorEdgeKeys.add([ka, kb].sort().join('-'));
    });

    meshPolys.forEach((q, idx) => {
      const id = `N0${idx + 1}`;
      const edgeTypes = [], edgeCM = [], seams = [];
      for (let i = 0; i < q.ids.length; i++) {
        const j = (i + 1) % q.ids.length;
        const ka = q.ids[i], kb = q.ids[j];
        const key = [ka, kb].sort().join('-');
        const isTubJoin = Math.abs(q.pts[i][1] - G.tubH) < 0.08 && Math.abs(q.pts[j][1] - G.tubH) < 0.08;
        const orient = ka <= kb ? 1 : -1;
        edgeTypes.push('mesh'); edgeCM.push(SEAM_TYPES.mesh.cm);
        if (isTubJoin) {
          seams.push({ seamGroupId: 'tbnet:' + key, role: 'A', func: 'seam', paired: true, orient });
        } else {
          const owners = meshOwners.get(key) || [];
          const role = owners[0] === idx ? 'A' : 'B';
          seams.push({ seamGroupId: 'net:' + key, role, func: 'seam', paired: true, orient });
        }
      }
      push({ id, name: `Mesh • ${q.n}`, mat: 'net', qty: 1, ids: q.ids, pts3D: q.pts, edgeTypes, edgeCM, seams });
    });

    tubWalls.forEach((q, idx) => {
      const id = `B0${idx + 1}`;
      const edgeTypes = [], edgeCM = [], seams = [];
      for (let i = 0; i < q.ids.length; i++) {
        const j = (i + 1) % q.ids.length;
        const ka = q.ids[i], kb = q.ids[j];
        const key = [ka, kb].sort().join('-');
        const isFloorJoin = floorEdgeKeys.has(key);
        const isNetJoin = Math.abs(q.pts[i][1] - G.tubH) < 0.08 && Math.abs(q.pts[j][1] - G.tubH) < 0.08;
        const orient = ka <= kb ? 1 : -1;
        edgeTypes.push('tub'); edgeCM.push(tubCM);
        if (isNetJoin) {
          seams.push({ seamGroupId: 'tbnet:' + key, role: 'B', func: 'seam', paired: true, orient });
        } else if (isFloorJoin) {
          seams.push({ seamGroupId: 'flwall:' + key, role: 'B', func: 'seam', paired: true, orient });
        } else {
          const owners = tubOwners.get(key) || [];
          const role = owners[0] === idx ? 'A' : 'B';
          seams.push({ seamGroupId: 'tub:' + key, role, func: 'seam', paired: true, orient });
        }
      }
      push({ id, name: `Bathtub • ${q.n}`, mat: 'floor', qty: 1, ids: q.ids, pts3D: q.pts, edgeTypes, edgeCM, seams });
    });

    // Flat floor panel L01 — exact XZ polygon matching bathtub bottoms
    const fl2D = G.floorPts.map(p => [p[0], -p[2]]);
    const flSeams = G.floorIds.map((ka, i) => {
      const kb = G.floorIds[(i + 1) % G.floorIds.length];
      const key = [ka, kb].sort().join('-');
      return { seamGroupId: 'flwall:' + key, role: 'A', func: 'seam', paired: true, orient: ka <= kb ? 1 : -1 };
    });
    push({
      id: 'L01', name: 'Lantai Bathtub Utama', mat: 'floor', qty: 1,
      ids: G.floorIds, pts2D: fl2D, pts3D: G.floorPts,
      edgeTypes: G.floorIds.map(() => 'tub'),
      edgeCM: G.floorIds.map(() => tubCM),
      seams: flSeams,
      info: 'Disesuaikan penuh terhadap dasar 5 dinding bathtub.'
    });

    // Reinforcements
    const ps = s.patch;
    push({
      id: 'P10', name: 'Penguat Tie-out & Puncak', mat: 'rein', qty: 8,
      pts2D: [[0,0],[ps,0],[ps,ps],[0,ps]], pts3D: [[0,0,0],[ps,0,0],[ps,ps,0],[0,ps,0]],
      edgeTypes: ['raw','raw','raw','raw'], edgeCM: [0,0,0,0],
      seams: [0,1,2,3].map(i => ({ seamGroupId:`rein:P10:${i}`, role:'A', func:'rein', paired:false }))
    });

    // Ventilation V01 & V02 — FIXED 4th vertex [0, h] (was corrupted [0,0,h] in V5.0!)
    if (s.vent) {
      const vw1 = s.ventW + 8, vh1 = s.ventH + 4;
      push({
        id: 'V01', name: 'Ventilasi Tudung (Fly)', mat: 'fly', qty: 1,
        pts2D: [[0,0],[vw1,0],[vw1,vh1],[0,vh1]],
        pts3D: [[0,0,0],[vw1,0,0],[vw1,0,vh1],[0,0,vh1]],
        edgeTypes: ['hem1','hem1','hem1','hem1'], edgeCM: [1.5,1.5,1.5,1.5],
        seams: [0,1,2,3].map(i => ({ seamGroupId:`vent:V01:${i}`, role:'A', func:'hem', paired:false })),
        info: 'Tudung penutup lubang ventilasi di puncak.'
      });
      const vw2 = s.ventW + 2, vh2 = s.ventH + 2;
      push({
        id: 'V02', name: 'Ventilasi Jaring (Mesh)', mat: 'net', qty: 1,
        pts2D: [[0,0],[vw2,0],[vw2,vh2],[0,vh2]],
        pts3D: [[0,0,0],[vw2,0,0],[vw2,0,vh2],[0,0,vh2]],
        edgeTypes: ['mesh','mesh','mesh','mesh'], edgeCM: [1,1,1,1],
        seams: [0,1,2,3].map(i => ({ seamGroupId:`vent:V02:${i}`, role:'A', func:'hem', paired:false })),
        info: 'Jaring ventilasi anti-serangga.'
      });
    }
  } else {
    // A-Frame / Pyramid / Tarp parametric models
    const h = s.H - s.G, W = s.W, u = W / 2, L = s.L;
    const ridgeCat = catenarySag1D(L, s.ridge);
    const eaveCat = catenarySag1D(L, s.skirt);
    const ridgeSag = ridgeCat.arc > L ? s.ridge : 0;
    const eaveSag = eaveCat.arc > L ? s.skirt : 0;

    if (s.model === 'a' || s.model === 't') {
      const r = hyp(h, u);
      const copySeams = {
        0: { 0: { seamGroupId:'af:front:L', role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a' },
             1: { seamGroupId:'hem:eave:L', role:'A', func:'hem', paired:false },
             2: { seamGroupId:'af:back:L',  role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a' },
             3: { seamGroupId:'af:ridge',   role:'A', func:'seam', paired:true } },
        1: { 0: { seamGroupId:'af:front:R', role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a' },
             1: { seamGroupId:'hem:eave:R', role:'A', func:'hem', paired:false },
             2: { seamGroupId:'af:back:R',  role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a' },
             3: { seamGroupId:'af:ridge',   role:'B', func:'seam', paired:true } }
      };
      push({
        id: 'P01', name: 'Atap Flysheet (Kiri & Kanan)', mat: 'fly', qty: 2,
        pts2D: [[0,0],[r,0],[r,L],[0,L]],
        pts3D: [[0,0,0],[r,0,0],[r,0,L],[0,0,L]],
        edgeCurves: [
          { depth: 0, kind: null, arc3D: r },
          { depth: eaveSag, kind: 'hem', arc3D: eaveCat.arc },
          { depth: 0, kind: null, arc3D: r },
          { depth: ridgeSag, kind: 'ridge', arc3D: ridgeCat.arc }
        ],
        edgeTypes: [s.model==='a'?s.seamProfile:'hem2', 'hem2', s.model==='a'?s.seamProfile:'hem2', s.seamProfile],
        edgeCM: [s.model==='a'?seamCM:hemCM, hemCM, s.model==='a'?seamCM:hemCM, seamCM],
        seams: [
          { seamGroupId:'af:front:L', role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a', orient: 1 },
          { seamGroupId:'hem:eave',   role:'A', func:'hem', paired:false, orient: 1 },
          { seamGroupId:'af:back:L',  role:'A', func: s.model==='a'?'seam':'hem', paired: s.model==='a', orient: 1 },
          { seamGroupId:'af:ridge',   role:'A', func:'seam', paired:true, orient: 1 }
        ],
        copySeams,
        info: 'Sisi panjang #4 adalah punggung (ridge), sisi #2 adalah kelim bawah (eave).'
      });
      if (s.model === 'a') {
        const ends = [[s.V, 'P02', 'Pintu depan', true], [s.asym ? s.Vrear : s.V, 'P03', 'Teras belakang', s.backDoor]];
        ends.forEach(([V, id, name, isZip]) => {
          const b = hyp(u, V), x = u * u / b, y = Math.sqrt(Math.max(0, r * r - x * x));
          const zipLen = hyp(h, V);
          const groupPrefix = id === 'P02' ? 'af:front' : 'af:back';
          [0, 1].forEach(j => {
            const sfx = j ? 'b' : 'a';
            const side = j ? 'R' : 'L';
            const pts2 = j ? [[b,0],[0,0],[b-x,y]] : [[0,0],[b,0],[x,y]];
            // For j=0 (a): E0=b (hem), E1=zipLen (zip/center), E2=r (roof seam)
            // For j=1 (b): E0=b (hem), E1=zipLen (zip/center), E2=r (roof seam) — verified exact lengths!
            push({
              id: id + sfx, name: `${name} ${sfx.toUpperCase()} (${j?'KANAN':'KIRI'})`, mat: 'fly', qty: 1,
              pts2D: pts2, pts3D: pts2.map(([a,c]) => [a,0,c]),
              edgeTypes: ['hem2', isZip ? 'zip' : s.seamProfile, s.seamProfile],
              edgeCM: [hemCM, isZip ? zipCM : seamCM, seamCM],
              seams: [
                { seamGroupId: `hem:${id}${sfx}`, role:'A', func:'hem', paired:false, orient:1 },
                { seamGroupId: `af:zip_${id}`, role: j?'B':'A', func: isZip?'zip':'seam', paired:true, orient:1 },
                { seamGroupId: `${groupPrefix}:${side}`, role:'B', func:'seam', paired:true, orient:1 }
              ],
              info: `Sisi tegak ${fmt(zipLen, 1)} cm disambung ke pasangan ${id}${j?'A':'B'}; sisi miring ${fmt(r, 1)} cm ke atap P01.`
            });
          });
        });
      }
    } else if (s.model === 'p') {
      // Pyramid: exact 3D hip = hypot(L/2, W/2, h); rev=true swaps edge 1 & 2 correctly!
      const faces = [
        ['P01', 'Sisi samping', L / 2, W / 2, 2, false],
        ['P02', 'Pintu depan',  W / 2, L / 2, 1, true],
        ['P03', 'Belakang',     W / 2, L / 2, 1, s.backDoor]
      ];
      faces.forEach(([id, nm, bw, a, q, isZip]) => {
        const slope = hyp(h, a);
        [false, true].forEach(rev => {
          const sfx = rev ? 'b' : 'a';
          const pts2 = rev ? [[bw,0],[0,0],[bw,slope]] : [[0,0],[bw,0],[bw,slope]];
          // Edge ordering check:
          // rev=false: E0=bw(hem), E1=slope(center/zip), E2=hip(corner)
          // rev=true : E0=bw(hem), E1=hip(corner), E2=slope(center/zip)
          const centerEdge = isZip ? 'zip' : s.seamProfile;
          const centerCM = isZip ? zipCM : seamCM;
          const edgeTypes = rev ? ['hem2', s.seamProfile, centerEdge] : ['hem2', centerEdge, s.seamProfile];
          const edgeCM = rev ? [hemCM, seamCM, centerCM] : [hemCM, centerCM, seamCM];

          let copySeams = null;
          let seams;
          if (id === 'P01') {
            // 2 side faces (copy 0 = left side, copy 1 = right side)
            // P01a[0] center joins P01b[0]; P01a[0] hip joins P02a; P01b[0] hip joins P03a
            // P01a[1] center joins P01b[1]; P01a[1] hip joins P03b; P01b[1] hip joins P02b
            copySeams = rev ? {
              0: { 1: { seamGroupId:'pyr:hip_P03a', role:'A', func:'seam', paired:true },
                   2: { seamGroupId:'pyr:ctr_P01_0', role:'B', func:'seam', paired:true } },
              1: { 1: { seamGroupId:'pyr:hip_P02b', role:'A', func:'seam', paired:true },
                   2: { seamGroupId:'pyr:ctr_P01_1', role:'B', func:'seam', paired:true } }
            } : {
              0: { 1: { seamGroupId:'pyr:ctr_P01_0', role:'A', func:'seam', paired:true },
                   2: { seamGroupId:'pyr:hip_P02a',  role:'A', func:'seam', paired:true } },
              1: { 1: { seamGroupId:'pyr:ctr_P01_1', role:'A', func:'seam', paired:true },
                   2: { seamGroupId:'pyr:hip_P03b',  role:'A', func:'seam', paired:true } }
            };
            seams = rev ? [
              { seamGroupId:'hem:P01b', role:'A', func:'hem', paired:false },
              { seamGroupId:'pyr:hip_P03a', role:'A', func:'seam', paired:true },
              { seamGroupId:'pyr:ctr_P01_0', role:'B', func:'seam', paired:true }
            ] : [
              { seamGroupId:'hem:P01a', role:'A', func:'hem', paired:false },
              { seamGroupId:'pyr:ctr_P01_0', role:'A', func:'seam', paired:true },
              { seamGroupId:'pyr:hip_P02a', role:'A', func:'seam', paired:true }
            ];
          } else {
            const hipLeft = id === 'P02' ? 'pyr:hip_P02a' : 'pyr:hip_P03a';
            const hipRight = id === 'P02' ? 'pyr:hip_P02b' : 'pyr:hip_P03b';
            const ctrKey = `pyr:ctr_${id}`;
            seams = rev ? [
              { seamGroupId:`hem:${id}b`, role:'A', func:'hem', paired:false },
              { seamGroupId: hipRight, role:'B', func:'seam', paired:true },
              { seamGroupId: ctrKey, role:'B', func: isZip?'zip':'seam', paired:true }
            ] : [
              { seamGroupId:`hem:${id}a`, role:'A', func:'hem', paired:false },
              { seamGroupId: ctrKey, role:'A', func: isZip?'zip':'seam', paired:true },
              { seamGroupId: hipLeft, role:'B', func:'seam', paired:true }
            ];
          }
          push({
            id: id + sfx, name: `${nm} ${sfx.toUpperCase()}`, mat: 'fly', qty: q,
            pts2D: pts2, pts3D: pts2.map(([x,y]) => [x,0,y]),
            edgeTypes, edgeCM, seams, copySeams
          });
        });
      });
    }

    // Floor, Bathtub & Inner Mesh
    if (s.floor) {
      const q = s.model === 'p' ? s.n : 1;
      const w = (s.model === 'p' && s.n === 2) ? (s.FW - 8) / 2 : s.FW;
      const B = s.B, FL = s.FL;
      if (s.fold && B > 0) {
        const fw = w + 2 * B, fl = FL + 2 * B;
        const virtualSeams = [];
        if (s.net) {
          for (let ti = 0; ti < q; ti++) {
            virtualSeams.push(
              { seamGroupId:`t${ti}:net:top_front`, role:'A', func:'seam', s0:0, s1:w, stitch2D:w, parentLen:w, label:`Batas lipat depan` },
              { seamGroupId:`t${ti}:net:top_right`, role:'A', func:'seam', s0:0, s1:FL, stitch2D:FL, parentLen:FL, label:`Batas lipat kanan` },
              { seamGroupId:`t${ti}:net:top_back`,  role:'A', func:'seam', s0:0, s1:w, stitch2D:w, parentLen:w, label:`Batas lipat belakang` },
              { seamGroupId:`t${ti}:net:top_left`,  role:'A', func:'seam', s0:0, s1:FL, stitch2D:FL, parentLen:FL, label:`Batas lipat kiri` }
            );
          }
        }
        push({
          id: 'P04', name: 'Dasar Lantai (Lipat Bathtub)', mat: 'floor', qty: q,
          pts2D: [[0,0],[fw,0],[fw,fl],[0,fl]], pts3D: [[0,0,0],[fw,0,0],[fw,0,fl],[0,0,fl]],
          edgeTypes: ['hem1','hem1','hem1','hem1'], edgeCM: [1.5,1.5,1.5,1.5],
          seams: [0,1,2,3].map(i => ({ seamGroupId:`fold:P04:${i}`, role:'A', func:'fold', paired:false })),
          folds2D: [[[B,0],[B,fl]],[[fw-B,0],[fw-B,fl]],[[0,B],[fw,B]],[[0,fl-B],[fw,fl-B]]],
          virtualSeams,
          info: 'Garis biru = garis lipat sudut bak. Jahit 4 sudut kupnat setinggi ' + fmt(B, 1) + ' cm.'
        });
      } else {
        push({
          id: 'P04', name: 'Dasar Lantai', mat: 'floor', qty: q,
          pts2D: [[0,0],[w,0],[w,FL],[0,FL]], pts3D: [[0,0,0],[w,0,0],[w,0,FL],[0,0,FL]],
          edgeTypes: ['tub','tub','tub','tub'], edgeCM: [tubCM,tubCM,tubCM,tubCM],
          seams: [
            { seamGroupId:'t0:tub:front', role:'A', func:'seam', paired: B > 0 },
            { seamGroupId:'t0:tub:right', role:'A', func:'seam', paired: B > 0 },
            { seamGroupId:'t0:tub:back',  role:'A', func:'seam', paired: B > 0 },
            { seamGroupId:'t0:tub:left',  role:'A', func:'seam', paired: B > 0 }
          ],
          copySeams: q === 2 ? {
            0: { 0:{seamGroupId:'t0:tub:front',role:'A',func:'seam',paired:B>0}, 1:{seamGroupId:'t0:tub:right',role:'A',func:'seam',paired:B>0}, 2:{seamGroupId:'t0:tub:back',role:'A',func:'seam',paired:B>0}, 3:{seamGroupId:'t0:tub:left',role:'A',func:'seam',paired:B>0} },
            1: { 0:{seamGroupId:'t1:tub:front',role:'A',func:'seam',paired:B>0}, 1:{seamGroupId:'t1:tub:right',role:'A',func:'seam',paired:B>0}, 2:{seamGroupId:'t1:tub:back',role:'A',func:'seam',paired:B>0}, 3:{seamGroupId:'t1:tub:left',role:'A',func:'seam',paired:B>0} }
          } : null
        });
        if (B > 0) {
          push({
            id: 'P05', name: 'Dinding Bak Panjang', mat: 'floor', qty: 2 * q,
            pts2D: [[0,0],[B,0],[B,FL],[0,FL]], pts3D: [[0,0,0],[B,0,0],[B,0,FL],[0,0,FL]],
            edgeTypes: ['tub','tub','tub', s.net ? 'mesh' : 'hem1'],
            edgeCM: [tubCM, tubCM, tubCM, s.net ? SEAM_TYPES.mesh.cm : 1.5],
            seams: [
              { seamGroupId:'t0:tub:c_fr', role:'A', func:'seam', paired:true },
              { seamGroupId:'t0:tub:right', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:tub:c_br', role:'A', func:'seam', paired:true },
              { seamGroupId:'t0:net:top_right', role:'A', func: s.net?'seam':'hem', paired:s.net }
            ],
            copySeams: Object.fromEntries(Array.from({ length: 2 * q }, (_, c) => {
              const ti = Math.floor(c / 2), side = c % 2 === 0 ? 'right' : 'left';
              const cF = side === 'right' ? 'c_fr' : 'c_fl', cB = side === 'right' ? 'c_br' : 'c_bl';
              return [c, {
                0: { seamGroupId:`t${ti}:tub:${cF}`, role:'A', func:'seam', paired:true },
                1: { seamGroupId:`t${ti}:tub:${side}`, role:'B', func:'seam', paired:true },
                2: { seamGroupId:`t${ti}:tub:${cB}`, role:'A', func:'seam', paired:true },
                3: { seamGroupId:`t${ti}:net:top_${side}`, role:'A', func: s.net?'seam':'hem', paired:s.net }
              }];
            }))
          });
          push({
            id: 'P06', name: 'Dinding Bak Pendek', mat: 'floor', qty: 2 * q,
            pts2D: [[0,0],[B,0],[B,w],[0,w]], pts3D: [[0,0,0],[B,0,0],[B,0,w],[0,0,w]],
            edgeTypes: ['tub','tub','tub', s.net ? 'mesh' : 'hem1'],
            edgeCM: [tubCM, tubCM, tubCM, s.net ? SEAM_TYPES.mesh.cm : 1.5],
            seams: [
              { seamGroupId:'t0:tub:c_fr', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:tub:front', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:tub:c_fl', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:net:top_front', role:'A', func: s.net?'seam':'hem', paired:s.net }
            ],
            copySeams: Object.fromEntries(Array.from({ length: 2 * q }, (_, c) => {
              const ti = Math.floor(c / 2), end = c % 2 === 0 ? 'front' : 'back';
              const cR = end === 'front' ? 'c_fr' : 'c_br', cL = end === 'front' ? 'c_fl' : 'c_bl';
              return [c, {
                0: { seamGroupId:`t${ti}:tub:${cR}`, role:'B', func:'seam', paired:true },
                1: { seamGroupId:`t${ti}:tub:${end}`, role:'B', func:'seam', paired:true },
                2: { seamGroupId:`t${ti}:tub:${cL}`, role:'B', func:'seam', paired:true },
                3: { seamGroupId:`t${ti}:net:top_${end}`, role:'A', func: s.net?'seam':'hem', paired:s.net }
              }];
            }))
          });
        }
      }

      if (s.net) {
        const nh = s.NH - B;
        if (s.model === 'a') {
          const nr = hyp(w / 2, nh);
          push({
            id: 'P07', name: 'Atap Inner (Mesh)', mat: 'net', qty: 2,
            pts2D: [[0,0],[nr,0],[nr,FL],[0,FL]], pts3D: [[0,0,0],[nr,0,0],[nr,0,FL],[0,0,FL]],
            edgeTypes: ['mesh','mesh','mesh','mesh'], edgeCM: [1,1,1,1],
            seams: [
              { seamGroupId:'t0:in:end_fr', role:'A', func:'seam', paired:true },
              { seamGroupId:'t0:net:top_right', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:in:end_br', role:'A', func:'seam', paired:true },
              { seamGroupId:'t0:in:ridge', role:'A', func:'seam', paired:true }
            ],
            copySeams: {
              0: { 0:{seamGroupId:'t0:in:end_fr',role:'A',func:'seam',paired:true}, 1:{seamGroupId:'t0:net:top_right',role:'B',func:'seam',paired:true}, 2:{seamGroupId:'t0:in:end_br',role:'A',func:'seam',paired:true}, 3:{seamGroupId:'t0:in:ridge',role:'A',func:'seam',paired:true} },
              1: { 0:{seamGroupId:'t0:in:end_fl',role:'A',func:'seam',paired:true}, 1:{seamGroupId:'t0:net:top_left',role:'B',func:'seam',paired:true},  2:{seamGroupId:'t0:in:end_bl',role:'A',func:'seam',paired:true}, 3:{seamGroupId:'t0:in:ridge',role:'B',func:'seam',paired:true} }
            }
          });
          // FIXED edge assignments on P08a/b and P09a/b!
          // In [[0,0],[w/2,0],[0,nh]]: E0 = w/2 (bottom), E1 = nr (hypotenuse!), E2 = nh (vertical zip!)
          // In [[w/2,0],[0,0],[w/2,nh]]: E0 = w/2 (bottom), E1 = nr (hypotenuse!), E2 = nh (vertical zip!)
          [['P08', 'Pintu inner', 'front', true], ['P09', 'Ujung blk inner', 'back', false]].forEach(([id, nm, endKey, isZip]) => {
            [0, 1].forEach(j => {
              const sfx = j ? 'b' : 'a';
              const sideKey = j ? 'l' : 'r';
              const pts2 = j ? [[w/2,0],[0,0],[w/2,nh]] : [[0,0],[w/2,0],[0,nh]];
              push({
                id: id + sfx, name: `${nm} ${sfx.toUpperCase()}`, mat: 'net', qty: 1,
                pts2D: pts2, pts3D: pts2.map(([a,c]) => [a,0,c]),
                edgeTypes: ['mesh', 'mesh', isZip ? 'zip' : 'mesh'],
                edgeCM: [1, 1, isZip ? zipCM : 1],
                seams: [
                  { seamGroupId:`t0:net:top_${endKey}`, role:'B', func:'seam', paired:true, s0: j ? w/2 : 0, s1: j ? w : w/2, parentLen: w },
                  { seamGroupId:`t0:in:end_${endKey==='front'?'f':'b'}${sideKey}`, role:'B', func:'seam', paired:true },
                  { seamGroupId:`t0:in:mid_${endKey}`, role: j?'B':'A', func: isZip?'zip':'seam', paired:true }
                ]
              });
            });
          });
        } else if (s.model === 'p') {
          // FIXED slW = hyp(w/2, nh)! (was buggy hyp(w, nh) in V5.0!)
          const halfL = FL / 2, slL = hyp(halfL, nh), slW = hyp(w / 2, nh);
          push({
            id: 'P07', name: 'Inner Depan/Belakang', mat: 'net', qty: 2 * q,
            pts2D: [[0,0],[w,0],[w/2,slL]], pts3D: [[0,0,0],[w,0,0],[w/2,0,slL]],
            edgeTypes: ['mesh','mesh','mesh'], edgeCM: [1,1,1],
            zipPaths2D: [[[w/2, 0], [w/2, slL]]],
            seams: [
              { seamGroupId:'t0:net:top_front', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:in:hip_fr', role:'A', func:'seam', paired:true },
              { seamGroupId:'t0:in:hip_fl', role:'A', func:'seam', paired:true }
            ],
            copySeams: Object.fromEntries(Array.from({ length: 2 * q }, (_, c) => {
              const ti = Math.floor(c / 2), end = c % 2 === 0 ? 'front' : 'back';
              return [c, {
                0: { seamGroupId:`t${ti}:net:top_${end}`, role:'B', func:'seam', paired:true },
                1: { seamGroupId:`t${ti}:in:hip_${end==='front'?'fr':'br'}`, role:'A', func:'seam', paired:true },
                2: { seamGroupId:`t${ti}:in:hip_${end==='front'?'fl':'bl'}`, role:'A', func:'seam', paired:true }
              }];
            })),
            info: 'Garis ungu putus di tengah menunjukkan jalur ritsleting pintu inner (T-zip / vertikal).'
          });
          push({
            id: 'P08', name: 'Inner Sisi Samping', mat: 'net', qty: 2 * q,
            pts2D: [[0,0],[FL,0],[halfL,slW]], pts3D: [[0,0,0],[FL,0,0],[halfL,0,slW]],
            edgeTypes: ['mesh','mesh','mesh'], edgeCM: [1,1,1],
            seams: [
              { seamGroupId:'t0:net:top_right', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:in:hip_fr', role:'B', func:'seam', paired:true },
              { seamGroupId:'t0:in:hip_br', role:'B', func:'seam', paired:true }
            ],
            copySeams: Object.fromEntries(Array.from({ length: 2 * q }, (_, c) => {
              const ti = Math.floor(c / 2), side = c % 2 === 0 ? 'right' : 'left';
              return [c, {
                0: { seamGroupId:`t${ti}:net:top_${side}`, role:'B', func:'seam', paired:true },
                1: { seamGroupId:`t${ti}:in:hip_${side==='right'?'fr':'fl'}`, role:'B', func:'seam', paired:true },
                2: { seamGroupId:`t${ti}:in:hip_${side==='right'?'br':'bl'}`, role:'B', func:'seam', paired:true }
              }];
            }))
          });
        }
      }
    }

    const ps = s.patch;
    const reinQty = s.model === 'p' ? 8 : (s.model === 't' ? 6 : 8);
    push({
      id: 'P10', name: 'Penguat Sudut & Puncak', mat: 'rein', qty: reinQty,
      pts2D: [[0,0],[ps,0],[ps,ps],[0,ps]], pts3D: [[0,0,0],[ps,0,0],[ps,ps,0],[0,ps,0]],
      edgeTypes: ['raw','raw','raw','raw'], edgeCM: [0,0,0,0],
      seams: [0,1,2,3].map(i => ({ seamGroupId:`rein:P10:${i}`, role:'A', func:'rein', paired:false }))
    });

    // Ventilation V01 & V02 — FIXED 4th vertex [0, h]
    if (s.vent && s.model !== 't') {
      const vw1 = s.ventW + 8, vh1 = s.ventH + 4;
      push({
        id: 'V01', name: 'Ventilasi Tudung (Fly)', mat: 'fly', qty: 1,
        pts2D: [[0,0],[vw1,0],[vw1,vh1],[0,vh1]],
        pts3D: [[0,0,0],[vw1,0,0],[vw1,0,vh1],[0,0,vh1]],
        edgeTypes: ['hem1','hem1','hem1','hem1'], edgeCM: [1.5,1.5,1.5,1.5],
        seams: [0,1,2,3].map(i => ({ seamGroupId:`vent:V01:${i}`, role:'A', func:'hem', paired:false }))
      });
      const vw2 = s.ventW + 2, vh2 = s.ventH + 2;
      push({
        id: 'V02', name: 'Ventilasi Jaring (Mesh)', mat: 'net', qty: 1,
        pts2D: [[0,0],[vw2,0],[vw2,vh2],[0,vh2]],
        pts3D: [[0,0,0],[vw2,0,0],[vw2,0,vh2],[0,0,vh2]],
        edgeTypes: ['mesh','mesh','mesh','mesh'], edgeCM: [1,1,1,1],
        seams: [0,1,2,3].map(i => ({ seamGroupId:`vent:V02:${i}`, role:'A', func:'hem', paired:false }))
      });
    }
  }

  // Automatic recursive roll-width splitting
  const finalParts = [];
  for (const p of parts) {
    const rollW = s[p.mat + 'Width'] || 150;
    const rotAllowed = !!s[p.mat + 'Rot'];
    const splitSA = s.splitSA || 1.5;
    if (p.mat !== 'rein' && !p.invalidCoords && (p.w > rollW - 0.1) && (!rotAllowed || p.h > rollW - 0.1)) {
      finalParts.push(...splitPanelToRoll(p, rollW, splitSA, rotAllowed, s, 0));
    } else {
      finalParts.push(p);
    }
  }
  for(const p of finalParts) if(!p.invalidCoords) p.notches=p.edges.flatMap(e=>edgeMarks(p,e));
  return finalParts;
}

