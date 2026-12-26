/* V6.3: editor titik ProTrail. Tiap gerakan dipetakan ke parameter P0 asli. */
window.vtx = (() => {
  const MAP = { A:{x:['px',1],y:['H',1]}, F:{y:['hf',1],z:['w0',-2]}, back:{x:['px',1],z:['bw',-1]},
    h0:{x:['L',1]}, h1:{x:['L',1],z:['w1',-1]}, c1:{z:['w0',-1]} };
  const NAME = { A:'Puncak tiang', F:'Puncak kaki', back:'Sudut belakang', h0:'Kepala depan', h1:'Kepala belakang', c1:'Kaki belakang' };
  let on=false, sel='A', axis='x', snap=1, proj=null, drag=null;
  const cv=document.getElementById('canvas'), bar=document.createElement('div');
  bar.style.cssText='position:absolute;left:8px;bottom:56px;right:8px;display:flex;flex-wrap:wrap;gap:4px;z-index:5;pointer-events:none';
  const ctl='min-height:44px;min-width:44px;border:1px solid #64748b;border-radius:8px;background:#fff;color:#1e293b;padding:0 6px;width:auto;margin:0;pointer-events:auto';
  bar.innerHTML=`<button id="vOn" style="${ctl}">Edit titik</button><select id="vAx" aria-label="Kunci sumbu" style="${ctl}"></select><select id="vSn" aria-label="Snap" style="${ctl}"><option value="0.1">1 mm</option><option value="0.5">5 mm</option><option value="1" selected>1 cm</option><option value="5">5 cm</option><option value="10">10 cm</option></select><input id="vVal" type="number" step="0.1" aria-label="Nilai parameter (cm)" style="${ctl};width:76px">`;
  cv.parentElement.appendChild(bar);
  const q=id=>bar.querySelector('#'+id);
  const points=()=>{ const P=D.ptGeo.P0, t=v=>Math.tan((v||0)*Math.PI/180);
    return { A:[clamp(P.px,50,P.L-35)+P.H*t(P.poleTilt),P.H,0], F:[P.hf*t(P.footTilt),P.hf,-P.w0/2], back:[clamp(P.px,50,P.L-35),0,-P.bw], h0:[P.L,0,0], h1:[P.L,0,-P.w1], c1:[0,0,-P.w0] }; };
  const key=()=>MAP[sel][axis];
  function ui3(){ const pt=state.model==='pt'; bar.style.display=pt?'flex':'none';
    for(const id of ['vAx','vSn','vVal']) q(id).hidden=!on;
    q('vOn').textContent=on?'Selesai':'Edit titik'; if(!pt||!on) return;
    if(!MAP[sel][axis]) axis=Object.keys(MAP[sel])[0];
    q('vAx').innerHTML=Object.keys(MAP[sel]).map(a=>`<option value="${a}" ${a===axis?'selected':''}>${a.toUpperCase()} (${MAP[sel][a][0]})</option>`).join('');
    if(document.activeElement!==q('vVal')) q('vVal').value=+(+state.protrail.P0[key()[0]]).toFixed(1); }
  function apply(v,full){ const before=JSON.stringify(state);
    try{ const n=JSON.parse(before); n.protrail.P0[key()[0]]=v; state=cleanState(n); solve(state,full); return true; }
    catch(e){ state=cleanState(JSON.parse(before)); solve(state,true); notice('Perubahan dibatalkan: '+e.message); return false; } }
  function commit(snapshot){ if(snapshot===JSON.stringify(state)) return; solve(state,true); pushUndo(snapshot); scheduleSave(); renderAll(true); }
  q('vOn').onclick=()=>{on=!on; draw3D(); ui3();};
  q('vAx').onchange=e=>{axis=e.target.value; ui3(); draw3D();};
  q('vSn').onchange=e=>snap=+e.target.value;
  q('vVal').onchange=e=>{ const v=parseFloat(e.target.value), b=JSON.stringify(state); if(Number.isFinite(v)&&apply(v,true)) commit(b); e.target.blur(); ui3(); draw3D(); };
  window.addEventListener('pointerdown',e=>{
    if(!on||e.target!==cv||state.model!=='pt'||!proj||drag) return;
    const r=cv.getBoundingClientRect(), m=[e.clientX-r.left,e.clientY-r.top], P=points();
    const hit=Object.keys(P).map(k=>{const a=proj(P[k]);return [Math.hypot(a[0]-m[0],a[1]-m[1]),k]}).sort((a,b)=>a[0]-b[0])[0];
    if(hit[0]>24) return;
    e.stopImmediatePropagation(); e.preventDefault(); sel=hit[1]; notice(NAME[sel]); ui3(); draw3D(); cv.setPointerCapture(e.pointerId);
    const p=P[sel], u=p.slice(); u['xyz'.indexOf(axis)]+=10; const a=proj(p), b=proj(u);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,v:[b[0]-a[0],b[1]-a[1]],start:state.protrail.P0[key()[0]],before:JSON.stringify(state)};
  },true);
  window.addEventListener('pointermove',e=>{ if(!drag||e.pointerId!==drag.id) return; e.stopImmediatePropagation();
    const [vx,vy]=drag.v, l=vx*vx+vy*vy; if(l<4){notice('Putar kamera: sumbu ini tegak lurus layar.');return;}
    const d=((e.clientX-drag.x)*vx+(e.clientY-drag.y)*vy)/l*10, val=Math.round((drag.start+d*key()[1])/snap)*snap;
    if(val!==state.protrail.P0[key()[0]]){apply(val,false); draw3D(); ui3();} },true);
  const end=e=>{ if(!drag||e.pointerId!==drag.id) return; const b=drag.before; drag=null;
    if(e.type==='pointercancel'){state=cleanState(JSON.parse(b)); solve(state,true); renderAll(true);} else commit(b); draw3D(); ui3(); };
  window.addEventListener('pointerup',end,true); window.addEventListener('pointercancel',end,true);
  return { draw(ctx,pr){ proj=pr; ui3(); if(!on||state.model!=='pt') return;
    for(const [k,p] of Object.entries(points())){ const a=pr(p); ctx.beginPath(); ctx.arc(a[0],a[1],k===sel?9:6,0,7); ctx.fillStyle=k===sel?'#0d9488':'#fff'; ctx.fill(); ctx.strokeStyle='#0f172a'; ctx.stroke(); }
    const p=points()[sel]; Object.keys(MAP[sel]).forEach(ax=>{ const u=p.slice(); u['xyz'.indexOf(ax)]+=25; const a=pr(p), b=pr(u);
      ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.strokeStyle={x:'#dc2626',y:'#16a34a',z:'#2563eb'}[ax]; ctx.lineWidth=ax===axis?4:2; ctx.stroke(); ctx.lineWidth=1; }); },
    points };
})();
draw3D();
