/* ----- 18. DIALOGS (NO alert()/confirm()!), LIBRARY & GUIDE ----- */
function openDialog(html) {
  const dlg = $('dialog'); dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
}
function closeDialog() { stopRakit(); const dlg = $('dialog'); if (dlg.open) dlg.close(); }

function openValModal() {
  const v = D.validation;
  openDialog(`
    <h2>Laporan Validasi • ${esc(v.label)}</h2>
    <p class="small" style="margin:4px 0 10px">Checksum pola: <b class="mono">${D.checksum}</b> • Sambungan wajib terverifikasi: <b>${D.seamAnalysis.verifiedCount}/${D.seamAnalysis.totalMandatory}</b></p>
    <div style="max-height:52vh;overflow-y:auto">
      ${v.issues.length ? v.issues.map(i => `<div class="note ${i.sev==='red'?'bad':'warn'}"><b>[${esc(i.cat)}]</b> ${esc(i.msg)}${i.fixHint?`<br><small>Perbaikan: ${esc(i.fixHint)}</small>`:''}</div>`).join('') : '<div class="note ok">Tidak ada masalah ditemukan! Semua geometri, sambungan, dan nesting lolos verifikasi.</div>'}
    </div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-do="closeDialog">Tutup</button></div>
  `);
}

/* Kalibrasi regangan: hanya analisis, tidak mengubah pola, tidak disimpan. */
function stretchStrain(l0, l1) {
  if (![l0, l1].every(Number.isFinite) || l0 <= 0 || l1 <= 0) return null;
  const e = (l1 - l0) / l0;
  return Number.isFinite(e) ? e : null;
}
const matId = role => 'F' + state[role + 'Type'];
function freeLength(f) {
  const p = D.parts.find(x => x.id === f.rawPanelId), c = p && state.calib?.[matId(p.mat)];
  const pts = p && f.edgeIdx >= 0 ? edgePoints(p, f.edgeIdx) : null;
  const g = p?.grainline;
  if (!c || !pts || !g || g.length < 2) return null;
  const dx = g[g.length - 1][0] - g[0][0], dy = g[g.length - 1][1] - g[0][1], d = Math.hypot(dx, dy);
  if (!(d > 0)) return null;
  const ux = dx / d, uy = dy / d;
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1];
    total += Math.hypot((x * ux + y * uy) / (1 + c.ew), (y * ux - x * uy) / (1 + c.ef));
  }
  return total;
}
function kompRows() {
  syncExportState();
  const sum = fr => fr.reduce((a, f) => { const l = freeLength(f); return a === null || l === null ? null : a + l; }, 0);
  return D.seamAnalysis.pairs.map(p => ({ p, a: sum(p.fragsA), b: sum(p.fragsB) }));
}
/* Kompensasi: selalu diturunkan dari pola nominal (D.parts tidak diubah). */
function compParts() {
  syncExportState();
  const done = [], kept = [];
  const parts = D.parts.map(src => {
    const c = state.calib?.[matId(src.mat)], g = src.grainline;
    const keep = why => { kept.push(src.id + ': ' + why); return structuredClone(src); };
    if (!c) return keep('bahan belum dikalibrasi');
    if (c.ew > .05 || c.ef > .05) return keep('regangan di atas 5%, di luar batas metode ini');
    const d = g && g.length > 1 ? v2.dist(g[0], g[g.length - 1]) : 0;
    if (!(d > 0)) return keep('arah serat tidak tersedia');
    const ux = (g[g.length - 1][0] - g[0][0]) / d, uy = (g[g.length - 1][1] - g[0][1]) / d;
    const T = q => { const x = (q[0] * ux + q[1] * uy) / (1 + c.ew), y = (q[1] * ux - q[0] * uy) / (1 + c.ef); return [x * ux - y * uy, x * uy + y * ux]; };
    const walk = o => Array.isArray(o) ? (o.length === 2 && o.every(Number.isFinite) ? T(o) : o.map(walk))
      : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)])) : o;
    const n = walk(src);
    if (hasSelfIntersection(n.cut)) return keep('kontur hasil tidak valid');
    const xs = n.cut.map(q => q[0]), ys = n.cut.map(q => q[1]), area = 1 / ((1 + c.ew) * (1 + c.ef));
    n.w = Math.max(...xs) - Math.min(...xs); n.h = Math.max(...ys) - Math.min(...ys);
    n.cutArea = src.cutArea * area; n.stitchArea = src.stitchArea * area;
    n.name = src.name + ' [KOMPENSASI]';
    done.push(src.id);
    return n;
  });
  return { parts, done, kept };
}
function easeRows() {
  return kompRows().map(r => {
    const known = r.a !== null && r.b !== null;
    const diff = known ? Math.abs(r.a - r.b) : r.p.compDiff;
    const advice = !(diff > .8) ? '' : `Alternatif tanpa kompensasi: pakai panel NOMINAL untuk pasangan ini (jangan campur dengan potongan terkompensasi), lalu potong pita penstabil yang tidak melar sepanjang ${fmt(r.p.lenA, 1)} cm. Jahit kedua panel ke pita itu dengan tanda tengah dan seperempat saling bertemu. Uji dulu pada kain contoh.`;
    return { p: r.p, a: r.a, b: r.b, diff, known, advice };
  }).sort((x, y) => (y.diff || 0) - (x.diff || 0));
}
function openKomp() {
  const rows = easeRows(), c = compParts(), f = v => v === null ? '?' : fmt(v, 2);
  openDialog(`<h2>Kompensasi Pola</h2>
    <p class="small"><b>Nominal</b>: tombol ekspor biasa. <b>Analisis</b>: daftar di bawah. <b>Terkompensasi</b>: paket terpisah untuk sampel uji.</p>
    <p class="small">${c.done.length} panel dikompensasi, ${c.kept.length} tetap nominal. Easing = selisih panjang potong sisi A dan B yang harus diratakan saat menjahit.</p>
    <div style="max-height:40vh;overflow:auto">${rows.filter(r => r.diff > .15).map(r => `<div class="note ${r.diff > .8 ? 'warn' : 'gray'}"><b>${esc(r.p.a)} ke ${esc(r.p.b)}</b><br>Target ${f(r.p.lenA)} cm. Potong A ${f(r.a)}, B ${f(r.b)} cm. ${r.known ? 'Easing' : 'Perkiraan selisih regangan (data bawaan)'} ${f(r.diff)} cm.${r.advice ? '<br>' + esc(r.advice) : ''}</div>`).join('') || '<p>Tidak ada selisih di atas 0,15 cm.</p>'}</div>
    <div class="row" style="justify-content:space-between;margin-top:10px"><button type="button" class="btn" data-do="calib">Isi data bahan</button><button type="button" class="btn acc" style="min-height:44px" onclick="doExpKomp()" ${c.done.length ? '' : 'disabled'}>Unduh paket terkompensasi</button></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-do="closeDialog">Tutup</button></div>`);
}
async function doExpKomp() {
  syncExportState();
  const gate = checkExportGate(D.parts, 'ready');
  if (!gate.allowed) return showBlockedExportDialog(gate);
  const c = compParts();
  if (!c.done.length) return notice('Belum ada panel yang dapat dikompensasi.');
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, pre = 'PROTOTIPE-KOMPENSASI-';
  const files = [
    [pre + 'pola.svg', generatePatternSVG(c.parts, 1, true)],
    [pre + 'pola.dxf', generateDXF(dxfItems(c.parts), 1, true)],
    [pre + 'pola-A4-1-1.pdf', generatePatternPDF(c.parts, { mode: 'tiled', paper: 'A4', scale: 1 }, true)],
    [pre + 'easing-jahitan.csv', [['Sisi A','Sisi B','Target cm','Potong A cm','Potong B cm','Easing/selisih cm','Data kalibrasi','Saran'],
      ...easeRows().map(r => [r.p.a, r.p.b, r.p.lenA.toFixed(2), r.a?.toFixed(2), r.b?.toFixed(2), r.diff?.toFixed(2), r.known ? 'ada' : 'belum', r.advice])].map(r => r.map(q).join(',')).join('\n')],
    [pre + 'laporan.txt', ['Untuk sampel uji. Belum diverifikasi fisik.', 'Rumus: potong = target / (1 + regangan), menurut arah serat tiap panel. Diagonal tidak dihitung.',
      'Seam allowance ikut terskala (maksimal sekitar 5%). Berat dan biaya di aplikasi tetap nominal.', 'Dikompensasi: ' + c.done.join(', '), 'Tetap nominal:', ...c.kept,
      'Bahan: ' + JSON.stringify(state.calib)].join('\n')]
  ];
  for (const mat of Object.keys(D.nesting)) {
    const nest = nestMaterial(c.parts, mat, state[mat + 'Width'] || 150, state.gap, !!state[mat + 'Rot'], state[mat + 'Flip'] === true);
    if (nest.verifyOk && !(nest.unplaced > 0)) files.push([`${pre}rol-${mat}.svg`, generatePatternSVG(c.parts.filter(x => x.mat === mat), 1, true, nest)]);
  }
  dlFile(`${pre}${exportSlug()}.zip`, await makeZip(files));
  notice('Paket terkompensasi diunduh.');
}

