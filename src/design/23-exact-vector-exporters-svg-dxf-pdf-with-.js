/* ----- 15. EXACT VECTOR EXPORTERS (SVG, DXF, PDF) WITH UNIFIED SCALE & PROTO LABEL ----- */
const PROTO_TEXT = 'PROTOTIPE — BELUM TERVERIFIKASI';

function dlFile(name, content, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Emits millimeter coordinates directly: 1 cm = 10 mm -> 200 cm = 2000 mm (1:1), 200 mm (1:10)
function generatePatternSVG(ps, scale = 1, isProto = false, layout = null) {
  const mmPerCm = 10 / scale;
  const pad = 18; // mm
  const calSize = 100; // PHYSICAL 100x100 mm calibration square regardless of scale!
  let items = [], bodyW = 0, bodyH = 0;
  if (layout && layout.placed) {
    items = layout.placed.map(it => ({
      p: it.part,
      cut: it.fullPoly || it.poly,
      stitch: transformPoly(it.part.stitch, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y),
      folds: (it.part.folds || []).map(f => transformPoly(f, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)),
      zips: (it.part.zipPaths || []).map(z => transformPoly(z, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)),
      grain: transformPoly(it.part.grainline, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y),
      notches: (it.part.notches || []).map(nt => ({
        p1: transformPoly([nt.p1], it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)[0],
        p2: transformPoly([nt.p2], it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)[0]
      })),
      box: it.fullBox || polyBounds(it.poly)
    }));
    bodyW = layout.rollW * mmPerCm;
    bodyH = Math.max(calSize + 20, layout.height * mmPerCm);
  } else {
    let curX = 0;
    items = ps.map(p => {
      const sh = ([x, y]) => [x + curX, y];
      const obj = {
        p,
        cut: p.cut.map(sh),
        stitch: p.stitch.map(sh),
        folds: (p.folds || []).map(f => f.map(sh)),
        zips: (p.zipPaths || []).map(z => z.map(sh)),
        grain: p.grainline.map(sh),
        notches: (p.notches || []).map(nt => ({ p1: sh(nt.p1), p2: sh(nt.p2) })),
        box: [curX, 0, curX + p.w, p.h]
      };
      curX += p.w + 8;
      bodyH = Math.max(bodyH, p.h * mmPerCm);
      return obj;
    });
    bodyW = Math.max(195, (curX - 8) * mmPerCm);
    bodyH = Math.max(calSize + 20, bodyH);
  }

  const headH = isProto ? 26 : 16;
  const footH = calSize + 24;
  const W = round3(bodyW + pad * 2);
  const H = round3(bodyH + headH + footH + pad * 2);
  const m = pt => `${round3(pt[0] * mmPerCm + pad)},${round3(pt[1] * mmPerCm + pad + headH)}`;
  const polyPath = pts => pts.map(m).join(' ');

  const layersCut = [], layersSew = [], layersFold = [], layersGrain = [], layersZip = [], layersNotch = [], layersLbl = [];
  for (const it of items) {
    layersCut.push(`<polygon points="${polyPath(it.cut)}" fill="none" stroke="#111111" stroke-width="${scale === 1 ? 0.5 : 0.35}"/>`);
    if (it.stitch.length >= 3) {
      layersSew.push(`<polygon points="${polyPath(it.stitch)}" fill="none" stroke="#c62828" stroke-width="${scale === 1 ? 0.4 : 0.3}" stroke-dasharray="4 3"/>`);
    }
    for (const f of it.folds) {
      layersFold.push(`<polyline points="${polyPath(f)}" fill="none" stroke="#1565c0" stroke-width="0.4" stroke-dasharray="5 2 1.2 2"/>`);
    }
    for (const z of it.zips) {
      layersZip.push(`<polyline points="${polyPath(z)}" fill="none" stroke="#6a1b9a" stroke-width="0.5" stroke-dasharray="1.5 2"/>`);
    }
    if (it.grain.length >= 2) {
      layersGrain.push(`<polyline points="${polyPath(it.grain)}" fill="none" stroke="#2e7d32" stroke-width="0.4"/>`);
    }
    for (const nt of it.notches) {
      layersNotch.push(`<line x1="${round3(nt.p1[0]*mmPerCm+pad)}" y1="${round3(nt.p1[1]*mmPerCm+pad+headH)}" x2="${round3(nt.p2[0]*mmPerCm+pad)}" y2="${round3(nt.p2[1]*mmPerCm+pad+headH)}" stroke="#c62828" stroke-width="0.45"/>`);
    }
    const cx = ((it.box[0] + it.box[2]) / 2) * mmPerCm + pad;
    const cy = ((it.box[1] + it.box[3]) / 2) * mmPerCm + pad + headH;
    layersLbl.push(`<text x="${round3(cx)}" y="${round3(cy)}" font-family="Arial,sans-serif" font-size="${scale === 1 ? 7 : 4.2}" font-weight="700" fill="#111" text-anchor="middle">${esc(it.p.id)}</text>`);
    layersLbl.push(`<text x="${round3(cx)}" y="${round3(cy + (scale === 1 ? 9 : 5.5))}" font-family="Arial,sans-serif" font-size="${scale === 1 ? 5 : 3}" fill="#444" text-anchor="middle">${esc(it.p.name)} (${fmt(it.p.w,1)}×${fmt(it.p.h,1)} cm)</text>`);
  }

  const calY = round3(pad + headH + bodyH + 10);
  const protoLayer = isProto ? `<g id="PROTOTYPE_NOTICE" data-layer="ANOTASI">
    <rect x="${pad}" y="${pad}" width="${round3(bodyW)}" height="12" fill="#fff0eb" stroke="#c02a24" stroke-width="0.6"/>
    <text x="${round3(pad + bodyW / 2)}" y="${pad + 8}" font-family="Arial,sans-serif" font-size="6.5" font-weight="800" fill="#c02a24" text-anchor="middle">${PROTO_TEXT}</text>
    <text x="${round3(W / 2)}" y="${round3(H / 2)}" font-family="Arial,sans-serif" font-size="${round3(Math.max(12, Math.min(48, W / 18)))}" font-weight="800" fill="#c02a24" fill-opacity="0.16" text-anchor="middle" transform="rotate(-22 ${round3(W/2)} ${round3(H/2)})">${PROTO_TEXT}</text>
  </g>` : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" data-scale="1:${scale}" data-units="mm" data-proto="${isProto}">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>
  <g id="HEADER" data-layer="ANOTASI">
    <text x="${pad}" y="${pad + (isProto ? 21 : 9)}" font-family="Arial,sans-serif" font-size="5" font-weight="700" fill="#111">${esc(state.name)} • Skala 1:${scale} • Satuan mm • Checksum ${D.checksum}${isProto ? ' • ' + PROTO_TEXT : ''}</text>
  </g>
  <g id="CUT" data-layer="CUT">${layersCut.join('')}</g>
  <g id="SEW" data-layer="SEW">${layersSew.join('')}</g>
  <g id="FOLD" data-layer="FOLD">${layersFold.join('')}</g>
  <g id="ZIP" data-layer="ZIP">${layersZip.join('')}</g>
  <g id="GRAIN" data-layer="GRAIN">${layersGrain.join('')}</g>
  <g id="NOTCH" data-layer="NOTCH">${layersNotch.join('')}</g>
  <g id="LABELS" data-layer="ANOTASI">${layersLbl.join('')}</g>
  <g id="CALIBRATION_100MM" data-layer="ANOTASI">
    <rect x="${pad}" y="${calY}" width="${calSize}" height="${calSize}" fill="none" stroke="#111" stroke-width="0.6"/>
    <text x="${pad + 50}" y="${calY + 46}" font-family="Arial,sans-serif" font-size="5.5" font-weight="700" fill="#111" text-anchor="middle">KOTAK KALIBRASI</text>
    <text x="${pad + 50}" y="${calY + 55}" font-family="Arial,sans-serif" font-size="6.5" font-weight="800" fill="#c02a24" text-anchor="middle">100 × 100 mm</text>
    <text x="${pad + 50}" y="${calY + 64}" font-family="Arial,sans-serif" font-size="4" fill="#444" text-anchor="middle">(Tetap fisik 100 mm pada cetak 100%)</text>
    <text x="${pad + 114}" y="${calY + 14}" font-family="Arial,sans-serif" font-size="4.4" font-weight="700" fill="#111">Legenda:</text>
    <line x1="${pad + 114}" y1="${calY + 24}" x2="${pad + 132}" y2="${calY + 24}" stroke="#111" stroke-width="0.6"/><text x="${pad + 136}" y="${calY + 25.5}" font-size="4">POTONG / CUT</text>
    <line x1="${pad + 114}" y1="${calY + 34}" x2="${pad + 132}" y2="${calY + 34}" stroke="#c62828" stroke-width="0.5" stroke-dasharray="4 3"/><text x="${pad + 136}" y="${calY + 35.5}" font-size="4">JAHIT / SEW</text>
    <line x1="${pad + 114}" y1="${calY + 44}" x2="${pad + 132}" y2="${calY + 44}" stroke="#1565c0" stroke-width="0.5" stroke-dasharray="5 2 1 2"/><text x="${pad + 136}" y="${calY + 45.5}" font-size="4">LIPAT / FOLD</text>
    <line x1="${pad + 114}" y1="${calY + 54}" x2="${pad + 132}" y2="${calY + 54}" stroke="#2e7d32" stroke-width="0.5"/><text x="${pad + 136}" y="${calY + 55.5}" font-size="4">SERAT / GRAIN</text>
    <line x1="${pad + 114}" y1="${calY + 64}" x2="${pad + 132}" y2="${calY + 64}" stroke="#6a1b9a" stroke-width="0.5" stroke-dasharray="1.5 2"/><text x="${pad + 136}" y="${calY + 65.5}" font-size="4">ZIPPER</text>
    <line x1="${pad + 114}" y1="${calY + 74}" x2="${pad + 124}" y2="${calY + 74}" stroke="#c62828" stroke-width="0.6"/><text x="${pad + 136}" y="${calY + 75.5}" font-size="4">NOTCH</text>
  </g>
  ${protoLayer}
</svg>`;
}

// DXF R12-compatible ASCII in millimeters ($INSUNITS = 4)
function generateDXF(items, scale = 1, isProto = false) {
  const mmPerCm = 10 / scale;
  const out = [
    '0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC',
    '0','SECTION','2','TABLES','0','TABLE','2','LTYPE','70','2',
    '0','LTYPE','2','DASHED','70','0','3','Dashed','72','65','73','2','40','6','49','3.5','49','-2.5',
    '0','LTYPE','2','DASHDOT','70','0','3','DashDot','72','65','73','4','40','8','49','4','49','-1.5','49','1','49','-1.5',
    '0','ENDTAB','0','ENDSEC','0','SECTION','2','ENTITIES'
  ];
  const poly = (pts, layer, color, closed = true, ltype = 'CONTINUOUS') => {
    if (!pts || pts.length < 2) return;
    out.push('0','POLYLINE','8',layer,'6',ltype,'62',String(color),'66','1','70',closed?'1':'0');
    for (const [x, y] of pts) {
      out.push('0','VERTEX','8',layer,'10',round3(x * mmPerCm).toString(),'20',round3(-y * mmPerCm).toString(),'30','0');
    }
    out.push('0','SEQEND');
  };
  const line = (a, b, layer, color) => {
    out.push('0','LINE','8',layer,'62',String(color),'10',round3(a[0]*mmPerCm).toString(),'20',round3(-a[1]*mmPerCm).toString(),'30','0','11',round3(b[0]*mmPerCm).toString(),'21',round3(-b[1]*mmPerCm).toString(),'31','0');
  };
  const text = (x, y, h, str, layer, color = 7) => {
    out.push('0','TEXT','8',layer,'62',String(color),'10',round3(x).toString(),'20',round3(-y).toString(),'30','0','40',String(h),'1',str.replace(/[^\x20-\x7E]/g, ' '));
  };

  for (const it of items) {
    const m = it.p.mat.toUpperCase();
    poly(it.cut, `CUT_${m}`, 7, true, 'CONTINUOUS');
    if (it.stitch.length >= 3) poly(it.stitch, `SEW_${m}`, 1, true, 'DASHED');
    for (const f of (it.folds || [])) poly(f, `FOLD_${m}`, 5, false, 'DASHDOT');
    for (const z of (it.zips || [])) poly(z, `ZIP_${m}`, 6, false, 'DASHED');
    if (it.grain && it.grain.length >= 2) line(it.grain[0], it.grain[1], `GRAIN_${m}`, 3);
    for (const nt of (it.notches || [])) line(nt.p1, nt.p2, `NOTCH_${m}`, 1);
    const c = polyCentroid(it.cut);
    text(c[0] * mmPerCm, c[1] * mmPerCm, Math.max(4, 12 / scale), `${it.p.id} ${it.p.name}`, 'ANOTASI', 7);
  }
  if (isProto) {
    text(0, -18, 12, 'PROTOTIPE - BELUM TERVERIFIKASI', 'ANOTASI', 1);
  }
  // Physical 100x100 mm calibration box
  out.push('0','POLYLINE','8','ANOTASI','6','CONTINUOUS','62','7','66','1','70','1',
    '0','VERTEX','8','ANOTASI','10','0','20','15','30','0',
    '0','VERTEX','8','ANOTASI','10','100','20','15','30','0',
    '0','VERTEX','8','ANOTASI','10','100','20','115','30','0',
    '0','VERTEX','8','ANOTASI','10','0','20','115','30','0',
    '0','SEQEND');
  text(5, 65, 6, 'KALIBRASI 100x100 mm', 'ANOTASI', 1);
  out.push('0','ENDSEC','0','EOF');
  return out.join('\r\n');
}

// Pure JS PDF-1.4 Writer (100% offline, exact mm -> pt conversion!)
const MM2PT = 72 / 25.4;
class SimplePDF {
  constructor() { this.pages = []; this.cur = null; }
  addPage(wMm, hMm) {
    this.cur = { w: wMm * MM2PT, h: hMm * MM2PT, wMm, hMm, cmds: [] };
    this.pages.push(this.cur);
  }
  _y(yMm) { return this.cur.h - yMm * MM2PT; }
  color(r, g, b, stroke = true) { this.cur.cmds.push(`${r.toFixed(2)} ${g.toFixed(2)} ${b.toFixed(2)} ${stroke?'RG':'rg'}`); }
  lw(mm) { this.cur.cmds.push(`${(mm * MM2PT).toFixed(2)} w`); }
  dash(arr = []) { this.cur.cmds.push(`[${arr.map(x => (x * MM2PT).toFixed(2)).join(' ')}] 0 d`); }
  rect(x, y, w, h, stroke = true, fill = false) {
    this.cur.cmds.push(`${(x*MM2PT).toFixed(2)} ${(this.cur.h - (y+h)*MM2PT).toFixed(2)} ${(w*MM2PT).toFixed(2)} ${(h*MM2PT).toFixed(2)} re ${stroke&&fill?'B':fill?'f':'S'}`);
  }
  line(x1, y1, x2, y2) {
    this.cur.cmds.push(`${(x1*MM2PT).toFixed(2)} ${this._y(y1).toFixed(2)} m ${(x2*MM2PT).toFixed(2)} ${this._y(y2).toFixed(2)} l S`);
  }
  poly(pts, closed = true) {
    if (pts.length < 2) return;
    this.cur.cmds.push(`${(pts[0][0]*MM2PT).toFixed(2)} ${this._y(pts[0][1]).toFixed(2)} m`);
    for (let i = 1; i < pts.length; i++) this.cur.cmds.push(`${(pts[i][0]*MM2PT).toFixed(2)} ${this._y(pts[i][1]).toFixed(2)} l`);
    this.cur.cmds.push(closed ? 's' : 'S');
  }
  text(x, y, szPt, str, bold = false) {
    const clean = String(str).replace(/[^\x20-\x7E]/g, ' ').replace(/([\\()])/g, '\\$1');
    this.cur.cmds.push(`BT /${bold?'F2':'F1'} ${szPt.toFixed(1)} Tf ${(x*MM2PT).toFixed(2)} ${this._y(y).toFixed(2)} Td (${clean}) Tj ET`);
  }
  saveClip(x, y, w, h) {
    this.cur.cmds.push(`q ${(x*MM2PT).toFixed(2)} ${(this.cur.h - (y+h)*MM2PT).toFixed(2)} ${(w*MM2PT).toFixed(2)} ${(h*MM2PT).toFixed(2)} re W n`);
  }
  restore() { this.cur.cmds.push('Q'); }
  toBytes() {
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    add('<< /Type /Catalog /Pages 2 0 R >>');
    const pageIds = [];
    add(''); // placeholder for Pages
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    for (const pg of this.pages) {
      const stream = pg.cmds.join('\n');
      const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const pid = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pg.w.toFixed(2)} ${pg.h.toFixed(2)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`);
      pageIds.push(pid);
    }
    objs[1] = `<< /Type /Pages /Kids [${pageIds.map(i => i + ' 0 R').join(' ')}] /Count ${pageIds.length} >>`;
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objs.forEach((o, i) => {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xrefPos = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objs.length; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return new Blob([pdf], { type: 'application/pdf' });
  }
}

