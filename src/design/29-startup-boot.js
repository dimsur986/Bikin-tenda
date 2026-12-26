/* ----- 21. STARTUP BOOT ----- */
window.onload = function () {
  try {
    const saved = localStorage.getItem(STORE_KEY) || localStorage.getItem('shelter-studio-v5.1');
    for(const key of [LIB_KEY,CAM_KEY,BAK_KEY]){
      const old = localStorage.getItem(key.replace('v5.2','v5.1'));
      if(old && !localStorage.getItem(key)) localStorage.setItem(key,old);
    }
    if (saved) state = migrateRawProject(saved);
    const savedCam = localStorage.getItem(CAM_KEY);
    if (savedCam) {
      const c = JSON.parse(savedCam);
      if (Number.isFinite(c.yaw) && Number.isFinite(c.pitch) && Number.isFinite(c.zoom)) cam = c;
    }
  } catch (e) {
    state = preset('pt', 1);
  }
  solve(state, true);
  renderAll(true);
  $('savedDot')?.classList.remove('warn');
  $('savedText').textContent = lastMigrationMsg || 'Siap (lokal)';
};
