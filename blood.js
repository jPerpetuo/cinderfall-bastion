// Blood on the floors is one thickness map per stage, seen from above. Drops, jets and pools add to it, and
// every floor material reads it back as a liquid: thin film, wet rim, deep dark middle. It lies on whatever
// the floor is made of, so no plate, joint or step cuts it. On walls it is a stain that lets the wall show.
import * as T from 'three';
import {W,H,WALL} from 'atlas';
import {floor,solid} from 'terrain';
import {device} from 'device';
const {min,max,abs,sin,cos,sqrt,hypot,PI}=Math,R=Math.random,V=T.Vector3;
const NOISE=`
float goreHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float goreNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(goreHash(i),goreHash(i+vec2(1.,0.)),f.x),mix(goreHash(i+vec2(0.,1.)),goreHash(i+vec2(1.)),f.x),f.y);}
`;
// The thickness and how it changes over the floor, through a curve instead of straight lines between
// texels. A texel is a few centimetres wide, and straight lines give a pool corners.
const CURVE=`
vec3 goreRead(sampler2D map,vec2 uv,vec2 grow){
  vec2 full=vec2(textureSize(map,0));int lod=int(clamp(floor(log2(max(1.,max(grow.x*full.x,grow.y*full.y)))),0.,6.));
  ivec2 size=textureSize(map,lod);vec2 p=uv*vec2(size)-.5,f=fract(p),g=1.-f;ivec2 i=ivec2(floor(p))-1;
  vec4 wx=vec4(g.x*g.x*g.x,4.-6.*f.x*f.x+3.*f.x*f.x*f.x,4.-6.*g.x*g.x+3.*g.x*g.x*g.x,f.x*f.x*f.x)/6.;
  vec4 wy=vec4(g.y*g.y*g.y,4.-6.*f.y*f.y+3.*f.y*f.y*f.y,4.-6.*g.y*g.y+3.*g.y*g.y*g.y,f.y*f.y*f.y)/6.;
  vec4 dx=vec4(-.5*g.x*g.x,1.5*f.x*f.x-2.*f.x,-1.5*f.x*f.x+f.x+.5,.5*f.x*f.x),dy=vec4(-.5*g.y*g.y,1.5*f.y*f.y-2.*f.y,-1.5*f.y*f.y+f.y+.5,.5*f.y*f.y);
  // Sixteen texels, a column of the matrix for each row of the map. Written out, as the driver takes long over loops.
  ivec4 X=clamp(i.x+ivec4(0,1,2,3),0,size.x-1),Y=clamp(i.y+ivec4(0,1,2,3),0,size.y-1);
  #define GORE(ROW) vec4(texelFetch(map,ivec2(X.x,ROW),lod).r,texelFetch(map,ivec2(X.y,ROW),lod).r,texelFetch(map,ivec2(X.z,ROW),lod).r,texelFetch(map,ivec2(X.w,ROW),lod).r)
  mat4 near=mat4(GORE(Y.x),GORE(Y.y),GORE(Y.z),GORE(Y.w));vec4 across=wx*near;
  return vec3(dot(across,wy),vec2(dot(dx*near,wy),dot(across,dy))*vec2(size));
}
`;
// `t` is the thickness, `at` a place on the surface in metres, `slope` how the thickness changes there.
const LIQUID=`
void goreLay(float t,vec2 at,vec3 flatN,vec3 slope,inout vec3 paint,inout float rough,inout float metal,inout vec3 bent,out float cover){
  // Every size of noise lies at its own angle, so none shows its grid. The fine one only frays the film:
  // in the liquid itself it would punch holes, and blood closes over a hole.
  vec2 turned=mat2(.80,.60,-.60,.80)*at,askew=mat2(.28,.96,-.96,.28)*at;
  float broad=goreNoise(turned*2.7),mid=goreNoise(askew*7.3),n=broad*.60+mid*.40;
  float h=t+(n-.5)*.26*smoothstep(.03,.15,t)*(1.-smoothstep(.34,.70,t));
  float wet=smoothstep(.180,.212,h),film=smoothstep(.06,.19,h+(goreNoise(turned*27.)-.5)*.05),deep=smoothstep(.20,.52,h);
  // Around the liquid the floor has drunk some of it.
  paint=mix(paint,paint*vec3(.19,.050,.041)+vec3(.0010,.0001,.0001),film*.88);
  paint=mix(paint,mix(vec3(.040,.0017,.0013),vec3(.0095,.0005,.0004),deep),wet*mix(.88,.995,deep));
  rough=mix(rough,mix(.30,.085,deep)+.05*(n-.5),wet*.98);metal*=1.-wet;
  // Surface tension lifts the rim. The middle lies flat whatever is under it.
  float rim=wet*(1.-smoothstep(.24,.50,h));vec3 g=slope*.020*rim;float l=length(g);if(l>.9)g*=.9/l;
  bent=normalize(mix(bent,normalize(flatN-g),wet*mix(.72,.985,deep)));
  cover=max(wet,film*.74);
}
`;
const DIAL={box:{value:new T.Vector4(0,0,1,1)},map:{value:null},now:{value:0}};

