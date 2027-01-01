const assert=require('node:assert/strict');

// One creature on one side of every open doorway, the player on the other. It has to come through,
// both ways. A guard that stays behind a lintel or at the crest of a ramp would keep the wound shut.
module.exports=function doorTest(M,{g,s,plan}){
  const {atlas,collision}=M,kinds=['h','s','w','m'],stages=plan.islands.map(o=>[...o.ids]);let n=0;
  // The clear tile of a room that lies closest to a distance from the door.
  const side=(room,d,far)=>{
    let best=null,off=Infinity;
    for(let i=0;i<plan.open.length;i++){
      if(!plan.open[i])continue;
      const x=atlas.wx(i),z=atlas.wz(i),e=Math.abs(Math.hypot(x-d.x,z-d.z)-far);
      if(e<off&&atlas.roomAt(x,z)===room&&!collision.solid(x,plan.h[i]+1,z)){off=e;best=[x,plan.h[i],z]}
    }
    return best
  };
  // Two kinds at every door, the other two on the way back.
  plan.doors.forEach((d,i)=>{for(const back of [0,1])for(const q of [0,1]){
    const [from,to]=back?[d.b,d.a]:[d.a,d.b],code=kinds[(i+back*2+q)%4],stage=stages.find(a=>a.includes(from));
    g.reset(1);plan.stages=[stage,[1],[2],[0]];g.run.enter(0);g.run.stop();assert(!d.shut,'The door between '+from+' and '+to+' is shut');
    const player=side(to,d,14),start=side(from,d,13);
    for(const e of g.enemies)e.dead=1;
    const e=g.spawn(code,{x:start[0],y:start[1],z:start[2]});let through=false;
    for(let t=0;t<26*60&&!through;t++){
      s.p.set(...player);s.v.set(0,0,0);s.hp=s.full;s.inv=9;e.delay=9;g.advance(1/60);
      // The Weaver fights from thirteen metres. Where it sees the player from there it has arrived.
      through=!e.arrival&&(atlas.roomAt(e.pos.x,e.pos.z)===to||e.center.distanceTo(s.p)<7||e.weaver&&e.clear&&e.center.distanceTo(s.p)<14)
    }
    assert(through,e.kind+' never got from room '+from+' to '+to+', stopped at '+e.pos.toArray().map(v=>v.toFixed(1)));n++
  }});
  g.reset(1);
  console.log('Doorways passed: '+n+' crossings, four kinds of creature, both ways')
};
