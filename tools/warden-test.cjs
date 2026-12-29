// The Warden in the linked game: clips against the reference player, the gun, the hooves and both deaths.
const assert=require('node:assert/strict');
module.exports=async function checkWarden(M,g,fx){
  const ref=await import('../animation/player.mjs');
  const {warden,createPlayer}=M.reaper;
  const T=M.three,V=T.Vector3,up=new V(0,1,0);
  const set=ref.decode({...warden,skins:[]}),dt=1/120;
  const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' versus '+b);
  const joints=warden.bones.map(()=>new T.Bone()),play=createPlayer(joints,warden);
  for(const [name,clip] of Object.entries(set.clips)){
    const state={action:clip.loop?'':name==='barrage'?'volley':name,enraged:name==='barrage',attack:.63,wind:1,time:.63,stunTime:.63,dead:+(name==='death'),deathTime:.63};
    const frame=name==='run'?ref.frameOfStride(clip,1.28):ref.frameOfAction(set,clip,.63);
    const expected=ref.sample(set,clip,frame);
    near(play(.15,state,1.28/clip.distance,name==='run'),expected.glow);
    for(let i=0;i<joints.length;i++)
      near(Math.abs(joints[i].quaternion.dot(new T.Quaternion().fromArray(expected.q,4*i))),1);
    near(joints[0].position.distanceTo(new V(...expected.hips)),0)
  }
  // Built in metres with one uniform scale. Eyes, muzzle and hit volumes stay attached to the bones.
  const actor=M.battle.createDemon('titan',0);
  for(const action of ['','sweep','slam','charge','leap','volley']){
    for(let i=0;i<150;i++){
      actor.update(dt,{action,attack:Math.min(1,i/140),wind:1.8,time:i*dt,distance:9});
      for(const p of [actor.muzzle,actor.weak,actor.head,...actor.eyes])
        assert.ok(p.toArray().every(Number.isFinite)&&p.length()<8,action)
    }
    assert.ok(actor.eyes.every(p=>p.distanceTo(actor.head)<.85),action+' eyes');
    near(actor.eyes[0].distanceTo(actor.eyes[1]),2*.088*warden.scale,.01)
  }
  actor.dispose();
  for(const flat of [true,false]){
    const body=M.battle.createDemon('titan',0);
    body.update(dt,{time:1});if(!flat)body.root.position.y=1.1;
    for(let i=1;i<=420;i++){
      body.update(dt,{dead:i/440,deathTime:i*dt,flatDeath:flat,groundY:0});
      body.root.updateMatrixWorld(true);
      body.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))
    }
    body.dispose()
  }
  const tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  function setup(action,enraged=false){
    g.reset();g.s.stage=4;g.reset(true);
    let e;for(let i=0;i<6000&&!e;i++){g.s.hp=100;g.s.inv=1;tick(1);e=g.enemies.find(x=>x.boss&&!x.arrival)}
    assert.ok(e,'boss arrived');
    // Everybody else leaves the arena.
    for(let i=g.enemies.length;i--;)if(g.enemies[i]!==e){const o=g.enemies[i];o.rig.root.parent.remove(o.rig.root);o.rig.dispose();g.enemies.splice(i,1)}
    g.s.total=1e3;
    for(let tries=0;tries<40;tries++){
      g.s.p.set(0,0,15);g.s.v.set(0,0,0);g.s.hp=100;g.s.armor=50;g.s.inv=0;g.clearInputs();
      while(g.bolts.length){const b=g.bolts.pop();b.mesh.parent?.remove(b.mesh)}
      e.pos.set(0,0,3);e.rig.root.rotation.y=0;e.attack=0;e.action='';e.stagger=0;e.stun=0;e.recovery=0;e.poise=0;e.delay=0;e.nav=0;e.hp=e.max;e.enraged=enraged;
      tick(1);if(e.action===action)return e
    }
    assert.fail(action+' was never chosen')
  }
  for(const enraged of [false,true]){
    const e=setup('volley',enraged),clip=set.clips[enraged?'barrage':'volley'],born=[];
    const seen=new Set();
    for(let j=2;j<=240;j++){
      g.s.inv=1;tick(1);
      for(const b of g.bolts)if(!seen.has(b)){
        seen.add(b);born.push(j*dt);assert.ok(b.shell);near(b.v.length(),22);
        const mouth=e.rig.muzzle.clone().applyAxisAngle(up,e.rig.root.rotation.y).add(e.pos);
        near(b.mesh.position.distanceTo(mouth),0,.02)
      }
    }
    assert.equal(born.length,clip.marks.shots.length);
    born.forEach((t,i)=>near(t,clip.marks.shots[i],2*dt))
  }
  // Standing still is a hit. A dash across the line of fire is not.
  for(const evade of [false,true]){
    const e=setup('volley');let shell=null;
    for(let j=0;j<300&&(!shell||g.bolts.length);j++){
      tick(1);
      if(!shell&&g.bolts.length){shell=g.bolts[0];if(evade)g.press('KeyD')}
      if(evade&&shell&&j%24===0)g.press('ShiftLeft')
    }
    assert.ok(shell);assert.equal(g.bolts.length,0);
    assert.equal(g.s.armor===50,evade,'shell evade='+evade)
  }
  const e=setup('volley');e.hp=1;
  const d=e.weak.clone().sub(new V(0,1.62,15));
  g.mouse(g.s.yaw-Math.atan2(-d.x,-d.z),g.s.pitch-Math.asin(d.y/d.length()));
  g.trigger(true);tick(4);g.trigger(false);
  assert.ok(e.dead&&e.flatDeath,'falls with the clip');tick(300);
  g.cleanup();
  console.log('Warden clips, eyes, muzzle, shells, dodge and both deaths passed')
};
