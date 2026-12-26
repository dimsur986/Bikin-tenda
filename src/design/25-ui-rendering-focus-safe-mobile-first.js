/* ----- 17. UI RENDERING (FOCUS-SAFE, MOBILE-FIRST >=44px TARGETS) ----- */
function ic(name, sz = 16) {
  return `<i class="ic" aria-hidden="true"><svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]||''}"/></svg></i>`;
}
function sliderHTML(key, label, val, min, max, step, unit = 'cm') {
  const pct = clamp(((val - min) / (max - min)) * 100, 0, 100);
  return `<div class="ctrl">
    <div class="ctrl-head">
      <label for="n_${key}">${esc(label)}</label>
      <div class="stepper">
        <button type="button" data-step="${key}:-1" aria-label="Kurangi ${esc(label)}">−</button>
        <input id="n_${key}" type="number" step="${step}" min="${min}" max="${max}" value="${val}" data-num="${key}">
        <span class="unit">${esc(unit)}</span>
        <button type="button" data-step="${key}:1" aria-label="Tambah ${esc(label)}">+</button>
      </div>
    </div>
    <input type="range" id="r_${key}" min="${min}" max="${max}" step="${step}" value="${val}" style="--pct:${pct}%" data-rng="${key}">
  </div>`;
}
function checkHTML(key, label, val) {
  return `<label class="check-line"><span>${esc(label)}</span><input type="checkbox" ${val?'checked':''} data-chk="${key}"></label>`;
}

function getVal(key) {
  if (key.startsWith('pt_')) {
    const k = key.slice(3);
    return k in state.protrail.P0 ? state.protrail.P0[k] : state.protrail[k];
  }
  if (key.startsWith('u_')) return state.fit[key.slice(2)];
  return state[key];
}
function setVal(key, raw) {
  if (key.endsWith('Price') || key.endsWith('Rp')) {
    if (raw === '' || raw === null) { state[key] = null; return; }
  }
  const v = Number(raw);
  if (!Number.isFinite(v)) return;
  const b = BOUNDS[key];
  const cl = b ? +clamp(v, b[0], b[1]).toFixed(3) : v;
  if (key.startsWith('pt_')) {
    const k = key.slice(3);
    if (k in state.protrail.P0) state.protrail.P0[k] = cl; else state.protrail[k] = cl;
    state.protrail.P0.px = clamp(state.protrail.P0.px, 50, state.protrail.P0.L - 35);
  } else if (key.startsWith('u_')) state.fit[key.slice(2)] = cl;
  else state[key] = cl;
}

function renderChrome() {
  $('deskNav').innerHTML = TABS.map(([k, l, i]) => `<button type="button" class="${ui.tab===k?'on':''}" data-do="tab:${k}">${ic(i,15)}${l}</button>`).join('');
  $('mobNav').innerHTML = TABS.map(([k, l, i]) => `<button type="button" class="${ui.tab===k?'on':''}" data-do="tab:${k}">${ic(i,19)}<span>${l}</span></button>`).join('');
  $('topTools').innerHTML = `
    <button type="button" class="icon-btn" title="Urungkan" data-do="undo" ${undoStack.length?'':'disabled'}>${ic('undo',17)}</button>
    <button type="button" class="icon-btn" title="Ulangi" data-do="redo" ${redoStack.length?'':'disabled'}>${ic('redo',17)}</button>
    <span class="sep"></span>
    <button type="button" class="btn sm desk-only" data-do="guide">${ic('book',14)}Panduan</button>
    <button type="button" class="btn sm desk-only" data-do="openLib">${ic('folder',14)}Proyek</button>
    <button type="button" class="icon-btn" title="Mode gelap/terang" data-do="theme">${ic(ui.dark?'sun':'moon',17)}</button>
  `;
  $('views').innerHTML = [
    ['front', 'Depan'], ['side', 'Samping'], ['iso', '3/4'], ['top', 'Atas']
  ].map(([k, l]) => `<button type="button" data-do="view:${k}">${l}</button>`).join('');
  $('zoomBox').innerHTML = `
    <button type="button" title="Perbesar" data-do="zoom:1.2">${ic('plus',16)}</button>
    <button type="button" title="Perkecil" data-do="zoom:0.83">${ic('minus',16)}</button>
    <hr>
    <button type="button" title="Fokus ulang" data-do="view:reset">${ic('focus',15)}</button>
    <button type="button" title="Layar penuh" data-do="full3D">${ic(ui.full3D?'close':'full',15)}</button>
  `;
  $('display').innerHTML = [
    ['door', ui.doorOpen > 0.2 ? 'Tutup Pintu' : 'Buka Pintu'],
    ['inner', 'Inner'], ['guys', 'Tali'], ['person', 'Mannequin'], ['dims', 'Ukuran']
  ].map(([k, l]) => {
    const on = k === 'door' ? ui.doorOpen > 0.2 : !!ui.show[k];
    return `<button type="button" class="${on?'on':''}" data-do="disp:${k}">${l}</button>`;
  }).join('');
}

