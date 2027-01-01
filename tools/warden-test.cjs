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
    const e=g.arena('t');
    for(let tries=0;tries<160;tries++){
      g.s.p.set(0,0,15);g.s.v.set(0,0,0);g.s.hp=100;g.s.armor=50;g.s.inv=0;g.clearInputs();
      while(g.bolts.length){const b=g.bolts.pop();b.mesh.parent?.remove(b.mesh)}
      e.pos.set(0,0,3);e.rig.root.rotation.y=0;e.attack=0;e.action='';e.stagger=0;e.stun=0;e.recovery=0;e.poise=0;e.delay=0;e.nav=0;e.hp=e.max;e.iron=enraged?0:e.plated;e.felled=false;e.enraged=enraged;e.last=e.before2=e.again='';e.wait={};e.used={};
      tick(1);if(e.action===action)return e
    }
    assert.fail(action+' was never chosen')
  }
  for(const enraged of [false,true]){
    // Three leave in a fan with room to stand between them. In his rage a pair follows.
    const e=setup('volley',enraged),clip=set.clips[enraged?'barrage':'volley'],born=[],ways=[];
    const seen=new Set();
    for(let j=2;j<=240;j++){
      g.s.inv=1;tick(1);
      for(const b of g.bolts)if(!seen.has(b)){
        seen.add(b);born.push(j*dt);ways.push(Math.atan2(b.v.x,b.v.z));assert.ok(b.shell);near(b.v.length(),22);
        const mouth=e.rig.muzzle.clone().applyAxisAngle(up,e.rig.root.rotation.y).add(e.pos);
        near(b.mesh.position.distanceTo(mouth),0,.02)
      }
    }
    assert.equal(born.length,enraged?5:3);
    born.forEach((t,i)=>near(t,clip.marks.shots[i<3?0:1],2*dt));
    ways.slice(0,3).sort((a,b)=>a-b).forEach((a,i,all)=>{if(i){const gap=Math.tan(a-all[i-1])*12;assert.ok(gap>2.6&&gap<4.6,'gap '+gap)}})
  }
  // Standing still is a hit. A dash across the line of fire is not.
  for(const evade of [false,true]){
    const e=setup('volley');let shell=null;
    for(let j=0;j<300&&(!shell||g.bolts.length);j++){
      tick(1);
      if(!shell&&g.bolts.length){shell=g.bolts[0];if(evade){g.press('KeyD');g.press('ShiftLeft')}}
      if(evade&&shell&&j%40===0)g.press('ShiftLeft')
    }
    assert.ok(shell);assert.equal(g.bolts.length,0);
    assert.equal(g.s.armor===50,evade,'shell evade='+evade)
  }
  // The coal follows whoever walks, and a few shots put it out.
  {
    const e=setup('ember');let b=null;for(let j=0;j<200&&!b;j++){g.s.inv=1;tick(1);b=g.bolts[0]}
    assert.ok(b.seek);e.delay=99;const way=b.v.clone().normalize();g.s.p.set(9,0,15);for(let j=0;j<60;j++){g.s.inv=1;tick(1)}
    assert.ok(b.v.clone().normalize().angleTo(way)>.1,'turns');near(b.v.length(),7.4,.01);
    b.hp=10;const o=b.mesh.position,to=o.clone().sub(new V(g.s.p.x,g.s.p.y+1.64,g.s.p.z)).normalize();g.s.yaw=Math.atan2(-to.x,-to.z);g.s.pitch=Math.asin(to.y);g.s.inv=9;g.trigger(true);tick(6);g.trigger(false);
    assert.ok(!g.bolts.includes(b),'put out')
  }
  // The stomp: three rays, with room between them, that the walls stop.
  {
    setup('stomp');const at=new Set();for(let j=0;j<330;j++){g.s.inv=1;tick(1);for(const f of g.zones.faults)for(const m of f.marks)at.add(m)}
    assert.ok(at.size>24,'rays '+at.size);assert.equal(g.surges.length,0);
    const mid=[...at].filter(m=>Math.abs(m.z-13)<1.2).map(m=>m.x).sort((a,b)=>a-b);assert.ok(mid.some((x,i)=>i&&x-mid[i-1]>2.6),'room to stand')
  }
  // Iron first. His life is not touched until the last plate is off, then he is down for a while, and
  // what gets up is faster.
  {
    const e=setup('volley'),life=e.hp,ahead=new V(0,0,-1);e.iron=e.plated;
    const strike=n=>g.hitFor(e,n,e.center.clone(),false,ahead,true);
    strike(e.plated*.4);assert.equal(e.loose,1);strike(e.plated*.3);assert.equal(e.loose,2);assert.ok(g.scrap.list.length>3);assert.equal(e.hp,life);assert.ok(!e.felled);
    strike(e.plated);assert.equal(e.loose,3);assert.ok(e.felled&&e.enraged&&e.open&&e.stagger>5);assert.equal(e.hp,life);
    let down=0;while(e.felled&&down<900){g.s.inv=1;tick(1);assert.equal(e.attack,0);down++}
    near(down*dt,5.5,.1);strike(100);near(life-e.hp,130,.5);
    for(const o of g.scrap.list)assert.ok(o.mesh.position.y>-.2&&o.mesh.position.y<3,'plate on the floor '+o.mesh.position.y)
  }
  // No order to learn by heart: over a minute he does many things, and never one twice in a row by choice.
  {
    const e=setup('volley'),seen=[];let last='';
    for(let j=0;j<120*70;j++){g.s.inv=1;g.s.p.set(9*Math.sin(j/300),0,14);g.s.v.set(0,0,0);tick(1);if(e.action&&e.attack<.02&&e.action!==last){seen.push(e.action)}last=e.attack?e.action:''}
    const kinds=new Set(seen);assert.ok(kinds.size>=5,[...kinds].join());seen.forEach((a,i)=>assert.ok(!i||a!==seen[i-1]||a==='charge',a+' twice'))
  }
  const e=setup('volley');e.iron=0;e.hp=1;
  const d=e.weak.clone().sub(new V(0,1.62,15));
  g.mouse(g.s.yaw-Math.atan2(-d.x,-d.z),g.s.pitch-Math.asin(d.y/d.length()));
  g.trigger(true);tick(4);g.trigger(false);
  assert.ok(e.dead&&e.flatDeath,'falls with the clip');tick(300);
  g.cleanup();
  console.log('Warden clips, eyes, muzzle, shells, dodge and both deaths passed')
};
