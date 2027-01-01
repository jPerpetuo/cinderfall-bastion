import {outward} from 'atlas';
import {bytes} from 'packed';
import * as T from 'three';
import {blight} from 'blight';
import {tissue,form,film} from 'hide';
import {relief} from 'surfaces';
const tau=Math.PI*2,V=T.Vector3;

// A rain seed denotes a collision, not a point on a moving camera rig.
// World-space trajectories and their impact rings share seed and clock.
const trajectory=`
uniform float clock,flash;
attribute vec4 seed;
varying vec2 p;
varying vec3 hue;
varying float gain,age;
void main(){
 float speed=1.03+seed.z*.57;
 float cycle=clock*speed+seed.w*173.;
 float splash=floor(cycle);
 #ifdef FALL_PATH
   splash+=1.;
 #endif
 // A fresh wind lane for each impact. Use the previous impact while
 // rendering the ripples and the next impact while the streak falls.
 vec2 X=(fract(seed.xy+splash*(seed.zw*vec2(.284,.319)+vec2(.382,.727)))-.5)*vec2(59.6,67.6);
 vec2 q=abs(X);
 float h=(q.x>21.&&q.y<30.&&q.y>4.)?min(4.2,(30.-q.y)*.42):0.;
 bool cabinet=all(lessThan(abs(q-10.),vec2(2.1,1.65)));
 if(cabinet)h=2.46;
 if(all(lessThan(abs(q-vec2(18.,22.)),vec2(1.65,2.25))))h=3.36;
 float hitTime=(splash-seed.w*173.)/speed;
 age=fract(cycle);
 float wind=.292+.054*sin(hitTime*1.13+X.x*.136);
 float lava=exp(-.41*abs(q.x-13.48))*.73+smoothstep(12.,27.,-X.y);
 hue=mix(vec3(.20,.24,.28),vec3(.95,.30,.10),min(1.,lava));
 hue+=vec3(.62,.79,1.)*flash;
 vec3 base=vec3(X.x,h+.019,X.y);
 p=uv*2.-1.;
`;
const rainVertex='#define FALL_PATH\n'+trajectory+`
 float up=(1.-age)*17.3;
 vec3 world=base+vec3(-wind,1.,.064)*up;
 float d=distance(world,cameraPosition);
 vec3 dir=mat3(viewMatrix)*vec3(-wind,1.,.064);
 vec2 side=normalize(vec2(dir.y,-dir.x)+vec2(.00001));
 vec4 v=viewMatrix*vec4(world,1.);
 v.xyz+=dir*uv.y*(.29+.48*seed.z);
 // A little over one pixel of half-width keeps fast streaks from being
 // mistaken for high-frequency specular noise in the temporal pass.
 v.xy+=side*p.x*max(.005+.004*seed.w,d*(.00132+.00058*seed.z));
 gain=(.275+.673*seed.w*seed.w)*smoothstep(1.1,3.,d)*(1.-smoothstep(9.,29.,d));
 gain*=smoothstep(0.,.082,age)*(1.-smoothstep(.992,1.,age));
 gl_Position=gain>.0001?projectionMatrix*v:vec4(0.,0.,-3.,1.);
}`;
const rainFrag=`
varying vec2 p;varying vec3 hue;varying float gain;
void main(){
 float a=(1.-p.x*p.x)*(1.-p.y*p.y)*(.76-.48*p.y);
 gl_FragColor=vec4(hue,gain*a);
}`;
const ringsVertex=trajectory+`
 float d=distance(base,cameraPosition);
 vec2 delta=p*(.05+.134*age);
 base.xz+=delta;
 if(q.x>21.&&q.y>20.&&q.y<30.)base.y+=.014-sign(base.z)*delta.y*.42;
 gain=(.23+.39*seed.z)*(1.-smoothstep(5.,17.,d));
 gain*=1.-smoothstep(.17,.98,age);
 if(abs(q.x-11.45)<.52)gain=0.;
 gl_Position=gain>.0001?projectionMatrix*viewMatrix*vec4(base,1.):vec4(0.,0.,-3.,1.);
}`;
const ringsFrag=`
varying vec2 p;varying vec3 hue;varying float gain,age;
void main(){
 float d=length(p);
 float edge=min(.26,max(.036,.83*fwidth(d)));
 float radius=.15+.775*sqrt(age);
 float a=1.-smoothstep(0.,edge,abs(d-radius));
 float b=1.-smoothstep(0.,edge,abs(d-radius+.31));
 float glint=.15+.77*pow(abs(dot(p,vec2(.88,.47)))/max(d,.001),3.);
 gl_FragColor=vec4(hue,gain*glint*(.84*a+.39*b*smoothstep(.15,.47,age)+.42*max(0.,1.-d*2.-age*12.)));
}`;
const crownVertex=trajectory+`
 float d=distance(base,cameraPosition);
 age*=4.2;
 vec4 v=viewMatrix*vec4(base,1.);
 v.xy+=vec2(p.x*(.047+.071*age),uv.y*(.067+.069*seed.w));
 gain=(.39+.75*seed.w)*(1.-smoothstep(4.,19.,d))*(1.-smoothstep(.34,1.,age));
 gl_Position=gain>.0001?projectionMatrix*v:vec4(0.,0.,-3.,1.);
}`;
const crownFrag=`
varying vec2 p;varying vec3 hue;varying float gain,age;
void main(){
 vec2 q=vec2(abs(p.x),.5*p.y+.5);
 float h=age*(1.-age);
 float side=1.-smoothstep(.038,.172,length((q-vec2(.33+.42*age,(2.41+.68*sign(p.x))*h))*vec2(1.3,1.)));
 float tooth=1.-smoothstep(.061,.227,length((p-vec2(-.124,7.*h-.89))*vec2(1.1,.66)));
 gl_FragColor=vec4(hue,gain*(side+tooth));
}`;
const ashVertex=`
uniform float clock;
attribute vec4 seed;
varying vec2 p;varying vec3 hue;varying float gain;
void main(){
 float side=seed.x<.5?-1.:1.;
 float x=side*(30.+fract(seed.x*2.)*47.);
 float z=(seed.y-.5)*(abs(x)<46.?6.5:42.);
 float life=fract(seed.z+clock*(.066+.147*seed.w));
 float y=.31+life*(abs(x)<46.?5.48:9.);
 vec3 point=vec3(x+.52*cos(life*11.+seed.z*143.),y,z+.24*sin(clock*1.4+seed.w*16.));
 p=2.*uv-1.;
 vec4 v=viewMatrix*vec4(point,1.);
 bool ember=seed.w>.76;
 hue=ember?vec3(3.5,.417,.031):vec3(.39,.35,.32);
 gain=sin(life*3.14159)*(.25+.45*seed.w)*(1.-smoothstep(9.,18.,-v.z));
 float a=seed.z*12.+clock*1.5;
 v.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*p*vec2(.65,1.4)*(.004+seed.y*.009);
 gl_Position=projectionMatrix*v;
}`;

