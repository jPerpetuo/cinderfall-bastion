// The two ways on once the Warden is down: out through the west wall, which ends the run, or on through the wound,
// where everything gets a little harder. And what a heavy thing does to a creature it is thrown at.
const assert=require('node:assert/strict');
module.exports=async function checkLeave(M,w){
  const {g,s,plan,result}=w,run=g.run,r=run.r,C=M.collision,step=n=>{for(let i=0;i<n;i++){s.hp=s.full;s.inv=1;g.advance(1/60)}},shut=()=>C.solid(-31,1,0);
  const fell=()=>{
    g.reset(2);plan.deal(Math.random);result.length=0;run.enter(3);assert(shut(),'open before the fight');for(let i=0;i<900&&!(r.boss&&!r.boss.veiled&&!r.boss.arrival);i++)step(1);
    const b=r.boss;assert(b&&shut());b.iron=0;b.hp=1;g.hitFor(b,900,b.center.clone(),false,new w.V(0,0,1),true);step(60);assert(b.dead&&shut(),'it opens at once');
    step(420);assert(!shut(),'it never opened')
  };
  fell();const points=s.score;s.p.set(-26,.02,0);s.yaw=Math.PI/2;
  for(let i=0;i<400&&!result.length;i++){g.keys.KeyW=true;s.inv=1;g.advance(1/60)}
  g.keys.KeyW=false;assert.deepEqual(result,[true]);assert(s.score>points&&s.p.x<-30);step(30);assert.equal(result.length,1,'it ended twice');result.length=0;
  // The other way. Everything rises, and nothing by much.
  fell();assert.equal(run.fury,1);assert.equal(run.rest,1);for(let i=0;i<300&&r.phase!=='pick';i++)step(1);run.take(r.offer[0]);step(200);assert.equal(r.phase,'open');
  s.p.set(r.spot.x,r.spot.y,r.spot.z+2.2);s.yaw=0;for(let i=0;i<1500&&r.map<2;i++){g.keys.KeyW=true;s.inv=1;run.show(1/60);g.advance(1/60)}
  g.keys.KeyW=false;assert.equal(r.map,2);assert(shut(),'the gate stayed open');assert.equal(result.length,0);
  assert(run.fury>1&&run.fury<1.2&&run.rest<1&&run.rest>.85,'too much at once');r.map=20;assert(run.fury<1.5&&run.rest>.6,'no end to it');
  // Something heavy at speed hurts and staggers once per flight, never the player.
  const e=g.arena('m'),at=(x,z)=>({p:new w.V(x,1.2,z),v:new w.V(0,0,-12),mass:30,r:.6,flat:.6,kind:'table',hot:1}),o=at(e.pos.x,e.pos.z),hp=e.hp;e.delay=9;
  w.air.push(o);s.inv=0;step(1);const lost=hp-e.hp;assert(lost>5&&lost<=75*1.01,'a table did '+lost);step(5);assert.equal(hp-e.hp,lost,'it hit twice');
  w.air.length=0;const mine=at(s.p.x,s.p.z);w.air.push(mine);s.armor=0;s.inv=0;s.hp=50;s.regen=9;g.advance(1/60);assert(s.hp>=50,'it hurt the player');w.air.length=0;g.reset(1);
  console.log('The way out, the way on and heavy things in flight passed')
};
