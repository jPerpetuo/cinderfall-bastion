// Practical lamps and reflection probes. The catalogue comes from bastion.py, so every pool of
// light has a fixture you can walk up to. A fixed set of lights is handed to the lamps that matter
// around the camera, which keeps the light count, and therefore every shader program, constant.
import * as T from 'three';
import {device} from 'device';
// Every light costs every pixel. A phone gets the closest few.
const SPOTS=device.handheld?2:3,POINTS=device.handheld?4:5,FOG=8,{sin,min,max,exp}=Math,DOWN=new T.Vector3(0,-1,0),RED=new T.Color('#ff2413');
const hash=n=>{const x=sin(n*127.1)*43758.5453;return x-Math.floor(x)};

// 0 burns steadily, 1 buzzes and drops out, 2 is molten metal, 3 is a slow alarm pulse.
function burn(fault,t,seed){
 if(fault===1){
   const beat=t*.37+seed*9,cell=Math.floor(beat),k=beat-cell;
   if(hash(cell+seed*31)>.45)return .93+.07*sin(t*61+seed);
   const chop=hash(Math.floor(t*17)+seed*77);
   return k<.5?(chop>.42?.82:.06):.93
 }
 if(fault===2)return .82+.11*sin(t*3.1+seed*7)+.05*sin(t*9.7+seed*3)+.05*sin(t*17.3+seed);
 if(fault===3)return .12+.88*max(0,sin(t*2.1+seed*2))**3;
 return .985+.015*sin(t*47+seed*5)
}
export function practicals(scene){
 // A grazing normal can yield one invalid texel. Prefiltering a probe would smear it over the whole map.
 const chunk=T.ShaderChunk.opaque_fragment;
 if(!chunk.startsWith('outgoingLight=min'))T.ShaderChunk.opaque_fragment='outgoingLight=min(max(outgoingLight,vec3(0.)),vec3(64.));\n'+chunk;
 // A lens or a tube has a size. Without it, plate a hand away from a bulkhead burns to plain white.
 const near=T.ShaderChunk.lights_pars_begin,point='1.0 / max( pow( lightDistance, decayExponent ), 0.01 )';
 T.ShaderChunk.lights_pars_begin=near.replace(point,'1.12 / ( pow( lightDistance, decayExponent ) + 2.20 )');
 // The drawn map brings its own lamps.
 const lamps=[];
 function load(list){
   lamps.length=0;for(const s of slots){s.lamp=s.next=null;s.gain=0}
   list.forEach((l,i)=>lamps.push({id:i,p:new T.Vector3(l.x,l.y,l.z),color:new T.Color('#'+l.tone),power:l.power,reach:l.reach,fault:l.fault,cone:l.cone,k:l.k,cast:l.cast,own:new T.Color('#'+l.tone),alarm:0,seed:hash(i+3),level:1}));seen.set(1e6,0,0)
 }
 // A lamp in a room nobody can see does not deserve a light. `gate` answers for a room.
 // `stir` says whether anything that throws a shadow moves under a lamp, `mark` changes with what stands there.
 const gate={open:()=>true,stir:()=>true,mark:()=>0},idle={color:new T.Color(0),level:0};
 const slots=[];
 for(let i=0;i<SPOTS+POINTS;i++){
   const spot=i<SPOTS,light=spot?new T.SpotLight(0xffffff,0,20,1,.62,2):new T.PointLight(0xffffff,0,12,2);
   if(spot){
     light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.near=.55;light.shadow.camera.far=22;
     light.shadow.normalBias=.04;light.shadow.bias=-.0006;light.shadow.radius=2.2;light.shadow.autoUpdate=false;
     scene.add(light.target)
   }
   scene.add(light);slots.push({light,spot,lamp:null,next:null,gain:0,calm:false,mark:-1})
 }
 // Fog reads the same slots. xyz and strength, then colour and cone cosine.
 const row=()=>Array.from({length:FOG},()=>new T.Vector4()),beams={at:row(),tint:row()};
 const taken=new Set(),black=new T.Color(0);let last=null,turn=0,ambient=0;const seen=new T.Vector3(1e6,0,0);
 const score=(lamp,pos)=>{const d=lamp.p.distanceTo(pos);return lamp.power/(30+d*d)*max(0,1-d/62)};
 function assign(spot,pos){
   // The reduced geometry setting burns fewer lamps at once. An idle one is skipped inside the shader.
   const pool=slots.filter(s=>s.spot===spot),room=device.lean&&!device.handheld?spot?2:3:pool.length,want=lamps.filter(l=>(l.cone>0)===spot&&gate.open(l.k)).map(l=>[score(l,pos)*(pool.some(s=>s.lamp===l)?1.22:1),l]).filter(a=>a[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,room).map(a=>a[1]);
   taken.clear();for(const s of pool)if(want.includes(s.lamp)){taken.add(s.lamp);s.next=s.lamp}
   const free=want.filter(l=>!taken.has(l));
   for(const s of pool)if(!want.includes(s.lamp))s.next=free.shift()||null
 }
 function place(slot){
   const {light,lamp}=slot;if(!lamp)return;
   light.position.copy(lamp.p);light.color.copy(lamp.color);light.distance=lamp.reach;
   if(slot.spot){
     light.angle=lamp.cone;light.target.position.copy(lamp.p).add(DOWN);light.target.updateMatrixWorld();
     light.shadow.needsUpdate=true
   }
 }
 // A lamp fades out before its light moves to another fixture, so nothing pops in view.
 function update(t,pos,seal=0){
   // A respawn or a cut lands in a room that is already lit.
   if(seen.distanceToSquared(pos)>36){seen.copy(pos);settle(pos,t);return}
   seen.copy(pos);
   const dt=last===null?1:min(.1,max(0,t-last));last=t;
   for(const l of lamps){
     // On the way to an open rift the small lamps on the walls sink into a deep red and stay there.
     l.level=burn(l.fault,t,l.seed)*(1-.35*l.alarm);l.color.copy(l.own).lerp(RED,.86*l.alarm)
   }
   assign(true,pos);assign(false,pos);ambient=0;
   for(const s of slots){
     if(s.lamp!==s.next){s.gain=max(0,s.gain-dt*3.4);if(!s.gain){s.lamp=s.next;place(s)}}
     else if(s.lamp)s.gain=min(1,s.gain+dt*3.4);
     const l=s.lamp,I=l?l.power*l.level*s.gain:0;s.light.intensity=I;if(l)s.light.color.copy(l.color);
     const i=slots.indexOf(s);
     if(l){
       beams.at[i].set(l.p.x,l.p.y,l.p.z,I*min(1,(s.spot?230:120)/l.power));beams.tint[i].set(l.color.r,l.color.g,l.color.b,s.spot?Math.cos(l.cone):-2);
       const d=l.p.distanceToSquared(pos);ambient+=I/(12+d)
     }else beams.at[i].w=0
   }
 }
 function settle(pos,t=0){last=null;seen.copy(pos);for(const s of slots){s.lamp=null;s.next=null;s.gain=0}update(t,pos);for(const s of slots){s.lamp=s.next;s.gain=1;place(s)}last=t;update(t,pos)}
 // Shadow maps take turns. At 60 Hz each lamp still refreshes twenty times a second. Where nothing moves the
 // last one stays: it would come out the same.
 function shadows(level){
   const size=[256,512,1024,1536][level]||1024;
   for(let i=0;i<SPOTS;i++){
     const {light,lamp}=slots[i],sh=light.shadow;
     if(sh.mapSize.x!==size){sh.mapSize.set(size,size);sh.map?.dispose();sh.map=null;sh.needsUpdate=true}
     if(lamp&&level&&(level>2||turn%SPOTS===i)){
       const live=gate.stir(lamp),mark=gate.mark();if(live||!slots[i].calm||mark!==slots[i].mark)sh.needsUpdate=true;
       slots[i].calm=!live;slots[i].mark=mark
     }
   }
   turn++
 }
 return {lamps,load,gate,idle,slots,beams,update,settle,shadows,black,get ambient(){return ambient},level:i=>lamps[i]?.level??0}
}

// One prefiltered capture per chamber. Metal then reflects the room it stands in: dark walls,
// the furnace mouth and the few lamps that work, in their real directions.
// One place per call, so that what nobody can see yet may wait until there is time for it.
export function probes(renderer,scene,stops){
 const maps=[];let pmrem=new T.PMREMGenerator(renderer);
 return {maps,next(){
   if(!pmrem)return false;
   const {at,prepare}=stops[maps.length],old=scene.environmentIntensity;prepare(at);
   maps.push(pmrem.fromScene(scene,.012,.2,120,{size:128,position:at}).texture);
   scene.environmentIntensity=old;if(maps.length<stops.length)return true;pmrem.dispose();pmrem=null;return false
 }}
}
