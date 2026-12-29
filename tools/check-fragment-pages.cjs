// Validate the linked web games in addition to the two offline simulations.
// Run after tools/check-pages.cjs has checked each file and asset checksum.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const {gzipSync}=require('node:zlib');
const read=file=>fs.readFileSync(file,'utf8');
async function check(dir,rapier){
  const page=read(dir+'/index.html');
  const runtime=read(dir+'/'+page.match(/<script defer src="([^"]+)"/)[1]);
  const raw=page.match(/<script type="application\/json" id="assets">([^<]+)<\/script>/)[1];
  const names=JSON.parse(raw);
  const end=runtime.indexOf('// Game entry');
  assert(end>0);
  assert.equal(runtime.includes('await __bundle.rapier.init()'),rapier);
  assert.equal(page.includes('Rapier 3D by Dimforge'),rapier);
  const load=vm.runInThisContext('(async (document,fetch)=>{return '+runtime.slice(0,end)+'return __bundle;})()})');
  const M=await load({getElementById:()=>({textContent:raw})},url=>{
    assert(Object.values(names).includes(url));
    return new Response(fs.readFileSync(dir+'/'+url))
  });
  assert.equal(!!M.rapier,rapier);
  if(rapier)assert.equal(M.rapier.version(),'0.19.3');
  const T=M.three,scene=new T.Scene(),mat={steel:new T.MeshStandardMaterial()};
  const tanks=M.breakage.makeBreakage(scene,mat);
  const parts=tanks.targets.flatMap(t=>t.parts).filter(p=>p.body);
  assert.equal(parts.length,rapier?100:0);
  const tank=tanks.targets[0];
  tanks.breakTank(tank,new T.Vector3(.6,0,.8));
  tanks.tick(1/120);
  assert.equal(parts.filter(p=>p.body.isEnabled()).length,rapier?10:0);
  tanks.reset();tanks.dispose();
  const camera=new T.PerspectiveCamera();
  const update=M.architecture.architecture(scene,mat,camera);
  camera.position.set(0,1.64,15);
  update(0,0);
  const {kit,stage}=M.bastion.bastion;
  const totals=new Map();
  for(const [district,name] of stage){
    const key=district+':'+name+':0:';
    totals.set(key,(totals.get(key)||0)+1)
  }
  for(const [key,total] of totals){
    const mesh=scene.getObjectByName(key);
    assert(mesh?.isInstancedMesh && mesh.count===total,key);
    assert(mesh.geometry.index.count>0 && Number.isFinite(mesh.boundingSphere.radius),key)
  }
  const actor=M.battle.createDemon('reaper',0);
  let bones=0;
  actor.root.traverse(o=>{if(o.isBone)bones++});
  assert.equal(bones,34);
  for(const action of ['cutRise','cutBack','cutDiagonal','volley']){
    for(let n=0;n<100;n++)actor.update(1/120,{action,attack:n/120,wind:.65/.55,distance:7});
    actor.root.updateMatrixWorld(true);
    actor.root.traverse(o=>assert(o.matrixWorld.elements.every(Number.isFinite)));
    assert(Number.isFinite(actor.muzzle.lengthSq()))
  }
  actor.dispose();
  const bytes=gzipSync(page,{level:6}).length+gzipSync(runtime,{level:6}).length+
    Object.values(names).reduce((n,url)=>n+fs.statSync(dir+'/'+url).size,0);
  console.log('WEB',JSON.stringify({dir,rapier: M.rapier?.version()||false,bytes,bodies:parts.length,
    bones,meshes:Object.keys(kit),placements:stage.length}));
  return names
}
(async()=>{
  const both=spawnSync(process.execPath,['build.cjs','--rapier','--pages'],{encoding:'utf8'});
  assert.notEqual(both.status,0);
  assert.match(both.stderr,/Rapier is a preview only/);
  const normal=await check('work/site',false);
  const candidate=await check(process.argv[2]||'work/rapier',true);
  assert.deepEqual(candidate,normal,'model, motion and level packs must match');
  console.log('Normal and Rapier web builds verified. Production guard passed.')
})().catch(e=>{console.error(e.message.slice(0,450),e.stack?.split('\n').slice(-6).map(s=>s.slice(0,180)));process.exitCode=1});
