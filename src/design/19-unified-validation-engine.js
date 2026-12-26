/* ----- 11. UNIFIED VALIDATION ENGINE ----- */
function validateConstruction(s, parts, ptGeo, seamAnalysis, nesting, fit, hardware) {
  const issues = [];
  const add = (sev, cat, msg, panelId = '', targetTab = 'design', fixHint = '') => {
    issues.push({ sev, cat, msg, panelId, targetTab, fixHint });
  };

  // A. Invalid / Non-finite parameter guards
  if (s.model === 'pt') {
    const p0 = s.protrail.P0;
    if (p0.px > p0.L - 35 || p0.px < 50 || ptGeo.O.A[0] >= p0.L || ptGeo.O.A[0] <= ptGeo.O.F[0]) add('red', 'Geometri', `Posisi puncak px (${p0.px} cm) di luar rentang aman.`, '', 'design', 'Atur px antara 50 dan L−35 cm.');
    if (p0.H <= p0.hf + 20) add('red', 'Geometri', `Tinggi puncak H (${p0.H}) terlalu dekat dengan kaki hf (${p0.hf}).`, '', 'design', 'Naikkan H atau turunkan hf.');
    if (!Number.isFinite(p0.tub) || p0.tub < 3 || Math.abs(p0.tub - ptGeo.tubH)>1e-6)
      add('red','Tinggi bak',`Tinggi bak diminta ${fmt(p0.tub)} cm, batas geometri saat ini ${fmt(ptGeo.tubH)} cm. Sesuaikan tinggi bak atau tiang kaki.`,'','design','Ubah tinggi bak agar tidak bertabrakan dengan ventilasi.');
    else if (p0.tub >= ptGeo.I.F[1] - 2) add('red', 'Geometri', `Tinggi bathtub (${p0.tub} cm) hampir menyentuh tiang kaki (${fmt(ptGeo.I.F[1], 1)} cm).`, '', 'design', 'Turunkan tinggi bak atau naikkan hf.');
    if (s.protrail.gap < 5) add('yellow', 'Kondensasi', `Celah fly-inner hanya ${s.protrail.gap} cm (ideal ≥ 7 cm).`, '', 'design', 'Naikkan gap minimal 7 cm.');
    if (s.protrail.clear === 0) add('yellow', 'Ventilasi', 'Celah bawah 0 cm menghambat aliran udara.', '', 'design', 'Berikan clear 6–12 cm.');
    if (Math.abs(p0.poleTilt) > 15) add('yellow', 'Struktur', `Kemiringan tiang utama ${p0.poleTilt}° cukup ekstrem.`, '', 'design', 'Jaga kemiringan di antara −12° hingga +12°.');
  } else {
    if (s.floor && s.FL >= s.L) add('red', 'Dimensi', `Panjang lantai (${s.FL}) ≥ panjang flysheet (${s.L}).`, 'P04', 'design', 'Kurangi FL minimal 10 cm di bawah L.');
    if (s.floor && s.FW >= s.W) add('red', 'Dimensi', `Lebar lantai (${s.FW}) ≥ lebar flysheet (${s.W}).`, 'P04', 'design', 'Kurangi FW di bawah W.');
    if (s.net && s.NH >= s.H - 2) add('red', 'Dimensi', `Tinggi inner (${s.NH}) terlalu dekat dengan atap flysheet (${s.H}).`, 'P07', 'design', 'Kurangi NH minimal 6 cm di bawah H.');
    if (s.floor && s.B >= s.NH - 15 && s.net) add('red', 'Dimensi', `Tinggi bathtub (${s.B}) terlalu tinggi terhadap inner (${s.NH}).`, 'P05', 'design', 'Kurangi tinggi bathtub.');
  }

  // B. Panel integrity: coords, invalid SA, self-intersection, roll overflow, curve match, twist
  const rollOver = [];
  for (const p of parts) {
    if (p.invalidCoords) {
      add('red', 'Geometri Panel', `Panel ${p.id} tidak valid: ${p.coordError}`, p.id, 'pattern', 'Periksa koordinat & titik panel.');
      continue;
    }
    if (p.invalidSA) add('red', 'Kampuh', `Panel ${p.id} memiliki kampuh negatif / tak valid.`, p.id, 'pattern', 'Perbaiki nilai kampuh menjadi ≥ 0.');
    if (p.selfInt) add('red', 'Kontur Potong', `Kontur potong ${p.id} berpotongan sendiri (self-intersection).`, p.id, 'pattern', 'Kurangi kampuh di sudut tajam.');
    if (p.distortPct > 2.0) add('red', 'Distorsi', `Panel ${p.id} melengkung/terpelintir ${fmt(p.distortPct, 2)}% (melebihi 2%).`, p.id, 'pattern', 'Pecah menjadi segitiga planar.');
    else if (p.distortPct > 0.5) add('yellow', 'Distorsi', `Panel ${p.id} memiliki distorsi ringan ${fmt(p.distortPct, 2)}%.`, p.id, 'pattern', 'Pastikan pola ditandai sebelum memotong.');

    // Direct stitch polyline verification (no silent tolerance bypass!)
    for (const e of (p.edges || [])) {
      if(e.isSplit && e.stitch2D>=.05) continue;
      if (e.stitch2D < 0.05) add('red', 'Geometri Panel', `Panel ${p.id} sisi #${e.idx + 1} panjang ≈ 0 cm (${fmt(e.stitch2D, 3)} cm).`, p.id, 'pattern', 'Periksa titik sudut berulang.');
      if (e.sag > 0 && Math.abs(e.stitch2D - e.curve3D) > 0.3) {
        add('red', 'Lengkung Jahit', `Panjang lengkung ${p.id}#${e.idx + 1} (${fmt(e.stitch2D, 2)}) ≠ 3D (${fmt(e.curve3D, 2)} cm).`, p.id, 'pattern', 'Hitung ulang sag2D.');
      }
    }

    const rollW = s[p.mat + 'Width'] || 150;
    const rotAllowed = !!s[p.mat + 'Rot'];
    if (p.mat !== 'rein' && rollW <= (s.splitSA || 1.5) * 2 + 4) {
      add('red', 'Lebar Rol', `Lebar rol ${FABRIC_ROLES[p.mat]} (${rollW} cm) terlalu sempit untuk kampuh sambung.`, p.id, 'mat', 'Naikkan lebar rol kain.');
    } else if (p.mat !== 'rein' && p.w > rollW + 0.05 && (!rotAllowed || p.h > rollW + 0.05)) {
      rollOver.push(`${p.id} (${fmt(p.w, 1)}×${fmt(p.h, 1)} > ${rollW} cm)`);
    }
  }
  if (rollOver.length) add('red', 'Lebar Rol', `Panel melebihi lebar rol: ${rollOver.join(', ')}.`, '', 'mat', 'Perlebar rol kain atau aktifkan rotasi/pemecahan.');

  if (!seamAnalysis.totalMandatory) add('red','Sambungan','Tidak ada pasangan sambungan yang bisa diverifikasi.');
  // C. Seam analysis (1:1, 1:N, N:1, N:M, splits, notches, missing mates!)
  for (const pair of seamAnalysis.pairs) {
    if (pair.status === 'red') {
      add('red', 'Sambungan', `${pair.a} ↔ ${pair.b} [${pair.key}]: ${pair.reason} (selisih ${fmt(pair.diff, 2)} cm)`, pair.a.split('[')[0], 'pattern', 'Periksa pasangan sisi, fragmen pemecahan, atau posisi takik.');
    } else if (pair.status === 'yellow') {
      add('yellow', 'Sambungan', `${pair.a} ↔ ${pair.b} [${pair.key}]: selisih jahit ${fmt(pair.diff, 2)} cm / stretch ${fmt(pair.compDiff, 2)} cm.`, pair.a.split('[')[0], 'pattern', 'Sesuaikan ketegangan atau kampuh.');
    }
  }

  // D. Nesting full-contour verification
  for (const nr of Object.values(nesting)) {
    if (nr.unplaced > 0) add('red', 'Nesting', `${nr.unplaced} potongan ${FABRIC_ROLES[nr.mat]} gagal ditempatkan di rol ${nr.rollW} cm.`, '', 'mat', 'Perlebar rol atau kurangi jarak potong.');
    if (nr.overlapCount > 0) add('red', 'Nesting', `${nr.overlapCount} tumpang tindih terdeteksi pada kontur penuh ${FABRIC_ROLES[nr.mat]}.`, '', 'mat', 'Ubah jarak antar pola atau lebar rol.');
    if (!nr.verifyOk && !nr.unplaced && !nr.overlapCount && nr.verifyErrors?.length) {
      add('red', 'Nesting', `Verifikasi nesting ${FABRIC_ROLES[nr.mat]} gagal: ${nr.verifyErrors[0]}`, '', 'mat', 'Periksa rotasi/grainline dan jumlah salinan.');
    }
  }

  // E. Human Fit warnings
  if (fit.poleCollision) add('yellow', 'Ergonomi', 'Tiang berada dekat/di dalam area matras tidur.', '', 'fit', 'Geser tiang atau atur lebar matras.');
  if (fit.minHeadClear !== null && fit.minHeadClear < 0) add('yellow', 'Ergonomi', `Ruang kepala kurang (${fmt(fit.minHeadClear, 1)} cm).`, '', 'fit', 'Naikkan H atau ubah pose.');

  // F. Cost completeness warning (null = unfilled; 0 = valid Rp 0!)
  if (hardware?.incompleteCost) {
    add('yellow', 'Biaya', 'Sebagian harga bahan/komponen masih kosong (null). Isi angka ≥ 0 bila gratis.', '', 'mat', 'Lengkapi harga di tab Bahan.');
  }

  const redCount = issues.filter(i => i.sev === 'red').length;
  const warnCount = issues.filter(i => i.sev === 'yellow').length;
  const overall = redCount > 0 ? 'red' : (warnCount > 0 ? 'yellow' : 'green');
  const exportReady = overall !== 'red' && seamAnalysis.totalMandatory>0;

  return {
    overall, redCount, warnCount, exportReady, issues,
    label: overall === 'red' ? `Belum siap potong (${redCount} masalah)` : (overall === 'yellow' ? `Perlu tinjauan (${warnCount} peringatan)` : 'Geometri lolos')
  };
}

