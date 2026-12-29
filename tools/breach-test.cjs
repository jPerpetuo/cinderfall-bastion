// The wound the horde comes out of: how long it takes, where the body ends up, when it can be hit
// and what is left when it dies halfway or when a wall stands behind it.
const assert=require('node:assert/strict');
module.exports=async function checkBreach(M,g){
  const T=M.three,V=T.Vector3,dt=1/120,{GATE,emerge}=M.breach,tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  // The walk starts in the dark, never turns back and ends on the spot.
  for(const [kind,k] of Object.entries(GATE)){
    let was=-1e9;for(let i=0;i<=400;i++){const z=emerge(k,k.walk[1]*i/400,k.gap);assert.ok(z>=was-1e-6&&Number.isFinite(z),kind+' turns back');was=z}
    assert.ok(emerge(k,k.walk[0]*.6,k.gap)<-1.4,kind+' starts inside');assert.ok(Math.abs(was-k.gap)<.03,kind+' ends at '+was);
    assert.ok(k.walk[1]>1.7&&k.walk[1]<4,kind+' takes '+k.walk[1])
  }
  const seen=new Set(),ready=()=>{g.s.hp=100;g.s.inv=1;g.s.p.y=0};
  // Every kind, as the waves send them.
  for(const stage of [0,1,2,3,4]){
    g.reset();g.s.stage=stage;g.reset(true);
    let known=new Set();
    for(let i=0;i<3600&&seen.size<5;i++){
      ready();tick(1);
      for(const e of g.enemies)if(!known.has(e)){
        known.add(e);if(seen.has(e.kind))continue;seen.add(e.kind);
        const at=e.home.clone(),k=GATE[e.kind];let steps=1,bare=0,shown=0;
        assert.ok(e.veiled&&e.arrival>1.5,e.kind+' arrives');
        const life=e.hp;
        while(e.arrival>0&&steps<900){
          for(const o of g.enemies)if(o!==e)o.delay=9;
          ready();tick(1);steps++;
          if(!shown&&e.rig.root.visible)shown=steps;
          if(!bare&&!e.veiled)bare=steps;
          if(e.arrival>0){assert.equal(e.attack,0);assert.ok(!shown||e.center.distanceTo(e.pos)<4&&Number.isFinite(e.weak.x+e.head.y))}
        }
        const time=steps/120;
        assert.ok(Math.abs(time-k.walk[1])<.05,e.kind+' free after '+time);
        assert.ok(shown>.4*120&&bare>shown&&bare<steps,e.kind+' '+[shown,bare,steps]);
        assert.ok(Math.hypot(e.pos.x-at.x,e.pos.z-at.z)<.12,e.kind+' stands where it should');
        assert.ok(!M.collision.solid(at.x,.6,at.z,g.s.lock),e.kind+' free of walls');assert.equal(e.hp,life)
      }
      if(g.enemies.length&&i%240===239)for(const e of g.enemies)if(!e.dead&&!e.arrival){e.dead=1;e.deathTime=9;g.s.cleared++}
    }
  }
  assert.equal(seen.size,5,[...seen].join());
  // Shot while still in the dark it takes nothing. Killed on the way out it falls and lets go.
  g.reset();let e,shots=0;for(let i=0;i<200&&!e;i++){ready();tick(1);e=g.enemies[0]}
  const gun=()=>{g.s.p.set(e.home.x+e.gate.way.x*6,0,e.home.z+e.gate.way.z*6);g.s.v.set(0,0,0);g.s.ammo=18;
    const d=e.weak.clone().sub(g.s.p);d.y-=1.64;g.mouse(g.s.yaw-Math.atan2(-d.x,-d.z),g.s.pitch-Math.asin(d.y/d.length())+g.s.kick)};
  while(e.veiled){ready();gun();g.trigger(e.rig.root.visible&&e.arrival>1.42);const was=g.s.ammo;tick(1);if(g.s.ammo<was)shots++;assert.equal(e.hp,e.max,'hit through the wound')}
  assert.ok(shots,'shot into the dark');
  let spent=0,left=0;while(!e.dead&&spent++<600){left=e.arrival;ready();gun();if(e.hp>40)e.hp=40;g.trigger(true);tick(1)}
  g.trigger(false);assert.ok(e.dead&&left>.1,'killed on the way out after '+spent);
  tick(2);assert.equal(e.arrival,0);assert.ok(!e.veiled);
  for(let i=0;i<150;i++){ready();tick(1)}
  assert.ok(e.rig.root.visible&&Number.isFinite(e.pos.x+e.pos.y));
  g.cleanup();g.reset();
  console.log('Wound timing, walk, first hit, death on the way out and all five bodies passed')
};
