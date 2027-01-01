// A plain player for the tests, in Node and in the browser alike: follows the mark, turns to whoever is
// in sight, keeps moving, dashes away from blows, tears the heart, takes an organ and walks through.
// `god` gives the health back instead of ending the run, and counts how often.
function makeRobot({game:g,plan,B,V}){
  const s=g.s,run=g.run.r,{route,sight}=B.tactics,to=new V(),step=new V(),last=new V();
  const o={god:true,falls:0,damage:0,time:0,still:0,stuck:[],over:0,bodies:0,reset(){Object.assign(o,{falls:0,damage:0,time:0,still:0,over:0,bodies:0});o.stuck.length=0;last.copy(s.p)}};
  let pick=null,spare=false;
  function drive(dt){
    let best=null,near=1e9;for(const e of g.enemies){if(e.dead||e.veiled)continue;const d=e.center.distanceTo(s.p);if(d<near&&d<34&&sight({x:s.p.x,y:s.p.y,z:s.p.z},e.center,null,1.6,0)){near=d;best=e}}
    let aim=best&&best.center,gx=0,gz=0;const M=run.spot,{phase}=run,ahead=d=>({x:M.x+Math.sin(M.yaw)*d,y:M.y,z:M.z+Math.cos(M.yaw)*d});
    // The heart has to be looked at before it can be taken hold of.
    if(phase==='heart'&&(!best||near>7)&&run.out>.8&&M&&Math.hypot(M.x-s.p.x,M.z-s.p.z)<20){const h=ahead(1.05),q=ahead(1.4);if(sight(s.p,{x:q.x,y:M.y+2.3,z:q.z},null,1.6,0))aim={x:h.x,y:M.y+2.35,z:h.z}}
    if(phase!=='pick')pick=null;else pick??=Math.random()*3|0;
    const organ=phase==='pick'&&run.offer&&(run.offer[pick]||run.offer[0]);
    const goal=organ?{x:organ.x,y:organ.y,z:organ.z}:!s.mark?null:s.mark.door?{x:s.mark.x,y:s.mark.y-2.2,z:s.mark.z}:ahead(phase==='open'?.2:phase==='heart'?2.7:5);
    const far=goal?Math.hypot(goal.x-s.p.x,goal.z-s.p.z):1e9;
    if(goal&&!(best&&near<13)){
      route({x:s.p.x,y:s.p.y,z:s.p.z},to.set(goal.x,goal.y,goal.z),step);gx=step.x-s.p.x;gz=step.z-s.p.z;
      if(far<1.2&&phase!=='open'&&phase!=='pick')gx=gz=0;
      if(organ&&far<2.6){gx=gz=0;aim={x:organ.x,y:organ.y+1.46,z:organ.z};if(run.look)g.run.use()}
      if(phase==='heart'&&s.prompt)g.run.use();
      if(phase==='open'&&s.mark&&!s.mark.door&&far<4){gx=goal.x-s.p.x;gz=goal.z-s.p.z}
    }
    if(best&&near<13){
      const x=best.pos.x-s.p.x,z=best.pos.z-s.p.z,l=Math.hypot(x,z)||1,k=near<6?-1:near>9?.7:0,q=Math.sin(s.t*.6)>0?1:-1;gx=x/l*k+z/l*q;gz=z/l*k-x/l*q;
      if(!plan.open[B.atlas.cell(s.p.x+gx*1.6,s.p.z+gz*1.6)]){gx=-gx;gz=-gz}
      if(best.attack>.42&&best.attack<.56&&near<5.5&&s.dashes>=1&&Math.random()<dt*14){g.press('ShiftLeft');g.keys.ShiftLeft=false}
    }
    const l=Math.hypot(gx,gz),turn=yaw=>Math.atan2(Math.sin(yaw-s.yaw),Math.cos(yaw-s.yaw));
    if(aim){
      const x=aim.x-s.p.x,y=aim.y-(s.p.y+1.64),z=aim.z-s.p.z,d=turn(Math.atan2(-x,-z)),k=Math.min(1,dt*9);
      s.yaw+=d*k;s.pitch+=(Math.atan2(y,Math.hypot(x,z))-s.pitch)*k;
      // Out of shells and out of charge he lets go of the trigger, or the cell never fills.
      if(!s.ammo&&s.charge<6)spare=true;else if(s.ammo||s.charge>45)spare=false;g.trigger(!spare&&Math.abs(d)<.12&&!(phase==='pick'&&!best));
      if(near<9&&s.ammo&&s.weapon)g.press('Digit1');else if(near>13&&!s.weapon&&s.charge>30)g.press('Digit2')
    }else{g.trigger(false);if(l>.1)s.yaw+=turn(Math.atan2(-gx,-gz))*Math.min(1,dt*6);s.pitch*=.9}
    const c=Math.cos(s.yaw),n=Math.sin(s.yaw);g.steer(l>.1?{x:(gx*c-gz*n)/l,y:(gx*n+gz*c)/l,pace:1}:{x:0,y:0,pace:0});
    if(last.distanceTo(s.p)<1.2*dt&&l>.1&&!s.finish)o.still+=dt;else o.still=0;last.copy(s.p);
    if(o.still>1){o.stuck.push([s.p.x.toFixed(1),s.p.y.toFixed(1),s.p.z.toFixed(1),phase].join(' '));g.press('Space');g.keys.Space=false;o.still=.4}
  }
  // Plays `seconds`. `draw` replaces the plain step where there is a picture to make.
  o.play=(seconds,draw=null)=>{
    for(let i=0,n=Math.round(seconds*60);i<n&&s.alive;i++){
      drive(1/60);const was=s.hp+s.armor;if(o.god&&s.hp<s.full*.8){s.hp=s.full;o.falls++}
      if(draw)draw();else g.advance(1/60);o.time+=1/60;o.damage+=Math.max(0,was-s.hp-s.armor);
      if(!Number.isFinite(s.p.x+s.p.y+s.p.z))throw Error('The player left the numbers');
      if(i%6===0){const c=g.run.count();o.over=Math.max(o.over,c.load-g.run.cap());o.bodies=Math.max(o.bodies,c.bodies)}
      for(const e of g.enemies)if(!e.dead&&!e.arrival&&!(e.pos.y>-1&&e.pos.y<plan.rooms.get(B.atlas.roomAt(e.pos.x,e.pos.z)).y+12))throw Error(e.kind+' left the map at '+e.pos.toArray())
    }
    return {phase:run.phase,map:run.map,closed:run.closed,total:run.total,kills:s.kills,time:+o.time.toFixed(0)}
  };
  return o
}
module.exports={makeRobot};
