const BS=(()=>{
const E=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),N=v=>Number(v)||0,R=v=>'Rp'+Math.round(N(v)).toLocaleString('id-ID'),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8),today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
const blank=()=>({schema:1,profile:{name:'',contact:'',bank:'',terms:''},customers:[],orders:[],stock:[],expenses:[],log:[],seq:{}});
let DBN='shelter-business',db=blank(),tab='home',sel=null,token='',el;
const idb=()=>new Promise((ok,no)=>{const q=indexedDB.open(DBN,1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
/* satu transaksi readwrite: baca, ubah, tulis; galat membatalkan semuanya */
async function tx(fn,note){const h=await idb();return new Promise((ok,no)=>{const t=h.transaction('kv','readwrite'),s=t.objectStore('kv');let d,err;const g=s.get('db');g.onsuccess=()=>{try{d=g.result||blank();if(fn){fn(d);if(note)d.log.push({at:new Date().toISOString(),note});s.put(d,'db')}}catch(e){err=e;t.abort()}};t.oncomplete=()=>{db=d;h.close();ok(d)};t.onabort=()=>{h.close();no(err||t.error)}})}
const need=(c,m)=>{if(!c)throw Error(m)};
const num=(d,p)=>{d.seq[p]=(d.seq[p]||0)+1;return p+'-'+today().slice(0,4)+'-'+String(d.seq[p]).padStart(4,'0')};
const total=o=>Math.max(0,o.qty*o.price-o.discount)+o.ship, paid=o=>o.payments.reduce((a,p)=>a+p.amt,0), hpp=o=>(o.unitCost+o.overhead)*o.qty;
const reserved=(d,id)=>d.orders.reduce((a,o)=>a+N(o.res&&o.res[id]),0);
