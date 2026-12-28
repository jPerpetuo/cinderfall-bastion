const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&/validation|uncaptured|webgpu|shader|device lost/i.test(m.text())){console.log(m.text().slice(0,550));errors.push(m.text().slice(0,300))}});
 fs.mkdirSync('work',{recursive:true});
 const path='work/options.html';
 fs.writeFileSync(path,fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8').replace('/* TEST_HOOK */','window.testing={opts,game,cam,get count(){return previousDraw},get state(){return state}}'));
 try{
  await p.context().setOffline(true);
  await p.goto(pathToFileURL(path).href);await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:85000});
  const snap=async n=>p.screenshot({path:'work/options-'+n+'.jpg',quality:97});
  const settle=async()=>p.waitForTimeout(175);
  const get=async()=>p.evaluate(()=>({...testing.opts,aaMode:document.body.dataset.aa,res:document.getElementById('pixels').textContent}));
  const slide=async(k,v)=>{
    await p.locator('#'+k).evaluate((e,v)=>{e.value=String(v);for(let t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))},v);
    assert.equal((await get())[k],v)
  };
  const page=async id=>p.click('[data-page='+id+']');
  await p.click('#settings');await snap('initial');
  for(const q of ['low','medium','ultra','high']){
    await p.selectOption('#preset',q);await settle();const data=await get();
    assert.equal(data.preset,q);assert.equal(data.aa,({low:'smaa',medium:'taa',high:'taa',ultra:'hybrid'})[q]);console.log('Preset',q,data.aaMode,data.res)
  }
  for(const mode of ['off','smaa','taa','msaa','hybrid']){
    await p.selectOption('#aa',mode);await settle();
    const data=await get();assert.equal(data.aa,mode);
    assert(data.aaMode.includes(({off:'AA off',smaa:'SMAA',taa:'TAA',msaa:'MSAA',hybrid:'TAA'})[mode]));
    assert.equal(data.aaMode.includes('4x'),['msaa','hybrid'].includes(mode));
    console.log('AA',mode,data.aaMode)
  }
  await p.locator('#gpu').uncheck();await settle();assert((await get()).aaMode.startsWith('GLSL'));
  await p.locator('#gpu').check();await settle();
  await slide('quality',75);await settle();assert.equal((await get()).res,'960 × 540');
  await slide('quality',100);await slide('light',114);await slide('sharpness',91);
  await p.selectOption('#cap','30');await p.locator('#stats').check();await page('world');await snap('world');
  for(const k of ['shadows','reflections','fog']){
     for(let i=0;i<=(k==='fog'?3:2);i++){await p.selectOption('#'+k,''+i);await settle();assert.equal((await get())[k],i)}
  }
  for(const k of ['rain','particles']){await slide(k,0);await settle();await slide(k,100)}
  for(const k of ['lightning','contact','bloom','blur']){
    const v=(await get())[k];await p.click('#'+k);await settle();assert.equal((await get())[k],!v)
  }
  await page('mix');await snap('mix');
  for(const k of ['volume','sfx','ambience'])for(const v of [0,100,51])await slide(k,v);
  await p.click('#silence');assert((await get()).silence);await p.click('#silence');
  await page('input');await slide('sens',100);await slide('fovy',81);await p.click('#invert');
  assert.equal((await get()).visor,'stacked');
  await p.selectOption('#visor','row');assert.equal((await get()).visor,'row');await p.click('#close');
  assert(await p.evaluate(()=>{let a=JSON.parse(localStorage.getItem('cinderfall-settings'));return a.visor==='row'&&a.invert&&a.sfx===51&&a.cap===30&&a.blur&&a.rain===100}));
  await p.click('#start');await p.waitForTimeout(780);
  const test=await p.evaluate(async()=>{
    const t=testing,g=t.game,base=g.s.yaw,up=g.s.pitch;
    const move=(movementX,movementY)=>window.dispatchEvent(new MouseEvent('mousemove',{movementX,movementY}));
    move(12,3);move(2330,-600);move(-2054,738);move(9,2);
    const yaw=g.s.yaw-base,pitch=g.s.pitch-up,start=performance.now();let last=t.count,frames=0;
    while(performance.now()-start<1220){await new Promise(requestAnimationFrame);if(t.count!==last){frames++;last=t.count}}
    return {yaw,pitch,locked:!!document.pointerLockElement,fps:1000*frames/(performance.now()-start)}
  });
  console.log('Mouse + cap',test);assert(test.locked&&test.fps<32&&Math.abs(test.yaw+.0441)<.00001&&Math.abs(test.pitch-.0105)<.00001);
  await p.keyboard.press('m');assert((await get()).silence);await p.keyboard.press('m');
  await p.keyboard.down('d');await p.keyboard.press('Space');await p.keyboard.press('Shift');await p.keyboard.press('2');await p.waitForTimeout(300);
  await p.mouse.down();await p.waitForTimeout(240);await snap('combat');await p.mouse.up();await p.keyboard.up('d');
  await p.keyboard.press('p');await p.click('#settings');await p.click('#defaults');await page('video');await settle();
  const opt=await get();assert(opt.cap===60&&opt.quality===100&&!opt.blur&&opt.preset==='high'&&!opt.invert&&opt.visor==='stacked');
  await p.click('#close');await p.click('#start');await p.waitForTimeout(800);await snap('resume');
  assert.equal(await p.evaluate(()=>testing.state),'play');assert.deepEqual(errors,[]);
  console.log('All settings, live combat, pointer lock, saved values and reset passed.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
