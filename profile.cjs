// Inspect real Three.js render passes in an instrumented offline copy.
const fs=require('fs'),{chromium}=require('playwright'),{pathToFileURL}=require('url');
(async()=>{
const tag=process.argv[2]||'Bastion';
if(!/^[a-zA-Z0-9_-]+$/.test(tag))throw Error('Use a local build tag');
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
try{
const p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('pageerror',e=>console.log('ERROR',String(e)));p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(-900))});
fs.mkdirSync('work',{recursive:true});
const file='work/prof-'+tag+'.html';
fs.writeFileSync(file,fs.readFileSync('outputs/Cinderfall-'+tag+'.html','utf8').replace('/* TEST_HOOK */','window.inspect={sc,r,view,cam,gunCam,post,hardware,game,opts};'));
await p.addInitScript(()=>{let x=73631;Math.random=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)});
await p.context().setOffline(true);await p.goto(pathToFileURL(file).href);
await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:80000});await p.click('#start');
await p.waitForTimeout(420);
console.log(await p.evaluate(async()=>{
 const {r,view,sc,post,hardware,game,cam,gunCam,opts}=window.inspect;
 opts.cap=0;const gl=r.getContext(),q=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const timings={},stats={},calls=[],times=[],cpu=[],gpu=[],queue=[];
 let current='',frame=0,idx=0,frustum=new Set(),t0=0;
 const render=r.render.bind(r);
 const accumulate=(where,key,x)=>(where[key]??=[]).push(x);
 function poll(){
  while(queue.length&&gl.getQueryParameter(queue[0].obj,gl.QUERY_RESULT_AVAILABLE)){
   let {obj,key}=queue.shift();
   if(!gl.getParameter(q.GPU_DISJOINT_EXT))accumulate(timings,key,gl.getQueryParameter(obj,gl.QUERY_RESULT)/1e6);
   gl.deleteQuery(obj)
  }
 }
 r.render=function(scene,camera){
   let key=scene===sc?'world':scene===view?'arms':'fx'+idx;idx++;
   const stat=r.info.render,before=stat.triangles,draw=stat.calls;
   const obj=q&&frame%5===0?gl.createQuery():null;
   if(obj)gl.beginQuery(q.TIME_ELAPSED_EXT,obj);
   render(scene,camera);
   if(obj){gl.endQuery(q.TIME_ELAPSED_EXT);queue.push({obj,key})}
   if(frame===24)stats[key]=[stat.triangles-before,stat.calls-draw]
 };
 const draw=post.draw.bind(post);
 post.draw=function(...args){
  const t=performance.now();idx=0;frame++;
  if(q)poll();draw(...args);cpu.push(performance.now()-t);
  if(frame>8)calls.push(r.info.render.calls)
 };
 const begin=hardware?.begin;
 if(begin)hardware.begin=function(...args){const start=performance.now();begin(...args);gpu.push(performance.now()-start)};
 function inspectMeshes(scene,camera){
   const proj=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
   const list=[];scene.traverseVisible(o=>{
     if(!o.isMesh)return;
     const g=o.geometry,n=(g.index?.count||g.attributes.position?.count||0)*(o.isInstancedMesh?o.count:1)/3;
     if(n<3900)return;
     g.computeBoundingSphere();let sphere=g.boundingSphere.clone().applyMatrix4(o.matrixWorld);
     list.push([Math.round(n),o.castShadow?'s':'-',o.name||o.type,o.material?.name||o.material?.type,Math.round(sphere.radius),o.count||1,o.material.id])
   });return list.sort((a,b)=>b[0]-a[0]).slice(0,18)
 }
 let prev=performance.now(),start=prev;let objects;
 while(prev-start<4550){
  let tm=await new Promise(requestAnimationFrame);
  if(tm-start>380)times.push(tm-prev);prev=tm;
  if(!objects&&frame>25)objects=[inspectMeshes(sc,cam),inspectMeshes(view,gunCam)];
 }
 const mean=ts=>+(ts.reduce((a,b)=>a+b,0)/ts.length).toFixed(3);
 return JSON.stringify({aa:document.body.dataset.aa,meanDrawCalls:mean(calls),ms:mean(times),cpu:mean(cpu.slice(8)),geometrySubmit:mean(gpu.slice(8)),gpuTimings:Object.fromEntries(Object.entries(timings).map(([k,a])=>[k,mean(a.slice(1))])),stats,objects})
}));
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