function generatePatternPDF(ps, opts = { mode: 'tiled', paper: 'A4', scale: 1 }, isProto = false) {
  const pdf = new SimplePDF();
  const paperSizes = { A4: [210, 297], A3: [297, 420] };
  const [pw, ph] = paperSizes[opts.paper] || [210, 297];
  const scale = opts.scale || 1;
  const mmPerCm = 10 / scale;

  const stampHeader = (title) => {
    pdf.color(0.08, 0.1, 0.09, false);
    pdf.text(12, 11, 9, `${title} | ${state.name} | Skala 1:${scale} | Checksum ${D.checksum}`, true);
    if (isProto) {
      pdf.color(0.75, 0.15, 0.13, true); pdf.lw(0.5);
      pdf.rect(12, 14, pdf.cur.wMm - 24, 8, true, false);
      pdf.color(0.75, 0.15, 0.13, false);
      pdf.text(15, 19.5, 9, PROTO_TEXT + ' — JANGAN DIGUNAKAN UNTUK POTONG PRODUKSI', true);
    }
    pdf.color(0, 0, 0, true); pdf.lw(0.25); pdf.dash([]);
  };

  // Overview page with physical 100x100 mm calibration square + legend!
  pdf.addPage(pw, ph);
  stampHeader('Ringkasan Pola');
  pdf.color(0, 0, 0, true); pdf.lw(0.6);
  pdf.rect(12, 30, 100, 100, true, false); // EXACT 100x100 mm!
  pdf.color(0, 0, 0, false);
  pdf.text(28, 76, 10, 'KOTAK KALIBRASI', true);
  pdf.color(0.75, 0.15, 0.13, false);
  pdf.text(32, 85, 12, '100 x 100 mm', true);
  pdf.color(0.3, 0.3, 0.3, false);
  pdf.text(18, 95, 7, 'Cetak skala 100% / Actual Size');
  pdf.text(120, 38, 9, 'LEGENDA GARIS:', true);
  pdf.color(0,0,0,true); pdf.lw(0.5); pdf.dash([]); pdf.line(120,46,140,46); pdf.text(143,47.5,8,'POTONG / CUT');
  pdf.color(0.78,0.16,0.16,true); pdf.dash([3,2]); pdf.line(120,54,140,54); pdf.text(143,55.5,8,'JAHIT / SEW');
  pdf.color(0.08,0.4,0.75,true); pdf.dash([4,1.5,1,1.5]); pdf.line(120,62,140,62); pdf.text(143,63.5,8,'LIPAT / FOLD');
  pdf.color(0.18,0.49,0.2,true); pdf.dash([]); pdf.line(120,70,140,70); pdf.text(143,71.5,8,'SERAT / GRAIN');
  pdf.color(0.42,0.11,0.6,true); pdf.dash([1,1.5]); pdf.line(120,78,140,78); pdf.text(143,79.5,8,'ZIPPER');
  pdf.color(0.78,0.16,0.16,true); pdf.dash([]); pdf.line(120,86,128,86); pdf.text(143,87.5,8,'NOTCH');

  pdf.color(0,0,0,false);
  let ty = 142;
  pdf.text(12, ty, 9, `Status Validasi: ${D.validation.label} | Panel: ${ps.length}`, true); ty += 7;
  ps.forEach(p => {
    if (ty > ph-15) {
      pdf.addPage(pw,ph); stampHeader('Daftar panel lanjutan'); ty=35;
      pdf.color(0,0,0,false);
    }
    pdf.text(12, ty, 8, `${p.id} - ${p.name} (${p.qty}x) : ${fmt(p.w,1)} x ${fmt(p.h,1)} cm | ${FABRIC_ROLES[p.mat]}`);
    ty += 5.6;
  });

  // Panel pages (mini, plotter, or tiled A4/A3 with 10 mm overlap)
  for (const p of ps) {
    if (p.invalidCoords || p.cut.length < 3) continue;
    const pWmm = p.w * mmPerCm, pHmm = p.h * mmPerCm;
    if (opts.mode === 'plotter') {
      const sheetW = Math.max(210, pWmm + 40), sheetH = Math.max(210, pHmm + 50);
      pdf.addPage(sheetW, sheetH);
      stampHeader(`Plotter ${p.id} ${p.name}`);
      const ox = 20, oy = 30;
      const tr = pts => pts.map(([x,y]) => [ox + x*mmPerCm, oy + y*mmPerCm]);
      pdf.color(0,0,0,true); pdf.lw(0.45); pdf.dash([]); pdf.poly(tr(p.cut), true);
      if (p.stitch.length >= 3) { pdf.color(0.78,0.16,0.16,true); pdf.dash([3,2]); pdf.poly(tr(p.stitch), true); }
      for (const f of p.folds) { pdf.color(0.08,0.4,0.75,true); pdf.dash([4,1.5,1,1.5]); pdf.poly(tr(f), false); }
      for (const z of p.zipPaths) { pdf.color(0.42,0.11,0.6,true); pdf.dash([1,1.5]); pdf.poly(tr(z), false); }
      pdf.color(0.18,0.49,0.2,true); pdf.dash([]); pdf.poly(tr(p.grainline), false);
      pdf.color(0.78,0.16,0.16,true); for (const nt of p.notches) pdf.line(ox+nt.p1[0]*mmPerCm, oy+nt.p1[1]*mmPerCm, ox+nt.p2[0]*mmPerCm, oy+nt.p2[1]*mmPerCm);
      pdf.color(0,0,0,false); pdf.text(ox + pWmm/2 - 15, oy + pHmm/2, 11, `${p.id} (${p.qty}x)`, true);
    } else {
      // Tiled 1:1 with 10 mm overlap, registration crosshairs, row/col labels, clipping region
      const margin = 15, ov = 10;
      const tileW = pw - margin * 2, tileH = ph - margin * 2 - 22;
      const cols = Math.max(1, Math.ceil((pWmm - ov) / (tileW - ov)));
      const rows = Math.max(1, Math.ceil((pHmm - ov) / (tileH - ov)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          pdf.addPage(pw, ph);
          stampHeader(`${p.id} ${p.name} [Baris ${r+1}/${rows}, Kolom ${c+1}/${cols}]`);
          const ox = margin - c * (tileW - ov);
          const oy = 28 - r * (tileH - ov);
          pdf.color(0.65,0.65,0.65,true); pdf.lw(0.18); pdf.dash([2,2]);
          pdf.rect(margin, 28, tileW, tileH, true, false);
          // Corner registration crosshairs
          [[margin,28],[margin+tileW,28],[margin,28+tileH],[margin+tileW,28+tileH]].forEach(([cx,cy]) => {
            pdf.dash([]); pdf.line(cx-3, cy, cx+3, cy); pdf.line(cx, cy-3, cx, cy+3);
          });
          pdf.saveClip(margin, 28, tileW, tileH);
          const tr = pts => pts.map(([x,y]) => [ox + x*mmPerCm, oy + y*mmPerCm]);
          pdf.color(0,0,0,true); pdf.lw(0.45); pdf.dash([]); pdf.poly(tr(p.cut), true);
          if (p.stitch.length >= 3) { pdf.color(0.78,0.16,0.16,true); pdf.dash([3,2]); pdf.poly(tr(p.stitch), true); }
          for (const f of p.folds) { pdf.color(0.08,0.4,0.75,true); pdf.dash([4,1.5,1,1.5]); pdf.poly(tr(f), false); }
          for (const z of p.zipPaths) { pdf.color(0.42,0.11,0.6,true); pdf.dash([1,1.5]); pdf.poly(tr(z), false); }
          pdf.color(0.18,0.49,0.2,true); pdf.dash([]); pdf.poly(tr(p.grainline), false);
          pdf.color(0.78,0.16,0.16,true); for (const nt of p.notches) pdf.line(ox+nt.p1[0]*mmPerCm, oy+nt.p1[1]*mmPerCm, ox+nt.p2[0]*mmPerCm, oy+nt.p2[1]*mmPerCm);
          pdf.restore();
          pdf.color(0,0,0,false);
          pdf.text(margin, ph - 8, 7.5, `Overlap 10 mm • Sejajarkan tanda silang • Grid R${r+1}C${c+1} (${rows}x${cols})`);
        }
      }
    }
  }
  return pdf.toBytes();
}