// Atmospheric bolt meshes are ribbons with a wide, dim ion sheath and a
// narrow core. Their forks are subordinate to the cloud illumination.
function arcs(scene,rnd,flash){
 const verts=[],bright=[],idx=[],strike={value:1};
 function branch(a,b,rad,steps,generation,lane){
   // Midpoint displacement gives a continuous irregular path. Share
   // ribbon vertices across bends so thin high-intensity cores stay lit.
   let points=[a,b],scale=a.distanceTo(b)*.265;
   for(let step=0;step<steps;step++){
     const next=[a];
     for(let i=1;i<points.length;i++){
       const q=points[i-1].clone().lerp(points[i],.43+rnd()*.14);
       q.x+=(rnd()-.5)*scale;q.y+=(rnd()-.5)*scale*.26;q.z+=(rnd()-.5)*scale*.68;
       next.push(q,points[i])
     }
     scale*=.581;points=next
   }
   const count=points.length-1;
   for(let i=0;i<=count;i++){
     const pt=points[i],k=verts.length/3;
     const tangent=points[Math.min(i+1,count)].clone().sub(points[Math.max(0,i-1)]);
     const gain=generation===0?1.:1.-i/count;
     const axis=tangent.cross(pt).normalize().multiplyScalar(rad);
     for(let s of [-1,1]){
       verts.push(pt.x+axis.x*s,pt.y+axis.y*s,pt.z+axis.z*s);
       bright.push(s,lane*rad*gain)
     }
     if(i>0)idx.push(k-2,k-1,k,k,k-1,k+1)
   }
   if(generation===2)return;
   const forks=generation===0?8:2;
   for(let i=0;i<forks;i++){
      const v=points[Math.floor(count*(.14+rnd()*.58))],side=rnd()<.5?-1:1;
      const length=generation===0?.5+rnd()*.77:.26+rnd()*.34;
      const q=v.clone().add(new V(side*(4.2+rnd()*6.2),-2.9-rnd()*9.8,(rnd()-.5)*5.2).multiplyScalar(length));
      branch(v,q,rad*.52,steps-2,generation+1,lane)
   }
 }
 for(let k=0;k<4;k++){
   const sign=k%2?-1:1;
   const a=new V(sign*(14+rnd()*11),61,k<2?-49:48);
   branch(a,new V(sign*(5+rnd()*12),8,a.z*.81),.91,7,0,sign)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(bright,2));g.setIndex(idx);
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
 uniforms:{flash,strike}, vertexShader:`uniform float strike;varying vec2 st;void main(){
   st=uv;st.y=max(0.,strike*uv.y);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
 }`,
 fragmentShader:`uniform float flash;varying vec2 st;void main(){
   float d=abs(st.x);
   float power=(exp(-5.4*d)*.92+exp(-26.*d)*7.)*flash*st.y;
   gl_FragColor=vec4(vec3(.57,.78,1.)*power,1.);
 }`});
 m.forceSinglePass=true; const arc=new T.Mesh(g,m);scene.add(arc);return arc
}

