const sellMargin=(h,m,fee=0)=>{need(m+fee<1,'Margin + potongan harus di bawah 100%');return h/(1-m-fee)};
function snapshot(){solve(state,true);const h=D.hw,bom=[];
 Object.values(h.matUsage).forEach(m=>bom.push({name:m.fabricName+' ('+m.label+')',unit:'m',need:+N(m.buyM).toFixed(2)}));
 h.accRows.forEach(a=>{if(N(a.qty)>0)bom.push({name:a.name,unit:a.unit,need:+N(a.qty).toFixed(2)})});
 if(state.includePole&&h.poleCount)bom.push({name:'Pole',unit:'pcs',need:h.poleCount});
 return{design:structuredClone(state),bom,unitCost:Math.round(h.cogs),suggest:Math.ceil(h.sellPrice/1000)*1000,incomplete:!!h.incompleteCost}}
const OPS={
 reserve(d,o){need(o.status==='Disetujui','Setujui pesanan dulu');need(!o.res&&!o.issued,'Material sudah diproses');const r={},short=[];
  o.bom.forEach(b=>{const s=d.stock.find(s=>s.name===b.name&&s.unit===b.unit),q=b.need*o.qty,av=s?s.on-reserved(d,s.id)-N(r[s.id]):0;if(!s||av<q-1e-9)short.push(b.name+' kurang '+(q-Math.max(0,av)).toFixed(2)+' '+b.unit);else r[s.id]=N(r[s.id])+q});
  need(!short.length,short.join('; '));o.res=r},
 issue(d,o){need(o.res&&!o.issued,'Tidak ada reservasi aktif');let c=0;for(const id in o.res){const s=d.stock.find(s=>s.id===id);need(s&&s.on>=o.res[id]-1e-9,'Stok fisik kurang');s.on=+(s.on-o.res[id]).toFixed(4);c+=o.res[id]*s.cost}o.res=null;o.issued=true;o.actualMaterial=Math.round(c)},
 release(d,o){need(o.res,'Tidak ada reservasi');o.res=null},
 next(d,o){const f={Draft:'Disetujui',Disetujui:'Produksi',Produksi:'Quality control','Quality control':'Siap diserahkan','Siap diserahkan':'Selesai'},n=f[o.status];need(n,'Tidak ada tahap berikutnya');
  if(n==='Produksi')need(o.issued,'Catat pemakaian material dulu');if(n==='Siap diserahkan')need(o.qc&&QC.every((_,i)=>o.qc[i]),'Semua pemeriksaan QC wajib lolos');if(n==='Selesai')o.delivered=today();o.status=n},
 cancel(d,o){need(!o.issued&&paid(o)===0,'Sudah ada pemakaian material atau pembayaran');o.res=null;o.status='Dibatalkan'},
 invoice(d,o){need(!['Draft','Dibatalkan'].includes(o.status),'Pesanan belum disetujui');o.invNo=o.invNo||num(d,'INV')}
};
const QC=['Dimensi sesuai pola','Jahitan dan reinforcement rapi','Zipper dan hardware berfungsi','Uji pendirian dan guyline','Finishing dan kelengkapan'];
function pay(d,o,amt,id){if(o.payments.some(p=>p.id===id))return;need(amt,'Nominal kosong');need(o.status!=='Dibatalkan','Pesanan dibatalkan');need(amt>0||paid(o)+amt>=0,'Refund melebihi pembayaran');o.payments.push({id,amt,date:today()})}
