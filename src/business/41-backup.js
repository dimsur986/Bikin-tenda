function merge(d,src){need(src&&src.schema===1&&['customers','orders','stock','expenses','log'].every(k=>Array.isArray(src[k])),'File backup tidak valid');
 need(src.orders.every(o=>o.id&&o.design&&Array.isArray(o.bom)&&Array.isArray(o.payments)&&[...d.customers,...src.customers].some(c=>c.id===o.custId)),'Data pesanan atau referensi rusak');
 for(const k of['customers','orders','stock','expenses']){const h=new Set(d[k].map(x=>x.id));d[k].push(...src[k].filter(x=>!h.has(x.id)))}
 for(const p in src.seq)d.seq[p]=Math.max(d.seq[p]||0,src.seq[p]);if(!d.profile.name)d.profile=src.profile}