function renderCaption() {
  if (!D) return;
  $('rename').innerHTML = `<span>${esc(state.name)}</span>${ic('pencil',13)}`;
  const v = D.validation;
  $('valBadgeWrap').innerHTML = `<button type="button" class="val-chip ${v.overall}" data-do="openValModal">${v.overall==='green'?'✓':v.overall==='yellow'?'⚠':'✕'} ${esc(v.label)}</button>`;
}

function renderMetrics() {
  if (!D) return;
  const hw = D.hw;
  $('metrics').innerHTML = `
    <div class="stat">${ic('area',18)}<div><b>${fmt(D.floorArea,2)} m²</b><small>Luas lantai</small></div></div>
    <div class="stat">${ic('weight',18)}<div><b>${fmt(hw.weightNoPole,0)} g</b><small>Tanpa tiang</small></div></div>
    <div class="stat">${ic('tent',18)}<div><b>${fmt(hw.weightWithPole,0)} g</b><small>Dengan tiang</small></div></div>
    <div class="stat">${ic('ruler',18)}<div><b>${fmt(D.totalHeight,0)} cm</b><small>Tinggi puncak</small></div></div>
    <div class="stat desk-only">${ic('coins',18)}<div><b>${rp(hw.cogs)}</b><small>HPP bersih</small></div></div>
  `;
}