// Any opaque surface that can lie under a wound.
export function soak(mat){
 if(mat.userData.soaked)return;mat.userData.soaked=true;
 const first=mat.onBeforeCompile,key=mat.customProgramCacheKey.bind(mat),was=key();
 mat.onBeforeCompile=(s,r)=>{
   first.call(mat,s,r);s.uniforms.goreMap=DIAL.map;s.uniforms.goreBox=DIAL.box;
   s.vertexShader='varying vec3 vSoak;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
     {vec4 q=vec4(transformed,1.);
     #ifdef USE_INSTANCING
       q=instanceMatrix*q;
     #endif
     vSoak=(modelMatrix*q).xyz;}`);
   s.fragmentShader='varying vec3 vSoak;uniform sampler2D goreMap;uniform vec4 goreBox;\n'+NOISE+CURVE+LIQUID+s.fragmentShader.replace('#include <lights_physical_fragment>',`{
     vec2 spot=(vSoak.xz-goreBox.xy)*goreBox.zw,g=texture2D(goreMap,spot).rg;
     vec3 a=dFdx(vSoak),b=dFdy(vSoak),up=cross(a,b);up/=max(length(up),1e-12);
     if(g.r>.010&&up.y>.45&&abs(vSoak.y-(g.g*12.-1.))<.31){
       vec3 c=goreRead(goreMap,spot,max(abs(a.xz),abs(b.xz))*goreBox.zw);float spare;
       vec3 slope=vec3(c.y*goreBox.z,0.,c.z*goreBox.w);slope-=up*dot(slope,up);
       goreLay(c.x,vSoak.xz,normalize((viewMatrix*vec4(up,0.)).xyz),(viewMatrix*vec4(slope,0.)).xyz,diffuseColor.rgb,roughnessFactor,metalnessFactor,normal,spare);
     }}
     #include <lights_physical_fragment>`)
 };
 mat.customProgramCacheKey=()=>was+'|gore-v2'
}
// Dry pictures on a floor drown where fresh blood stands.
export function drown(mat){
 const first=mat.onBeforeCompile,was=mat.customProgramCacheKey();
 mat.onBeforeCompile=(s,r)=>{
   first.call(mat,s,r);s.uniforms.goreMap=DIAL.map;s.uniforms.goreBox=DIAL.box;
   s.vertexShader='varying vec3 vSoak;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
     {vec4 q=vec4(transformed,1.);
     #ifdef USE_INSTANCING
       q=instanceMatrix*q;
     #endif
     vSoak=(modelMatrix*q).xyz;}`);
   s.fragmentShader='varying vec3 vSoak;uniform sampler2D goreMap;uniform vec4 goreBox;\n'+s.fragmentShader.replace('#include <lights_physical_fragment>',`{
     vec2 g=texture2D(goreMap,(vSoak.xz-goreBox.xy)*goreBox.zw).rg;if(abs(vSoak.y-(g.g*12.-1.))<.12)diffuseColor.a*=1.-smoothstep(.12,.21,g.r);}
     #include <lights_physical_fragment>`)
 };
 mat.customProgramCacheKey=()=>was+'|drown'
}
// Everything already in a scene that takes it.
export function soakAll(root){
 const seen=new Set();
 root.traverse(o=>{for(const m of [o.material].flat())if(m?.isMeshStandardMaterial&&!seen.has(m)){seen.add(m);
   const k=String(m.customProgramCacheKey());if(m.transparent?/broken-deck/.test(k):!/heart|flesh|kin/.test(m.name+k))soak(m)}})
}