function openCalib() {
  const f = (id, label, val = '') => `<label class="small">${label}<input id="${id}" type="number" step="any" inputmode="decimal" value="${val}" style="display:block;width:100%;min-height:44px"></label>`;
  openDialog(`<h2>Kalibrasi Regangan Kain</h2>
    <label class="small">Bahan yang diuji<select id="cMat" style="display:block;width:100%;min-height:44px">${[...new Set(D.parts.map(p => p.mat))].map(m => `<option>${esc(m)}</option>`).join('')}</select></label>
    <button type="button" class="btn" data-do="kompPreview" style="min-height:44px">Pratinjau kompensasi</button>
    <p class="small">Isi dari uji kain contoh. Panjang dalam cm, beban dalam kg. Pola tidak diubah.</p>
    ${f('cW0','Panjang serat: awal')}${f('cW1','Panjang serat: saat dibebani')}
    ${f('cF0','Lebar: awal')}${f('cF1','Lebar: saat dibebani')}
    ${f('cB0','Diagonal: awal')}${f('cB1','Diagonal: saat dibebani')}
    ${f('cLoad','Beban uji (kg)')}${f('cTarget','Target panjang terbebani (cm, opsional)')}
    <label class="small">Kondisi<select id="cWet" style="display:block;width:100%;min-height:44px"><option>kering</option><option>basah</option></select></label>
    <div id="cOut" class="note gray" aria-live="polite">Belum dihitung.</div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-do="closeDialog">Tutup</button><button type="button" class="btn acc" data-do="calibRun">Hitung</button></div>`);
}
function runCalib() {
  const num = id => $(id).value.trim() === '' ? NaN : Number($(id).value);
  const load = num('cLoad'), target = num('cTarget');
  if (!(load > 0)) { $('cOut').textContent = 'Beban uji harus lebih dari 0.'; return; }
  const rows = [['Panjang serat','cW'],['Lebar','cF'],['Diagonal','cB']].map(([name, k]) => {
    const e = stretchStrain(num(k+'0'), num(k+'1'));
    if (e === null) return `${name}: data belum lengkap atau tidak valid`;
    const free = target > 0 ? `, panjang bebas ${fmt(target / (1 + e), 2)} cm` : '';
    return `${name}: regangan ${fmt(e * 100, 2)}%${free}`;
  });
  const ew = stretchStrain(num('cW0'), num('cW1')), ef = stretchStrain(num('cF0'), num('cF1')), mat = $('cMat').value;
  const valid = ew !== null && ef !== null && ew >= 0 && ef >= 0 && ew <= 1 && ef <= 1;
  if (valid) {
    const id = matId(mat);
    pushUndo();
    state.calib = { ...state.calib, [id]: { ew, ef, eb: stretchStrain(num('cB0'), num('cB1')), load, wet: $('cWet').value, date: new Date().toISOString().slice(0, 10) } };
    try { localStorage.setItem('shelter_calib_v62', JSON.stringify({ ...calibLib(), [id]: state.calib[id] })); } catch (e) {}
    scheduleSave();
  }
  $('cOut').textContent = `Beban ${load} kg, ${$('cWet').value}. ${rows.join('. ')}. ${valid ? 'Tersimpan untuk bahan ini.' : 'TIDAK disimpan: isi serat dan lebar, regangan 0–100%.'} Perkiraan satu arah saja, belum diuji jahit.`;
}

