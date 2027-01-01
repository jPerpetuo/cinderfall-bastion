// Carriers and the small gains they leave: a fixed number, a ceiling on each, and nothing kept between runs.
const assert=require('node:assert/strict');
module.exports=async function checkCarriers(M,g){
  const V=M.three.Vector3,{BITS,HUE}=M.gains,s=g.s,kit=g.kit,dt=1/120,tick=n=>{for(let i=0;i<n;i++)g.advance(dt)};
  const near=(a,b,d=1e-6)=>assert.ok(Math.abs(a-b)<=d,a+' versus '+b);
  const fresh=()=>{g.arena('m');while(g.enemies.length){const e=g.enemies.pop();e.rig.root.removeFromParent()}s.p.set(0,0,8);s.v.set(0,0,0);s.yaw=s.pitch=0;s.inv=99;kit.clear()};
  fresh();
  for(const b of BITS){assert.ok(HUE[b.id],b.id);assert.ok(Number.isInteger(b.most/b.step),b.id+' reaches its ceiling evenly')}
  // Different ones each time, and none that is already full.
  for(let i=0;i<200;i++){const d=kit.draw(Math.random,2);assert.equal(new Set(d).size,2)}
  const base={full:s.full,pouch:s.pouch};
  for(const b of BITS){for(let i=0;i<40;i++)kit.feed(b.id);near(kit.sum(b.id),b.most)}
  assert.deepEqual(kit.draw(Math.random,2),[]);assert.equal(kit.tally().length,BITS.length);
  assert.equal(s.full,base.full+100);assert.equal(s.pouch,base.pouch+16);near(s.pace,1.2);near(s.haste,1.32);near(s.tough,.52);near(s.heal,2.2);
  kit.clear();near(s.pace,1);near(s.tough,1);assert.equal(s.pouch,24);assert.equal(kit.tally().length,0);

  // A body carries it to where it falls. It lies on the floor until someone comes for it.
  for(const code of ['m','h','w']){
    fresh();const full=s.full,e=g.spawn(code,new V(0,0,-4),1);const was=e.max;assert.ok(g.burden(e,'life'));near(e.max,was*1.25,.01);e.delay=99;for(let i=0;i<900&&(e.veiled||e.arrival>0||!e.sac);i++)tick(1);
    assert.ok(e.sac&&e.sac.mesh.parent===e.rig.chest,code+' wears it');
    g.hitFor(e,1e6,e.center.clone(),false,new V(0,0,-1),true);assert.ok(e.dead&&!e.bit);
    const lies=g.supplies.filter(a=>a.type==='bit');assert.equal(lies.length,1);tick(260);
    const o=lies[0].mesh.position;assert.ok(g.supplies.includes(lies[0])&&o.y>.2&&o.y<.8,'on the floor '+o.y);
    s.p.set(o.x,0,o.z+2.4);tick(150);assert.ok(!g.supplies.includes(lies[0]),'taken');assert.equal(s.full,full+10);assert.equal(s.morsel.id,'life');tick(330);assert.equal(s.morsel,null)
  }
  // The eye has nowhere to wear one.
  fresh();assert.equal(g.burden(g.spawn('s',new V(0,0,-6),1),'life'),false);

  // What they do is felt in the hands: faster feet, a faster trigger, lighter wounds.
  const pace=()=>{s.p.set(0,0,8);s.v.set(0,0,0);g.press('KeyW');tick(70);const v=Math.hypot(s.v.x,s.v.z);g.clearInputs();return v};
  fresh();const slow=pace();for(let i=0;i<8;i++)kit.feed('pace');near(pace()/slow,1.2,.02);
  fresh();kit.clear();
  console.log('Carriers passed: three bodies, '+BITS.length+' small gains, their ceilings and a clean start')
};
