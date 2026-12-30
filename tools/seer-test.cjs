// The Seer in the linked game: the eye that follows, the beam that can be outrun and the seam it leaves.
const assert=require('node:assert/strict');
module.exports=async function checkSeer(M,g){
  const T=M.three,V=T.Vector3,dt=1/120,tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  // The published eye sits where the shader draws it, and every pose keeps it finite and in place.
  {
    const actor=M.battle.createDemon('seer',0),root=actor.root,aim=new V();
    const run=(state,n,at=0)=>{for(let i=0;i<n;i++){actor.update(dt,{time:at+i*dt,age:2+i*dt,seed:1.3,distance:9,speed:0,attack:0,groundY:0,targetYaw:0,targetY:1,...state(i)});root.updateMatrixWorld(true);
      root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))}};
    run(()=>({}),240);assert.ok(actor.muzzle.y>2.1&&actor.muzzle.y<3.3&&actor.muzzle.z>.1,'eye at '+actor.muzzle.toArray());
    // Whatever the wings do, the light leaves towards the mark.
    for(const [x,y,z] of [[0,1,9],[3,1,8],[-3,0,6]]){
      aim.set(x,y,z);let was=null,jump=0;
      run(i=>({attack:Math.min(.92,.4+i/300),action:'volley',aim}),160,3);
      run(()=>({attack:.8,action:'volley',aim}),40,5);
      const eye=actor.muzzle.clone();run(()=>({attack:.8,action:'volley',aim}),20,5.4);
      was=actor.muzzle.clone();jump=was.distanceTo(eye);assert.ok(jump<.12,'steady while it burns '+jump)
    }
    for(let i=1;i<=360;i++){actor.update(dt,{dead:i/400,deathTime:i*dt,impulse:{x:.4,y:0,z:-.9},groundY:0});root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))}
    actor.dispose()
  }
  g.reset();g.s.stage=1;g.reset(true);const home=g.s.p.clone();
  function alone(e){for(let i=g.enemies.length;i--;)if(g.enemies[i]!==e){const o=g.enemies[i];o.rig.root.parent?.remove(o.rig.root);o.rig.dispose();g.enemies.splice(i,1)}}
  function setup(action,z=4){
    g.reset();g.s.stage=1;g.reset(true);
    let e;for(let i=0;i<9000&&!e;i++){g.s.hp=100;g.s.inv=1;g.enemies.forEach(o=>{o.delay=9});tick(1);e=g.enemies.find(x=>x.flying&&!x.arrival)}
    assert.ok(e,'seer arrived');g.s.total=1e3;
    // A barrel that happens to stand in the way goes off and breaks the gaze. That is not what is checked here.
    for(const o of g.vessels.targets)o.hp=0;
    for(let tries=0;tries<60;tries++){
      alone(e);g.clearInputs();g.zones.clear();
      g.s.p.set(home.x,0,14);g.s.v.set(0,0,0);g.s.hp=100;g.s.armor=0;g.s.inv=0;g.s.regen=0;g.s.dashes=2;
      e.pos.set(home.x,2.5,z);e.rig.root.rotation.y=0;e.attack=0;e.action='';e.stagger=0;e.stun=0;e.recovery=0;e.poise=0;e.delay=0;e.nav=0;e.hp=e.max;
      tick(1);if(e.action===action)return e
    }
    assert.fail(action+' was never chosen')
  }
  // Each tick reports the health lost and whether the eye was burning.
  function play(e,act=()=>{},n=330){
    const hits=[];let burned=0,early=0;
    for(let i=0;i<n;i++){
      alone(e);if(!e.action)e.delay=9;act(i,e);const was=g.s.hp,a=e.attack;tick(1);
      if(e.stare?.burning)burned++;
      if(g.s.hp<was){hits.push(was-g.s.hp);if(!e.stare?.burning&&!g.zones.seams.length)early++}
    }
    return {hits,burned,early}
  }
  // Standing still costs one hit, and only once the eye burns. No orb is thrown any more.
  {
    const e=setup('volley'),r=play(e);
    assert.equal(g.bolts.length,0);assert.ok(r.burned>40,'burned '+r.burned);assert.deepEqual([r.hits.length,r.early],[1,0]);
  }
  // Running on one side leaves it behind.
  for(const key of ['KeyA','KeyD']){
    const e=setup('volley'),r=play(e,()=>{g.keys[key]=true;g.s.yaw=0},200);
    assert.equal(r.hits.length,0,'outrun with '+key)
  }
  // The rake cuts a line through the player. A step aside avoids it, the metal stays hot and then cools.
  {
    let e=setup('hex'),r=play(e);assert.ok(r.hits.length>=1&&r.hits[0]>20,'raked '+r.hits);
    e=setup('hex');r=play(e,i=>{g.keys.KeyD=i>70&&i<130;g.s.yaw=0},225);
    assert.equal(r.hits.length,0,'stepped aside');assert.ok(g.zones.seams.length>8,'seam '+g.zones.seams.length);
    const o=g.zones.seams[g.zones.seams.length>>1];g.clearInputs();
    g.s.p.set(o.x,o.y,o.z);g.s.v.set(0,0,0);const before=g.s.hp;tick(4);assert.ok(before-g.s.hp>0&&before-g.s.hp<12,'molten metal burns');
    g.s.p.x+=5;for(let i=0;i<330;i++){e.delay=9;alone(e);tick(1)}assert.equal(g.zones.seams.length,0,'seam cools')
  }
  // The heavy gaze: a long breath in the air, one line straight at the player, then the line bursts upward.
  {
    let e=setup('sunder');const at=e.pos.clone();let fired=0,first=0,burst=0,far=0;
    for(let i=1;i<420&&!burst;i++){
      alone(e);if(!e.action)e.delay=9;g.s.hp=100;g.s.inv=0;tick(1);
      if(!fired&&e.stare?.burning)fired=i;if(!fired)far=Math.max(far,Math.hypot(e.pos.x-at.x,e.pos.z-at.z));
      const f=g.zones.faults[0];if(f?.marks.length&&!first)first=i;if(f?.marks.some(o=>o.blown))burst=i
    }
    assert.ok(fired/120>1.9,'warned for '+fired/120);assert.ok(far<.5,'stayed put '+far);
    assert.ok((burst-first)/120>.7&&(burst-first)/120<1.05,'fuse '+(burst-first)/120);
    // Standing still costs the beam and one burst. The curtain is as tall as it looks.
    e=setup('sunder');let r=play(e,()=>{},480);assert.equal(r.hits.length,2,'stood '+r.hits);assert.ok(r.hits[0]<14&&r.hits[1]>30,'stood '+r.hits);
    assert.equal(g.zones.faults.length,0,'burnt out');
    // One step to either side leaves it, even after the light has begun. Backing off walks along it.
    for(const key of ['KeyA','KeyD'])for(const from of [225,250]){e=setup('sunder');r=play(e,i=>{g.keys[key]=i>from&&i<from+45;g.s.yaw=0},480);assert.equal(r.hits.length,0,'left with '+key+' '+from+' '+r.hits)}
    e=setup('sunder');r=play(e,i=>{if(!i){g.s.p.z=4;e.pos.z=-6}g.keys.KeyS=i>225&&i<300;g.s.yaw=0},480);assert.ok(r.hits.some(n=>n>30),'backed off '+r.hits);g.clearInputs();
    e=setup('sunder');let jumped=0;r=play(e,i=>{const f=g.zones.faults[0];if(f&&!jumped&&f.marks.some(o=>o.age>.8)){g.press('Space');jumped=1}},480);
    assert.ok(jumped&&r.hits.some(n=>n>30),'a jump does not clear it '+r.hits);
    // Broken before the light, it leaves nothing behind.
    e=setup('sunder');for(let i=0;i<150;i++){alone(e);tick(1)}assert.ok(e.stare.on&&!e.stare.burning);
    e.stagger=e.stun=.9;e.attack=0;e.action='';e.delay=9;const hp=g.s.hp;for(let i=0;i<300;i++){alone(e);e.delay=9;tick(1)}
    assert.ok(!e.stare.on&&!g.zones.faults.some(f=>f.marks.length)&&g.s.hp===hp,'interrupted')
  }
  // A broken gaze goes out at once, and so does a dead one.
  for(const end of ['stagger','death']){
    const e=setup('volley');for(let i=0;i<200&&!e.stare?.burning;i++)tick(1);assert.ok(e.stare.burning);
    if(end==='stagger'){e.stagger=e.stun=.9;e.attack=0;e.action='';e.delay=9}else Object.assign(e,{dead:.00001,deathTime:0,impulse:new V(0,0,-1),groundY:0,fallDelay:.5});
    g.s.hp=100;g.s.inv=0;tick(2);assert.ok(!e.stare.burning&&!e.stare.on,end);const hp=g.s.hp;for(let i=0;i<60;i++){alone(e);tick(1)}assert.equal(g.s.hp,hp,end)
  }
  g.cleanup();g.reset();assert.equal(g.zones.seams.length+g.zones.faults.length,0);
  console.log('Seer eye, gaze, outrun, rake, seam, heavy gaze, stagger and death passed')
};