function renderControls() {
  const pane = $('controlsPane'), el = $('controls');
  if (ui.tab !== 'design' && ui.tab !== 'fit') {
    pane.classList.add('hidden-mob');
  } else {
    pane.classList.remove('hidden-mob');
  }

  if (ui.tab === 'design') {
    const pt = state.model === 'pt';
    el.innerHTML = `
      <div class="row title-row"><h2>Model Tenda</h2><span class="badge acc">${esc(MODELS[state.model])}</span></div>
      <div class="models">${['pt','a','p','t'].map(m => `<button type="button" class="${state.model===m?'on':''}" data-do="model:${m}">${THUMBS[m]}<span>${MODELS[m]}</span></button>`).join('')}</div>
      ${pt ? '' : `<div class="seg"><button type="button" class="${state.n===1?'on':''}" data-do="setN:1">1 Orang</button><button type="button" class="${state.n===2?'on':''}" data-do="setN:2">2 Orang</button></div>`}
      <div class="small" style="margin-top:4px">Warna tampilan (tidak mengubah pola)</div>
      <div class="swatches">${TONES.map((c,i) => `<button type="button" style="background:${c};--tone:${c}" class="${state.tone===i?'on':''}" data-do="tone:${i}" aria-label="${TONE_NAMES[i]}">${state.tone===i?ic('check',13):''}</button>`).join('')}</div>

      <details class="acc-sec" open><summary>Dimensi Utama</summary><div class="sec-body">
        ${pt ? `
          ${sliderHTML('pt_L','Panjang total (L)',state.protrail.P0.L,150,360,1)}
          ${sliderHTML('pt_px','Posisi puncak (px)',state.protrail.P0.px,60,260,1)}
          ${sliderHTML('pt_H','Tinggi puncak (H)',state.protrail.P0.H,90,150,1)}
          ${sliderHTML('pt_hf','Tinggi kaki (hf)',state.protrail.P0.hf,20,80,1)}
          ${sliderHTML('pt_bw','Lebar tengah (bw)',state.protrail.P0.bw,40,220,1)}
          ${sliderHTML('pt_w0','Lebar kaki (w0)',state.protrail.P0.w0,35,110,1)}
          ${sliderHTML('pt_w1','Lebar kepala (w1)',state.protrail.P0.w1,35,120,1)}
          ${sliderHTML('pt_fw','Jarak vestibule (fw)',state.protrail.P0.fw,40,150,1)}
          ${sliderHTML('pt_tub','Tinggi bathtub',state.protrail.P0.tub,3,28,0.5)}
        ` : `
          ${sliderHTML('L','Panjang flysheet (L)',state.L,80,500,0.5)}
          ${sliderHTML('W','Lebar flysheet (W)',state.W,50,450,0.5)}
          ${sliderHTML('H','Tinggi puncak (H)',state.H,50,260,0.5)}
          ${sliderHTML('G','Celah bawah (G)',state.G,0,45,0.5)}
          ${state.model==='a'?sliderHTML('V','Teras depan (V)',state.V,5,200,0.5):''}
          ${state.model==='a'?checkHTML('asym','Teras belakang asimetris',state.asym):''}
          ${state.model==='a'&&state.asym?sliderHTML('Vrear','Teras belakang',state.Vrear,5,200,0.5):''}
          ${state.model!=='t'?checkHTML('backDoor','Pintu belakang (zipper)',state.backDoor):''}
        `}
      </div></details>

      <details class="acc-sec"><summary>Inner, Lengkung & Ventilasi</summary><div class="sec-body">
        ${pt ? `
          ${sliderHTML('pt_ridge','Catenary ridge',state.protrail.ridge,0,18,0.5)}
          ${sliderHTML('pt_gap','Celah inner-fly',state.protrail.gap,3,18,0.5)}
          ${sliderHTML('pt_clear','Celah bawah (clear)',state.protrail.clear,0,35,0.5)}
          ${sliderHTML('pt_cap','Topi kaki (cap)',state.protrail.P0.cap,0,75,1)}
          ${sliderHTML('pt_poleTilt','Miring tiang utama',state.protrail.P0.poleTilt,-20,20,0.5,'°')}
          ${sliderHTML('pt_footTilt','Miring tiang kaki',state.protrail.P0.footTilt,-15,15,0.5,'°')}
        ` : `
          ${state.model!=='p'?sliderHTML('ridge','Lengkung ridge',state.ridge,0,25,0.1):''}
          ${sliderHTML('skirt','Lengkung kelim (eave)',state.skirt,0,25,0.1)}
          ${checkHTML('floor','Pakai lantai / bathtub',state.floor)}
          ${state.floor?`
            ${sliderHTML('FL','Panjang lantai (FL)',state.FL,60,420,0.5)}
            ${sliderHTML('FW','Lebar lantai (FW)',state.FW,35,380,0.5)}
            ${sliderHTML('B','Tinggi bathtub (B)',state.B,0,45,0.5)}
            ${state.model!=='p'?checkHTML('fold','Lipat satu lembar (fold)',state.fold):''}
            ${checkHTML('net','Pakai inner mesh',state.net)}
            ${state.net?sliderHTML('NH','Tinggi inner (NH)',state.NH,25,230,0.5):''}
          `:''}
        `}
        ${state.model!=='t'?`
          ${checkHTML('vent','Ventilasi puncak (V01/V02)',state.vent)}
          ${state.vent?`${sliderHTML('ventW','Lebar ventilasi',state.ventW,10,50,1)}${sliderHTML('ventH','Tinggi ventilasi',state.ventH,5,25,1)}`:''}
        `:''}
      </div></details>

      <details class="acc-sec"><summary>Kampuh & Kelim Pola</summary><div class="sec-body">
        ${sliderHTML('sa','Kampuh utama (SA)',state.sa,0,5,0.1)}
        ${sliderHTML('hem','Kelim tepi (hem)',state.hem,0,6,0.1)}
        ${sliderHTML('zip','Kampuh ritsleting',state.zip,0.5,6,0.1)}
        ${sliderHTML('splitSA','Kampuh sambung rol',state.splitSA,0.5,4,0.1)}
      </div></details>

      <details class="acc-sec"><summary>Contoh Cepat (Demo)</summary><div class="sec-body">
        <div class="list">${DEMOS.map((d,i)=>`<button type="button" class="list-item" data-do="demo:${i}"><b>${esc(d.name)}</b><small>${MODELS[d.model]}</small></button>`).join('')}</div>
      </div></details>
    `;
  } else if (ui.tab === 'fit') {
    const f = D.fit;
    el.innerHTML = `
      <div class="row title-row"><h2>Uji Ruang & Ergonomi</h2><span class="badge ${f.overall==='green'?'ok':f.overall==='yellow'?'warn':f.overall==='gray'?'gray':'bad'}">${f.overall==='green'?'Lega':f.overall==='yellow'?'Pas':f.overall==='gray'?'Belum':'Sempit'}</span></div>
      <div class="seg">
        <button type="button" class="${state.fit.pose==='lie'?'on':''}" data-do="pose:lie">Tidur</button>
        <button type="button" class="${state.fit.pose==='sit'?'on':''}" data-do="pose:side">Menyamping</button>
        <button type="button" class="${state.fit.pose==='sit'?'on':''}" data-do="pose:sit">Duduk</button>
      </div>
      ${state.fit.pose==='side'?`<label class="small">Lebar bahu (cm)<input type="number" data-shoulder="1" min="25" max="70" inputmode="numeric" value="${state.fit.shoulder||42}" style="display:block;width:100%;min-height:44px"></label><p class="small">Tinggi bahu dibandingkan dengan titik tinggi di kepala. Gambar manekin masih posisi telentang.</p>`:''}
      ${state.model!=='pt'?`<div class="seg"><button type="button" class="${state.fit.users===1?'on':''}" data-do="users:1">1 Pengguna</button><button type="button" class="${state.fit.users===2?'on':''}" data-do="users:2">2 Pengguna</button></div>`:''}
      ${sliderHTML('u_height','Tinggi badan',state.fit.height,120,215,1)}
      ${sliderHTML('u_sitting','Tinggi duduk',state.fit.sitting,55,115,1)}
      ${sliderHTML('u_padL','Panjang matras',state.fit.padL,120,225,1)}
      ${sliderHTML('u_padW','Lebar matras',state.fit.padW,40,90,1)}
      ${sliderHTML('u_padH','Tebal matras',state.fit.padH,1,18,0.5)}
      ${sliderHTML('u_loft','Tebal sleeping bag',state.fit.loft,0,18,0.5)}
      ${checkHTML('fit_packOn','Uji ruang carrier/tas di vestibule',state.fit.packOn)}
      ${state.fit.packOn?`${sliderHTML('u_packW','Lebar tas',state.fit.packW,20,45,1)}${sliderHTML('u_packH','Tinggi tas',state.fit.packH,15,40,1)}`:''}
      <div class="fit-grid">${f.items.map(it=>`<div class="fit-card"><small>${esc(it.label)}</small><b style="color:var(--${it.status==='green'?'ok':it.status==='yellow'?'warn':it.status==='gray'?'gray':'bad'})">${Number.isFinite(it.val)?fmt(it.val,1)+' '+it.unit:'—'}</b><small>${esc(it.note)}</small></div>`).join('')}</div>
    `;
  } else {
    el.innerHTML = `<div class="note gray">Beralih ke tab <b>Desain</b> atau <b>Ruang</b> untuk mengubah parameter tenda sambil melihat pratinjau 3D.</div>`;
  }
}

