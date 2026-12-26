/* ----- 9. ORDER-INDEPENDENT CANONICAL SEAM ANALYSIS (1:1, 1:N, N:1, N:M) ----- */
// Place marks by distance along the sewn polyline. Canonical positions survive clipping.
function edgeMarks(p,e) {
  if(!e.path || !(e.func==='seam'||e.func==='split'||(e.func==='zip'&&e.paired))) return [];
  const path=e.path, span=e.s1-e.s0, length=polyLen2D(path,false);
  if(span<1e-7 || length<1e-7) return [];
  const marks=[], forward=e.forward ?? (e.orient>=0);
  const targets=e.isSplit?[(e.s0+e.s1)/2]:[e.parentLen/3,2*e.parentLen/3];
  for(const target of targets){
    if(target<e.s0-1e-6 || target>e.s1+1e-6)continue;
    const t=clamp((target-e.s0)/span,0,1);
    let left=length*(forward?t:1-t);
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],l=v2.dist(a,b);
      if(l<1e-8)continue;
      if(left>l+1e-7 && i<path.length-1){left-=l;continue}
      const at=v2.mix(a,b,clamp(left/l,0,1)), sign=Math.sign(signedArea2D(p.stitch))||1;
      const normal=[sign*(b[1]-a[1])/l,sign*(a[0]-b[0])/l];
      const depth=Math.min(.8,(e.sa||.5)*.75);
      marks.push({edgeIdx:e.idx,seamGroupId:e.seamGroupId,role:e.role,
        p1:v2.add(at,v2.mul(normal,.05)),p2:v2.add(at,v2.mul(normal,depth)),
        sPos:target,expectedPos:target});
      break;
    }
  }
  return marks;
}
function computeSeamAnalysis(parts) {
  const groups = new Map();
  let freeHemCount = 0, freeFoldCount = 0, freeReinCount = 0;

  const addFrag = (seamGroupId, frag) => {
    if (!groups.has(seamGroupId)) groups.set(seamGroupId, []);
    groups.get(seamGroupId).push(frag);
  };

  for (const p of parts) {
    if (p.invalidCoords) continue;
    const qty = p.qty || 1;
    for (let c = 0; c < qty; c++) {
      const pTag = qty > 1 ? `${p.id}[${c + 1}]` : p.id;
      for (const e of (p.edges || [])) {
        // Resolve per-copy seam overrides when qty > 1
        let sg = e.seamGroupId;
        let role = e.role || 'A';
        let func = e.func || 'seam';
        let paired = !!e.paired;

        if (e.isSplit && qty > 1) {
          sg = `${e.seamGroupId}:c${c + 1}`;
        } else if (p.copySeams && p.copySeams[c] && e.originEdgeIdx >= 0 && p.copySeams[c][e.originEdgeIdx]) {
          const ov = p.copySeams[c][e.originEdgeIdx];
          sg = ov.seamGroupId; role = ov.role; func = ov.func; paired = !!ov.paired;
        }

        if (func === 'hem') { freeHemCount++; continue; }
        if (func === 'fold') { freeFoldCount++; continue; }
        if (func === 'rein') { freeReinCount++; continue; }
        if (func === 'zip' && !paired) { freeHemCount++; continue; }

        // Gather explicit notches tied to this edge/copy
        const actual=(p.notches||[]).filter(nt=>nt.edgeIdx===e.idx);
        const expected=edgeMarks(p,e);
        const edgeNotches=expected.map((ref,i)=>{
          const nt=actual[i];
          const invalid=!nt||![nt.sPos,...(nt.p1||[]),...(nt.p2||[])].every(Number.isFinite)
            ||nt.p1?.length!==2||nt.p2?.length!==2||v2.dist(nt.p1,ref.p1)>.05||v2.dist(nt.p2,ref.p2)>.05;
          return {panelId:pTag, sPos:nt?.sPos,expectedPos:ref.sPos,invalid};
        });
        if(actual.length!==expected.length)edgeNotches.push({panelId:pTag,invalid:true});

        addFrag(sg, {
          panelId: pTag,
          rawPanelId: p.id,
          originPanelId: p.originPanelId || p.id,
          edgeIdx: e.idx,
          label: `${pTag}#${e.idx + 1}`,
          role,
          func,
          isSplit: !!e.isSplit,
          s0: Number.isFinite(e.s0) ? e.s0 : 0,
          s1: Number.isFinite(e.s1) ? e.s1 : (e.stitch2D || 0),
          parentLen: Number.isFinite(e.parentLen) ? e.parentLen : (e.stitch2D || 0),
          stitch2D: e.stitch2D || 0,
          compLen: e.compLen || e.stitch2D || 0,
          curve3D: e.curve3D || e.stitch2D || 0,
          notches: edgeNotches
        });
      }
      // Virtual logical seams (e.g., folded-bathtub inner attachment lines on P04)
      for (const vs of (p.virtualSeams || [])) {
        addFrag(vs.seamGroupId, {
          panelId: pTag, rawPanelId: p.id, originPanelId: p.id, edgeIdx: -1,
          label: `${pTag} (${vs.label})`,
          role: vs.role, func: vs.func || 'seam', isSplit: false,
          s0: vs.s0, s1: vs.s1, parentLen: vs.parentLen,
          stitch2D: vs.stitch2D, compLen: vs.stitch2D, curve3D: vs.stitch2D,
          notches: []
        });
      }
    }
  }

  const pairs = [];
  const checkCoverage = (frags, refMax) => {
    const sorted = [...frags].sort((a, b) => a.s0 - b.s0 || a.s1 - b.s1 || a.label.localeCompare(b.label));
    const issues = [];
    // Only validate canonical interval gaps/overlaps if fragments actually carry non-trivial intervals
    const hasIntervalSpan = sorted.some(f => f.s1 > f.s0 + 1e-4);
    if (!hasIntervalSpan) return { sorted, gapCm: 0, overlapCm: 0, issues };
    let cursor = 0, gapCm = 0, overlapCm = 0;
    for (const f of sorted) {
      if (f.s0 > cursor + 0.08) {
        gapCm += f.s0 - cursor;
        issues.push(`Celah/fragmen hilang ${fmt(f.s0 - cursor, 2)} cm di [${fmt(cursor, 1)}–${fmt(f.s0, 1)}]`);
      } else if (f.s0 < cursor - 0.08) {
        overlapCm += cursor - f.s0;
        issues.push(`Tumpang tindih/duplikasi ${fmt(cursor - f.s0, 2)} cm pada ${f.label}`);
      }
      cursor = Math.max(cursor, f.s1);
    }
    if (refMax > 0.2 && cursor < refMax - 0.15) {
      gapCm += refMax - cursor;
      issues.push(`Ujung sambungan kurang ${fmt(refMax - cursor, 2)} cm (tercapai ${fmt(cursor, 1)}/${fmt(refMax, 1)} cm)`);
    }
    return { sorted, gapCm, overlapCm, issues };
  };

  let verifiedCount = 0, redCount = 0, warnCount = 0;
  for (const [sg, frags] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const roleA = frags.filter(f => f.role === 'A');
    const roleB = frags.filter(f => f.role === 'B');
    const isSplit = sg.startsWith('SPLIT:');

    if (!roleA.length || !roleB.length) {
      redCount++;
      pairs.push({
        key: sg, isSplit,
        a: roleA.map(f => f.label).join(' + ') || 'HILANG',
        b: roleB.map(f => f.label).join(' + ') || 'HILANG',
        lenA: roleA.reduce((t, f) => t + f.stitch2D, 0),
        lenB: roleB.reduce((t, f) => t + f.stitch2D, 0),
        diff: Math.abs(roleA.reduce((t, f) => t + f.stitch2D, 0) - roleB.reduce((t, f) => t + f.stitch2D, 0)),
        compDiff: 0,
        status: 'red',
        reason: !roleA.length ? 'Sisi A pasangan sambungan tidak ditemukan!' : 'Sisi B pasangan sambungan tidak ditemukan!',
        fragsA: roleA, fragsB: roleB
      });
      continue;
    }

    // Check coverage independent of panel array order!
    const sumA = roleA.reduce((t, f) => t + f.stitch2D, 0);
    const sumB = roleB.reduce((t, f) => t + f.stitch2D, 0);
    const compA = roleA.reduce((t, f) => t + f.compLen, 0);
    const compB = roleB.reduce((t, f) => t + f.compLen, 0);
    const refSpanA = Math.max(...roleA.map(f => Math.max(f.parentLen, f.s1)));
    const refSpanB = Math.max(...roleB.map(f => Math.max(f.parentLen, f.s1)));

    // Normalize split seams whose shared y-range may start at non-zero offset (e.g. yMin..yMax)
    let normA = roleA, normB = roleB, covRef = Math.max(refSpanA, refSpanB);
    if (isSplit) {
      const base = Math.min(...frags.map(f => f.s0));
      normA = roleA.map(f => ({ ...f, s0: f.s0 - base, s1: f.s1 - base }));
      normB = roleB.map(f => ({ ...f, s0: f.s0 - base, s1: f.s1 - base }));
      covRef = Math.max(...normA.map(f => f.s1), ...normB.map(f => f.s1));
    }

    const covA = checkCoverage(normA, covRef);
    const covB = checkCoverage(normB, covRef);
    const diff = Math.abs(sumA - sumB);
    const compDiff = Math.abs(compA - compB);

    // Notch alignment check (catches intentionally shifted notches > 0.5 cm)
    let notchIssue = '';
    // Both values are measured from the same parent origin, including split seams.
    const collect=fs=>fs.flatMap(f=>f.notches).sort((a,b)=>a.sPos-b.sPos);
    const notchesA=collect(normA),notchesB=collect(normB);
    for(const nt of [...notchesA,...notchesB]){
      if(nt.invalid || Math.abs(nt.sPos-nt.expectedPos)>.05){
        notchIssue='Tanda jahit hilang atau bergeser pada '+nt.panelId; break;
      }
    }
    if(!notchIssue && notchesA.length && notchesB.length){
      const unique=arr=>arr.filter((x,i)=>!i||Math.abs(x.sPos-arr[i-1].sPos)>1e-5);
      const a=unique(notchesA),b=unique(notchesB);
      if(a.length!==b.length||a.some((nt,i)=>Math.abs(nt.sPos-b[i].sPos)>.5)) notchIssue='Posisi tanda jahit kedua sisi tidak cocok.';
    }
    if(frags.some(f=>!Number.isFinite(f.stitch2D)||f.stitch2D<=0||Math.abs(f.stitch2D-(f.s1-f.s0))>.1))notchIssue='Panjang fragmen tidak sesuai dengan interval jahitan.';
    const issues = [...covA.issues, ...covB.issues];
    if (notchIssue) issues.push(notchIssue);

    let status = 'green';
    if (covA.gapCm > 0.1 || covB.gapCm > 0.1 || covA.overlapCm > 0.1 || covB.overlapCm > 0.1 || diff > 0.6 || notchIssue) {
      status = 'red'; redCount++;
    } else if (diff > 0.15 || compDiff > 0.8) {
      status = 'yellow'; warnCount++;
    } else {
      verifiedCount++;
    }

    const aLabel = covA.sorted.map(f => f.label).join(' + ');
    const bLabel = covB.sorted.map(f => f.label).join(' + ');
    const relTag = `${roleA.length}:${roleB.length}`;

    pairs.push({
      key: sg, isSplit, relTag,
      a: aLabel, b: bLabel,
      lenA: sumA, lenB: sumB,
      diff, compDiff,
      status,
      reason: issues.length ? issues.join('; ') : (compDiff > .8 ? 'Panjang setelah regangan berbeda '+fmt(compDiff,2)+' cm. Uji sambungan pada kain contoh.' : diff > 0.15 ? 'Selisih kecil — cek kelonggaran.' : 'Presisi & tertutup penuh'),
      fragsA: covA.sorted, fragsB: covB.sorted
    });
  }

  return {
    pairs,
    totalMandatory: pairs.length,
    verifiedCount,
    redCount,
    warnCount,
    freeHemCount,
    freeFoldCount,
    freeReinCount,
    isApplicable: pairs.length > 0
  };
}

