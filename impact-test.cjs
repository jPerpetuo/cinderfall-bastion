const {chromium}=require('playwright'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 fs.mkdirSync('work',{recursive:true});
 const file='work/impact-test.html';
 const src=fs.readFileSync('outputs/Cinderfall-Bastion.html','utf8');
 // The harness owns the clock. Game logic, rendering, audio and input remain in the production bundle.
 const test=src.replace('function lock(){look.lock()}','function lock(){}')
   .replace('function loop(now){','function loop(now){ if(window.stopClock)return;')
    .replace('/* TEST_HOOK */',`window.probe={game,cam,sc,r,draw(dt=.008){
     opts.cap=0;window.stopClock=false;
     const tm=performance.now();prev=tm-dt*1000;loop(tm);
     window.stopClock=true;
    },sim(t){while(t>.00001){const dt=Math.min(1/120,t);game.advance(dt);t-=dt}},
    aim(point){
      const d=point.clone().sub(cam.position);
      s.yaw=Math.atan2(-d.x,-d.z);s.pitch=Math.asin(d.y/d.length())-s.kick;
    }};`);
 fs.writeFileSync(file,test);
 const b=await chromium.launch({channel:process.env.QA_BROWSER||'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 const errors=[];
 try{
   const p=await b.newPage({viewport:{width:1440,height:810},deviceScaleFactor:process.env.QA_SMALL?1/3:1});
   await p.context().setOffline(true);
   p.on('pageerror',e=>errors.push(e.message));
   p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,800))});
   const snap=async n=>p.screenshot({path:'work/impact-'+n+'.jpg',quality:95});
   await p.goto(pathToFileURL(file).href);
   await p.waitForFunction(()=>document.getElementById('loading').hidden,null,{timeout:45000});
   await p.click('#start');
   console.log('compute paths',await p.evaluate(()=>({...document.body.dataset})));
   await p.evaluate(()=>{
     window.stopClock=true;
     const {game:g,sim,draw,aim}=probe;
     g.reset();sim(.73);window.first=g.enemies[0];aim(first.weak);draw()
   });
   await snap('aim');
   const h=await p.evaluate(()=>{
     const {game:g,sim,draw}=probe;g.trigger(true);draw(.012);g.trigger(false);
     return [g.s.ammo,g.s.kills,first.dead,g.s.kick,first.hp,first.max]
   });
   console.log('ammo, kills, death, kick',h);
   assert.equal(h[0],17);assert.equal(h[1],0);assert(h[3]>0&&h[4]>0&&h[4]<h[5]);
   await snap('fire');
   await p.evaluate(()=>{
     const {game:g,sim,aim}=probe;
     g.press('Digit2');g.trigger(true);
     for(let j=0;j<720&&!first.dead;j++){aim(first.weak);sim(1/120)}
     g.trigger(false);if(!first.dead)throw Error('Sustained fire failed to defeat target')
   });
   for(const [n,t] of [['recoil',.154],['fall',.315],['ground',.66]]){
     const pose=await p.evaluate(t=>{
       const {game:g,draw,sim,aim}=probe;sim(t);
       if(t>.2)aim(first.pos.clone().setY(.67));draw();
       let bones=0,invalid=0;
       first.rig.root.traverse(o=>{if(o.isBone)bones++;if(!o.matrixWorld.elements.every(Number.isFinite))invalid++});
       return [first.deathTime,bones,invalid]
     },t);
     console.log(n,pose);assert.equal(pose[1],34);assert.equal(pose[2],0);await snap(n)
   }
   await p.evaluate(()=>{
     const {game:g,draw,sim,aim}=probe;
     g.reset();sim(.33);window.tank=g.vessels.targets[0];aim(tank.p.clone().setY(1.06));draw()
   });
   await snap('vessel');
   const parts=await p.evaluate(()=>{
     const {game:g,draw,sim}=probe;g.trigger(true);sim(.016);g.trigger(false);sim(.143);draw();
     return [tank.hp,tank.parts.length,tank.parts.filter(a=>a.p.distanceTo(a.mid.clone().add(tank.p))>.5).length]
   });
   console.log('tank hp, parts, in flight',parts);assert.equal(parts[0],0);assert(parts[2]>5);
   await snap('blast');
   await p.evaluate(()=>{probe.sim(.57);probe.draw()});await snap('smoke');
   const dash=await p.evaluate(()=>{
     const {game:g,draw,sim,aim}=probe;g.reset();let intact=g.vessels.targets.every(o=>o.hp>0);
     g.s.p.copy(tank.p);g.s.p.z+=3.1;g.s.inv=0;g.press('ShiftLeft');sim(.115);draw();
     return [intact,tank.hp,g.s.hp,g.s.armor]
   });
   console.log('reset, dash impact hp, health, armor',dash);
   assert.deepEqual(dash,[true,0,100,50]);
   await p.evaluate(()=>{
     const {game:g,draw,sim,aim}=probe;g.reset();sim(.73);g.s.p.z=6.93;sim(.43);aim(g.enemies[0].weak);draw()
   });
   await snap('melee');
   await p.evaluate(()=>{
     const {game:g,draw,sim,aim}=probe;g.reset();
     for(let [i,a] of g.supplies.slice(0,3).entries()){
       a.mesh.position.set((i-1)*1.12,.39,12.22);a.h=0
     }
     g.s.pitch=-.37;draw()
   });await snap('gear');
   const acquired=await p.evaluate(()=>{
     const {game:g,draw,sim}=probe;g.s.hp=58;g.s.regen=3.6;g.s.armor=22;g.s.ammo=3;g.press('KeyW');sim(.33);draw();
     return [g.s.hp,g.s.armor,g.s.ammo]
   });
   assert.deepEqual(acquired,[58,75,9]);console.log('all supplies collected',acquired);
   assert.deepEqual(errors,[]);console.log('PASS')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
