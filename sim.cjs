module.exports=async (p,snap)=>{
 await p.click('#start');await p.waitForTimeout(450);
 console.log('TEST',await p.evaluate(async()=>{
 const {game:g,cam}=test,s=g.s;
 const sleep=(n)=>{for(let i=0;i<n;i++)g.advance(1/60)};
 let out={};g.press('Space');sleep(21);let j=s.p.y;g.press('Space');sleep(18);let k=s.p.y;
 g.press('ShiftLeft');sleep(10);out.jump=[j,k,s.p.z];g.reset();g.press('Digit2');sleep(30);g.trigger(true);sleep(12);out.shooting=[s.weapon,s.charge];g.trigger(false);
 g.reset();for(let i=0;i<2400&&s.alive;i++)g.advance(1/60);out.died=[s.hp,s.t,test.state];return out
 }));
 await p.waitForTimeout(200);await snap('dead');
 await p.click('#start');
 console.log('Retry',await p.evaluate(()=>[test.state,test.game.s.stage,test.game.s.hp,test.game.s.score]));
 await p.evaluate(()=>{
  const {game:g,cam}=test,s=g.s;
  window.run=(t)=>{
   let elapsed=0;
   for(let i=0;i<t*60&&s.alive;i++){
    if(s.travel){g.trigger(false);break}
    const candidates=g.enemies.filter(e=>!e.dead).sort((a,b)=>a.pos.distanceTo(s.p)-b.pos.distanceTo(s.p));
     const e=candidates.find(o=>o.boss&&o.hp<740)||candidates[0];
    if(e){
     let d=e.weak.clone().sub(cam.position),dist=d.length();
     let y=Math.atan2(-d.x,-d.z),pitch=Math.asin(d.y/dist);
     g.mouse(s.yaw-y,s.pitch-pitch+s.kick);
     if(s.charge>31&&s.weapon===0&&dist>8)g.press('Digit2');
     else if(s.ammo&&s.weapon&&s.charge<4)g.press('Digit1');
     g.trigger(true);
     // Evade the committed line, stay above the shock pulse and jump slow bolts.
      const incoming=g.bolts.some(b=>b.mesh.position.distanceTo(s.p)<5.5&&b.v.dot(s.p.clone().sub(b.mesh.position))>0);
      const danger=candidates.find(o=>o.action==='slam'&&o.attack>.424&&o.attack<.66||
           o.action==='sweep'&&o.attack>.28&&o.attack<.55||
           o.action==='leap'&&o.attack>.32&&o.attack<.55||
           o.action==='hex'&&o.attack>.41&&o.attack<.55);
      if((danger||incoming)&&s.grounded)g.press('Space');
      if(danger?.action==='slam'&&s.jumps===1&&s.v.y<.8)g.press('Space');
      if(s.stage===4&&s.dashes>=1&&candidates.some(o=>o.action==='charge'&&o.attack>.51&&o.attack<.65&&o.pos.distanceTo(s.p)<10)){
         g.keys.KeyD=true;g.press('ShiftLeft');g.keys.KeyD=false
      }
    }else g.trigger(false);
    g.advance(1/60);elapsed++
   }
   return [s.stage,s.alive,s.hp,s.ammo,s.travel,s.kills,s.score,elapsed,test.state,g.enemies.map(e=>[e.hp,e.pos.toArray()])]
  };
  window.travel=()=>{
   g.trigger(false);let stage=s.stage;
   for(let i=0;i<600&&s.travel;i++){
     let a=s.p,tx=[-62,0,62,0][stage],tz=0;
     if(Math.abs(a.z)>1.2&&Math.abs(a.x)<15)tx=0;
     g.mouse(s.yaw-Math.atan2(a.x-tx,a.z-tz),s.pitch);
     g.press('KeyW');g.advance(1/60)
   }
   g.keys.KeyW=false;return [stage,s.stage,s.travel,s.p.toArray()]
  }
 });
 for(let wave=0;wave<5;wave++){
   if(wave===1||wave===3||wave===4){
     await p.evaluate(()=>{test.game.trigger(false)});await p.waitForTimeout(680);await snap('wave'+wave)
   }
   const result=await p.evaluate(()=>run(70));console.log('Wave',result);
   if(!result[1]||!result[4])break;
   if(wave===0){await p.waitForTimeout(80);await snap('map')}
   if(wave!==4)console.log('Travel',await p.evaluate(()=>travel()));
 }
 await p.waitForTimeout(2040);await snap('end');
 if(!await p.evaluate(()=>test.state==='win'&&test.game.s.kills===15))throw Error('Automation did not reach victory');
 await p.evaluate(()=>{test.setLevel(0);test.start();test.game.reset(false,0);test.game.press('Digit2')});
 await p.waitForTimeout(600);
 const perf=await p.evaluate(async()=>{
  const frames=[],counts=[],times=[],calls=[];let start=performance.now(),last=start,clock=0;
  const {game:g,r}=test;
  while(performance.now()-start<6400){
    await new Promise(requestAnimationFrame);
    // A monitor refresh callback does not necessarily draw a game frame.
    const now=test.stamp;
    if(now<=last)continue;
    if(clock++>4){frames.push(now-last);counts.push(g.enemies.length);times.push(r.info.render.triangles);calls.push(r.info.render.calls)}last=now
  }
  frames.sort((a,b)=>a-b);
  return {frames:frames.length,fps:frames.length*1000/frames.reduce((a,b)=>a+b,0),p50:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)],p99:frames[Math.floor(frames.length*.99)],maxEnemies:Math.max(...counts),maxTris:Math.max(...times),maxCalls:Math.max(...calls),lock:test.locked,state:test.state}
 });
 console.log('PERF',perf);await snap('bench');
 // Run a second timed pass in real time. Only input and target selection are scripted.
 const action=await p.evaluate(async()=>{
   const {game:g,cam,r}=test,s=g.s;
   g.reset(false,1);g.press('Digit2');
   const start=performance.now(),samples=[],counts=[];let last=start,shots=0,phase=0,previous=s.flash;
   while(performance.now()-start<10000&&s.alive&&!s.travel){
     await new Promise(requestAnimationFrame);
     const time=test.stamp;
     if(time<=last)continue;
     const age=(time-start)/1000;
     if(age>.3)samples.push(time-last);last=time;
     const targets=g.enemies.filter(e=>!e.dead).sort((a,b)=>a.pos.distanceTo(s.p)-b.pos.distanceTo(s.p));
     counts.push(targets.length);if(s.flash>previous)shots++;previous=s.flash;
     g.keys.KeyA=Math.sin(2.9*age)<0;g.keys.KeyD=!g.keys.KeyA;
     if(age>1.3+phase*2.45){g.press('Space');phase++}
     const enemy=targets[0];
     if(!enemy||age<4.15||age%1.08>.61){g.trigger(false);continue}
     const v=enemy.weak.clone().sub(cam.position),yaw=Math.atan2(-v.x,-v.z);
     g.mouse(s.yaw-yaw,s.pitch+s.kick-Math.asin(v.y/v.length()));
     g.trigger(true)
   }
   g.trigger(false);g.keys.KeyA=g.keys.KeyD=false;
   samples.sort((a,b)=>a-b);
   return {durationMs:Math.round(last-start),frames:samples.length,fps:samples.length*1000/samples.reduce((a,b)=>a+b,0),p95:samples[Math.floor(samples.length*.95)],p99:samples[Math.floor(samples.length*.99)],maxEnemies:Math.max(...counts),shots,kills:s.kills,alive:s.alive,resolution:[r.domElement.width,r.domElement.height]}
 });
 console.log('MOVING',action);await snap('action')
}
