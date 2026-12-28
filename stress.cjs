// Native-resolution combat timing, using the same release and shaders. Place the
// player in the Warden encounter, grant health protection and keep all clocks
// at real speed. No screenshot or pixel readback in the measured interval.
const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('url');
(async()=>{
 const tag=process.argv[3]||'Bastion';
 if(!/^[a-zA-Z0-9_-]+$/.test(tag))throw Error('Use a local build tag');
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true});
 const p=await b.newPage({viewport:{width:1920,height:1080}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&/validation|uncaptured|webgpu|shader|device lost/i.test(m.text()))errors.push(m.text().slice(0,310))});
 fs.mkdirSync('work',{recursive:true});
 fs.writeFileSync('work/stress.html',fs.readFileSync('outputs/Cinderfall-'+tag+'.html','utf8').replace('/* TEST_HOOK */','window.probe={opts,game,cam,r,sc,get stamp(){return previousDraw}};'));
 try{
   await p.context().setOffline(true);
   await p.addInitScript(()=>{let x=73631;Math.random=()=>((x=Math.imul(x,1664525)+1013904223>>>0)/4294967296)});
   await p.goto(pathToFileURL('work/stress.html').href);
   await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:70000});
   await p.click('#settings');
   const quality=process.argv[2]||'high';
   await p.selectOption('#preset',quality);await p.selectOption('#cap','60');await p.click('#close');await p.click('#start');
   await p.waitForTimeout(1250);
   const rounds=Math.min(8,Math.max(1,Math.floor(Number(process.env.STRESS_RUNS)||1)));
   for(let run=1;run<=rounds+1;run++){
     const cap=run<=rounds?60:0;
     const result=await p.evaluate(async cap=>{
       const {game:g,opts,r,sc}=probe,s=g.s;
       opts.cap=cap;g.reset();s.stage=4;g.reset(true);s.inv=99;
       const samples=[],hitches=[],count=[],boot=performance.now();
       let frame=probe.stamp,age=0,flashes=0,pulses=0,swaps=0,dashes=0,next=1.3,nextWeapon=3.7,highest=0,start=0;
       while(age<16.8){
         const now=await new Promise(requestAnimationFrame);age=(now-boot)/1000;
         if(frame===probe.stamp)continue;
         const dt=probe.stamp-frame;frame=probe.stamp;
         if(age>1.6){
           if(start){
             samples.push(dt);
             if(dt>25)hitches.push({seconds:+age.toFixed(3),ms:+dt.toFixed(2),actions:g.enemies.map(e=>[e.kind,e.action,Math.floor(100*e.attack)])})
           }else start=frame;
           count.push(g.enemies.filter(a=>!a.dead).length);
           if(s.flash>.02)flashes++;
           if(sc.userData.bolt>.14)pulses++;
           highest=Math.max(highest,r.info.render.triangles)
         }
         g.keys.KeyA=Math.sin(age*1.38)<0;g.keys.KeyD=!g.keys.KeyA;
         if(age>next){g.press('Space');g.press('ShiftLeft');dashes++;next+=2.3}
         if(age>nextWeapon){g.press('KeyQ');swaps++;nextWeapon+=3.34}
         const yaw=.61*Math.sin(age*1.29)+.22*Math.sin(age*3.11);
         const pitch=.05+.106*Math.sin(age*1.7);
         g.mouse(s.yaw-yaw,s.pitch-pitch);
         g.trigger(age%1.2<.57)
       }
       g.clearInputs();
       samples.sort((a,b)=>a-b);const pct=f=>+samples[Math.floor(samples.length*f)].toFixed(2);
       return {hitches,backend:document.body.dataset.aa,cap,quality:opts.preset,size:[r.domElement.width,r.domElement.height],frames:samples.length,seconds:+((frame-start)*.001).toFixed(2),
         fps:+(samples.length*1000/(frame-start)).toFixed(2),p50:pct(.5),p95:pct(.95),p99:pct(.99),max:pct(.99999),over25ms:samples.filter(x=>x>25).length,maxEnemies:Math.max(...count),flashes,pulses,swaps,dashes,triangles:highest}
     },cap);
     console.log(JSON.stringify({...result,hitches:result.hitches.length}));assert.deepEqual(result.size,[1920,1080]);assert(result.flashes>0&&result.swaps>=3&&result.maxEnemies>=2);assert(result.backend.includes(quality==='low'?'SMAA':'TAA'),result.backend);
     if(tag==='Bastion')assert.equal(result.backend.includes('4x MSAA'),quality==='ultra',result.backend);
     fs.writeFileSync('work/stress-'+quality+'-'+cap+(rounds>1&&cap?'-'+run:'')+'.json',JSON.stringify(result,null,2));
     await p.screenshot({path:'work/stress-'+quality+'-'+cap+(rounds>1&&cap?'-'+run:'')+'.jpg',quality:93})
   }
   assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
