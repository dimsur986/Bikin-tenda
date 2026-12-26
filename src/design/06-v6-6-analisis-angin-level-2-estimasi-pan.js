/* V6.6 Analisis angin. Level 2: estimasi panel tersederhana (bukan FEA/CFD). Hanya membaca D. */
window.S66=(()=>{
const KEY='shelter-studio-v6.6-angin', DEF={v:30,dir:90,rho:1.225,cpw:0.8,cpl:-0.5,T:0,Do:'',Di:'',E:'',K:''};
let p={...DEF}; try{p={...DEF,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch(e){}
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mean=a=>[0,1,2].map(i=>a.reduce((t,q)=>t+q[i],0)/a.length);
/* panel dalam cm, sama dengan yang digambar renderer */
function panels(){const s=D.s; if(s.model==='pt')return D.ptGeo.outer.map((o,i)=>({id:'P'+(i+1),n:o.n,pts:o.pts}));
 const L=s.L/2,W=s.W/2,H=s.H,G=s.G,r=[]; const add=(n,...pts)=>r.push({id:'P'+(r.length+1),n,pts});
 if(s.model==='p'){const c=[[-L,G,W],[L,G,W],[L,G,-W],[-L,G,-W]];c.forEach((a,i)=>add('Sisi '+(i+1),a,c[(i+1)%4],[0,H,0]));}
 else{const F=[-L,H,0],B=[L,H,0];add('Atap kiri',[-L,G,-W],[L,G,-W],B,F);add('Atap kanan',[-L,G,W],F,B,[L,G,W]);
  if(s.model==='a'){const vf=[-L-s.V,G,0],vb=[L+(s.asym?s.Vrear:s.V),G,0];add('Vestibule depan kiri',[-L,G,-W],vf,F);add('Vestibule depan kanan',vf,[-L,G,W],F);add('Belakang kiri',[L,G,-W],B,vb);add('Belakang kanan',vb,B,[L,G,W]);}}
 return r;}
/* list: panel cm; keluaran SI */
function calc(list,o){const V=o.v/3.6,q=0.5*o.rho*V*V,a=o.dir*Math.PI/180,from=[Math.cos(a),0,Math.sin(a)];
 const C=mean(list.map(x=>mean(x.pts))).map(x=>x/100),F=[0,0,0],Mo=[0,0,0];let proj=0,area=0;
 const rows=list.map(x=>{const P=x.pts.map(v=>v.map(c=>c/100)),f=[0,0,0];let A=0,ap=0;
  for(let i=1;i<P.length-1;i++){let n=cross(sub(P[i],P[0]),sub(P[i+1],P[0]));const l=Math.hypot(...n);if(l<1e-10)continue;const t=l/2,c=mean([P[0],P[i],P[i+1]]);
   n=n.map(v=>v/l);if(dot(n,sub(c,o.ref||C))<0)n=n.map(v=>-v);
   const cs=dot(n,from),Cp=cs>1e-9?o.cpw*cs:o.cpl,df=n.map(v=>-v*q*Cp*t),m=cross(c,df);
   A+=t;ap+=t*Math.max(0,cs);df.forEach((v,k)=>{f[k]+=v;F[k]+=v;Mo[k]+=m[k]});}
  area+=A;proj+=ap;const N=Math.hypot(...f);return{id:x.id,n:x.n,A,proj:ap,F:N,p:A?N/A:0,f,pts:x.pts}});
 return{q,V,rows,area,proj,F,H:Math.hypot(F[0],F[2]),up:F[1],M:Math.hypot(Mo[0],Mo[2])};}
const sweep=(st=15)=>Array.from({length:360/st},(_,i)=>({dir:i*st,...calc(panels(),{...p,dir:i*st})}));
function poles(){const s=D.s;const l=s.model==='pt'?D.ptGeo.poles.map(x=>[x.label,x.len]):s.model==='p'?[['Tiang tengah',s.H]]:[['Tiang depan',s.H],['Tiang belakang',s.H]];
 const d=+p.Do/1000,di=+p.Di/1000,E=+p.E*1e9,K=+p.K,ok=d>0&&di>=0&&d>di&&p.Di!==''&&E>0&&K>0;
 return l.map(([n,cm])=>({n,L:cm/100,Pcr:ok?Math.PI**2*E*Math.PI*(d**4-di**4)/64/(K*cm/100)**2:null}));}
function guys(){if(D.s.model!=='pt')return[];return D.ptGeo.guys.map((g,i)=>{const v=sub(g.to,g.from),h=Math.hypot(v[0],v[2]),th=Math.atan2(Math.abs(v[1]),h);return{id:'G'+(i+1),L:Math.hypot(...v)/100,deg:th*180/Math.PI,H:p.T*Math.cos(th),V:p.T*Math.sin(th)}});}
function svg(r){const max=Math.max(...r.rows.map(x=>x.p),1e-9),pr=v=>[v[0]*.87+v[2]*.5,-v[1]+(v[2]*.87-v[0]*.5)*.45];
 const all=r.rows.flatMap(x=>x.pts.map(pr)),xs=all.map(v=>v[0]),ys=all.map(v=>v[1]),x0=Math.min(...xs)-10,y0=Math.min(...ys)-10;
 const dep=x=>{const c=mean(x.pts);return c[2]*.87-c[0]*.5+c[1]*.45};
 return `<svg viewBox="${x0} ${y0} ${Math.max(...xs)-x0+10} ${Math.max(...ys)-y0+10}" style="width:100%;max-height:300px">`+[...r.rows].sort((a,b)=>dep(a)-dep(b)).map(x=>`<polygon points="${x.pts.map(v=>pr(v).join()).join(' ')}" fill="hsl(${200-200*x.p/max} 75% 55%)" fill-opacity=".85" stroke="#334155"><title>${x.id} ${x.n}: ${x.p.toFixed(1)} Pa</title></polygon>`).join('')+`</svg><div style="height:10px;background:linear-gradient(90deg,hsl(200 75% 55%),hsl(100 75% 55%),hsl(0 75% 55%))"></div><small>Gaya neto per luas panel: 0 sampai ${max.toFixed(1)} Pa (skala relatif; merah bukan berarti gagal)</small>`;}
const NOTE='ANALISIS TEKNIK BERDASARKAN MODEL DAN DATA YANG TERSEDIA. HASIL BELUM MERUPAKAN SERTIFIKASI KESELAMATAN.';
const METHOD='Level 2. q=0,5·ρ·V². Windward: Cp=Cpw·cos α; sisi lain: Cp=Cpl; F=q·Cp·A per segitiga, normal ke luar. Arah = ASAL angin: 0° dari +X, 90° dari +Z. Momen terhadap titik asal di tanah. Tanpa gust, wake, shielding, tekanan internal, deformasi kain. Cp adalah asumsi yang bisa diubah, bukan hasil uji. Tegangan kain, gaya tali akibat angin, reaksi tiang/anchor: BELUM TERSEDIA.';
const f=(x,n=1)=>x.toFixed(n), tab=(h,r)=>`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:left"><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${r.map(a=>`<tr>${a.map(x=>`<td style="border-top:1px solid #94a3b8;padding:3px">${x}</td>`).join('')}</tr>`).join('')}</table></div>`;
function report(){const r=calc(panels(),p),sw=sweep(),by=[...sw].sort((a,b)=>a.H-b.H),top=[...r.rows].sort((a,b)=>b.F-a.F)[0];
 return `<p><b>${String(D.s.name).replace(/[<>&]/g,'')}</b>, checksum ${D.checksum}<br>${p.v} km/jam dari ${p.dir}°, ρ ${p.rho}, Cpw ${p.cpw}, Cpl ${p.cpl}</p>
 <p>q <b>${f(r.q,2)} Pa</b> · luas ${f(r.area,2)} m² · proyeksi ${f(r.proj,2)} m²<br>Gaya horizontal <b>${f(r.H)} N</b> · vertikal (+ = angkat) <b>${f(r.up)} N</b> · momen ${f(r.M)} N·m<br>Panel terbesar: ${top.id} ${top.n}</p>${svg(r)}
 ${tab(['Panel','m²','Pa','N'],r.rows.map(x=>[x.id+' '+x.n,f(x.A,2),f(x.p),f(x.F)]))}
 <h4>Perbandingan arah (tiap 15°)</h4><p>Gaya horizontal terendah ${by[0].dir}°, tertinggi ${by.at(-1).dir}°.</p>${tab(['Asal','Horizontal N','Angkat N','Momen N·m'],sw.map(x=>[x.dir+'°',f(x.H),f(x.up),f(x.M)]))}
 <h4>Tiang (Euler ideal, bukan kapasitas aman)</h4>${tab(['Tiang','Panjang m','Pcr N'],poles().map(x=>[x.n,f(x.L,2),x.Pcr==null?'Belum tersedia: isi D, d, E, K':f(x.Pcr,0)]))}
 <h4>Guyline pada pretension input</h4>${guys().length?tab(['ID','Panjang m','Sudut°','H N','V N'],guys().map(x=>[x.id,f(x.L,2),f(x.deg),f(x.H),f(x.V)])):'<p>Geometri guyline model ini belum tersedia.</p>'}
 <p>${METHOD}</p><p>Perlu uji fisik: kekuatan kain, jahitan, tiang, dan cabut pasak.</p><p><b>${NOTE}</b></p>`;}
function save(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function open(){let d=document.getElementById('d66');if(!d){d=document.createElement('dialog');d.id='d66';d.style.cssText='width:min(94vw,640px);max-height:92dvh;overflow:auto;border-radius:12px;font-size:14px';document.body.appendChild(d);}
 const L={v:'Angin km/jam',dir:'Asal angin °',rho:'ρ kg/m³',cpw:'Cp windward',cpl:'Cp suction',T:'Pretension tali N',Do:'Tiang D luar mm',Di:'Tiang d dalam mm',E:'E tiang GPa',K:'Faktor K'};
 const b='style="min-height:44px;margin:2px;padding:0 12px"';
 d.innerHTML=`<button ${b} data-a="x">Tutup</button><h3>Analisis angin V6.6</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${Object.keys(L).map(k=>`<label>${L[k]}<input data-k="${k}" type="number" step="any" value="${p[k]}" style="width:100%;min-height:44px"></label>`).join('')}</div><label>Geser arah<input data-k="dir" type="range" min="0" max="359" value="${p.dir}" style="width:100%;min-height:44px"></label><button ${b} data-a="csv">CSV</button><button ${b} data-a="json">JSON</button><button ${b} data-a="pdf">Cetak / PDF</button><div id="o66">${report()}</div>`;
 d.onchange=e=>{const k=e.target.dataset.k;if(!k)return;let v=e.target.value;if(!['Do','Di','E','K'].includes(k)){v=parseFloat(v);if(!Number.isFinite(v))v=DEF[k];}
  if(k==='v')v=Math.min(300,Math.max(0,v));if(k==='rho')v=v>0?v:DEF.rho;if(k==='dir')v=((v%360)+360)%360;p[k]=v;try{localStorage.setItem(KEY,JSON.stringify(p))}catch(x){}
  d.querySelectorAll(`[data-k="${k}"]`).forEach(i=>i.value=v);d.querySelector('#o66').innerHTML=report();};
 d.onclick=e=>{const a=e.target.dataset.a;if(!a)return;if(a==='x')d.close();
  const r=calc(panels(),p);
  if(a==='csv')save('analisis-angin.csv',['id,panel,luas_m2,tekanan_neto_Pa,gaya_N,Fx_N,Fy_N,Fz_N',...r.rows.map(x=>[x.id,`"${x.n}"`,x.A,x.p,x.F,...x.f].join())].join('\n'),'text/csv');
  if(a==='json')save('analisis-angin.json',JSON.stringify({app:'6.6',checksum:D.checksum,input:p,method:METHOD,note:NOTE,result:r,poles:poles(),guys:guys()},null,1),'application/json');
  if(a==='pdf'){const w=window.open('','_blank');if(!w)return alert('Izinkan pop-up untuk mencetak.');w.document.write('<title>Laporan struktur V6.6</title><body style="font:12px sans-serif">'+report());w.document.close();w.print();}};
 if(!d.open)d.showModal();}
function tests(rec){const flat=[{id:'T',n:'uji',pts:[[0,0,0],[0,0,100],[0,100,100],[0,100,0]]}],o={v:36,dir:0,rho:1.225,cpw:1,cpl:0,ref:[-1,0,0]},r=calc(flat,o);
 rec('V6.6 q 10 m/s = 61,25 Pa',Math.abs(r.q-61.25)<1e-9);rec('V6.6 kecepatan 2x = q 4x',Math.abs(calc(flat,{...o,v:72}).q/r.q-4)<1e-9);
 rec('V6.6 panel 1 m² 100 Pa = 100 N',Math.abs(calc(flat,{...o,v:Math.sqrt(200/1.225)*3.6}).H-100)<1e-9);rec('V6.6 angin nol',calc(flat,{...o,v:0}).H===0);
 const before=JSON.stringify([state,D.checksum]),s=sweep(5);rec('V6.6 72 arah finite',s.length===72&&s.every(x=>Number.isFinite(x.H+x.up+x.M)));rec('V6.6 desain tidak berubah',before===JSON.stringify([state,D.checksum]));}
return{open,tests,calc,panels,report};})();
