import * as T from 'three';
import {solid,floor,boxes} from 'terrain';
import {footprint,groundBuffer} from 'ground';
import {upheaval} from 'upheaval';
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

// Ground paths are shared across units. Replan only on target tile changes.
// The open grid goes through all three underpasses, never through a raised machine.
const W=161,H=71,N=W*H,cx=i=>i%W-80,cz=i=>(i/W|0)-35;
const tile=(x,z)=>Math.round(x)+80+W*(Math.round(z)+35);
const pass=new Uint8Array(N),cost=new Int16Array(N),queue=new Uint16Array(N);
let field=-1;
const dirs=[1,-1,W,-W,W+1,W-1,1-W,-1-W];
for(let z=-33;z<=33;z++)for(let x=-77;x<=77;x++){
 let k=.68;
 pass[tile(x,z)]=!(solid(x+k,.28,z)||solid(x-k,.28,z)||solid(x,.28,z+k)||solid(x,.28,z-k))
}
function nearest(x,z){
 const i=tile(x,z);if(pass[i])return i;
 let w=Infinity,b=-1;
 for(let j=-7;j<=7;j++)for(let k=-6;k<=6;k++){
   const v=i+j*W+k;if(!pass[v]||abs(cx(v)-x)>7)continue;
   const d=(x-cx(v))**2+(z-cz(v))**2;
   if(d<w){w=d;b=v}
 }
 return b
}
function gradient(dest){
 if(field===dest)return;
 field=dest;cost.fill(32767);cost[dest]=0;
 let a=0,b=1;queue[0]=dest;
 while(a<b){
   const i=queue[a++];
   for(let j=0;j<8;j++){
     const step=dirs[j],n=i+step;
     if(!pass[n]||cost[n]<=cost[i]+1)continue;
     if(j>=4&&(!pass[i+(step>0?W:-W)]||!pass[i+(step>0?step-W:step+W)]))continue;
     cost[n]=cost[i]+1;queue[b++]=n
   }
 }
}
export function route(from,to,out){
 let i=nearest(from.x,from.z),end=nearest(to.x,to.z);
 if(i<0||end<0)return out.copy(to);
 gradient(end);
 // Short string pull prevents diagonal corner cutting on the raised bays.
 let at=i;
 for(let j=0;j<6&&cost[i]>0;j++){
   let best=Infinity,next=i;
   for(const d of dirs){
    const n=i+d;
    if(!pass[n]||cost[n]>=cost[i])continue;
    const w=(cx(n)-to.x)**2+(cz(n)-to.z)**2;
    if(w<best){next=n;best=w}
   }
   if(next===i)break;
   let dx=cx(next)-from.x,dz=cz(next)-from.z,len=hypot(dx,dz)||1,ok=true;
   for(let k=.36;k<len;k+=.41){
     const t=k/len,x=from.x+dx*t,z=from.z+dz*t;
     if(solid(x+.6*dz/len,.32,z-.6*dx/len)||solid(x-.6*dz/len,.32,z+.6*dx/len)){ok=false;break}
   }
   if(!ok&&j>0)break;
   at=i=next
 }
 return out.set(cx(at),.01,cz(at))
}

