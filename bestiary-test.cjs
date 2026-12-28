const {chromium}=require('playwright'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
(async()=>{
 fs.mkdirSync('work',{recursive:true});
 const file='work/bestiary-test.html';
 const code=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8').replace('function lock(){look.lock()}','function lock(){}')
   .replace('function loop(now){','function loop(now){if(window.stopped)return;')
   .replace('/* TEST_HOOK */',`window.exhibit={sc,cam,show(kind,range,pose=0,clock=5.2){
   if(!this.rig||this.kind!==kind){
     if(this.rig){sc.remove(this.rig.root);this.rig.dispose()}
     this.rig=createDemon(kind,0);sc.add(this.rig.root);this.kind=kind
   }
   const model=this.rig;model.root.position.set(-.4,kind==='seer'?1.55:0,15-range);
   game.s.pitch=Math.atan2((kind==='seer'?1.15:kind==='titan'?1.12:-.025),range);game.s.note=0;
   for(const e of game.enemies)e.rig.root.visible=e.shade.visible=false;
   game.s.t=clock;
   model.update(.016,{time:clock,seed:.61,attack:pose,wind:.5/.55,action:kind==='titan'?'slam':kind==='seer'||kind==='weaver'?'volley':'sweep',speed:.6,distance:range});
   window.stopped=false;opts.cap=0;const now=performance.now();prev=now-4;loop(now);window.stopped=true;
   let count=0,bones=0;
   model.root.traverse(o=>{if(o.isBone)bones++;if(o.isSkinnedMesh)count+=o.geometry.index.count/3;if(!o.matrixWorld.elements.every(Number.isFinite))throw Error('Invalid '+kind+' '+o.name)});
   return {bones,count}
 }}`);
 fs.writeFileSync(file,code);const b=await chromium.launch({channel:'chrome',headless:true,args:process.env.CI?['--enable-unsafe-swiftshader']:[]});
 try{
   const p=await b.newPage({viewport:{width:1440,height:810},deviceScaleFactor:process.env.QA_SMALL?1/3:1}),errors=[];
   await p.context().setOffline(true);p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:60000});
   await p.click('#start');
   await p.evaluate(()=>{window.stopped=true});
   for(const [kind,dist,attack] of [['reaper',2.75,.63],['seer',3.85,.48],['titan',5.42,.48],['hound',3.94,.43],['weaver',4.52,.59]]){
     const levels=await p.evaluate(async([kind,d,a])=>{
       const levels=[40,10,2.4].map(x=>exhibit.show(kind,x*(kind==="seer"?.765:kind==="titan"?1.86:1)));
       for(let i=0;i<11;i++){await new Promise(requestAnimationFrame);exhibit.show(kind,d,a,5.2+i/80)}
       return levels
     },[kind,dist,attack]);
     if(kind==='reaper')assert(levels.every(o=>o.bones===34));
     console.log(kind,levels);assert(levels[0].count<levels[1].count&&levels[1].count<levels[2].count);
     await p.screenshot({path:'work/rig-'+kind+'.jpg',quality:97})
   }
   await p.evaluate(()=>{exhibit.rig.root.visible=false;exhibit.show('titan',10,0,3.295)});
   await p.screenshot({path:'work/rig-lightning.jpg',quality:96});assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
