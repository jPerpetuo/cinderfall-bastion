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
const at=new V();
export function groundEffects(scene,mat,damage,fx,snd,throwDebris=null){
 const list=[],free=[],cooling=[];
 const shader=new T.ShaderMaterial({
   transparent:true,depthWrite:false,premultipliedAlpha:true,
   uniforms:{stamp:{value:0},field:{value:mat.field},power:{value:0},hot:{value:0},span:{value:3},seen:{value:1}},
   vertexShader:`varying vec2 q;
    void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   // The deck itself gives way. Fissures run out from the middle and heat shows through
   // them. The broken rim is there from the first frame, so the whole reach can be read.
   fragmentShader:`varying vec2 q;uniform float stamp,power,hot,span,seen;uniform sampler2D field;
    vec2 cell(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
    void main(){
     float r=length(q);if(r>1.)discard;
     vec2 still=texture2D(field,q*span*.083).gb-.5;
     vec2 p=q*span*1.05+still*1.15,home=floor(p),in_=p-home;
     float near=8.,next=8.;vec2 slab=vec2(0.);
     for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
       vec2 g=vec2(float(x),float(y)),o=cell(home+g),d=g+o-in_;
       float l=dot(d,d);
       if(l<near){next=near;near=l;slab=o;}else if(l<next)next=l;
     }
     float gap=sqrt(next)-sqrt(near);
     float churn=texture2D(field,q*span*.12-vec2(.09,.04)*stamp).r;
     float grit=texture2D(field,q*span*.21+.37).r;
     float grown=smoothstep(r-.3,r+.06,power*1.34);
     // Uneven black gaps. Heat sits deep in the widest ones and never fills them.
     float width=(.02+.075*power+.03*hot)*grown*(.25+1.7*grit*grit);
     float fissure=1.-smoothstep(width*.6,width+.014,gap);
     float deep=(1.-smoothstep(width*.06,width*.62,gap))*step(.004,width);
     float lip=(1.-smoothstep(width,width+.12,gap))*grown;
     float hair=(1.-smoothstep(.006,.022,abs(grit-.5)))*grown;
     float edge=abs(r-.93-.075*still.y-.05*still.x);
     float rim=1.-smoothstep(.006,.02,edge);
     float rimHeat=exp(-edge*58.);
     float pulse=.72+.28*sin(stamp*(7.+9.*power)-r*5.);
     float heat=deep*(.05+.3*power+.65*power*power+1.15*hot)*(.1+1.5*churn*churn);
     heat+=lip*(.012+.05*power+.13*hot)*churn+rimHeat*(.3+.5*power)*pulse*(.45+churn)*(1.-hot*.85);
     heat+=(.01+.03*power+.05*hot)*churn*smoothstep(.1,.95,r);
     vec3 c=mix(vec3(2.,.1,.008),vec3(4.1,.86,.06),clamp(heat*.42,0.,1.))*heat;
     // Loose slabs settle at different heights, so each one takes its own shade.
     float dark=max(max(fissure*.96,lip*.55),max(rim*.7,hair*.6));
     dark=max(dark,grown*(.12+.46*slab.x)*(.5+.5*power));
     float soft=smoothstep(0.,.045,1.-r)*seen;
     gl_FragColor=vec4(c*soft,dark*soft);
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
   uniforms.span.value=r;uniforms.seen.value=1;
   const patch=footprint(target.x,target.z,target.y,r),buffer=mesh.userData.surface;
   mesh.position.set(patch.x,patch.h+.04,patch.z);
   buffer.begin(patch.tiles.length);buffer.write(patch,mesh.position,.04);buffer.finish();
   scene.add(mesh);list.push({mesh,patch,e,r,age:0,duration,persist,next:duration});
   return patch
 }
 function remove(i){const m=list[i].mesh;scene.remove(m);free.push(m);list.splice(i,1)}
 // A spent zone no longer hurts. Its cracks stay a moment and go cold.
 function cool(i){cooling.push({mesh:list[i].mesh,left:2.4});list.splice(i,1)}
 function tick(s,dt){
   s.danger=0;
   for(let i=cooling.length-1;i>=0;i--){
     const c=cooling[i],u=c.mesh.material.uniforms;c.left-=dt;
     u.stamp.value=s.t;u.hot.value=max(0,c.left/1.2-1.1);u.power.value=min(1,c.left);u.seen.value=min(1,c.left*1.1);
     if(c.left<=0){scene.remove(c.mesh);free.push(c.mesh);cooling.splice(i,1)}
   }
   for(let i=list.length-1;i>=0;i--){
     const v=list[i];v.age+=dt;const p=v.mesh.position,u=v.mesh.material.uniforms;
     if(v.age>v.duration+v.persist){cool(i);continue}
     if((v.e.dead||v.e.stagger)&&v.age<v.duration){remove(i);continue}
     u.stamp.value=s.t;u.power.value=min(1,v.age/v.duration);u.hot.value=v.age>=v.duration?1:0;
     const distance=hypot(s.p.x-p.x,s.p.z-p.z);
     const gap=distance<v.r?abs(s.p.y-(v.patch.height(s.p.x,s.p.z)+.04)):Infinity;
     if(gap<1.09){
       s.danger=max(s.danger,v.age<v.duration?v.age/v.duration:.89+.11*Math.cos(v.age*21))
     }
     if(v.age>=v.next){
       if(v.next===v.duration){
         fx.burst(p,'fire',23);snd.play('boom',p);throwDebris?.(p,'stone',12,null,.85);
         // Dust jumps along the rim and flame through the cracks.
         for(let k=0;k<12;k++){
           const a=k*2.4,far=v.r*(k%3?.9:.45);at.set(p.x+Math.cos(a)*far,p.y+.2,p.z+Math.sin(a)*far);
           fx.plume(at,k%3?'dust':'flame',k%3?1.05:1.25)
         }
       }
       v.next+=.47;
       if(distance<v.r*.94&&gap<.84)damage(13,p);
       fx.plume(p,'impact',.63)
     }
     if(v.persist&&v.age>v.duration){
       // Standing fire over the whole burning area, at a steady rate.
       v.lick=(v.lick||0)+dt*17;
       while(v.lick>1){
         v.lick--;const a=Math.random()*6.283,far=v.r*.9*Math.sqrt(Math.random());
         at.set(p.x+Math.cos(a)*far,p.y+.12,p.z+Math.sin(a)*far);
         const h=v.patch.height(at.x,at.z);if(h===h){at.y=h+.16;fx.plume(at,'flame',.8)}
       }
     }
   }
 }
 return {add,tick,clear(){
   while(list.length)remove(0);
   while(cooling.length){const m=cooling.pop().mesh;scene.remove(m);free.push(m)}
 }}
}
