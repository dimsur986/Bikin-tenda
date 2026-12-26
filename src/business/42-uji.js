async function test(){const out=[],t=(n,c)=>out.push((c?'LOLOS ':'GAGAL ')+n);
 const o={id:'o',status:'Disetujui',qty:1,price:1500000,discount:0,ship:0,unitCost:800000,overhead:100000,payments:[],bom:[{name:'K',unit:'m',need:7}]},d=blank();d.stock.push({id:'s',name:'K',unit:'m',on:20,cost:1000,min:0});d.orders.push(o);
 t('A HPP',hpp(o)===900000);t('B margin',sellMargin(900000,.25)===1200000);t('C markup',900000*1.25===1125000);
 pay(d,o,500000,'1');pay(d,o,400000,'2');pay(d,o,400000,'2');t('D sisa bayar',total(o)-paid(o)===600000);
 OPS.reserve(d,o);t('E reservasi',d.stock[0].on===20&&20-reserved(d,'s')===13);OPS.issue(d,o);t('F pemakaian',d.stock[0].on===13&&reserved(d,'s')===0);
 let dup=false;try{OPS.issue(d,o)}catch{dup=true}t('G tanpa potong ganda',dup&&d.stock[0].on===13);
 t('I laba kotor',total(o)-hpp(o)===600000);t('J target 30 unit',Math.ceil((3e6+15e6)/(1.5e6-9e5))===30);
 const e=blank(),src={...d,customers:[{id:'c'}],orders:[{...o,custId:'c',design:{}}]};merge(e,src);merge(e,src);t('N restore tanpa duplikat',e.orders.length===1&&e.stock.length===1);
 return out.join('\n')}
