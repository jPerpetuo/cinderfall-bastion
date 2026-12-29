// Compare offline builds in the same headless Chrome process. No mouse capture.
// Native frame costs on a GPU and the SwiftShader CI numbers are not interchangeable.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
async function sample(browser,file){
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e).slice(0,350)));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,350))});
 await page.addInitScript(software=>{
   Object.defineProperty(Element.prototype,'requestPointerLock',{value(){throw Error('unexpected pointer lock')}});
   let seed=6123;
   Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
   if(location.protocol==='file:'){
     localStorage.setItem('cinderfall-settings',JSON.stringify({preset:'high',quality:100,muted:true}));
     if(software)Object.defineProperty(navigator,'gpu',{value:undefined});
   }
 },!!process.env.CI);
 fs.mkdirSync('work',{recursive:true});
 const probe=path.resolve('work/reaper-probe.html');
 const source=fs.readFileSync(file,'utf8');
 const code=source.replace('function lock(){look.lock()}','function lock(){}')
   .replaceAll('requestAnimationFrame(loop);','')
   .replace('/* TEST_HOOK */','window.probe={game,r,opts,sc,start,frame:()=>loop(prev+1000/60)};');
 assert.ok(code.includes('window.probe=')&&code.includes('function lock(){}'));
 fs.writeFileSync(probe,code);
 try{
   console.log('Loading',file);
   await page.goto(pathToFileURL(probe).href,{timeout:180000,waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!!window.probe||!document.querySelector('#phase'),null,{timeout:240000});
   console.log('Warmup ready',file);
   const data=await page.evaluate(async()=>{
     if(!window.probe)throw Error(document.querySelector('#loading')?.innerText);
     const {game,r,opts,sc,start,frame}=window.probe;
     const gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
     const pixel=new Uint8Array(4),samples=[];
     const preset=document.getElementById('preset');
     preset.value='high';preset.dispatchEvent(new Event('input'));
     if(opts.preset!=='high'||opts.quality!==100||opts.shadows!==1||opts.aa!=='taa')throw Error('High unavailable');
     start();opts.cap=0;
     for(let i=0;i<84;i++)game.advance(1/60);
     if(game.enemies[0]?.kind!=='reaper')throw Error('Missing Foundry Reaper');
     // Count submissions including shadow geometry, independently of GPU timing.
     let shadow=0;
     const draw=r.renderBufferDirect;
     r.renderBufferDirect=function(camera,...args){
       const before=r.info.render.triangles;
       draw.call(this,camera,...args);
       if(sceneShadows.has(camera))shadow+=r.info.render.triangles-before;
     };
     const sceneShadows=new Set();
     sc.traverse(o=>{if(o.isDirectionalLight)sceneShadows.add(o.shadow.camera)});
     for(let i=0;i<12;i++){
       await new Promise(requestAnimationFrame);
       shadow=0;
       const t=performance.now();
       frame();
       gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
       const ms=performance.now()-t;
       const {calls,triangles}=r.info.render;
       if(i>=2)samples.push({ms,calls,triangles,shadow});
     }
     return {renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),preset:opts.preset,scale:opts.quality,
       aa:opts.aa,gpu:opts.gpu,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,samples};
   });
   const {samples,...env}=data;
   console.log('Settings',env);
   assert.deepEqual([env.preset,env.scale,env.width,env.height,env.aa],['high',100,1920,1080,'taa']);
   assert.ok(samples.every(s=>s.calls>60&&s.triangles>10000&&s.ms>0));
   const summary=a=>{
     if(!a.length)return null;
     const times=a.map(s=>s.ms).sort((a,b)=>a-b);
     const mean=k=>+(a.reduce((s,x)=>s+x[k],0)/a.length).toFixed(2);
     return {n:a.length,ms:mean('ms'),p50:times[Math.ceil(a.length*.5)-1],p95:times[Math.ceil(a.length*.95)-1],
       calls:mean('calls'),triangles:mean('triangles'),shadow:mean('shadow')};
   };
   console.log('PROFILE',file,JSON.stringify({env,all:summary(samples),withShadow:summary(samples.filter(s=>s.shadow)),other:summary(samples.filter(s=>!s.shadow))}));
   assert.equal(errors.length,0);
 }finally{
   if(errors.length)console.error(errors.slice(0,3));
   await page.close();fs.unlinkSync(probe);
 }
}
(async()=>{
 const args=process.env.CI?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']:[];
 const browser=await chromium.launch({channel:'chrome',headless:true,args});
 try{for(const file of process.argv.slice(2))await sample(browser,file)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