/* ZIP tanpa kompresi (metode store), tanpa dependensi. */
function crc32(b) {
  let c = -1;
  for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  return (c ^ -1) >>> 0;
}
async function makeZip(files) {
  const enc = new TextEncoder(), body = [], dir = [];
  let off = 0;
  for (const [name, content] of files) {
    const n = enc.encode(name), d = new Uint8Array(await new Blob([content]).arrayBuffer()), crc = crc32(d);
    const head = (size, sig, at) => {
      const v = new DataView(new ArrayBuffer(size));
      v.setUint32(0, sig, true); v.setUint16(at - 2, 20, true); v.setUint16(at, 0x800, true); v.setUint16(at + 6, 0x21, true);
      v.setUint32(at + 8, crc, true); v.setUint32(at + 12, d.length, true); v.setUint32(at + 16, d.length, true); v.setUint16(at + 20, n.length, true);
      return v;
    };
    const l = head(30, 0x04034b50, 6), c = head(46, 0x02014b50, 8);
    c.setUint16(4, 20, true); c.setUint32(42, off, true);
    body.push(l.buffer, n, d); dir.push(c.buffer, n);
    off += 30 + n.length + d.length;
  }
  const end = new DataView(new ArrayBuffer(22)), dirSize = dir.reduce((a, x) => a + x.byteLength, 0);
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, dirSize, true); end.setUint32(16, off, true);
  return new Blob([...body, ...dir, end.buffer], { type: 'application/zip' });
}
async function doExpZip() {
  syncExportState();
  const ready = checkExportGate(D.parts, 'ready').allowed;
  const draw = ready || checkExportGate(D.parts, 'proto').allowed;
  const pre = ready ? '' : 'PROTOTIPE-';
  const q = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const pairs = D.seamAnalysis.pairs;
  const files = [
    [pre + 'proyek.json', JSON.stringify(state, null, 2)],
    [pre + 'validasi.txt', [ready ? 'Lolos gerbang geometri. Belum diuji jahit fisik.' : 'PROTOTIPE - JANGAN DIPOTONG UNTUK PRODUKSI',
      'Checksum: ' + D.checksum, D.validation.label, ...D.validation.issues.map(i => `[${i.sev}] ${i.cat}: ${i.msg}`)].join('\n')]
  ];
  if (draw) files.push(
    [pre + 'ringkasan.pdf', generateSummaryPDF()],
    [pre + 'bom.csv', generateCSV()],
    [pre + 'daftar-potong.csv', cutListCsv()],
    [pre + `pola-1-${ui.patScale}.svg`, generatePatternSVG(D.parts, ui.patScale, !ready)],
    [pre + 'pasangan-jahit.csv', [['Kunci','Sisi A','Sisi B','Panjang A cm','Panjang B cm','Status','Catatan'],
      ...pairs.map(p => [p.key, p.a, p.b, p.lenA.toFixed(2), p.lenB.toFixed(2), p.status, p.reason])].map(r => r.map(q).join(',')).join('\n')]
  );
  if (draw) {
    for (const paper of ['A4', 'A3']) files.push([`${pre}pola-${paper}-tiled-1-1.pdf`, generatePatternPDF(D.parts, { mode: 'tiled', paper, scale: 1 }, !ready)]);
    files.push([`${pre}pola-1-1.dxf`, generateDXF(dxfItems(D.parts), 1, !ready)]);
  }
  files.push([pre + 'kalibrasi-material.json', JSON.stringify({ catatan: 'Uji sederhana, bukan uji laboratorium. Pola NOMINAL, tanpa kompensasi.',
    bahan: Object.keys(D.nesting).map(r => ({ peran: r, id: matId(r), data: state.calib?.[matId(r)] || 'belum dikalibrasi' })) }, null, 2)]);
  if (ready && D.validation.overall === 'yellow') files.push(['peringatan.txt', D.validation.issues.map(i => `[${i.sev}] ${i.cat}: ${i.msg}`).join('\n')]);
  const skipped = [];
  if (draw) for (const [mat, nest] of Object.entries(D.nesting)) {
    const role = D.parts.filter(p => p.mat === mat);
    if (!role.length) continue;
    const okReady = ready && checkExportGate(role, 'ready').allowed;
    if (!nest.verifyOk || nest.unplaced > 0 || (!okReady && !checkExportGate(role, 'proto').allowed)) { skipped.push(mat); continue; }
    files.push([`${okReady ? '' : 'PROTOTIPE-'}rol-${mat}-1-1.svg`, generatePatternSVG(role, 1, !okReady, nest)]);
  }
  if (skipped.length) files.push(['layout-tidak-dibuat.txt', 'Layout rol diblokir: ' + skipped.join(', ')]);
  if (draw && pairs.length) files.push([pre + 'panduan-jahit.pdf', rakitGuidePdf(ready)]);
  if (draw && pairs.length) files.push([pre + 'panduan-jahit.html', rakitGuideHtml(ready)]);
  if (draw && pairs.length) files.push(['05_Assembly/' + pre + 'urutan-rakit.csv', ['No,Tahap,A,B,Panjang A,Panjang B,Status', ...rakitSteps().map((x, i) => [i + 1, RAKIT_STAGES[x.stage], x.a, x.b, x.lenA.toFixed(1), x.lenB.toFixed(1), x.status].map(q).join(','))].join('\n')]);
  files.push(['09_Production/progres-rakit.json', JSON.stringify(r65Load(), null, 2)]);
  dlFile(`${pre}${exportSlug()}-paket.zip`, await makeZip(files));
  notice(draw ? 'Paket ZIP diunduh.' : 'Geometri belum bisa digambar. ZIP berisi JSON dan validasi saja.');
}

/* ===== V6.5 RAKIT STUDIO: hanya membaca D, tidak mengubah desain ===== */
const R65={i:0,k:0,yaw:0,pit:.35,sel:null,hide:new Set(),t:null,sp:1};
const R65KEY='shelter_v65_rakit';
const ST65=['Belum dimulai','Sedang dikerjakan','Selesai','Perlu diperbaiki','Dilewati'];
function r65Load(){let d={};try{d=JSON.parse(localStorage.getItem(R65KEY))||{}}catch{} d.steps||={};d.cfg={rows:2,factor:2.8,speed:1,prep:5,rate:0,...d.cfg};return d}
function r65Save(d){try{localStorage.setItem(R65KEY,JSON.stringify(d))}catch{notice('Progres gagal disimpan.')}}
const r65Id=s=>`${state.name}|${state.model}|${s.key}`;
const r65Sig=s=>[s.lenA,s.lenB,...[...s.fragsA,...s.fragsB].map(f=>f.label)].map(v=>typeof v==='number'?v.toFixed(1):v).join('/');
const r65Stale=(rec,s)=>!!rec?.sig&&rec.sig!==r65Sig(s);
function r65Est(steps,c){const m=steps.reduce((a,s)=>a+Math.max(s.lenA,s.lenB),0)/100;
  const h=(m*c.rows/Math.max(.1,c.speed)+steps.length*c.prep)/60;return{m,thread:m*c.rows*c.factor,h,cost:h*c.rate}}
