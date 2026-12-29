// Exercise the actual linked offline modules, not a second implementation.
const assert=require('node:assert/strict');
module.exports=async function checkReaper(M,g,snd){
  const ref=await import('../animation/player.mjs');
  const {reaper,createPlayer,flatDeath,hitsArc,width}=M.reaper;
  const T=M.three,V=T.Vector3,up=new V(0,1,0);
  const set=ref.decode(reaper),dt=1/120;
  const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' versus '+b);
  const joints=reaper.bones.map(()=>new T.Bone());
  const play=createPlayer(joints);
  for(const [name,clip] of Object.entries(set.clips)){
    const state={action:clip.loop?'':name,attack:.63,wind:1,time:.63,stunTime:.63,dead:+(name==='death'),deathTime:.63};
    const frame=name==='run'?ref.frameOfStride(clip,1.28):ref.frameOfAction(set,clip,.63);
    const expected=ref.sample(set,clip,frame);
    const light=play(.15,state,1.28/set.clips.run.distance,name==='run');
    near(light,expected.glow);
    for(let i=0;i<joints.length;i++)
      near(Math.abs(joints[i].quaternion.dot(new T.Quaternion().fromArray(expected.q,4*i))),1);
    near(joints[0].position.distanceTo(new V(...expected.hips)),0);
  }
  for(const variant of [0,1,2]){
    const actor=M.battle.createDemon('reaper',variant);
    for(const [level,distance] of [2,10,35].entries()){
      actor.update(dt,{time:1,distance});
      actor.root.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        assert.equal(o.skeleton.bones.length,34);
        assert.deepEqual(o.skeleton.bones.map(b=>b.name),set.names);
        const {skinIndex,skinWeight}=o.geometry.attributes;
        const packed=set.skins[o.castShadow?level:3];
        assert.equal(skinIndex.count*8,packed.length);
        for(let i=0;i<skinIndex.count*4;i++){
          const j=8*(i>>2)+(i%4);
          assert.equal(skinIndex.array[i],packed[j]);
          near(skinWeight.array[i],packed[j+4]/255)
        }
      })
    }
    const hips=actor.root.getObjectByName('hips'),p=hips.position.clone();
    actor.update(dt,{action:'leap',attack:.42,wind:.9/.55});
    assert.ok(hips.position.distanceTo(p)<.08,'transition into leap');
    p.copy(hips.position);
    actor.update(dt,{action:'stagger',stagger:1,stunTime:0});
    assert.ok(hips.position.distanceTo(p)<.08,'interrupted blend');
    actor.dispose()
  }
  const origin=new V();
  assert.ok(flatDeath(origin,0,0,()=>0));
  assert.ok(!flatDeath(origin,0,-1,()=>0));
  assert.ok(!flatDeath(origin,0,0,x=>x*.22));
  assert.ok(!flatDeath(origin,0,0,(x,z)=>z>1?-2:0));
  for(const flat of [true,false]){
    const actor=M.battle.createDemon('reaper',0);
    actor.update(dt,{time:1});
    if(!flat)actor.root.position.y=1.1;
    for(let i=1;i<=360;i++){
      actor.update(dt,{dead:i/380,deathTime:i*dt,flatDeath:flat,groundY:0});
      actor.root.updateMatrixWorld(true);
      actor.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name))
    }
    actor.dispose()
  }
  // The same distance yields the same running pose even at different clocks.
  const pair=[0,1].map(()=>M.battle.createDemon('reaper',0));
  pair[0].update(dt,{time:.2,speed:1,strideDistance:1.3});
  pair[1].update(dt,{time:3.8,speed:1,strideDistance:1.3});
  const paw=actor=>actor.root.getObjectByName('paw1');
  near(paw(pair[0]).quaternion.angleTo(paw(pair[1]).quaternion),0);
  for(const actor of pair)actor.dispose();
  const flat=M.battle.createDemon('reaper',0),slope=M.battle.createDemon('reaper',0);
  flat.update(dt,{time:1,distance:6});
  slope.update(dt,{time:1,distance:6,floor:x=>.24*x,targetYaw:1.2,targetY:1});
  assert.ok(paw(slope).quaternion.angleTo(paw(flat).quaternion)>.03);
  const neck=actor=>actor.root.getObjectByName('neck').quaternion;
  assert.ok(neck(slope).angleTo(neck(flat))>.01);
  const torso=flat.torso.clone();
  flat.wound(new V(.33,1.68,.27),52,false);
  flat.update(dt,{time:1,distance:6});
  assert.ok(flat.torso.distanceTo(torso)>.001);
  flat.dispose();slope.dispose();
  const tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  function setup(ranged){
    g.reset();for(let i=0;i<900&&!(g.enemies[0]&&!g.enemies[0].arrival);i++)tick(1);tick(6);
    const e=g.enemies[0];assert.equal(e.kind,'reaper');
    g.s.p.set(0,0,15);g.s.inv=0;
    e.pos.set(0,0,4.5);e.rig.root.rotation.y=0;
    e.ranged=ranged;e.delay=0;e.nav=0;
    tick(1);return e
  }
  for(const [index,name,dodge] of [[1,'cutRise','step'],[3,'cutBack','jump'],[5,'cutDiagonal','dash'],[5,'cutDiagonal','tip']]){
    for(const evade of [false,true]){
      const e=setup(index);
      assert.equal(e.action,name);
      tick(76);assert.equal(g.bolts.length,0);
      tick(1);assert.equal(g.bolts.length,1);
      const b=g.bolts[0],arc=set.clips[name].arc;
      near(b.v.length(),14);near(b.mesh.position.distanceTo(e.pos.clone().add(new V(...arc.from))),0);
      near(b.mesh.scale.x,.45*arc.length/2);
      tick(13);near(b.mesh.scale.x,arc.length/2);
      assert.equal(g.bolts.length,1);
      if(evade){
        if(dodge==='tip'||dodge==='step'){
          g.press(dodge==='step'?'KeyA':'KeyD');tick(11);g.clearInputs()
        }
        if(dodge==='jump'||dodge==='tip')g.press('Space');
        if(dodge==='dash'){g.press('KeyD');g.press('ShiftLeft')}
      }
      tick(66);
      assert.equal(g.s.armor===50,evade,name+' '+dodge+' evade='+evade);
      if(dodge==='dash'&&evade)assert.equal(g.s.dash,0);
      if(dodge==='tip'&&evade){
        // The low end clears the feet. At the same height the high end hits.
        const test={mesh:{position:new V(0,1.35,0),scale:{x:width(arc,.2)}},axis:arc.axis,forward:new V(0,0,1)};
        assert.equal(hitsArc(test,new V(.86,1.35,-.24),.11),false);
        assert.equal(hitsArc(test,new V(-.86,1.35,-.24),.11),true)
      }
    }
    console.log(name,dodge,'standing hit and dodge passed')
  }
  const leap=setup(2);
  assert.equal(leap.action,'leap');
  tick(114);
  const plant=leap.pos.clone();
  g.s.p.copy(plant).add(new V(0,0,1.35));
  tick(68);near(leap.pos.distanceTo(plant),0);
  const events=[],voice=snd.creature;
  snd.creature=(kind,cue,p,action)=>{
    if(cue==='step'&&action==='charge')events.push(g.enemies[0].attack*g.enemies[0].wind);
    voice(kind,cue,p,action)
  };
  const charge=setup(0);
  assert.equal(charge.action,'charge');
  g.s.p.x=5;tick(155);snd.creature=voice;
  assert.equal(events.length,4);
  events.forEach((t,i)=>near(t,set.clips.charge.marks.steps[i],dt));
  const blocked=setup(0);
  tick(145);
  assert.ok(blocked.didStrike,'early charge contact');
  const stopped=blocked.pos.clone();tick(10);near(blocked.pos.distanceTo(stopped),0);
  const e=setup(7);
  assert.equal(e.action,'volley');
  let shots=0;
  for(let j=2;j<=145;j++){
    tick(1);
    if(g.bolts.length>shots){
      assert.equal(g.bolts.length,shots+1);
      near(j*dt,set.clips.volley.marks.shots[shots],dt);
      const point=e.rig.muzzle.clone().applyAxisAngle(up,e.rig.root.rotation.y).add(e.pos);
      near(g.bolts[shots].mesh.position.distanceTo(point),0);shots++
    }
  }
  assert.equal(shots,2);
  // One salvo is six splinters and hurts once. Whoever steps aside finds them in the wall behind.
  for(const evade of [false,true]){
    const e=setup(7);assert.equal(e.action,'volley');g.s.hp=100;g.s.armor=0;
    let salvo=null;const lost=[];
    for(let j=0;j<360;j++){
      const was=g.s.hp;g.s.regen=9;if(salvo&&!g.bolts.includes(salvo)||g.bolts.length>1)for(let i=g.bolts.length;i--;)if(g.bolts[i]!==salvo)g.bolts.splice(i,1);
      if(!e.action)e.delay=9;tick(1);
      if(!salvo&&g.bolts.length){salvo=g.bolts[0];assert.equal(salvo.quills.length,6);if(evade){g.s.p.x+=3.2;g.s.v.set(0,0,0)}}
      if(g.s.hp<was)lost.push(was-g.s.hp)
    }
    if(evade)assert.deepEqual(lost,[]);else assert.ok(lost.length===1&&(lost[0]===21||lost[0]===10),'salvo '+lost);
    assert.ok(!g.bolts.includes(salvo),'salvo ends')
  }
  const victim=setup(1),sounds=[],playSound=snd.play;
  victim.hp=1;
  snd.play=(id,point)=>{
    if(id==='knees'||id==='thud')sounds.push([id,victim.deathTime]);
    playSound(id,point)
  };
  const d=victim.weak.clone().sub(new V(0,1.62,15));
  g.mouse(g.s.yaw-Math.atan2(-d.x,-d.z),g.s.pitch-Math.asin(d.y/d.length()));
  g.trigger(true);tick(1);g.trigger(false);
  assert.ok(victim.dead&&victim.flatDeath);
  tick(155);snd.play=playSound;
  assert.deepEqual(sounds.map(s=>s[0]),['knees','thud']);
  near(sounds[0][1],.6,dt);near(sounds[1][1],1.12,dt);
  g.cleanup();
  console.log('Reaper reference samples, weights, blends, death modes and bone salvos passed')
};
