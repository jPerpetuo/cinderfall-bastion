const assert=require('node:assert/strict');

module.exports=function groundTest(M,m,g,plan){
  const T=M.three,V=T.Vector3,scene=new T.Scene();
  const {footprint,groundHeight,pickupLift,cellLift}=M.ground;
  const near=(a,b)=>assert(Math.abs(a-b)<.00001,a+' expected '+b);
  let hits=0;
  const zones=M.tactics.groundEffects(scene,m,n=>{hits+=n},{burst(){},plume(){}},{play(){}});
  const s={t:1,p:new V()};
  // Test the rendered triangles as well as the gameplay query. A single
  // tilted quad can pass a centre-height check but still cut through a seam.
  function checkMesh(mesh,lift,patch){
    const geo=mesh.geometry,p=geo.attributes.position,uv=geo.attributes.uv;
    const origin=mesh.position;
    assert(geo.drawRange.count>=6&&geo.drawRange.count<=geo.index.count);
    for(let k=0;k<geo.drawRange.count;k+=3){
      let x=0,y=0,z=0;
      for(let j=k;j<k+3;j++){
        const i=geo.index.getX(j);
        const px=origin.x+p.getX(i),pz=origin.z+p.getZ(i);
        if(patch){
          near(uv.getX(i),.5+(px-patch.x)/(2*patch.r));
          near(uv.getY(i),.5-(pz-patch.z)/(2*patch.r))
        }
        x+=px/3;y+=(origin.y+p.getY(i))/3;z+=pz/3
      }
      near(y,M.collision.floor(x,z,y)+lift)
    }
  }
  function cast(center,player,hit){
    zones.clear();hits=0;s.p.copy(player);
    const patch=zones.add({},center,3.65,.5,3.25);
    const mesh=scene.getObjectByName('Attack / ground');
    checkMesh(mesh,.04,patch);
    zones.tick(s,.25);assert.equal(s.danger>0,hit);assert.equal(hits,0);
    zones.tick(s,.26);assert.equal(hits,hit?13:0);
    zones.tick(s,.47);assert.equal(hits,hit?26:0);
    zones.tick(s,3);const total=hits;
    // A spent zone stays only as cold cracks. It must not hurt, then it goes away.
    zones.tick(s,.4);assert.equal(s.danger,0);assert.equal(hits,total);assert(mesh.parent);
    zones.tick(s,3);assert(!mesh.parent);assert.equal(hits,total);
    return patch
  }
  const supply=M.equipment.fieldKits(scene,m),cells=scene.getObjectByName('Ammunition / flux cells');
  const pool=scene.getObjectByName('Ammunition / floor');
  // The four ramps of the yard, and the first ones of the rooms.
  g.yard();const ramps=[];
  for(const sx of [-1,1])for(const sz of [-1,1])ramps.push({grade:.42,long:10,at:u=>new V(sx*25,.42*Math.min(10,Math.max(0,u)),sz*(30-u))});
  for(const [x0,x1,z0,z1,,,,r] of plan.boxes)if(r&&ramps.length<14){
    const {across,from,base}=r,grade=Math.abs(r.slope),long=(r.hi-r.lo)/grade,way=Math.sign(r.slope),mid=across?(z0+z1)/2:(x0+x1)/2;
    ramps.push({grade,long,at:u=>new V(across?from+way*u:mid,base+grade*Math.min(long,Math.max(0,u)),across?mid:from+way*u)})
  }
  assert(ramps.length>=10,'ramps '+ramps.length);
  for(const {grade,long,at} of ramps){
    const toe=cast(at(-.3),at(2.95),true);
    assert(toe.tiles.length>=2);
    near(toe.height(at(1).x,at(1).z)-at(0).y,grade);
    cast(at(2),at(5),true);
    cast(at(5),at(2),true);
    if(long>8){cast(at(8),at(11),true);cast(at(11),at(8),true)}
    cast(at(2),at(5).add(new V(0,1.5,0)),false);
    const p=at(.25),h=p.y,lift=pickupLift('ammo',p.x,p.z);
    near(groundHeight(p.x,p.z,h),h);
    for(const d of [1,7,14,25,32,40]){
      const radius=.307*1.019*Math.min(2.1,Math.max(1,.94+.038*d));
      assert(cellLift(lift,d)-.071>radius*Math.hypot(1,grade)+.025)
    }
    p.y+=lift;
    const a=supply('ammo',p),b=supply('shield',at(long-.2));
    assert.equal(cells.count,1);assert(pool.visible);
    checkMesh(pool,.037);
    const count=pool.geometry.drawRange.count;
    assert(count>=24);
    a.userData.grounded=false;supply.sync();
    assert(pool.geometry.drawRange.count<count);
    scene.remove(b);assert(!pool.visible);
    a.userData.grounded=true;supply.sync();assert(pool.visible);
    scene.remove(a);assert(!pool.visible);assert.equal(cells.count,0)
  }
  // A blow on the gallery spares the lane beside it, and the other way round.
  const upper=new V(23,4.2,10),lower=new V(19.6,0,10);
  cast(upper,lower,false);cast(lower,upper,false);
  cast(lower,new V(19.6,0,8),true);
  cast(new V(21.7,2.1,25),new V(20.5,0,25),false);
  cast(new V(10,2.45,10),new V(12.45,0,10),false);
  assert(Number.isNaN(footprint(19.6,10,0,3.65).height(23,10)));
  assert.equal(footprint(0,0,0,3.65).tiles.length,1);
  zones.add({stagger:true},upper,3.65,.5,3.25);
  zones.tick(s,.04);assert(!scene.getObjectByName('Attack / ground'));

  // The Reaper's thorns stand on the deck, cut whoever touches them, spare the gaps
  // and the middle, and leave nothing behind.
  for(const [center,r] of [[new V(0,0,8),3.78],[new V(25,4.2,18),3.78],[new V(12,0,2),3.78]]){
    zones.clear();hits=0;s.p.set(0,0,-30);
    const patch=zones.add({},center,r,.3,0,'spikes');
    zones.tick(s,.2);assert.equal(zones.ground.thickets.length,0);
    // One long step may carry a zone past its whole life. The deck still has to break.
    zones.tick(s,.2);zones.tick(s,.5);
    assert.equal(zones.ground.live.length,1);assert(scene.getObjectByName('Attack / plates'));
    const sharp=zones.ground.thickets[0].list.filter(k=>k.cuts);
    assert(sharp.length>=6,'too few thorns: '+sharp.length);
    for(const k of sharp){
      near(k.y,patch.height(k.x,k.z));assert(!M.collision.solid(k.x,k.y+.2,k.z));
      const d=Math.hypot(k.x-center.x,k.z-center.z);assert(d>.9&&d<r)
    }
    assert.equal(hits,0);
    s.p.copy(center);zones.tick(s,.02);assert.equal(hits,0);
    const k=sharp[0];s.p.set(k.x,k.y,k.z);
    zones.tick(s,.02);assert.equal(hits,9);assert(s.danger>.8);
    zones.tick(s,.1);assert.equal(hits,9);zones.tick(s,.6);assert.equal(hits,18);
    s.p.y+=2.2;zones.tick(s,.7);assert.equal(hits,18);s.p.y-=2.2;
    zones.tick(s,3);const total=hits;zones.tick(s,.9);assert.equal(hits,total);
    zones.tick(s,1.5);zones.tick(s,.1);
    assert.equal(zones.ground.thickets.length,0);assert.equal(zones.ground.live.length,0);
    assert(!scene.getObjectByName('Attack / plates'));assert(!scene.getObjectByName('Attack / ground'))
  }

  // Exercise the real magnet across the gallery crest.
  // Nothing lies about in the room one arrives in, so borrow the box of the next one.
  g.yard([...plan.islands[0].ids]);const a=g.supplies.find(it=>it.type==='ammo');
  a.h=groundHeight(25,22,4);a.lift=pickupLift('ammo',25,22);
  a.home.set(25,a.h+a.lift,22);a.mesh.position.copy(a.home);
  g.s.p.set(25,4.2,18);g.s.ammo=10;
  let pulled=false;
  for(let i=0;i<60&&g.supplies.includes(a);i++){
    g.advance(1/60);
    const p=a.mesh.position;
    if(a.magnet>0)pulled=true;
    assert(p.y>groundHeight(p.x,p.z,p.y)+.34*a.mesh.scale.x)
  }
  assert(pulled&&!g.supplies.includes(a));assert.equal(g.s.ammo,18);
  g.cleanup();
  console.log('Ground effects passed on '+ramps.length+' ramps, ledges, jumping, broken deck, thorns, pickup lights and magnetic pickup')
};