function r65Draw(){
  const cv=$('r65cv');if(!cv)return;const g=cv.getContext('2d'),W=cv.width=cv.clientWidth*2,H=cv.height=cv.clientHeight*2;
  const steps=rakitSteps(),ids=s=>s?[...s.fragsA,...s.fragsB].map(f=>f.rawPanelId):[];
  const act=ids(steps[R65.i]),done=new Set(steps.slice(0,R65.i).flatMap(ids));
  const P=D.parts.filter(p=>p.p3),all=P.flatMap(p=>p.p3);
  if(!all.length){g.fillStyle='#64748b';g.font='28px system-ui';g.fillText('Posisi 3D per panel belum tersedia untuk model ini.',20,60);g.fillText('Gunakan gambar pola di bawah.',20,100);return}
  const span=(pts,a)=>Math.max(...pts.map(v=>v[a]))-Math.min(...pts.map(v=>v[a]));
  const fl=P.filter(p=>p.mat==='floor').flatMap(p=>p.p3),base=fl.length?fl:all;
  const up=[0,1,2].sort((a,b)=>span(base,a)-span(base,b))[0],hz=[0,1,2].filter(a=>a!==up).sort((a,b)=>span(all,b)-span(all,a));
  const mid=[0,1,2].map(a=>(Math.max(...all.map(v=>v[a]))+Math.min(...all.map(v=>v[a])))/2);
  const top=all.reduce((m,v)=>v[up]>m[up]?v:m),dir=top[hz[0]]>=mid[hz[0]]?1:-1;
  const cy=Math.cos(R65.yaw),sy=Math.sin(R65.yaw),cp=Math.cos(R65.pit),sp=Math.sin(R65.pit);
  const faces=P.filter(p=>!R65.hide.has(p.id)).map(p=>{
    const c=[0,1,2].map(a=>p.p3.reduce((s,v)=>s+v[a],0)/p.p3.length),off=c.map((v,a)=>(v-mid[a])*R65.k*1.3);
    const q=p.p3.map(v=>{const x=(v[hz[0]]+off[hz[0]]-mid[hz[0]])*dir,y=v[up]+off[up]-mid[up],z=(v[hz[1]]+off[hz[1]]-mid[hz[1]])*dir;
      const x1=x*cy+z*sy,z1=z*cy-x*sy;return[x1,y*cp-z1*sp,z1*cp+y*sp]});
    return{p,q,z:q.reduce((s,v)=>s+v[2],0)/q.length}}).sort((a,b)=>a.z-b.z);
  const sc=Math.min(W,H*1.6)/(Math.max(...[0,1,2].map(a=>span(all,a)))*(1.15+R65.k*1.4));
  const col={fly:'#0f766e',floor:'#475569',net:'#94a3b8',solid:'#b45309',rein:'#be123c'};
  for(const f of faces){const on=act.includes(f.p.id),sel=R65.sel===f.p.id;
    g.beginPath();f.q.forEach((v,j)=>g[j?'lineTo':'moveTo'](W/2+v[0]*sc,H/2-v[1]*sc));g.closePath();
    g.globalAlpha=sel||on?.9:done.has(f.p.id)?.6:.2;g.fillStyle=sel?'#2563eb':on?'#ea580c':col[f.p.mat]||'#64748b';g.fill();
    g.globalAlpha=1;g.strokeStyle=on?'#c2410c':'#64748b';g.lineWidth=on?5:1.5;g.stroke()}
}
function r65Stop(){clearInterval(R65.t);R65.t=null}
function r65Info(){const p=D.parts.find(x=>x.id===R65.sel);return p?`<b>${esc(p.id)}</b> ${esc(p.name)} · ${esc(p.mat)} · ${p.qty} lbr · ${fmt(p.w,1)} × ${fmt(p.h,1)} cm`:'Pilih panel untuk detail.'}
function r65Render(){
  const el=$('r65');if(!el)return;const steps=rakitSteps(),d=r65Load(),c=d.cfg;
  if(!steps.length){el.innerHTML='<p>Model ini tidak punya pasangan jahit.</p><button data-r="close">Tutup</button>';return}
  R65.i=clamp(R65.i,0,steps.length-1);const s=steps[R65.i],rec=d.steps[r65Id(s)]||{},e=r65Est(steps,c);
  const fin=steps.filter(x=>{const r=d.steps[r65Id(x)];return r?.st===2&&!r65Stale(r,x)}).length;
  const num=(k,l)=>`<label>${l}<input type="number" min="0" step="any" data-c="${k}" value="${c[k]}"></label>`;
  el.innerHTML=`<div class="r65top"><button data-r="close">Tutup</button><b>Langkah ${R65.i+1}/${steps.length}</b><button data-r="wake">Layar tetap nyala</button></div>
  <canvas id="r65cv" aria-label="Tampilan 3D perakitan"></canvas>
  <label>Jarak urai ${Math.round(R65.k*100)}% (tampilan saja)<input type="range" id="r65k" max="100" value="${R65.k*100}"></label>
  <input type="range" id="r65i" max="${steps.length-1}" value="${R65.i}" aria-label="Timeline">
  <div class="r65row"><button data-r="prev">Sebelumnya</button><button data-r="play">${R65.t?'Jeda':'Putar'}</button><button data-r="next">Berikutnya</button>
  <select id="r65sp" aria-label="Kecepatan">${[.25,.5,1,1.5,2].map(v=>`<option value="${v}"${v===R65.sp?' selected':''}>${v}×</option>`).join('')}</select></div>
  <h2>${esc(RAKIT_STAGES[s.stage])}: ${esc(s.a)} ke ${esc(s.b)}</h2>
  ${[...s.fragsA,...s.fragsB].some(f=>!D.parts.find(p=>p.id===f.rawPanelId)?.p3)?'<p>Sebagian panel langkah ini (hasil split atau tanpa koordinat) tidak tampil di 3D; lihat gambar pola.</p>':''}
  <p>Panjang ${fmt(s.lenA,1)} / ${fmt(s.lenB,1)} cm.${s.status==='green'?'':' <strong>Periksa: '+esc(s.reason)+'</strong>'}</p>
  <div class="r65row">${[...s.fragsA,...s.fragsB].map(rakitPanel).join('')}</div>
  <div class="r65row">${[...new Set([...s.fragsA,...s.fragsB].map(f=>f.rawPanelId))].map(id=>`<button data-r="sel" data-id="${esc(id)}">${esc(id)}</button>`).join('')}<button data-r="hide">Sembunyikan/tampilkan</button><button data-r="all">Tampilkan semua</button></div>
  <p id="r65info">${r65Info()}</p>
  <h3>Pekerjaan fisik: ${fin}/${steps.length} selesai</h3><progress max="${steps.length}" value="${fin}"></progress>
  ${r65Stale(rec,s)?'<p><strong>Desain berubah. Periksa ulang langkah ini.</strong></p>':''}
  <label>Status<select id="r65st">${ST65.map((v,j)=>`<option value="${j}"${j===(rec.st||0)?' selected':''}>${v}</option>`).join('')}</select></label>
  <label>Catatan / alasan dilewati<textarea id="r65n">${esc(rec.note||'')}</textarea></label>
  <details><summary>Estimasi benang dan waktu (asumsi, belum diuji)</summary>
  ${num('rows','Baris jahitan')}${num('factor','Meter benang per meter baris')}${num('speed','Kecepatan efektif (m/menit)')}${num('prep','Persiapan per langkah (menit)')}${num('rate','Tarif per jam (Rp)')}
  <p>Jahitan ${fmt(e.m,1)} m · benang ${fmt(e.thread,0)} m · ${fmt(e.h,1)} jam · tenaga kerja Rp ${Math.round(e.cost).toLocaleString('id-ID')}</p></details>
  <button data-r="json">Ekspor progres JSON</button>`;
  r65Draw();
}
function r65Put(){const s=rakitSteps()[R65.i],d=r65Load(),h=d.steps[r65Id(s)]||{log:[]};const st=+$('r65st').value;
  d.steps[r65Id(s)]={st,note:$('r65n').value,sig:r65Sig(s),at:new Date().toISOString(),log:[...(h.log||[]),{st,at:Date.now()}].slice(-20)};r65Save(d)}
