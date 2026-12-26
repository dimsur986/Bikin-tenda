const say=m=>el.querySelector('output').textContent=m;
async function run(f){try{say('');await f();paint()}catch(e){say(e.message||String(e))}}
async function submit(f){const v=Object.fromEntries(new FormData(f)),k=f.dataset.k,id=token;
 if(k==='target'){const c=N(v.s)-N(v.v);el.querySelector('#bs-t').textContent=c>0?Math.ceil((N(v.f)+N(v.t))/c)+' unit per bulan (asumsi semua terjual)':'Kontribusi per unit nol atau negatif';return}
 await run(()=>tx(d=>{
  if(k==='cust'){need(v.name.trim(),'Nama wajib');need(!v.wa||!d.customers.some(c=>c.wa===v.wa),'Nomor WhatsApp sudah terdaftar');d.customers.push({id,...v})}
  if(k==='stock'){const q=N(v.qty),c=N(v.cost);need(v.name.trim()&&q>0&&c>=0,'Isi nama, jumlah, harga');let s=d.stock.find(s=>s.name===v.name.trim()&&s.unit===v.unit);if(!s)d.stock.push(s={id,name:v.name.trim(),unit:v.unit,on:0,cost:0,min:0});s.cost=(s.on*s.cost+q*c)/(s.on+q);s.on+=q;s.min=N(v.min);d.expenses.push({id,cat:'Pembelian '+s.name,amt:q*c,date:today()})}
  if(k==='order'){need(v.cust&&v.name.trim()&&N(v.qty)>0,'Isi pelanggan (menu Pelanggan), produk, jumlah');const s=snapshot(),price=v.price===''?s.suggest:N(v.price);need(price>=0&&N(v.discount)>=0&&N(v.discount)<=price*N(v.qty),'Harga atau diskon tidak valid');const o={...s,id,no:num(d,'ORD'),custId:v.cust,name:v.name.trim(),qty:Math.round(N(v.qty)),price,discount:N(v.discount),ship:N(v.ship),overhead:N(v.overhead),status:'Draft',payments:[],date:today()};d.orders.push(o);sel=id}
  if(k==='qc'){const o=d.orders.find(o=>o.id===sel);o.qc=QC.map((_,i)=>!!v['q'+i]);o.qcBy=v.by;o.qcDate=today()}
  if(k==='pay')pay(d,d.orders.find(o=>o.id===sel),N(v.amt),id);
  if(k==='expense'){need(N(v.amt)>0,'Nominal tidak valid');d.expenses.push({id,cat:v.cat,amt:N(v.amt),date:today()})}
  if(k==='profile')d.profile=v},k))}
async function click(a,i){
 if(a==='close')return el.hidden=true;if(a==='tab'){tab=i;sel=null;return paint()}if(a==='open'){sel=i;return paint()}if(a==='back'){sel=null;return paint()}
 if(a==='test')return el.querySelector('#bs-q').textContent=await test();
 if(a==='backup'){const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify({app:'Shelter Studio 6.9',exported:new Date().toISOString(),data:db})],{type:'application/json'}));l.download='shelter-backup-'+today()+'.json';l.click();return}
 const o=db.orders.find(o=>o.id===i);
 if(a==='load'){pushUndo();state=migrateRawProject(structuredClone(o.design));solve(state,true);scheduleSave();renderAll(true);return el.hidden=true}
 if(a==='quote')return run(async()=>{await tx(d=>{const x=d.orders.find(x=>x.id===i);x.quoNo=x.quoNo||num(d,'QUO')});const x=db.orders.find(x=>x.id===i);doc(x,'Penawaran',x.quoNo)});
 await run(async()=>{await tx(d=>OPS[a](d,d.orders.find(x=>x.id===i)),a+' '+o.no);if(a==='invoice'){const x=db.orders.find(x=>x.id===i);doc(x,'Invoice',x.invNo)}})}
