const BF=require('./core.js');let bad=0,n=0;
function chk(nm,m){n++;const i=m.edgeImbalance(),v=m.signedVolume();if(!(i===0&&v>0)){bad++;console.log('FAIL',nm,i,v);}}
const M=s=>BF.metric.find(e=>e.name===s);
for(const sz of ['M4','M8','M16']) for(const kw of [{threadRunout:true,length:30,threadLength:12},{taper:0.5},{taper:1,threadRunout:true,threadLength:15,length:30},{leftHand:true,threadRunout:true,threadLength:10,length:25},{splitBolt:true,threadRunout:true,threadLength:10,length:25,taper:1}]){
 const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);Object.assign(c,kw);
 for(const p of BF.generateParts(c))chk(`rt ${sz} ${JSON.stringify(kw)} ${p.name}`,p.mesh);}
for(const sz of ['M3','M5','M8','M12','M24']) for(const kw of [{},{printMode:'Flat'},{splitBolt:true,length:30,threadLength:30},{length:30,threadLength:12,threadRunout:true},{leftHand:true}]){
 const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.head='Carriage';BF.applyHeadDefaults(c,M(sz));Object.assign(c,kw);
 for(const p of BF.generateParts(c))chk(`carr ${sz} ${JSON.stringify(kw)} ${p.name}`,p.mesh);}
for(const sz of ['M3','M8','M24']) for(const kw of [{},{leftHand:true},{nutChamfer:false},{flatBottom:true}]){
 const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.kind='Nut';c.nut='Lock (prevailing)';BF.applyNutDefaults(c,M(sz));Object.assign(c,kw);chk(`lock ${sz}`,BF.generate(c));}
for(const sz of ['M3','M6','M10','M20']){const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);const it=BF.fitTestItems(c);
 for(const i of it)chk('fit '+sz+i.label,BF.generate(i.config));
 const pb=BF.Plate.build(it.map(i=>({name:i.label,mesh:BF.generate(i.config)})),BF.Plate.defaults());console.log(sz,it.length,'fits',pb.fits);}
const c=BF.defaultConfig();c.clearance=0.1;console.log(BF.warnings(c));
console.log(n,'cases',bad,'bad');
for(const pr of Object.values(BF.PROFILE)) for(const sz of ['M4','M8','M20']){const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.profile=pr;const b=BF.generate(c);chk('prof bolt '+pr+sz,b);c.kind='Nut';chk('prof nut '+pr+sz,BF.generate(c));}
const st=BF.setItems(BF.defaultConfig());for(const i of st)chk('set '+i.label,BF.generate(i.config));
console.log('after',n,bad);
if(bad)process.exitCode=1;