function openStudio65(){
  if($('r65'))return;syncExportState();const el=document.createElement('div');el.id='r65';el.setAttribute('role','dialog');document.body.appendChild(el);
  let drag=null;
  el.onclick=ev=>{const b=ev.target.closest('[data-r]');if(!b)return;const a=b.dataset.r;
    if(a==='close'){r65Stop();el.remove();return}
    if(a==='wake'){(navigator.wakeLock?navigator.wakeLock.request('screen').then(()=>notice('Layar tetap menyala.')):Promise.reject()).catch(()=>notice('Wake Lock tidak didukung.'));return}
    if(a==='json'){dlFile(`${exportSlug()}-progres-rakit.json`,JSON.stringify(r65Load(),null,2));return}
    if(a==='prev'){r65Stop();R65.i--}if(a==='next'){r65Stop();R65.i++}
    if(a==='play'){if(R65.t)r65Stop();else R65.t=setInterval(()=>{if(!$('r65')||document.hidden||R65.i>=rakitSteps().length-1)r65Stop();else R65.i++;r65Render()},2500/R65.sp)}
    if(a==='sel')R65.sel=b.dataset.id;if(a==='hide'&&R65.sel)R65.hide.has(R65.sel)?R65.hide.delete(R65.sel):R65.hide.add(R65.sel);if(a==='all')R65.hide.clear();
    r65Render()};
  el.oninput=ev=>{if(ev.target.id==='r65k'){R65.k=ev.target.value/100;ev.target.parentNode.firstChild.textContent=`Jarak urai ${ev.target.value}% (tampilan saja)`;r65Draw()}};
  el.onchange=ev=>{const t=ev.target;
    if(t.id==='r65i'){r65Stop();R65.i=+t.value}else if(t.id==='r65sp'){R65.sp=+t.value;r65Stop()}
    else if(t.id==='r65st'||t.id==='r65n')r65Put();else if(t.dataset.c){const d=r65Load();d.cfg[t.dataset.c]=Math.max(0,+t.value||0);r65Save(d)}else return;r65Render()};
  el.onpointerdown=ev=>{if(ev.target.id==='r65cv'){drag=[ev.clientX,ev.clientY];ev.target.setPointerCapture(ev.pointerId)}};
  el.onpointermove=ev=>{if(!drag)return;R65.yaw+=(ev.clientX-drag[0])*.01;R65.pit=clamp(R65.pit+(ev.clientY-drag[1])*.01,-1.4,1.4);drag=[ev.clientX,ev.clientY];r65Draw()};
  el.onpointerup=el.onpointercancel=()=>drag=null;
  r65Render();
}

