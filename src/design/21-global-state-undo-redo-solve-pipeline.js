/* ----- 13. GLOBAL STATE, UNDO/REDO & SOLVE PIPELINE ----- */
const STORE_KEY = 'shelter-studio-v5.2';
const BAK_KEY   = 'shelter-studio-v5.2-bak';
const LIB_KEY   = 'shelter-studio-v5.2-lib';
const CAM_KEY   = 'shelter-studio-v5.2-cam';

const DEFAULT_CAM = { yaw: -0.44, pitch: 0.25, zoom: 1.0, panX: 0, panY: 0 };
let state = preset('pt', 1);
let cam = { ...DEFAULT_CAM };
let ui = {
  tab: 'design',
  selPart: null,
  nestMat: 'fly',
  dark: false,
  doorOpen: 0.45, // matches open front mesh/floor view!
  show: { inner: true, net: true, guys: true, pegs: true, floor: true, person: true, pack: false, dims: true, labels: true, shadow: true },
  patMode: 'stitch',
  patScale: 10,
  pdfPaper: 'A4',
  sheetSnap: 'half',
  full3D: false,
  dragActive: false,
  dirtySolve: false
};
let D = null; // Latest solved design cache
let undoStack = [], redoStack = [];
let txSnapshot = null;
let saveTimer = null, noticeTimer = null;

function buildPatternChecksum(s, parts) {
  const sig = parts.map(p => `${p.id}:${p.qty}:${round3(p.w)}:${round3(p.h)}:${round4(p.stitchArea)}:${round4(p.cutArea)}`).join('|');
  let h = 2166136261;
  for (let i = 0; i < sig.length; i++) { h ^= sig.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

function solve(s = state, runNesting = true) {
  const ptGeo = s.model === 'pt' ? buildProTrailGeometry(s) : null;
  const parts = generatePatterns(s, ptGeo);
  const seamAnalysis = computeSeamAnalysis(parts);

  let nesting = D?.nesting || {};
  if (runNesting || !D) {
    nesting = {};
    for (const role of Object.keys(FABRIC_ROLES)) {
      if (parts.some(p => p.mat === role)) {
        nesting[role] = nestMaterial(parts, role, s[role + 'Width'] || 150, s.gap, !!s[role + 'Rot'], s[role + 'Flip'] === true);
      }
    }
  }
  const fit = evaluateHumanFit(s, ptGeo);
  const hw = computeHardwareAndCost(s, ptGeo, parts, nesting);
  const validation = validateConstruction(s, parts, ptGeo, seamAnalysis, nesting, fit, hw);
  const checksum = buildPatternChecksum(s, parts);

  const floorArea = s.model === 'pt' ? ptGeo.floorArea : (s.floor ? (s.FL * s.FW) / 1e4 * (s.model === 'p' ? s.n : 1) : 0);
  const vestArea = s.model === 'pt' ? ptGeo.vestibuleArea : fit.vestArea;
  const footprintArea = s.model === 'pt' ? ptGeo.flyFootprintArea : (s.L * s.W) / 1e4;

  D = {
    s: structuredClone(s), ptGeo, parts, seamAnalysis, nesting, fit, hw, validation,
    checksum, floorArea, vestArea, footprintArea,
    totalHeight: s.model === 'pt' ? ptGeo.O.A[1] : s.H,
    isPartial: !runNesting
  };
  ui.dirtySolve = !runNesting;
  if (ui.selPart && !parts.some(p => p.id === ui.selPart)) ui.selPart = parts[0]?.id || null;
  if (!ui.selPart && parts.length) ui.selPart = parts[0].id;
  if (!nesting[ui.nestMat]) ui.nestMat = Object.keys(nesting)[0] || 'fly';
  return D;
}

function pushUndo(snap = null) {
  undoStack.push(snap || JSON.stringify(state));
  if (undoStack.length > 40) undoStack.shift();
  redoStack = [];
}
function doUndo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(state));
  state = cleanState(JSON.parse(undoStack.pop()));
  solve(state, true); scheduleSave(); renderAll(true); notice('Urungkan diterapkan.');
}
function doRedo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(state));
  state = cleanState(JSON.parse(redoStack.pop()));
  solve(state, true); scheduleSave(); renderAll(true); notice('Ulangi diterapkan.');
}
function scheduleSave() {
  const dot = $('savedDot'), txt = $('savedText');
  if (dot) dot.classList.add('warn');
  if (txt) txt.textContent = 'Menyimpan…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const payload = JSON.stringify({ version: '6.3', savedAt: Date.now(), design: state });
      const prev = localStorage.getItem(STORE_KEY);
      if (prev) localStorage.setItem(BAK_KEY, prev);
      localStorage.setItem(STORE_KEY, payload);
      localStorage.setItem(CAM_KEY, JSON.stringify(cam));
      if (dot) dot.classList.remove('warn');
      if (txt) txt.textContent = 'Tersimpan lokal';
    } catch (e) {
      if (txt) txt.textContent = 'Penyimpanan penuh';
    }
  }, 450);
}
function notice(msg, ms = 2800) {
  const el = $('notice'); if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.hidden = true; }, ms);
}