function generateSummaryPDF() {
  const pdf = new SimplePDF();
  pdf.addPage(210, 297);
  pdf.color(0,0,0,false);
  pdf.text(14, 16, 13, `RINGKASAN PROYEK: ${state.name}`, true);
  pdf.text(14, 23, 9, `Model: ${MODELS[state.model]} | Status: ${D.validation.label} | Checksum: ${D.checksum}`);
  if (D.validation.overall === 'red') {
    pdf.color(0.75,0.15,0.13,true); pdf.rect(14, 27, 182, 9, true, false);
    pdf.color(0.75,0.15,0.13,false); pdf.text(17, 33, 9, 'STATUS: INVALID / BELUM SIAP PRODUKSI', true);
  }
  pdf.color(0,0,0,false);
  let y = 44;
  pdf.text(14, y, 10, '1. SPESIFIKASI & BERAT (TERPISAH)', true); y += 6;
  pdf.text(14, y, 8.5, `Luas lantai: ${fmt(D.floorArea,2)} m2 | Vestibule: ${fmt(D.vestArea,2)} m2 | Tinggi puncak: ${fmt(D.totalHeight,1)} cm`); y += 5.5;
  pdf.text(14, y, 8.5, `Berat kain terpotong: ${fmt(D.hw.fabricWeightCutG,0)} g | Kain dibeli (+limbah/cadangan): ${fmt(D.hw.fabricWeightBoughtG,0)} g`); y += 5.5;
  pdf.text(14, y, 8.5, `Berat tanpa tiang: ${fmt(D.hw.weightNoPole,0)} g | Berat dengan tiang: ${fmt(D.hw.weightWithPole,0)} g`); y += 9;
  pdf.text(14, y, 10, '2. KEBUTUHAN KAIN', true); y += 6;
  Object.values(D.hw.matUsage).forEach(u => {
    pdf.text(14, y, 8.5, `${u.label} (${u.fabricName}, ${u.width} cm): Beli ${fmt(u.buyM,2)} m (${fmt(u.buyYd,2)} yd) | Efisiensi ${fmt(u.efficiencyPct,1)}% | ${u.price===null?'Harga kosong':rp(u.cost)}`);
    y += 5.5;
  });
  y += 5;
  pdf.text(14, y, 10, '3. BIAYA & HARGA JUAL', true); y += 6;
  pdf.text(14, y, 8.5, `Kain: ${rp(D.hw.fabricCostRp)} | Aksesori: ${rp(D.hw.accCostRp)} | Jahit: ${rp(D.hw.cutSew)} | Kemas: ${rp(D.hw.pack)} | Diskon: ${rp(D.hw.discount)}`); y += 5.5;
  pdf.text(14, y, 9, `Total HPP: ${rp(D.hw.cogs)} | Margin ${fmt(D.hw.marginPct,0)}% (Markup ${fmt(D.hw.markupPct,1)}%) -> Harga Jual: ${rp(D.hw.sellPrice)}`, true);
  return pdf.toBytes();
}