/* Mode Rakit: ilustrasi pasangan jahit dari data panel aktif, bukan simulasi fisika. */
const RAKIT_STAGES = ['Satukan potongan panel', 'Penguat', 'Ritsleting', 'Lantai / bathtub', 'Inner', 'Flysheet'];
function rakitStage(s) {
  const frags = [...s.fragsA, ...s.fragsB], mats = frags.map(f => D.parts.find(p => p.id === f.rawPanelId)?.mat);
  if (new Set(frags.map(f => f.originPanelId)).size === 1 && frags.some(f => f.isSplit)) return 0;
  if (mats.includes('rein')) return 1;
  if (frags.some(f => f.func === 'zip')) return 2;
  if (mats.includes('floor')) return 3;
  if (mats.includes('net') || mats.includes('solid')) return 4;
  return 5;
}
function rakitSteps() {
  return D.seamAnalysis.pairs.map(p => ({ ...p, stage: rakitStage(p) })).sort((a, b) => a.stage - b.stage);
}
function rakitFinal() {
  const h = D.hw;
  return [`Pasang ${h.guyCount} tali guyline (total ${fmt(h.guyTotalM, 1)} m) pada titik penguat.`,
    `Siapkan ${h.pegCount} pasak dan ${h.poleCount} tiang.`,
    'Dirikan tenda, periksa tegangan, ritsleting dan seluruh jahitan.',
    'Lakukan seam sealing sesuai jenis kain, lalu uji semprot air.'];
}
function edgePoints(part, idx) {
  const e = (part.edges || []).find(x => x.idx === idx);
  return e?.path || null;
}
function rakitPanel(f) {
  const p = D.parts.find(x => x.id === f.rawPanelId);
  if (!p || p.invalidCoords || !p.stitch?.length) return `<p class="small">${esc(f.label)}: gambar tidak tersedia.</p>`;
  const pad = Math.max(p.w, p.h) * .1 + 4, w = Math.max(p.w, p.h) * .012 + .3, pts = edgePoints(p, f.edgeIdx);
  return `<figure style="margin:0;flex:1;min-width:0"><svg viewBox="${-pad} ${-pad} ${p.w + 2 * pad} ${p.h + 2 * pad}" style="width:100%;height:22vh;background:#fff" role="img" aria-label="Panel ${esc(f.label)}">
    <polygon points="${ptsStr(p.stitch)}" fill="none" stroke="#777" stroke-width="${w / 2}"/>
    ${pts ? `<polyline points="${ptsStr(pts)}" fill="none" stroke="#d62828" stroke-width="${w * 2}"/><circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${w * 2.5}" fill="#111"/>` : ''}
    ${(p.notches || []).filter(t => t.edgeIdx === f.edgeIdx).map(t => `<line class="nt" x1="${t.p1[0]}" y1="${t.p1[1]}" x2="${t.p2[0]}" y2="${t.p2[1]}" stroke="#1d4ed8" stroke-width="${w * 1.5}"/>`).join('')}
  </svg><figcaption class="small">${esc(f.label)}, ${esc(p.name)}</figcaption></figure>`;
}
let rakitTimer = null;
function stopRakit() { clearInterval(rakitTimer); rakitTimer = null; }
function playRakit(k) {
  if (rakitTimer) { stopRakit(); openRakit(k); return; }
  const last = rakitSteps().length - 1;
  let i = k >= last ? 0 : k;
  rakitTimer = setInterval(() => {
    if (!$('dialog').open) return stopRakit();
    if (++i >= last) stopRakit();
    openRakit(i);
  }, 2500);
  openRakit(i);
}
function openRakit(i) {
  syncExportState();
  const steps = rakitSteps();
  if (!steps.length) { openDialog('<h2>Mode Rakit</h2><p>Model ini tidak punya pasangan jahit.</p><button type="button" class="btn" data-do="closeDialog">Tutup</button>'); return; }
  const k = clamp(Number.isFinite(i) ? i : 0, 0, steps.length - 1), s = steps[k];
  const n = Math.max(s.fragsA.length, s.fragsB.length);
  const rows = Array.from({ length: n }, (_, j) => `<div style="display:flex;gap:6px">${[s.fragsA[j], s.fragsB[j]].map(f => f ? rakitPanel(f) : '<div style="flex:1"></div>').join('')}</div>`).join('');
  openDialog(`<h2>Mode Rakit: ${k + 1} dari ${steps.length}</h2>
    <p class="small"><b>${RAKIT_STAGES[s.stage]}.</b> ${esc(s.a)} disambung ke ${esc(s.b)}. Panjang ${fmt(s.lenA, 1)} / ${fmt(s.lenB, 1)} cm.</p>
    ${s.status === 'green' ? '' : `<div class="note ${s.status === 'red' ? 'bad' : 'warn'}">${esc(s.reason)}</div>`}
    ${rows}
    <p class="small">Garis merah: tepi yang dijahit. Garis biru: notch. Titik hitam: awal tepi pada gambar, bukan tanda pasangan. Urutan mengikuti aturan konstruksi umum, belum diuji jahit.</p>
    ${k === steps.length - 1 ? `<div class="note gray"><b>Setelah jahitan selesai:</b><br>${rakitFinal().map(esc).join('<br>')}</div>` : ''}
    <input type="range" min="0" max="${steps.length - 1}" value="${k}" aria-label="Tahap" style="width:100%;min-height:44px" onchange="stopRakit();openRakit(Number(this.value))">
    <div class="row" style="justify-content:space-between"><button type="button" class="btn" data-do="rakit:${k - 1}">Sebelumnya</button><button type="button" class="btn" data-do="rakitPlay:${k}">${rakitTimer ? 'Jeda' : 'Putar'}</button><button type="button" class="btn" data-do="closeDialog">Tutup</button><button type="button" class="btn acc" data-do="rakit:${k + 1}">Berikutnya</button></div>`);
}

function rakitGuideHtml(ready) {
  const steps = rakitSteps().map((s, i) => `<section><h2>${i + 1}. ${RAKIT_STAGES[s.stage]}: ${esc(s.a)} ke ${esc(s.b)}</h2>
    <p>Panjang ${fmt(s.lenA, 1)} / ${fmt(s.lenB, 1)} cm.${s.status === 'green' ? '' : ' Perhatian: ' + esc(s.reason)}</p>
    <div style="display:flex;flex-wrap:wrap;gap:8px">${[...s.fragsA, ...s.fragsB].map(rakitPanel).join('')}</div></section>`).join('');
  return `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Panduan jahit</title>
<style>body{font:16px system-ui;max-width:720px;margin:auto;padding:12px;color:#000;background:#fff}section{break-inside:avoid;border-top:1px solid #999}figure{min-width:140px!important}</style>
<h1>Panduan pasangan jahit</h1><p><b>${ready ? 'Lolos gerbang geometri, belum diuji jahit fisik.' : 'PROTOTIPE - JANGAN DIPOTONG UNTUK PRODUKSI'}</b></p>
<p>Checksum ${D.checksum}. Merah: tepi jahit. Biru: notch. Urutan mengikuti aturan konstruksi umum, belum diuji jahit. Kampuh dan jenis jahitan: lihat lembar pola.</p>${steps}<section><h2>Pemeriksaan akhir</h2><ol>${rakitFinal().map(t => `<li>${esc(t)}</li>`).join('')}</ol></section></html>`;
}

/* Target berat dan anggaran: kandidat dihitung ulang pada salinan desain, komponen tidak dikurangi. */
const OPT_FABRICS = { fly: [0, 1, 2, 3, 4, 5, 6, 7], floor: [1, 3, 4, 6, 7] };
function withFabric(src, role, idx) {
  const c = structuredClone(src);
  applyFabric(c, role, idx);
  c[role + 'Price'] = FABRICS[idx][3];
  return c;
}
function evalDesign(c) {
  const geo = c.model === 'pt' ? buildProTrailGeometry(c) : null;
  const parts = generatePatterns(c, geo), nest = {};
  for (const role of Object.keys(FABRIC_ROLES)) {
    if (!parts.some(p => p.mat === role)) continue;
    nest[role] = nestMaterial(parts, role, c[role + 'Width'] || 150, c.gap, !!c[role + 'Rot'], c[role + 'Flip'] === true);
  }
  const hw = computeHardwareAndCost(c, geo, parts, nest);
  const sa = computeSeamAnalysis(parts);
  const val = validateConstruction(c, parts, geo, sa, nest, evaluateHumanFit(c, geo), hw);
  return { valid: !val.issues.some(i => i.sev === 'red'), g: c.includePole ? hw.weightWithPole : hw.weightNoPole, rp: hw.cogs, incomplete: hw.incompleteCost,
    fits: Object.values(nest).every(n => n.verifyOk && n.unplaced === 0) };
}
function openOpt() {
  syncExportState();
  const roles = Object.keys(OPT_FABRICS).filter(r => D.parts.some(p => p.mat === r));
  const f = (id, label) => `<label class="small">${label}<input id="${id}" type="number" min="0" inputmode="numeric" style="display:block;width:100%;min-height:44px"></label>`;
  openDialog(`<h2>Target Berat dan Anggaran</h2>
    ${f('oG', 'Berat maksimal (gram, opsional)')}${f('oRp', 'Modal maksimal (Rp, opsional)')}
    <label class="small">Ganti kain untuk<select id="oRole" style="display:block;width:100%;min-height:44px">${roles.map(r => `<option value="${r}">${FABRIC_ROLES[r]}</option>`).join('')}</select></label>
    <div id="oOut" aria-live="polite" style="max-height:38vh;overflow:auto"></div>
    <div class="row" style="justify-content:space-between"><button type="button" class="btn" data-do="closeDialog">Tutup</button><button type="button" class="btn acc" data-do="optRun">Bandingkan</button></div>`);
}
function runOpt() {
  const role = $('oRole').value, maxG = Number($('oG').value) || Infinity, maxRp = Number($('oRp').value) || Infinity;
  const now = evalDesign(state), rp = v => 'Rp' + Math.round(v).toLocaleString('id-ID');
  const signed = (v, f) => (v > 0 ? 'naik ' : 'turun ') + f(Math.abs(v));
  const list = OPT_FABRICS[role].filter(i => i !== state[role + 'Type']).map(i => ({ i, ...evalDesign(withFabric(state, role, i)) }))
    .filter(x => x.fits && x.valid).map(x => ({ ...x, ok: x.g <= maxG && x.rp <= maxRp })).sort((a, b) => b.ok - a.ok || a.g - b.g);
  $('oOut').innerHTML = `<p class="small">Saat ini ${fmt(now.g, 0)} g (${state.includePole ? 'dengan' : 'tanpa'} tiang), ${rp(now.rp)}.${now.incomplete ? ' Ada harga kosong, modal belum lengkap.' : ''} Harga dan berat adalah data bawaan, cek ke pemasok.</p>` +
    list.map(x => `<div class="note ${x.ok ? 'gray' : 'warn'}"><b>${esc(FABRICS[x.i][0])}</b><br>${fmt(x.g, 0)} g (${signed(x.g - now.g, v => fmt(v, 0) + ' g')}), ${rp(x.rp)} (${signed(x.rp - now.rp, rp)}). ${x.ok ? 'Masuk target.' : 'Di luar target.'}<br><button type="button" class="btn sm" data-do="optApply:${role}:${x.i}" style="min-height:44px">Terapkan</button></div>`).join('');
}
function applyOpt(role, idx) {
  pushUndo();
  state = withFabric(state, role, idx);
  solve(state, true); scheduleSave(); closeDialog(); renderAll(true);
  notice('Kain diganti. Gunakan Undo untuk membatalkan.');
}

function rakitGuidePdf(ready) {
  const clean = t => String(t).replace(/↔/g, '<->').replace(/[•·]/g, '-').replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&');
  const text = (x, y, size, t) => `BT /F1 ${size} Tf ${x} ${y} Td (${clean(t)}) Tj ET\n`;
  const n = v => v.toFixed(2), pages = [], steps = rakitSteps();
  const panel = (f, x0, y0) => {
    const p = D.parts.find(q => q.id === f.rawPanelId);
    let out = text(x0, y0 - 12, 9, `${f.label} ${p ? p.name : ''}`.slice(0, 52));
    if (!p || p.invalidCoords || !p.stitch?.length) return out + text(x0, y0 - 30, 9, 'Gambar tidak tersedia.');
    const k = Math.min(230 / p.w, 150 / p.h), at = ([x, y]) => `${n(x0 + x * k)} ${n(y0 - 22 - y * k)}`;
    const line = (pts, close) => pts.map((a, i) => `${at(a)} ${i ? 'l' : 'm'}`).join(' ') + (close ? ' h S\n' : ' S\n');
    out += '0.6 w 0.4 0.4 0.4 RG\n' + line(p.stitch, true);
    const e = edgePoints(p, f.edgeIdx);
    if (e) out += '2.5 w 0.84 0.16 0.16 RG\n' + line(e, false);
    for (const t of (p.notches || []).filter(t => t.edgeIdx === f.edgeIdx)) out += '1.5 w 0.1 0.3 0.85 RG\n' + line([t.p1, t.p2].map(q => { const m = [(t.p1[0] + t.p2[0]) / 2, (t.p1[1] + t.p2[1]) / 2], z = Math.max(1, 4 / (k * (Math.hypot(t.p2[0] - t.p1[0], t.p2[1] - t.p1[1]) || 1) / 2)); return [m[0] + (q[0] - m[0]) * z, m[1] + (q[1] - m[1]) * z]; }), false);
    return out;
  };
  steps.forEach((s, i) => {
    const frags = [...s.fragsA, ...s.fragsB];
    for (let at = 0; at < frags.length; at += 6) {
      let c = text(36, 806, 14, `Tahap ${i + 1} dari ${steps.length}: ${RAKIT_STAGES[s.stage]}${at ? ' (lanjutan)' : ''}`) +
        text(36, 788, 10, `${s.a} ke ${s.b}`.slice(0, 95)) +
        text(36, 773, 10, `Panjang ${s.lenA.toFixed(1)} / ${s.lenB.toFixed(1)} cm`);
      if (s.status !== 'green') c += text(36, 758, 9, ('Perhatian: ' + s.reason).slice(0, 110));
      frags.slice(at, at + 6).forEach((f, j) => { c += panel(f, 36 + (j % 2) * 275, 740 - Math.floor(j / 2) * 220); });
      c += text(36, 36, 8, `${ready ? 'Belum diuji jahit fisik.' : 'PROTOTIPE - JANGAN DIPOTONG UNTUK PRODUKSI.'} Merah: tepi jahit. Biru: notch. Checksum ${D.checksum}`);
      pages.push(c);
    }
  });
  pages.push(text(36, 806, 14, 'Pemeriksaan akhir') + rakitFinal().map((t, i) => text(36, 780 - i * 18, 10, `${i + 1}. ${t}`)).join(''));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  pages.forEach((c, i) => objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
    `<< /Length ${c.length} >>\nstream\n${c}endstream`));
  let out = '%PDF-1.4\n';
  const off = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  return out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
}
function doGuidePdf() {
  syncExportState();
  const ready = checkExportGate(D.parts, 'ready').allowed;
  if (!ready) { const g = checkExportGate(D.parts, 'proto'); if (!g.allowed) return showBlockedExportDialog(g); }
  if (!D.seamAnalysis.pairs.length) return notice('Model ini tidak punya pasangan jahit.');
  dlFile(`${ready ? '' : 'PROTOTIPE-'}${exportSlug()}-panduan-jahit.pdf`, rakitGuidePdf(ready), 'application/pdf');
}

function cutList() {
  const area = pts => Math.abs(pts.reduce((a, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return a + x * v - u * y; }, 0)) / 2;
  return D.parts.filter(p => !p.invalidCoords && p.cut?.length).map(p => ({ id: p.id, name: p.name, mat: FABRIC_ROLES[p.mat] || p.mat,
    qty: p.qty || 1, w: p.w, h: p.h, m2: area(p.cut) * (p.qty || 1) / 1e4 }));
}
function cutListCsv() {
  const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  return [['Kode', 'Nama', 'Bahan', 'Jumlah', 'Lebar kotak cm', 'Tinggi kotak cm', 'Luas potong total m2'],
    ...cutList().map(r => [r.id, r.name, r.mat, r.qty, r.w.toFixed(1), r.h.toFixed(1), r.m2.toFixed(4)])].map(r => r.map(q).join(',')).join('\n');
}
function openBom() {
  syncExportState();
  const rows = cutList(), mats = [...new Set(rows.map(r => r.mat))], rp = v => 'Rp' + Math.round(v).toLocaleString('id-ID');
  const sum = m => rows.filter(r => r.mat === m).reduce((a, r) => ({ n: a.n + r.qty, m2: a.m2 + r.m2 }), { n: 0, m2: 0 });
  openDialog(`<h2>Rincian BOM</h2><div style="max-height:55vh;overflow:auto">
    <h3>Kain</h3>${mats.map(m => `<p class="small"><b>${esc(m)}</b>: ${sum(m).n} potong, ${fmt(sum(m).m2, 3)} m² luas potong (belum termasuk limbah rol)</p>`).join('')}
    <h3>Aksesori (harga dan berat perkiraan)</h3>${D.hw.accRows.map(a => `<p class="small"><b>${esc(a.name)}</b>: ${a.qty} ${esc(a.unit)}, ${fmt(a.wG, 0)} g, ${a.unitRp === null ? 'harga belum diisi' : rp(a.cost)}</p>`).join('')}
    <h3>Daftar potong</h3>${rows.map(r => `<p class="small">${esc(r.id)} ${esc(r.name)}: ${r.qty}×, ${fmt(r.w, 1)} × ${fmt(r.h, 1)} cm</p>`).join('')}</div>
    <div class="row" style="justify-content:space-between"><button type="button" class="btn" data-do="closeDialog">Tutup</button><button type="button" class="btn acc" data-do="cutCsv">Unduh daftar potong CSV</button></div>`);
}

function openGuideModal() {
  openDialog(`
    <h2>Panduan Singkat Shelter Studio 6.3</h2>
    <div class="note gray" style="margin-top:8px"><b>Legenda Garis Pola (Seragam di Layar, SVG, DXF & PDF):</b><br>
    • Hitam penuh = <b>POTONG / CUT</b><br>• Merah putus = <b>JAHIT / SEW</b><br>• Biru titik-garis = <b>LIPAT / FOLD</b><br>• Hijau berpanah = <b>SERAT / GRAIN</b><br>• Ungu titik = <b>ZIPPER</b><br>• Merah strip pendek = <b>NOTCH</b> (tanda temu jahit)</div>
    <p class="small" style="margin:8px 0"><b>Tips Pemotongan:</b> Selalu cetak halaman ringkasan pada skala <b>100% / Actual Size</b> dan ukur <b>kotak kalibrasi 100 × 100 mm</b> memakai penggaris sebelum memotong kain.</p>
    <p class="small" style="margin:8px 0"><b>Alur Kerja:</b> Desain → Uji Ruang → Cek Validasi Pola → Bahan & Nesting → Ekspor Siap Potong.</p>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-do="closeDialog">Mengerti</button></div>
  `);
}

function openLibModal() {
  let lib = [];
  try { lib = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); } catch {}
  openDialog(`
    <h2>Perpustakaan Proyek Lokal</h2>
    <div class="row" style="margin:8px 0">
      <button type="button" class="btn acc sm" data-do="libSave">Simpan Proyek Aktif</button>
      <button type="button" class="btn sm" data-do="saveJson">Unduh JSON</button>
      <button type="button" class="btn sm" data-do="loadJson">Impor JSON</button>
    </div>
    <div class="list">${lib.length ? lib.map((item, i) => `<div class="list-item"><b>${esc(item.name)}</b><small>${esc(MODELS[item.design?.model]||'')}</small><button type="button" class="btn sm" data-do="libLoad:${i}">Buka</button><button type="button" class="btn sm danger" data-do="libDel:${i}">Hapus</button></div>`).join('') : '<p class="small">Belum ada proyek tersimpan di perpustakaan browser.</p>'}</div>
    <div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn" data-do="closeDialog">Tutup</button></div>
  `);
}