function showers(scene,rnd,clock,flash){
 const base=new T.PlaneGeometry(1,1);
 const particles=12900;
 const seeds=new T.InstancedBufferAttribute(Float32Array.from({length:particles*4},rnd),4);
 function sheet(name,vertexShader,fragmentShader,order){
   const g=new T.InstancedBufferGeometry();
   g.setIndex(base.index);g.setAttribute('position',base.attributes.position);g.setAttribute('uv',base.attributes.uv);
   g.setAttribute('seed',seeds);
   const m=new T.ShaderMaterial({uniforms:{clock,flash},transparent:true,blending:T.AdditiveBlending,
    side:T.DoubleSide,depthWrite:false,vertexShader,fragmentShader});
   m.forceSinglePass=true;
   const obj=new T.Mesh(g,m);obj.frustumCulled=false;obj.name=name;obj.renderOrder=order;scene.add(obj);return obj
 }
 const fall=sheet('Wind-driven rain',rainVertex,rainFrag,26);
 const ripples=sheet('Capillary ripples',ringsVertex,ringsFrag,22);
 const crown=sheet('Spray',crownVertex,crownFrag,23);
 const ash=sheet('Vault embers',ashVertex,rainFrag,25);
 const bolt=arcs(scene,rnd,flash);
 return (x,opt,cycle)=>{
   let n=Math.round(particles*(opt.rain??100)/100);
   for(let obj of [fall,ripples,crown]){
     obj.visible=n>0;
     obj.geometry.instanceCount=obj===fall?n:Math.ceil(n*.41)
   }
   ash.geometry.instanceCount=Math.ceil((opt.particles??100)*2.35);
   ash.visible=false;
   bolt.visible=flash.value>.02&&x<29.;
   bolt.material.uniforms.strike.value=cycle<10.||cycle>16.&&cycle<25.?-1:1
 }
}

