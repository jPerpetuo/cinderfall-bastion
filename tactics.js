import * as T from 'three';
import {solid,floor} from 'terrain';
import {W,H,STEP,cell,wx,wz} from 'atlas';
import {footprint,groundBuffer} from 'ground';
import {upheaval} from 'upheaval';
import {RIFT} from 'rift';
import {device} from 'device';
const {abs,min,max,hypot}=Math;
const V=T.Vector3;

// Sample a finite segment. Avoid casts into the low deck when fighting on top of it.
export function sight(a,b,lock,ay=0,by=0){
 const x=b.x-a.x,z=b.z-a.z,y=b.y+by-a.y-ay,n=Math.ceil(Math.hypot(x,y,z)*2.7);
 for(let i=1;i<n;i++){
  const u=i/n;
  if(solid(a.x+x*u,a.y+ay+y*u,a.z+z*u,lock))return false
 }
 return true
}

// Ground paths are shared across units. Replan only on target tile changes. Every tile keeps the
// height of its floor, so a path climbs a ramp and never walks off a ledge or over a crate.
const N=W*H,cx=wx,cz=wz,tile=cell;
let pass=new Uint8Array(N),tall=new Float32Array(N);
// The map has more tiles than sixteen bits can count.
const queue=new Uint32Array(N);
// One field leads to the player and is shared by every enemy. The other leads the player.
const hunt={cost:new Int16Array(N),field:-1},lead={cost:new Int16Array(N),field:-1};
const dirs=[1,-1,W,-W,W+1,W-1,1-W,-1-W];
export function chart(plan){pass=plan.open;tall=plan.h;hunt.field=lead.field=-1}
export const footing=(x,z)=>{const i=tile(x,z);return pass[i]?tall[i]:NaN};
function nearest(x,z,y){
 const i=tile(x,z);if(pass[i]&&abs(tall[i]-y)<1.2)return i;
 let w=Infinity,b=-1;
 for(let j=-7;j<=7;j++)for(let k=-7;k<=7;k++){
   const v=i+j*W+k;if(!pass[v]||abs(cx(v)-x)>8)continue;
   const d=(x-cx(v))**2+(z-cz(v))**2+30*max(0,abs(tall[v]-y)-2.6);
   if(d<w){w=d;b=v}
 }
 return b
}
const level=(a,b)=>abs(tall[a]-tall[b])<=STEP;
function gradient(dest,map=hunt){
 const {cost}=map;if(map.field===dest)return cost;
 map.field=dest;cost.fill(32767);cost[dest]=0;
 let a=0,b=1;queue[0]=dest;
 while(a<b){
   const i=queue[a++];
   for(let j=0;j<8;j++){
     const step=dirs[j],n=i+step;
     if(!pass[n]||cost[n]<=cost[i]+1||!level(i,n))continue;
     if(j>=4&&(!pass[i+(step>0?W:-W)]||!pass[i+(step>0?step-W:step+W)]))continue;
     cost[n]=cost[i]+1;queue[b++]=n
   }
 }
 return cost
}
// Tiles left to walk between two places, for whoever has to choose where to appear.
export function trek(from,to){
 const i=nearest(from.x,from.z,from.y),end=nearest(to.x,to.z,to.y);if(i<0||end<0)return Infinity;
 const cost=gradient(end);return cost[i]>=32767?Infinity:cost[i]
}
// The walk itself, tile by tile, for the diamond that guides the player.
export function walk(from,to){
 let i=nearest(from.x,from.z,from.y),end=nearest(to.x,to.z,to.y);const out=[];if(i<0||end<0)return out;
 const cost=gradient(end,lead);if(cost[i]>=32767)return out;
 for(out.push(i);cost[i]>0;out.push(i)){let next=i;for(const d of dirs){const n=i+d;if(pass[n]&&cost[n]<cost[next]&&level(i,n))next=n}if(next===i)break;i=next}
 return out
}
// `wary` is for a body that got caught on something: tile by tile, and by the way with the most room.
const crowded=i=>{let n=0;for(const d of dirs)if(!pass[i+d]||!level(i,i+d))n++;return n};
export function route(from,to,out,wary=false){
 let i=nearest(from.x,from.z,from.y),end=nearest(to.x,to.z,to.y);
 if(i<0||end<0)return out.copy(to);
 const cost=gradient(end);
 // Short string pull prevents diagonal corner cutting on the raised bays.
 let at=i;
 for(let j=0;j<(wary?2:7)&&cost[i]>0;j++){
   let best=Infinity,next=i;
   for(const d of dirs){
    const n=i+d;
    if(!pass[n]||cost[n]>=cost[i]||!level(i,n))continue;
    const w=wary?crowded(n)*4+cost[n]-cost[i]:(cx(n)-to.x)**2+(cz(n)-to.z)**2;
    if(w<best){next=n;best=w}
   }
   if(next===i)break;
   let dx=cx(next)-from.x,dz=cz(next)-from.z,len=hypot(dx,dz)||1,ok=true,h=floor(from.x,from.z,from.y);
   for(let k=.36;k<len;k+=.41){
     const t=k/len,x=from.x+dx*t,z=from.z+dz*t,y=floor(x,z,h);
     if(abs(y-h)>.31||solid(x+.7*dz/len,y+.36,z-.7*dx/len)||solid(x-.7*dz/len,y+.36,z+.7*dx/len)){ok=false;break}
     h=y
   }
   if(!ok&&j>0||wary&&len>1.6&&j>0)break;
   at=i=next
 }
 return out.set(cx(at),tall[at]+.01,cz(at))
}

