const {chromium}=require('playwright'),fs=require('fs'),{pathToFileURL}=require('url');
fs.mkdirSync('work',{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try {
 let name=process.argv[2]||'live',p=await b.newPage({viewport:{width:+process.argv[3]||1440,height:+process.argv[4]||810}});
 p.on('pageerror',e=>{process.exitCode=1;console.log('ERROR',e.message,e.stack.slice(-300))});
 p.on('console',m=>{if(m.type()==='error')process.exitCode=1;if(m.type()!=='warning'||!m.text().includes('powerPreference'))console.log(m.type(),m.text().slice(0,920))});
 const snap=async n=>await p.screenshot({path:'work/'+name+'-'+n+'.jpg',quality:95,timeout:10000});
 let file='outputs/Cinderfall-Bastion.html';
 if(name.startsWith('sim')){
   const seed=Number(process.env.SIM_SEED||85181);
   console.log('Campaign seed',seed);
   await p.addInitScript(seed=>{let state=seed;Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)},seed);
   const html=fs.readFileSync(file,'utf8');
   const hook='window.test={r,cam,game,opts,start,setLevel,get state(){return state},get stamp(){return previousDraw},get fps(){return fps},get locked(){return locked},sc,loop,post};';
   if(!html.includes('/* TEST_HOOK */'))throw Error('Missing test marker');
   fs.writeFileSync('work/instrumented.html',html.replace('/* TEST_HOOK */',hook));file='work/instrumented.html';
 }
 await p.context().setOffline(true);
 if(name==='preview'){
   await p.setContent(fs.readFileSync(file,'utf8').replace(/<script type="(?:importmap|module)">[\s\S]*?<\/script>/g,''));
 }else await p.goto(pathToFileURL(file).href+(name==='cpu'?'?cpu':''));
 await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:45000}).catch(async e=>{console.log('Fail',await p.locator('#loading').innerText());throw e});
 console.log('Resolve',await p.evaluate(()=>({...document.body.dataset})));console.log('Hardware',await p.evaluate(()=>{let gl=document.getElementById('frame').getContext('webgl2'),e=gl.getExtension('WEBGL_debug_renderer_info');return [gl.drawingBufferWidth,gl.drawingBufferHeight,e&&gl.getParameter(e.UNMASKED_RENDERER_WEBGL)]}));
 console.log('Backend',await p.locator('#backend').innerText(),await p.evaluate(()=>performance.now()));
 await p.waitForTimeout(360);await snap('menu');
 if(name==='title')return;
 if(name.startsWith('sim')){
   if(name==='simUncapped')await p.evaluate(()=>test.opts.cap=0);
   if(name==='simFast'){
     await p.click('#settings');await p.locator('#gpu').uncheck();
     await p.waitForFunction(()=>document.body.dataset.aa.startsWith('GLSL TAA'));
     console.log('Performance mode',await p.locator('#antialias').innerText());
     await p.click('#close')
   }
   await require('./sim.cjs')(p,snap);return
 }
 await p.click('#controls');await snap('guide');await p.click('#close');await p.click('#settings');await p.click('#stats');await p.click('#close');
 await p.click('#start');await p.waitForTimeout(1020);
 console.log('Lock',await p.evaluate(()=>!!document.pointerLockElement));
 await snap('start');await p.mouse.down();await p.waitForTimeout(270);await snap('blast');await p.mouse.up();
 await p.keyboard.press('2');await p.keyboard.down('d');await p.keyboard.press('Space');await p.waitForTimeout(320);await p.keyboard.press('Space');await p.keyboard.press('Shift');await p.waitForTimeout(160);await p.keyboard.up('d');
 await p.mouse.down();await p.waitForTimeout(374);await snap('mid');await p.mouse.up();
 await p.keyboard.press('p');await p.waitForTimeout(240);await snap('pause');
 await p.click('#start');await p.waitForTimeout(330);await snap('resume');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e).slice(0,900));process.exitCode=1})