function renderPatternSVGPreview(p) {
  if (!p || p.invalidCoords || !p.cut.length) {
    return `<div class="note bad">Panel ${esc(p?.id)} tidak valid: ${esc(p?.coordError || 'koordinat kosong')}</div>`;
  }
  const pad = Math.max(4, Math.max(p.w, p.h) * 0.08);
  const vb = `${-pad} ${-pad} ${p.w + pad * 2} ${p.h + pad * 2}`;
  const sw = Math.max(0.35, Math.max(p.w, p.h) * 0.005);
  return `<svg class="plan-svg" viewBox="${vb}" role="img" aria-label="Pola ${esc(p.id)}">
    <polygon points="${ptsStr(p.cut)}" fill="rgba(232,90,32,.07)" stroke="#111" stroke-width="${sw}"/>
    ${p.stitch.length>=3?`<polygon points="${ptsStr(p.stitch)}" fill="none" stroke="#c62828" stroke-width="${sw*0.9}" stroke-dasharray="${sw*4} ${sw*2.5}"/>`:''}
    ${(p.folds||[]).map(f=>`<polyline points="${ptsStr(f)}" fill="none" stroke="#1565c0" stroke-width="${sw}" stroke-dasharray="${sw*5} ${sw*2} ${sw} ${sw*2}"/>`).join('')}
    ${(p.zipPaths||[]).map(z=>`<polyline points="${ptsStr(z)}" fill="none" stroke="#6a1b9a" stroke-width="${sw*1.1}" stroke-dasharray="${sw*1.5} ${sw*2}"/>`).join('')}
    ${p.grainline.length>=2?`<polyline points="${ptsStr(p.grainline)}" fill="none" stroke="#2e7d32" stroke-width="${sw*0.9}"/>`:''}
    ${(p.notches||[]).map(nt=>`<line x1="${round2(nt.p1[0])}" y1="${round2(nt.p1[1])}" x2="${round2(nt.p2[0])}" y2="${round2(nt.p2[1])}" stroke="#c62828" stroke-width="${sw*1.1}"/>`).join('')}
    <text x="${round2(p.w/2)}" y="${round2(p.h/2)}" text-anchor="middle" font-size="${round2(Math.max(3, Math.min(p.w,p.h)*0.11))}" font-weight="800" fill="#111">${esc(p.id)} (${p.qty}x)</text>
  </svg>`;
}

