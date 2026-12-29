// Focused regression checks for the opt-in WASM build. No renderer, no mouse.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm');
(async()=>{
 const html=readFileSync('outputs/Cinderfall-Rapier.html','utf8');
 const start=html.indexOf('(async function launchCinderfall()');
 const end=html.indexOf('// Game entry',start);
 assert(start>0&&end>start);
 const M=await vm.runInThisContext(html.slice(start,end)+'return __bundle;})()');
 const T=M.three,scene=new T.Scene();
 const sim=M.breakage.makeBreakage(scene,{steel:new T.MeshStandardMaterial()});
 const hull=scene.getObjectByName('Vessels / intact shells');
 const dir=new T.Vector3(.6,0,.8);
 const parts=sim.targets.flatMap(t=>t.parts.filter(p=>!p.foot));
 const bodies=parts.map(p=>p.body);
 assert.equal(bodies.length,100);
 assert.equal(new Set(bodies).size,100);
 const enabled=()=>bodies.filter(b=>b.isEnabled()).length;
 const tick=n=>{for(let i=0;i<n;i++)sim.tick(1/120)};
 function intact(){
   assert.equal(enabled(),0);
   assert(hull.visible);
   for(const tank of sim.targets){
     assert.equal(tank.hp,1);assert.equal(tank.age,0);
     for(const a of tank.parts){
       assert(a.p.equals(tank.p.clone().add(a.mid)));
       assert.equal(a.q.w,1);
       if(a.foot)assert(!a.body)
     }
   }
 }
 try{
   intact();
   const tank=sim.targets[0],panel=parts[0],start=panel.p.clone();
   sim.breakTank(tank,dir);sim.breakTank(tank,dir);
   assert.equal(enabled(),10);assert(!hull.visible);
   tick(10);assert(panel.p.distanceTo(start)>.08);
   assert(Math.abs(panel.body.translation().y-panel.p.y)<1e-5);
   sim.reset();intact();
   sim.breakTank(tank,dir);tick(120);sim.breakTank(sim.targets[1],dir);
   assert.equal(enabled(),20);tick(850);
   assert.equal(enabled(),10);assert(!hull.visible);
   tick(125);assert.equal(enabled(),0);assert(hull.visible);
   sim.reset();intact();
   for(const t of sim.targets)sim.breakTank(t,dir);
   assert.equal(enabled(),100);
   let low=Infinity,high=-Infinity;
   for(let f=0;f<490;f++){
     tick(2);
     for(const a of parts){
       assert(Number.isFinite(a.p.lengthSq())&&Math.abs(1-a.q.lengthSq())<.00001);
       low=Math.min(low,a.p.y);high=Math.max(high,a.p.y)
     }
   }
   assert(low>-.2&&high<20,'unexpected debris heights '+low+' / '+high);
   assert.equal(enabled(),0);assert(hull.visible);
   sim.reset();intact();
   assert(parts.every((p,i)=>p.body===bodies[i]));
   console.log('Rapier',M.rapier.version(),'passed: launch, midair reset, expiry, 100 reused bodies, height range',low,high)
 }finally{sim.dispose()}
})().catch(e=>{console.error(e.stack?.slice(-1300));process.exitCode=1})