// Ground attacks. A low mist gathers where the blow is going to land, with no outline.
// Then the deck breaks for real, and later closes again. Only an active burn and the
// Reaper's thorns can hurt after the strike. A canceled cast leaves no damage.
const at=new V();
export function groundEffects(scene,mat,damage,fx,snd,throwDebris=null,envenom=null,thump=null,drone=null){
 const list=[],free=[],cooling=[],ground=upheaval(scene,mat);
 // Looks here must not consume the dice that decide a fight.
 let own=5113;const chance=()=>((own=Math.imul(own,1664525)+1013904223>>>0)/4294967296);
 const shader=new T.ShaderMaterial({
   transparent:true,depthWrite:false,premultipliedAlpha:true,
   uniforms:{stamp:{value:0},field:{value:mat.field},power:{value:0},hot:{value:0},span:{value:3},seen:{value:1},bile:{value:0}},
   vertexShader:`varying vec2 q;
    void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   // Before the blow: mist creeping over the plates. After it: the pit under them.
   fragmentShader:`varying vec2 q;uniform float stamp,power,hot,span,seen,bile;uniform sampler2D field;
    void main(){
     float r=length(q);if(r>1.)discard;
     vec2 w=q*span;
     vec3 slow=texture2D(field,w*.047+vec2(.011,.017)*stamp).rgb;
     vec3 fine=texture2D(field,w*.13-vec2(.021,.013)*stamp+slow.rg*.2).rgb;
     float body=slow.r*.62+fine.g*.38;
     float fog=smoothstep(.34,.72,body+.2-r*.33)*(1.-smoothstep(.45,1.,r+(slow.b-.5)*.5));
     fog*=power*(1.-hot);
     // Heat is only guessed through the mist, and grows as the blow comes near.
     vec3 c=mix(vec3(.125,.06,.047),vec3(.07,.078,.022),bile)*fog+mix(vec3(.85,.085,.012),vec3(.24,.26,.02),bile)*fog*pow(fine.b,3.)*power*power*.5;
     float shade=fog*.62;
     vec3 still=texture2D(field,w*.071+.31).rgb,crust=texture2D(field,w*.37+still.rg*.3).rgb;
     float pit=(1.-smoothstep(.5,.72,r+(still.g-.5)*.5))*hot;
     float soot=(1.-smoothstep(.6,1.,r+(still.b-.5)*.3))*hot;
     float churn=texture2D(field,w*.21+vec2(.03,-.02)*stamp).r;
     // Coals sit in a few deep spots. The rest of the pit is black.
     float coal=smoothstep(.62,.9,crust.r*.55+churn*.55)*power*(1.-smoothstep(.2,.6,r));
     c=c*(1.-pit)+mix(vec3(1.3,.09,.007),vec3(3.6,.7,.05),coal)*coal*coal*pit;
     shade=max(shade,max(pit*.985,soot*.6*crust.g));
     gl_FragColor=vec4(c*seen,shade*seen);
    }`
 });
 function add(e,target,r,duration,persist=0,kind=''){
   // Keep the compiled program and texture bindings alive across encounters.
   let mesh=free.pop();
   if(!mesh){
     const buffer=groundBuffer();
     mesh=new T.Mesh(buffer.geometry,list.length?shader.clone():shader);
     mesh.name='Attack / ground';mesh.userData.surface=buffer
   }
   const uniforms=mesh.material.uniforms;
   uniforms.field.value=mat.field;uniforms.power.value=uniforms.hot.value=uniforms.stamp.value=0;
   uniforms.span.value=r;uniforms.seen.value=1;uniforms.bile.value=kind==='venom'?1:0;
   const patch=footprint(target.x,target.z,target.y,r),buffer=mesh.userData.surface;
   mesh.position.set(patch.x,patch.h+.04,patch.z);
   buffer.begin(patch.tiles.length);buffer.write(patch,mesh.position,.04);buffer.finish();
   scene.add(mesh);list.push({mesh,patch,e,r,age:0,duration,persist,kind,next:duration,puff:0});
   if(kind!=='venom'&&kind!=='seam')snd.play('tremor',mesh.position);
   return patch
 }
 function remove(i){const m=list[i].mesh;scene.remove(m);free.push(m);list.splice(i,1)}
 // A spent zone no longer hurts by itself. The pit goes cold while the plates settle.
 function cool(i){const v=list[i],left=v.kind==='spikes'?4.9:v.persist?1.5:2.9;cooling.push({mesh:v.mesh,left,all:left});list.splice(i,1)}
 // Venom on the floor: thick, wet and nearly black, with a sick gleam where it is thin. It spreads in
 // a moment, simmers, and dries from the rim inward.
 const pools=[],spare=[],POOLS=9;
 // It is lit like the wet deck around it, so the gate, the lamps and the muzzle flash all show in it.
 function slime(){
   const own={stamp:{value:0},field:{value:mat.field},fill:{value:0},span:{value:1},seed:{value:0}};
   const skin=new T.MeshStandardMaterial({roughness:.1,metalness:0,flatShading:true,transparent:true,depthWrite:false});
   skin.userData.own=own;
   skin.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,own);
     shader.vertexShader='varying vec2 slimeAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nslimeAt=uv*2.-1.;');
     shader.fragmentShader=`varying vec2 slimeAt;uniform float stamp,fill,span,seed;uniform sampler2D field;
      float slimeRoll(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7))+seed*91.)*43758.5453);}
      float slimeDepth(vec2 w){
        // Broad lobes first. Loose drops lie around them where the splash threw them.
        float a=texture2D(field,w*.10+seed,3.4).r,b=texture2D(field,w*.27-seed,3.).g,far=length(w)/span;
        float h=fill*.94-far*1.02-(a-.5)*1.25-(b-.5)*.5;
        vec2 g=w/.31,i=floor(g);float size=slimeRoll(i+3.);
        vec2 c=(i+.5+(vec2(slimeRoll(i),slimeRoll(i+9.))-.5)*.55)*.31;
        float drop=(.115*size*size*size*fill-length(w-c))*2.2*step(length(c),span*.93);
        return max(h,drop);
      }
      vec2 slimeTilt;float slimeThick,slimeFoam;