function renderSheet() {
  const stage = $('stage'), sheet = $('sheet');
  if (ui.tab === 'design' || ui.tab === 'fit') {
    stage.hidden = false; sheet.hidden = true;
    requestAnimationFrame(draw3D);
    return;
  }
  stage.hidden = true; sheet.hidden = false;

  if (ui.tab === 'pattern') {
    const p = D.parts.find(x => x.id === ui.selPart) || D.parts[0];
    const sa = D.seamAnalysis;
    const gate = D.validation.exportReady;
    sheet.innerHTML = `
      <button type="button" class="btn acc" data-do="rakit:0" style="min-height:44px;width:100%;margin-bottom:8px">Mode Rakit</button>
      <div class="row"><h2>Pola Potong & Validasi Sambungan</h2><span class="badge ${D.validation.overall==='green'?'ok':D.validation.overall==='yellow'?'warn':'bad'}">${esc(D.validation.label)}</span></div>
      <div class="specs">
        <div><small>Total Panel</small><b>${D.parts.length}</b></div>
        <div><small>Sambungan Wajib</small><b>${sa.isApplicable ? sa.totalMandatory : 'Tdk berlaku'}</b></div>
        <div><small>Terverifikasi Penuh</small><b>${sa.verifiedCount}/${sa.totalMandatory}</b></div>
        <div><small>Checksum Pola</small><b class="mono">${D.checksum}</b></div>
      </div>
      <div class="card">
        <div class="row"><h3>${p ? esc(p.id + ' • ' + p.name) : 'Pilih Panel'}</h3>
          ${p ? `<div class="row"><button type="button" class="btn sm ${gate?'':'danger'}" data-do="expOneSvg:${p.id}" ${gate?'':'title="Siap potong diblokir"'}>SVG ${gate?'':'(Blokir)'}</button><button type="button" class="btn sm" data-do="expOnePdfProto:${p.id}">PDF Prototipe</button></div>` : ''}
        </div>
        ${renderPatternSVGPreview(p)}
        <div class="legend">
          <span class="lg"><i></i>POTONG / CUT</span>
          <span class="lg sew"><i></i>JAHIT / SEW</span>
          <span class="lg fold"><i></i>LIPAT / FOLD</span>
          <span class="lg grain"><i></i>SERAT / GRAIN</span>
          <span class="lg zip"><i></i>ZIPPER</span>
        </div>
        ${p ? `<div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Sisi</th><th>Pasangan / Grup</th><th>Fungsi</th><th>Interval</th><th>Jahit (cm)</th><th>Kampuh</th></tr></thead><tbody>
          ${p.edges.map(e => `<tr><td class="left mono">#${e.idx+1}</td><td class="left mono">${esc(e.seamGroupId)}</td><td>${esc(e.func)}${e.isSplit?' (split)':''}</td><td class="mono">${fmt(e.s0,1)}–${fmt(e.s1,1)}</td><td>${fmt(e.stitch2D,3)}</td><td>${fmt(e.sa,1)} cm</td></tr>`).join('')}
        </tbody></table></div>` : ''}
      </div>
      <div class="card">
        <h3>Daftar Panel (${D.parts.length})</h3>
        <div class="list">${D.parts.map(x => `<button type="button" class="list-item ${x.id===ui.selPart?'on':''}" data-do="selPart:${x.id}"><b>${esc(x.id)}</b><span>${esc(x.name)}${x.invalidCoords?' [INVALID]':''}</span><small>${x.qty}× • ${fmt(x.w,1)}×${fmt(x.h,1)} cm</small></button>`).join('')}</div>
      </div>
      <div class="card">
        <h3>Verifikasi Topologi Sambungan (1:1 / 1:N / N:1 / N:M)</h3>
        <p class="small">Kelim bebas: ${sa.freeHemCount} • Lipat: ${sa.freeFoldCount} • Penguat bebas: ${sa.freeReinCount}.</p>
        ${sa.pairs.length ? `<div class="tbl-wrap"><table><thead><tr><th>Grup Sambung</th><th>Sisi A ↔ Sisi B</th><th>Panjang A</th><th>Panjang B</th><th>Selisih</th><th>Status</th></tr></thead><tbody>
          ${sa.pairs.map(pr => `<tr><td class="left mono">${esc(pr.key)}</td><td class="left">${esc(pr.a)} ↔ ${esc(pr.b)}<br><small>${esc(pr.reason)}</small></td><td>${fmt(pr.lenA,2)}</td><td>${fmt(pr.lenB,2)}</td><td>${fmt(pr.diff,3)}</td><td><span class="badge ${pr.status==='green'?'ok':pr.status==='yellow'?'warn':'bad'}">${pr.status==='green'?'OK':pr.status==='yellow'?'CEK':'GALAT'}</span></td></tr>`).join('')}
        </tbody></table></div>` : `<div class="note gray">Model ini tidak memiliki sambungan wajib antarpanel.</div>`}
      </div>
    `;
  } else if (ui.tab === 'mat') {
    const hw = D.hw;
    const matKeys = Object.keys(hw.matUsage);
    const activeMat = D.nesting[ui.nestMat] ? ui.nestMat : (matKeys[0] || 'fly');
    const nr = D.nesting[activeMat];
    sheet.innerHTML = `
      <div class="row"><h2>Bahan, Nesting, Berat & Biaya</h2>${hw.incompleteCost?'<span class="badge warn">Sebagian harga kosong</span>':'<span class="badge ok">Lengkap</span>'}</div>
      <div class="specs">
        <div><small>Luas Jahit / Bersih</small><b>${fmt(hw.totalStitchArea,2)} m²</b></div>
        <div><small>Luas Kampuh</small><b>${fmt(hw.totalSeamArea,2)} m²</b></div>
        <div><small>Luas Potong</small><b>${fmt(hw.totalCutArea,2)} m²</b></div>
        <div><small>Limbah + Cadangan</small><b>${fmt(hw.totalNestWaste + hw.totalReserveArea,2)} m²</b></div>
      </div>
      <div class="card">
        <h3>Kain dan lebar rol</h3><p class="small">Regangan hanya untuk memeriksa perbedaan bahan. Masukkan hasil uji kain sendiri bila tersedia. Ukuran pola tidak otomatis diperkecil.</p>
        <div class="tbl-wrap"><table><thead><tr><th>Peran</th><th>Jenis Kain</th><th>Lebar (cm)</th><th>GSM</th><th>Regangan (%)</th><th>Rotasi</th><th>Harga/m (Rp)</th></tr></thead><tbody>
          ${matKeys.map(k => `<tr>
            <td class="left"><b>${esc(FABRIC_ROLES[k])}</b></td>
            <td><select data-fab="${k}">${FABRICS.map((f,i)=>`<option value="${i}" ${state[k+'Type']===i?'selected':''}>${esc(f[0])}</option>`).join('')}</select></td>
            <td><input type="number" class="plain" style="width:74px" data-num="${k}Width" value="${state[k+'Width']}"></td>
            <td><input type="number" class="plain" style="width:68px" step="0.1" data-num="${k}G" value="${state[k+'G']}"></td>
            <td><input type="number" class="plain" style="width:66px" min="0" max="5" step="0.1" data-num="${k}Stretch" value="${state[k+'Stretch']}"></td>
            <td><input type="checkbox" ${state[k+'Rot']?'checked':''} data-chk="${k}Rot"></td>
            <td><input type="number" class="plain" style="width:98px" placeholder="Kosong" data-price="${k}Price" value="${state[k+'Price']===null?'':state[k+'Price']}"></td>
          </tr>`).join('')}
        </tbody></table></div>
      </div>
      <div class="card">
        <div class="row"><h3>Tata Letak Potong Rol (Verifikasi Kontur Penuh)</h3>
          <div class="chips">${matKeys.map(k=>`<button type="button" class="${activeMat===k?'on':''}" data-do="nestMat:${k}">${esc(FABRIC_ROLES[k])}</button>`).join('')}</div>
        </div>
        ${nr ? `
          <div class="note ${nr.verifyOk?'ok':'bad'}">
            Rol ${nr.rollW} cm × panjang ${fmt(nr.height/100,2)} m • Efisiensi <b>${fmt(nr.efficiencyPct,1)}%</b> • Tumpang tindih kontur penuh: <b>${nr.overlapCount}</b> • Tak terpasang: <b>${nr.unplaced}</b>
            ${nr.verifyErrors?.length ? '<br>' + esc(nr.verifyErrors.slice(0,2).join(' | ')) : ''}
          </div>
          <svg class="roll-svg" viewBox="-4 -4 ${nr.rollW+8} ${Math.max(30, nr.height+8)}" preserveAspectRatio="xMidYMin meet">
            <rect x="0" y="0" width="${nr.rollW}" height="${Math.max(20,nr.height)}" fill="#fafafa" stroke="#111" stroke-width="0.8"/>
            ${nr.placed.map(it=>`<g>
              <polygon points="${ptsStr(it.fullPoly)}" fill="rgba(29,116,96,.20)" stroke="#111" stroke-width="0.6"/>
              <text x="${round2((it.fullBox[0]+it.fullBox[2])/2)}" y="${round2((it.fullBox[1]+it.fullBox[3])/2)}" text-anchor="middle" font-size="${round2(Math.max(4, Math.min(10, it.w*0.2)))}" font-weight="700" fill="#111">${esc(it.part.id)}</text>
            </g>`).join('')}
          </svg>
          <div class="row">
            <button type="button" class="btn sm" data-do="expRollSvg:${activeMat}:ready" ${D.validation.exportReady?'':'disabled'}>SVG Rol (Siap Potong)</button>
            <button type="button" class="btn sm" data-do="expRollSvg:${activeMat}:proto">SVG Rol (Prototipe)</button>
            <button type="button" class="btn sm" data-do="expRollDxf:${activeMat}:ready" ${D.validation.exportReady?'':'disabled'}>DXF Rol (Siap Potong)</button>
          </div>
        ` : ''}
      </div>
      <div class="card">
        <h3>Rincian Berat & Harga (Tanpa Hitung Ganda)</h3>
        <div class="cost-split">
          <div class="cost-box"><small>Berat kain terpotong</small><b>${fmt(hw.fabricWeightCutG,0)} g</b></div>
          <div class="cost-box"><small>Berat kain dibeli (+limbah)</small><b>${fmt(hw.fabricWeightBoughtG,0)} g</b></div>
          <div class="cost-box"><small>Aksesori (${hw.accRows.length} item)</small><b>${fmt(hw.accWeightTotal,0)} g • ${rp(hw.accCostRp)}</b></div>
          <div class="cost-box"><small>Total HPP (${state.includePole?'+tiang':'tanpa tiang'})</small><b>${rp(hw.cogs)}</b></div>
        </div>
        <div class="row" style="margin-top:10px">
          <div style="flex:1;min-width:130px">${sliderHTML('marginPct','Target Margin (%)',state.marginPct,0,90,1,'%')}</div>
          <div style="flex:1;min-width:130px">${checkHTML('includePole','Masukkan harga tiang ke HPP',state.includePole)}</div>
        </div>
        <div class="note ok">Harga Jual: <b>${rp(hw.sellPrice)}</b> • Margin: <b>${fmt(hw.marginPct,1)}%</b> • Markup: <b>${fmt(hw.markupPct,1)}%</b></div>
        <div class="tbl-wrap"><table><thead><tr><th>Komponen / Hardware</th><th>Qty</th><th>Satuan</th><th>Berat (g)</th><th>Biaya (Rp)</th></tr></thead><tbody>
          ${hw.accRows.map(a=>`<tr><td class="left">${esc(a.name)}</td><td>${a.qty}</td><td>${esc(a.unit)}</td><td>${fmt(a.wG,1)}</td><td>${a.unitRp===null?'<span class="badge warn">Kosong</span>':rp(a.cost)}</td></tr>`).join('')}
        </tbody></table></div>
      </div>
    `;
  } else if (ui.tab === 'export') {
    const ready = D.validation.exportReady;
    sheet.innerHTML = `
      <div class="row"><h2>Ekspor dan uji pola</h2><span class="badge ${D.validation.overall==='green'?'ok':D.validation.overall==='yellow'?'warn':'bad'}">${esc(D.validation.label)}</span></div>
      ${!ready ? `<div class="note bad"><b>Gerbang Ekspor Siap Potong Aktif:</b> ${D.validation.redCount} masalah kritis menghalangi ekspor produksi. Gunakan tombol <b>PROTOTIPE</b> untuk uji awal (dilabeli permanen <i>${PROTO_TEXT}</i>) atau simpan JSON proyek.</div>` : D.validation.warnCount ? `<div class="note warn"><b>Periksa sebelum memotong kain.</b> ${D.validation.issues.filter(i=>i.sev==='yellow').map(i=>esc(i.msg)).join('<br>')}<br>Uji jahit contoh bahan dahulu. Nilai regangan adalah perkiraan.</div>` : '<div class="note ok">Geometri lolos. Periksa skala cetak dan uji satu sambungan sebelum memotong kain.</div>' }
      <div class="row" style="margin:8px 0">
        <div style="min-width:140px"><label class="small">Kertas PDF Tiled</label><select data-ui="pdfPaper"><option value="A4" ${ui.pdfPaper==='A4'?'selected':''}>A4 (210×297 mm)</option><option value="A3" ${ui.pdfPaper==='A3'?'selected':''}>A3 (297×420 mm)</option></select></div>
        <div style="min-width:140px"><label class="small">Skala SVG / DXF / Mini</label><input data-ui="patScale" type="number" min="1" max="100" step="1" inputmode="numeric" value="${ui.patScale}" aria-label="Rasio skala 1 banding" style="min-height:44px;width:100%"><button type="button" class="btn" data-do="calib" style="min-height:44px;margin-top:6px">Kalibrasi regangan kain</button><button type="button" class="btn" data-do="opt" style="min-height:44px;margin-top:6px">Target berat dan anggaran</button><button type="button" class="btn" data-do="bom" style="min-height:44px;margin-top:6px">Rincian BOM dan daftar potong</button><button type="button" class="btn" data-do="guidePdf" style="min-height:44px;margin-top:6px">Unduh PDF panduan jahit</button><button type="button" class="btn" data-do="expZip" style="min-height:44px;margin-top:6px">Unduh paket proyek (ZIP)</button></div>
      </div>
      <div class="export-grid">
        <div class="exp-card"><div><h4>PDF Tiled Siap Potong (1:1)</h4><p>Overlap 10 mm, crosshair registrasi, kotak kalibrasi fisik 100×100 mm.</p></div><button type="button" class="btn acc" data-do="expPdfReady" ${ready?'':'disabled'}>Unduh PDF Siap Potong</button></div>
        <div class="exp-card"><div><h4>PDF Tiled PROTOTIPE (1:1)</h4><p>Selalu diberi watermark & banner permanen <i>${PROTO_TEXT}</i>.</p></div><button type="button" class="btn" data-do="expPdfProto">Unduh PDF Prototipe</button></div>
        <div class="exp-card"><div><h4>PDF berskala 1:${ui.patScale}</h4><p>Panel besar dibagi ke beberapa lembar tanpa mengubah skala.</p></div><button type="button" class="btn" data-do="expMini:${ready?'ready':'proto'}">${ready?'Unduh PDF berskala':'PDF prototipe'}</button></div>
        <div class="exp-card"><div><h4>PDF Plotter (1:1)</h4><p>Lembar panjang utuh untuk mesin plotter/printshop.</p></div><button type="button" class="btn" data-do="expPlotter:${ready?'ready':'proto'}">${ready?'Unduh Plotter Siap Potong':'Unduh Plotter Prototipe'}</button></div>
        <div class="exp-card"><div><h4>SVG Vektor (1:${ui.patScale})</h4><p>Layer terpisah CUT/SEW/FOLD/ZIP/GRAIN/NOTCH dalam mm exact.</p></div><div class="row"><button type="button" class="btn sm acc" data-do="expSvg:ready" ${ready?'':'disabled'}>Siap Potong</button><button type="button" class="btn sm" data-do="expSvg:proto">Prototipe</button></div></div>
        <div class="exp-card"><div><h4>DXF CAD (1:${ui.patScale})</h4><p>ASCII R12 mm ($INSUNITS=4) untuk mesin laser/plotter.</p></div><div class="row"><button type="button" class="btn sm acc" data-do="expDxf:ready" ${ready?'':'disabled'}>Siap Potong</button><button type="button" class="btn sm" data-do="expDxf:proto">Prototipe</button></div></div>
        <div class="exp-card"><div><h4>Ringkasan PDF, CSV & JSON</h4><p>Selalu terbuka; laporan menampilkan banner status validasi bila belum hijau.</p></div><div class="row"><button type="button" class="btn sm" data-do="expSumPdf">PDF</button><button type="button" class="btn sm" data-do="expCsv">CSV</button><button type="button" class="btn sm" data-do="saveJson">JSON</button><button type="button" class="btn sm" data-do="loadJson">Muat</button></div></div>
      </div>
      <div class="card">
        <div class="row"><h3>Pemeriksaan otomatis</h3><button type="button" class="btn dark sm" data-do="runQA">Jalankan pengujian</button></div>
        <div id="qaResults" style="margin-top:8px"><p class="small">Klik <b>Jalankan pengujian</b> untuk menguji seluruh 7 preset, geometri V01/V02, kurva F02 A-F, topologi 1:N, negative tests, nesting kontur penuh, skala SVG/DXF/PDF, gerbang ekspor, dan migrasi JSON V4.</p></div>
      </div>
    `;
  }
}

function renderAll(rebuildControls = false) {
  renderChrome();
  if (rebuildControls) renderControls();
  renderCaption();
  renderMetrics();
  renderSheet();
}

