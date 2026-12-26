/* ----- 19. COMPREHENSIVE POSITIVE & NEGATIVE QA SUITE ----- */
function runQASuite() {
  const results = [];
  const rec = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail) });
  S66.tests(rec);
  S67.tests(rec);
  const savedState = structuredClone(state), savedMigration=lastMigrationMsg;
  const savedD = D;
  const savedCam = { ...cam };
  const savedUndo = [...undoStack], savedRedo = [...redoStack];
  const savedUi = structuredClone(ui);
  { const a = rakitSteps(), sum = D.checksum, x = a[0];
    rec('V6.5 urutan rakit deterministik', JSON.stringify(a.map(p => p.key)) === JSON.stringify(rakitSteps().map(p => p.key)));
    rec('V6.5 semua pasangan masuk langkah', a.length === D.seamAnalysis.pairs.length);
    if (x) rec('V6.5 deteksi perubahan desain', !r65Stale({ sig: r65Sig(x) }, x) && r65Stale({ sig: r65Sig(x) }, { ...x, lenA: x.lenA + 5 }) && D.checksum === sum); }

  const evalPreset = (label, sObj) => {
    const res = solve(sObj, true);
    return {
      label,
      parts: res.parts.length,
      mandatory: res.seamAnalysis.totalMandatory,
      verified: res.seamAnalysis.verifiedCount,
      stretch: res.seamAnalysis.pairs.filter(x=>x.status==='yellow'&&x.diff<=.15&&x.compDiff>.8).length,
      red: res.validation.redCount,
      yellow: res.validation.warnCount,
      overlap: Object.values(res.nesting).reduce((t, n) => t + n.overlapCount + n.unplaced, 0),
      exportReady: res.validation.exportReady,
      res
    };
  };

  try {
    // 1. All 7 presets check (0 critical red errors + verified mandatory seams!)
    const presetDefs = [
      ['A1', preset('a', 1)], ['A2', preset('a', 2)],
      ['P1', preset('p', 1)], ['P2', preset('p', 2)],
      ['T1', preset('t', 1)], ['T2', preset('t', 2)],
      ['PT', preset('pt', 1)]
    ];
    const presetRows = presetDefs.map(([lbl, st]) => evalPreset(lbl, st));
    for (const pr of presetRows) {
      rec(`Preset ${pr.label}: geometri cocok, regangan diperiksa terpisah`, pr.red === 0 && pr.exportReady && pr.overlap === 0 && pr.mandatory>0 && pr.verified+pr.stretch===pr.mandatory,
        `panel=${pr.parts}, sambung=${pr.verified}/${pr.mandatory}, merah=${pr.red}, tinjau regangan=${pr.stretch}, kuning=${pr.yellow}, overlap=${pr.overlap}`);
    }

    // 2. Tarp has real ridge seam (not 0 pairs!)
    const t1 = presetRows.find(r => r.label === 'T1');
    rec('Tarp T1 memiliki ≥1 sambungan ridge terverifikasi', t1.mandatory >= 1 && t1.verified === t1.mandatory, `mandatory=${t1.mandatory}`);

    // 3. Ventilation V01 & V02 exact geometry (4 corners, exact areas 528 & 378 cm²)
    const ptSt = preset('pt', 1);
    const ptRes = solve(ptSt, true);
    const v01 = ptRes.parts.find(p => p.id === 'V01');
    const v02 = ptRes.parts.find(p => p.id === 'V02');
    const v01Ok = v01 && !v01.invalidCoords && v01.stitch.length === 4 && Math.abs(v01.stitchArea * 1e4 - 528) < 0.1;
    const v02Ok = v02 && !v02.invalidCoords && v02.stitch.length === 4 && Math.abs(v02.stitchArea * 1e4 - 378) < 0.1;
    rec('Ventilasi V01 (33×16=528 cm²) & V02 (27×14=378 cm²)', v01Ok && v02Ok,
      `V01=${v01 ? round2(v01.stitchArea*1e4) : 'null'} cm², V02=${v02 ? round2(v02.stitchArea*1e4) : 'null'} cm²`);

    // 4. Reject invalid coordinates (3-component pts2D, NaN, duplicate zero-length edge)
    const bad3D = buildCurvedPanel({ id:'BAD1', name:'Bad', mat:'fly', qty:1, pts2D:[[0,0],[10,0],[10,10],[0,0,10]], pts3D:[[0,0,0],[10,0,0],[10,10,0],[0,10,0]] }, ptSt);
    const badNaN = buildCurvedPanel({ id:'BAD2', name:'Bad', mat:'fly', qty:1, pts2D:[[0,0],[NaN,0],[10,10]], pts3D:[[0,0,0],[10,0,0],[10,10,0]] }, ptSt);
    const badDup = buildCurvedPanel({ id:'BAD3', name:'Bad', mat:'fly', qty:1, pts2D:[[0,0],[10,0],[10,0],[0,10]], pts3D:[[0,0,0],[10,0,0],[10,0,0],[0,10,0]] }, ptSt);
    rec('Penolakan koordinat invalid (dimensi 3, NaN, sisi nol)', bad3D.invalidCoords && badNaN.invalidCoords && badDup.invalidCoords,
      `dim3=${bad3D.invalidCoords}, NaN=${badNaN.invalidCoords}, dup=${badDup.invalidCoords}`);

    // 5. ProTrail F01#3 vs F02~1 + F02~2 & actual stitch polyline A-F ridge 0/9/14 cm!
    const f02Curve = {};
    for (const rVal of [0, 9, 14]) {
      const sR = preset('pt', 1); sR.protrail.ridge = rVal;
      const gR = buildProTrailGeometry(sR);
      const resR = solve(sR, false);
      const afFrags = resR.parts.filter(p => p.originPanelId === 'F02').flatMap(p => p.edges.filter(e => e.seamGroupId === 'fly:A-F'));
      // Sum actual stitch polyline arc from coordinates inside each fragment's edges
      f02Curve[rVal] = afFrags.reduce((t, e) => t + e.stitch2D, 0);
    }
    const f02Ok = Math.abs(f02Curve[0] - 177.902) < 0.2 && Math.abs(f02Curve[9] - 178.858) < 0.2 && Math.abs(f02Curve[14] - 180.216) < 0.2;
    rec('ProTrail F02 A-F kurva stitch 0/9/14 cm (~177,902/178,858/180,216)', f02Ok,
      `0:${fmt(f02Curve[0],3)}, 9:${fmt(f02Curve[9],3)}, 14:${fmt(f02Curve[14],3)}`);

    const fbackPair = ptRes.seamAnalysis.pairs.find(pr => pr.key === 'fly:F-back');
    const splitPair = ptRes.seamAnalysis.pairs.find(pr => pr.key === 'SPLIT:F02:1');
    rec('ProTrail F01↔F02~1+F02~2 (~172,363 cm) & SPLIT:F02:1 (~93,181 cm)',
      fbackPair && fbackPair.status === 'green' && Math.abs(fbackPair.lenA - 172.363) < 0.2 && splitPair && splitPair.status === 'green',
      `F-back=${fbackPair?fmt(fbackPair.lenA,3)+'/'+fmt(fbackPair.lenB,3):'null'}, SPLIT=${splitPair?fmt(splitPair.lenA,3):'null'}`);

    // 6. ProTrail floor area vs w0 (40/60/100 cm -> ~1.219 / 1.349 / 1.599 m²)
    const wAreas = [40, 60, 100].map(w0 => {
      const sW = preset('pt', 1); sW.protrail.P0.w0 = w0;
      return buildProTrailGeometry(sW).floorArea;
    });
    const w0Ok = Math.abs(wAreas[0] - 1.219) < 0.01 && Math.abs(wAreas[1] - 1.349) < 0.01 && Math.abs(wAreas[2] - 1.599) < 0.01;
    rec('ProTrail Shoelace luas lantai untuk w0 40/60/100 cm', w0Ok, wAreas.map(x => fmt(x, 3)).join(' / '));

    // 7. Order independence (shuffling parts must produce identical validation status!)
    const shuffled = [...ptRes.parts].reverse();
    const saOrig = ptRes.seamAnalysis, saShuf = computeSeamAnalysis(shuffled);
    rec('Independensi urutan panel pada validasi sambungan', saOrig.redCount === saShuf.redCount && saOrig.verifiedCount === saShuf.verifiedCount,
      `orig=${saOrig.verifiedCount}/${saOrig.totalMandatory}, shuf=${saShuf.verifiedCount}/${saShuf.totalMandatory}`);

    // 8. Seam-allowance invariance (changing sa keeps stitchArea identical!)
    const sSA1 = preset('pt', 1); sSA1.sa = 1.0;
    const sSA2 = preset('pt', 1); sSA2.sa = 3.0;
    const rSA1 = solve(sSA1, false), rSA2 = solve(sSA2, false);
    const sameStitch = Math.abs(rSA1.hw.totalStitchArea - rSA2.hw.totalStitchArea) < 1e-6;
    const diffCut = rSA2.hw.totalCutArea > rSA1.hw.totalCutArea + 0.02;
    rec('Invariansi kampuh: ubah SA tidak mengubah luas jahit', sameStitch && diffCut,
      `stitch=${fmt(rSA1.hw.totalStitchArea,4)} vs ${fmt(rSA2.hw.totalStitchArea,4)}, cut diff=${fmt(rSA2.hw.totalCutArea - rSA1.hw.totalCutArea,3)} m²`);

    // 9. Camera/color/door independence vs construction reactivity
    const sC1 = preset('pt', 1); const chk1 = solve(sC1, false).checksum;
    sC1.tone = 4; cam.yaw += 0.5; ui.doorOpen = 0.9; const chk2 = solve(sC1, false).checksum;
    sC1.protrail.P0.L += 10; const chk3 = solve(sC1, false).checksum;
    rec('Independensi kamera/warna/pintu & reaktivitas konstruksi', chk1 === chk2 && chk1 !== chk3, `${chk1} === ${chk2} !== ${chk3}`);

    // 10. Negative tests: delete fragment, duplicate fragment, shift notch, break mate!
    const f02Child = ptRes.parts.find(p => p.id === 'F02~2');
    const delTest = computeSeamAnalysis(ptRes.parts.filter(p => p.id !== 'F02~2'));
    const dupTest = computeSeamAnalysis([...ptRes.parts, structuredClone(f02Child)]);
    const shiftParts = structuredClone(ptRes.parts);
    const f01Shift = shiftParts.find(p => p.id === 'F01');
    const ntTarget = f01Shift?.notches?.find(nt => nt.seamGroupId === 'fly:F-back');
    if (ntTarget) ntTarget.sPos += 2.0; // shift > 0.5 cm!
    const notchTest = computeSeamAnalysis(shiftParts);
    const breakParts = ptRes.parts.filter(p => p.id !== 'F06');
    const breakTest = computeSeamAnalysis(breakParts);
    rec('Negative tests (hapus/duplikat fragmen, geser takik, putus pasangan)',
      delTest.redCount > 0 && dupTest.redCount > 0 && notchTest.redCount > 0 && breakTest.redCount > 0,
      `del=${delTest.redCount}, dup=${dupTest.redCount}, notch=${notchTest.redCount}, break=${breakTest.redCount}`);

    const moved=structuredClone(ptRes.parts);
    const nt=moved.find(p=>p.id==='F02~1')?.notches.find(n=>n.seamGroupId==='SPLIT:F02:1');
    if(nt)nt.p1[1]+=1;
    rec('Pergeseran fisik tanda tanpa perubahan metadata terdeteksi',!!nt&&computeSeamAnalysis(moved).pairs.some(x=>x.key==='SPLIT:F02:1'&&x.status==='red'));
    rec('Semua sambungan wajib terverifikasi penuh, termasuk regangan',presetRows.every(p=>p.verified===p.mandatory),presetRows.map(p=>p.label+' '+p.verified+'/'+p.mandatory).join(' · '));
    const joint=(id,role,lo,hi)=>({id,qty:1,mat:'net',edges:[{
        idx:0,seamGroupId:'uji:NM',func:'seam',role,s0:lo,s1:hi,parentLen:100,stitch2D:hi-lo,compLen:hi-lo
    }]});
    const multi=[joint('a1','A',0,40),joint('a2','A',40,100),joint('b1','B',0,15),joint('b2','B',15,75),joint('b3','B',75,100)];
    const errMulti=[...multi];errMulti[3]=joint('b2','B',16,76);
    rec('Sambungan 2:3 dan celah dengan total panjang sama',computeSeamAnalysis(multi).verifiedCount===1 && computeSeamAnalysis(errMulti).redCount===1);
    let ptRound=structuredClone(ptSt);
    for(let j=0;j<3;j++)ptRound=migrateRawProject(JSON.stringify({design:ptRound}));
    rec('Tiga siklus simpan dan impor JSON',solve(ptRound,true).checksum===ptRes.checksum);
    // 11. Nesting rolls 100 / 150 / 250 cm (full contour zero overlap & count match!)
    let nestOkAll = true;
    for (const rw of [100, 150, 250]) {
      const sN = preset('pt', 1); sN.flyWidth = rw; sN.floorWidth = rw; sN.netWidth = rw;
      const rN = solve(sN, true);
      if (!Object.values(rN.nesting).every(n => n.verifyOk && n.overlapCount === 0 && n.unplaced === 0)) nestOkAll = false;
    }
    rec('Nesting rol 100 / 150 / 250 cm bebas tumpang tindih (kontur penuh)', nestOkAll, '100, 150, 250 cm OK');

    const registerOk=[0,90,180,270].every(deg=>[true,false].every(flip=>{
      const tf=pts=>transformPoly(pts,12,8,deg,flip,4,5);
      const src=[[0,0],[12,8],[3,2],[3,2.6]];
      const pts=tf(src);
      return src.every((p,i)=>v2.dist(pts[i],tf([p])[0])<1e-6)&&Math.abs(v2.dist(pts[2],pts[3])-.6)<1e-6;
    }));
    rec('Posisi tanda dan garis tetap selaras saat rol diputar atau dicerminkan',registerOk);
    // 12. Inject artificial nesting overlap -> verifier must catch it!
    const sampleP = ptRes.parts.find(p => p.id === 'V01');
    const badPlaced = [
      { part: { ...sampleP, qty: 2 }, deg: 0, flip: false, x: 0, y: 0, fullPoly: sampleP.cut },
      { part: { ...sampleP, qty: 2 }, deg: 0, flip: false, x: 2, y: 2, fullPoly: sampleP.cut.map(([x,y]) => [x+2,y+2]) }
    ];
    const badNestCheck = verifyNestingRoll(badPlaced, [{ ...sampleP, qty: 2 }], 150, 0.5, false);
    rec('Negative test: deteksi overlap buatan di verifikator nesting', !badNestCheck.ok && badNestCheck.overlapCount > 0, badNestCheck.errors[0]);

    // 13. Scale read-back SVG & DXF (200 cm -> 2000 mm at 1:1, 200 mm at 1:10) + calib 100x100 mm
    const rect200 = buildCurvedPanel({ id:'CAL', name:'Uji 200cm', mat:'fly', qty:1, pts2D:[[0,0],[200,0],[200,50],[0,50]], pts3D:[[0,0,0],[200,0,0],[200,0,50],[0,0,50]], edgeTypes:['raw','raw','raw','raw'], edgeCM:[0,0,0,0] }, ptSt);
    solve(ptSt, false);
    const svg1 = generatePatternSVG([rect200], 1, false);
    const svg10 = generatePatternSVG([rect200], 10, true);
    const dxf1 = generateDXF([{ p: rect200, cut: rect200.cut, stitch: [], folds: [], zips: [], grain: [], notches: [] }], 1, false);
    const measured=svg=>{
      const pts=(svg.match(/<polygon points="([^"]+)"/)||[])[1];
      if(!pts)return NaN;
      const xs=pts.trim().split(/\s+/).map(p=>+p.split(',')[0]);
      const units=Number(svg.match(/width="([\d.]+)mm"/)?.[1])/Number(svg.match(/viewBox="0 0 ([\d.]+)/)?.[1]);
      return (Math.max(...xs)-Math.min(...xs))*units;
    };
    const svg1Ok=Math.abs(measured(svg1)-2000)<.01&&svg1.includes('width="100" height="100"');
    const svg10Ok=Math.abs(measured(svg10)-200)<.01&&svg10.includes('PROTOTYPE_NOTICE')&&svg10.includes(PROTO_TEXT)&&svg10.includes('width="100" height="100"');
    const dxf1Ok = dxf1.includes('$INSUNITS') && dxf1.includes('\r\n2000\r\n');
    rec('Read-back skala SVG/DXF (200cm→2000mm 1:1, kalibrasi 100mm, label Prototipe)', svg1Ok && svg10Ok && dxf1Ok,
      `svg1=${svg1Ok}, svg10_proto=${svg10Ok}, dxf2000=${dxf1Ok}`);

    // 14. Export gate blocks Ready-to-Cut when invalid, allows Prototype with permanent label!
    state = preset('pt',1);
    solve(state,true);
    const before = (g=>g.allowed||!!g.needsAck)(checkExportGate(D.parts));
    state.protrail.P0.tub=50;
    solve(state,true);
    const badTub=D.validation.issues.some(i=>i.sev==='red' && i.cat==='Tinggi bak');
    const gateReady=checkExportGate(D.parts,'ready'), gateProto=checkExportGate(D.parts,'proto');
    state.protrail.P0.tub=13;
    solve(state,true);
    const restored=(g=>g.allowed||!!g.needsAck)(checkExportGate(D.parts));
    rec('Bak terlalu tinggi ditolak, prototipe diizinkan, lalu pulih',before&&badTub&&!gateReady.allowed&&gateProto.allowed&&gateProto.isProto&&restored,
        `awal=${before}, deteksi=${badTub}, blokir=${!gateReady.allowed}, pulih=${restored}`);

    // 15. Cost math: price=0 is NOT unfilled, null IS unfilled; marginPct safe from /0
    const sCost0 = preset('pt', 1); sCost0.flyPrice = 0; sCost0.pegRp = 0;
    const rCost0 = solve(sCost0, true);
    const sCostNull = preset('pt', 1); sCostNull.flyPrice = null;
    const rCostNull = solve(sCostNull, true);
    rec('Akuntansi biaya: harga 0 ≠ kosong, margin aman dari /0', !rCost0.hw.incompleteCost && rCostNull.hw.incompleteCost && Number.isFinite(rCost0.hw.sellPrice),
      `0_incomplete=${rCost0.hw.incompleteCost}, null_incomplete=${rCostNull.hw.incompleteCost}`);

    // 16. Legacy Wisp V4 migration + invalid JSON rejection without mutating state
    const legacy = JSON.stringify({ model:'x', name:'Wisp Test', wisp:{ P0:{ L:235, px:155, bw:100, fw:75, w0:60, w1:60, H:120, hf:38, cap:35, tub:13, peg:45 }, gap:8, clear:10, ridge:9, mode:'out' } });
    const mig = migrateRawProject(legacy);
    let rejOk = false;
    try { migrateRawProject('{"model":"pt","L":"NaN"}'); } catch { rejOk = true; }
    rec('Migrasi V4 (x/wisp → pt/protrail) & penolakan JSON rusak', mig.model === 'pt' && !/wisp/i.test(mig.name) && mig.protrail.P0.L === 235 && rejOk,
      `migName=${mig.name}, rejectBad=${rejOk}`);

    // 17. Render summary table for interactive inspection
  {
    const sq = clipLineX([[0, 5], [100, 5]], 25, 75);
    rec('Garis lipat/ritsleting terpotong benar saat panel dibagi', sq.length === 1 && Math.abs(sq[0][0][0] - 25) < 1e-6 && Math.abs(sq[0][1][0] - 75) < 1e-6);
  }
    {
    const t = panelDistortion([[0,0,0],[3,0,0],[3,0,4]], [[0,0],[3,0],[3,4]]);
    rec('V6.4 segitiga 3-4-5', Math.abs(t.area3D - 6) < 1e-9 && t.max < 1e-9);
    const q = panelDistortion([[0,0,0],[100,0,0],[100,200,0],[0,200,20]], [[0,0],[100,0],[100,200],[0,200]]);
    rec('V6.4 panel non-planar terdeteksi', q.max > 0.4 && q.dev > 1);
  }
  const passCount = results.filter(r => r.ok).length;
    const outObj = { pass: passCount, total: results.length, allOk: passCount === results.length, presets: presetRows.map(({res, ...k}) => k), results };
    const box = $('qaResults');
    if (box) {
      box.innerHTML = `
        <div class="note ${outObj.allOk?'ok':'bad'}"><b>${passCount}/${results.length} pengujian lulus</b></div>
        <div class="tbl-wrap" style="margin:8px 0"><table><thead><tr><th>Preset</th><th>Panel</th><th>Sambungan</th><th>Merah</th><th>Kuning</th><th>Overlap</th><th>Siap Potong</th></tr></thead><tbody>
          ${outObj.presets.map(p=>`<tr><td class="left"><b>${p.label}</b></td><td>${p.parts}</td><td>${p.verified}/${p.mandatory}</td><td>${p.red}</td><td>${p.yellow}</td><td>${p.overlap}</td><td><span class="badge ${p.exportReady?'ok':'bad'}">${p.exportReady?'YA':'BLOKIR'}</span></td></tr>`).join('')}
        </tbody></table></div>
        <div>${results.map(r=>`<div class="qa-row"><span>${r.ok?'✅':'❌'} <b>${esc(r.name)}</b><br><small>${esc(r.detail)}</small></span><span class="badge ${r.ok?'ok':'bad'}">${r.ok?'LULUS':'GAGAL'}</span></div>`).join('')}</div>
      `;
    }
    return outObj;
  } finally {
    // Guaranteed restoration even if an error occurred!
    lastMigrationMsg=savedMigration; state = savedState; D = savedD; cam = savedCam;
    undoStack = savedUndo; redoStack = savedRedo; ui = savedUi;
  }
}
window.__SHELTER_QA__ = runQASuite;

