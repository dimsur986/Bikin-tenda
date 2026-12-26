/* ----- 20. EVENT HANDLERS (DELEGATED, TOUCH-SAFE, FOCUS-SAFE, DRAG-DEFERRED!) ----- */
function handleAction(cmd) {
  const [act, arg1, arg2] = cmd.split(':');
  switch (act) {
    case 'tab': syncExportState(); ui.tab = arg1; renderAll(true); break;
    case 'sheetSnap': {
      ui.sheetSnap = arg1;
      const p = $('controlsPane'); p.classList.remove('peek','half','full'); p.classList.add(arg1);
      requestAnimationFrame(draw3D);
      break;
    }
    case 'model': pushUndo(); cam={...DEFAULT_CAM}; state = preset(arg1, arg1 === 'pt' ? 1 : state.n); solve(state, true); scheduleSave(); renderAll(true); break;
    case 'setN': pushUndo(); state = preset(state.model, Number(arg1)); solve(state, true); scheduleSave(); renderAll(true); break;
    case 'tone': pushUndo(); state.tone = Number(arg1); solve(state, false); scheduleSave(); renderControls(); draw3D(); break;
    case 'demo': {
      const dm = DEMOS[Number(arg1)]; if (!dm) break;
      pushUndo(); state = cleanState({ ...preset(dm.model, dm.n), ...dm });
      solve(state, true); scheduleSave(); renderAll(true); notice(`Demo "${dm.name}" dimuat.`); break;
    }
    case 'pose': pushUndo(); state.fit.pose = arg1; solve(state, false); scheduleSave(); renderControls(); draw3D(); break;
    case 'users': pushUndo(); state.fit.users = Number(arg1); solve(state, false); scheduleSave(); renderControls(); draw3D(); break;
    case 'undo': doUndo(); break;
    case 'redo': doRedo(); break;
    case 'theme': ui.dark = !ui.dark; document.documentElement.dataset.theme = ui.dark ? 'dark' : 'light'; renderChrome(); draw3D(); break;
    case 'view': {
      if (arg1 === 'front') cam = { ...cam, yaw: 0, pitch: 0.14 };
      else if (arg1 === 'side') cam = { ...cam, yaw: -Math.PI/2, pitch: 0.14 };
      else if (arg1 === 'top') cam = { ...cam, yaw: 0, pitch: 1.38 };
      else if (arg1 === 'iso') cam = { ...cam, yaw: -0.44, pitch: 0.25 };
      else cam = { ...DEFAULT_CAM };
      draw3D(); break;
    }
    case 'zoom': cam.zoom = clamp(cam.zoom * Number(arg1), 0.4, 3.2); draw3D(); break;
    case 'full3D': ui.full3D = !ui.full3D; $('stage').classList.toggle('full', ui.full3D); renderChrome(); requestAnimationFrame(draw3D); break;
    case 'disp':
      if (arg1 === 'door') ui.doorOpen = ui.doorOpen > 0.2 ? 0 : 0.65;
      else ui.show[arg1] = !ui.show[arg1];
      renderChrome(); draw3D(); break;
    case 'name': openDialog(`<h2>Ubah Nama Proyek</h2><input type="text" id="nameInput" value="${esc(state.name)}" style="margin:10px 0"><div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-do="closeDialog">Batal</button><button type="button" class="btn acc" data-do="saveName">Simpan</button></div>`); break;
    case 'saveName': {
      const nv = $('nameInput')?.value?.trim();
      if (nv) { state.name = nv.slice(0, 52); scheduleSave(); renderCaption(); }
      closeDialog(); break;
    }
    case 'selPart': ui.selPart = arg1; renderSheet(); break;
    case 'nestMat': ui.nestMat = arg1; renderSheet(); break;
    case 'openValModal': openValModal(); break;
    case 'guide': openGuideModal(); break;
    case 'openLib': openLibModal(); break;
    case 'closeDialog': closeDialog(); break;
    case 'libSave': {
      let lib = []; try { lib = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch {}
      lib.unshift({ name: state.name, at: Date.now(), design: structuredClone(state) });
      localStorage.setItem(LIB_KEY, JSON.stringify(lib.slice(0, 20)));
      notice('Disimpan ke perpustakaan.'); openLibModal(); break;
    }
    case 'libLoad': {
      let lib = []; try { lib = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch {}
      const it = lib[Number(arg1)]; if (!it) break;
      try { pushUndo(); state = migrateRawProject(it.design); solve(state, true); scheduleSave(); renderAll(true); closeDialog(); notice('Proyek dibuka.'); }
      catch (e) { notice('Gagal memuat: ' + e.message, 4000); }
      break;
    }
    case 'libDel': {
      let lib = []; try { lib = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch {}
      lib.splice(Number(arg1), 1); localStorage.setItem(LIB_KEY, JSON.stringify(lib)); openLibModal(); break;
    }
    case 'expPdfReady': doExpPdfReady(); break;
    case 'expPdfProto': doExpPdfProto(); break;
    case 'expZip': doExpZip().catch(e => notice('ZIP gagal: ' + e.message)); break;
    case 'studio65': openStudio65(); break;
    case 'rakit': stopRakit(); openRakit(Number(arg1)); break;
    case 'rakitPlay': playRakit(Number(arg1)); break;
    case 'kompPreview': openKomp(); break;
    case 'opt': openOpt(); break;
    case 'optRun': runOpt(); break;
    case 'optApply': applyOpt(arg1, Number(arg2)); break;
    case 'guidePdf': doGuidePdf(); break;
    case 'bom': openBom(); break;
    case 'cutCsv': syncExportState(); dlFile(`${checkExportGate(D.parts, 'ready').allowed ? '' : 'PROTOTIPE-'}${exportSlug()}-daftar-potong.csv`, cutListCsv(), 'text/csv;charset=utf-8'); break;
    case 'calib': openCalib(); break;
    case 'calibRun': runCalib(); break;
    case 'expMini': doExpPdfMini(arg1 || 'ready'); break;
    case 'expPlotter': doExpPdfPlotter(arg1 || 'ready'); break;
    case 'expSvg': doExpSvg(arg1 || 'ready'); break;
    case 'expDxf': doExpDxf(arg1 || 'ready'); break;
    case 'expOneSvg': expOneSvg(arg1, 'ready'); break;
    case 'expOnePdfProto': expOnePdf(arg1, 'proto'); break;
    case 'expRollSvg': expRollSvg(arg1, arg2 || 'ready'); break;
    case 'expRollDxf': expRollDxf(arg1, arg2 || 'ready'); break;
    case 'expSumPdf': syncExportState(); dlFile(`${exportSlug()}-ringkasan.pdf`, generateSummaryPDF()); notice('Ringkasan PDF diunduh.'); break;
    case 'expCsv': syncExportState(); dlFile(`${exportSlug()}-bom.csv`, generateCSV(), 'text/csv;charset=utf-8'); notice('CSV BOM diunduh.'); break;
    case 'saveJson': dlFile(`${exportSlug()}.shelter.json`, JSON.stringify({ version:'6.3', design: state }, null, 2), 'application/json'); notice('JSON proyek diunduh.'); break;
    case 'loadJson': $('loadFile').click(); break;
    case 'runQA': {
      const box=$('qaResults');
      if(box)box.textContent='Memeriksa tujuh model dan berkas ekspor…';
      setTimeout(()=>{try{runQASuite()}catch(e){if(box)box.textContent='Uji berhenti: '+e.message}},40);
      break;
    }
  }
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-do]');
  if (btn) { handleAction(btn.dataset.do); return; }
  const st = e.target.closest('[data-step]');
  if (st) {
    const [key, dir] = st.dataset.step.split(':');
    const step = BOUNDS[key]?.[2] ?? 1;
    pushUndo();
    setVal(key, getVal(key) + Number(dir) * step);
    solve(state, true); scheduleSave(); renderAll(true);
  }
});

let dragRaf = 0;
document.addEventListener('pointerdown', e => {
  if (e.target.matches('[data-rng]')) {
    ui.dragActive = true;
    txSnapshot = JSON.stringify(state);
  }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset.rng) {
    if(!ui.dragActive)pushUndo();
    const key = el.dataset.rng;
    setVal(key, el.value);
    const numEl = $('n_' + key); if (numEl) numEl.value = getVal(key);
    const b = BOUNDS[key]; if (b) el.style.setProperty('--pct', clamp((getVal(key)-b[0])/(b[1]-b[0])*100,0,100) + '%');
    // Defer heavy polygon nesting during active drag; update 3D & fast geometry via rAF!
    cancelAnimationFrame(dragRaf);
    dragRaf = requestAnimationFrame(() => {
      solve(state, !ui.dragActive);
      renderCaption(); renderMetrics();
      if (ui.tab === 'design' || ui.tab === 'fit') draw3D();
    });
  } else if (el.dataset.num) {
    // Focus-safe: do NOT rebuild controls DOM while typing inside input!
    if(!el.dataset.before) el.dataset.before=JSON.stringify(state);
    const key = el.dataset.num;
    if (el.value === '') return;
    setVal(key, el.value);
    const rng = $('r_' + key);
    if (rng && BOUNDS[key]) {
      rng.value = getVal(key);
      rng.style.setProperty('--pct', clamp((getVal(key)-BOUNDS[key][0])/(BOUNDS[key][1]-BOUNDS[key][0])*100,0,100) + '%');
    }
    solve(state, true); scheduleSave();
    renderCaption(); renderMetrics();
    if (ui.tab === 'design' || ui.tab === 'fit') draw3D();
  }
});
const finishDrag = () => {
  if (!ui.dragActive) return;
  ui.dragActive = false; cancelAnimationFrame(dragRaf);
  if (txSnapshot && txSnapshot !== JSON.stringify(state)) pushUndo(txSnapshot);
  txSnapshot = null;
  solve(state, true); scheduleSave();
  renderAll(false);
};
document.addEventListener('pointerup', finishDrag);
document.addEventListener('pointercancel', finishDrag);
document.addEventListener('touchcancel', finishDrag);

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.shoulder) {
    const v = Number(el.value);
    if (Number.isFinite(v) && v >= 25 && v <= 70) { pushUndo(); state.fit.shoulder = v; solve(state, false); scheduleSave(); }
    renderControls(); draw3D();
  } else if (el.dataset.chk) {
    pushUndo();
    const k = el.dataset.chk;
    if (k === 'fit_packOn') state.fit.packOn = el.checked;
    else state[k] = el.checked;
    solve(state, true); scheduleSave(); renderAll(true);
  } else if (el.dataset.fab) {
    pushUndo();
    const role = el.dataset.fab;
    applyFabric(state, role, Number(el.value));
    state[role + 'Price'] = FABRICS[Number(el.value)][3];
    solve(state, true); scheduleSave(); renderAll(false);
  } else if (el.dataset.price) {
    pushUndo();
    setVal(el.dataset.price, el.value === '' ? null : Number(el.value));
    solve(state, false); scheduleSave(); renderAll(false);
  } else if (el.dataset.ui) {
    if (el.dataset.ui === 'patScale') { const n = Number(el.value); if (Number.isFinite(n) && n >= 1 && n <= 100) ui.patScale = Math.round(n); }
    else ui[el.dataset.ui] = el.value;
    renderSheet();
  } else if (el.dataset.num) {
    if(el.dataset.before && el.dataset.before!==JSON.stringify(state))pushUndo(el.dataset.before);
    delete el.dataset.before; el.value=getVal(el.dataset.num);
    solve(state, true); scheduleSave(); renderAll(false);
  }
});

