/* V6.8 Asisten Desain: pencarian deterministik lokal, memakai mesin utama */
const S68=(()=>{
let res=[],job=0,q=null;
const DEF={tinggi:172,padL:183,padW:55,users:1,head:5,maxG:'',maxRp:'',lockG:false,lockRp:false,pole:135,fam:'all',n:72,lantai:true};
const need=()=>{try{return{...DEF,...JSON.parse(localStorage.getItem('s68_req'))}}catch(e){return{...DEF}}};
const poles=m=>m==='p'?1:2;
function make(m,r,kl,kh,fab){
  const duo=r.users>1&&m!=='pt',same=state.model===m&&state.n===(duo?2:1);
  const c=same?structuredClone(state):preset(m,duo?2:1);
  if(!same)for(const k in state)if(/(Rp|Price|Pct)$|^(includePole|poleG|pegG|lineG)$/.test(k)&&!/^(fly|floor|net|solid|rein)Price$/.test(k))c[k]=state[k];
  const rd=v=>Math.round(v*2)/2;
  if(m==='pt'){const P=c.protrail.P0,f=rd(P.L*kl)/P.L;P.L*=f;P.px*=f;P.H=rd(P.H*kh);}
  else{c.L=rd(c.L*kl);c.H=rd(c.H*kh);c.FL=Math.max(c.FL,r.padL+10);}
  if(fab!==state.flyType||!same){applyFabric(c,'fly',fab);c.flyPrice=fab===state.flyType?state.flyPrice:FABRICS[fab][3];}
  Object.assign(c.fit,{height:r.tinggi,padL:r.padL,padW:r.padW,users:duo?2:1,pose:'lie'});
  return cleanState(c);
}
function evaluate(s){
  const geo=s.model==='pt'?buildProTrailGeometry(s):null,parts=generatePatterns(s,geo),nest={};
  for(const k of Object.keys(FABRIC_ROLES))if(parts.some(p=>p.mat===k))nest[k]=nestMaterial(parts,k,s[k+'Width']||150,s.gap,!!s[k+'Rot'],s[k+'Flip']===true);
  const hw=computeHardwareAndCost(s,geo,parts,nest),fit=evaluateHumanFit(s,geo);
  const val=validateConstruction(s,parts,geo,computeSeamAnalysis(parts),nest,fit,hw);
  const N=Object.values(nest),ef=N.filter(n=>n.efficiencyPct>0);
  return{s,g:s.includePole?hw.weightWithPole:hw.weightNoPole,rp:hw.cogs,incomplete:!!hw.incompleteCost,
    head:fit.minHeadClear,len:fit.innerLen,wid:fit.innerWid,pole:!!fit.poleCollision,poleH:geo?geo.O.A[1]:s.H,poles:poles(s.model),
    parts:parts.reduce((a,p)=>a+(p.qty||1),0),eff:ef.length?ef.reduce((a,n)=>a+n.efficiencyPct,0)/ef.length:null,
    red:val.issues.filter(i=>i.sev==='red').map(i=>i.msg),warn:val.issues.length,
    fits:N.every(n=>n.verifyOk&&!n.unplaced&&!n.overlapCount)};
}
function judge(c,r){
  const f=[];
  if(c.red.length)f.push('Validator: '+c.red[0]);
  if(!c.fits)f.push('Nesting tidak valid / panel belum muat');
  if(c.pole)f.push('Tiang berbenturan dengan matras');
  if(!(c.head>=r.head))f.push('Ruang kepala kurang dari '+r.head+' cm');
  if(!(c.len>=r.padL))f.push('Panjang dalam kurang dari matras');
  if(c.poleH>r.pole)f.push('Butuh tiang '+Math.round(c.poleH)+' cm');
  if(r.lockG&&r.maxG&&c.g>+r.maxG)f.push('Berat melebihi batas '+Math.round(c.g-r.maxG)+' g');
  if(r.lockRp&&r.maxRp){if(c.incomplete)f.push('Anggaran belum dapat dipastikan (harga tidak lengkap)');else if(c.rp>+r.maxRp)f.push('Melebihi anggaran '+rp(c.rp-r.maxRp));}
  return f;
}
const OBJ=[['g',1],['rp',1],['head',-1],['parts',1]];
const dominates=(a,b)=>OBJ.every(([k,d])=>a[k]*d<=b[k]*d)&&OBJ.some(([k,d])=>a[k]*d<b[k]*d);
function score(list,r){
  const nm=(k,v,d)=>{const a=list.map(c=>c[k]),lo=Math.min(...a),hi=Math.max(...a);return hi>lo?(d>0?hi-v:v-lo)/(hi-lo):1};
  list.forEach(c=>{const x=[nm('g',c.g,1),c.incomplete?null:nm('rp',c.rp,1),nm('head',c.head,-1),nm('parts',c.parts,1),c.eff==null?null:c.eff/100].filter(v=>v!=null);
    c.score=Math.round(100*x.reduce((a,v)=>a+v,0)/x.length);c.pareto=!list.some(o=>o!==c&&dominates(o,c));});
}
function picks(list){
  const out=[],add=(t,arr,f)=>{const c=[...arr].sort(f)[0];if(!c)return;const o=out.find(x=>x.c===c);o?o.t+=', '+t:out.push({t,c});};
  add('Ultralight',list,(a,b)=>a.g-b.g);add('Ekonomis',list.filter(c=>!c.incomplete),(a,b)=>a.rp-b.rp);
  add('Nyaman',list,(a,b)=>b.head-a.head||b.wid-a.wid);add('Mudah dibuat',list,(a,b)=>a.parts-b.parts||a.warn-b.warn);
  add('Seimbang',list,(a,b)=>b.score-a.score);return out;
}
function plan(r){
  const fam=r.fam==='all'?(r.users>1?['a','p','t']:['pt','a','p','t']).filter(m=>!r.lantai||m!=='t'):[r.fam],all=[];
  for(const kl of[1,.95,1.07])for(const kh of[1,.93,1.08])for(const fab of[1,3,0,5])for(const m of fam)all.push([m,kl,kh,fab]);
  return all.slice(0,r.n);
}
function read(){const r={};for(const k in DEF){const e=$('s68-'+k);r[k]=e.type==='checkbox'?e.checked:k==='fam'?e.value:e.value===''?'':+e.value;}
  try{localStorage.setItem('s68_req',JSON.stringify(r))}catch(e){}return r;}
function run(){
  const r=read(),id=++job,list=plan(r),done=[];let i=0,err=0;q=r;
  const step=()=>{if(id!==job||!$('s68-out'))return;
    const t=performance.now();
    while(i<list.length&&performance.now()-t<60){try{const[m,kl,kh,f]=list[i++];done.push(evaluate(make(m,r,kl,kh,f)))}catch(e){err++}}
    $('s68-out').textContent=`Mengevaluasi ${i}/${list.length}…`;
    if(i<list.length)setTimeout(step,0);else show(done,r,err);};
  step();
}
function show(done,r,err){
  done.forEach(c=>c.fail=judge(c,r));
  const ok=done.filter(c=>!c.fail.length);score(ok,r);
  const out=ok.length?picks(ok):done.sort((a,b)=>a.fail.length-b.fail.length||a.g-b.g).slice(0,3).map(c=>({t:'Terdekat (tidak memenuhi)',c}));
  res=out;
  const card=({t,c},i)=>`<div class="note ${c.fail.length?'warn':''}" style="margin:8px 0"><b>${t}</b>: ${esc(c.s.name)}, ${esc(FABRICS[c.s.flyType][0])}<br>
${Math.round(c.g)} g · ${c.incomplete?'biaya tidak lengkap':rp(c.rp)} · kepala ${Math.round(c.head)} cm · dalam ${Math.round(c.len)}×${Math.round(c.wid)} cm · tiang ${c.poles}×${Math.round(c.poleH)} cm · ${c.parts} potong${c.eff==null?'':' · nesting '+Math.round(c.eff)+'%'}
<br><small>${c.fail.length?esc(c.fail.join('; ')):`Lolos validasi digital. Skor ${c.score}/100${c.pareto?', Pareto':''}. ${r.maxG&&c.g>+r.maxG?'Di atas target berat. ':''}${r.maxRp&&c.rp>+r.maxRp?'Di atas target biaya. ':''}Belum diuji fisik.`}</small><br>
<button type="button" class="btn" style="min-height:44px" onclick="S68.apply(${i})">Gunakan desain</button></div>`;
  $('s68-out').innerHTML=(ok.length?`${ok.length} dari ${done.length} kandidat memenuhi batas wajib.`:`Tidak ditemukan kandidat valid dalam ${done.length} kandidat yang dicari. Ini belum berarti mustahil: longgarkan batas yang disebut di bawah.`)+(err?` ${err} gagal dihitung.`:'')+out.map(card).join('');
}
function apply(i){
  const c=res[i]?.c;if(!c)return;
  const before=JSON.stringify(state);
  try{const n=cleanState(structuredClone(c.s));state=n;solve(state,true);pushUndo(before);scheduleSave();closeDialog();renderAll(true);notice('Desain diterapkan. Bisa diurungkan.');}
  catch(e){state=cleanState(JSON.parse(before));solve(state,true);renderAll(true);notice('Gagal menerapkan: '+e.message);}
}
function open(){
  const r=need();
  const f=(k,l)=>`<label>${l}<input id="s68-${k}" type="number" inputmode="decimal" value="${r[k]}" style="width:100%;min-height:44px"></label>`;
  const sel=(k,l,o)=>`<label>${l}<select id="s68-${k}" style="width:100%;min-height:44px">${o.map(([v,t])=>`<option value="${v}" ${String(r[k])===String(v)?'selected':''}>${t}</option>`).join('')}</select></label>`;
  const ck=(k,l)=>`<label><input id="s68-${k}" type="checkbox" ${r[k]?'checked':''}> ${l}</label>`;
  openDialog(`<h2>Asisten Desain</h2><p class="small">Variasi parametrik dan aturan lokal, bukan AI bahasa.</p>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${f('tinggi','Tinggi badan (cm)')}${sel('users','Pengguna',[[1,'1'],[2,'2']])}${f('padL','Panjang matras')}${f('padW','Lebar matras')}${f('head','Sisa ruang kepala min.')}${f('pole','Tiang maksimum (cm)')}${f('maxG','Target berat (g)')}${ck('lockG','Wajib')}${f('maxRp','Anggaran (Rp)')}${ck('lockRp','Wajib')}${ck('lantai','Perlu lantai dan jaring (tanpa Tarp)')}${sel('fam','Model',[['all','Semua'],...Object.entries(MODELS)])}${sel('n','Pencarian',[[36,'Cepat'],[72,'Seimbang'],[144,'Mendalam']])}</div>
<div class="row" style="gap:8px;margin:10px 0"><button type="button" class="btn" style="min-height:44px" onclick="S68.run()">Buat desain</button><button type="button" class="btn" style="min-height:44px" data-do="closeDialog">Tutup</button></div><div id="s68-out" style="max-height:45vh;overflow:auto"></div>`);
}
return{open,run,apply,make,evaluate,judge,dominates,DEF};
})();
