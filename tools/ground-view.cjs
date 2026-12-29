// Run on a disposable, instrumented copy of the offline build. Requires
// Playwright and system Chrome. No keyboard, pointer lock or gamepad input.
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const hook=`
 window.rampCase=(kind)=>{
   if(state!=='play'){start();opts.cap=0}
   const fire=kind==='fire';
   s.p.set(fire?18.8:25,0,32);s.yaw=fire?-.99:0;s.pitch=fire?-.11:.18;
   s.ammo=24;s.charge=100;
   if(fire){
     const zones=__bundle.tactics.groundEffects(sc,m,()=>{},fx,snd);
     zones.add({},new V(24,0,30.15),3.65,.5,3.25);zones.tick(s,.66);
     window.clearZone=zones.clear
   }else{
     window.clearZone();
     const a=game.supplies.find(i=>i.type==='ammo');
     a.h=__bundle.ground.groundHeight(25,26,2);a.lift=__bundle.ground.pickupLift('ammo',25,26);
     a.home.set(25,a.h+a.lift,26);a.mesh.position.copy(a.home)
   }
   post.invalidate();loop(prev+17);
   const err=r.getContext().getError();
   if(err)throw Error('WebGL '+err);
   return {preset:opts.preset,frame:[canvas.width,canvas.height],position:s.p.toArray(),cells:sc.getObjectByName('Ammunition / flux cells').count}
 };
`;

async function main(){
  fs.mkdirSync('work',{recursive:true});
  const file=path.resolve('work/ramp-check.html');
  const src=fs.readFileSync('outputs/Cinderfall-Rapier.html','utf8');
  const html=src.replace('function lock(){look.lock()}','function lock(){}')
    .replaceAll('requestAnimationFrame(loop);','').replace('/* TEST_HOOK */',()=>hook);
  if(!html.includes(hook)||html.includes('function lock(){look.lock()}'))throw Error('Check the probe hook');
  fs.writeFileSync(file,html);
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:800,height:450}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,350))});
    page.on('console',e=>{if(e.type()==='error'){errors.push(e.text());console.error(e.text().slice(0,350))}});
    page.setDefaultTimeout(200000);
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>typeof window.rampCase==='function');
    for(const kind of ['fire','ammo']){
      console.log(kind,await page.evaluate(kind=>window.rampCase(kind),kind));
      await page.screenshot({path:'work/'+kind+'.jpg',quality:87})
    }
    if(errors.length)throw Error('Errors during ground render: '+errors.length)
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1});