$('loadFile').addEventListener('change', async e => {
  const file = e.target.files?.[0]; e.target.value = '';
  if (!file) return;
  try {
    const txt = await file.text();
    lastMigrationMsg = '';
    const nextState = migrateRawProject(txt); // Strict validation BEFORE overwriting active state!
    pushUndo();
    state = nextState;
    solve(state, true); scheduleSave(); renderAll(true);
    notice(lastMigrationMsg || 'Proyek JSON berhasil dimuat.');
  } catch (err) {
    notice('Gagal memuat JSON (proyek aktif tidak diubah): ' + err.message, 5000);
  }
});

// 3D Orbit / Pan / Pinch-Zoom Interaction
(() => {
  const cv = $('canvas');
  const ptrs = new Map();
  let lastPinch = 0;
  cv.addEventListener('pointerdown', e => {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    const prev = ptrs.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      if (e.shiftKey) { cam.panX += dx; cam.panY += dy; }
      else { cam.yaw += dx * 0.008; cam.pitch = clamp(cam.pitch + dy * 0.008, -0.35, 1.48); }
      draw3D();
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (lastPinch > 0) { cam.zoom = clamp(cam.zoom * (d / lastPinch), 0.4, 3.2); draw3D(); }
      lastPinch = d;
    }
  });
  const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) lastPinch = 0; };
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 0.92 : 1.09), 0.4, 3.2);
    draw3D();
  }, { passive: false });
})();

window.addEventListener('resize', () => { if (ui.tab === 'design' || ui.tab === 'fit') requestAnimationFrame(draw3D); });
window.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches('input,textarea')) {
    e.preventDefault(); e.shiftKey ? doRedo() : doUndo();
  }
});