// Coagulated impact fans with downward rivulets, broken surface tension
// and directional satellites. Reuse the one atlas for walls and deck plates.
function bloodMap(rnd,vertical){
 const c=document.createElement('canvas');c.width=c.height=512;
 const pen=c.getContext('2d');pen.translate(256,vertical?128:256);
 const cols=['#750a09','#400308','#4b0607','#2b0508','#6a0404','#8d130b','#400507'];
 function spot(x,y,w,h,a){
   pen.fillStyle=cols[Math.floor(rnd()*cols.length)];
   pen.beginPath();pen.ellipse(x,y,w,h,a,0,tau);pen.fill()
 }
 for(let j=0;j<2700;j++){
   const a=rnd()*tau,k=rnd()**.65;
   const l=k*(91+18*Math.sin(5*a)+10*Math.cos(13*a)+22*Math.sin(3*a));
   const x=Math.cos(a)*l,y=Math.sin(a)*l*(vertical?.54:.89);
   const r=(1.3+21*rnd()**4)*(1.36-k);
   spot(x,y,r*1.8,r,a)
 }
 for(let j=0;j<69;j++){
   const a=rnd()*tau,len=43+173*rnd(),x=(rnd()-.5)*67,y=(rnd()-.5)*52;
   for(let i=0;i<26;i++){
      const t=rnd(),b=a+(rnd()-.5)*.189,d=t*len,r=.42+3.7*rnd()**3;
      spot(x+d*Math.cos(b),y+d*Math.sin(b)*(vertical?.43:1),r*(1.32+t),r*.81,b)
   }
 }
 if(vertical){
   for(let i=0;i<71;i++){
     let x=(rnd()-.5)*197,y=(rnd()-.5)*82;
     const f=rnd()**2.61;
     const length=(29+310*f)*(1-.006*Math.abs(x)),size=.5+3.7*f*rnd();
     for(let j=0;j<length;j+=1.5){x+=(rnd()-.5)*.72;spot(x,y+j,size*(.51+.52*rnd()),2.4,0)}
     spot(x,y+length,size*1.53,size*2.14,0)
   }
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map
}
// The meat of the nests and of what hangs in the rooms: bundles of muscle, a pale skin that still covers
// part of them, sinew on the ridges and old blood in between. `laid` is for shapes that carry their own
// lengths in metres (uv), so the bundles follow a root or a wall. Anything else is wrapped from three sides.
export function fleshMaterial(m,laid=false){
 const flesh=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:0});flesh.name='Meat';
 flesh.onBeforeCompile=s=>{
   s.uniforms.bile={value:m.field};s.uniforms.tissueSet=tissue();
   s.vertexShader='attribute float iron;varying float castIron;varying vec3 dermis,restN;varying vec2 along;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     castIron=iron;dermis=position;restN=normal;${laid?'along=uv;':'along=vec2(0.);'}
   `);
   s.fragmentShader='varying float castIron;varying vec3 dermis,restN;varying vec2 along;uniform sampler2D bile;\n'+relief+form+film+(laid?`
     // Two sizes of the same tissue. \`rise\` gets the change per pixel of folds and of fibres.
     vec4 lay(vec2 q,out vec4 rise){
       float e=max(.003,.6*length(fwidth(q)));vec4 h=texture2D(tissueSet,q);
       vec2 u=(texture2D(tissueSet,q+vec2(e,0.)).rg-h.rg)/e,v=(texture2D(tissueSet,q+vec2(0.,e)).rg-h.rg)/e,x=dFdx(q),y=dFdy(q);
       rise=vec4(u*x.x+v*x.y,u*y.x+v*y.y);return h;
     }
`:'')+s.fragmentShader
   .replace('#include <map_fragment>',`
     #include <map_fragment>
     vec4 big,small,H,F;
     ${laid?`vec2 q=along*.62;q+=.035*vec2(sin(6.2832*q.y+2.*sin(6.2832*q.x)),sin(6.2832*q.x+1.7*q.y));
     H=lay(q,big);F=lay(q*vec2(3.,2.)+.37,small);`:`vec3 X,Y,Z,p=dermis*2.1;H=tissueForm(p,normalize(restN),X,Y,Z);vec3 px=dFdx(p),py=dFdy(p);
     big=vec4(X.rg*px.x+Y.rg*px.y+Z.rg*px.z,X.rg*py.x+Y.rg*py.y+Z.rg*py.z);F=H.grba;small=vec4(0.);`}
     vec3 clots=texture2D(bile,${laid?'along*.31':'dermis.xy*.8+dermis.z*vec2(.54,-.74)'}).rgb;
     float marrow=(1.-castIron)*smoothstep(.10,.30,vColor.g),bare=(1.-castIron)*(1.-marrow);
     float skinned=bare*smoothstep(.47,.60,H.a*.55+clots.g*.45),clot=bare*(1.-smoothstep(.36,.47,H.a*.5+clots.r*.5));
     float strand=H.g*(.62+.38*F.g),fold=H.r*(.72+.28*F.r),body=mix(strand,.35+.65*fold,skinned);
     float vein=skinned*pow(1.-abs(2.*texture2D(bile,${laid?'along*.62+H.rg*.03':'dermis.zy*1.4+dermis.x*.6'}).g-1.),16.);
     float tone=.34+2.5*dot(vColor.rgb,vec3(.8,.2,0.));
     vec3 muscle=mix(vec3(.016,.0040,.0034),vec3(.150,.036,.026),smoothstep(.10,.85,strand))*tone;
     vec3 veil=mix(vec3(.056,.019,.015),vec3(.172,.082,.064),smoothstep(.10,.80,fold))*tone;
     vec3 meat=mix(mix(muscle,veil,skinned*.86),vec3(.024,.0022,.0050),vein*.75);
     vec3 coarse=texture2D(bile,${laid?'along*.83+.19':'dermis.zy*1.9+dermis.x*.7'}).rgb,fine=texture2D(bile,${laid?'along.yx*3.7+.41':'dermis.xy*6.3+dermis.z*3.1'}).rgb;
     // Sinew stays pale on the crests of the bundles, torn and not along all of them.
     meat=mix(meat,vec3(.155,.104,.070)*tone,(1.-skinned)*smoothstep(.72,.92,strand)*smoothstep(.50,.66,coarse.g*.6+fine.g*.4)*.55);
     meat=foul(meat*1.95,coarse,fine);meat=mix(meat,vec3(.0095,.0022,.0016),clot*.86);
     float moist=bare*filmOf(coarse,fine,1.-smoothstep(.10,.55,body));
     vec3 old=diffuseColor.rgb*vec3(.44,.33,.25)*(.35+.9*mix(H.b,H.g,.4));
     diffuseColor.rgb=mix(meat,old,max(marrow,castIron));
   `).replace('#include <roughnessmap_fragment>',`
     float roughnessFactor=mix(mix(.84-.14*fine.g,.72-.12*F.r,skinned),.58,clot);
     roughnessFactor=mix(roughnessFactor,.30,moist);
     roughnessFactor=mix(roughnessFactor,.50+.20*(F.b-.5),max(marrow,castIron));
     // Folds too small for a pixel still scatter the light. Without this they glitter.
     roughnessFactor=mix(roughnessFactor,.62,smoothstep(.006,.05,length(fwidth(dermis))));
   `).replace('#include <metalnessmap_fragment>',`
     float metalnessFactor=.76*castIron;
   `).replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     {vec2 k=mix(vec2(.0016,.0092),vec2(.0036,.0042),skinned)*(1.-.7*clot)*(1.-castIron*.8)${laid?'':'*.42'},f=k*vec2(.26,.24);
      normal=reliefAlong(normal,-vViewPosition,vec2(dot(big.xy,k)+dot(small.xy,f),dot(big.zw,k)+dot(small.zw,f)),faceDirection);}
   `).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
     material.specularColor*=mix(1.,mix(.42,1.,moist),bare);
   `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
     // Nothing shines from the bottom of a fold.
     float open_=mix(.30,1.,smoothstep(.08,.50,body));reflectedLight.directSpecular*=open_;reflectedLight.indirectSpecular*=open_;
     // Light enters thin tissue and comes back red at the rim.
     reflectedLight.directDiffuse+=reflectedLight.directDiffuse*vec3(.40,.07,.05)*bare*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);
   `)
 };
 flesh.customProgramCacheKey=()=>'flesh-v3'+(laid?'-laid':'');
 return flesh
}
export function carrion([raw,rgb,faces]){

   const p=Float32Array.from(bytes(raw,Int16Array),x=>x/6400),c=bytes(rgb),g=new T.BufferGeometry();
   const steel=new Float32Array(p.length/3),col=new Float32Array(p.length);
   for(let i=0,j=0;i<p.length;i+=3,j+=4){
     for(let k=0;k<3;k++)col[i+k]=Math.pow(c[j+k]/255,2.14);
     steel[i/3]=c[j+3]/255
   }
   g.setIndex(new T.BufferAttribute(bytes(faces,Uint16Array),1));
   g.setAttribute('position',new T.BufferAttribute(p,3));g.computeVertexNormals();
   g.setAttribute('color',new T.BufferAttribute(col,3));g.setAttribute('iron',new T.BufferAttribute(steel,1));
   g.computeBoundingSphere();return g
}
function dress(scene,m,cam,rnd,clock){
 const flesh=fleshMaterial(m),unpack=carrion;
 const instances={nest:[],hook:[],arm:[],bones:[]};
 const ironDrops=[];
 const plane=new T.PlaneGeometry(1,1),decals=new Map();
 const transfer=vertical=>new T.MeshStandardMaterial({map:bloodMap(rnd,vertical),color:0x58433e,transparent:true,
    depthWrite:false,roughness:.197,metalness:.063,normalMap:m.steel.normalMap,normalScale:new T.Vector2(.23,.22),
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 const spray=transfer(true),pool=transfer(false);
 function transform(x,y,z,a,w,h,l,tilt=0){
   return new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,a,0,'YXZ')).scale(new V(w,h,l)).setPosition(x,y,z)
 }
 function place(id,x,y,z,angle,size,height=size){
   const a=transform(x,y,z,angle,size,height,size);
   const center=new V(0,id==='nest'?-1.21:id==='hook'?-1.51:.08,0).applyMatrix4(a);
   instances[id].push({a,center,range:id==='arm'?11:id==='bones'?7.3:14,band:-1});
   if(id==='nest'){
     for(let s of [-1,1]){
       const p=new V(.13*s,-1.97,.33).applyMatrix4(a);
       ironDrops.push(p.x,p.y,p.z,rnd())
     }
   }
 }
 function mark(mat,x,y,z,angle,w,h,wall=false){
   if(!decals.has(mat))decals.set(mat,[]);
   decals.get(mat).push(transform(x,y,z,angle,w,h,1,wall?0:-Math.PI*.5))
 }
 // The black intake shutters, two tunnel ceilings and the broken
 // shackles on the dry side of the vaults are physical attachment points.
 for(let s of [-1,1]){
   const inward=-s*Math.PI/2;
   for(let q of [-1,1]){
     const z=q*(q===s?7:9);
     place('nest',s*20.71,3.42,z,inward,.97,1.063);
     mark(spray,s*20.68,1.64,z,inward,3.16,2.72,true);
     mark(pool,s*20.1,.025,z,-inward,3.72,3.83);
     place('bones',s*20.1,.012,z+.4,inward,.86);
     place('hook',s*20.64,3.42,z+1.47,inward,.92,.706);
     place('hook',s*20.64,3.42,z-1.43,inward,.75,.883);
     if(true)continue;
     const x=s*(q===s?32.7:43.4);
     place('nest',x,7.49,q*3.42,q>0?Math.PI:0,1.45,1.56);
     place('hook',x,7.49,q*1.82,inward,1.29,1.68);
     mark(pool,x,.024,q*2.14,.7,3.68,3.44);
     place('bones',x,.012,q*2.2,.647,.73);
     const vx=s*(q<0?66.37:71.57);
     const y=3.45;
     place('nest',vx,9.17,q*21.51,q>0?Math.PI:0,1.46,1.91);
     place('hook',vx-1.43,14.91,q*18.81,inward,1.42,2.46);
     mark(pool,vx,y+.03,q*17.67,.7,4.,3.98);
     mark(m.soot,vx+1.1,y+.02,q*17.05,1.66,2.91,3.07)
   }
 }
 for(const [x,z,a,w] of [[-3.96,9.04,-.32,1.16],[4.78,3.29,1.2,1.08],[1.68,-10.45,-.44,.89],[-7.78,-11.4,-2.19,1.21],[13.6,1.87,.28,.84],[-29.2,1.06,2.39,.8],[18.89,1.17,1.3,.91],[-17.79,-8.3,1.42,.93]]){
   const y=0;
   place('arm',x,y+.018,z,a,w);
   place('bones',x+.46,y+.012,z-.42,a+rnd(),w*.76);
   mark(pool,x,y+.024,z,a,4.45*w,3.92*w);
   mark(m.shadow,x,y+.027,z,a,2.53*w,1.29*w);
   mark(m.soot,x+.36,y+.019,z+.08,a,4.75*w,3.99*w)
 }
 // Cabinet transfer decals adhere to the flat printed identification plates.
 for(let [x,z,sign] of [[-10,10,1],[10,-10,-1],[-10,-10,1]]){
   const w=2.1;
   mark(spray,x+sign*(w+.008),.96,z-.103,sign*Math.PI/2,1.71,1.03,true)
 }
 for(let [mat,list] of decals){
   const obj=new T.InstancedMesh(plane,mat,list.length);
   list.forEach((a,i)=>obj.setMatrixAt(i,a));obj.renderOrder=(mat===pool||mat===spray)?3:0;
   obj.receiveShadow=mat===pool||mat===spray;scene.add(obj)
 }
 const bands=[];
 for(const [id,list] of Object.entries(instances)){
   const meshes=blight[id].map(data=>{
     const obj=new T.InstancedMesh(unpack(data),flesh,list.length);
     obj.receiveShadow=true;obj.count=0;obj.frustumCulled=false;scene.add(obj);return obj
   });
   bands.push({meshes,list})
 }
 const beads=new T.InstancedBufferGeometry();
 beads.setIndex(plane.index);beads.setAttribute('position',plane.attributes.position);beads.setAttribute('uv',plane.attributes.uv);
 beads.setAttribute('source',new T.InstancedBufferAttribute(new Float32Array(ironDrops),4));
 beads.instanceCount=ironDrops.length/4;
 const drip=new T.Mesh(beads,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock},
 vertexShader:`attribute vec4 source;uniform float clock;varying vec2 v;
 void main(){
    float t=min(1.,fract(clock*.67+source.w)*2.3);
    vec4 p=viewMatrix*vec4(source.xyz-vec3(0.,source.y*t*t,0.),1.);
    v=2.*uv-1.;p.xy+=v*vec2(.012,.015+.083*t);
    gl_Position=t<1.?projectionMatrix*p:vec4(0.,0.,-3.,1.);
 }`,fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(vec3(.143,.002,.004)+vec3(.52,.19,.12)*smoothstep(.6,.71,v.x),1.-smoothstep(.61,1.,length(v)));}`}));
 drip.frustumCulled=false;scene.add(drip);
 const forward=new V(),offset=new V();
 return ()=>{
   forward.set(0,0,-1).applyQuaternion(cam.quaternion);
   for(const {meshes,list} of bands){
     let changed=false;
     for(const prop of list){
       offset.subVectors(prop.center,cam.position);
       const d=offset.length(),cutoff=prop.range*(prop.band===0?1.08:1);
       const band=(d>39||offset.dot(forward)<-.21*d-2.73)?-1:d<cutoff?0:1;
       if(prop.band!==band){prop.band=band;changed=true}
     }
     if(changed){
       for(const obj of meshes)obj.count=0;
       for(const prop of list)if(prop.band>=0){
         const obj=meshes[prop.band];obj.setMatrixAt(obj.count++,prop.a)
       }
       for(const obj of meshes){obj.visible=obj.count>0;obj.instanceMatrix.needsUpdate=true}
     }
   }
 }
}

// The sole and landing events feed one instanced splash draw. The most recent
// rings also perturb the reflection ray on the deck in the atmosphere pass.
function makeTracks(scene,clock,flash){
 const marks=Array.from({length:12},()=>new T.Vector4(0,0,-8,0));
 const shape=new T.PlaneGeometry(1,1),g=new T.InstancedBufferGeometry();
 g.setIndex(shape.index);g.setAttribute('position',shape.attributes.position);g.setAttribute('uv',shape.attributes.uv);
 g.instanceCount=marks.length*22;
 const rain={value:0};
 const mat=new T.ShaderMaterial({uniforms:{marks:{value:marks},clock,flash,rain},
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  vertexShader:`
   uniform vec4 marks[12];uniform float clock,flash,rain;
   varying vec2 st;varying vec3 light;varying float alpha,rim;
   float random(float x){return fract(sin(x)*1548.37);}
   void main(){
     vec4 mark=marks[gl_InstanceID/22];
     float age=clock-mark.z;
     gl_Position=vec4(0.,0.,-3.,1.);
     if(age<0.||age>.82||mark.w<.01)return;
     vec2 q=abs(mark.xy);float size=mark.w;
     float h=(q.x>=21.&&q.y>4.)?clamp((30.-q.y)*.42,0.,4.2):0.;
     if(all(lessThan(abs(q-10.),vec2(2.1,1.65))))h=2.45;
     if(all(lessThan(abs(q-vec2(18.,22.)),vec2(1.65,2.25))))h=3.35;
     vec3 center=vec3(mark.x,h+.034,mark.y);
     float d=distance(cameraPosition,center);
     if(d>23.)return;
     float hot=clamp(.85*exp(-.46*abs(q.x-13.48))+smoothstep(13.,25.,-mark.y),0.,1.);
     light=mix(vec3(.24,.29,.34),vec3(1.1,.34,.09),hot)+flash*.92;
     st=uv*2.-1.;alpha=rain*(1.-smoothstep(11.,23.,d));
     int id=gl_InstanceID%22;
     if(id==0){
       rim=.15+.8*sqrt(age/.82);
       vec2 offset=st*(.37+.46*size);
       center.xz+=offset;
       if(q.x>21.&&q.y>20.&&q.y<30.)center.y-=.42*sign(center.z)*offset.y;
       alpha*=.56*pow(1.-age/.82,1.43);
       gl_Position=projectionMatrix*viewMatrix*vec4(center,1.);
     }else{
       rim=0.;
       float seed=float(id)+mark.z;
       float a=2.4*float(id)+mark.z*4.;
       vec2 dir=vec2(sin(a),cos(a));
       float vy=(.77+1.85*random(seed))*sqrt(size);
       float t=age-.055*random(seed+3.);
       if(t<0.||t>vy/5.)return;
       float speed=(.54+1.94*random(seed+7.))*size;
       center.xz+=dir*(.097*size+t*speed/(1.+1.43*t));
       center.y+=t*(vy-5.*t);
       vec4 p=viewMatrix*vec4(center,1.);
       vec3 v=mat3(viewMatrix)*vec3(dir.x*speed,vy-10.*t,dir.y*speed);
       vec2 along=normalize(v.xy+.00001);
       float w=max(.0065*size,d*.00078);
       p.xy+=along*st.y*(w+.011*length(v.xy))+vec2(-along.y,along.x)*w*st.x;
       alpha*=1.01-.73*t*5./vy;
       gl_Position=projectionMatrix*p;
     }
   }`,
   fragmentShader:`varying vec2 st;varying vec3 light;varying float alpha,rim;
     void main(){
       float d=length(st),a=1.-smoothstep(.24,1.,d);
       if(rim>0.){
         float k=max(.015,fwidth(d));
         float wave=d-rim+.017*sin(17.*st.x)*sin(14.*st.y);
         a=(1.-smoothstep(0.,k,abs(wave)))+.54*(1.-smoothstep(0.,k*1.4,abs(wave+.13)));
         a*=.11+.89*pow(abs(dot(st,vec2(.49,.87)))/max(d,.01),2.);
       }
       gl_FragColor=vec4(light,a*alpha);
     }`});
 mat.forceSinglePass=true;
 const mesh=new T.Mesh(g,mat);mesh.name='Deck / foot spray';mesh.frustumCulled=false;mesh.renderOrder=24;scene.add(mesh);
 scene.userData.footfalls={marks,latest:marks.slice(0,5),
  clear(){for(const p of marks)p.set(0,0,-8,0)},
  push(x,y,z,time,size){
    if(y<1&&Math.abs(x)>21&&Math.abs(z)<20)return;
    for(let i=marks.length-1;i>0;i--)marks[i].copy(marks[i-1]);
    marks[0].set(x,z,time,size);
  }};
 return (x,opt)=>{rain.value=Math.sqrt((opt.rain??100)*.01);mesh.visible=x<44&&rain.value>0&&opt.particles!==0}
}

export function storm(scene,m,cam){
 let seed=84221;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const clock={value:0},flash={value:0};
 const tracks=makeTracks(scene,clock,flash);
 const weather=showers(scene,rnd,clock,flash),detail=dress(scene,m,cam,rnd,clock);
 const burst=t=>t<0||t>1.32?0:
   Math.min(1,Math.exp(-14*t)+.67*Math.exp(-Math.abs(t-.125)*30)+.37*Math.exp(-Math.abs(t-.367)*12));
 return (t,opts={})=>{
   const x=outward(cam.position.x,cam.position.z);
   clock.value=t;
   const cycle=t%31.71;
   const k=burst(cycle-3.29)+.84*burst(cycle-12.63)+.93*burst(cycle-18.83)+.7*burst(cycle-28.07);
   flash.value=opts.lightning===false?0:k*Math.min(1,Math.max(0,(41.9-x)/12.));
   weather(x,opts,cycle);tracks(x,opts);detail();
   return flash.value
 }
}
