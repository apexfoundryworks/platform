const BF=require('./core.js');
let bad=0,n=0;
function chk(name,m,extra){ n++; const i=m.edgeImbalance(), v=m.signedVolume(); const ok=i===0&&v>0&&(extra?extra(m):true); if(!ok){bad++;console.log('FAIL',name,i,v);} return ok;}
function cfg(sys,size,mod){const c=BF.defaultConfig(); const s=(sys==='i'?BF.imperial:BF.metric).find(e=>e.name===size); BF.applyStandard(c,s,false); mod&&mod(c); return c;}
// nut reference volume
let c=cfg('m','M8',c=>{c.kind='Nut'}); let m=BF.generate(c); console.log('hex nut vol',m.signedVolume().toFixed(3),'(py 640.152)'); chk('nut',m);
// split volume reference
c=cfg('m','M8',c=>{c.splitBolt=true;c.length=30;c.threadLength=30}); let ps=BF.generateParts(c); console.log('split A,B vol',ps[0].mesh.signedVolume().toFixed(2),ps[1].mesh.signedVolume().toFixed(2),'(py iso 969.98 / 971.43 uses rounded? no: py default iso)');
for(const p of ps) chk('split '+p.name,p.mesh);
// all heads x drives
for(const h of BF.HEADS) for(const d of BF.DRIVES){ if(!BF.supportsDrive(h)&&d!=='None') continue;
  for(const sz of ['M3','M8','M24']) for(const flat of [false,true]){ const c=cfg('m',sz,c=>{c.head=h;c.drive=d;c.length=Math.min(16,c.length);c.threadLength=c.length;c.printMode=flat?'Flat':'Upright';BF.applyHeadDefaults(c,BF.metric.find(e=>e.name===sz));c.length=10;c.threadLength=10}); chk(`bolt ${h} ${d} ${sz} ${flat}`,BF.generate(c)); } }
// nuts
for(const nt of BF.NUTS) for(const sz of ['M3','M8','M24']) for(const kw of [{}, {nutChamfer:false},{flatBottom:true},{leftHand:true}]){
  const c=cfg('m',sz,c=>{c.kind='Nut';c.nut=nt;BF.applyNutDefaults(c,BF.metric.find(e=>e.name===sz));Object.assign(c,kw)}); chk(`nut ${nt} ${sz} ${JSON.stringify(kw)}`,BF.generate(c)); }
// washers
for(const sh of ['Round','Square']) for(const sz of ['Small','Normal','Large']) { const c=cfg('m','M8',c=>{c.kind='Washer';c.washerShape=sh;c.washerSize=sz;BF.applyWasher(c)}); chk('washer '+sh+sz,BF.generate(c)); }
// imperial
for(const e of BF.imperial){ const c=cfg('i',e.name,c=>{c.length=12;c.threadLength=12}); chk('imp bolt '+e.name,BF.generate(c)); const q=cfg('i',e.name,c=>{c.kind='Nut'}); chk('imp nut '+e.name,BF.generate(q)); }
// split matrix
for(const h of ['Hex','Socket cap','Button','Countersunk','Pan','Knurled thumb','Wing','Threaded rod']) for(const kw of [{},{leftHand:true,profile:'Rounded'},{length:40,threadLength:12},{length:8,threadLength:8}]){
  const c=cfg('m','M8',c=>{c.head=h;BF.applyHeadDefaults(c,BF.metric.find(e=>e.name==='M8'));c.splitBolt=true;c.length=24;c.threadLength=24;Object.assign(c,kw)});
  for(const p of BF.generateParts(c)) chk(`split ${h} ${JSON.stringify(kw)} ${p.name}`,p.mesh); }
for(const sz of ['M3','M4','M5','M6','M12','M16']) { const c=cfg('m',sz,c=>{c.splitBolt=true;c.length=20;c.threadLength=20}); const ps=BF.generateParts(c); for(const p of ps) chk('split '+sz+p.name,p.mesh); console.log(sz,'parts',ps.length); }
// plate + 3mf
const parts=BF.generateParts(cfg('m','M8',c=>{c.splitBolt=true})); const pb=BF.Plate.build(parts,BF.Plate.defaults()); console.log('plate fits',pb.fits,pb.parts.length); chk('plate',BF.Plate.merged(pb));
const z=BF.threeMF(parts,'#C7CCD6'); require('fs').writeFileSync('/tmp/t.3mf',z); const stl=parts[0].mesh.binarySTL(); console.log('3mf bytes',z.length,'stl bytes',stl.length, 84+50*parts[0].mesh.triangleCount);
// preset
const pj=BF.presetJSON({name:'x',config:BF.defaultConfig(),system:'Metric',sizeName:'M8',fine:false,partialThread:false,colorHex:'#112233',plate:[],plateSettings:BF.Plate.defaults()}); const pl=BF.loadPreset(pj); console.log('preset',pl.colorHex,pl.config.diameter);
console.log(n,'cases',bad,'bad');
if(bad)process.exitCode=1;
