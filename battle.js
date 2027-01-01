import {outward} from 'atlas';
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
import {makeScrap} from 'scrap';
import {GATE,TEAR,emerge} from 'breach';
import {floor,move,solid,underpass,clearance} from 'terrain';
import {route,sight,footing,groundEffects} from 'tactics';
import {makeKit,HUE} from 'gains';
import {makeRun} from 'run';
import {gland} from 'organs';
const V=T.Vector3,UP=new V(0,1,0),R=Math.random,{min,max,abs,sin,cos,hypot,PI}=Math;
const kinds={m:'reaper',s:'seer',h:'hound',w:'weaver',t:'titan'};
// Circles that cover the drawn body: distance ahead of the feet, then radius. Measured on the
// skin in motion. The narrowest passage between machines is 3.06 m, so none is wider than 1.5.
const ROOM={reaper:[[0,.98],[.5,.74]],hound:[[.72,.56],[-.55,.56]],weaver:[[0,1.38]],seer:[[0,.98]],titan:[[0,1.5],[.55,1.22]]},shove={};
// The long arm of these two swings well outside those circles, so the hand is followed as well.
// The Warden carries the gun in it, and the barrel goes on past the fingers when he strikes.
const REACH={reaper:['hand-1',.36,6],titan:['hand-1',.52,5]},grip=new V();
// Skin and organs share one cut: the plane of the wound the body comes out of. What is still behind
// it only shows through the opening, darker the deeper it stands. Its depth is pressed against the
// plane, so it sorts in front of the painted throat and behind everything else.
export function createDemon(kind,strain,size=1){
 const rig=(kind==='hound'||kind==='weaver'?makeBeast:makeFiend)(kind,strain,size);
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
const initial=()=>({pace:1,haste:1,pouch:24,tough:1,heal:1,morsel:null,visor:[],signs:[],soak:0,venom:0,sear:0,dregs:0,p:new V(0,0,15),v:new V(),yaw:0,pitch:.016,grounded:true,jumps:0,dashes:2,boost:new V(),dash:0,weapon:0,ammo:18,charge:100,hp:100,full:100,regen:0,hook:null,hookCD:0,coast:0,pickupFlash:0,boot:1,armor:50,spray:0,inv:0,hurt:0,kick:0,bend:0,shake:0,cool:0,switching:0,flash:0,hit:0,crit:false,kill:false,combo:0,chain:0,kills:0,score:0,t:0,bob:0,elapsed:0,step:0,speed:0,travel:false,lock:null,stage:0,plate:75,vow:false,mark:null,note:null,veil:0,alive:true,cleared:0,damageDir:0,danger:0,coyote:.1,autoAim:false});
export function battle(scene,cam,gun,lights,fx,mat,snd,end,level){
 const s=initial(),enemies=[],bolts=[],supplies=[],keys={},shadowGeo=new T.PlaneGeometry(1,1),aim=new V(),ray=new T.Ray(),sphere=new T.Sphere(),ix=new V();
 const WARDEN={life:5200,iron:3000,down:1.6,raw:1.3,fall:5.4,rise:1.05,bear:.30,pace:[5.4,7.2],wrath:1.22};
 const zones=groundEffects(scene,mat,damage,fx,snd,(...a)=>vessels.scatter(...a),()=>poison(1.6),(...a)=>weight.thump(...a),(...a)=>weight.drone(...a)),weight=makeImpact(s);
 const prints=scene.userData.footfalls, sole=new V();
 function wetContact(p,strength){
   if(prints&&outward(p.x,p.z)<29.85&&p.y<4.36){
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
   const p=o.p.clone();p.y+=.9;loose.blast(p,115,9);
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
 let spawned=0,dx=0,dy=0,slow=0,calmer=0,fire=false,skill=1;
 const kit=makeKit(s,cue),loose=level.loose,shoved=new V();
 // An upgrade did its work. It is seen at the crosshair and heard, always the same way.
 function cue(tune,id){const o=s.signs.find(o=>o.id===id);if(o)o.used=s.t;if(s.proc>.72)return;s.proc=1;s.procTone=HUE[id];snd.play('proc',null,{tune})}
 // Fixed things that break: splinters and dust where they stood, and a crash as heavy as they were.
 loose.onfall((f,p)=>{
   if(!p)return;const {s:b}=f,c=new V(b.x,b.base+b.top*.5,b.z),dir=c.clone().sub(p).setY(.25).normalize(),big=b.top>2?1:0;
   vessels.scatter(c,'metal',big?20:12,dir,1.05);for(let i=0;i<3+2*big;i++)fx.plume(new V(b.x+(R()-.5)*2*b.w,b.base+b.top*R(),b.z+(R()-.5)*2*b.d),'dust',1+.5*big,dir);fx.burst(c,'spark',10,dir);
   snd.play('break',c,{tune:big?.72:.95,gain:.9});snd.play('crate',c,{tune:.7,gain:1});weight.thump(c,big?.5:.3,14)
 });
 // A heavy thing in full flight hurts whoever it meets, and throws them off their feet. Never the player.
 const hail=(o,v)=>{
   for(const e of enemies){
     if(e.dead||e.veiled||o.struck?.has(e)||hypot(e.center.x-o.p.x,e.center.z-o.p.z)>e.body+o.flat+.35||abs(e.center.y-o.p.y)>e.rig.height*.62)continue;
     (o.struck||=new Set()).add(e);const n=min(75,v*Math.sqrt(o.mass)*1.15),dir=o.v.clone().normalize();o.v.multiplyScalar(.3);
     hit(e,n,o.p.clone(),false,dir,true,true);snd.play('thud',o.p,{gain:.9,tune:.9});if(!e.dead&&!e.boss&&!e.stagger&&n>26&&e.armorDelay<=0)stagger(e,.84)
   }
 };
 loose.listen((voice,p,k,mass)=>snd.play(voice,p,{gain:k,tune:max(.7,1.25-.012*mass)}));
 function clearInputs(){for(let k in keys)keys[k]=false;fire=false;dx=dy=0}
 function destroy(a,i){let e=a[i];if(e.rig){scene.remove(e.rig.root,e.shade);e.rig.dispose()}else scene.remove(e.mesh);a.splice(i,1)}
 function cleanup(){run.stop();rope.clear();snd.condition(100);snd.omen?.();for(let a of [enemies,bolts,supplies])while(a.length)destroy(a,0);fx.clear();zones.clear();surges.length=0;scrap.clear();vessels.reset();clearInputs();gun.reset();lights.muzzle.intensity=lights.flash.intensity=0;calm()}
 function drop(type,x,z,y){
   // The batch holds 32 cells. Past 26 the farthest one makes room.
   if(type==='ammo'){let n=0,far=-1,k=-1;supplies.forEach((a,i)=>{if(a.type!=='ammo')return;n++;const d=hypot(a.home.x-s.p.x,a.home.z-s.p.z);if(d>far){far=d;k=i}});if(n>26)destroy(supplies,k)}
   const h=groundHeight(x,z,y??0),lift=pickupLift(type,x,z);
   const mesh=fx.supply(type,new V(x,h+lift,z));
   supplies.push({type,mesh,h,lift,home:mesh.position.clone(),magnet:0})
 }
 // Every run starts whole, on the map it is given.
 function reset(level_=1,seed){
   cleanup();skill=level_;spawned=0;
   Object.assign(s,initial());s.lock=null;s.hp=s.full=VIGOR[skill];weight.clear();slow=calmer=0;
   run.start();look(0)
 }
 // Upgrade: a heavy landing. It hardly hurts. It makes room.
 function quakeStep(speed){
   const o=s.p.clone(),reach=kit.at('fall');o.y+=.1;loose.blast(o,60,6);cue(.7,'fall');fx.burst(o,'fire',26);snd.play('thud',o);snd.play('boom',o);weight.jar(.6);vessels.scatter(o,'stone',12,null,.9);
   for(const e of enemies){
     if(e.dead||e.veiled)continue;const x=e.pos.x-o.x,z=e.pos.z-o.z,d=hypot(x,z);
     if(d<reach&&abs(e.pos.y-o.y)<3){hit(e,40,e.center.clone(),false,new V(x,.6,z).normalize(),true);if(!e.dead&&!e.boss){stagger(e,.95);e.thrown=new V(x,0,z).normalize().multiplyScalar((23+5*kit.level.fall)*(1-.4*d/reach))}}
   }
 }
 // `size` under 1 makes one of the young: the same creature, smaller, weaker and with a higher voice.
 const YOUNG={hp:.34,blow:.5};
 // A carrier: glands on its shoulders that glow in the colour of what they give. It is a little harder to
 // bring down. They fall with it, and whoever walks over them has them.
 const PERCH={reaper:[-.53,.47,.02,.26,.50,.48,-.02,.74],hound:[.02,.68,-.16,.30],weaver:[.02,.64,-.10,.38]};
 function burden(e,id){if(!PERCH[e.kind])return false;e.bit=id;e.max*=1.25;e.hp*=1.25;return true}
 function wearGlands(e,dt){
   if(!e.sac){const [x,y,z,k,x2,y2,z2,k2]=PERCH[e.kind];e.sac=gland(e.bit,mat);e.sac.k=0;e.sac.mesh.position.set(x,y,z);e.sac.mesh.rotation.set(-.3,e.seed,0);e.rig.chest.add(e.sac.mesh);
     // On two legs the head hides one shoulder, so a smaller one grows on the other.
     if(k2){const twin=gland(e.bit,mat).mesh;twin.position.set(x2-x,y2-y,z2-z).applyQuaternion(e.sac.mesh.quaternion.clone().invert()).divideScalar(k);twin.scale.setScalar(k2);e.sac.mesh.add(twin)}}
   e.sac.k=min(1,e.sac.k+dt*2.4);const b=max(0,sin(s.t*5+e.seed))**4;e.sac.mesh.scale.setScalar(PERCH[e.kind][3]*e.sac.k*(1+.10*b));e.sac.beat.value=.9+.9*b;e.sac.halo.scale.setScalar(4.2+1.2*b)
 }
 function spill(id,p,dir){
   const o=gland(id,mat),h=groundHeight(p.x,p.z,p.y);o.mesh.position.copy(p);o.mesh.scale.setScalar(.24);scene.add(o.mesh);
   supplies.push({type:'bit',id,mesh:o.mesh,beat:o.beat,h:Number.isFinite(h)?h:floor(p.x,p.z,p.y),home:p.clone(),v:new V(dir?dir.x*1.5:0,4.6,dir?dir.z*1.5:0),age:0,magnet:0});snd.play('gib',p,{tune:1.35,gain:.6})
 }
 // It falls, lies there pulsing just over the floor, and comes to whoever is near.
 function morsel(a,i,dt){
   const o=a.mesh.position;a.age+=dt;const b=max(0,sin(s.t*4.4+a.home.x))**4;a.beat.value=1+b;a.mesh.rotation.y+=dt*1.1;
   magnet.copy(s.p);magnet.y+=.9;const dist=o.distanceTo(magnet);
   if(a.age>.45&&dist<(a.magnet?7:3.6)&&sight(o,magnet,s.lock)){
     a.magnet=min(1,a.magnet+dt*3);o.lerp(magnet,1-Math.exp(-dt*(3+26*a.magnet*a.magnet)));a.mesh.scale.setScalar(.24*(1-.6*a.magnet));
     if(dist<.75){kit.feed(a.id);s.pickupFlash=1;fx.burst(o,'gib',8,UP);snd.play('pickup');snd.play('gib',null,{tune:1.5,gain:.4});destroy(supplies,i)}
     return
   }
   a.magnet=0;a.v.y-=15*dt;const rest=a.h+.42;
   if(!solid(o.x+a.v.x*dt,o.y,o.z+a.v.z*dt,s.lock)){o.x+=a.v.x*dt;o.z+=a.v.z*dt}
   o.y+=a.v.y*dt;if(o.y<=rest){if(a.v.y<-2)fx.splat(back.set(o.x,a.h+.02,o.z),.5,UP);o.y=rest;a.v.set(0,0,0)}
   a.mesh.scale.setScalar(.24*(1+.09*b))
 }
 function spawn(code,at,power=1,size=1){
  const flying=code==='s',boss=code==='t',hound=code==='h',weaver=code==='w',kind=kinds[code];
  const small=size<1,rig=createDemon(kind,spawned++%3,size),pos=rig.root.position;pos.set(at.x,at.y,at.z);
  const body=(boss?1.15:flying?.68:hound?.87:weaver?1.03:.69)*size, stride=(boss?2.44:hound?1.25:weaver?1.12:1.78)*size;if(small)pos.pitch=1.24;
  move(pos,0,0,body,s.lock,rig.height,vessels.targets);
  rig.root.rotation.y=Math.atan2(s.p.x-pos.x,s.p.z-pos.z);
  // Under a low ceiling it starts as high as it fits, or the slab would throw it out of the room.
  if(flying){pos.y=at.y+.3;vertical(pos,2.2,body,rig.height)}
  let shade=new T.Mesh(shadowGeo,mat.shadow);shade.rotation.x=-PI/2;scene.add(rig.root,shade);
  const worth=[.82,1,1.16][skill]*power,hp=(boss?WARDEN.life:flying?480:hound?535:weaver?755:670)*worth*(small?YOUNG.hp:1);
  let e={rig,code,size,force:small?YOUNG.blow:1,iron:boss?WARDEN.iron*worth:0,plated:boss?WARDEN.iron*worth:0,loose:0,felled:false,last:'',again:'',wait:{},used:{},guards:false,lost:0,waiting:false,shade,pos,kind,pose:{floor},entry:{age:0,speed:0,attack:0,dead:0,hurt:0,foot:1.27,stepLength:stride,strideDistance:.51,floor:()=>e.home.y},body,stride,hound,weaver,arrival:GATE[kind].walk[1],veiled:true,cue:0,home:pos.clone(),guard:false,open:false,stagger:0,poise:0,recovery:0,armorDelay:0,action:'',turns:0,ranged:R()*8|0,past:'',strideDistance:.51,foot:1.27,breath:2.2,pain:0,nav:0,
    head:new V(),origin:new V(),target:new V(),waypoint:new V(),flying,boss,hp,max:hp,seed:R()*9,attack:0,stun:0,vy:0,age:0,hurt:0,dead:0,speed:0,delay:flying?.9:boss?.7:.55,side:R()<.5?-1:1,jump:0,center:new V(),weak:new V(),wind:.86,spring:0,beat:0};
  e.hand=REACH[kind]&&rig.root.getObjectByName(REACH[kind][0]);
  e.tip=new T.Vector2();e.tipV=new T.Vector2();rig.root.rotation.order='YXZ';
  e.entry.seed=e.seed;e.head.copy(rig.head).add(pos);e.weak.copy(rig.weak).applyAxisAngle(UP,rig.root.rotation.y).add(pos);e.center.copy(pos);e.center.y+=rig.height*.54;
  enemies.push(e);rig.root.visible=shade.visible=false;
  // The wound opens behind the spot, closer when a wall is in the way.
  const yaw=rig.root.rotation.y,way=new V(-sin(yaw),0,-cos(yaw)),wall=trace(new V(pos.x,pos.y+1.3,pos.z),way,4,s.lock),g=e.gate=fx.arrive(pos,yaw,kind,min(GATE[kind].gap,max(.6,(wall?.distance??9)-.3)));
  rig.enter(g);e.wound=new V(g.at.x,pos.y,g.at.z);pos.addScaledVector(way,g.gap+GATE[kind].deep);snd.play('tear',e.wound,MASS[kind]);return e
 }
 // Difficulty decides how much the marine can take and how hard everything hits. The attacks
 // keep one base value each.
 const VIGOR=[100,90,80],SEVERITY=[.62,1.15,1.45];
 function drain(a){
   const worn=s.armor,block=min(worn,Math.ceil(a*.68));s.armor-=block;if(worn>0&&!s.armor)snd.play('armorBreak');
   s.hp=max(0,s.hp-a+block);
   if(!s.hp){s.alive=false;clearInputs();snd.play('death');end(false)}
 }
 const wound=(n,p)=>damage(n,p);
 function damage(n,p){
   // A blow that the dash carried the player out of.
   if(s.inv>0||s.dash>0||!s.alive)return;
   s.regen=3.6/(.5+.5*s.heal);s.inv=.34;s.hurt=1;weight.struck(p,n);s.damageDir=Math.atan2(p.x-s.p.x,s.p.z-p.z);
   snd.play(s.armor>0?'hurtPlate':'hurt');drain(Math.round(n*SEVERITY[skill]*s.tough*run.fury))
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
   if(s.sear<=0){s.sear+=BEAT;snd.play('sear');s.dregs+=DOSE*SEVERITY[skill]*s.tough*run.fury;const n=Math.floor(s.dregs);s.dregs-=n;drain(n)}
 }
 // What the shot sounds like on this body. A raised guard is iron on anyone.
 function skinOf(e,dir){
   const yaw=e.rig.root.rotation.y;
   return e.iron>0||e.guard&&dir.x*sin(yaw)+dir.z*cos(yaw)<-.28?'Plate':e.kind==='weaver'?'Shell':''
 }
 // What one pellet does. All sixteen land on a body within six metres. Past that the cone is wider than it.
 const PELLET=12.4,CONE=.084,BOLT=16.75;
 // `echo` is a blow that came by way of an upgrade: it hurts, but it neither marks nor uses a mark.
 function hit(e,dmg,point,weak,dir,force=false,echo=false){
   if(e.dead||e.veiled)return;
   dmg=kit.deal(e,dmg,e.center.distanceTo(s.p),s.weapon,force||echo);
   const front=dir.x*sin(e.rig.root.rotation.y)+dir.z*cos(e.rig.root.rotation.y)<-.28;
   const block=e.guard&&front&&!force;
   const plated=front&&!e.open&&!weak&&!force;
   const plasma=s.weapon===1;
   if(block||plated&&e.action==='charge'){
     dmg*=plasma?.85:.26;
     if(!force&&(e.pain<=0||fx.roll()<.3))fx.glance(point,dir)
   }else if(e.open&&weak)dmg*=plasma?1.21:1.47;
   else if(plated)dmg*=plasma?.97:.84;
   e.rig.wound(point,dmg,weak&&point.distanceToSquared(e.weak)<point.distanceToSquared(e.head));
   const iron=e.iron>0;
   if(iron){kit.drink(min(dmg,e.iron));e.iron-=dmg;e.hurt=max(e.hurt,.4);wear(e,dir)}
   else{
     const down=e.felled&&e.stagger>WARDEN.rise;if(e.boss)dmg*=down?WARDEN.down:WARDEN.raw;kit.drink(min(dmg,max(0,e.hp)));e.hp-=dmg;e.hurt=1;
     // On his knees he bears so much and no more: then he gets up before his time.
     if(down&&e.hp<e.max*(1-WARDEN.bear))e.stagger=WARDEN.rise
   }
   if(!iron&&!e.stagger&&e.armorDelay<=0&&!force&&e.hp>0){
     e.poise+=dmg*(block&&plasma?3.5:plasma?1.25:weak?1:.79);
     if(e.poise>(e.boss?1050:(e.flying?204:244)*e.size))stagger(e,e.boss?.84:.94)
   }
   if(e.hp>0&&e.pain<=0&&!e.stagger){voice(e,block?'guard':'pain');e.pain=.41+R()*.34}
   if(!s.hit||weak)s.crit=weak;
   s.hit=.16;
   if(e.hp<=0){
     if(e.bit){e.sac?.mesh.removeFromParent();spill(e.bit,e.center,dir);e.bit=null}
     if(e.center.distanceTo(s.p)<5.5)s.spray++;
     e.dead=.00001;e.deathTime=0;e.impulse=dir.clone().normalize();e.groundY=floor(e.pos.x,e.pos.z,e.pos.y);e.fallDelay=Math.sqrt((.7+Math.max(0,e.pos.y-e.groundY))/11.5);s.kills++;kit.killed(s.crit&&!force&&!echo,s.weapon);run.killed(e);
     s.combo++;s.chain=7.5;s.kill=true;if(kit.level.blood)fx.gush(e.center,dir,1.4);
     if(cast[e.kind]){
       e.flatDeath=flatDeath(e.pos,e.rig.root.rotation.y,e.vy,floor,cast[e.kind].scale)&&
         !(e.action==='leap'&&e.attack>=.19&&e.attack<.55);
       if(e.flatDeath)e.fallDelay=cast[e.kind].clips.death.marks.chest
     }
     if(e.boss){calm();fx.burst(e.weak,'fire',110);snd.play('boom',e.pos);weight.jar(.9)}
     s.score+=(e.boss?2000:e.flying?175:100)*min(5,s.combo)+(weak?50:0);
     voice(e,'death');snd.play('gib',e.pos,MASS[e.kind]);fx.burst(e.center,'gib',63,dir);fx.splat(e.pos,1.25,dir);fx.plume(point,'gore',.93);slow=.046;
     fx.bleed(point,dir,180,weak);fx.gush(e.center,dir,e.boss?2.1:1.15);vessels.scatter(e.center,'flesh',e.boss?20:force?14:8,dir,force?1.1:.62);
     // Not every body carries shells. Whoever is nearly out finds them more often.
     if(e.boss||R()<(s.ammo<4?1:s.ammo<10?.65:.35))drop('ammo',e.pos.x,e.pos.z,e.pos.y);
   }else if(iron&&fx.roll()<.55)fx.glance(point,dir);
   else if(!block)fx.bleed(point,dir,dmg,weak);
   if(!block&&!e.flying&&fx.roll()<(plasma?.24:.13)*(scene.userData.fxDensity??1)||e.dead===.00001)spatter(point,dir,e.dead?1.5:weak?1:.72);
   rock(e,dir,block?dmg*.4:dmg);
  if(weak&&fx.roll()<.4)fx.burst(point,'fire',2);
 }
 // The Warden comes in iron. While it holds, every shot goes into it: first the plates of his arms come
 // off, then those of his legs. With the last of it he goes to his knees and lies open. What gets up again
 // has no armour: it is faster, hits harder, and bleeds more from every shot.
 function wear(e,dir){
   const stage=e.iron<=0?3:e.iron<e.plated/3?2:e.iron<e.plated*2/3?1:0;if(stage<=e.loose)return;
   e.loose=stage;const plates=e.rig.shed(stage);scrap.toss(plates,e.center,dir,stage===3?1.35:1);
   for(const {mesh} of plates){fx.burst(mesh.position,'spark',9);fx.burst(mesh.position,'gib',5,dir)}
   vessels.scatter(e.center,'metal',stage===3?22:9,dir,1.1);snd.play('break',e.center);snd.play('armorBreak');weight.jar(stage===3?1:.45);
   if(stage<3){voice(e,'pain');return}
   e.iron=0;e.stagger=e.attack=0;calm();e.impactFloor=null;stagger(e,WARDEN.fall);e.felled=true;e.enraged=true;e.delay=WARDEN.fall+.2;e.again='';
   slow=.16;snd.play('sunder',e.center,{tune:.7});snd.play('knees',e.pos);weight.blast(e.pos,1,26);fx.gush(e.center,dir,1.7);fx.burst(e.weak,'fire',40);s.kill=true
 }
 const scrap=makeScrap(scene,(p,k,size)=>{snd.play(size>.7?'thud':'lodge',p,{gain:.35+.65*k,tune:1.25-.4*min(1,size)});weight.thump(p,.25*k,8)});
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
 // The first body the current ray meets.
 function seek(origin,plasma,closest,skip=null){
   let target=null,crit=false;
   for(let e of enemies){
     if(e.dead||e.veiled||e===skip)continue;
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
   return {closest,target,crit}
 }
 function shoot(){
   const plasma=s.weapon===1;
   if(!plasma&&s.ammo<=0){snd.play('dry');change(1);return}
   if(plasma&&s.charge<3){snd.play('dry');if(s.ammo)change(0);return}
   if(plasma)s.charge-=3;else s.ammo--;
   s.cool=(plasma?.092:.82)/s.haste;s.flash=plasma?.077:.118;
   gun.fire(s.weapon);snd.play(plasma?'plasma':'shotgun');
   s.kick+=plasma?.007:.046;s.bend=plasma?.77:5.15;s.shake=plasma?.006:.034;
   const origin=cam.position;bore(from);
   s.crit=false;s.kill=false;
   let hits=0,skin='',stray=null;
   plume.copy(from).addScaledVector(aim,.1);
   fx.plume(plume,plasma?'ion':'gun',plasma?.31:.81,aim);
   if(!plasma)fx.muzzle(plume,aim);
   for(let i=0;i<(plasma?1:16);i++){
     let spread=CONE*Math.sqrt(i/16),ang=i*2.4+s.t;
     jitter.set(cos(ang)*spread,sin(ang)*spread,-1).normalize().applyQuaternion(cam.quaternion);
     ray.set(origin,jitter);let {closest,target,crit}=seek(origin,plasma,75);
     const wall=trace(origin,jitter,closest,s.lock);
     if(wall){target=null;closest=wall.distance}
     const tank=vessels.probe(ray,closest);
     if(tank){target=null;closest=tank.d}
     const core=run.probe(ray,closest);
     if(core){target=null;closest=core.d}
     const live=coal(ray,closest);
     if(live){target=null;closest=live.d}
     const thing=loose.probe(ray,closest);
     if(thing){target=null;closest=thing.d}
     ray.at(closest,impact);
     // Point blank, slide the start back along its own line of sight. It stays on the barrel.
     if(plasma||i%3===0)fx.trace(offset.copy(from).sub(origin).multiplyScalar(min(1,closest*.75)).add(origin),impact,plasma);
     if(tank){detonate(tank.o,jitter)}
     else if(live&&!thing){hits++;live.b.hp-=plasma?BOLT:PELLET;fx.glance(impact,jitter);if(live.b.hp<=0)live.b.t=-1}
     else if(core&&!thing){hits++;run.strike(plasma?BOLT:PELLET,impact,jitter)}
     else if(thing){loose.strike(thing.o,impact,jitter,plasma?9:7);impact.addScaledVector(jitter,-.05);if(plasma){fx.burst(impact,'plasma',5);fx.fork(impact,2)}else{if(i%2===0)fx.glance(impact,jitter,null,3);if(kit.level.bounce)rebound(null,jitter)}}
     else if(target){
       hits++;skin=skinOf(target,jitter);hit(target,(plasma?BOLT:PELLET)*(crit?1.94:1)*(plasma?1:max(.35,min(1,1.4-closest*.05))),impact,crit,jitter);
       if(plasma)arc(target)
     }else if(closest<70){
      stray??={x:impact.x,y:impact.y,z:impact.z};if(!plasma&&wall&&kit.level.bounce)rebound(wall,jitter);
      if(wall){
        face.set(wall.nx,wall.ny,wall.nz);
        if(face.lengthSq()>.5&&(plasma?fx.roll()<.5:i%2===0))fx.mark(impact,face,plasma?.2:.13+.1*fx.roll(),true)
      }
      impact.addScaledVector(jitter,-.12);
      if(plasma){fx.burst(impact,'plasma',9);fx.fork(impact,3);fx.plume(impact,'ion',.41)}
      else{fx.glance(impact,jitter,wall&&face.lengthSq()>.5?face:null,5);if(i%4===0)fx.plume(impact,'impact',.62)}
     }
   }
   if(!plasma)kit.spent();
   if(hits)snd.play((s.crit?'crit':'hit')+skin);
   if(stray)snd.play(plasma?'fizz':'slug',stray,hits?QUIET:null)
 }
 // Upgrade: a pellet that hit no one leaves the wall, the floor or a crate for the nearest body it can see.
 const back=new V(),start=new V(),aside=new V();
 function rebound(wall,dir){
   back.set(wall?.nx||0,wall?.ny||0,wall?.nz||0);if(back.lengthSq()<.5)back.copy(dir).negate();
   start.copy(impact).addScaledVector(back,.09);let best=null,near=14;
   for(const e of enemies){if(e.dead||e.veiled)continue;const d=e.center.distanceTo(start);if(d<near&&sight(start,e.center,s.lock)){near=d;best=e}}
   if(best){
     cue(1.5,'bounce');back.copy(best.center);back.x+=(R()-.5)*best.body*.8;back.y+=(R()-.5)*.6;back.z+=(R()-.5)*best.body*.8;aside.subVectors(back,start).normalize();
     fx.trace(start,back,false);hit(best,PELLET*kit.at('bounce'),back.clone(),false,aside.clone(),false,true);return
   }
   // Nobody there: it only sings away.
   aside.copy(dir).addScaledVector(back,-2*dir.dot(back)).normalize();fx.trace(start,aside.multiplyScalar(2.5).add(start),false)
 }
 // Upgrade: every few hits the plasma jumps from the body it hit to the ones beside it, never into it.
 function arc(from){
   let n=kit.leaps();if(!n)return;
   const near=enemies.filter(e=>e!==from&&!e.dead&&!e.veiled&&e.center.distanceTo(from.center)<9&&sight(from.center,e.center,s.lock)).sort((a,b)=>a.center.distanceTo(from.center)-b.center.distanceTo(from.center));
   fx.fork(from.center,near.length?6:3);if(!near.length)return;
   cue(1.7,'arc');fx.burst(from.center,'plasma',10);
   for(const e of near){
     if(!n--)break;
     // Three threads, so the jump is seen from across a room.
     aside.subVectors(e.center,from.center).normalize();for(let q=0;q<3;q++)fx.trace(start.copy(from.center).add(back.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.5)),e.center,true);
     fx.fork(e.center,7);fx.burst(e.center,'plasma',12);snd.play('fizz',e.center);hit(e,kit.spark(),e.center.clone(),false,aside.clone(),false,true)
   }
 }
 const muzzleOf=e=>e.rig.muzzle.clone().applyAxisAngle(UP,e.rig.root.rotation.y).add(e.pos);
 // The Warden's gun: one iron shell, slow enough to read, that bursts where it lands.
 const SHELL=22,BLAST=4.3;
 // Three leave together. They spread so that one player's width and a bit more stays open between two of
 // them where he stands. In his rage a pair follows, and that time the gap is in the middle.
 const GAP=3.5;
 function fireShell(e){
   const d=hypot(s.p.x-e.pos.x,s.p.z-e.pos.z),a=T.MathUtils.clamp(Math.atan(GAP/max(1,d)),.10,.36);
   if(e.action==='ember'){lobEmber(e);return}
   for(const k of e.shot?[-.5,.5]:[0,-1,1])oneShell(e,k*a,!!k&&!e.shot)
 }
 function oneShell(e,aside,small){
   const p=muzzleOf(e),dir=s.p.clone().add(new V(0,.9,0));
   dir.addScaledVector(s.v,min(.42,.55*dir.distanceTo(p)/SHELL)).sub(p).normalize();
   // The bore cannot leave its cone. A player who slips past the barrel is safe.
   const yaw=e.rig.root.rotation.y,off=T.MathUtils.clamp(Math.atan2(sin(Math.atan2(dir.x,dir.z)-yaw),cos(Math.atan2(dir.x,dir.z)-yaw)),-.44,.44),flat=hypot(dir.x,dir.z);
   dir.x=sin(yaw+off+aside)*flat;dir.z=cos(yaw+off+aside)*flat;
   const mesh=fx.shell(p,dir);if(small)mesh.scale.multiplyScalar(.8);bolts.push({mesh,v:dir.clone().multiplyScalar(SHELL),t:5,boss:true,shell:true,small,force:e.enraged?WARDEN.wrath:1});
   if(aside>0&&small)return;
   fx.blaze(p,dir);snd.play('cannon',p);
   weight.thump(p,.62,26)
 }
 // A live coal. It is slower than someone who runs and it does not let go: it has to be led into a wall,
 // outlasted, or shot out of the air before it is close.
 const COAL={speed:[7.4,8.6],turn:1.9,life:7.5,hp:62};
 function lobEmber(e){
   const p=muzzleOf(e),yaw=e.rig.root.rotation.y+(e.enraged?(e.shot?.5:-.5):0),dir=new V(sin(yaw),.22,cos(yaw)).normalize(),mesh=fx.shell(p,dir);
   mesh.scale.multiplyScalar(1.75);mesh.userData.heat.size=3.4;mesh.userData.heat.fire.setRGB(2.6,.30,.05);
   bolts.push({mesh,v:dir.multiplyScalar(COAL.speed[+!!e.enraged]),t:COAL.life,boss:true,shell:true,seek:true,hp:COAL.hp,force:e.enraged?WARDEN.wrath:1});
   fx.blaze(p,dir);snd.play('cannon',p,{tune:.72});weight.thump(p,.5,26)
 }
 const want=new V(),veer=new V();
 function steer(b,o,dt){
   const speed=b.v.length();want.set(s.p.x-o.x,s.p.y+1-o.y,s.p.z-o.z).normalize();veer.copy(b.v).divideScalar(speed);
   const off=Math.acos(T.MathUtils.clamp(veer.dot(want),-1,1));if(off>1e-3)veer.lerp(want,min(1,COAL.turn*dt/off)).normalize();
   b.v.copy(veer).multiplyScalar(speed);b.mesh.quaternion.setFromUnitVectors(veer.set(0,0,1),want.copy(b.v).normalize());
   b.hum=(b.hum||0)-dt;if(b.hum<=0){b.hum=.42;snd.play('fizz',o,{tune:.55,gain:.7})}
 }
 // The nearest coal the ray meets.
 function coal(ray,limit){
   let best=null;for(const b of bolts)if(b.seek){sphere.center.copy(b.mesh.position);sphere.radius=.52;if(ray.intersectSphere(sphere,ix)){const d=ix.distanceTo(ray.origin);if(d<limit&&(!best||d<best.d))best={b,d}}}
   return best
 }
 function burst(b,o,direct,wall){
   const h=floor(o.x,o.z,o.y);
   // Against the player it goes off at the feet, short of the eyes, so the fire does not blind.
   if(direct){o.addScaledVector(b.v,-1.9/b.v.length());o.y=max(h+.25,min(o.y,s.p.y+.35))}
   loose.blast(o,85,7);fx.explode(o,direct?.45:1);snd.play('blast',o);vessels.scatter(o,wall&&abs(wall.ny)<.5?'metal':'stone',12,null,1.15);
   if(o.y-h<1.3)zones.crack(o,2.5);
   if(wall&&abs(wall.ny)<=.8)fx.impact(o,b.v,false,normal.set(wall.nx,wall.ny,wall.nz));
   wetContact(o,1.9);
   const d=hypot(o.x-s.p.x,max(0,s.p.y-o.y,o.y-s.p.y-1.8),o.z-s.p.z);
   weight.blast(o,1,16);
   const k=(b.force||1)*(b.small?.8:1),reach=b.small?3.4:BLAST;
   if(direct)damage(30*k,o);
   else if(d<reach&&sight(o,s.p,s.lock,.25,1))damage(24*k*(1-.75*d/reach),o)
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
 const heavy={...actions,sweep:[.62,.55],volley:[1,.55],ember:[1,.55],stomp:[1.12,.55],call:[1.12,.55]};
 // What he does and how he moves for it: the clips are fewer than the blows.
 const GESTURE={ember:'volley',stomp:'slam',call:'slam'};
 function voice(e,cue){snd.creature(e.kind,cue,e.pos,GESTURE[e.action]||e.action)}
 function stagger(e,time){
    if(e.dead||e.stagger>0)return;
    e.guard=false;e.open=true;e.stagger=e.stun=e.stunLength=time;e.action='stagger';
    e.attack=0;e.delay=time+.36;e.poise=0;e.armorDelay=2.2;e.recovery=.2;voice(e,'stagger')
 }
 function beginMove(e,name,heading,d){
    // He strikes where the player is going to be.
    if(e.boss&&(name==='leap'||name==='stomp')){const k=name==='leap'?.62:.34,x=s.p.x+s.v.x*k-e.pos.x,z=s.p.z+s.v.z*k-e.pos.z;heading=Math.atan2(x,z);d=hypot(x,z)}
    let [lead,fraction]=(e.boss?heavy:actions)[name];e.action=name;e.attack=.0001;e.turns++;e.wind=lead/fraction;if(name!=='guard')e.past=name;if(!e.boss)lately[name]={t:s.t,e};
    e.lockAngle=heading;e.guard=name==='guard';e.didStrike=false;e.origin.copy(e.pos);
    voice(e,e.guard?'guard':'wind');
    // Commit the feet short of the victim. The claws and chest lead the
    // landing, so the view stays outside the skull even at point blank range.
    const distance=name==='leap'?min(e.boss?17:12,max(0,d-(e.boss?3.43:2.37*e.size))):min(23,d);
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
    if(name==='slam')e.impactFloor=zones.add(e,e.pos,5.4,lead);
    if(name==='stomp')split(e,lead);
    if(e.boss){e.before2=e.last;e.last=name;e.wait[name]=s.t+(RESTS[name]||0);e.used[name]=s.t}
 }
 // Whose turn it is. Two may close in and one may shoot; from the fourth rift on, three and one.
 // The others keep their distance and circle.
 const afar=(e,name)=>e.flying||name==='volley'||e.weaver&&name==='hex';
 function turnFor(e,name,d){
   if(e.boss||name==='guard')return true;
   const far=afar(e,name);let busy=0;
   for(const o of enemies)if(o!==e&&!o.dead&&o.attack>0&&!o.boss&&o.action!=='guard'&&afar(o,o.action)===far)busy++;
   return busy<(far?1:(s.stage>=3?3:2)+(d<3?1:0))
 }
 // What one of a pack has just done, the others do not repeat right after it: they come on, or strike another way.
 const lately={},ECHO=3.4;
 const echo=(e,name)=>{const l=lately[name];return !!l&&l.e!==e&&s.t>=l.t&&s.t-l.t<ECHO&&enemies.includes(l.e)};
 function choose(e,d,Y){
   if(e.weaver){
     const open=!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z);
     if(d<4.1&&e.turns%2===0)return 'guard';
     if(open&&d<12.8&&(Y>1.38||d>4.4&&e.turns%3===2))return 'leap';
     return open&&e.turns%3===1?'hex':'volley'
   }
   if(e.hound){
     if(d<3.19&&abs(Y)<2.42)return 'sweep';
     const leap=d<12.8&&!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z)&&!echo(e,'leap');
     if(leap&&e.turns%2===0)return 'leap';
     return d<=4.6?'':!echo(e,'charge')?'charge':leap?'leap':''
   }
   if(e.flying){
     // The chasing look is its bread and butter. In between comes one of the two that cut the deck,
     // and only one Seer at a time may take the long breath.
     if(e.turns%4===1&&d>4&&d<27&&abs(Y)<5&&!underpass(s.p.x,s.p.z)&&!enemies.some(o=>o.action==='sunder'))return 'sunder';
     return e.turns%4===3?'hex':'volley'
   }
   if(e.boss)return ponder(e,d);
   if(d<3.24&&abs(Y)<2.62)return e.turns%4===3?'guard':'sweep';
   const canLeap=d<12.5&&!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z);
   if(canLeap&&Y>1.38)return 'leap';
   if(d>=5.6&&d<15.2){
     for(let i=0;i<4;i++){
       let move=midRange[e.ranged++%midRange.length];
       if(move==='leap'&&!canLeap)move='charge';
       if(move.startsWith('cut')&&abs(Y)>1.08)move=canLeap?'leap':'charge';
       if(!echo(e,move)&&(i===3||move!==e.past))return move
     }
     return ''
   }
   if(d>=15.2&&d<19.5&&e.past!=='charge'&&!echo(e,'charge'))return 'charge';
   return ''
 }
 // No fixed order. What he does next depends on how far the player is, never the same thing twice in a row,
 // and the heavy tricks need a while before they come back.
 const RESTS={ember:11,stomp:4.5,call:19,slam:3};
 function ponder(e,d){
   if(e.again){const next=e.again;e.again='';return next}
   const open=!underpass(e.pos.x,e.pos.z)&&!underpass(s.p.x,s.p.z),near=d<5.4,far=d>15,w={
     sweep:near?2.8:0,slam:!open?0:near?1.8:d<20?1.2:0,stomp:near?1:d<23?2.2:0,
     leap:open&&d>6&&d<20?2.2:0,charge:e.pathing||near||d>32?0:far?2.4:1.8,volley:near?0:far?2.4:1.5,ember:near?.8:1.6,
     call:run.young()>1?0:near?.8:e.enraged?2.6:1.8
   };
   // What he has not done for a while tempts him more, so a fight shows all of him.
   let sum=0;e.used.born??=s.t-9;
   for(const k in w){if(k===e.last||(e.wait[k]||0)>s.t)w[k]=0;else w[k]*=(k===e.before2?.45:1)*(.5+min(3,(s.t-(e.used[k]??e.used.born))/10));sum+=w[k]}
   let r=R()*sum;for(const k in w)if(w[k]&&(r-=w[k])<=0)return k;
   return near?'sweep':'volley'
 }
 // The stomp tears the floor open ahead of him in a fan. Between the rays there is room to stand, and
 // the walls stop them. The mist shows where they will run.
 const surges=[],FAN={reach:21,speed:23,step:.95};
 const rays=e=>e.enraged?[-.72,-.36,0,.36,.72]:[-.40,0,.40];
 function split(e,lead){
   for(const a of rays(e)){
     const x=sin(e.lockAngle+a),z=cos(e.lockAngle+a);
     for(const far of [4,8,12.5]){
       const p=new V(e.pos.x+x*far,0,e.pos.z+z*far);p.y=floor(p.x,p.z,e.pos.y);
       if(abs(p.y-e.pos.y)>1.2||solid(p.x,p.y+.6,p.z,s.lock)||!sight(e.pos,p,s.lock,1,.6))break;
       zones.add(e,p,1.15,lead+far/FAN.speed,0,'seam')
     }
   }
 }
 function stomp(e){
   for(const a of rays(e)){const x=sin(e.lockAngle+a),z=cos(e.lockAngle+a);surges.push({f:zones.fault(.05,e.enraged?30:26),x:e.pos.x,z:e.pos.z,y:e.pos.y,dx:x,dz:z,far:2.2,next:2.6})}
   snd.play('boom',e.pos);snd.play('firewave',e.pos);vessels.scatter(e.pos,'stone',18,null,1.1)
 }
 function surge(dt){
   for(let i=surges.length-1;i>=0;i--){
     const w=surges[i];w.far+=FAN.speed*dt;
     while(w.next<=w.far){
       const x=w.x+w.dx*w.next,z=w.z+w.dz*w.next,y=floor(x,z,w.y);
       if(w.next>FAN.reach||abs(y-w.y)>1.1||solid(x,y+.6,z,s.lock)){surges.splice(i,1);break}
       w.y=y;zones.strain(w.f,{x,y,z});w.next+=FAN.step
     }
   }
 }
 function resolve(e,d,Y,angle){
   const name=e.action,a=e.attack,delta=e.lockAngle-angle;
   const damage=(n,p)=>wound(n*e.force*(e.enraged?WARDEN.wrath:1),p),inRange=(r,h,cone,dy=Y)=>d<r*(.35+.65*e.size)&&abs(dy)<h&&cos(delta)>cone&&sight(e.pos,s.p,s.lock,1.3,1.1);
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
     if(name==='stomp'||name==='call'){
       fx.burst(e.pos,'fire',24);snd.play('thud',e.pos);wetContact(e.pos,2.6);weight.blast(e.pos,.9,20);
       if(inRange(4,1.56,-1.1))damage(24,e.pos);
       if(name==='stomp')stomp(e);else run.brood(e)
     }
   }
   const clips=cast[e.kind]?.clips;
   if(clips){
     const clip=clips[name];
     if(clip?.arc&&reaches(clip.marks.release/e.wind))e.release=true;
     if(name==='volley'||name==='ember')(e.boss&&e.enraged?clips.barrage:clips.volley).marks.shots.forEach((mark,i)=>{if(reaches(mark/e.wind)){e.release=true;e.shot=i}})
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
     e.delay=e.recovery+(e.flying?.68:.27);
     if(e.boss){
       // Between two blows he walks, and he walks at the player. In his rage a charge that missed comes back.
       e.recovery=e.enraged?.16:.34;e.delay=e.recovery+(e.enraged?.10+R()*.55:.40+R()*.85);
       if(e.enraged&&name==='charge'&&!e.didStrike&&!e.twice&&d>5){e.twice=true;e.again='charge';e.delay=.12}else e.twice=false
     }
     e.delay*=run.rest;
   }
 }
 function stepAI(e,dt,d,Y,angle){
   const {pos,flying,boss,rig}=e;
   e.stagger=max(0,e.stagger-dt);e.armorDelay-=dt;e.recovery-=dt;e.nav-=dt;e.breath-=dt;
   if(!e.stagger&&e.action==='stagger')e.action='';
   if(e.felled&&!e.stagger){e.felled=false;voice(e,'spawn');weight.thump(e.pos,.8,30);fx.burst(e.center,'gib',20)}
   if(!e.stagger&&e.stun<=0&&e.breath<0&&!e.action){
     voice(e,'idle');e.breath=3.7+R()*4.6
   }
   if(e.nav<=0){
      e.nav=.097+R()*.044;e.clear=sight(pos,s.p,s.lock,rig.height*.61,1.3);
      // Off the walkable floor (on a crate, in the air) it simply heads for the player and falls or leaps.
      // One that flies ducks before a lintel, and keeps low until it is through.
      if(flying&&d>9)for(let k=.8;k<4;k+=.8){const x=pos.x+sin(angle)*k,z=pos.z+cos(angle)*k;if(solid(x,pos.y+rig.height+.1,z,s.lock)||solid(x,pos.y+.05,z,s.lock)){e.low=1.4;break}}
      // A drop of a few centimetres off the foot of a ramp is no fall.
      const aloft=e.vy&&pos.y-floor(pos.x,pos.z,pos.y)>.6;
      e.pathing=flying?!e.clear||e.low>0:!aloft&&(!e.clear||d>5&&!sight(pos,s.p,s.lock,.38,.38));
      if(e.detour>0&&!flying&&!aloft)e.pathing=true;
      if(e.pathing)route(pos,s.p,e.waypoint,e.wary>0||e.detour>0)
   }
   let heading=e.pathing?Math.atan2(e.waypoint.x-pos.x,e.waypoint.z-pos.z):angle;
   if(!e.action&&e.delay<=0&&e.stun<=0&&e.clear&&(flying||!e.vy)&&d<(flying||boss?43:20)){
     let choice=choose(e,d,Y);
     if(choice==='charge'&&e.pathing)choice=d<12&&!underpass(s.p.x,s.p.z)?'leap':'';
     if(choice&&!turnFor(e,choice,d)){choice='';e.waiting=true;e.delay=.22+R()*.3;if(R()<.12)e.side=-e.side}
     if(choice){e.waiting=false;beginMove(e,choice,angle,d)}
   }
   if(e.attack){
      e.before=e.attack;e.attack+=dt/e.wind;
      if(e.boss&&e.action==='charge'&&e.attack<.40)e.lockAngle=Math.atan2(s.p.x+s.v.x*.30-pos.x,s.p.z+s.v.z*.30-pos.z);
      if((e.action==='sweep'||e.action==='volley'||e.action==='ember'||e.weaver&&e.action==='hex'||reaper.clips[e.action]?.arc)&&e.attack<.36)e.lockAngle=angle;
      heading=e.lockAngle
   }
   const turn=T.MathUtils.clamp(Math.atan2(sin(heading-rig.root.rotation.y),cos(heading-rig.root.rotation.y)),-dt*(boss?3.9:5.8),dt*(boss?3.9:5.8));
   if(e.stun<=0)rig.root.rotation.y+=turn;
   const a=e.attack,act=e.action;
   let sp=(e.hound?7.83:e.weaver?3.84:flying?4.72:boss?WARDEN.pace[+!!e.enraged]:4.96+s.stage*.26)*[.89,1,1.1][skill];
   let toward=e.detour>0&&e.pathing?1:(flying||e.weaver)&&e.clear?T.MathUtils.clamp((d-13)*.23,-.9,1):e.pathing?1:T.MathUtils.clamp((d-(boss?3.4:2.15*(.3+.7*e.size)))*1.64,-.38,1);
   let side=e.detour>0?0:flying?(e.pathing?.10:.76)*e.side:e.weaver&&e.clear?.44*e.side:e.pathing?0:d>6?.22*sin(s.t*1.3+e.seed):0;
   if(e.weaver&&!e.pathing){
     // She moves in rushes and freezes between them, sometimes changing side.
     const beat=(s.t*.95+e.seed)%1.55,rush=.10+1.34*min(1,min(beat,1.02-beat)*11);
     if(beat<e.beat&&R()<.45)e.side=-e.side;
     e.beat=beat;toward*=max(.1,rush);side*=max(.1,rush)
   }
   if(e.waiting&&!e.pathing&&!flying&&!e.weaver&&d<11){toward=T.MathUtils.clamp((d-6.2)*.7,-.75,.8);side=.5*e.side}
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
     const gap=boss?2.81:flying?1.48:1.69*e.size,px=pos.x-s.p.x,pz=pos.z-s.p.z,len=hypot(px,pz);
     if(len>1e-5&&len<gap){
       const k=min(.19,gap-len)/len;
       move(pos,px*k,pz*k,radius,s.lock,bodyHeight,vessels.targets)
     }
   }
   // The footprint stays slim so that nothing snags on a corner. The rest of the body keeps
   // out of the scenery on its own: never pushed slower than it walks in.
   if(!planted)for(const [ahead,girth] of ROOM[e.kind]){
     const face=rig.root.rotation.y,q=clearance(pos.x+sin(face)*ahead*e.size,pos.y,pos.z+cos(face)*ahead*e.size,girth*e.size,bodyHeight,.1+.42*(abs(ahead)+girth)*e.size,s.lock,shove);
     const len=hypot(q.x,q.z);
     if(len>.002){const k=min(1,dt*max(14,1.15*hypot(vx,vz))/len);move(pos,q.x*k,q.z*k,radius,s.lock,bodyHeight,vessels.targets)}
   }
   if(!planted&&e.hand){
     const [,wide,pace]=REACH[e.kind],swing=boss&&a?11:pace;
     for(let i=0;i<(boss&&a?2:1);i++){
       if(i)grip.copy(rig.muzzle).applyAxisAngle(UP,rig.root.rotation.y).add(pos);else e.hand.getWorldPosition(grip);
       const q=clearance(grip.x,grip.y-wide*.6,grip.z,wide*e.size,wide*1.2,0,s.lock,shove),len=hypot(q.x,q.z);
       if(len>.01){const k=min(1,dt*max(swing,1.15*hypot(vx,vz))/len);move(pos,q.x*k,q.z*k,radius,s.lock,bodyHeight,vessels.targets)}
     }
   }
   const walked=hypot(pos.x-x0,pos.z-z0);
   e.speed=min(1.18,walked/dt/sp);
   // Caught on a corner: for a while it follows the middle of the way instead of the short line.
   // It jumps only if that does not help. A jump at the first brush threw it back up on the gallery.
   e.held=!a&&e.pathing&&e.stun<=0&&toward>.2&&e.speed<.3?(e.held||0)+dt:0;e.hop=e.held>.5&&e.wary>0;if(e.held>.5){e.wary=1.6;e.held=0;e.nav=0}e.wary=max(0,(e.wary||0)-dt);e.detour=max(0,(e.detour||0)-dt);
   if(flying){
     // Low while it has to fit under a doorway: as high as the lintel ahead allows, over the higher
     // of the two floors.
     const own=floor(pos.x,pos.z,pos.y+.4),to=e.waypoint,deck=e.pathing?max(own,to.y):own;let high=1.85;
     e.low=max(0,(e.low||0)-dt);
     if(e.pathing)for(const h of [1.85,1.1,.5]){high=h;const y=deck+h+bodyHeight+.2;if(!solid(pos.x,y,pos.z)&&!solid(to.x,y,to.z)&&!solid((pos.x+to.x)/2,y,(pos.z+to.z)/2))break}
     const targetHeight=e.pathing?deck+high+.15*sin(s.t*1.83+e.seed):2.25+deck+max(0,(s.p.y-deck)*.63)+.38*sin(s.t*1.83+e.seed)+(act==='sunder'?.7:0);
     vertical(pos,(targetHeight-pos.y)*min(1,dt*3.4),radius,bodyHeight,vessels.targets);
     if(!a&&e.speed<.15&&e.jump<0){e.side=-e.side;e.jump=.72}
   }else if(!leap){
     if(!a&&!underpass(pos.x,pos.z)&&e.jump<=0&&d>1.45&&!e.vy&&e.stun<=0&&(e.speed<.26&&toward>.5&&(!e.pathing||e.hop)||Y>1.8&&d<6)){
       e.jump=1.48;
       // It saw the player over something low, jumped at it and came down where it was: then it walks around.
       if(!e.pathing){if(e.tried&&s.t-e.tried.t<5&&hypot(pos.x-e.tried.x,pos.z-e.tried.z)<1.6){e.detour=3;e.nav=0}e.tried={x:pos.x,z:pos.z,t:s.t}}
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
         e.strideDistance+=walked/e.size;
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
      e.ram=s.ram;hit(e,kit.at('ram'),e.center,false,s.boost,true);
      if(kit.level.ram){cue(.62,'ram');fx.burst(e.center,'gib',14,s.boost);weight.jar(.7);snd.play('thud',e.pos);if(!boss)e.thrown=new V(s.boost.x,0,s.boost.z).multiplyScalar(17+5*kit.level.ram)}
      if(!e.dead&&!boss)stagger(e,kit.level.ram?.95:.52)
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
    entry.strideDistance+=walked/e.size;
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
  // A branded body spits sparks until the blast that uses the brand up.
  if(kit.level.mark&&kit.marked(e)&&(e.brand=(e.brand||0)-dt)<=0){e.brand=.13;fx.burst(back.copy(e.center).add(aside.set(R()-.5,R()-.3,R()-.5).multiplyScalar(e.body*1.3)),'spark',3)}
  if(e.arrival>0&&walkOut(e,dt))return;
  if(e.thrown){move(pos,e.thrown.x*dt,e.thrown.z*dt,e.body,s.lock,rig.height,vessels.targets);e.thrown.multiplyScalar(Math.exp(-5.2*dt));if(e.thrown.lengthSq()<1)e.thrown=null}
  if(e.bit&&!e.dead)wearGlands(e,dt);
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
      snd.play('thud',spot);fx.burst(spot,'flesh',12);fx.splat(spot,.8,e.impulse);fx.pool(spot,boss?2.1:1.05,boss?9:6);wetContact(spot,boss?2.4:1.45)
    }
  }else stepAI(e,dt,d,Y,angle);
  e.shade.position.set(pos.x,floor(pos.x,pos.z,pos.y)+.027,pos.z);e.shade.scale.setScalar((boss?5.5:2.82*e.size)*(1-.36*e.dead));
   const pose=e.pose;
   pose.distance=d;pose.time=s.t;pose.age=e.age;pose.speed=e.speed;pose.seed=e.seed;
   pose.attack=e.attack;pose.action=GESTURE[e.action]||e.action;pose.kneel=e.felled&&!e.dead?e.stunLength:0;pose.stagger=e.stagger/(e.stunLength||1);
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
  if(boss&&(e.action==='volley'||e.action==='ember')&&!e.dead){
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
  if(s.finish)return moveInput.set(0,0,0);
  // A thumb stick gives any heading. Its reach scales walking speed only, never a dash.
  if(thumb.pace)return moveInput.set(thumb.x,0,thumb.y).applyAxisAngle(UP,s.yaw);
  let fw=+!!keys.KeyW-+!!keys.KeyS,side=+!!keys.KeyD-+!!keys.KeyA;
  return moveInput.set(side,0,-fw).applyAxisAngle(UP,s.yaw).normalize()
 }
 function press(k){
   keys[k]=true;if(s.finish)return;
   if(k==='KeyF'){run.use();return}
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
  // The effort of the arms goes through the neck.
  const f=s.finish?.strain;if(f){const k=.4+.6*min(1,weight.scale),c=cos(yaw),n=sin(yaw);cam.position.x+=k*(f.x*c-f.z*n);cam.position.z-=k*(f.x*n+f.z*c);cam.position.y+=k*f.y;cam.rotation.x+=k*f.p;cam.rotation.z+=k*f.r}
  cam.updateMatrixWorld();cam.getWorldDirection(aim);
 }
 function tick(dt){
   s.t+=dt;s.elapsed+=dt;
   s.regen=max(0,s.regen-dt);
   if(s.regen)mending=false;
   else if(!s.vow&&s.hp<s.full*1&&s.alive){
     if(!mending){mending=true;snd.play('mend')}
     s.hp=min(s.full*1,s.hp+18.5*s.heal*dt)
   }
   s.coast=max(0,s.coast-dt);s.hookCD=max(0,s.hookCD-dt);
   s.pickupFlash=max(0,s.pickupFlash-3.2*dt);
   for(const k of timers)s[k]=max(0,s[k]-dt);s.proc=max(0,(s.proc||0)-dt*3.2);
   if(!s.chain)s.combo=0;if(s.morsel&&(s.morsel.t-=dt)<=0)s.morsel=null;
   s.dashes=min(2,s.dashes+dt*.83);s.hurt=max(0,s.hurt-dt*1.72);
   if(!s.weapon||!fire||s.charge<3)s.charge=min(100,s.charge+dt*12);
   const k=32;
   s.bend=(s.bend||0)+dt*(-2*.84*k*(s.bend||0)-k*k*s.kick);
   s.kick+=s.bend*dt;s.shake*=Math.exp(-dt*14);weight.tick(dt);
   const goal=direction();rope.tick(dt,goal);goal.multiplyScalar(9.35*s.pace*(thumb.pace||1));
   if(s.dash>0)goal.copy(s.boost).multiplyScalar(33);
   let ease=s.dash>0?1:1-Math.exp(-dt*(s.grounded?25:11));
   let {v,p}=s;
   if(!s.hook?.attached){
     if(s.coast>0&&!s.grounded){
       const drag=Math.exp(-.54*dt);v.x=v.x*drag+goal.x*dt*2.26;v.z=v.z*drag+goal.z*dt*2.26
     }else {v.x+=(goal.x-v.x)*ease;v.z+=(goal.z-v.z)*ease}
   }
   // Whatever stands in the way is pushed along, and takes some of the speed.
   if(!s.finish){const drag=loose.shove(p,v,.43,1.75,s.dash?420:125,dt);if(drag){const into=v.x*loose.last.x+v.z*loose.last.z;if(into>0){v.x-=loose.last.x*into*drag;v.z-=loose.last.z*into*drag}}}
   for(const e of enemies)if(!e.dead&&!e.flying&&!e.veiled){const w=e.was||(e.was=e.pos.clone());shoved.subVectors(e.pos,w).divideScalar(max(dt,1e-4)).clampLength(0,16);w.copy(e.pos);if(shoved.lengthSq()>.2)loose.shove(e.pos,shoved,e.body*.8,e.rig.height*.8,e.boss?1500:480,dt)}
   loose.tick(dt);loose.flying(hail);scrap.tick(dt);
   move(p,v.x*dt,v.z*dt,.396,s.lock,1.82,s.dash?null:vessels.targets,v,s.grounded?.295:.065);
   vessels.tick(dt);
   if(s.dash)vessels.collide(p,.396,true,o=>detonate(o,s.boost));
   v.y-=dt*(s.dash>0?1.6:27);
   const plane=vertical(p,v.y*dt,.396,1.82,vessels.targets,s.grounded?.18:0),ground=p.y;
   if(plane<0){
     if(!s.grounded&&v.y< -11.5&&kit.level.fall)quakeStep(-v.y);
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
      snd.play(outward(p.x,p.z)<33?ground>1.2?'stepGrate':'step':footing(p.x,p.z)===footing(p.x,p.z)?'stepDry':'stepGrate');s.step=.31;s.boot=-(s.boot||1);
      wetContact(sole.set(p.x+s.boot*.145*cos(s.yaw),ground,p.z-s.boot*.145*sin(s.yaw)),s.dash?.9:.48)
    }
   }
   look(dt);
   expand(dt);surge(dt);zones.tick(s,dt);burnVenom(dt);
   if(fire&&s.cool===0&&s.switching===0&&!s.finish)shoot();
   // Upgrade: a dash out of a blow. Everything but the player slows down.
   if(s.dash>0&&kit.level.reflex&&calmer<=0){
     let close=false;for(const e of enemies)if(!e.dead&&!e.veiled&&e.attack>.12&&e.center.distanceTo(s.p)<6.5)close=true;
     for(const b of bolts)if(b.mesh.position.distanceTo(s.p)<4.5)close=true;
     if(close){calmer=kit.at('reflex');cue(.5,'reflex');snd.play('dash',null,{tune:.55})}
   }
   const own=dt;calmer=max(0,calmer-dt);if(calmer>0)dt*=.26;
   for(let i=bolts.length-1;i>=0;i--){
    let b=bolts[i],o=b.mesh.position;if(b.seek)steer(b,o,dt);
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
    let a=supplies[i],o=a.mesh.position;if(a.type==='bit'){morsel(a,i,own);continue}
    if(a.type==='ammo'){
      magnet.copy(p);magnet.y+=1.03;
      const dist=o.distanceTo(magnet);
      if(!a.magnet){
        o.y=a.h+cellLift(a.lift,dist)+.071*sin(s.t*3.68+a.home.x);
        if(s.ammo>=s.pouch&&s.charge>=99.9||dist>6.6||!sight(o,magnet,s.lock))continue;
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
      s.ammo=min(s.pouch,s.ammo+8);s.charge=100;s.pickupFlash=1;
      fx.collect(o);snd.play('flux');destroy(supplies,i)
    }else{
      o.y=a.h+a.lift+.032*sin(s.t*2.75+o.x);a.mesh.rotation.y+=dt*.79;
      if(s.armor<s.plate&&hypot(o.x-p.x,o.z-p.z)<1.68&&abs(o.y-p.y-.82)<1.88){
        s.armor=min(s.plate,s.armor+30);snd.play('pickup');destroy(supplies,i)
      }
    }
   }
   if(!s.alive)return;
   dt=own;run.tick(dt)
 }
 function advance(dt){
  if(slow>0){slow-=dt;dt*=.3}
  let n=Math.max(1,Math.ceil(dt*120));for(let i=0;i<n&&s.alive;i++)tick(dt/n);
   run.show(dt);
   // Taken to another place in this very picture: the eye goes along before anything is drawn. The new place
   // seen from the old coordinates is a red wall that flashes by.
   if(run.r.moved){run.r.moved=false;look(0);run.face()}
   const g=gunPose;
   g.time=s.t;g.weapon=s.weapon;g.charge=s.charge/100;g.speed=s.speed;g.grounded=s.grounded;
   g.vy=s.v.y;g.dash=s.dash/.155;g.lookX=dx;g.lookY=dy;g.strafe=s.strafe;g.spray=s.spray;
   g.step=s.step;g.forward=(-s.v.x*sin(s.yaw)-s.v.z*cos(s.yaw))/9.35;
   g.hurt=s.hurt;g.impactYaw=s.damageDir+s.yaw;g.hp=100*s.hp/s.full;g.held=fire;g.hands=s.finish?.hands||null;g.stow=s.finish?.stow||0;g.soak=s.soak||0;gun.update(dt,g);
  dx=dy=0;
  let flash=s.flash/(s.weapon?.077:.118);
  lights.muzzle.color.set(s.weapon?0xcfe0ff:0xff9a35);lights.flash.color.copy(lights.muzzle.color);
  flash*=flash;
  lights.muzzle.intensity=flash*(s.weapon?1.18:3.47);lights.flash.intensity=flash*(s.weapon?44:330);
  lights.flash.position.copy(cam.position).addScaledVector(aim,1.46);
  rope.draw();snd.condition(s.alive?100*s.hp/s.full:100);snd.listener(cam,dt);fx.aim(bore(from));fx.update(dt,s.t,bolts)
 }
 // What one map leaves behind when the next begins.
 function clean(){for(const a of [enemies,bolts,supplies])while(a.length)destroy(a,0);fx.clear();zones.clear();surges.length=0;scrap.clear();vessels.reset();calm();s.venom=0;s.danger=0}
 const run=makeRun(s,{scene,mat,enemies,rip:gun.rip,pass:gun.pass,cam,level:{deal:level.deal,glimpse:level.glimpse,lead:level.lead,yard:level.yard,exit:level.exit,finish:()=>end(true),enter(n){const plan=level.enter(n);vessels.place(plan.tanks);loose.reset();return plan}},spawn,burden,spill,slay:e=>{if(e.veiled){fx.shut(e.gate);destroy(enemies,enemies.indexOf(e));return}e.hp=0;hit(e,1,e.center.clone(),false,new V(0,.3,0),true)},remove:i=>destroy(enemies,i),drop,fx,snd,weight,lights,kit,clean});
 // First-use projectiles and transparent effects have their own shader variants.
 // Submit them once during weapon warmup without advancing any combat clock.
 function prepareEffects(o){
   const at=(x,y,z)=>new V(o.x+x,o.y+y,o.z+z-7);
   fx.quills.lodge({p:at(-1.3,1.3,9),d:new V(0,0,-1),spin:0,size:.5});const shell=fx.shell(at(1.3,1.3,9),new V(0,0,1)),glob=fx.glob(at(.6,1.5,9),1);
   for(const z of [7,6.4])fx.ray(s,at(2,1.6,9),at(2,.02,z),1,UP,.02,1);fx.rise(at(-2,.02,7),0);
   zones.pool(at(1,0,7),1.4,2);
   const wave=fx.arc(at(0,1.4,8),new V(0,0,1),reaper.clips.cutBack.arc);
   rope.warm();const gate=fx.arrive(at(0,0,6),0,'reaper',1.3);gate.tear.z=1;gate.u.grow.value=gate.u.spread.value=1;
   const kit=['ammo','shield'].map((type,i)=>fx.supply(type,at(i-1,.4,6)));
   zones.add({},at(0,0,8),2.75,1);zones.add({},at(2,0,8),1,1);zones.tick(s,.22);
   zones.add({},at(0,0,5),2.5,.01,0,'spikes');zones.tick(s,.02);zones.tick(s,.2);
   fx.wave.start(at(0,.08,7));fx.wave.reach(2);
   for(const kind of ['metal','stone','flesh'])vessels.scatter(at(0,1,7),kind,2);vessels.tick(.001);
   return ()=>{rope.clear();fx.clear();calm();vessels.reset();zones.clear();s.danger=0;scene.remove(shell,glob,wave,...kit)}
 }
 return {s,kit,run,spawn,scrap,surges,hitFor:hit,burden,spill,weight,keys,enemies,bolts,zones,supplies,vessels,prepareEffects,reset,cleanup,advance,press,clearInputs,trigger(x){fire=x},steer(x){thumb=x},
  mouse(x,y){if(s.finish)return;dx+=x;dy+=y;s.yaw-=x;s.pitch=T.MathUtils.clamp(s.pitch-y,-1.47,1.47)}}
}
