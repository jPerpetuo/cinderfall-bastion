// CPU-only benchmark. Run the linked game without the renderer or pointer input.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {performance:clock}=require('node:perf_hooks');
const {gzipSync}=require('node:zlib');
const {cpus}=require('node:os');
const seed=0x92ba54;
let state=seed;
function random(){return (state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296}

async function load(name){
 const html=fs.readFileSync('outputs/Cinderfall-'+name+'.html','utf8');
 const start=html.indexOf('(async function launchCinderfall()');
 const end=html.indexOf('// Game entry',start);
 assert(start>0 && end>start);
 const code=html.slice(start,end)+'return __bundle;})()';
 const t=clock.now(),M=await vm.runInThisContext(code),ready=clock.now();
 const {Scene,MeshStandardMaterial,Vector3}=M.three;
 const game=M.breakage.makeBreakage(new Scene(),{steel:new MeshStandardMaterial()});
 const setup=clock.now()-ready;
 const dir=new Vector3(.6,0,.8);
 const bytes=Buffer.byteLength(html),gzip=gzipSync(html).byteLength;
 console.log({name,bytes,gzip,moduleMs:+(ready-t).toFixed(2),setupMs:+setup.toFixed(2)});
 return {name,game,dir}
}

// Match the two 120 Hz substeps per frame used by battle.advance at 60 Hz.
function trial({game,dir},count,round,stats){
 game.reset();state=seed+round;
 const tanks=game.targets.slice(0,count);
 const start=clock.now();
 for(const tank of tanks)game.breakTank(tank,dir);
 const launched=clock.now(),draws=state;
 let total=0,early=0;
 for(let f=0;f<480;f++){
   const t=clock.now();
   game.tick(1/120);game.tick(1/120);
   const us=(clock.now()-t)*1000;
   total+=us;
   if(f<120){early+=us;if(stats)stats.frames.push(us)}
 }
 assert.equal(draws,state,'physics must not affect gameplay RNG');
 for(const tank of tanks){
   assert.equal(tank.hp,0);assert(tank.age>=8-1e-9);
   for(const a of tank.parts)assert(a.p.toArray().concat(a.q.toArray()).every(Number.isFinite));
 }
 if(stats){
   stats.spawn.push((launched-start)*1000);
   stats.early.push(early/1000);
   stats.full.push(total/1000);
 }
 return draws
}
function pct(values,p){
 const a=values.slice().sort((a,b)=>a-b);
 return +a[Math.ceil(a.length*p)-1].toFixed(3)
}
async function main(){
 Math.random=random;
 console.log(process.version,process.platform,cpus()[0]?.model);
 const variants=[await load('Bastion')];
 if(process.argv.includes('--compare')){
   const rapier=await load('Rapier');
   assert(rapier.game.targets[0].parts.some(p=>p.body));
   variants.push(rapier)
 }
 const rounds=12;
 for(const count of [1,4,10]){
   const stats=variants.map(()=>({spawn:[],early:[],full:[],frames:[]}));
   for(let i=-3;i<rounds;i++){
     let draws;
     for(let j=0;j<variants.length;j++){
       const n=i%2?variants.length-1-j:j;
       const state=trial(variants[n],count,i,i>=0?stats[n]:null);
       if(draws!==undefined)assert.equal(state,draws,'different impulses');
       draws=state
     }
   }
   variants.forEach(({name,game},i)=>{
     const {spawn,early,full,frames}=stats[i];
     console.log('RESULT',JSON.stringify({name,count,rounds,
       parts:count*game.targets[0].parts.filter(a=>!a.foot).length,
       spawnMedianUs:pct(spawn,.5),activeP50Us:pct(frames,.5),activeP95Us:pct(frames,.95),
       first2sMedianMs:pct(early,.5),full8sMedianMs:pct(full,.5)}))
   });
 }
 for(const {game} of variants)game.dispose()
}
main().catch(e=>{console.error(e.stack?.slice(-1400));process.exitCode=1});
