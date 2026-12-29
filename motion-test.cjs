// Sample the real, offline game at 60 Hz. Instrumentation stays in work/.
const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright'),{pathToFileURL}=require('url');
(async()=>{
 fs.mkdirSync('work',{recursive:true});
 const file='work/motion.html';
 const html=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8')
  .replace('function lock(){look.lock()}','function lock(){}')
  .replace('function loop(now){','function loop(now){if(window.hold)return;')
  .replace('/* TEST_HOOK */',`window.m={s,r,sc,view,cam,game,opts,post,aperture:__bundle.terrain.aperture,
    stage(n=0,x=0,z=9,yaw=0,pitch=0){
     s.stage=n;game.reset(true);s.p.set(x,0,z);s.yaw=yaw;s.pitch=pitch;s.inv=99;
     for(let i=0;i<44;i++)game.advance(1/60);post.invalidate();opts.cap=0;
     const e=game.enemies[0];e.delay=100;return e;
    },
    render(n){
      for(let i=0;i<n;i++){window.hold=false;prev=performance.now();loop(prev+1000/60);window.hold=true}
      let bad=0;
      const verify=o=>{if(!o.matrixWorld.elements.every(Number.isFinite))bad++};
      sc.traverseVisible(verify);view.traverseVisible(verify);
      if(bad)throw Error('invalid rig transforms '+bad);
      const e=game.enemies[0];
      return {shots:s.ammo,weapon:s.weapon,phase:+(e?.attack||0).toFixed(3),action:e?.action,
       water:sc.userData.footfalls.marks.filter(p=>p.w&&s.t-p.z<.82).length,
       gap:s.gate?this.aperture(s.gate,s.t):null};
    }}`);
 fs.writeFileSync(file,html);
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true});
 const errors=[];
 try{
   const p=await b.newPage({viewport:{width:1920,height:1080}});
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||/validation|device lost/i.test(m.text()))errors.push(m.text().slice(0,500))});
   await p.context().setOffline(true);await p.addInitScript(()=>{let k=7216;Math.random=()=>((k=Math.imul(1664525,k)+1013904223>>>0)/4294967296)});
   await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:65000});
   await p.click('#settings');await p.selectOption('#preset','ultra');await p.click('#close');await p.click('#start');
   const info=await p.evaluate(()=>{window.hold=true;const {r,opts}=m;return [r.domElement.width,r.domElement.height,opts.preset,document.body.dataset.aa]});
   console.log(info);assert.deepEqual(info.slice(0,3),[1920,1080,'ultra']);assert.match(info[3],/TAA.*4x/);
   async function pose(tag,n){
    const state=await p.evaluate(n=>m.render(n),n);
    await p.screenshot({path:'work/motion-'+tag+'.jpg',quality:94});
    console.log(tag,...Object.values(state));return state;
   }
   await p.evaluate(()=>{const e=m.stage(0,0,15);e.pos.set(-1.12,0,3)});
   await pose('walk',9);
   await p.evaluate(()=>m.game.trigger(true));const recoil=await pose('fire',3);assert.equal(recoil.shots,17);
   await p.evaluate(()=>m.game.trigger(false));
   await pose('open',8);await pose('cases',5);await pose('load',12);await pose('close',9);await pose('rest',16);
   await p.evaluate(()=>{m.game.press('Digit2')});await pose('switch',7);
   await p.evaluate(()=>m.game.trigger(true));const heat=await pose('plasma',38);assert.equal(heat.weapon,1);
   await p.evaluate(()=>m.game.trigger(false));await pose('cool',19);
   await p.evaluate(()=>{const e=m.stage(0,0,6,0,-.085);e.pos.set(0,0,-.13);e.rig.root.rotation.y=0});
   let water=0;for(let j=0;j<5;j++){const q=await pose('run'+j,8);water+=q.water}assert(water>0);
   for(const [tag,stage,turns,dist] of [['slam',4,0,4.82],['leap',0,1,8],['volley',1,0,10]]){
     const wind=await p.evaluate(([stage,turns,dist])=>{
      const x=stage===1?-62:0;const e=m.stage(stage,x,4,0,stage===1?.29:stage===4?.225:.143);
      e.pos.set(x,e.flying?2.3:0,4-dist);e.rig.root.rotation.y=0;e.nav=0;e.turns=turns;e.ranged=2;e.delay=.01;
      m.game.advance(.02);if(!e.attack)throw Error('no attack');return e.wind;
     },[stage,turns,dist]);
     const pre=await pose(tag+'-hold',Math.round(wind*60*.36));assert.equal(pre.action,tag);
     if(tag==='leap')assert(await p.evaluate(()=>Math.abs(m.game.enemies[0].weak.clone().project(m.cam).y)<1),'leap leaves the frame');
     await pose(tag+'-hit',Math.ceil(wind*60*.2));await pose(tag+'-recovery',Math.ceil(wind*60*.18));
   }
   await p.evaluate(()=>{const e=m.stage(0,1,5,-1.01,.47);e.pos.set(-11,0,-12);m.s.t=2.6});
   await pose('crane',11);await pose('scan',84);
   await p.evaluate(()=>{const e=m.stage(0,-23,0,Math.PI/2,.061);e.pos.set(6,0,12);
    m.s.travel=true;m.s.lock=null;m.s.wing=-1;m.s.gate={t:m.s.t,side:-1,open:true,x:30.01,brake:true}});
   const shut=await pose('shut',4);const gap=await pose('release',27);await pose('corridor',36);
   assert(shut.gap<.05&&gap.gap>1&&gap.gap<3.5);
   assert.deepEqual(errors,[]);console.log('Animation samples passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})