const MAXS=900;
function makeGore(){
 const wide=device.handheld?2048:4096,high=device.handheld?1536:3072;
 const rt=new T.WebGLRenderTarget(wide,high,{format:T.RGFormat,type:T.UnsignedByteType,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,depthBuffer:false,stencilBuffer:false});
 rt.texture.name='Blood / floors';rt.texture.anisotropy=4;rt.texture.colorSpace=T.NoColorSpace;DIAL.map.value=rt.texture;
 const flat=new T.OrthographicCamera(-1,1,1,-1,0,1),stage=new T.Scene(),ground=new T.Scene();
 // ---- One stamp: a drop, a jet or part of a pool ---------------------------------------------------
 const geo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);geo.index=quad.index;geo.setAttribute('position',quad.attributes.position);
 const lane=k=>new T.InstancedBufferAttribute(new Float32Array(MAXS*k),k).setUsage(T.DynamicDrawUsage),spot=lane(4),turn=lane(4),kind=lane(1);
 geo.setAttribute('spot',spot);geo.setAttribute('turn',turn);geo.setAttribute('kind',kind);geo.instanceCount=0;
 const ink=new T.Mesh(geo,new T.ShaderMaterial({uniforms:{goreBox:DIAL.box},depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
   vertexShader:`attribute vec4 spot,turn;attribute float kind;uniform vec4 goreBox;varying vec2 q;varying vec3 dial;
    void main(){q=position.xy;dial=vec3(turn.zw,kind);vec2 p=spot.xy+vec2(turn.y,turn.x)*q.y*spot.z+vec2(turn.x,-turn.y)*q.x*spot.w;gl_Position=vec4((p-goreBox.xy)*goreBox.zw*2.-1.,0.,1.);}`,
   fragmentShader:NOISE+`varying vec2 q;varying vec3 dial;
    void main(){
      float v=0.,x=abs(q.x),y=q.y,s=dial.y;
      if(dial.z<.5){
        // A share of a pool. The rim wanders, so no two shares end on the same line.
        float r=length(q);vec2 d=q/max(r,1e-4);r*=1.+.62*(goreNoise(d*1.7+s)-.5)+.34*(goreNoise(d*4.3+s*1.7)-.5)+.12*(goreNoise(q*7.+s)-.5);
        v=1.-smoothstep(.18,.92,r);
      }else if(dial.z<1.5){
        // A drop that came in at an angle: a round head and a tail that points where it was going.
        float head=1.-length(vec2(x,(y+.42)/.56)),tail=y>-.42?(1.-(y+.42)/1.40)*.50-x*(1.3+1.5*max(0.,y)):0.;
        v=max(head*1.75,tail*1.5);v=clamp(v,0.,1.);
      }else{
        // A jet dragged over the floor: beads on a broken line.
        float bead=goreNoise(vec2(y*7.+s,s)),run=1.-abs(y)*.55;v=clamp((1.-x*x*(1.4+2.6*bead))*run*(.25+1.1*bead)*(1.-smoothstep(.8,1.,abs(y))),0.,1.);
      }
      gl_FragColor=vec4(v*dial.x,0.,0.,0.);
    }`}));
 ink.frustumCulled=false;stage.add(ink);
 // ---- The height every cell of floor lies at -------------------------------------------------------
 const cells=new Float32Array(W*H),table=new T.DataTexture(cells,W,H,T.RedFormat,T.FloatType);
 ground.add(new T.Mesh(quad,new T.ShaderMaterial({uniforms:{goreBox:DIAL.box,table:{value:table}},depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 q;void main(){q=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`varying vec2 q;uniform sampler2D table;uniform vec4 goreBox;void main(){vec2 p=goreBox.xy+q/goreBox.zw;gl_FragColor=vec4(0.,(texture2D(table,(p+vec2(${W/2}.,${H/2}.))/vec2(${W}.,${H}.)).r+1.)/12.,0.,1.);}`})));
 ground.children[0].frustumCulled=false;

 let plan=null,fresh=true,count=0,clock=0,last=-1;const wells=[],falling=[],old=[];
 const ground_=new Float32Array(W*H),at=(x,z)=>{const i=Math.floor(x+W/2),j=Math.floor(z+H/2);return i<0||j<0||i>=W||j>=H?WALL:ground_[i+W*j]};
 // Add one stamp. `w` and `l` are half sizes in metres, `dx,dz` the way it points.
 function dab(x,z,w,l,dx,dz,power,type=0){
   if(count>=MAXS)return;const b=DIAL.box.value,small=1.15/min(wide*b.z,high*b.w),i=count++;
   if(w<small){power*=max(.45,w/small);w=small}if(l<small)l=small;
   spot.setXYZW(i,x,z,l,w);turn.setXYZW(i,dz,dx,power,R()*90);kind.setX(i,type)
 }
 // Does the drop land on the floor it was thrown over?
 const lands=(x,z,y)=>{const h=at(x,z);return h!==WALL&&abs(h-y)<.75};
 function drop(x,z,y,size,dx,dz,long=1,power=.9){if(!plan||!lands(x,z,y))return;const l=hypot(dx,dz)||1;dab(x,z,size,size*long,dx/l,dz/l,power,long>1.25?1:0)}
 // What leaves a wound in one instant: a cone of drops along the blow, longer the further they fly, a few
 // jets among them, and a little that falls straight down.
 function fan(p,dir,power=1,num=46){
   if(!plan)return;const y=floor(p.x,p.z,p.y+.3),l=dir?hypot(dir.x,dir.z):0,a0=l>.05?Math.atan2(dir.x,dir.z):R()*PI*2,cone=l>.05?.46:PI;
   for(let i=0;i<num;i++){
     const back=R()<.13,a=a0+(R()+R()+R()-1.5)*1.3*cone+(back?PI:0),d=(.25+4.3*R()**1.7)*power*(back?.4:1),fat=R()**4,s=(.013+.058*fat)*(.75+.5*power)/(1+.10*d);
     drop(p.x+sin(a)*d,p.z+cos(a)*d,y,s*(R()<.12?1.7:1),sin(a),cos(a),1+min(1.9,d*.62*R()),.62+.38*R())
   }
   // An artery throws a string of drops: they thin out along a bent line.
   for(let i=0;i<1.4+1.8*power;i++){
     let a=a0+(R()+R()-1)*1.5*cone,d=(.35+.5*R())*power,s=(.030+.026*R())*(.7+.4*power),x=p.x+sin(a)*d,z=p.z+cos(a)*d;const bend=(R()-.5)*.42,n=6+7*R();
     for(let j=0;j<n;j++){drop(x+(R()-.5)*.05,z+(R()-.5)*.05,y,s*(.55+.7*R()),sin(a),cos(a),1+R()*1.1,.8);const step=(.07+.13*R())*(1+j*.14)*power;a+=bend*.3;x+=sin(a)*step;z+=cos(a)*step;s*=.86}
   }
   for(let i=0;i<5;i++)dab(p.x+(R()-.5)*.5*power,p.z+(R()-.5)*.5*power,(.10+.13*R())*power,(.12+.16*R())*power,sin(a0),cos(a0),.30,0)
 }
 // A body empties: the pool grows for seconds, runs downhill on a ramp, and stops at walls.
 function well(p,radius=1,seconds=5.5,dir=null){
   if(!plan)return;const y=floor(p.x,p.z,p.y+.3),gx=(floor(p.x+.4,p.z,y+.5)-floor(p.x-.4,p.z,y+.5))/.8,gz=(floor(p.x,p.z+.4,y+.5)-floor(p.x,p.z-.4,y+.5))/.8,slope=hypot(gx,gz);
   const run=slope>.1&&slope<.8?1:0;wells.push({x:p.x,z:p.z,y,radius,t:0,all:seconds,next:0,fx:run?-gx/slope:0,fz:run?-gz/slope:0,run,ax:(R()-.5)*.5,az:(R()-.5)*.5});if(wells.length>14)wells.shift()
 }
 function seep(dt){
   for(let i=wells.length-1;i>=0;i--){
     const w=wells[i];w.t+=dt;w.next-=dt;if(w.t>=w.all){wells.splice(i,1);continue}if(w.next>0)continue;w.next=.07;
     const u=w.t/w.all,r=w.radius*(.24+.76*sqrt(u)),a=R()*PI*2,d=r*.52*sqrt(R()),x=w.x+w.ax*u*w.radius+sin(a)*d*(1-.35*w.run)+w.fx*u*2.3*w.radius*R(),z=w.z+w.az*u*w.radius+cos(a)*d*(1-.35*w.run)+w.fz*u*2.3*w.radius*R();
     const h=at(x,z);if(h===WALL||abs(h-w.y)>1.4)continue;const s=r*(.34+.34*R());dab(x,z,s*(1-.4*w.run),s*(w.run?1.5:.8+.4*R()),w.run?w.fx:sin(a*3),w.run?w.fz:cos(a*3),.085+.05*(1-u),0)
   }
 }
 // A thrown drop stains where it comes down, at the moment it does.
 const DRAG=1.35,PULL=15.5;
 function follow(px,py,pz,vx,vy,vz,size,base,ink){
   if(!plan||ink||falling.length>420)return;let lo=0,hi=1.3;const y=t=>{const e=1-Math.exp(-DRAG*t);return py+vy*e/DRAG-PULL/DRAG*(t-e/DRAG)};
   if(y(hi)>base)return;for(let i=0;i<9;i++){const m=(lo+hi)/2;if(y(m)>base)lo=m;else hi=m}
   const e=(1-Math.exp(-DRAG*hi))/DRAG,left=Math.exp(-DRAG*hi),pace=hypot(vx,vz)*left,down=abs(vy*left-PULL*e);
   falling.push([clock+hi,px+vx*e,pz+vz*e,base,size*(1.5+1.5*R()),vx,vz,1+min(1.8,.9*R()*pace/max(1,down))])
 }
 // What was on the floors before anybody came. It dried long ago: thin enough to be a stain, without a shine.
 function past(k,x,z,w,l,spin,power=1){old.push([k,x,z,w,l,spin,power])}
 function relic([k,x,z,w,l,spin,power]){
   const dx=sin(spin),dz=cos(spin),n=11;for(let i=0;i<n;i++){const a=R()*PI*2,d=.55*sqrt(R()),u=sin(a)*d*w,v=cos(a)*d*l,s=.30+.26*R();dab(x+dz*u+dx*v,z-dx*u+dz*v,w*s,l*s,dx,dz,.032*power,0)}
   for(let i=0;i<9;i++){const a=R()*PI*2,d=.9+1.1*R();dab(x+sin(a)*d*w,z+cos(a)*d*l,.012+.05*R()**3,.02+.05*R()**2,sin(a),cos(a),.18*power,1)}
 }

 // ---- Walls ----------------------------------------------------------------------------------------
 // On a wall blood is a stain first: what is wet darkens the wall and leaves its grain in sight. The stain is
 // multiplied into the lit wall, and only the thick places add a dull shine of their own.
 const WALLS=device.handheld?40:84,sheet=(()=>{
   const N=device.handheld?512:768,Q=N/768,c=document.createElement('canvas');c.width=c.height=2*N;const g=c.getContext('2d',{willReadFrequently:true}),image=g.createImageData(2*N,2*N);
   const thick=new Float32Array(N*N),run=new Float32Array(N*N),when=new Float32Array(N*N);let seed=77;const r=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
   const put=(f,x,y,a,b,ang,p)=>{const co=cos(ang),si=sin(ang),m=Math.ceil(max(a,b))+1;for(let j=max(0,y-m|0);j<min(N,y+m);j++)for(let i=max(0,x-m|0);i<min(N,x+m);i++){const u=((i-x)*co+(j-y)*si)/a,v=((j-y)*co-(i-x)*si)/b,q=1-u*u-v*v;if(q>0)f[i+N*j]=min(1.1,max(f[i+N*j],min(1,q*1.8)*p))}};
   const table=Float32Array.from({length:4096},r),value=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),q=(a,b)=>table[(a*157+b*2713)&4095],s=x-i,t=y-j,u=s*s*(3-2*s),v=t*t*(3-2*t);return (q(i,j)*(1-u)+q(i+1,j)*u)*(1-v)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*v};
   for(let cell=0;cell<4;cell++){
     thick.fill(0);run.fill(0);when.fill(0);const cx=N*.5,cy=N*.31,lean=r()*2*PI,o=cell*31.7;
     // Where it struck: a torn blot, thin in most places, with bare wall showing through.
     const reach=N*(.10+.035*r());for(let j=0;j<N*.7;j++)for(let i=0;i<N;i++){
       const x=i-cx,y=j-cy,d=hypot(x,y);if(d>reach*2.4)continue;const a=Math.atan2(y,x),ca=cos(a),sa=sin(a);
       const far=reach*(.42+.85*value(ca*1.6+o,sa*1.6+9)+.75*value(ca*5.5+o,sa*5.5+3)**2+.22*cos(a-lean)),q=1-d/far;if(q<=0)continue;
       const v=value(i/Q/46+o,j/Q/46)*.6+value(i/Q/15,j/Q/15+o)*.28+value(i/Q/5+o,j/Q/5)*.12;thick[i+N*j]=max(0,min(1,(q*1.5+.10)*(.20+1.25*v)-.10*(1-q)))
     }
     // Spatter: hundreds of specks, a few real drops, drawn out along the way they flew.
     for(let i=0;i<900;i++){const a=lean+(r()+r()+r()-1.5)*2.6,d=reach*(.55+2.6*r()**1.7),s=Q*(.75+1.1*r()**2+5.2*r()**14);put(thick,cx+cos(a)*d*1.06,cy+sin(a)*d*.94,s*(1.15+1.7*r()*d/N*2),s,a,.28+.55*r())}
     for(let i=0;i<9;i++){const a=lean+(r()-.5)*4.4,k=9+r()*9|0;let d=reach*(.7+.5*r());for(let j=0;j<k;j++){d+=Q*(6+9*r());const s=Q*(1.9-1.1*j/k)*(.6+.7*r());put(thick,cx+cos(a)*d+r()*2,cy+sin(a)*d*.94+r()*2,s*(1.4+1.5*r()),s,a,.45+.4*r())}}
     // Runs are thin and unbroken. They leave the heavy places one after the other and stop at their own height.
     for(let i=0,k=5+r()*4|0;i<k;i++){
       let x=cx+(r()-.5)*reach*1.5,sway=0;const y0=cy+reach*(.05+.35*r()),len=N*(.07+.44*r()**1.7),w=Q*(1.35+1.15*r()),late=.25*r();
       for(let q=0;q<len;q+=Q){sway=sway*.97+(r()-.5)*.10*Q;x+=sway*.35;const y=y0+q,u=q/len,s=w*(1.15-.42*u+(q>len-7*Q?.55:0)+.9*Math.exp(-q/(9*Q)));if(y>=N-3)break;
         put(run,x,y,s,s*1.3,0,.62+.24*(1-u));for(let m=-7;m<=7;m++){const f=(x+m|0)+N*(y|0);if(!when[f])when[f]=.02+min(.97,late+q/N*1.5);if(!when[f+N])when[f+N]=when[f]}}
     }
     for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=i+N*j,z=4*(i+(cell&1)*N+2*N*(j+(cell>>1)*N)),f=min(1,min(i,j,N-1-i,N-1-j)/(14*Q));image.data[z]=255*min(1,thick[k]*f);image.data[z+1]=255*min(1,run[k]*f);image.data[z+2]=255*min(1,when[k]);image.data[z+3]=255}
   }
   g.putImageData(image,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.anisotropy=8;t.flipY=false;return t
 })();
 const face=new T.PlaneGeometry(1,1),tag=new T.InstancedBufferAttribute(new Float32Array(WALLS*3),3).setUsage(T.DynamicDrawUsage);face.setAttribute('tag',tag);
 const PLACE=`float cell=abs(tag.x)-1.;vec2 f=vec2(tag.x<0.?1.-uv.x:uv.x,1.-uv.y);vCell=(vec2(mod(cell,2.),floor(cell*.5))+.004+f*.992)*.5;vBorn=tag.y;vMetre=(uv-.5)*tag.z+tag.y;`;
 // x: the stain, y: what is thick enough to stay wet, z: the thickest. Grain finer than the sheet frays the borders.
 const STAIN=`varying vec2 vCell,vMetre;varying float vBorn;uniform sampler2D sheet;uniform float goreNow;
`+NOISE+`vec3 stain(){
   vec3 g=texture2D(sheet,vCell).rgb;float ran=vBorn<0.?0.:1.-exp(-(goreNow-vBorn)*.55),t=max(g.r,g.g*(1.-smoothstep(ran-.03,ran,g.b)));if(t<.012)discard;
   float fine=1.-smoothstep(.0012,.006,length(fwidth(vMetre))),a=goreNoise(mat2(.80,.60,-.60,.80)*vMetre*95.)-.5,b=goreNoise(mat2(.28,.96,-.96,.28)*vMetre*31.)-.5;
   t=max(0.,t+(a*.16+b*.18)*fine*smoothstep(.02,.16,t)*(1.-smoothstep(.45,.9,t)));
   return vec3(smoothstep(.0,.40,t),smoothstep(.40,.70,t),smoothstep(.66,1.,t));
 }
`;
 const feed={sheet:{value:sheet},goreNow:DIAL.now},same={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2};
 const dye=new T.ShaderMaterial({...same,name:'Blood / wall stain',uniforms:feed,blending:T.CustomBlending,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
   vertexShader:`attribute vec3 tag;varying vec2 vCell,vMetre;varying float vBorn;void main(){${PLACE}gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
   fragmentShader:STAIN+`void main(){vec3 s=stain(),c=mix(vec3(1.),vec3(.40,.085,.070),s.x);c=mix(c,vec3(.150,.0150,.0115),s.y);c=mix(c,vec3(.070,.0055,.0045),s.z);gl_FragColor=vec4(c,1.);}`});
 const sheen=new T.MeshStandardMaterial({...same,color:0x000000,metalness:0,roughness:.4,envMapIntensity:.55,blending:T.AdditiveBlending,fog:false});sheen.name='Blood / wall sheen';
 sheen.onBeforeCompile=s=>{
   Object.assign(s.uniforms,feed);
   s.vertexShader='attribute vec3 tag;varying vec2 vCell,vMetre;varying float vBorn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+PLACE);
   s.fragmentShader=STAIN+s.fragmentShader.replace('#include <lights_physical_fragment>',`{
     vec3 k=stain();if(k.y<.02)discard;
     // It follows the wall it lies on: uneven, never a bead of glass.
     vec2 lie=vec2(goreNoise(vMetre*38.)-.5,goreNoise(vMetre.yx*41.+7.)-.5)+.6*vec2(goreNoise(vMetre*120.)-.5,goreNoise(vMetre.yx*127.)-.5);
     normal=normalize(normal+.42*vec3(lie,0.));roughnessFactor=mix(.62,.44,k.z);diffuseColor.rgb=vec3(.060,.0024,.0018)*k.y;diffuseColor.a=k.y*mix(.05,.12,k.z);
   }
   #include <lights_physical_fragment>`)
 };sheen.customProgramCacheKey=()=>'gore-wall-v4';
 const walls=new T.InstancedMesh(face,dye,WALLS),shine=new T.InstancedMesh(face,sheen,WALLS);walls.name='Blood / walls';shine.name='Blood / wall sheen';shine.instanceMatrix=walls.instanceMatrix;walls.add(shine);
 for(const [k,o] of [walls,shine].entries()){o.frustumCulled=false;o.count=0;o.renderOrder=2+k}walls.instanceMatrix.setUsage(T.DynamicDrawUsage);
 let slot=0;const n=new V(),u=new V(),w=new V(),o=new T.Matrix4(),q=new V(),probe=(x,y,z)=>solid(x,y,z);
 // Shelves, machines and heaps stop a drop like a box would, but there is no flat face on them to hold a mark.
 const LOOSE=/rack|gear|pile|fire|seat|drill|fallen|pump|table|desk|range/;
 function wall(p,normal,size){
   n.copy(normal).normalize();q.copy(p).addScaledVector(n,-.1);if(plan?.solids.some(s=>LOOSE.test(s.type)&&q.x>s.x0&&q.x<s.x1&&q.z>s.z0&&q.z<s.z1))return;
   const upright=abs(n.y)<.6;u.set(0,1,0);if(!upright)u.set(R()-.5,0,R()-.5);w.crossVectors(u,n).normalize();u.crossVectors(n,w).normalize();
   const roll=upright?(R()-.5)*.16:0;q.copy(w);w.multiplyScalar(cos(roll)).addScaledVector(u,sin(roll));u.multiplyScalar(cos(roll)).addScaledVector(q,-sin(roll));
   // A mark that would hang over an edge shrinks. Marks do not hang in the air.
   for(let turn=0;turn<3;turn++){let hold=0;for(const [a,b] of [[.42,0],[-.42,0],[0,.34],[0,-.5]]){q.copy(p).addScaledVector(w,a*size).addScaledVector(u,b*size).addScaledVector(n,-.08);if(probe(q.x,q.y,q.z))hold++}if(hold===4)break;size*=.62}
   if(size<.12)return;const i=slot;slot=(slot+1)%WALLS;q.copy(p).addScaledVector(n,.012+.006*R()).addScaledVector(u,-.17*size*1.35);
   o.makeBasis(w.clone().multiplyScalar(size*1.35),u.clone().multiplyScalar(size*1.35),n).setPosition(q);walls.setMatrixAt(i,o);tag.setXYZ(i,(1+(R()*4|0))*(R()<.5?-1:1),upright?clock:-1,size*1.35);
   walls.count=shine.count=max(walls.count,i+1);walls.instanceMatrix.needsUpdate=tag.needsUpdate=true
 }

 // ---- Life of the map ------------------------------------------------------------------------------
 // A new stage: fit the map to its rooms and forget what was spilled in the last one.
 function fit(p=plan){
   plan=p;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const k of p.live){const r=p.rooms.get(k),e=k===0?2:1.5;x0=min(x0,r.x-r.hx-e);x1=max(x1,r.x+r.hx+e);z0=min(z0,r.z-r.hz-e);z1=max(z1,r.z+r.hz+e)}
   DIAL.box.value.set(x0,z0,1/(x1-x0),1/(z1-z0));
   // Walls take the height of the floor beside them, so the last strip in front of a wall is not lost.
   ground_.set(p.h);
   // Blood runs under whatever stands on legs.
   for(const s of p.solids)if(/table|rack|flipped|fallen/.test(s.type))for(let j=Math.floor(s.z0+H/2);j<=Math.floor(s.z1+H/2);j++)for(let i=Math.floor(s.x0+W/2);i<=Math.floor(s.x1+W/2);i++)if(ground_[i+W*j]!==WALL)ground_[i+W*j]=s.base;
   cells.set(ground_);for(let pass=0;pass<2;pass++){const c=cells.slice();for(let i=W;i<W*H-W;i++)if(c[i]===WALL)for(const s of [1,-1,W,-W])if(c[i+s]!==WALL){cells[i]=c[i+s];break}}for(let i=0;i<W*H;i++)if(cells[i]===WALL)cells[i]=-1;
   table.needsUpdate=true;fresh=true;count=0;wells.length=falling.length=0;walls.count=shine.count=slot=0;for(const a of old)if(p.live.has(a[0]))relic(a)
 }
 function update(dt){
   clock+=dt;DIAL.now.value=clock;if(!plan)return;seep(dt);
   for(let i=falling.length-1;i>=0;i--){const f=falling[i];if(f[0]>clock)continue;drop(f[1],f[2],f[3],f[4],f[5],f[6],f[7],.8);falling[i]=falling[falling.length-1];falling.pop()}
 }
 function flush(r){
   if(!plan||!(fresh||count&&clock-last>.03||count>MAXS*.8))return;last=clock;
   const was=r.getRenderTarget(),auto=r.autoClear,shade=r.shadowMap.autoUpdate;r.autoClear=false;r.shadowMap.autoUpdate=false;r.setRenderTarget(rt);
   if(fresh){fresh=false;r.render(ground,flat)}
   if(count){for(const a of [spot,turn,kind]){a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true}geo.instanceCount=count;r.render(stage,flat);count=0}
   r.setRenderTarget(was);r.autoClear=auto;r.shadowMap.autoUpdate=shade
 }
 return {fit,update,flush,drop,fan,well,follow,past,wall,walls,rt,lands,get load(){return {wells:wells.length,falling:falling.length,walls:walls.count}}}
}
export const gore=makeGore();