function generateCSV() {
  const rows = [
    ['Shelter Studio V6.8', state.name, 'Status', D.validation.label, 'Checksum', D.checksum],
    [],
    ['PANEL POLA', 'Nama', 'Bahan', 'Qty', 'Lebar (cm)', 'Tinggi (cm)', 'Luas Jahit (m2)', 'Luas Potong (m2)', 'Kampuh (m2)', 'Status'],
    ...D.parts.map(p => [p.id, p.name, FABRIC_ROLES[p.mat], p.qty, round2(p.w), round2(p.h), round4(p.stitchArea), round4(p.cutArea), round4(p.seamArea), p.invalidCoords?'INVALID':'OK']),
    [],
    ['BAHAN', 'Kain', 'Lebar Rol (cm)', 'Beli (m)', 'Beli (yd)', 'Efisiensi (%)', 'Berat Potong (g)', 'Berat Beli (g)', 'Harga/m', 'Subtotal (Rp)'],
    ...Object.values(D.hw.matUsage).map(u => [u.label, u.fabricName, u.width, u.buyM, round2(u.buyYd), round1(u.efficiencyPct), round2(u.weightCutG), round2(u.weightBoughtG), u.price===null?'KOSONG':u.price, Math.round(u.cost)]),
    [],
    ['AKSESORI', 'Qty', 'Satuan', 'Berat (g)', 'Biaya (Rp)'],
    ...D.hw.accRows.map(a => [a.name, a.qty, a.unit, round2(a.wG), a.unitRp===null?'KOSONG':Math.round(a.cost)]),
    [],
    ['RINGKASAN BIAYA', 'Nilai (Rp)'],
    ['Subtotal Kain', Math.round(D.hw.fabricCostRp)],
    ['Subtotal Aksesori', Math.round(D.hw.accCostRp)],
    ['Tiang (opsional)', Math.round(D.hw.poleCostRp)],
    ['Ongkos Jahit', Math.round(D.hw.cutSew)],
    ['Kemasan', Math.round(D.hw.pack)],
    ['Diskon', Math.round(D.hw.discount)],
    ['HPP Bersih', Math.round(D.hw.cogs)],
    ['Margin (%)', D.hw.marginPct],
    ['Markup (%)', round2(D.hw.markupPct)],
    ['Harga Jual', Math.round(D.hw.sellPrice)]
  ];
  return rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
const round1 = x => Math.round((Number(x) || 0) * 10) / 10;

// Unified Export Action Handlers (ALL vector exports strictly pass checkExportGate!)
function exportSlug() { return state.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 32) || 'shelter'; }
function doExpPdfReady() {
  syncExportState();
  const g = checkExportGate(D.parts, 'ready');
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${exportSlug()}-siap-potong-${ui.pdfPaper}.pdf`, generatePatternPDF(D.parts, { mode: 'tiled', paper: ui.pdfPaper, scale: 1 }, false));
  notice('PDF Siap Potong berhasil diunduh.');
}
function doExpPdfProto() {
  syncExportState();
  const g = checkExportGate(D.parts, 'proto');
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`PROTOTIPE-${exportSlug()}-${ui.pdfPaper}.pdf`, generatePatternPDF(D.parts, { mode: 'tiled', paper: ui.pdfPaper, scale: 1 }, true));
  notice('PDF PROTOTIPE berhasil diunduh (berlabel permanen).');
}
function doExpPdfPlotter(mode = 'ready') {
  syncExportState();
  const g = checkExportGate(D.parts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-plotter-1-1.pdf`, generatePatternPDF(D.parts, { mode: 'plotter', paper: ui.pdfPaper, scale: 1 }, mode === 'proto'));
  notice('PDF Plotter 1:1 berhasil diunduh.');
}
function doExpPdfMini(mode = 'ready') {
  syncExportState();
  const g = checkExportGate(D.parts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-ringkas-1-${ui.patScale}.pdf`, generatePatternPDF(D.parts, { mode: 'mini', paper: ui.pdfPaper, scale: ui.patScale }, mode === 'proto'));
  notice('PDF Skala ringkas berhasil diunduh.');
}
function expOnePdf(id, mode = 'ready') {
  syncExportState();
  const p = D.parts.find(x => x.id === id); if (!p) return;
  const g = checkExportGate([p], mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-${id}-1-1.pdf`, generatePatternPDF([p], { mode: 'tiled', paper: ui.pdfPaper, scale: 1 }, mode === 'proto'));
  notice(`PDF panel ${id} berhasil diunduh.`);
}
function expOneSvg(id, mode = 'ready') {
  syncExportState();
  const p = D.parts.find(x => x.id === id); if (!p) return;
  const g = checkExportGate([p], mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-${id}-1-${ui.patScale}.svg`, generatePatternSVG([p], ui.patScale, mode === 'proto'), 'image/svg+xml');
  notice(`SVG panel ${id} berhasil diunduh.`);
}
function doExpSvg(mode = 'ready') {
  syncExportState();
  const g = checkExportGate(D.parts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-pola-1-${ui.patScale}.svg`, generatePatternSVG(D.parts, ui.patScale, mode === 'proto'), 'image/svg+xml');
  notice('SVG pola berhasil diunduh.');
}
function dxfItems(parts) {
  const items = []; let curX = 0;
  for (const p of parts) {
    const sh = ([x,y]) => [x + curX, y];
    items.push({ p, cut: p.cut.map(sh), stitch: p.stitch.map(sh), folds: p.folds.map(f=>f.map(sh)), zips: p.zipPaths.map(z=>z.map(sh)), grain: p.grainline.map(sh), notches: p.notches.map(nt=>({p1:sh(nt.p1),p2:sh(nt.p2)})) });
    curX += p.w + 8;
  }
  return items;
}
function doExpDxf(mode = 'ready') {
  syncExportState();
  const g = checkExportGate(D.parts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  const items = dxfItems(D.parts);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-pola-1-${ui.patScale}.dxf`, generateDXF(items, ui.patScale, mode === 'proto'));
  notice('DXF pola berhasil diunduh.');
}
function expRollSvg(mat, mode = 'ready') {
  syncExportState();
  const nest = D.nesting[mat]; if (!nest) return;
  const roleParts = D.parts.filter(p => p.mat === mat);
  const g = checkExportGate(roleParts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-rol-${mat}.svg`, generatePatternSVG(roleParts, 1, mode === 'proto', nest), 'image/svg+xml');
  notice(`SVG Rol ${FABRIC_ROLES[mat]} berhasil diunduh.`);
}
function expRollDxf(mat, mode = 'ready') {
  syncExportState();
  const nest = D.nesting[mat]; if (!nest) return;
  const roleParts = D.parts.filter(p => p.mat === mat);
  const g = checkExportGate(roleParts, mode);
  if (!g.allowed) return showBlockedExportDialog(g);
  const items = nest.placed.map(it => ({
    p: it.part, cut: it.fullPoly,
    stitch: transformPoly(it.part.stitch, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y),
    folds: (it.part.folds||[]).map(f => transformPoly(f, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)),
    zips: (it.part.zipPaths||[]).map(z => transformPoly(z, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)),
    grain: transformPoly(it.part.grainline, it.part.w, it.part.h, it.deg, it.flip, it.x, it.y),
    notches: (it.part.notches||[]).map(nt => ({
      p1: transformPoly([nt.p1], it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)[0],
      p2: transformPoly([nt.p2], it.part.w, it.part.h, it.deg, it.flip, it.x, it.y)[0]
    }))
  }));
  dlFile(`${mode==='proto'?'PROTOTIPE-':''}${exportSlug()}-rol-${mat}.dxf`, generateDXF(items, 1, mode === 'proto'));
  notice(`DXF Rol ${FABRIC_ROLES[mat]} berhasil diunduh.`);
}

