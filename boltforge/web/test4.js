// Clearance test print: closed meshes, the right clearances, thread left clear, and it fits the plate.
const BF=require('./core.js'),assert=require('assert');
assert.deepStrictEqual(BF.fitClearances(0.35),[0.35,0.4,0.45,0.5,0.55,0.6,0.65]);
assert.strictEqual(BF.fitStartFor(BF.MATERIALS['PLA+'].clearance),0.35);assert.strictEqual(BF.fitStartFor(BF.MATERIALS['PLA'].clearance),0.15);
let n=0;
for(const s of [...BF.metric,...BF.imperial]) for(const from of BF.FIT_STARTS) for(const leftHand of [false,true]){
  const c=BF.defaultConfig();BF.applyStandard(c,s,false);c.leftHand=leftHand;
  const items=BF.fitTestItems(c,from);assert.strictEqual(items.length,2);
  const parts=items.flatMap(i=>BF.generateParts(i.config).map(p=>({name:i.label+p.name,mesh:p.mesh})));
  for(const p of parts){n++;assert.strictEqual(p.mesh.edgeImbalance(),0,s.name+p.name);assert(p.mesh.signedVolume()>0);assert(Math.abs(p.mesh.bounds().min[2])<1e-9);}
  assert(BF.Plate.build(parts,BF.Plate.defaults()).fits,s.name+' does not fit the plate');
  // Nothing but thread inside any bore: no vertex closer to a nut axis than that nut's own minor radius.
  const coupon=BF.sanitized(items[1].config),vals=BF.fitClearances(from),rows=BF.generateParts(coupon);let k=0;
  for(const r of rows){const b=r.mesh.bounds(),per=Math.ceil(7/rows.length),cnt=Math.min(per,7-k),pitch=b.max[0]/cnt;
    const one=Object.assign({},coupon,{kind:'Nut',nut:'Hex'});
    for(let i=0;i<cnt;i++,k++){one.clearance=vals[k];const nm=BF.generate(one);let rmin=1e9;for(let q=0;q<nm.v.length;q+=3)rmin=Math.min(rmin,Math.hypot(nm.v[q],nm.v[q+1]));
      const cx=(i+0.5)*pitch,nb=b.max[1];const af2=(nb-7)/2,cy=7+af2;let got=1e9;for(let q=0;q<r.mesh.v.length;q+=3)got=Math.min(got,Math.hypot(r.mesh.v[q]-cx,r.mesh.v[q+1]-cy));
      assert(Math.abs(got-rmin)<0.02,`${s.name} ${vals[k]} bore ${got} vs ${rmin}`);}
  }
}
console.log(n,'clearance test parts ok');
