/* V6.7 Optimasi kain */
const S67=(()=>{
const buyLen=(m,inc,min)=>{const n=Math.max(m,min||0);return inc>0?Math.ceil(n/inc-1e-9)*inc:n};
const rp=v=>'Rp'+Math.round(v).toLocaleString('id-ID');
const $=id=>document.getElementById('s67-'+id);
let run=0,best=null;
function expand(parts,mat){const a=[];parts.filter(p=>p.mat===mat).forEach(p=>{for(let c=1;c<=(p.qty||1);c++)a.push({...p,_copy:c})});return a}
function orders(items,n){
 const per=p=>polyLen2D(p.cut,true);
 const list=[(a,b)=>b.area-a.area,(a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h),(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w-a.w||b.h-a.h,(a,b)=>per(b)-per(a)].map(f=>[...items].sort(f));
 let seed=67;const r=()=>(seed=(seed*16807)%2147483647)/2147483647;
 while(list.length<n){const o=[...list[0]];for(let k=0;k<1+list.length%4;k++){const i=r()*o.length|0,j=r()*o.length|0;[o[i],o[j]]=[o[j],o[i]]}list.push(o)}
 return list.slice(0,n)}
const better=(a,b)=>!b||(a.verifyOk&&!a.unplaced?0:1)-(b.verifyOk&&!b.unplaced?0:1)||a.unplaced-b.unplaced||a.height-b.height;
async function optimize(c,mat,o,token){
 c={...c,[mat+'Width']:o.width-o.left-o.right,gap:o.gap};
 const usable=c[mat+'Width'];
 const geo=c.model==='pt'?buildProTrailGeometry(c):null, parts=generatePatterns(c,geo), items=expand(parts,mat);
 let top=null;
 for(const ord of orders(items,o.n)){
  await new Promise(f=>setTimeout(f,0)); if(token!==run)break;
  const res=runPolygonNestingPass(ord,usable,o.gap,!!c[mat+'Rot'],c[mat+'Flip']===true);
  const d=better(res,top); if(d===true||d<0)top=res;
 }
 if(!top)return null;
 const len=(top.height+o.start+o.end)/100, buy=buyLen(len,o.inc,o.min);
 const area=top.placed.reduce((t,i)=>t+(i.part.cutArea||0),0);
 return {...top,mat,rollW:usable,parts,o,len,buy,area,eff:len?area/(len*usable/100)*100:0,use:buy?area/(buy*o.width/100)*100:0,
  cost:o.price>0?buy*o.price:null,split:items.filter(p=>p.isSplit||p.edges?.some(e=>e.isSplit)).length,
  ok:items.length>0&&top.verifyOk&&!top.unplaced,sig:D.checksum}}
function read(){const v=k=>{const x=parseFloat($(k).value);return Number.isFinite(x)&&x>=0?x:0};
 const o={width:v('width'),left:v('left'),right:v('right'),start:v('start'),end:v('end'),gap:Math.max(.1,v('gap')),price:v('price'),inc:v('inc'),min:v('min'),n:+$('mode').value};
 if(o.width-o.left-o.right<20)throw new Error('Lebar efektif minimal 20 cm.');return o}
const fresh=()=>best&&best.sig===D.checksum;
const msg=t=>{$('out').textContent=t};
async function start(){let o;try{o=read()}catch(e){return msg(e.message)}
 const token=++run;best=null;$('view').innerHTML='';msg('Menghitung…');
 const r=await optimize(state,$('mat').value,o,token);
 if(!r)return msg('Dihentikan sebelum ada hasil.');
 best=r;show()}
function show(){const r=best;
 msg(`${r.ok?'VALID':'TIDAK VALID'} (hasil terbaik yang ditemukan)\nPanjang layout: ${r.len.toFixed(2)} m\nPembelian: ${r.buy.toFixed(2)} m\nEfisiensi layout: ${r.eff.toFixed(1)}%\nPemanfaatan pembelian: ${r.use.toFixed(1)}%\nBiaya kain: ${r.cost===null?'harga belum diisi':rp(r.cost)}\nPotongan: ${r.placed.length}${r.ok?'':'\n'+r.verifyErrors.slice(0,5).join('\n')+(r.unplaced?`\n${r.unplaced} potongan belum ditempatkan`:'')}`);
 if(r.placed.length)$('view').innerHTML=svg().replace(/<svg /,'<svg style="max-width:100%;height:auto;background:#fff" ')}
const svg=()=>generatePatternSVG(best.parts.filter(p=>p.mat===best.mat),1,!best.ok,best);
function dl(kind){
 if(!fresh())return msg('Desain berubah atau belum dioptimasi. Jalankan Optimasi lagi.');
 if(!best.ok)return msg('Ekspor potong diblokir: layout tidak valid.');
 if(kind==='svg')return dlFile(`potong-${best.mat}.svg`,svg(),'image/svg+xml');
 const o=best.o, seq=[...best.placed].sort((a,b)=>a.y-b.y||a.x-b.x);
 const rows=[['Urutan','ID potongan','Nama','Material','X dari tepi kiri cm','Y dari awal rol cm','Lebar cm','Panjang cm','Putar','Cermin','Selesai'],
  ...seq.map((i,k)=>[k+1,`${i.part.id}#${i.copy}`,i.part.name,best.mat,(i.x+o.left).toFixed(1),(i.y+o.start).toFixed(1),i.w.toFixed(1),i.h.toFixed(1),i.deg,i.flip?'ya':'tidak',''])];
 dlFile(`urutan-potong-${best.mat}.csv`,rows.map(r=>r.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv')}
async function compare(){let o;try{o=read()}catch(e){return msg(e.message)}
 const token=++run,mat=$('mat').value,out=[];
 for(const w of [100,120,140,150,152,160,180,200,250]){
  msg(`Membandingkan ${w} cm…`);
  const r=await optimize(state,mat,{...o,width:w,n:3},token); if(token!==run)break; if(r)out.push([w,r])}
 msg('Biaya tidak dibandingkan karena harga tiap lebar bisa berbeda.');
 $('view').innerHTML='<div style="overflow-x:auto"><table style="width:100%;text-align:right"><tr><th>Lebar</th><th>Beli m</th><th>Potongan</th><th>Sambung</th><th>Efisiensi</th><th>Status</th></tr>'+out.map(([w,r])=>`<tr><td>${w}</td><td>${r.buy.toFixed(2)}</td><td>${r.placed.length}</td><td>${r.split}</td><td>${r.eff.toFixed(1)}%</td><td>${r.ok?'valid':'gagal'}</td></tr>`).join('')+'</table></div>'}
function open(){
 let d=document.getElementById('s67');
 if(!d){d=document.createElement('dialog');d.id='s67';
  d.style.cssText='width:min(560px,96vw);max-height:92dvh;overflow:auto;border:1px solid #0f766e;border-radius:12px;padding:14px;background:var(--card,Canvas);color:CanvasText';
  const f=(k,l,v)=>`<label>${l}<input id="s67-${k}" type="number" inputmode="decimal" min="0" step="any" value="${v}" style="width:100%;min-height:44px"></label>`;
  const b=(a,l)=>`<button type="button" data-a="${a}" style="min-height:44px;padding:0 12px">${l}</button>`;
  d.innerHTML=`<h3>Optimasi kain V6.7</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><label>Material<select id="s67-mat" style="width:100%;min-height:44px"></select></label><label>Mode<select id="s67-mode" style="width:100%;min-height:44px"><option value="3">Cepat</option><option value="8" selected>Seimbang</option><option value="24">Hemat maksimal</option></select></label>${f('width','Lebar kain cm',150)+f('gap','Jarak antar pola cm',state.gap||.5)+f('left','Tepi kiri cm',0)+f('right','Tepi kanan cm',0)+f('start','Margin awal cm',0)+f('end','Margin akhir cm',0)+f('price','Harga per meter Rp',0)+f('inc','Kelipatan beli m',.5)+f('min','Minimum beli m',0)}</div><p style="display:flex;flex-wrap:wrap;gap:6px">${b('go','Optimasi')+b('stop','Hentikan')+b('cmp','Bandingkan lebar')+b('svg','Unduh SVG')+b('csv','Unduh urutan potong')+b('x','Tutup')}</p><div id="s67-out" style="white-space:pre-line"></div><div id="s67-view"></div>`;
  d.onclick=e=>{const a=e.target.dataset?.a;if(a==='go')start();else if(a==='stop')run++;else if(a==='cmp')compare();else if(a==='svg'||a==='csv')dl(a);else if(a==='x'){run++;d.close()}};
  document.body.appendChild(d);
  $('mat').onchange=()=>{best=null;$('width').value=state[$('mat').value+'Width']||150}}
 const roles=[...new Set(D.parts.map(p=>p.mat))];
 $('mat').innerHTML=roles.map(r=>`<option>${r}</option>`).join('');$('width').value=state[roles[0]+'Width']||150;
 best=null;$('view').innerHTML='';msg('');d.showModal()}
function tests(rec){
 const box=(w,h,id,qty)=>({id,mat:'x',qty,w,h,cut:[[0,0],[w,0],[w,h],[0,h]],area:w*h,cutArea:w*h/1e4});
 const two=expand([box(75,100,'A',2)],'x');
 const b=runPolygonNestingPass(two,150,1,false,false);
 rec('V6.7 B: jarak 1 cm tidak muat berdampingan',b.verifyOk&&b.height>=201,b.height);
 const q=runPolygonNestingPass(expand([box(30,30,'Q',4)],'x'),150,.5,false,false);
 rec('V6.7 I: quantity 4 = 4 instance',q.placed.length===4&&new Set(q.placed.map(i=>i.copy)).size===4&&q.verifyOk);
 rec('V6.7 H: rotasi terkunci',q.placed.every(i=>i.deg===0||i.deg===180));
 rec('V6.7 C: 100x200 = 2 m²',Math.abs(Math.abs(signedArea2D(box(100,200).cut))/1e4-2)<1e-9);
 rec('V6.7 D: segitiga 0,5 m²',Math.abs(Math.abs(signedArea2D([[0,0],[100,0],[0,100]]))/1e4-.5)<1e-9);
 rec('V6.7 E: 3,26 m → 3,5 m',buyLen(3.26,.5,0)===3.5);
 rec('V6.7 F: Rp280.000',buyLen(3.26,.5,0)*80000===280000)}
return {open,tests,buyLen}})();
