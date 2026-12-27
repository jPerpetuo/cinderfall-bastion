const assert=require('node:assert/strict');
(async()=>{
 const {pointer}=await import('./pointer.js');
 const host=new EventTarget(),doc=Object.assign(new EventTarget(),{defaultView:host,hidden:false}),canvas={ownerDocument:doc};
 let t=performance.now()+1000,dx=0,dy=0,count=0,playing=true;
 const mouse=pointer(canvas,(x,y)=>{dx+=x;dy+=y;count++},()=>playing);
 const emit=(o,k,fields={})=>o.dispatchEvent(Object.defineProperties(new Event(k),
   Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,{value}]))));
 const send=(x,y=0,dt=8,buttons=0)=>emit(host,'mousemove',{movementX:x,movementY:y,timeStamp:t+=dt,buttons});
 const fresh=()=>{mouse.reset();dx=dy=count=0};
 doc.exitPointerLock=()=>{doc.pointerLockElement=null;emit(doc,'pointerlockchange')};
 const take=()=>{doc.pointerLockElement=canvas;emit(doc,'pointerlockchange')};
 let attempts=[];
 canvas.requestPointerLock=async opt=>{
   attempts.push(opt);
   if(opt)throw new DOMException('No raw mouse','NotSupportedError');
   take()
 };
 await mouse.lock();assert.deepEqual(attempts,[{unadjustedMovement:true},undefined]);
 // Fractional counts and the very first small report must arrive synchronously.
 send(.25,-.75);assert.deepEqual([dx,dy,count],[.25,-.75,1]);
 for(const hz of [20,24,30,60,75,120,144,240,1000,8000]){
   fresh();for(let i=0;i<hz;i++)send(4200/hz,-630/hz,1000/hz);
   assert(Math.abs(dx-4200)<1e-6&&Math.abs(dy+630)<1e-6,'input lost at '+hz);
 }
 fresh();
 send(2,-1);send(1920,-1080);send(-1920,1080);send(-.5,-1);send(NaN,1);send(1,Infinity);send(300);
 send(2,-.5);send(-215,120);send(215,-120);send(0,1);
 assert.deepEqual([dx,dy,count],[3.5,-1.5,4]);
 send(400,0,380);send(1,2);assert.deepEqual([dx,dy],[4.5,.5]);
 fresh();send(158,9,12);send(151,6,12);assert.deepEqual([dx,dy],[309,15]);
 fresh();send(68);send(62);send(0,128);send(53);assert.deepEqual([dx,dy],[183,0]);
 fresh();send(145);emit(host,'blur');send(149);assert.equal(dx,0);
 doc.exitPointerLock();send(25);send(1,2,8,1);assert.deepEqual([dx,dy],[1,2]);
 emit(host,'mouseup');send(16);assert.equal(dx,1);
 canvas.requestPointerLock=async()=>{throw new DOMException('No lock','NotAllowedError')};
 await mouse.lock();send(2,0,8,1);assert.equal(dx,3);
 canvas.requestPointerLock=async opt=>{assert.equal(opt.unadjustedMovement,true);take()};
 await mouse.lock();send(96,90);send(-4);assert.equal(dx,-1);
 // A fresh move can be timestamped before the capture notification.
 fresh();
 const at=performance.now();
 emit(host,'mousemove',{movementX:7,movementY:-5,timeStamp:Math.max(.001,at-16)});
 assert.deepEqual([dx,dy],[7,-5]);
 emit(host,'mousemove',{movementX:400,movementY:270,timeStamp:Math.max(.001,at-14)});
 assert.deepEqual([dx,dy],[7,-5]);dx=-1;dy=0;
 doc.hidden=true;emit(doc,'visibilitychange');send(6);playing=false;doc.hidden=false;take();
 assert.equal(doc.pointerLockElement,null);send(6,3,8,1);assert.equal(dx,-1);
 playing=true;mouse.dispose();take();send(1);assert.equal(dx,-1);
 console.log('Pointer tests passed at 20–8000 Hz, including recenter jumps, outliers, focus changes, raw lock, denied lock and drag fallback.')
 if(process.argv.includes('--browser')){
   const {chromium}=require('playwright'),fs=require('node:fs');
   const browser=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true});
   try{
     const p=await browser.newPage({viewport:{width:800,height:600}});
     await p.context().setOffline(true);
     await p.setContent('<canvas width="790" height="590"></canvas>');
     await p.evaluate(async file=>{
       const {pointer}=await import(file),c=document.querySelector('canvas');
       window.results=[];
       const look=pointer(c,(x,y)=>results.push([x,y]));
       c.onclick=()=>look.lock()
     },'data:text/javascript;base64,'+fs.readFileSync('pointer.js').toString('base64'));
     await p.mouse.click(400,300);
     await p.waitForFunction(()=>!!document.pointerLockElement,null,{timeout:5000});
     await p.mouse.move(479,250,{steps:10});
     await p.evaluate(()=>window.dispatchEvent(new MouseEvent('mousemove',{movementX:3000,movementY:-700})));
     await p.mouse.move(486,283,{steps:6});
     const delta=await p.evaluate(()=>results.reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]));
     assert.deepEqual(delta,[86,-17]);
     console.log('Browser lock preserved the exact scripted mouse path and discarded the injected 3000/-700 count warp.')
   }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
