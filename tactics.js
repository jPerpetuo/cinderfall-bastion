import * as T from 'three';
import {solid,floor,boxes} from 'terrain';
import {footprint,groundBuffer} from 'ground';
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

// Ground warnings are generated at the committed impact point. Only an active
// Oracle burn persists beyond the strike. A canceled cast leaves no damage.
export function groundEffects(scene,mat,damage,fx,snd){
 const list=[],free=[];
 const shader=new T.ShaderMaterial({
   transparent:true,depthWrite:false,blending:T.AdditiveBlending,
   uniforms:{stamp:{value:0},field:{value:mat.field},power:{value:0},hot:{value:0}},
   vertexShader:`varying vec2 q;
    void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 q;uniform float stamp,power,hot;uniform sampler2D field;
    void main(){
     float r=length(q);if(r>1.)discard;
     vec2 warp=texture2D(field,q*.72+.031*stamp).gb-.5;
     float f=texture2D(field,q*.8+warp*.57-vec2(.14,.053)*stamp).r;
     float arc=abs(r-.926-.043*warp.y);
     float bands=exp(-arc*80.)+exp(-45.*abs(r-.88*power));
     float veins=pow(clamp(1.-abs(f-.47)*13.,0.,1.),2.);
     float glow=(.35+power*.65)*(.66*bands+.32*veins*r+.094*f)+hot*(.78*f+.74*veins);
     gl_FragColor=vec4(mix(vec3(3.4,.22,.014),vec3(4.3,.86,.073),hot),glow*smoothstep(0.,.063,1.-r));
    }`
 });
 function add(e,target,r,duration,persist=0){
   // Keep the compiled program and texture bindings alive across encounters.
   let mesh=free.pop();
   if(!mesh){
     const buffer=groundBuffer();
     mesh=new T.Mesh(buffer.geometry,list.length?shader.clone():shader);
     mesh.name='Attack / ground';mesh.userData.surface=buffer
   }
   const uniforms=mesh.material.uniforms;
   uniforms.field.value=mat.field;uniforms.power.value=uniforms.hot.value=uniforms.stamp.value=0;
   const patch=footprint(target.x,target.z,target.y,r),buffer=mesh.userData.surface;
   mesh.position.set(patch.x,patch.h+.04,patch.z);
   buffer.begin(patch.tiles.length);buffer.write(patch,mesh.position,.04);buffer.finish();
   scene.add(mesh);list.push({mesh,patch,e,r,age:0,duration,persist,next:duration});
   return patch
 }
 function remove(i){const m=list[i].mesh;scene.remove(m);free.push(m);list.splice(i,1)}
 function tick(s,dt){
   s.danger=0;
   for(let i=list.length-1;i>=0;i--){
     const v=list[i];v.age+=dt;const p=v.mesh.position,u=v.mesh.material.uniforms;
     if(v.age>v.duration+v.persist||((v.e.dead||v.e.stagger)&&v.age<v.duration)){remove(i);continue}
     u.stamp.value=s.t;u.power.value=min(1,v.age/v.duration);u.hot.value=v.age>=v.duration?1:0;
     const distance=hypot(s.p.x-p.x,s.p.z-p.z);
     const gap=distance<v.r?abs(s.p.y-(v.patch.height(s.p.x,s.p.z)+.04)):Infinity;
     if(gap<1.09){
       s.danger=max(s.danger,v.age<v.duration?v.age/v.duration:.89+.11*Math.cos(v.age*21))
     }
     if(v.age>=v.next){
       if(v.next===v.duration){fx.burst(p,'fire',23);snd.play('boom',p)}
       v.next+=.47;
       if(distance<v.r*.94&&gap<.84)damage(13,p);
       fx.plume(p,'impact',.63)
     }
   }
 }
 return {add,tick,clear(){while(list.length)remove(0)}}
}
