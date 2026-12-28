// Compare the same action stream on two built offline games. Isolate
// update + matrix propagation + skin palette, excluding AI and rasterization.
const fs=require('node:fs'),vm=require('node:vm'),os=require('node:os');
const assert=require('node:assert/strict');
const {performance}=require('node:perf_hooks');
async function load(file){
 const source=fs.readFileSync(file,'utf8');
 const code=source.slice(source.indexOf('(async function launchCinderfall()'),source.indexOf('// Game entry'));
 const bundle=await vm.runInThisContext(code+'return __bundle;})()');
 const actor=bundle.battle.createDemon('reaper',0);
 const palette=actor.root.children.find(o=>o.isSkinnedMesh).skeleton;
 const state={floor:()=>0,distance:7,seed:2.7,targetY:1.5,targetYaw:.12,stepLength:1.78};
 const actions=['','charge','','sweep','guard','','leap',''];
 const winds=[0,.78/.55,0,.5/.55,.61/.55,0,.9/.55,0];
 return ()=>{
   let checksum=0;
   const start=performance.now();
   for(let i=0;i<4800;i++){
     const k=Math.floor(i/300)%8,seconds=(i%300)/120;
     const running=!actions[k],attack=seconds<winds[k];
     state.time=i/120;state.wind=winds[k];state.attack=attack?seconds/winds[k]:0;
     state.action=attack?actions[k]:'';
     state.speed=running?1:0;
     state.strideDistance=state.time*5;
     state.foot=1.78-state.strideDistance%1.78;
     actor.root.position.z=running?seconds*5:0;
     actor.update(1/120,state);
     actor.root.updateMatrixWorld(true);palette.update();
     checksum+=actor.weak.y+palette.boneMatrices[13]
   }
   const us=(performance.now()-start)*1000/4800;
   assert(Number.isFinite(checksum));
   return us
 }
}
(async()=>{
 const files=process.argv.slice(2);
 assert.equal(files.length,2);
 const tests=[await load(files[0]),await load(files[1])],times=[[],[]];
 console.log('CPU',os.cpus()[0].model,process.version);
 for(let round=-3;round<12;round++)for(const i of round%2?[1,0]:[0,1]){
   const us=tests[i]();if(round>=0)times[i].push(us)
 }
 for(const [i,result] of times.entries()){
   result.sort((a,b)=>a-b);
   console.log('POSE',files[i],'median us/update',((result[5]+result[6])/2).toFixed(2),'range',result[0].toFixed(2),result[11].toFixed(2))
 }
})().catch(e=>{console.error(e.message.slice(0,200));process.exitCode=1});
