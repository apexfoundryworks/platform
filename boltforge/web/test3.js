const BF=require('./core.js');let bad=0,n=0;
function chk(nm,m){n++;const i=m.edgeImbalance(),v=m.signedVolume();if(!(i===0&&v>0)){bad++;console.log('FAIL',nm,i,v);}}
const M=s=>BF.metric.find(e=>e.name===s);
for(const sz of ['M3','M5','M8','M12','M20']){
 for(const hd of ['Square head','T-bolt','Eye ring','Hex']) for(const kw of [{},{printMode:'Flat'},{leftHand:true},{splitBolt:true,length:30,threadLength:30},{smoothHex:true},{washerFace:true},{length:40,threadLength:15}]){
  const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.head=hd;BF.applyHeadDefaults(c,M(sz));Object.assign(c,kw);
  for(const p of BF.generateParts(c))chk(`${sz} ${hd} ${JSON.stringify(kw)} ${p.name}`,p.mesh);}
 for(const st of ['Male-Female','Female-Female']) for(const body of ['Hex','Round']) for(const kw of [{},{leftHand:true},{smoothHex:true},{standoffBore:5},{profile:'Rounded'}]){
  const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.kind='Standoff';c.standoffStyle=st;c.standoffBody=body;Object.assign(c,kw);
  chk(`so ${sz} ${st} ${body} ${JSON.stringify(kw)}`,BF.generate(c));}
 for(const nutn of ['Hex','Cap (acorn)','Flange']){const c=BF.defaultConfig();BF.applyStandard(c,M(sz),false);c.kind='Nut';c.nut=nutn;c.smoothHex=true;BF.applyNutDefaults(c,M(sz));chk('smooth nut '+nutn+sz,BF.generate(c));}
}
console.log(n,'cases',bad,'bad');
const c=BF.defaultConfig();c.kind='Standoff';console.log(BF.suggestedFileName(c),BF.warnings(c));
const e=BF.defaultConfig();e.head='Eye ring';BF.applyHeadDefaults(e,M('M8'));const m=BF.generate(e);const b=m.bounds();console.log('eye bbox',b.min,b.max, m.signedVolume());
if(bad)process.exitCode=1;