// Ground attacks. A low mist gathers where the blow is going to land, with no outline.
// Then the deck breaks for real, and later closes again. Only an active burn and the
// Reaper's thorns can hurt after the strike. A canceled cast leaves no damage.
const at=new V();
export function groundEffects(scene,mat,damage,fx,snd,throwDebris=null){
 const list=[],free=[],cooling=[],ground=upheaval(scene,mat);
 // Looks here must not consume the dice that decide a fight.
 let own=5113;const chance=()=>((own=Math.imul(own,1664525)+1013904223>>>0)/4294967296);
 const shader=new T.ShaderMaterial({
   transparent:true,depthWrite:false,premultipliedAlpha:true,
   uniforms:{stamp:{value:0},field:{value:mat.field},power:{value:0},hot:{value:0},span:{value:3},seen:{value:1}},
   vertexShader:`varying vec2 q;
    void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   // Before the blow: mist creeping over the plates. After it: the pit under them.
   fragmentShader:`varying vec2 q;uniform float stamp,power,hot,span,seen;uniform sampler2D field;
    void main(){
     float r=length(q);if(r>1.)discard;
     vec2 w=q*span;
     vec3 slow=texture2D(field,w*.047+vec2(.011,.017)*stamp).rgb;
     vec3 fine=texture2D(field,w*.13-vec2(.021,.013)*stamp+slow.rg*.2).rgb;
     float body=slow.r*.62+fine.g*.38;
     float fog=smoothstep(.34,.72,body+.2-r*.33)*(1.-smoothstep(.45,1.,r+(slow.b-.5)*.5));
     fog*=power*(1.-hot);
     // Heat is only guessed through the mist, and grows as the blow comes near.
     vec3 c=vec3(.125,.06,.047)*fog+vec3(.85,.085,.012)*fog*pow(fine.b,3.)*power*power*.5;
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
   uniforms.span.value=r;uniforms.seen.value=1;
   const patch=footprint(target.x,target.z,target.y,r),buffer=mesh.userData.surface;
   mesh.position.set(patch.x,patch.h+.04,patch.z);
   buffer.begin(patch.tiles.length);buffer.write(patch,mesh.position,.04);buffer.finish();
   scene.add(mesh);list.push({mesh,patch,e,r,age:0,duration,persist,kind,next:duration,puff:0});
   snd.play('tremor',mesh.position);
   return patch
 }
 function remove(i){const m=list[i].mesh;scene.remove(m);free.push(m);list.splice(i,1)}
 // A spent zone no longer hurts by itself. The pit goes cold while the plates settle.
 function cool(i){const v=list[i],left=v.kind==='spikes'?4.9:v.persist?1.5:2.9;cooling.push({mesh:v.mesh,left,all:left});list.splice(i,1)}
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
     const warn=min(1,v.age/v.duration);
     u.stamp.value=s.t;u.power.value=v.age<v.duration?warn**.6:1;u.hot.value=v.age>=v.duration?1:0;
     if(v.age<v.duration){
       // The mist has some body, so it can be seen from the side at eye level.
       v.puff+=dt*(9+3.4*v.r)*(.35+.65*warn)*(scene.userData.fxDensity??1);
       while(v.puff>1){
         v.puff--;const a=chance()*6.283,far=v.r*.92*Math.sqrt(chance());
         at.set(p.x+Math.cos(a)*far,p.y,p.z+Math.sin(a)*far);
         const h=v.patch.height(at.x,at.z);
         if(h===h){at.y=h+.32;fx.plume(at,'mist',1.15+.75*chance());if(chance()<.2*warn)fx.coals?.(at,1,1.5)}
       }
     }
     const distance=hypot(s.p.x-p.x,s.p.z-p.z);
     const gap=distance<v.r?abs(s.p.y-(v.patch.height(s.p.x,s.p.z)+.04)):Infinity;
     if(gap<1.09){
       s.danger=max(s.danger,v.age<v.duration?v.age/v.duration:.89+.11*Math.cos(v.age*21))
     }
     if(v.age>=v.next){
       if(v.next===v.duration){
         const thorns=v.kind==='spikes',small=v.kind==='pounce';
         if(!thorns)fx.burst(p,'fire',small?9:23);snd.play(thorns?'spikes':'boom',p);throwDebris?.(p,'stone',small?7:12,null,.85);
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
       fx.plume(p,'impact',.63)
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
   ground.tick(dt);prick(s,dt)
 }
 // Plates broken by something that fell from the sky. Nothing to warn about any more.
 function crack(p,r){ground.plates(footprint(p.x,p.z,p.y,r),r,1.5)}
 return {add,crack,tick,ground,clear(){
   ground.clear();sting=0;
   while(list.length)remove(0);
   while(cooling.length){const m=cooling.pop().mesh;scene.remove(m);free.push(m)}
 }}
}
