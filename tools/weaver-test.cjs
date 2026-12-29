// The Weaver in the linked game: claws that hold the ground, the pounce, the venom and what it leaves behind.
const assert=require('node:assert/strict');
module.exports=async function checkWeaver(M,g){
  const T=M.three,V=T.Vector3,dt=1/120;
  // Every claw is planted in the world while the body travels, turns or climbs, and all eight take part.
  for(const [name,vx,vz,turn,grade] of [['forward',0,5.4,0,0],['sideways',3.6,0,0,0],['turning',0,0,2.6,0],['ramp',0,3.6,0,.42]]){
    const actor=M.battle.createDemon('weaver',0),root=actor.root,floor=(x,z)=>Math.max(0,z*grade);
    const last=actor.feet.map(()=>new V()),lifted=new Set(),down=new Set(),at=new V();let fewest=8;
    for(let i=0;i<360;i++){
      root.position.x+=vx*dt;root.position.z+=vz*dt;root.position.y=floor(0,root.position.z);root.rotation.y+=turn*dt;
      actor.update(dt,{floor,time:i*dt,age:2+i*dt,seed:1.3,distance:8,speed:Math.hypot(vx,vz)/5.45,attack:0,groundY:root.position.y});
      root.updateMatrixWorld(true);
      actor.feet.forEach((foot,k)=>{
        at.copy(foot).applyMatrix4(root.matrixWorld);assert.ok(at.toArray().every(Number.isFinite),name);
        const planted=at.y-floor(at.x,at.z)<.015;
        if(planted&&down.has(k)&&i>60)assert.ok(Math.hypot(at.x-last[k].x,at.z-last[k].z)<.004,name+' claw '+k+' slides');
        if(planted)down.add(k);else{down.delete(k);if(i>60)lifted.add(k)}
        last[k].copy(at)
      });
      if(i>60)fewest=Math.min(fewest,down.size)
    }
    assert.equal(lifted.size,8,name+' uses every leg');
    assert.ok(fewest>=4,name+' keeps support, fewest '+fewest);
    actor.dispose()
  }
  const tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  function setup(action,z=5){
    g.reset();g.s.stage=2;g.reset(true);
    let e;for(let i=0;i<9000&&!e;i++){g.s.hp=100;g.s.inv=1;g.enemies.forEach(o=>{if(!o.weaver)o.delay=9});tick(1);e=g.enemies.find(x=>x.weaver&&!x.arrival)}
    assert.ok(e,'weaver arrived');
    for(let i=g.enemies.length;i--;)if(g.enemies[i]!==e){const o=g.enemies[i];o.rig.root.parent?.remove(o.rig.root);o.rig.dispose();g.enemies.splice(i,1)}
    g.s.total=1e3;
    for(let tries=0;tries<60;tries++){
      g.clearInputs();g.zones.clear();while(g.bolts.length){const b=g.bolts.pop();b.mesh.parent?.remove(b.mesh)}
      g.s.p.set(home.x,0,15);g.s.v.set(0,0,0);g.s.hp=100;g.s.armor=0;g.s.inv=0;g.s.venom=0;g.s.regen=0;g.s.dashes=2;
      e.pos.set(home.x,0,z);e.vy=0;e.rig.root.rotation.y=0;e.attack=0;e.action='';e.stagger=0;e.stun=0;e.recovery=0;e.poise=0;e.delay=0;e.nav=0;e.hp=e.max;
      tick(1);if(e.action===action)return e
    }
    assert.fail(action+' was never chosen')
  }
  g.reset();g.s.stage=2;g.reset(true);const home=g.s.p.clone();
  // The pounce crosses the gap through the air and comes down on its feet.
  {
    const e=setup('leap'),from=e.pos.clone();let high=0,far=0;
    for(let i=0;i<260;i++){g.s.inv=1;tick(1);high=Math.max(high,e.pos.y);far=Math.max(far,Math.hypot(e.pos.x-from.x,e.pos.z-from.z))}
    assert.ok(high>1.4&&far>4,'pounce '+high.toFixed(2)+' high, '+far.toFixed(2)+' far');
    assert.ok(e.pos.y<.05,'landed')
  }
  // Standing still: struck, then poisoned for a while, never twice as fast.
  {
    setup('volley');let hit=0,first=0,drained=0,beats=0,peak=0;
    for(let i=0;i<900;i++){
      const before=g.s.hp;tick(1);const lost=before-g.s.hp;
      if(lost>0){if(!hit){hit=i;first=lost}else if(lost<=4){beats++;drained+=lost}}
      peak=Math.max(peak,g.s.venom);
      if(hit){const e=g.enemies[0];if(!e.action)e.attack=0}g.enemies.forEach(o=>{if(hit||!o.weaver)o.delay=9})
    }
    assert.ok(hit&&first===14,'splash '+first);assert.ok(peak>3.5&&peak<=4);
    assert.ok(beats>=7&&beats<=22,'venom beats '+beats);assert.equal(g.s.venom,0);assert.ok(g.s.alive)
  }
  // A dash out of the line leaves the venom on the deck. The pool burns whoever steps in and then dries.
  {
    const e=setup('volley');let seen=false;
    for(let j=0;j<400&&(!seen||g.bolts.length);j++){
      tick(1);if(!seen&&g.bolts.length){seen=true;g.press('KeyD')}
      if(seen&&j%24===0)g.press('ShiftLeft')
    }
    e.delay=9;assert.ok(seen&&g.s.venom===0&&g.s.hp===100,'dash clears the spit');
    assert.ok(g.zones.pools.length>0,'puddle');
    const o=g.zones.pools[g.zones.pools.length-1];tick(60);
    g.s.p.set(o.mesh.position.x,o.patch.h,o.mesh.position.z);g.s.v.set(0,0,0);tick(3);
    assert.ok(g.s.venom>1,'puddle poisons');
    g.s.p.set(home.x,0,15.5);g.s.p.x+=o.mesh.position.x>home.x?-7:7;
    for(let j=0;j<900;j++){e.delay=9;tick(1)}
    assert.equal(g.zones.pools.length,0,'puddles dry up');assert.equal(g.s.venom,0)
  }
  // The high lob warns the ground first and lands inside its warning.
  {
    const e=setup('hex');let warned=null,landed=null;
    for(let j=0;j<460&&!landed;j++){
      g.s.inv=1;tick(1);
      if(!warned&&g.bolts.length)warned=g.bolts[0];
      if(warned&&!g.bolts.length)landed=g.zones.pools[g.zones.pools.length-1]
    }
    assert.ok(warned?.lob&&landed,'lob');assert.ok(Math.hypot(landed.mesh.position.x-g.s.p.x,landed.mesh.position.z-g.s.p.z)<.9,'lob falls on its mark');
    e.delay=9
  }
  // Broken before the release: nothing leaves her mouth.
  {
    const e=setup('volley');tick(20);e.stagger=.9;e.stun=.9;e.attack=0;e.action='';e.release=false;e.delay=9;
    tick(120);assert.equal(g.bolts.length,0)
  }
  // Death on her back, all numbers finite, then everything is put away.
  {
    const e=setup('volley'),actor=M.battle.createDemon('weaver',0);
    for(let i=1;i<=420;i++){
      actor.update(dt,{dead:i/440,deathTime:i*dt,impulse:{x:.4,y:0,z:-.9},groundY:0});actor.root.updateMatrixWorld(true);
      actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))
    }
    actor.dispose();assert.ok(e)
  }
  g.cleanup();g.reset();assert.equal(g.zones.pools.length,0);assert.equal(g.s.venom,0);
  console.log('Weaver footing, pounce, venom, puddle, dodge, lob and death passed')
};
