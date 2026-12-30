import * as T from 'three';
import {device} from 'device';
import {makeBreakage} from 'breakage';
import {makeTether} from 'tether';
import {trace,vertical} from 'collision';
import {groundHeight,pickupLift,cellLift} from 'ground';
import {makeBeast} from 'beasts';
import {reaper,cast,bow,width,hitsArc,flatDeath} from 'reaper';
import {makeFiend} from 'fiends';
import {BURN} from 'seer';
import {makeImpact} from 'impact';
import {GATE,TEAR,emerge} from 'breach';
import {floor,move,solid,stations,underpass,aperture,clearance} from 'terrain';
import {route,sight,groundEffects} from 'tactics';
const V=T.Vector3,UP=new V(0,1,0),R=Math.random,{min,max,abs,sin,cos,hypot,PI}=Math;
const waves=['mh','shw','wmh','shwm','twh'],kinds={m:'reaper',s:'seer',h:'hound',w:'weaver',t:'titan'};
const intervals=[[4.8],[3.8,4.4],[3.6,4.1],[3.2,3.4,4.3],[5.3,6.2]];
// Circles that cover the drawn body: distance ahead of the feet, then radius. Measured on the
// skin in motion. The narrowest passage between machines is 3.06 m, so none is wider than 1.5.
const ROOM={reaper:[[0,.98],[.5,.74]],hound:[[.72,.56],[-.55,.56]],weaver:[[0,1.38]],seer:[[0,.98]],titan:[[0,1.5],[.55,1.22]]},shove={};
// The long arm of these two swings well outside those circles, so the hand is followed as well.
// The Warden carries the gun in it, and the barrel goes on past the fingers when he strikes.
const REACH={reaper:['hand-1',.36,6],titan:['hand-1',.52,5]},grip=new V();
// Skin and organs share one cut: the plane of the wound the body comes out of. What is still behind
// it only shows through the opening, darker the deeper it stands. Its depth is pressed against the
// plane, so it sorts in front of the painted throat and behind everything else.
export function createDemon(kind,strain){
 const rig=(kind==='hound'||kind==='weaver'?makeBeast:makeFiend)(kind,strain);
 // breach: crossing, blood on the hide, how far the cut has slipped back, width of the body.
 const breach={value:new T.Vector4(0,0,0,1)},mouth={value:new T.Vector4()},tear={value:new T.Vector4(1,1,1,0)},grow={value:1};
 const casters=[];let leaving=false;
 rig.root.traverse(part=>{
   if(!part.isSkinnedMesh)return;
   if(part.castShadow)casters.push(part);
   // Ahead of the room, so the wall behind a body is not lit for nothing.
   if(!part.material.transparent)part.renderOrder=-1;
   const mat=part.material,decorate=mat.onBeforeCompile,key=mat.customProgramCacheKey();
   mat.customProgramCacheKey=()=>key+'-breach-2';
   mat.onBeforeCompile=(shader,r)=>{
     decorate.call(mat,shader,r);
     Object.assign(shader.uniforms,{breach,mouth,tear,grow});
     shader.vertexShader='varying vec3 breachPos,breachAt;uniform vec4 breach,mouth;\n'+shader.vertexShader
       .replace('#include <begin_vertex>','#include <begin_vertex>\nbreachPos=position;')
       .replace('#include <project_vertex>',`#include <project_vertex>
         breachAt=vec3(0.);
         if(breach.x>.5){
           breachAt=(modelMatrix*vec4(transformed,1.)).xyz;
           vec3 out_=vec3(sin(mouth.w),0.,cos(mouth.w));
           float behind=dot(breachAt-mouth.xyz,out_)+breach.z,eye=dot(cameraPosition-mouth.xyz,out_);
           if(behind<0.&&eye>.05){
             float shelf=-.05*(1.-exp(behind*.6));
             vec4 c=projectionMatrix*viewMatrix*vec4(mix(cameraPosition,breachAt,(eye-shelf)/(eye-behind)),1.);
             gl_Position.z=c.z/c.w*gl_Position.w;
           }
         }`);
     shader.fragmentShader='varying vec3 breachPos,breachAt;uniform vec4 breach,mouth,tear;uniform float grow;\n'+TEAR+'\n'+shader.fragmentShader
       .replace('#include <clipping_planes_fragment>',`
         #include <clipping_planes_fragment>
         float breachGloom=1.;
         if(breach.x>.5){
           vec3 out_=vec3(sin(mouth.w),0.,cos(mouth.w));
           float behind=dot(breachAt-mouth.xyz,out_)+breach.z,eye=dot(cameraPosition-mouth.xyz,out_);
           if(behind<0.){
             if(eye<.05)discard;
             vec3 q=mix(cameraPosition,breachAt,eye/(eye-behind))-mouth.xyz;
             float v=q.y/tear.y,x=dot(q,vec3(cos(mouth.w),0.,-sin(mouth.w)))-tearMid(v,tear.w)*tear.x;
             if(abs(v)>grow||abs(x)>tearWidth(v,x<0.?-1.:1.,tear,grow)-.01)discard;
             breachGloom=.72*exp(behind*1.05);
           }
         }
       `)
       .replace('#include <opaque_fragment>',`
         outgoingLight*=breachGloom;
         #include <opaque_fragment>
       `);
     // It comes out soaked. The blood thins from the top and is gone in a few seconds.
     if(mat.isMeshStandardMaterial)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
         if(breach.y>0.){
           vec3 f=breachPos*vec3(15.,4.2,13.);
           float n=.5+.27*sin(f.x+1.7*cos(f.z-f.y))+.17*sin(f.z*2.3+f.x*1.1+f.y*.7)+.09*sin(f.x*4.7-f.z*3.1+f.y*2.);
           float film=smoothstep(1.06-.86*breach.y,1.30-.72*breach.y,n+.16*(1.-breachPos.y*breach.w));
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.0042,.0034),.86*film);roughnessFactor=mix(roughnessFactor,.27,.9*film);
         }`)
   }
 });
 rig.enter=g=>{breach.value.set(1,1,0,rig.root.scale.y/rig.height);mouth.value=g.mouth;tear.value=g.tear;grow.value=g.u.grow.value;rig.shadow(false)};
 rig.follow=g=>{grow.value=g.u.grow.value};
 rig.shadow=on=>{for(const part of casters)part.castShadow=on&&!device.lean};
 rig.leave=()=>{leaving=true;rig.shadow(true)};
 rig.settle=dt=>{
   const b=breach.value;if(b.y>0)b.y=max(0,b.y-dt/6.5);
   if(leaving&&(b.z+=dt*9)>5){leaving=false;b.x=b.z=0}
 };
 return rig
}
const initial=()=>({venom:0,sear:0,dregs:0,p:new V(0,0,15),v:new V(),yaw:0,pitch:.016,grounded:true,jumps:0,dashes:2,boost:new V(),dash:0,weapon:0,ammo:18,charge:100,hp:100,full:100,regen:0,hook:null,hookCD:0,coast:0,pickupFlash:0,boot:1,armor:50,spray:0,inv:0,hurt:0,kick:0,bend:0,shake:0,cool:0,switching:0,flash:0,hit:0,crit:false,kill:false,combo:0,chain:0,kills:0,score:0,t:0,bob:0,elapsed:0,step:0,speed:0,travel:false,lock:0,stage:0,alive:true,cleared:0,damageDir:0,danger:0,coyote:.1,autoAim:false});
export function battle(scene,cam,gun,lights,fx,mat,snd,end){
 const s=initial(),enemies=[],bolts=[],supplies=[],keys={},shadowGeo=new T.PlaneGeometry(1,1),aim=new V(),ray=new T.Ray(),sphere=new T.Sphere(),ix=new V();
 const zones=groundEffects(scene,mat,damage,fx,snd,(...a)=>vessels.scatter(...a),()=>poison(1.6),(...a)=>weight.thump(...a),(...a)=>weight.drone(...a)),weight=makeImpact(s);
 const prints=scene.userData.footfalls, sole=new V();
 function wetContact(p,strength){
   if(prints&&abs(p.x)<29.85&&p.y<4.36){
      const y=floor(p.x,p.z,p.y);
      if(abs(y-p.y)<.32&&!underpass(p.x,p.z))prints.push(p.x,y,p.z,s.t,strength)
   }
 }
 const vessels=makeBreakage(scene,mat,p=>fx.splat(p,.05+.07*fx.roll())),missileRay=new T.Ray(),vel=new V();
 const rope=makeTether(scene,cam,s,snd,fx,vessels);
 const normal=new V(),magnet=new V();
 function detonate(o,dir){
   if(!o.hp)return;
   vessels.breakTank(o,dir);
   const p=o.p.clone();p.y+=.9;
   fx.explode(p);snd.play('blast',p);snd.play('break',p);vessels.scatter(p,'metal',14,dir,1.25);
   const dist=p.distanceTo(s.p);
   weight.blast(p,1,15);
   if(dist<4.3)damage(34*(1-dist/4.3),p);
   for(const e of enemies){
      if(e.dead||e.veiled)continue;
      let d=e.center.distanceTo(p);
      if(d<7.3&&sight(p,e.center,s.lock)){
        const force=e.center.clone().sub(p);force.y+=1.25;
        hit(e,455*(1-d/7.3),e.center,false,force.normalize(),true);
        if(!e.dead)stagger(e,.81)
      }
   }
 }
 // The slam rolls a wall of fire over the deck. The flames die at the same cover that stops the damage.
 const quake={live:false,p:new V(),r:0};
 function shock(pos){
   quake.live=true;quake.p.set(pos.x,pos.y+.12,pos.z);quake.r=.4;fx.wave.start(quake.p);
   snd.play('boom',pos);snd.play('firewave',pos);fx.burst(pos,'fire',69);fx.coals(pos,34,8);
   vessels.scatter(pos,'stone',20,null,1.15)
 }
 function calm(){quake.live=false;fx.wave.stop()}
 function expand(dt){
   if(!quake.live)return;
   quake.r+=dt*12.3;
   if(quake.r>=29){calm();return}
   fx.wave.reach(quake.r,s.lock);
   if(fx.wave.burning(s.p))weight.hum(.58*max(0,1-abs(hypot(s.p.x-quake.p.x,s.p.z-quake.p.z)-quake.r)/5));
   if(abs(s.p.y-quake.p.y)<.67&&abs(hypot(s.p.x-quake.p.x,s.p.z-quake.p.z)-quake.r*.975)<.52&&fx.wave.burning(s.p)&&sight(quake.p,s.p,s.lock,.18,.34))damage(25,quake.p);
 }
 let spawnAt=0,spawned=0,clock=0,checkpoint={},dx=0,dy=0,slow=0,fire=false,skill=1;
 function clearInputs(){for(let k in keys)keys[k]=false;fire=false;dx=dy=0}
 function destroy(a,i){let e=a[i];if(e.rig){scene.remove(e.rig.root,e.shade);e.rig.dispose()}else scene.remove(e.mesh);a.splice(i,1)}
 function cleanup(){rope.clear();snd.condition(100);snd.omen?.();for(let a of [enemies,bolts,supplies])while(a.length)destroy(a,0);fx.clear();zones.clear();vessels.reset();clearInputs();gun.reset();lights.muzzle.intensity=lights.flash.intensity=0;calm()}
 function drop(type,x,z,y){
   const h=groundHeight(x,z,y??0),lift=pickupLift(type,x,z);
   const mesh=fx.supply(type,new V(x,h+lift,z));
   supplies.push({type,mesh,h,lift,home:mesh.position.clone(),magnet:0})
 }
 function gateEvent(side,open){
   const x=s.lock?45.99:30.01,lane=16*T.MathUtils.clamp(Math.round(s.p.z/16),-1,1);
   const point=new V(side*x,1.83,lane);
   s.gate={x,side,t:s.t,open,point,brake:false};
   snd.play(open?'gateOpen':'gateClose',point)
 }
 function begin(num){
  rope.clear();s.stage=num;s.travel=false;s.wing=0;s.routeZ=null;s.lock=stations[num];s.cleared=0;s.total=waves[num].length;
  checkpoint={kills:s.kills,score:s.score,elapsed:s.elapsed};
  clock=spawned=0;spawnAt=.05;
  snd.play('wave');let a=stations[num];s.inv=1.31;
  for(let t of [-1,1]){
    drop('shield',a+t*(a?5:17),a?-11:-7);
    drop('ammo',a+t*(a?5:9),a?2:-15)
  }
 }
 function reset(retry=false,level=1){
   cleanup();let num=retry?s.stage:0;
   prints?.clear();s.gate=null;
   if(!retry)skill=level;
   Object.assign(s,initial(),retry?checkpoint:{});s.hp=s.full=VIGOR[skill];weight.clear();
   const x=stations[num];if(x){s.p.set(x-Math.sign(x)*6,0,0);s.yaw=-Math.sign(x)*PI/2}
   slow=0;begin(num);look(0)
 }
 function spawn(code){
  const flying=code==='s',boss=code==='t',hound=code==='h',weaver=code==='w',kind=kinds[code];
  const rig=createDemon(kind,(spawned-1+s.stage)%3),pos=rig.root.position,center=s.lock;
  const body=boss?1.15:flying?.68:hound?.87:weaver?1.03:.69, stride=boss?2.44:hound?1.25:weaver?1.12:1.78;
  // Prefer sightlines with a distant fallback so no unit spawns inside a tank or bay.
  if(spawned===1&&!s.stage)pos.set(-.53,0,4.5);
  else {
   let best=-Infinity;
   for(let j=0;j<52;j++){
    const x=center+(R()-.5)*(center?23:35),z=(R()-.5)*(center?23:44);
    const d=hypot(x-s.p.x,z-s.p.z);
    if(floor(x,z)>0||solid(x-1,.1,z)||solid(x+1,.1,z)||solid(x,.1,z-1)||solid(x,.1,z+1))continue;
    if(enemies.some(e=>!e.dead&&hypot(e.pos.x-x,e.pos.z-z)<3.4)||vessels.targets.some(v=>v.hp&&hypot(v.p.x-x,v.p.z-z)<2.5))continue;
    const look=(-(x-s.p.x)*sin(s.yaw)-(z-s.p.z)*cos(s.yaw))/max(.1,d);
    let rating=-abs(d-(boss?18:center?12:16))+(boss?11:5)*look+R()*3;
    if(d<(center?7:10))rating-=43;
    if(!sight({x,y:1.5,z},s.p,s.lock,0,1.35))rating-=14;
    if(rating>best){pos.set(x,0,z);best=rating}
   }
   if(best===-Infinity)pos.set(center,0,-5)
  }
  move(pos,0,0,body,s.lock,rig.height,vessels.targets);
  rig.root.rotation.y=Math.atan2(s.p.x-pos.x,s.p.z-pos.z);
  if(flying)pos.y=2.5;
  let shade=new T.Mesh(shadowGeo,mat.shadow);shade.rotation.x=-PI/2;scene.add(rig.root,shade);
  const hp=(boss?3320:flying?480:hound?535:weaver?755:670)*([.82,1,1.16][skill]);
  let e={rig,shade,pos,kind,pose:{floor},entry:{age:0,speed:0,attack:0,dead:0,hurt:0,foot:1.27,stepLength:stride,strideDistance:.51,floor:()=>e.home.y},body,stride,hound,weaver,arrival:GATE[kind].walk[1],veiled:true,cue:0,home:pos.clone(),guard:false,open:false,stagger:0,poise:0,recovery:0,armorDelay:0,action:'',turns:0,ranged:0,strideDistance:.51,foot:1.27,breath:2.2,pain:0,nav:0,
    head:new V(),origin:new V(),target:new V(),waypoint:new V(),flying,boss,hp,max:hp,seed:R()*9,attack:0,stun:0,vy:0,age:0,hurt:0,dead:0,speed:0,delay:flying?.9:boss?.7:.55,side:R()<.5?-1:1,jump:0,center:new V(),weak:new V(),wind:.86,spring:0,beat:0};
  e.hand=REACH[kind]&&rig.root.getObjectByName(REACH[kind][0]);
  e.tip=new T.Vector2();e.tipV=new T.Vector2();rig.root.rotation.order='YXZ';
  e.entry.seed=e.seed;e.head.copy(rig.head).add(pos);e.weak.copy(rig.weak).applyAxisAngle(UP,rig.root.rotation.y).add(pos);e.center.copy(pos);e.center.y+=rig.height*.54;
  enemies.push(e);rig.root.visible=shade.visible=false;
  // The wound opens behind the spot, closer when a wall is in the way.
  const yaw=rig.root.rotation.y,way=new V(-sin(yaw),0,-cos(yaw)),wall=trace(new V(pos.x,pos.y+1.3,pos.z),way,4,s.lock),g=e.gate=fx.arrive(pos,yaw,kind,min(GATE[kind].gap,max(.6,(wall?.distance??9)-.3)));
  rig.enter(g);e.wound=new V(g.at.x,pos.y,g.at.z);pos.addScaledVector(way,g.gap+GATE[kind].deep);snd.play('tear',e.wound,MASS[kind])
 }
 // Difficulty decides how much the marine can take and how hard everything hits. The attacks
 // keep one base value each.
 const VIGOR=[100,90,80],SEVERITY=[.62,1.15,1.45];
 function drain(a){
   const worn=s.armor,block=min(worn,Math.ceil(a*.68));s.armor-=block;if(worn>0&&!s.armor)snd.play('armorBreak');
   s.hp=max(0,s.hp-a+block);
   if(!s.hp){s.alive=false;clearInputs();snd.play('death');end(false)}
 }
 function damage(n,p){
   if(s.inv>0||s.dash>0||!s.alive)return;
   s.regen=3.6;s.inv=.34;s.hurt=1;weight.struck(p,n);s.damageDir=Math.atan2(p.x-s.p.x,s.p.z-p.z);
   snd.play(s.armor>0?'hurtPlate':'hurt');drain(Math.round(n*SEVERITY[skill]))
 }
 // Venom stays in the blood after the splash. It eats a little at a time, holds back healing and
 // never stacks: a new dose only makes it last longer.
 const DOSE=3,BEAT=.5;
 // Bigger bodies open a deeper wound and come apart lower.
 const MASS={titan:{tune:.8},hound:{tune:1.1},weaver:{tune:1.05},seer:{tune:1.03}},QUIET={gain:.55};
 let mending=false;
 function poison(seconds){
   if(s.dash>0||!s.alive)return;
   if(s.venom<=0){s.sear=.12;snd.play('sear')}
   s.venom=max(s.venom,seconds)
 }
 function burnVenom(dt){
   if(s.venom<=0)return;
   s.venom=max(0,s.venom-dt);s.sear-=dt;s.regen=max(s.regen,1.1);
   if(s.sear<=0){s.sear+=BEAT;snd.play('sear');s.dregs+=DOSE*SEVERITY[skill];const n=Math.floor(s.dregs);s.dregs-=n;drain(n)}
 }
 // What the shot sounds like on this body. A raised guard is iron on anyone.
 function skinOf(e,dir){
   const yaw=e.rig.root.rotation.y;
   return e.kind==='titan'||e.guard&&dir.x*sin(yaw)+dir.z*cos(yaw)<-.28?'Plate':e.kind==='weaver'?'Shell':''
 }
 function hit(e,dmg,point,weak,dir,force=false){
   if(e.dead||e.veiled)return;
   const front=dir.x*sin(e.rig.root.rotation.y)+dir.z*cos(e.rig.root.rotation.y)<-.28;
   const block=e.guard&&front&&!force;
   const plated=front&&!e.open&&!weak&&!force;
   const plasma=s.weapon===1;
   if(block||plated&&e.action==='charge'){
     dmg*=plasma?.85:.26;
     if(!force&&(e.pain<=0||fx.roll()<.3))fx.glance(point,dir)
   }else if(e.open&&weak)dmg*=plasma?1.21:1.47;
   else if(plated)dmg*=plasma?.97:.84;
   e.rig.wound(point,dmg,weak&&point.distanceToSquared(e.weak)<point.distanceToSquared(e.head));e.hp-=dmg;e.hurt=1;
   if(!e.stagger&&e.armorDelay<=0&&!force&&e.hp>0){
     e.poise+=dmg*(block&&plasma?3.5:plasma?1.25:weak?1:.79);
     if(e.poise>(e.boss?554:e.flying?204:244))stagger(e,e.boss?.84:.94)
   }
   if(e.hp>0&&e.pain<=0&&!e.stagger){voice(e,block?'guard':'pain');e.pain=.41+R()*.34}
   if(!s.hit||weak)s.crit=weak;
   s.hit=.16;
   if(e.hp<=0){
     if(e.center.distanceTo(s.p)<5.5)s.spray++;
     e.dead=.00001;e.deathTime=0;e.impulse=dir.clone().normalize();e.groundY=floor(e.pos.x,e.pos.z,e.pos.y);e.fallDelay=Math.sqrt((.7+Math.max(0,e.pos.y-e.groundY))/11.5);s.cleared++;s.kills++;s.combo++;s.chain=7.5;s.kill=true;
     if(cast[e.kind]){
       e.flatDeath=flatDeath(e.pos,e.rig.root.rotation.y,e.vy,floor,cast[e.kind].scale)&&
         !(e.action==='leap'&&e.attack>=.19&&e.attack<.55);
       if(e.flatDeath)e.fallDelay=cast[e.kind].clips.death.marks.chest
     }
     if(e.boss){calm();fx.burst(e.weak,'fire',110);snd.play('boom',e.pos);weight.jar(.9)}
     s.score+=(e.boss?2000:e.flying?175:100)*min(5,s.combo)+(weak?50:0);
     voice(e,'death');snd.play('gib',e.pos,MASS[e.kind]);fx.burst(e.center,'gib',63,dir);fx.splat(e.pos,1.25,dir);fx.plume(point,'gore',.93);slow=.046;
     fx.bleed(point,dir,180,weak);fx.gush(e.center,dir,e.boss?2.1:1.15);vessels.scatter(e.center,'flesh',e.boss?20:force?14:8,dir,force?1.1:.62);
     if(spawned<s.total&&enemies.every(k=>k.dead))spawnAt=min(spawnAt,clock+1.32);
     drop('ammo',e.pos.x,e.pos.z,e.pos.y);
   }else if(!block)fx.bleed(point,dir,dmg,weak);
   if(!block&&!e.flying&&fx.roll()<(plasma?.24:.13)*(scene.userData.fxDensity??1)||e.dead===.00001)spatter(point,dir,e.dead?1.5:weak?1:.72);
   rock(e,dir,block?dmg*.4:dmg);
  if(weak&&fx.roll()<.4)fx.burst(point,'fire',2);
  if(e.boss&&!e.dead&&((spawned===1&&e.hp<e.max*.79)||(spawned===2&&e.hp<e.max*.48)))spawnAt=min(spawnAt,clock+.48);
  if(e.boss&&!e.enraged&&!e.dead&&e.hp<e.max*.54){
    e.enraged=true;e.turns=2;e.delay=min(.54,e.delay);voice(e,'spawn');
  }
 }
 // Blood carries on to whatever stands behind the target. Looks draw from their own
 // roll(), so a change in an effect never changes a fight.
 const trail=new V(),face=new V();
 function spatter(point,dir,size){
   trail.copy(dir);trail.y-=.1+.2*fx.roll();trail.x+=(fx.roll()-.5)*.36;trail.z+=(fx.roll()-.5)*.36;trail.normalize();
   const wall=trace(point,trail,4.8,s.lock);
   if(!wall)return;
   face.set(wall.nx,wall.ny,wall.nz);
   if(face.lengthSq()>.5)fx.mark(spot.copy(point).addScaledVector(trail,wall.distance),face,size*(.62+.55*fx.roll())*(1+.09*wall.distance))
 }
 // A hit rocks the whole body about its feet and a spring brings it back.
 // YXZ keeps rotation.y a pure heading for everything that reads it.
 function rock(e,dir,dmg){
   const yaw=e.rig.root.rotation.y,k=.31*Math.sqrt(dmg/14)*(e.boss?.3:e.kind==='hound'?1.2:e.flying?1.35:1);
   const flat=hypot(dir.x,dir.z)||1,x=dir.x/flat,z=dir.z/flat;
   e.tipV.x+=k*(x*sin(yaw)+z*cos(yaw));e.tipV.y-=k*(x*cos(yaw)-z*sin(yaw));
   const v=e.tipV.length(),cap=e.boss?1.1:3.3;if(v>cap)e.tipV.multiplyScalar(cap/v)
 }
 function sway(e,dt){
   const r=e.rig.root.rotation,w=e.boss?9:13.5;
   e.tipV.x-=(w*w*e.tip.x+.92*w*e.tipV.x)*dt;e.tipV.y-=(w*w*e.tip.y+.92*w*e.tipV.y)*dt;
   e.tip.addScaledVector(e.tipV,dt);r.x=e.tip.x;r.z=e.tip.y
 }
 function change(i){
   if(s.weapon===i||s.switching>0)return;
   s.weapon=i;s.switching=.21;s.cool=.14;s.kick=s.bend=0;snd.play('switch')
 }
 // Reused only for synchronous ray work. Persisted impact impulses are cloned by hit().
 const from=new V(),jitter=new V(),plume=new V(),offset=new V(),impact=new V(),spot=new V();
 const bodyY=[.245,.482,.716],bodyR=[.9,.89,1.08];
 const bore=out=>gun.muzzle?gun.muzzle(s.weapon,cam,out):out.set(.15,-.12,-.74).applyQuaternion(cam.quaternion).add(cam.position);
 function shoot(){
   const plasma=s.weapon===1;
   if(!plasma&&s.ammo<=0){snd.play('dry');change(1);return}
   if(plasma&&s.charge<3){snd.play('dry');if(s.ammo)change(0);return}
   if(plasma)s.charge-=3;else s.ammo--;
   s.cool=plasma?.092:.82;s.flash=plasma?.077:.118;
   gun.fire(s.weapon);snd.play(plasma?'plasma':'shotgun');
   s.kick+=plasma?.007:.046;s.bend=plasma?.77:5.15;s.shake=plasma?.006:.034;
   const origin=cam.position;bore(from);
   s.crit=false;s.kill=false;
   let hits=0,skin='',stray=null;
   plume.copy(from).addScaledVector(aim,.1);
   fx.plume(plume,plasma?'ion':'gun',plasma?.31:.81,aim);
   if(!plasma)fx.muzzle(plume,aim);
   for(let i=0;i<(plasma?1:16);i++){
     let spread=.073*Math.sqrt(i/16),ang=i*2.4+s.t;
     jitter.set(cos(ang)*spread,sin(ang)*spread,-1).normalize().applyQuaternion(cam.quaternion);
     ray.set(origin,jitter);let closest=75,target=null,crit=false;
     for(let e of enemies){
       if(e.dead||e.veiled)continue;
       const rig=e.rig;
       sphere.set(e.weak,rig.coreRadius+(plasma?.057:.023));
       if(ray.intersectSphere(sphere,ix)&&origin.distanceTo(ix)<closest+.08){
         target=e;closest=origin.distanceTo(ix);crit=true;continue
       }
       sphere.set(e.head,rig.headRadius+.035);
       if(ray.intersectSphere(sphere,ix)&&origin.distanceTo(ix)<closest){
         target=e;closest=origin.distanceTo(ix);crit=true;continue
       }
       for(let j=e.flying?1:0;j<3;j++){
         sphere.center.copy(e.pos);sphere.center.y+=rig.height*bodyY[j];sphere.radius=rig.radius*bodyR[j];
         if(cast[e.kind]&&j>0){
           sphere.center.copy(j===1?rig.belly:rig.torso).applyAxisAngle(UP,rig.root.rotation.y).add(e.pos)
         }
         if(ray.intersectSphere(sphere,ix)&&origin.distanceTo(ix)<closest){closest=origin.distanceTo(ix);target=e;crit=false}
       }
     }
     const wall=trace(origin,jitter,closest,s.lock);
     if(wall){target=null;closest=wall.distance}
     const tank=vessels.probe(ray,closest);
     if(tank){target=null;closest=tank.d}
     ray.at(closest,impact);
     // Point blank, slide the start back along its own line of sight. It stays on the barrel.
     if(plasma||i%3===0)fx.trace(offset.copy(from).sub(origin).multiplyScalar(min(1,closest*.75)).add(origin),impact,plasma);
     if(tank){detonate(tank.o,jitter)}
     else if(target){
       hits++;skin=skinOf(target,jitter);hit(target,(plasma?16.75:13.75)*(crit?1.94:1)*(plasma?1:max(.35,min(1,1.43-closest*.04))),impact,crit,jitter)
     }else if(closest<70){
      stray??={x:impact.x,y:impact.y,z:impact.z};
      if(wall){
        face.set(wall.nx,wall.ny,wall.nz);
        if(face.lengthSq()>.5&&(plasma?fx.roll()<.5:i%2===0))fx.mark(impact,face,plasma?.2:.13+.1*fx.roll(),true)
      }
      impact.addScaledVector(jitter,-.12);
      if(plasma){fx.burst(impact,'plasma',9);fx.fork(impact,3);fx.plume(impact,'ion',.41)}
      else{fx.glance(impact,jitter,wall&&face.lengthSq()>.5?face:null,5);if(i%4===0)fx.plume(impact,'impact',.62)}
     }
   }
   if(hits)snd.play((s.crit?'crit':'hit')+skin);
   if(stray)snd.play(plasma?'fizz':'slug',stray,hits?QUIET:null)
 }
 const muzzleOf=e=>e.rig.muzzle.clone().applyAxisAngle(UP,e.rig.root.rotation.y).add(e.pos);
 // The Warden's gun: one iron shell, slow enough to read, that bursts where it lands.
 const SHELL=22,BLAST=4.3;
 function fireShell(e){
   const p=muzzleOf(e),dir=s.p.clone().add(new V(0,.9,0));
   dir.addScaledVector(s.v,min(.42,.55*dir.distanceTo(p)/SHELL)).sub(p).normalize();
   // The bore cannot leave its cone. A player who slips past the barrel is safe.
   const yaw=e.rig.root.rotation.y,off=T.MathUtils.clamp(Math.atan2(sin(Math.atan2(dir.x,dir.z)-yaw),cos(Math.atan2(dir.x,dir.z)-yaw)),-.44,.44),flat=hypot(dir.x,dir.z);
   dir.x=sin(yaw+off)*flat;dir.z=cos(yaw+off)*flat;
   const mesh=fx.shell(p,dir);bolts.push({mesh,v:dir.clone().multiplyScalar(SHELL),t:5,boss:true,shell:true});
   fx.blaze(p,dir);snd.play('cannon',p);
   weight.thump(p,.62,26)
 }
 function burst(b,o,direct,wall){
   const h=floor(o.x,o.z,o.y);
   // Against the player it goes off at the feet, short of the eyes, so the fire does not blind.
   if(direct){o.addScaledVector(b.v,-1.9/b.v.length());o.y=max(h+.25,min(o.y,s.p.y+.35))}
   fx.explode(o,direct?.45:1);snd.play('blast',o);vessels.scatter(o,wall&&abs(wall.ny)<.5?'metal':'stone',12,null,1.15);
   if(o.y-h<1.3)zones.crack(o,2.5);
   if(wall&&abs(wall.ny)<=.8)fx.impact(o,b.v,false,normal.set(wall.nx,wall.ny,wall.nz));
   wetContact(o,1.9);
   const d=hypot(o.x-s.p.x,max(0,s.p.y-o.y,o.y-s.p.y-1.8),o.z-s.p.z);
   weight.blast(o,1,16);
   if(direct)damage(30,o);
   else if(d<BLAST&&sight(o,s.p,s.lock,.25,1))damage(24*(1-.75*d/BLAST),o)
 }
 // Venom flies in an arc. The flight time is chosen first, so it reaches a target at any height.
 function spit(e,lob=false){
   const p=muzzleOf(e),aimed=new V().copy(s.p),far=hypot(aimed.x-p.x,aimed.z-p.z);
   const time=lob?1.02:T.MathUtils.clamp(far/17.5,.24,1.2),g=lob?25:14.5;
   aimed.addScaledVector(s.v,lob?.22:min(.5,.62*time));
   if(lob){
     aimed.y=floor(aimed.x,aimed.z,s.p.y);
     // The shot has left the mouth, so killing her no longer stops it.
     zones.add({},aimed,3.1,time,0,'venom')
   }else aimed.y+=.85;
   const v=aimed.sub(p).multiplyScalar(1/time);v.y+=.5*g*time;v.y-=g/240;
   const mesh=fx.glob(p,lob?1.7:1);bolts.push({mesh,v,t:5,g,venom:true,lob});
   fx.spill(p,v,lob?26:14);snd.play('spit',p)
 }
 function splash(b,o,direct,wall){
   const h=floor(o.x,o.z,o.y),up=o.y-h;
   snd.play('splash',o);fx.spill(o,null,b.lob?70:30);
   if(wall&&abs(wall.ny)<=.8)fx.mark(o,normal.set(wall.nx,wall.ny,wall.nz),b.lob?1.5:.9,true);
   if(direct){damage(b.lob?18:12,o);poison(4)}
   // It runs down whatever it hits and gathers on the floor below.
   if(up<3)zones.pool(o,b.lob?3.1:direct?1.1:1.5,b.lob?6.5:direct?2.6:4.6);
   if(b.lob){
     const d=hypot(o.x-s.p.x,o.z-s.p.z);weight.thump(o,.5,10);
     if(!direct&&d<2.9&&abs(s.p.y-h)<1.1){damage(18,o);poison(4)}
   }
 }
 // Bone from a burst gland: one salvo is one bolt whose splinters each find their own end.
 function launch(e){
   const p=muzzleOf(e).clone(),aim=s.p.clone();aim.y+=1.02;aim.addScaledVector(s.v,.115).sub(p).normalize();
   const mesh=new T.Object3D();mesh.position.copy(p);
   bolts.push({mesh,quills:fx.quills.volley(p,aim,QUILL),v:aim.clone().multiplyScalar(QUILL),t:4,struck:false});snd.play('quill',p)
 }
 const QUILL=17,point=new T.Ray();
 function fly(b,p,dt){
   b.t-=dt;
   for(let i=b.quills.length-1;i>=0;i--){
     const q=b.quills[i],far=q.v*dt,wall=trace(q.p,q.d,far,s.lock);
     point.origin.copy(q.p);point.direction.copy(q.d);
     const tank=vessels.probe(point,wall?.distance??far);
     q.p.addScaledVector(q.d,wall?.distance??far);
     // The middle one needs a real step aside. The loose ones only graze.
     const hit=!tank&&!wall&&q.p.y>p.y-.18&&q.p.y<p.y+2.04&&hypot(p.x-q.p.x,p.z-q.p.z)<(q.core?.72:.46);
     if(tank)detonate(tank.o,q.d);
     else if(wall){fx.quills.lodge(q,normal.set(wall.nx,wall.ny,wall.nz));if(q.core)snd.play('lodge',q.p);weight.thump(q.p,q.core?.55:.25,6)}
     else if(hit){if(!b.struck){b.struck=true;damage(q.core?18:9,q.p);snd.play('lodge',q.p)}}
     else if(b.t>0&&!solid(q.p.x,q.p.y,q.p.z,s.lock))continue;
     b.quills.splice(i,1)
   }
   if(b.quills.length)b.mesh.position.copy(b.quills[0].p);
   return b.quills.length>0
 }
 // The Seer's look. It opens beside the player and closes in slower than a running player, or
 // rakes the deck along a line that the mist shows first. Cover stops it.
 const AIM=.36,CHASE=[6.3,7.4,8.4],RAKE=10.4,CLEAVE=25,BEYOND=9,LOCK=.524,glare={o:new V(),d:new V(),end:new V(),n:new V(),chest:new V()},sightline=new T.Ray();
 const stare=e=>e.stare||(e.stare={aim:new V(),from:new V(),way:new V(),off:0,on:false,burning:false,fault:null});
 function furrow(e,heading,d){
   const g=stare(e),near=min(5.6,max(1,d-1.6)),[start,stop]=BURN.hex;
   g.way.set(sin(heading),0,cos(heading));g.from.set(s.p.x,s.p.y,s.p.z).addScaledVector(g.way,-near);
   for(let i=0;i<5;i++){
     const u=(i+.5)/5,p=e.target.copy(g.from).addScaledVector(g.way,RAKE*u);p.y=floor(p.x,p.z,s.p.y);
     if(abs(p.y-s.p.y)<1.4)zones.add(e,p,1.35,e.wind*(start+(stop-start)*u),0,'seam')
   }
 }
 // The heavy gaze runs straight at the player and on past them. The line is fixed a moment before
 // the light, so a step to either side clears both the beam and the burst. Backing off does not.
 function cleave(e){
   const g=stare(e),x=s.p.x-e.pos.x,z=s.p.z-e.pos.z,d=hypot(x,z)||1,back=T.MathUtils.clamp(d-1.5,1,CLEAVE-BEYOND);
   g.way.set(x/d,0,z/d);g.from.copy(s.p).addScaledVector(g.way,-back);g.reach=back+BEYOND;g.fault=zones.fault()
 }
 function stareDown(e,dt){
   const sunder=e.action==='sunder',begin=sunder?.03:AIM,a=e.attack,[start,stop]=BURN[e.action]||[9,9],g=stare(e);
   if(!a||a<begin||a>=stop||e.dead||e.stagger){
     g.fault=null;if(g.on){g.on=g.burning=false;fx.ray(e,null,null,0)}
     e.pose.aim=null;return
   }
   const fires=a>=start,rake=e.action==='hex',chest=glare.chest.set(s.p.x,s.p.y+1.02,s.p.z);
   if(sunder){
     if(a>=LOCK){
       if(!g.fault)cleave(e);
       glare.d.copy(g.from).addScaledVector(g.way,g.reach*max(0,(a-start)/(stop-start)));glare.d.y=floor(glare.d.x,glare.d.z,s.p.y)+.02;
       if(fires)g.aim.copy(glare.d);else g.aim.lerp(glare.d,1-Math.exp(-22*dt))
     }else g.aim.copy(chest)
   }else if(rake){
     g.aim.copy(g.from).addScaledVector(g.way,RAKE*max(0,(a-start)/(stop-start)));g.aim.y=floor(g.aim.x,g.aim.z,s.p.y)+.02
   }else{
     // It starts behind whoever is running, so the way out is to keep going.
     const rx=cos(e.lockAngle),rz=-sin(e.lockAngle);
     if(!g.on){const v=s.v.x*rx+s.v.z*rz;g.off=(abs(v)>1.6?-Math.sign(v):e.side)*2.5}
     if(!g.burning)g.aim.copy(chest).add(glare.d.set(rx*g.off,-.25,rz*g.off));
     else{
       const gap=glare.d.subVectors(chest,g.aim),far=gap.length(),step=CHASE[skill]*dt;
       if(far>1e-4)g.aim.addScaledVector(gap,min(1,step/far))
     }
   }
   g.on=true;e.pose.aim=g.aim;e.lockAngle=Math.atan2(g.aim.x-e.pos.x,g.aim.z-e.pos.z);
   const o=glare.o.copy(muzzleOf(e)),dir=glare.d.subVectors(g.aim,o).normalize();
   let wall=trace(o,dir,70,s.lock),len=wall?.distance??70;
   if(fires){
     if(!g.burning){g.burning=true;snd.play(sunder?'sunder':rake?'rake':'beam',o)}
     sightline.origin.copy(o);sightline.direction.copy(dir);
     const tank=vessels.probe(sightline,len);
     if(tank){detonate(tank.o,dir);len=min(len,tank.d);wall=null}
     // Closest approach of the beam to the player's upright axis.
     const px=s.p.x-o.x,pz=s.p.z-o.z,flat=dir.x*dir.x+dir.z*dir.z,t=T.MathUtils.clamp(flat>1e-6?(px*dir.x+pz*dir.z)/flat:0,0,len);
     const y=o.y+dir.y*t;
     if(hypot(px-dir.x*t,pz-dir.z*t)<.5&&y>s.p.y-.1&&y<s.p.y+1.86){
       // The body stops it. Ending it short of the eyes keeps the hit from blinding. The heavy one
       // only grazes on its way past: what hurts is the line it leaves.
       if(sunder)damage(10,o);else{len=max(.4,t-.55);wall=null;damage(rake?30:26,o)}
     }
   }
   glare.end.copy(o).addScaledVector(dir,len);
   if(fires)weight.drone(glare.end,sunder?.85:.62,sunder?16:10);else if(sunder)weight.drone(o,.34*g.on*(a/start)**2,22);
   if(wall&&fires&&wall.ny>.6){if(sunder)zones.strain(g.fault,glare.end);else zones.sear(glare.end)}
   const drawn=(a-begin)/(start-begin);
   fx.ray(e,o,glare.end,fires?1:.05+.17*drawn,wall?glare.n.set(wall.nx,wall.ny,wall.nz):null,dt,sunder?fires?1:drawn**1.5:0)
 }
 // Read the socket only after evaluating the rig on the firing tick.
 function release(e){
   if(e.boss){fireShell(e);return}
   if(e.weaver){spit(e,e.action==='hex');return}
   const spec=reaper.clips[e.action].arc;
   if(!spec){launch(e);return}
   const forward=new V(sin(e.lockAngle),0,cos(e.lockAngle));
   const p=new V().fromArray(spec.from).applyAxisAngle(UP,e.lockAngle).add(e.pos);
   const mesh=fx.arc(p,forward,spec);
   bolts.push({mesh,arc:spec,axis:spec.axis,forward,v:forward.clone().multiplyScalar(spec.speed),t:5});
   snd.play('bolt',p)
 }
 // Claw tips can hit cover even when the center passes it.
 const sample=new V();
 function clipped(b,step){
   const x=b.forward.z,z=-b.forward.x;
   for(let i=-4;i<=4;i++){
     if(!i)continue;
     const u=i/4,w=b.mesh.scale.x*u;
     sample.set(x*b.axis[0]*w,b.axis[1]*w,z*b.axis[0]*w)
       .add(b.mesh.position).addScaledVector(b.forward,bow(u));
     if(solid(sample.x,sample.y,sample.z,s.lock)||trace(sample,b.forward,step,s.lock))return true
   }
   return false
 }
 // Close quarters always take priority. A separate clock prevents nearby
 // sweeps and guards from skipping every other cut in the mid-range cycle.
 const midRange=['charge','cutRise','leap','cutBack','charge','cutDiagonal','leap','volley'];
 const actions={
    cutRise:[.65,.55],cutBack:[.65,.55],cutDiagonal:[.65,.55],
    sweep:[.5,.55],charge:[.78,.55],leap:[.90,.55],slam:[1.12,.55],
    volley:[.65,.55],hex:[1,.55],guard:[.61,.55],sunder:[2.15,.624]
 };
 // The Warden swings more iron and has to bring the gun up first.
 const heavy={...actions,sweep:[.62,.55],volley:[1,.55]};
 function voice(e,cue){snd.creature(e.kind,cue,e.pos,e.action)}
 function stagger(e,time){
    if(e.dead||e.stagger>0)return;
    e.guard=false;e.open=true;e.stagger=e.stun=e.stunLength=time;e.action='stagger';
    e.attack=0;e.delay=time+.36;e.poise=0;e.armorDelay=2.2;e.recovery=.2;voice(e,'stagger')
 }
 function beginMove(e,name,heading,d){
    let [lead,fraction]=(e.boss?heavy:actions)[name];e.action=name;e.attack=.0001;e.turns++;e.wind=lead/fraction;
    e.lockAngle=heading;e.guard=name==='guard';e.didStrike=false;e.origin.copy(e.pos);
    voice(e,e.guard?'guard':'wind');
    // Commit the feet short of the victim. The claws and chest lead the
    // landing, so the view stays outside the skull even at point blank range.
    const distance=name==='leap'?min(12,max(0,d-(e.boss?3.43:2.37))):min(23,d);
    e.target.set(e.pos.x+sin(heading)*distance,s.p.y,e.pos.z+cos(heading)*distance);
    e.target.y=floor(e.target.x,e.target.z,s.p.y);
    if(name==='hex'&&e.flying)furrow(e,heading,d);
    if(name==='leap'){
      // Scale the parabola to the actual travel. Enough rise to clear cover
      // on long bounds, with a flatter, more readable arc for short pounces.
      const dy=e.target.y-e.origin.y;
      e.apex=min(e.boss?3.25:3.56,(e.boss?1.03:1.27)+.176*distance+.1*abs(dy));
      e.impactFloor=zones.add(e,e.target,e.boss?5.45:3.78,lead,0,e.kind==='reaper'?'spikes':e.hound||e.weaver?'pounce':'')
    }
    if(name==='slam')e.impactFloor=zones.add(e,e.pos,5.4,lead)
 }
 function choose(e,d,Y){
   if(e.weaver){
     const open=!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z);
     if(d<4.1&&e.turns%2===0)return 'guard';
     if(open&&d<12.8&&(Y>1.38||d>4.4&&e.turns%3===2))return 'leap';
     return open&&e.turns%3===1?'hex':'volley'
   }
   if(e.hound){
     if(d<3.19&&abs(Y)<2.42)return 'sweep';
     if(d<12.8&&!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z)&&e.turns%2===0)return 'leap';
     return d>4.6?'charge':''
   }
   if(e.flying){
     // The chasing look is its bread and butter. In between comes one of the two that cut the deck,
     // and only one Seer at a time may take the long breath.
     if(e.turns%4===1&&d>4&&d<27&&abs(Y)<5&&!underpass(s.p.x,s.p.z)&&!enemies.some(o=>o.action==='sunder'))return 'sunder';
     return e.turns%4===3?'hex':'volley'
   }
   if(e.boss){
      if(d<5.1)return e.turns%2?'sweep':'slam';
      if(underpass(s.p.x,s.p.z))return e.turns%2?'slam':'volley';
      return ['volley','charge','slam','leap'][e.turns%4]
   }
   if(d<3.24&&abs(Y)<2.62)return e.turns%4===3?'guard':'sweep';
   const canLeap=d<12.5&&!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z);
   if(canLeap&&Y>1.38)return 'leap';
   if(d>=5.6&&d<15.2){
     const move=midRange[e.ranged++%midRange.length];
     if(move==='leap'&&!canLeap)return 'charge';
     if(move.startsWith('cut')&&abs(Y)>1.08)return canLeap?'leap':'charge';
     return move
   }
   if(d>=15.2&&d<19.5)return 'charge';
   return ''
 }
 function resolve(e,d,Y,angle){
   const name=e.action,a=e.attack,delta=e.lockAngle-angle;
   const inRange=(r,h,cone,dy=Y)=>d<r&&abs(dy)<h&&cos(delta)>cone&&sight(e.pos,s.p,s.lock,1.3,1.1);
   const reaches=n=>e.before<n&&a>=n;
   if(reaches(.55)){
     if(name!=='guard')voice(e,'strike');
     if(name==='sweep'&&e.hound)snd.play('bite',e.head);
     // Claws that miss still move the air.
     if(name==='sweep')weight.thump(e.pos,e.boss?.95:.82,e.boss?11:7.5);
     if(name==='sweep'&&inRange(e.boss?4.85:3.43,e.boss?3.4:1.94,-.12))damage(e.boss?38:20,e.pos);
     if(e.weaver&&(name==='volley'||name==='hex'))e.release=true;
     if(name==='leap'||name==='slam'){
       fx.burst(e.pos,'fire',30);snd.play('thud',e.pos);
       wetContact(e.pos,e.boss?2.8:1.97);
       weight.blast(e.pos,e.boss?1:.78,e.boss?19:12);
       const gap=e.impactFloor?s.p.y-e.impactFloor.height(s.p.x,s.p.z):Y;
       if(inRange(e.boss?5.45:3.78,1.56,-1.1,gap))damage(e.boss?39:26,e.pos);
       e.impactFloor=null;
       if(e.boss)shock(e.pos)
     }
   }
   const clips=cast[e.kind]?.clips;
   if(clips){
     const clip=clips[name];
     if(clip?.arc&&reaches(clip.marks.release/e.wind))e.release=true;
     if(name==='volley')for(const mark of (e.boss&&e.enraged?clips.barrage:clip).marks.shots)if(reaches(mark/e.wind))e.release=true
   }else if(name==='volley'&&e.weaver&&reaches(.729))e.release=true;
   if(name==='sweep'&&reaches(clips?clips.sweep.marks.hits[1]/e.wind:.953)){
     voice(e,'strike');weight.thump(e.pos,e.boss?.95:.82,e.boss?11:7.5);if(inRange(e.boss?5.38:3.75,e.boss?2.9:1.61,.11))damage(e.boss?29:16,e.pos)
   }
   // Weight coming at you, or tearing past.
   if(name==='charge'&&a>=.54&&a<.886)weight.drone(e.pos,e.boss?.85:.68,e.boss?15:10);
   if(name==='charge'&&a>=.54&&a<.886&&!e.didStrike&&inRange(e.boss?3.39:2.19,2.17,.04)){
      damage(e.boss?35:29,e.pos);e.didStrike=true
   }
   if(a>=1){
     e.attack=0;e.action='';e.guard=false;
     e.recovery=name==='guard'?.32:name==='sweep'?.48:name==='sunder'?1.35:.81;
     e.delay=e.recovery+(e.flying?.68:e.enraged?.04:.27)
   }
 }
 function stepAI(e,dt,d,Y,angle){
   const {pos,flying,boss,rig}=e;
   e.stagger=max(0,e.stagger-dt);e.armorDelay-=dt;e.recovery-=dt;e.nav-=dt;e.breath-=dt;
   if(!e.stagger&&e.action==='stagger')e.action='';
   if(!e.stagger&&e.stun<=0&&e.breath<0&&!e.action){
     voice(e,'idle');e.breath=3.7+R()*4.6
   }
   if(e.nav<=0){
      e.nav=.097+R()*.044;e.clear=sight(pos,s.p,s.lock,rig.height*.61,1.3);
      e.pathing=!flying&&pos.y<.36&&(!e.clear||d>5&&!sight(pos,s.p,s.lock,.38,.38));
      if(e.pathing)route(pos,s.p,e.waypoint)
   }
   let heading=e.pathing?Math.atan2(e.waypoint.x-pos.x,e.waypoint.z-pos.z):angle;
   if(!e.action&&e.delay<=0&&e.stun<=0&&e.clear&&(flying||!e.vy)&&d<(flying||boss?43:20)){
     let choice=choose(e,d,Y);
     if(choice==='charge'&&e.pathing)choice=d<12&&!underpass(s.p.x,s.p.z)?'leap':'';
     if(choice)beginMove(e,choice,angle,d)
   }
   if(e.attack){
      e.before=e.attack;e.attack+=dt/e.wind;
      if((e.action==='sweep'||e.action==='volley'||e.weaver&&e.action==='hex'||reaper.clips[e.action]?.arc)&&e.attack<.36)e.lockAngle=angle;
      heading=e.lockAngle
   }
   const turn=T.MathUtils.clamp(Math.atan2(sin(heading-rig.root.rotation.y),cos(heading-rig.root.rotation.y)),-dt*(boss?3.25:5.8),dt*(boss?3.25:5.8));
   if(e.stun<=0)rig.root.rotation.y+=turn;
   const a=e.attack,act=e.action;
   let sp=(e.hound?7.83:e.weaver?3.84:flying?4.72:boss?4.35:4.96+s.stage*.26)*[.89,1,1.1][skill];
   let toward=(flying||e.weaver)&&e.clear?T.MathUtils.clamp((d-13)*.23,-.9,1):e.pathing?1:T.MathUtils.clamp((d-(boss?3.4:2.15))*1.64,-.38,1);
   let side=flying?.76*e.side:e.weaver&&e.clear?.44*e.side:e.pathing?0:d>6?.22*sin(s.t*1.3+e.seed):0;
   if(e.weaver&&!e.pathing){
     // She moves in rushes and freezes between them, sometimes changing side.
     const beat=(s.t*.95+e.seed)%1.55,rush=.10+1.34*min(1,min(beat,1.02-beat)*11);
     if(beat<e.beat&&R()<.45)e.side=-e.side;
     e.beat=beat;toward*=max(.1,rush);side*=max(.1,rush)
   }
   if(a){
      toward=0;side=0;
      if(act==='charge'&&a>.51&&a<.87&&!e.didStrike)toward=(boss?27:23)/sp;
      if(act==='sweep'&&a>.385&&a<.56)toward=min(1.37,max(0,d-(boss?3:1.8)));
      // The Hound keeps its teeth in and drags backward. Everyone else steps into the second blow.
      if(act==='sweep'&&a>.81&&a<.935)toward=e.hound?-.22:.8;
      if(act==='guard')toward=.25;
      if(flying)side=act==='sunder'?0:.18*e.side
   }else if(e.recovery>0)toward*=.18;
   if(e.stun>0)toward=side=0;
   let vx=(sin(heading)*toward+cos(heading)*side)*sp,vz=(cos(heading)*toward-sin(heading)*side)*sp;
   for(const other of enemies)if(other!==e&&!other.dead&&abs(other.pos.y-pos.y)<2.05){
     const x=pos.x-other.pos.x,z=pos.z-other.pos.z,l=hypot(x,z);
     if(l>0&&l<(other.boss||boss?3.12:1.84)){vx+=x/l*3.6;vz+=z/l*3.6}
   }
   const x0=pos.x,z0=pos.z,bodyHeight=rig.height;
   const leap=act==='leap'&&a>=.19&&a<=.558;
   if(leap){
     const q=min(1,(a-.19)/.36),before=T.MathUtils.clamp((e.before-.19)/.36,0,1);
     const rise=(1-q)*e.origin.y+q*e.target.y+(e.apex??2.47)*4*q*(1-q);
     vertical(pos,rise-pos.y,e.body,bodyHeight,vessels.targets);
     vx=(e.target.x-e.origin.x)*(q-before)/dt;vz=(e.target.z-e.origin.z)*(q-before)/dt
   }
   const radius=e.body;
   const clips=cast[e.kind]?.clips,set=act==='leap'&&clips?.leap.marks.planted,planted=set&&a*e.wind>=set[0]&&a*e.wind<=set[1];
   if(!planted)move(pos,vx*dt,vz*dt,radius,s.lock,bodyHeight,vessels.targets);
   if(!planted&&!s.dash&&Y<rig.height-.42&&Y> -1.83){
     const gap=boss?2.81:flying?1.48:1.69,px=pos.x-s.p.x,pz=pos.z-s.p.z,len=hypot(px,pz);
     if(len>1e-5&&len<gap){
       const k=min(.19,gap-len)/len;
       move(pos,px*k,pz*k,radius,s.lock,bodyHeight,vessels.targets)
     }
   }
   // The footprint stays slim so that nothing snags on a corner. The rest of the body keeps
   // out of the scenery on its own: never pushed slower than it walks in.
   if(!planted)for(const [ahead,girth] of ROOM[e.kind]){
     const face=rig.root.rotation.y,q=clearance(pos.x+sin(face)*ahead,pos.y,pos.z+cos(face)*ahead,girth,bodyHeight,.1+.42*(ahead+girth),s.lock,shove);
     const len=hypot(q.x,q.z);
     if(len>.002){const k=min(1,dt*max(14,1.15*hypot(vx,vz))/len);move(pos,q.x*k,q.z*k,radius,s.lock,bodyHeight,vessels.targets)}
   }
   if(!planted&&e.hand){
     const [,wide,pace]=REACH[e.kind],swing=boss&&a?11:pace;
     for(let i=0;i<(boss&&a?2:1);i++){
       if(i)grip.copy(rig.muzzle).applyAxisAngle(UP,rig.root.rotation.y).add(pos);else e.hand.getWorldPosition(grip);
       const q=clearance(grip.x,grip.y-wide*.6,grip.z,wide,wide*1.2,0,s.lock,shove),len=hypot(q.x,q.z);
       if(len>.01){const k=min(1,dt*max(swing,1.15*hypot(vx,vz))/len);move(pos,q.x*k,q.z*k,radius,s.lock,bodyHeight,vessels.targets)}
     }
   }
   const walked=hypot(pos.x-x0,pos.z-z0);
   e.speed=min(1.18,walked/dt/sp);
   if(flying){
     const targetHeight=2.25+max(s.p.y*.63,floor(pos.x,pos.z,5))+.38*sin(s.t*1.83+e.seed)+(act==='sunder'?.7:0);
     vertical(pos,(targetHeight-pos.y)*min(1,dt*3.4),radius,bodyHeight,vessels.targets);
     if(!a&&e.speed<.15&&e.jump<0){e.side=-e.side;e.jump=.72}
   }else if(!leap){
     if(!a&&!underpass(pos.x,pos.z)&&e.jump<=0&&d>1.45&&!e.vy&&e.stun<=0&&(e.speed<.26&&toward>.5||Y>1.8&&d<6)){
       e.jump=1.48;
       if(e.weaver)e.spring=.17;else e.vy=16.84
     }
     // Eight legs fold before they throw her up.
     if(e.spring>0&&!a&&(e.spring-=dt)<=0)e.vy=16.84;
     const snap=e.vy===0?.159:0;
     e.vy-=dt*30;
     const contact=vertical(pos,e.vy*dt,radius,bodyHeight,vessels.targets,snap);
     if(contact){
       if(e.vy< -6){wetContact(pos,boss?2.2:1.5);weight.thump(pos,boss?.7:.34,boss?14:7)}
       e.vy=contact>0?-.01:0
     }
     if(clips){
       if(act==='charge'){
         if(!e.didStrike)for(const t of clips.charge.marks.steps){
           if(e.before*e.wind<t&&a*e.wind>=t){voice(e,'step');e.contact=true;weight.thump(pos,boss?.62:.3,boss?15:7)}
         }
       }else if(!e.vy&&!a){
         e.strideDistance+=walked;
         if((e.foot-=walked)<=0){voice(e,'step');e.contact=true;e.foot+=e.stride;if(boss)weight.thump(pos,.40,12)}
       }
     }else if(!e.vy&&(e.foot-=walked)<=0){
       voice(e,'step');e.contact=true;e.foot=e.stride*(act==='charge'?1.84:1)
     }
   }
   if(a)resolve(e,d,Y,angle);
   if(act==='charge'&&a>.54&&a<.83&&!e.didStrike&&walked<dt*1.5&&d>2.47){
      snd.play('thud',pos);weight.thump(pos,boss?.95:.6,boss?18:11);fx.burst(pos,'fire',17);stagger(e,1.07)
   }
   e.open=!!(e.stagger||e.recovery>0||e.attack>.27&&e.attack<.55&&!e.guard);
   if(s.dash>0&&d<(boss?2.12:1.63)&&abs(Y)<2&&e.ram!==s.ram){
      e.ram=s.ram;hit(e,91,e.center,false,s.boost,true);
      if(!e.dead&&!boss)stagger(e,.52)
   }
 }
 // The body walks out of the wound on its own feet. It can be hit as soon as the chest is through.
function walkOut(e,dt){
  const {rig,pos,gate:g,boss,entry,home}=e,k=g.spec;
  e.arrival=e.dead?0:max(0,e.arrival-dt);
  const t=k.walk[1]-e.arrival,z=emerge(k,t,g.gap),walked=e.cue?max(0,z-g.body):0;
  if(!e.arrival){
    if(!e.dead)pos.copy(home);
    e.strideDistance=entry.strideDistance;e.foot=entry.foot;e.speed=0;e.veiled=false;
    rig.root.visible=e.shade.visible=true;rig.leave();fx.shut(g);snd.play('seal',e.wound);return false
  }
  if(t<k.walk[0]*.6)return true;
  g.body=z;rig.root.visible=true;rig.follow(g);
  pos.copy(home).addScaledVector(g.way,z-g.gap);if(e.flying)pos.y+=.14*sin(t*2.6)*(1-t/k.walk[1]);
  if(!e.cue){e.cue=1;weight.thump(e.wound,boss?.85:.45,boss?20:12)}
  if(e.cue<2&&z>-.55){e.cue=2;voice(e,'spawn')}
  if(e.veiled&&z>.22){e.veiled=false;rig.shadow(true)}
  const q=T.MathUtils.clamp(z/g.gap,0,1);
  e.shade.visible=q>0;e.shade.position.set(pos.x,floor(pos.x,pos.z,pos.y)+.027,pos.z);e.shade.scale.setScalar((boss?5.5:2.82)*q);
  if(!e.flying){
    entry.strideDistance+=walked;
    if((entry.foot-=walked)<=0){entry.foot+=e.stride;if(z>-.4){voice(e,'step');wetContact(pos,boss?1.21:.76);if(boss)weight.thump(pos,.5,14)}}
  }
  entry.time=s.t;entry.age=t;entry.speed=min(1,walked/dt/(boss?2.4:3.2));entry.distance=pos.distanceTo(s.p);
  entry.targetYaw=Math.atan2(s.p.x-pos.x,s.p.z-pos.z);entry.targetY=s.p.y+1.42;e.hurt=entry.hurt=max(0,e.hurt-dt*4.8);
  rig.update(dt,entry);
  e.weak.copy(rig.weak).applyEuler(rig.root.rotation).add(pos);e.head.copy(rig.head||rig.weak).applyEuler(rig.root.rotation).add(pos);
  e.center.copy(pos);e.center.y+=rig.height*.54;
  return true
}
function enemy(e,dt){
  const {rig,pos,boss,flying}=e;
  if(e.arrival>0&&walkOut(e,dt))return;
  rig.settle(dt);
  e.hurt=max(0,e.hurt-dt*4.8);e.stun-=dt;e.age+=dt;e.delay-=dt;e.jump-=dt;e.pain-=dt;
  const dx=s.p.x-pos.x,dz=s.p.z-pos.z,d=hypot(dx,dz)||.01,angle=Math.atan2(dx,dz),Y=s.p.y-pos.y;
  if(e.dead){
    e.deathTime+=dt;
    e.dead=min(1,e.deathTime/3.18);
    if(e.flatDeath&&!e.knees&&e.deathTime>=cast[e.kind].clips.death.marks.knees){
      e.knees=true;snd.play('knees',pos);wetContact(pos,boss?1.5:.69)
    }
    if(!e.thud&&e.deathTime>=e.fallDelay){
      e.thud=true;const spot=pos.clone().addScaledVector(e.impulse,.71);spot.y=e.groundY;
      snd.play('thud',spot);fx.burst(spot,'flesh',12);fx.splat(spot,.8,e.impulse);wetContact(spot,boss?2.4:1.45)
    }
  }else stepAI(e,dt,d,Y,angle);
  e.shade.position.set(pos.x,floor(pos.x,pos.z,pos.y)+.027,pos.z);e.shade.scale.setScalar((boss?5.5:2.82)*(1-.36*e.dead));
   const pose=e.pose;
   pose.distance=d;pose.time=s.t;pose.age=e.age;pose.speed=e.speed;pose.seed=e.seed;
   pose.attack=e.attack;pose.action=e.action;pose.stagger=e.stagger/(e.stunLength||1);
   pose.guard=e.guard;pose.open=e.open;pose.vy=e.vy;pose.targetY=s.p.y+1.42;pose.targetYaw=angle;
   pose.foot=e.foot;pose.enraged=e.enraged;pose.stepLength=e.stride*(e.action==='charge'?1.84:1);
   pose.dead=e.dead;pose.hurt=e.hurt;pose.impulse=e.impulse;pose.deathTime=e.deathTime;
   pose.wind=e.wind;pose.brace=e.spring>0;
   if(cast[e.kind]){
     pose.flatDeath=e.flatDeath;pose.didStrike=e.didStrike;
     pose.stunTime=(e.stunLength||0)-e.stagger;pose.strideDistance=e.strideDistance
   }
   pose.groundY=e.groundY;rig.update(dt,pose);
   if(e.release){
     e.release=false;
     if(!e.dead&&e.attack)release(e)
   }
  if(e.contact){
    e.contact=false;
    const f=rig.feet?.[rig.plantedIndex];
    wetContact(f?sole.copy(f).applyAxisAngle(UP,rig.root.rotation.y).add(pos):pos,(boss?1.21:.76)*(e.action==='charge'?1.42:1))
  }
  // The breech glows and spits before every shell.
  if(boss&&e.action==='volley'&&!e.dead){
    const shots=(e.enraged?cast.titan.clips.barrage:cast.titan.clips.volley).marks.shots,t=e.attack*e.wind,due=shots.find(x=>x>t);
    if(due&&due-t<.5&&(e.stoke=(e.stoke||0)+dt)>.045){e.stoke=0;fx.plume(muzzleOf(e),'flame',.30+.5*(1-(due-t)/.5))}
  }
  if(flying&&(e.attack||e.stare?.on))stareDown(e,dt);
  sway(e,dt);
  if(rig.eyes)fx.gaze(e,rig,dt);
  e.weak.copy(rig.weak).applyEuler(rig.root.rotation).add(pos);
  e.head.copy(rig.head||rig.weak).applyEuler(rig.root.rotation).add(pos);
  e.center.copy(pos);e.center.y+=rig.height*.54;
 }

 const moveInput=new V(),gunPose={worldCam:cam};let thumb={x:0,y:0,pace:0};
 const timers=['inv','cool','flash','hit','switching','chain','dash'];
 function direction(){
  // A thumb stick gives any heading. Its reach scales walking speed only, never a dash.
  if(thumb.pace)return moveInput.set(thumb.x,0,thumb.y).applyAxisAngle(UP,s.yaw);
  let fw=+!!keys.KeyW-+!!keys.KeyS,side=+!!keys.KeyD-+!!keys.KeyA;
  return moveInput.set(side,0,-fw).applyAxisAngle(UP,s.yaw).normalize()
 }
 function press(k){
   keys[k]=true;
   // The hook is parked. No key or button sends this action. Map one to 'Hook' to bring it back.
   if(k==='Hook'){
     look(0);rope.fire();return
   }
   if(k==='Space'&&s.hook){
     rope.release();s.v.y=max(9.95,s.v.y+4.2);s.grounded=false;s.jumps=max(1,s.jumps);
     s.coyote=0;snd.play('jump');return
   }
   if(k==='Space'&&(s.grounded||s.jumps<2)){
     s.v.y=10.65;s.grounded=false;s.jumps++;s.coyote=0;snd.play('jump')
   }
   if((k==='ShiftLeft'||k==='ShiftRight')&&s.dashes>=1&&s.dash<=0){
    rope.release(false);s.coast=0;s.boost.copy(direction());if(!s.boost.lengthSq())s.boost.set(-sin(s.yaw),0,-cos(s.yaw));
    s.dash=.155;s.dashes-=1;s.ram=s.t;s.v.y=max(0,s.v.y*.4);snd.play('dash')
   }
   if(k==='Digit1')change(0);if(k==='Digit2')change(1);if(k==='KeyQ')change(1-s.weapon);
 }
 function look(dt){
  let {p,yaw,pitch}=s,b=s.bob;
  const strafe=(s.v.x*cos(yaw)-s.v.z*sin(yaw))/9.35;
  s.strafe=T.MathUtils.clamp(strafe,-1,1);
  cam.position.set(p.x+s.shake*.66*sin(s.t*168),p.y+1.64+sin(b)*.037*s.speed+s.shake*.78*sin(s.t*135),p.z+s.shake*.58*cos(s.t*141));
  cam.rotation.set(pitch+s.kick,yaw,-.019*s.strafe+s.shake*.4*sin(s.t*124),'YXZ');
  weight.apply(cam,yaw);
  cam.updateMatrixWorld();cam.getWorldDirection(aim);
 }
 function tick(dt){
   s.t+=dt;s.elapsed+=dt;clock+=dt;
   s.regen=max(0,s.regen-dt);
   if(s.regen)mending=false;
   else if(s.hp<s.full&&s.alive){
     if(!mending){mending=true;snd.play('mend')}
     s.hp=min(s.full,s.hp+18.5*dt)
   }
   s.coast=max(0,s.coast-dt);s.hookCD=max(0,s.hookCD-dt);
   s.pickupFlash=max(0,s.pickupFlash-3.2*dt);
   for(const k of timers)s[k]=max(0,s[k]-dt);
   if(!s.chain)s.combo=0;
   s.dashes=min(2,s.dashes+dt*.83);s.hurt=max(0,s.hurt-dt*1.72);
   if(!s.weapon||!fire||s.charge<3)s.charge=min(100,s.charge+dt*12);
   const k=32;
   s.bend=(s.bend||0)+dt*(-2*.84*k*(s.bend||0)-k*k*s.kick);
   s.kick+=s.bend*dt;s.shake*=Math.exp(-dt*14);weight.tick(dt);
   const goal=direction();rope.tick(dt,goal);goal.multiplyScalar(9.35*(thumb.pace||1));
   if(s.dash>0)goal.copy(s.boost).multiplyScalar(33);
   let ease=s.dash>0?1:1-Math.exp(-dt*(s.grounded?25:11));
   let {v,p}=s;
   if(!s.hook?.attached){
     if(s.coast>0&&!s.grounded){
       const drag=Math.exp(-.54*dt);v.x=v.x*drag+goal.x*dt*2.26;v.z=v.z*drag+goal.z*dt*2.26
     }else {v.x+=(goal.x-v.x)*ease;v.z+=(goal.z-v.z)*ease}
   }
   const door=s.gate;
   let stop=s.lock;
   if(door){
     const age=s.t-door.t;
     if(!door.brake&&age>(door.open?.57:.18)){door.brake=true;snd.play('gateStop',door.point)}
     if(door.open&&abs(abs(p.x)-door.x)<1.7){
       const lane=16*T.MathUtils.clamp(Math.round(p.z/16),-1,1);
       if(abs(p.z+v.z*dt-lane)+.45>aperture(door,s.t)&&
         (door.x<38?1:-1)*(p.x*door.side-door.x)<0)stop=door.x<38?0:62*door.side
     }
     if(age>(door.open?1.03:.705))s.gate=null
   }
   move(p,v.x*dt,v.z*dt,.396,stop,1.82,s.dash?null:vessels.targets,v,s.grounded?.295:.065);
   if(s.travel&&s.wing&&p.x*s.wing< -29.29){p.x=-s.wing*29.29;v.x=0}
   vessels.tick(dt);
   if(s.dash)vessels.collide(p,.396,true,o=>detonate(o,s.boost));
   v.y-=dt*(s.dash>0?1.6:27);
   const plane=vertical(p,v.y*dt,.396,1.82,vessels.targets,s.grounded?.18:0),ground=p.y;
   if(plane<0){
     if(!s.grounded&&v.y< -6){s.shake=.026;snd.play('land');wetContact(p,min(1.65,-v.y*.094))}
     s.jumps=0;s.grounded=true;s.coyote=.085;v.y=0
   }else {
     if(plane>0)v.y=min(0,v.y);
     s.grounded=false;s.coyote-=dt;if(s.coyote<0&&s.jumps===0)s.jumps=1
   }
   s.speed=min(1,hypot(v.x,v.z)/9.35);
   if(s.grounded){
    s.bob+=s.speed*dt*14;s.step-=dt*s.speed;
    if(s.step<=0&&s.speed>.15){
      snd.play(ground>1.2?'stepGrate':abs(p.x)>28?'stepDry':'step');s.step=.31;s.boot=-(s.boot||1);
      wetContact(sole.set(p.x+s.boot*.145*cos(s.yaw),ground,p.z-s.boot*.145*sin(s.yaw)),s.dash?.9:.48)
    }
   }
   look(dt);
   expand(dt);zones.tick(s,dt);burnVenom(dt);
   if(fire&&s.cool===0&&s.switching===0)shoot();
   for(let i=bolts.length-1;i>=0;i--){
    let b=bolts[i],o=b.mesh.position;
    if(b.quills){if(!fly(b,p,dt))destroy(bolts,i);continue}
    missileRay.set(o,vel.copy(b.v).normalize());
    const distance=b.v.length()*dt,wall=trace(o,vel,distance,s.lock);
    const touch=vessels.probe(missileRay,wall?.distance??distance);
    if(touch){detonate(touch.o,vel);destroy(bolts,i);continue}
    b.t-=dt;if(b.g)b.v.y-=b.g*dt;
    if(b.arc)b.mesh.scale.x=width(b.arc,5-b.t);
    const cover=b.arc&&!wall&&clipped(b,distance);
    o.addScaledVector(vel,wall?.distance??distance);
    // A near miss is felt too, once.
    if(!b.felt&&hypot(p.x-o.x,p.y+1.1-o.y,p.z-o.z)<2.3){b.felt=true;weight.jar(b.shell?.7:b.venom?.38:.6)}
    const contact=!wall&&!cover&&(b.arc?hitsArc(b,p,distance):hypot(p.x-o.x,p.z-o.z)<.835&&o.y>p.y-.18&&o.y<p.y+2.04);
    if(b.shell){
      if(contact||wall||solid(o.x,o.y,o.z,s.lock)||b.t<0){burst(b,o,contact,wall);destroy(bolts,i)}
      continue
    }
    if(b.venom){
      if(contact||wall||solid(o.x,o.y,o.z,s.lock)||b.t<0){splash(b,o,contact,wall);destroy(bolts,i)}
      continue
    }
    if(contact||cover||wall||solid(o.x,o.y,o.z,s.lock)||b.t<0){
      if(contact)damage(18,o);
      snd.play('rupture',o);
      fx.impact(o,b.v,contact,wall?normal.set(wall.nx,wall.ny,wall.nz):null);
      if(!contact&&wall&&abs(wall.ny)>.8)wetContact(o,.81);
      destroy(bolts,i)
    }
   }
   for(let i=enemies.length-1;i>=0;i--){
    let e=enemies[i];enemy(e,dt);if(e.dead>=1)destroy(enemies,i)
   }
   for(let i=supplies.length-1;i>=0;i--){
    let a=supplies[i],o=a.mesh.position;
    if(a.type==='ammo'){
      magnet.copy(p);magnet.y+=1.03;
      const dist=o.distanceTo(magnet);
      if(!a.magnet){
        o.y=a.h+cellLift(a.lift,dist)+.071*sin(s.t*3.68+a.home.x);
        if(s.ammo>=24&&s.charge>=99.9||dist>6.6||!sight(o,magnet,s.lock))continue;
        a.magnet=.001;a.mesh.userData.grounded=false
      }
      a.magnet=min(1,a.magnet+dt*3.14);
      // Chase a moving player without teleporting through cover. If the
      // line breaks, set the orb down at its original supply point.
      if(!sight(o,magnet,s.lock)){
        a.magnet=0;o.copy(a.home);a.mesh.userData.grounded=true;a.mesh.scale.setScalar(1);continue
      }
      o.lerp(magnet,1-Math.exp(-dt*(4.6+28*a.magnet*a.magnet)));
      a.mesh.scale.setScalar(1-.74*a.magnet);
      // Keep the shrinking cell above the crest on its way to the player.
      o.y=max(o.y,groundHeight(o.x,o.z,o.y)+.36*a.mesh.scale.x+.04);
      if(dist>.67||a.magnet<.16)continue;
      s.ammo=min(24,s.ammo+6);s.charge=100;s.pickupFlash=1;
      fx.collect(o);snd.play('flux');destroy(supplies,i)
    }else{
      o.y=a.h+a.lift+.032*sin(s.t*2.75+o.x);a.mesh.rotation.y+=dt*.79;
      if(s.armor<75&&hypot(o.x-p.x,o.z-p.z)<1.68&&abs(o.y-p.y-.82)<1.88){
        s.armor=min(75,s.armor+30);snd.play('pickup');destroy(supplies,i)
      }
    }
   }
   if(!s.alive)return;
   if(s.travel){
    let target=stations[s.stage+1],x=abs(p.x);
    if(x<30||x>46||x>35&&x<41)s.routeZ=16*T.MathUtils.clamp(Math.round(p.z/16),-1,1);
    if(target===0?x<18.4:Math.sign(p.x)===Math.sign(target)&&x>50.1){
      const side=s.wing;while(supplies.length)destroy(supplies,0);begin(s.stage+1);gateEvent(side,false)
    }
   }else if(spawned<s.total){
    let alive=0;if(clock>=spawnAt)for(const e of enemies)if(!e.dead)alive++;
     if(clock>=spawnAt&&alive<(s.stage>=3?3:2)){
      spawn(waves[s.stage][spawned++]);spawnAt=clock+(intervals[s.stage][spawned-1]||4.1)
    }
   }else if(enemies.every(e=>e.dead&&e.deathTime>(s.stage===4?1.6:.49))){
    while(bolts.length)destroy(bolts,0);
    if(s.stage===4){s.alive=false;snd.play('victory');end(true);return}
    s.travel=true;s.danger=0;s.wing=Math.sign(stations[s.stage+1]||stations[s.stage]);gateEvent(s.wing,true);s.lock=null;s.ammo=min(24,s.ammo+8);s.charge=100;
    zones.clear();calm();s.venom=0;snd.play('clear');snd.omen?.(kinds[waves[s.stage+1][0]],stations[s.stage+1])
   }
 }
 function advance(dt){
  if(slow>0){slow-=dt;dt*=.3}
  let n=Math.max(1,Math.ceil(dt*120));for(let i=0;i<n&&s.alive;i++)tick(dt/n);
   const g=gunPose;
   g.time=s.t;g.weapon=s.weapon;g.charge=s.charge/100;g.speed=s.speed;g.grounded=s.grounded;
   g.vy=s.v.y;g.dash=s.dash/.155;g.lookX=dx;g.lookY=dy;g.strafe=s.strafe;g.spray=s.spray;
   g.step=s.step;g.forward=(-s.v.x*sin(s.yaw)-s.v.z*cos(s.yaw))/9.35;
   g.hurt=s.hurt;g.impactYaw=s.damageDir+s.yaw;g.hp=100*s.hp/s.full;g.held=fire;gun.update(dt,g);
  dx=dy=0;
  let flash=s.flash/(s.weapon?.077:.118);
  lights.muzzle.color.set(s.weapon?0xcfe0ff:0xff9a35);lights.flash.color.copy(lights.muzzle.color);
  flash*=flash;
  lights.muzzle.intensity=flash*(s.weapon?1.18:3.47);lights.flash.intensity=flash*(s.weapon?44:330);
  lights.flash.position.copy(cam.position).addScaledVector(aim,1.46);
  rope.draw();snd.condition(s.alive?100*s.hp/s.full:100);snd.listener(cam,dt);fx.aim(bore(from));fx.update(dt,s.t,bolts)
 }
 // First-use projectiles and transparent effects have their own shader variants.
 // Submit them once during weapon warmup without advancing any combat clock.
 function prepareEffects(){
   fx.quills.lodge({p:new V(-1.3,1.3,9),d:new V(0,0,-1),spin:0,size:.5});const shell=fx.shell(new V(1.3,1.3,9),new V(0,0,1)),glob=fx.glob(new V(.6,1.5,9),1);
   for(const z of [7,6.4])fx.ray(s,new V(2,1.6,9),new V(2,.02,z),1,UP,.02,1);fx.rise(new V(-2,.02,7),0);
   zones.pool(new V(1,0,7),1.4,2);
   const wave=fx.arc(new V(0,1.4,8),new V(0,0,1),reaper.clips.cutBack.arc);
   rope.warm();const gate=fx.arrive(new V(0,0,6),0,'reaper',1.3);gate.tear.z=1;gate.u.grow.value=gate.u.spread.value=1;
   const kit=['ammo','shield'].map((type,i)=>fx.supply(type,new V(i-1,.4,6)));
   zones.add({},new V(0,0,8),2.75,1);zones.add({},new V(2,0,8),1,1);zones.tick(s,.22);
   zones.add({},new V(0,0,5),2.5,.01,0,'spikes');zones.tick(s,.02);zones.tick(s,.2);
   fx.wave.start(new V(0,.08,7));fx.wave.reach(2);
   for(const kind of ['metal','stone','flesh'])vessels.scatter(new V(0,1,7),kind,2);vessels.tick(.001);
   return ()=>{rope.clear();fx.clear();calm();vessels.reset();zones.clear();s.danger=0;scene.remove(shell,glob,wave,...kit)}
 }
 return {s,weight,keys,enemies,bolts,zones,supplies,vessels,prepareEffects,reset,cleanup,advance,press,clearInputs,trigger(x){fire=x},steer(x){thumb=x},
  mouse(x,y){dx+=x;dy+=y;s.yaw-=x;s.pitch=T.MathUtils.clamp(s.pitch-y,-1.47,1.47)}}
}
