/* ----- 14. UNIFIED EXPORT GATE (BLOCKS ALL 8 EXPORT PATHS!) ----- */
function syncExportState(){
  if(!D||D.isPartial||ui.dirtySolve||JSON.stringify(D.s)!==JSON.stringify(state)) solve(state,true);
}
function checkExportGate(scopeParts, mode = 'ready') {
  // Always flush pending drag solve first so exports never use stale geometry!
  const ids = scopeParts?.map(p=>p.id);
  syncExportState();
  if(ids) scopeParts=ids.map(id=>D.parts.find(p=>p.id===id)).filter(Boolean);
  if(ids && (!ids.length||scopeParts.length!==ids.length))return {allowed:false,title:'Pilihan panel berubah',reasons:[{panel:'Pola',msg:'Pilih ulang panel yang valid.'}]};
  const res = D;
  const targetParts = scopeParts && scopeParts.length ? scopeParts : res.parts;
  const badDraw = targetParts.filter(p => p.invalidCoords || !p.cut || p.cut.length < 3 ||
    ![...p.cut,...p.stitch].every(pt=>pt.length===2 && pt.every(Number.isFinite)));

  if (mode === 'proto') {
    if (badDraw.length) {
      return {
        allowed: false,
        title: 'Tidak dapat membuat PROTOTIPE',
        reasons: badDraw.map(p => ({ panel: p.id, msg: `Koordinat tidak dapat digambar: ${p.coordError || 'kontur kosong'}.` }))
      };
    }
    return { allowed: true, isProto: true, reasons: [] };
  }

  // mode === 'ready' (Siap Potong)
  const blockers = [];
  if (res.validation.overall === 'red') {
    for (const iss of res.validation.issues.filter(i => i.sev === 'red')) {
      blockers.push({ panel: iss.panelId || 'Umum', msg: `[${iss.cat}] ${iss.msg}`, fix: iss.fixHint });
    }
  }
  for (const p of badDraw) {
    blockers.push({ panel: p.id, msg: `Panel tidak valid untuk dipotong: ${p.coordError || 'kontur kosong'}.` });
  }
  if (!blockers.length && res.validation.overall === 'yellow' && ui.ackKey !== res.checksum + JSON.stringify(state)) {
    return { allowed: false, needsAck: true, title: 'Periksa peringatan sebelum ekspor produksi',
      reasons: res.validation.issues.filter(i => i.sev !== 'green').map(i => ({ panel: i.panelId || 'Umum', msg: `[${i.cat}] ${i.msg}`, fix: i.fixHint })) };
  }
  if (!blockers.length) {
    return { allowed: true, isProto: false, reasons: [] };
  }
  return {
    allowed: false,
    title: 'Ekspor Siap Potong Diblokir',
    reasons: blockers
  };
}

function showBlockedExportDialog(gate) {
  openDialog(`
    <h2 style="color:var(--bad)">⛔ ${esc(gate.title)}</h2>
    <p class="small" style="margin:6px 0 10px">Perbaiki masalah kritis berikut sebelum mengekspor pola <b>Siap Potong</b>. Anda tetap dapat mengunduh file berlabel permanen <b>PROTOTIPE — BELUM TERVERIFIKASI</b> untuk uji coba awal atau menyimpan proyek JSON.</p>
    <div style="max-height:46vh;overflow-y:auto">
      ${gate.reasons.map(r => `<div class="diag-item"><b>${esc(r.panel)}</b>: ${esc(r.msg)}${r.fix ? `<br><small>Saran: ${esc(r.fix)}</small>` : ''}</div>`).join('')}
    </div>
    <div class="row" style="margin-top:14px;justify-content:flex-end">
      <button type="button" class="btn" data-do="closeDialog">Tutup</button>
      ${gate.needsAck ? '<button type="button" class="btn acc" style="min-height:44px" onclick="ui.ackKey=D.checksum+JSON.stringify(state);closeDialog();notice(\'Disetujui. Tekan ekspor sekali lagi.\')">Saya paham, izinkan ekspor</button>' : ''}
    </div>
  `);
}