`+shader.fragmentShader.replace('#include <map_fragment>',`
      float slimeR=length(slimeAt);if(slimeR>1.)discard;
      vec2 slimeW=vec2(slimeAt.x,-slimeAt.y)*span;
      float slimeH=slimeDepth(slimeW)*(1.-smoothstep(.9,1.,slimeR));
      if(slimeH<.002)discard;
      {
        vec2 w=slimeW;float h=slimeH;
        // The rim stands up like a drop. The middle lies flat and heaves slowly.
        vec2 slope=(vec2(slimeDepth(w+vec2(.012,0.)),slimeDepth(w+vec2(0.,.012)))-slimeDepth(w))/.012;
        slimeTilt=-slope*1.15*exp(-h*13.)*min(1.,span*.8);
        slimeTilt+=.026*vec2(sin(w.x*5.1+w.y*2.3+stamp*1.1),cos(w.y*4.7-w.x*2.9-stamp*.9))+.016*vec2(cos(w.y*11.3+stamp*1.7),sin(w.x*12.1-stamp*1.3));
        slimeThick=smoothstep(.0,.20,h);slimeFoam=0.;
        // Gas comes up in slow bubbles, each on its own clock.
        vec2 g=w/.27,i=floor(g),f=fract(g)-.5;
        float n=slimeRoll(i+21.),m=slimeRoll(i+37.),phase=fract(stamp*(.16+.34*n)+m*9.);
        if(n>.62&&h>.12&&phase<.92){
          vec2 off=f-(vec2(m,slimeRoll(i+5.))-.5)*.5;float size=.27*sqrt(phase)*(.25+.75*m*m),d=length(off)/max(size,.001);
          if(d<1.){slimeTilt+=off/max(size,.001)*1.25*d*d;slimeFoam=.35*smoothstep(.72,.98,d);}
        }
        // Pale scum drifts in threads on the surface.
        float s=texture2D(field,w*.21+vec2(.006,-.004)*stamp+slimeTilt*.03,2.).b;
        slimeFoam+=.55*(1.-smoothstep(.0,.055,abs(s-.5)))*smoothstep(.05,.2,h);
        diffuseColor.rgb=mix(vec3(.090,.074,.010),vec3(.008,.010,.0025),slimeThick)+vec3(.075,.068,.020)*slimeFoam;
        diffuseColor.a*=smoothstep(.002,.03,h)*(.80+.19*slimeThick);
      }`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness+.22*slimeFoam;')
     .replace('#include <normal_fragment_maps>','normal=normalize(normal+mat3(viewMatrix)*vec3(slimeTilt.x,0.,slimeTilt.y));')
     .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(.052,.046,.003)*(1.-slimeThick)*(1.-slimeThick)+vec3(.012,.011,.001)*slimeFoam;')
   };
   return skin
 }
 function pool(p,r,life){
   // A splash on wet floor feeds the pool that is already there.
   if(pools.length>=POOLS){let old=pools[0];for(const o of pools)if(o.life-o.age<old.life-old.age)old=o;drop(pools.indexOf(old))}
   let mesh=spare.pop();
   if(!mesh){
     const buffer=groundBuffer();mesh=new T.Mesh(buffer.geometry,slime());
     mesh.name='Venom / pool';mesh.userData.surface=buffer
   }
   const u=mesh.material.userData.own,patch=footprint(p.x,p.z,p.y,r),buffer=mesh.userData.surface;
   u.field.value=mat.field;u.span.value=r;u.fill.value=0;u.seed.value=chance();u.stamp.value=0;
   const lift=.052+.002*(pools.length%5);
   mesh.position.set(patch.x,patch.h+lift,patch.z);mesh.renderOrder=1;
   buffer.begin(patch.tiles.length);buffer.write(patch,mesh.position,lift);buffer.finish();
   scene.add(mesh);pools.push({mesh,patch,r,life,age:0,puff:0});return patch
 }
 function drop(i){const m=pools[i].mesh;scene.remove(m);spare.push(m);pools.splice(i,1)}
 function simmer(s,dt){
   let soaked=false;
   for(let i=pools.length-1;i>=0;i--){
     const o=pools[i],p=o.mesh.position;o.age+=dt;
     if(o.age>=o.life){drop(i);continue}
     const spread=1-Math.exp(-9*o.age),dry=min(1,(o.life-o.age)/1.5),full=spread*(.35+.65*dry);
     const u=o.mesh.material.userData.own;u.fill.value=full;u.stamp.value=s.t;
     o.puff+=dt*(.5+.8*o.r)*full*(scene.userData.fxDensity??1);
     while(o.puff>1){
       o.puff--;const a=chance()*6.283,far=o.r*.75*Math.sqrt(chance());at.set(p.x+Math.cos(a)*far,0,p.z+Math.sin(a)*far);
       const h=o.patch.height(at.x,at.z);if(h===h){at.y=h+.16;fx.plume(at,'fume',.42+.34*chance())}
     }
     const d=hypot(s.p.x-p.x,s.p.z-p.z);
     if(d<o.r*.74*full&&abs(s.p.y-o.patch.height(s.p.x,s.p.z))<.28)soaked=true
   }
   if(soaked){s.danger=max(s.danger,.9);envenom?.()}
 }
 // Metal cut by the Seer stays molten for a moment. It is a line to jump over, not a pool.
 const seams=[];
 function sear(p,life=1.9){
   const last=seams[seams.length-1];if(last&&hypot(last.x-p.x,last.z-p.z)<.3&&last.left>life-.1)return;
   if(seams.length>90)seams.shift();
   seams.push({x:p.x,y:p.y,z:p.z,left:life})
 }
 function brand(s,dt){
   let near=Infinity,hit=null;
   for(let i=seams.length-1;i>=0;i--){
     const o=seams[i];if((o.left-=dt)<=0){seams.splice(i,1);continue}
     if(abs(o.y-s.p.y)>.3)continue;
     const d=hypot(o.x-s.p.x,o.z-s.p.z);if(d<near){near=d;hit=o}
   }
   if(near<1.5)s.danger=max(s.danger,.7);
   if(near<.46&&sting<=0){sting=.62;at.set(hit.x,hit.y+.3,hit.z);damage(8,at)}
 }
 // The heavy gaze leaves a line that holds its heat, then bursts upward from one end to the other.
 // Every mark keeps its own fuse, so the burst runs exactly as the beam did.
 const faults=[],PLATES=device.handheld?7:4;
 function fault(swell=RIFT.swell,pain=34){const f={marks:[],struck:false,age:0,swell,pain};faults.push(f);return f}
 function strain(f,p){
   const last=f.marks[f.marks.length-1];
   if(last&&hypot(last.x-p.x,last.z-p.z)<.5&&abs(last.y-p.y)<.4)return;
   f.marks.push({x:p.x,y:p.y,z:p.z,age:0,blown:false})
 }
 function rupture(s,dt){
   for(let i=faults.length-1;i>=0;i--){
     const f=faults[i];f.age+=dt;let done=f.age>1;
     for(let k=0;k<f.marks.length;k++){
       const o=f.marks[k];o.age+=dt;
       const far=hypot(o.x-s.p.x,o.z-s.p.z),level=s.p.y-o.y;
       if(o.age<f.swell){
         done=false;
         if(far<RIFT.reach+.4&&abs(level)<1.6)s.danger=max(s.danger,.35+.6*o.age/f.swell);
         continue
       }
       at.set(o.x,o.y,o.z);
       if(!o.blown){
         o.blown=true;fx.rise(at,k);
         if(k%7===0)snd.play('geyser',at);
         if(k%PLATES===1){ground.plates(footprint(o.x,o.z,o.y,1.2),1.15,1.2);throwDebris?.(at,'stone',3,null,.95)}
         drone?.(at,.92,14)
       }
       if(o.age>=f.swell+RIFT.stand)continue;
       done=false;
       // One burst hurts once. A dash through it is a clean escape.
       if(!f.struck&&far<RIFT.reach&&level>-.4&&level<RIFT.rise-.5){
         const was=s.hp+s.armor;at.y+=.3;damage(f.pain,at);f.struck=s.hp+s.armor<was
       }
     }
     if(done)faults.splice(i,1)
   }
 }
 // Thorns cut whoever walks into them, then give a moment to get out.
 let sting=0;
 function prick(s,dt){
   sting-=dt;const thorn=ground.touch(s.p,.396);
   if(!thorn)return;
   s.danger=max(s.danger,.9);
   if(sting>0)return;
   sting=.62;at.set(thorn.x,thorn.y+.4,thorn.z);damage(9,at)
 }
 function tick(s,dt){
   s.danger=0;
   for(let i=cooling.length-1;i>=0;i--){
     const c=cooling[i],u=c.mesh.material.uniforms;c.left-=dt;
     u.stamp.value=s.t;u.hot.value=1;u.power.value=min(1,(c.left/c.all)**1.5);u.seen.value=min(1,c.left/1.1);
     if(c.left<=0){scene.remove(c.mesh);free.push(c.mesh);cooling.splice(i,1)}
   }
   for(let i=list.length-1;i>=0;i--){
     const v=list[i];v.age+=dt;const p=v.mesh.position,u=v.mesh.material.uniforms;
     // The strike always lands first, even when one step jumps past the whole life.
     if(v.age>v.duration+v.persist&&v.next>v.duration){cool(i);continue}
     if((v.e.dead||v.e.stagger)&&v.age<v.duration){remove(i);continue}
     // The venom itself lands as a projectile. This was only its shadow.
     if(v.kind==='venom'&&v.age>=v.duration){remove(i);continue}
     const warn=min(1,v.age/v.duration);
     u.stamp.value=s.t;u.power.value=v.age<v.duration?warn**.6:1;u.hot.value=v.age>=v.duration?1:0;
     if(v.age<v.duration){
       // The mist has some body, so it can be seen from the side at eye level.
       v.puff+=dt*(9+3.4*v.r)*(.35+.65*warn)*(scene.userData.fxDensity??1);
       while(v.puff>1){
         v.puff--;const a=chance()*6.283,far=v.r*.92*Math.sqrt(chance());
         at.set(p.x+Math.cos(a)*far,p.y,p.z+Math.sin(a)*far);
         const h=v.patch.height(at.x,at.z);
         if(h===h){at.y=h+.32;fx.plume(at,v.kind==='venom'?'fume':'mist',1.15+.75*chance());if(v.kind!=='venom'&&chance()<.2*warn)fx.coals?.(at,1,1.5)}
       }
     }
     const distance=hypot(s.p.x-p.x,s.p.z-p.z);
     const gap=distance<v.r?abs(s.p.y-(v.patch.height(s.p.x,s.p.z)+.04)):Infinity;
     if(gap<1.09){
       s.danger=max(s.danger,v.age<v.duration?v.age/v.duration:.89+.11*Math.cos(v.age*21))
     }
     if(v.age>=v.next){
       if(v.next===v.duration){
         const thorns=v.kind==='spikes',cut=v.kind==='seam',small=v.kind==='pounce'||cut;
         // The beam does its own burning. It only lifts the plates it crosses.
         if(!thorns&&!cut)fx.burst(p,'fire',small?9:23);if(!cut)snd.play(thorns?'spikes':'boom',p);thump?.(p,cut?.22:thorns?.7:small?.45:.8,v.r+(cut?5:9));throwDebris?.(p,'stone',cut?4:small?7:12,null,cut?.6:.85);
         ground.plates(v.patch,v.r*(small?.62:.94),v.persist+(thorns?3.9:small?1.1:1.9));
         if(thorns)ground.thorns(v.patch,v.r*.93,3.6);
         for(let k=0;k<12;k++){
           const a=k*2.4,far=v.r*(k%3?.8:.4)*(small?.65:1);at.set(p.x+Math.cos(a)*far,p.y+.2,p.z+Math.sin(a)*far);
           fx.plume(at,k%3||small||thorns?'dust':'flame',k%3?1.05:thorns?1.4:1.1)
         }
       }
       v.next+=.47;
       // A single blow is judged by the creature that throws it. Only a burn ticks here.
       if(v.persist&&distance<v.r*.94&&gap<.84)damage(13,p);
       if(v.kind!=='seam')fx.plume(p,'impact',.63)
     }
     if(v.persist&&v.age>v.duration){
       // Standing fire over the whole burning area, at a steady rate.
       v.lick=(v.lick||0)+dt*17;
       while(v.lick>1){
         v.lick--;const a=chance()*6.283,far=v.r*.9*Math.sqrt(chance());
         at.set(p.x+Math.cos(a)*far,p.y+.12,p.z+Math.sin(a)*far);
         const h=v.patch.height(at.x,at.z);if(h===h){at.y=h+.16;fx.plume(at,'flame',.8)}
       }
     }
   }
   ground.tick(dt);prick(s,dt);brand(s,dt);rupture(s,dt);simmer(s,dt)
 }
 // Plates broken by something that fell from the sky. Nothing to warn about any more.
 function crack(p,r){ground.plates(footprint(p.x,p.z,p.y,r),r,1.5)}
 return {add,crack,pool,pools,sear,seams,fault,strain,faults,tick,ground,clear(){
   seams.length=faults.length=0;
   while(pools.length)drop(0);
   ground.clear();sting=0;
   while(list.length)remove(0);
   while(cooling.length){const m=cooling.pop().mesh;scene.remove(m);free.push(m)}
 }}
}
