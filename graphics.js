import {device} from 'device';
import {practicals,probes} from 'lamps';
import {surfacePack} from 'compression';
import {plate,deck} from 'surfaces';
import {morphological} from 'smaa';
import {temporalGL} from 'temporal-gl';
import {depthFirst} from 'prepass';
import {roomAt,outward,seam} from 'atlas';
import * as T from 'three';
const clamp=(v)=>Math.min(255,Math.max(0,v));
// Bake periodic fractal fields once. Their values drive the finish, corrosion, pitting and clouds.
// Tiling value noise in nine octaves. A lattice hash gives the same field on every machine.
// The processor needs a tenth of a second for it. Asking the browser for a second graphics device,
// building a pipeline and reading the answer back took more than ten times as long.
function bake(n){
 const out=new Float32Array(n*n),cell=new Int32Array(n),ease=new Float32Array(n);
 for(let m=4,w=.345;m<=1024;m*=2,w*=.68){
   const g=new Float32Array(m*m);
   for(let y=0,k=0;y<m;y++)for(let x=0;x<m;x++){
     let u=Math.imul(x,2166136261)+Math.imul(y,668265263)+311>>>0;
     u=Math.imul(u^u>>>13,1274126177);g[k++]=((u^u>>>16)>>>0)*2.3283064e-10
   }
   for(let x=0;x<n;x++){const p=x/n*m,i=Math.floor(p),a=p-i;cell[x]=i;ease[x]=a*a*(3-2*a)}
   for(let y=0,k=0;y<n;y++){
     const j=cell[y],v=ease[y],r0=j%m*m,r1=(j+1)%m*m;
     for(let x=0;x<n;x++,k++){
       const i=cell[x],o=(i+1)%m,u=ease[x],a=g[r0+i],b=g[r1+i],p=a+(g[r0+o]-a)*u,q=b+(g[r1+o]-b)*u;
       out[k]+=w*(p+(q-p)*v)
     }
   }
 }
 return out
}
// Periodic three-dimensional density volume. Each voxel's octaves are baked at
// startup, leaving the fragment stage to advect and sample it along the ray.
function densityVolume(){
 const n=64,sum=new Float32Array(n**3),bytes=new Uint8Array(n**3),cell=new Int32Array(n),after=new Int32Array(n),ease=new Float32Array(n);
 for(const [m,w] of [[4,.48],[8,.276],[16,.155],[32,.089]]){
   const g=new Float32Array(m**3);
   for(let z=0,k=0;z<m;z++)for(let y=0;y<m;y++)for(let x=0;x<m;x++){
     let u=Math.imul(x,0x3ca9af2d)+Math.imul(y,0x52b6e5a9)+Math.imul(z,0x498b3bcd)+142>>>0;
     u=Math.imul(u^u>>>16,0x7feb352d);u=Math.imul(u^u>>>15,0x846ca68b);g[k++]=((u^u>>>16)>>>0)*2.3283064e-10
   }
   for(let x=0;x<n;x++){const p=x/n*m,i=Math.floor(p),a=p-i;cell[x]=i;after[x]=(i+1)%m;ease[x]=a*a*(3-2*a)}
   for(let z=0,k=0;z<n;z++)for(let y=0;y<n;y++){
     const A=(cell[z]*m+cell[y])*m,B=(cell[z]*m+after[y])*m,C=(after[z]*m+cell[y])*m,D=(after[z]*m+after[y])*m,v=ease[y],t=ease[z];
     for(let x=0;x<n;x++,k++){
       const i=cell[x],o=after[x],u=ease[x];
       const a=g[A+i]+(g[A+o]-g[A+i])*u,b=g[B+i]+(g[B+o]-g[B+i])*u,c=g[C+i]+(g[C+o]-g[C+i])*u,d=g[D+i]+(g[D+o]-g[D+i])*u;
       const p=a+(b-a)*v,q=c+(d-c)*v;sum[k]+=w*(p+(q-p)*t)
     }
   }
 }
 for(let i=0;i<sum.length;i++)bytes[i]=255*sum[i];
 let tex=new T.Data3DTexture(bytes,64,64,64);
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.format=T.RedFormat;
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.unpackAlignment=1;tex.needsUpdate=true;
 return tex
}

export function finishes(renderer){
 const n=1024,f=bake(n);
 function tex(data,color=false){
 const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true;
 if(color)t.colorSpace=T.SRGBColorSpace;return t}
 // Colour, true-scale normal and response come from surfaces.js.
 const set=({C,N,R})=>{
  const response=surfacePack(tex(R),renderer);
  return {map:tex(C,true),normalMap:tex(N),roughnessMap:response,metalnessMap:response}
 };
 const all={},base=set(plate(f,n)),tile=set(deck(f,n));
 for(let [id,color,metalness,roughness,gain] of [['steel',0x8c99a5,.74,.97,1],['dark',0x445365,.7,.94,1],['black',0x202735,.58,1,.8],['paint',0xeb6426,.38,1,.9],['rust',0x96533d,.51,1,1.3],['trim',0xc8c9c3,.84,.77,.8],['concrete',0x847e7b,.1,1,1.6],['deck',0x5b646e,.52,.98,1]]){
   all[id]=new T.MeshStandardMaterial({...(id==='deck'?tile:base),color,roughness,metalness,normalScale:new T.Vector2(gain,gain)})
 }
 const cloud=new Uint8Array(n*n*4);for(let i=0;i<f.length;i++){
   const k=4*i;cloud[k]=255*f[i];cloud[k+1]=255*f[(i+32004)%f.length];
   cloud[k+2]=255*f[(i+44045)%f.length];cloud[k+3]=255
 }
 all.field=tex(cloud);all.field.rainUniform={value:.8};all.volume=densityVolume();return all
}
export function worldLights(renderer,scene,view,mat){
 // Neutral overcast until the chambers are captured. Same size as the probes, so no program changes.
 const W=512,H=256,data=new Uint16Array(W*H*4);
 for(let i=0;i<W*H;i++){
   const el=((i/W|0)/H-.5)*Math.PI,v=.035+.07*Math.max(0,el);
   data.set([v*.92,v,v*1.1,1].map(T.DataUtils.toHalfFloat),i*4)
 }
 const env=new T.DataTexture(data,W,H,T.RGBAFormat,T.HalfFloatType);env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;
 scene.environment=view.environment=env;scene.environmentIntensity=1;view.environmentIntensity=1;scene.userData.volume=mat.volume;
 scene.fog=new T.FogExp2(0x0b0d10,.0106);
 function direct(parent,color,p,x,y,z){
 const s=new T.DirectionalLight(color,p);s.position.set(x,y,z);parent.add(s);return s}
 const key=direct(scene,0xb9c8d6,.5,-25,34,14);
 scene.add(key.target);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:.3,far:104});key.shadow.camera.updateProjectionMatrix();
 key.shadow.normalBias=.029;key.shadow.bias=-.00013;key.shadow.radius=1.52;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=true;renderer.shadowMap.needsUpdate=true;
 const sky0=new T.HemisphereLight(0xb8c4cf,0x2a2422,.1);scene.add(sky0);
 const lamps=practicals(scene);scene.userData.lamps=lamps;let chambers=null,baking=false,held=null,rest=null;
 const steelLight=direct(view,0xd3dde2,3.45,-4,7,1),hotLight=direct(view,0xff621e,3.48,6,3,-5);
 steelLight.castShadow=true;steelLight.shadow.mapSize.set(1024,1024);
 Object.assign(steelLight.shadow.camera,{left:-.78,right:.78,top:.78,bottom:-.78,near:4,far:11});steelLight.shadow.camera.updateProjectionMatrix();
 steelLight.shadow.normalBias=.0014;steelLight.shadow.radius=1.23;steelLight.shadow.bias=-.00013;
 steelLight.target.position.z=-.48;view.add(steelLight.target);
 view.add(new T.HemisphereLight(0xaebcc6,0x4a3a32,.22));
 const point=(sc,c,p,r,x,y,z)=>{const l=new T.PointLight(c,p,r,1.8);l.castShadow=false;l.position.set(x,y,z);sc.add(l);return l};
 const gate=point(scene,0xff7a34,900,48,0,7,-27);
 // This one stands in the open rift. It is the red that leaks through the doors.
 const wound=point(scene,0xff4a28,0,34,0,-40,0),rift={x:0,y:-40,z:0,power:0,cold:0},hue=[new T.Color(0xff4a28),new T.Color(0xc3d2dc)];
 // The visor leaks a little light, enough to read what is within arm's reach.
 const carry=point(scene,0xcfd8dc,32,16,0,0,0);
 const flash=point(scene,0xff8732,0,13,0,0,0),muzzle=point(view,0xffaf54,0,2,.02,.01,-.82);
 scene.userData.flash=flash;
 const sky=new T.Mesh(new T.SphereGeometry(138,40,22),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{field:{value:mat.field},t:{value:0},strike:{value:0}},
 vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 ray;uniform sampler2D field; uniform float t,strike;
 void main(){
 vec3 v=normalize(ray);vec2 st=v.xz/(.24+max(v.y,0.))*.17+vec2(t*.001,0.);
 float a=texture2D(field,st).r*.68+texture2D(field,st*1.81+.23).g*.32;
 float b=smoothstep(.28,.67,a); float r=pow(max(dot(v,normalize(vec3(-.51,.32,-1.))),0.),12.);
 float cloud=texture2D(field,st*5.6+vec2(-t*.002,0.)).b;
 vec3 fog=mix(vec3(.004,.006,.010),vec3(.036,.046,.060),b*b);
 fog+=strike*vec3(.86,1.35,2.)*(.18+b*.71)*(.4+cloud)*(.39+r*1.32);
 fog+=vec3(.42,.105,.042)*(r*.46+.16*pow(1.-max(v.y,0.),4.))*(.12+b);
 gl_FragColor=vec4(fog,1.);}`}));
 scene.add(sky);
 const lightOffset=new T.Vector3(-25,34,14),shadowCenter=new T.Vector3();
 const lightQ=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(lightOffset,shadowCenter,new T.Vector3(0,1,0)));
 const lightInv=lightQ.clone().invert();
 const setResolution=(light,size)=>{
   const sh=light.shadow;
   if(sh.mapSize.x===size)return;
   sh.mapSize.set(size,size);sh.map?.dispose();sh.map=null;sh.needsUpdate=true
 };
 let frame=0,last=0;
 return {flash,muzzle,rift,load:lamps.load,lamps:lamps.lamps,adjust(opts,bolt,pos){
   const shadows=opts.shadows??1;
   const resolution=512<<shadows;
   setResolution(key,resolution);
   // Only the highest shadow setting pays for a separate gun self-shadow map.
   steelLight.castShadow=shadows===2;
   if(!steelLight.castShadow&&steelLight.shadow.map){
     steelLight.shadow.map.dispose();steelLight.shadow.map=null
   }
   key.shadow.autoUpdate=false;steelLight.shadow.autoUpdate=false;
   const tick=++frame;
   key.shadow.needsUpdate=key.shadow.needsUpdate||shadows===2||tick%(device.lean&&!shadows?6:shadows===0?3:2)===0||last!==shadows;
   steelLight.shadow.needsUpdate=steelLight.castShadow;last=shadows;
   lamps.shadows(shadows);
   // Open sky over the forge only. Past the pressure doors the storm is gone.
   const open=Math.max(0,Math.min(1,(33-outward(pos.x,pos.z))/4)),lock=seam(pos.x,pos.z);
   key.intensity=3.9*open+bolt*10.8*open;if(!key.intensity)key.shadow.needsUpdate=false;
   sky0.intensity=.05+.73*open+bolt*.5*open;
   // Captures lean on neutral bounce, so the furnace does not stain every metal in the forge.
   if(baking){sky0.intensity*=3.2;key.intensity*=1.5;gate.intensity*=.35}
   sky.material.uniforms.strike.value=bolt;
   // The swap between two chamber captures happens in the unlit middle of a sidelock.
   if(chambers)scene.environment=view.environment=chambers[roomAt(pos.x,pos.z)]||chambers[0];
   const reach=.55+.45*Math.min(1,lock/5);
   scene.environmentIntensity=(opts.reflections?1.1+1.7*open:.6+open)*reach+bolt*.5*open;
   // Gun light follows the light around the player.
   const near=Math.min(1,.42+lamps.ambient*.03+open*.12+gate.intensity*open/(260+(pos.z+27)**2*2.6+pos.x**2*2));
   steelLight.intensity=steelLight.intensity*near+bolt*3.2*open;hotLight.intensity*=open*near;
   view.environmentIntensity=(opts.reflections?1.5:.8)*(.6+.6*near)+bolt*.26*open;
   scene.userData.field.rainUniform.value=open*opts.rain*.01;
   scene.fog.color.setRGB(.0065+bolt*.134*open,.0085+bolt*.225*open,.0115+bolt*.39*open)
 },capture(stops,now){
  // `now` of them at once, the others with each call of `more`. Until then a room borrows what the first one mirrors.
  for(const old of chambers||[])old.dispose();chambers=null;const job=probes(renderer,scene,stops);rest=()=>{baking=true;const on=job.next();baking=false;if(!on)rest=null;return on};
  for(let i=0;i<now&&rest;i++)rest();chambers=job.maps
 },more:()=>!!rest&&(rest(),true),settle(pos){lamps.settle(pos)},
 // What lies on the gun and the hands. Between two places it turns from one light into the other instead of
 // switching: `slow` while he is on his way through.
 hold(dt,slow){
  const k=slow?1-Math.exp(-dt*3.4):1,now=[steelLight.intensity,hotLight.intensity,view.environmentIntensity,...hotLight.position.toArray()];
  held=held?held.map((v,i)=>v+(now[i]-v)*k):now;[steelLight.intensity,hotLight.intensity,view.environmentIntensity]=held;hotLight.position.fromArray(held,3)
 },update(t,pos,seal=0){
  lamps.update(t,pos);
  // The faint light around the player hangs behind the shoulders, so a wall at arm's length stays dark.
  const yaw=scene.userData.heading||0;carry.position.set(pos.x+1.5*Math.sin(yaw),pos.y+.9,pos.z+1.5*Math.cos(yaw));
  // Keep the local shadow frustum on fixed world-space texel boundaries.
  const scale=key.shadow.mapSize.x/52;
  shadowCenter.set(pos.x,0,pos.z).applyQuaternion(lightInv);
  shadowCenter.x=Math.round(shadowCenter.x*scale)/scale;
  shadowCenter.y=Math.round(shadowCenter.y*scale)/scale;
  shadowCenter.applyQuaternion(lightQ);
  key.target.position.copy(shadowCenter);key.position.copy(shadowCenter).add(lightOffset);
  const angle=scene.userData.heading||0;
  hotLight.position.set(Math.cos(angle)*6+Math.sin(angle)*5,3,Math.sin(angle)*6-Math.cos(angle)*5);
  hotLight.intensity=2.3+1.71*Math.max(0,Math.cos(angle))+.17*Math.sin(t*13);
  view.environmentRotation.y=angle;
  steelLight.intensity=2.88+.43*Math.cos(pos.z*.78)+.47*Math.cos(pos.x*.49);
  wound.position.set(rift.x,rift.y,rift.z);wound.color.lerpColors(hue[0],hue[1],rift.cold);wound.intensity=rift.power*(1+.05*Math.sin(t*18)+.11*Math.sin(t*5.3));
  sky.material.uniforms.t.value=t;sky.position.copy(pos);gate.color.set(0xff7430);if(seal)gate.color.lerp(new T.Color(0x55aaff),seal);gate.intensity=(900+Math.sin(t*18)*38+Math.sin(t*9)*64)*(1.-.45*seal);}}
}
// x changes with every picture while the temporal filter runs. y and z are how often a shadow is looked up
// and w is how many lamps hang on the ceiling: with numbers the driver cannot know its loops stay loops, which
// compile in a fraction of the time. Every lit material reads the same one.
const shadeTurn=new T.Vector4(0,6,10,3);shadeTurn.clone=()=>shadeTurn;
const vs=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export function composite(renderer,scene,cam,view,gun,hardware=null){
 // Some phones offer only the half-float extension, which is all these buffers need.
 const hdr=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 const rt=(depth=false)=>new T.WebGLRenderTarget(10,10,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:depth});
 const world=rt(true),mix=rt(true);world.depthTexture=new T.DepthTexture(10,10,T.UnsignedIntType);
 const bl=[rt(),rt(),rt(),rt()];
 const base=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false;base.add(quad);
 const stage=(frag,values)=>new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{value}])),vertexShader:vs,fragmentShader:'varying vec2 v;\n'+frag});
const fogBuffer=rt();
 // ---- Where light does not get to ------------------------------------------------------------------
 // At half size: how much of the half sphere over each point is taken up by what stands within a step of it.
 // Corners, the foot of a wall and the floor under a table go dark softly, whichever lamps burn.
 const shy=()=>{const t=new T.WebGLRenderTarget(10,10,{type:T.UnsignedByteType,depthBuffer:false});t.texture.minFilter=t.texture.magFilter=T.LinearFilter;return t},nooks=[shy(),shy()];
 const LOOK=`uniform sampler2D depth;uniform mat4 inv;uniform vec2 px;
 float zAt(vec2 p){return 8./(160.-textureLod(depth,p,0.).r*159.95);}
 vec3 spot(vec2 p){return (inv*vec4(p*2.-1.,1.,1.)).xyz*zAt(p);}`;
 const nook=stage(LOOK+`uniform mat4 proj;uniform float turn;
 void main(){
  vec3 P=spot(v);float z=-P.z;if(z>46.){gl_FragColor=vec4(1.);return;}
  vec3 r=spot(v+vec2(px.x,0.))-P,l=P-spot(v-vec2(px.x,0.)),u=spot(v+vec2(0.,px.y))-P,d=P-spot(v-vec2(0.,px.y));
  vec3 N=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(u.z)?d:u));
  const float REACH=1.25;
  vec2 wide=min(vec2(REACH*.5/z),vec2(.34/proj[0][0]))*vec2(proj[0][0],proj[1][1]);
  float start=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+turn),sum=0.;
  for(int i=0;i<12;i++){
   float k=(float(i)+.5)/12.,a=float(i)*2.39996+start;
   vec3 D=spot(v+vec2(cos(a),sin(a))*wide*k*sqrt(k))-P;float far=dot(D,D);
   sum+=max(0.,dot(D,N)/sqrt(far+1e-5)-.10-.004*z)*(1.-smoothstep(.25,1.,far/(REACH*REACH)));
  }
  float open=clamp(1.-sum*.235,0.,1.);
  gl_FragColor=vec4(mix(open*open,1.,smoothstep(34.,46.,z)));
 }`,{depth:null,inv:cam.projectionMatrixInverse,proj:cam.projectionMatrix,px:new T.Vector2(),turn:0});
 const still=stage(LOOK+`uniform sampler2D src;
 void main(){
  float z=zAt(v),sum=0.,w=0.;
  for(int j=0;j<4;j++)for(int i=0;i<4;i++){vec2 p=v+(vec2(i,j)-1.5)*px*2.;float k=1./(.02+abs(zAt(p)-z)/z*8.);sum+=k*textureLod(src,p,0.).r;w+=k;}
  gl_FragColor=vec4(sum/w);
 }`,{depth:null,inv:cam.projectionMatrixInverse,px:nook.uniforms.px.value,src:null});
 const air=stage(`
 uniform sampler2D depth;uniform highp sampler3D volume;
 uniform mat4 inv,cw;uniform vec4 flash,blast;uniform vec3 flashTint;uniform float time,strike,ground_;uniform int layers;uniform vec4 beamAt[8],beamTint[8];
 float noise(vec3 uv){return texture(volume,uv).r;}
 void main(){
  vec3 eye=cw[3].xyz;
  vec3 ray=mat3(cw)*(inv*vec4(v*2.-1.,1.,1.)).xyz;
  float z=min(70.,8./(160.-texture2D(depth,v).r*159.95));
  float lengthRay=length(ray);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 sum=vec3(0.);
  float transmission=1.;
  float invCount=1./float(layers);
  for(int i=0;i<22;i++){
   if(i>=layers)break;
   // Smaller steps near the camera keep short muzzle flashes stable at long view distances.
   float a=float(i)*invCount, b1=a+invCount;
   float begin=a*a*z, span=(b1*b1-a*a)*z;
   float stepL=span*lengthRay;
   vec3 q=eye+ray*(begin+(.36+.28*jitter)*span);
   vec3 u=q*.048+time*vec3(.007,-.021,.002);
   float large=noise(u),detail=noise(u*2.65+large*.29+vec3(0.,-.037*time,0.));
   float f=smoothstep(.32,.71,.65*large+.35*detail);
   float mask=(1.-smoothstep(28.,31.,abs(q.x)))*(1.-smoothstep(37.,39.,abs(q.z)));
   // Every room stands at a height of its own, and what lies in the air lies on its floor.
   float up=q.y-ground_*(1.-mask);
   float heightFog=exp(-abs(up-1.23)*.38);
   float sky=smoothstep(4.,18.,q.y);
   float shaft=pow(max(0.,cos((q.x+q.y*.54+q.z*.17)*.53)),7.);
   float shaft2=pow(max(0.,cos((q.z-q.y*.37)*.175)),4.);
   float shafts=shaft*shaft2*mask*(1.-sky);
   vec3 toFurnace=q-vec3(0.,7.8,-33.);
   float furnace=1.-smoothstep(3.,22.,length(toFurnace));
   vec3 smokePos=vec3(abs(q.x)-13.85,q.y*.19,q.z+33.)+vec3((large-.5)*5.,0.,(detail-.5)*5.);
   float plume=mask*exp(-.071*dot(smokePos,smokePos));
   vec3 ducts=vec3(abs(q.x)-74.45+(large-.5)*3.,(q.y-.64)*1.58,abs(q.z)-7.14+detail);
   float mist=exp(-dot(ducts,ducts)*.093)*smoothstep(.16,.69,f);
   mist=0.;
   float slag=0.;
   vec2 whorl=vec2(sin(q.z*.64+time*.73),cos(q.x*.75-time*.84))*.083;
   float ground=exp(-abs(up-.41)*1.61)*(.68+.32*mask);
   float curl=smoothstep(.33,.67,noise(q*.14+vec3(whorl.x+time*.115,large*.25,whorl.y-time*.052)));
   // Shear between warm furnace exhaust and cold air trapped under the galleries.
   float drift=exp(-abs(up-(2.8+2.9*large+.54*sin(.21*q.z+time*.35)))*.92);
   float bank=smoothstep(.28,.78,large*.51+detail*.28+curl*.21);
   float mantle=drift*(.26+.74*bank);
   float coolant=exp(-.228*dot(ducts.xz,ducts.xz)-.102*pow(max(0.,abs(q.y-4.7)),2.))*0.;
   mist+=coolant*1.73*bank;
   float gas=ground*(.027+.121*curl)+.058*mist+.0024+.014*heightFog*f+.0056*f+.049*plume*f+.003*sky+.024*mantle+(1.-mask)*(.003+.0075*f);
   gas*=mix(.44,1.,smoothstep(1.,8.,begin))*mix(.58,1.,mask);
   // Unlit air is nearly black. What you see in it is the light of real sources.
   vec3 lamp=vec3(.010,.0125,.0155)*(1.+2.2*ground*mask+1.1*mantle)+vec3(.29,.49,.88)*strike*mask+vec3(.030,.037,.045)*shafts;
   lamp+=vec3(.52,.082,.011)*(furnace*.8+plume);
   float vent=exp(-1.36*abs(abs(q.x)-13.33)-.86*abs(q.y));
   lamp+=vec3(.62,.085,.006)*vent*mask+vec3(9.,1.2,.17)*slag*step(q.x,0.);
   for(int j=0;j<8;j++){
     float power=beamAt[j].w;if(power<.01)continue;
     // The glow around a lamp is summed over the whole step. Sampled at one point it showed the steps.
     vec3 to=beamAt[j].xyz-eye,way=ray/lengthRay;float t0=begin*lengthRay,t1=t0+stepL,mid=dot(to,way),h=sqrt(.55+max(0.,dot(to,to)-mid*mid));
     vec3 away=way*clamp(mid,t0,t1)-to;float d2=dot(away,away);
     float inside=smoothstep(beamTint[j].w-.05,beamTint[j].w+.45,-away.y/sqrt(d2+.0001));
     if(beamTint[j].w<-1.)inside=1.;
     lamp+=beamTint[j].rgb*power*inside*.013*(atan((t1-mid)/h)-atan((t0-mid)/h))/(h*stepL);
   }
   vec3 m=q-flash.xyz,b=q-blast.xyz;
   lamp+=flashTint*flash.w/(.43+dot(m,m))+vec3(1.,.28,.031)*blast.w/(1.+dot(b,b));
   float absorb=1.-exp(-stepL*gas);
   sum+=transmission*absorb*lamp;
   transmission*=1.-absorb;
  }
  gl_FragColor=vec4(sum,transmission);
 }`,{depth:world.depthTexture,volume:scene.userData.volume,inv:cam.projectionMatrixInverse,cw:cam.matrixWorld,time:0,strike:0,ground_:0,layers:14,beamAt:scene.userData.lamps.beams.at,beamTint:scene.userData.lamps.beams.tint,flash:new T.Vector4(),blast:new T.Vector4(),flashTint:new T.Color()});

 const atmosphere=stage(`
 uniform vec4 tracks[5];
 uniform vec4 lens[2],beam[2];
 // Approximate the in-scattering integral at the closest point between
 // the eye ray and the lamp axis. Clip at scene depth and the lamp head.
 vec3 inspection(vec3 eye,vec3 ray,float z,vec4 origin,vec4 focus,vec3 albedo){
    vec3 offset=eye-origin.xyz,axis=focus.xyz;
    float projA=dot(ray,axis);
    vec3 ortho=ray-axis*projA;
    float nearest=clamp(-dot(offset,ortho)/max(.008,dot(ortho,ortho)),0.,z);
    vec3 q=offset+ray*nearest;
    float l=dot(q,axis),rad=.19+max(l,0.)*focus.w;
    float dist=length(q-axis*l)/rad;
    float fogLight=(1.-smoothstep(.02,1.19,dist))*smoothstep(0.,1.34,l)*(1.-smoothstep(17.,27.,l));
    vec3 surface=offset+ray*z;
    float along=dot(surface,axis);
    float d=length(surface-axis*along)/(.19+max(along,0.)*focus.w);
    float strength=(1.-smoothstep(.46,1.,d))*smoothstep(0.,1.,along)*(1.-smoothstep(15.,26.,along));
    vec3 spot=(.063+min(vec3(.43),albedo)*1.45)*strength;
    return vec3(.62,.70,.74)*origin.w*(spot+fogLight*.059);
 }
 uniform sampler2D src,depth,noiseF,fogMap,nooks; uniform mat4 inv,cw,proj; uniform vec2 px;uniform float t,strike,wet;uniform bool ssr,occlusion,haze;
 float zAt(vec2 p){return 8./(160.-texture2D(depth,p).r*159.95);}
 // Capillary waves disturb the reflection direction of the wet film.
 // Cell centers stay clear of the border so no hard tile edge is visible.
 vec2 drops(vec2 point, float time){
   vec2 cell=floor(point);
   vec3 hash=fract(cell.xyx*vec3(.1031,.11369,.13787));
   hash+=dot(hash,hash.yzx+19.19);
   hash=fract((hash.xxy+hash.yzz)*hash.zyx);
   vec2 delta=fract(point)-(.31+.38*hash.xy);
   float radius=length(delta);
   float age=fract(time*(1.14+.41*hash.y)+hash.z);
   float phase=radius-.254*sqrt(age);
   float tail=1.-smoothstep(.008,.063,abs(phase));
   return delta/max(radius,.014)*sin(phase*99.)*tail*(1.-age)*(1.-smoothstep(.265,.31,radius));
 }
 void main(){
 vec3 c=texture2D(src,v).rgb;float z=zAt(v);
 if(occlusion){
  // Four neighbours of the small picture, each as good as it is near in depth, so no edge glows.
  float sum=0.,w=0.;
  for(int i=0;i<4;i++){vec2 p=v+vec2(i&1,i>>1)*2.*px-px;float k=1./(.01+abs(zAt(p)-z)/z*10.);sum+=k*texture2D(nooks,p).r;w+=k;}
  // What burns by itself or stands full in a beam keeps its light.
  c*=mix(vec3(sum/w),vec3(1.),.55*smoothstep(.5,2.6,max(c.r,c.g)));
 }
 vec3 pos=cw[3].xyz;
 vec3 viewRay=(inv*vec4(v*2.-1.,1.,1.)).xyz;
 vec3 ray=mat3(cw)*viewRay;
 vec3 worldP=pos+ray*z;
 if(lens[0].w>0.){
   c+=inspection(pos,ray,z,lens[0],beam[0],c)+inspection(pos,ray,z,lens[1],beam[1],c);
 }
 // A reflected ray marches against opaque scene depth only on the polished plates.
 // Fall back to the procedural environment for off-screen and disoccluded samples.
 vec2 loc=abs(worldP.xz);
 float deckY=(loc.x>20.98&&loc.x<30.&&loc.y>4.)?clamp((30.-loc.y)*.42,0.,4.2):0.;
 if(loc.x>35.)deckY=(worldP.x<0.?(worldP.z<-12.||worldP.z>12.5):worldP.z>13.)?2.1:0.;
 bool pond=worldP.x<-43.&&worldP.x>-55.&&worldP.z>21.&&worldP.z<30.;if(pond)deckY=1.70;
 float sheet=pond?.0:wet*(1.-smoothstep(29.,30.,loc.x));
 if(ssr&&abs(worldP.y-deckY)<.046&&ray.y<-.04&&z<30.){
   vec3 n=texture2D(noiseF,worldP.xz*.44).rgb-.51;
   vec2 shift=texture2D(noiseF,worldP.xz*1.4+vec2(t*.09,-t*.23)).gb-.51;
   vec2 wavy=n.xy*.144+shift*(sheet*.092);
   if(sheet>0.&&z<16.)wavy+=(drops(worldP.xz*1.87,t)+drops(worldP.zx*2.41+18.27,t*.91).yx)*.039*sheet*(1.-smoothstep(7.,16.,z));
   if(sheet>0.&&z<18.)for(int j=0;j<5;j++){
     vec4 mark=tracks[j];
     float a=t-mark.z;
     if(a>=0.&&a<.82){
       vec2 delta=worldP.xz-mark.xy;
       float r=length(delta),s=.37+.46*mark.w;
       float phase=r/s-(.15+.8*sqrt(a/.82));
       float edge=1.-smoothstep(.035,.18,abs(phase));
       wavy+=sheet*.128*delta/max(.05,r)*edge*sin(phase*33.)*(1.-a/.82);
     }
   }
   vec3 normal=normalize(vec3(wavy.x,1.,wavy.y));
   vec3 refl=transpose(mat3(cw))*reflect(normalize(ray),normal);
   vec3 a=viewRay*z;
   float dist=.12+(n.r+.51)*.07,prev=0.;
   float slick=texture2D(noiseF,worldP.xz*.084).g;float matte=smoothstep(.391,.62,.72*slick+.28*(n.g+.51));
   float weight=(.023+.027*sheet+(.077+.107*sheet)*matte)*pow(max(0.,1.+normalize(ray).y),1.63);
   weight*=pond?0.:loc.x>31.?.34:.62;if(pond)weight=.05+.62*pow(max(0.,1.+normalize(ray).y),3.4);
   c+=vec3(.22,.38,.61)*weight*strike+(vec3(.5,.05,.008)*smoothstep(.33,.95,-ray.z)*weight*.09);
   for(int i=0;i<11;i++){
    if(weight<.011)break;
    vec3 q=a+dist*refl;
    vec4 h=proj*vec4(q,1.);
    vec2 st=h.xy/h.w*.5+.5;
    if(min(st.x,st.y)<0.||max(st.x,st.y)>1.||q.z>-.1)break;
    float dz=-q.z-zAt(st);
    if(dz>0.&&dz<max(.39,dist*.34)){
      for(int k=0;k<3;k++){
       float mid=(dist+prev)*.5;
       q=a+mid*refl;h=proj*vec4(q,1.);st=h.xy/h.w*.5+.5;
       if(-q.z>zAt(st))dist=mid;else prev=mid;
      }
      float edge=1.-smoothstep(.33,.499,max(abs(st.x-.5),abs(st.y-.5)));
      float confidence=1.-smoothstep(.31,1.35,abs(-q.z-zAt(st)));
      vec2 blur=px*(1.91+dist*.44)*(1.72-.58*matte);
      vec3 ref=(texture2D(src,st+blur).rgb+texture2D(src,st-blur).rgb+texture2D(src,st).rgb)*.333;
      c=mix(c,min(vec3(3.),ref),weight*edge*confidence);break;
    }
    prev=dist;dist=dist*1.423+.151;
   }
 }
 vec4 fog=haze?texture2D(fogMap,v):vec4(0.,0.,0.,1.);
 c=c*fog.a+fog.rgb*min(1.,z*.43);
 gl_FragColor=vec4(c,1.);
 }`,{tracks:scene.userData.footfalls.latest,lens:scene.userData.lens,beam:scene.userData.beam,src:world.texture,fogMap:fogBuffer.texture,nooks:nooks[1].texture,depth:world.depthTexture,noiseF:scene.userData.field,inv:cam.projectionMatrixInverse,cw:cam.matrixWorld,proj:cam.projectionMatrix,px:new T.Vector2(),t:0,ssr:true,wet:1,strike:0,occlusion:true,haze:true});
const gl=renderer.getContext(),disabled=location.search.includes('noaa');
 const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
 const maximum=disabled?0:(Array.from(supported||[]).find(s=>s===4)||0);
 const anisotropy=Math.min(device.modest?4:16,renderer.capabilities.getMaxAnisotropy());
 let samples=0;world.samples=mix.samples=samples;
 mix.depthTexture=new T.DepthTexture(10,10,T.UnsignedIntType);
 // Apply distance-dependent trilinear filtering independently of texture aspect.
 // Small positive slopes on the normals and gloss maps prevent distant glints.
 // A shadow map has one level. Naming it lets the driver skip the lamps that do not reach a pixel;
 // an implicit level needs its neighbours, which forces every shadow of every lamp on all of them.
 const shadowChunk=T.ShaderChunk.shadowmap_pars_fragment.replace('texture2D( depths, uv )','textureLod( depths, uv, 0. )');
 // Five samples settle a pixel that is wholly lit or wholly in shade. Only a border takes the other four.
 const tap=(x,y)=>`texture2DCompare(shadowMap,shadowCoord.xy+vec2(${x},${y})*d,shadowCoord.z)`,ring=k=>[[k,k],[-k,k],[-k,-k],[k,-k]].map(a=>tap(...a)).join('+');
 const cross=[['1.','0.'],['-1.','0.'],['0.','1.'],['0.','-1.']].map(a=>tap(...a)).join('+');
 // Under a ceiling lamp a shadow is sharp where a thing touches the floor and wide where it hangs high above it.
 // Six looks find what stands in the way and how far up it is, ten more measure the border. They turn with
 // every picture, and the temporal filter melts them into one soft edge.
 for(const id of ['standard','physical'])T.ShaderLib[id].uniforms.shadeTurn={value:shadeTurn};
 const soften=`
 #if NUM_SPOT_LIGHT_SHADOWS > 0
 uniform vec4 shadeTurn;
 float shadeAt(int which,vec2 p){
   vec4 found=vec4(1.);
   if(which==0)found=textureLod(spotShadowMap[0],p,0.);
   #if NUM_SPOT_LIGHT_SHADOWS > 1
   else if(which==1)found=textureLod(spotShadowMap[1],p,0.);
   #endif
   #if NUM_SPOT_LIGHT_SHADOWS > 2
   else found=textureLod(spotShadowMap[2],p,0.);
   #endif
   return unpackRGBAToDepth(found);
 }
 // What comes from the vertices cannot be asked for by number on every driver.
 vec4 shadePlace(int which){
   vec4 p=vSpotLightCoord[0];
   #if NUM_SPOT_LIGHT_SHADOWS > 1
   if(which==1)p=vSpotLightCoord[1];
   #endif
   #if NUM_SPOT_LIGHT_SHADOWS > 2
   if(which==2)p=vSpotLightCoord[2];
   #endif
   return p;
 }
 float softShade(int which){
   vec4 coord=shadePlace(which);vec3 at=coord.xyz/coord.w;at.z+=spotLightShadows[which].shadowBias;float px=1./spotLightShadows[which].shadowMapSize.x;
   if(min(at.x,at.y)<0.||max(at.x,max(at.y,at.z))>1.)return 1.;
   const float REST=.028;
   float away=max(1.-at.z+REST,.004),wide=16.*px,turn=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+shadeTurn.x),sum=0.,n=0.;
   for(float k=0.;k<shadeTurn.y;k++){
     float r=sqrt((k+.5)/shadeTurn.y)*wide,a=k*2.39996+turn,d=shadeAt(which,at.xy+vec2(cos(a),sin(a))*r);
     if(d<at.z-r*1.6*away){sum+=d;n+=1.;}
   }
   if(n<.5)return 1.;if(n>shadeTurn.y-.5)return 0.;
   float size=clamp(((1.-sum/n+REST)/away-1.)*.040,1.3*px,wide),lit=0.;
   for(float k=0.;k<shadeTurn.z;k++){
     float r=sqrt((k+.5)/shadeTurn.z)*size,a=k*2.39996+turn+1.3;
     lit+=step(at.z-r*1.6*away,shadeAt(which,at.xy+vec2(cos(a),sin(a))*r));
   }
   return lit/shadeTurn.z;
 }
 #endif
 `;
 const start=shadowChunk.indexOf('#if defined( SHADOWMAP_TYPE_PCF )',shadowChunk.indexOf('float getShadow('));
 const end=shadowChunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )',start);
 if(start>=0&&end>start)T.ShaderChunk.shadowmap_pars_fragment=shadowChunk.slice(0,start)+`#if defined( SHADOWMAP_TYPE_PCF )
   vec2 d=vec2(shadowRadius*.73)/shadowMapSize;
   float core=texture2DCompare(shadowMap,shadowCoord.xy,shadowCoord.z),arms=${cross};
   shadow=core*.22+arms*.195;
   ${device.handheld?'':`if(core+arms>.5&&core+arms<4.5)shadow=core*.22+(arms+${ring('.7071')})*.0975;`}
 `+shadowChunk.slice(end);
 if(!device.handheld)T.ShaderChunk.shadowmap_pars_fragment=T.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(',soften+'float getShadow(');
 // Point lights cast no shadow here, so one real loop serves them all. Written out ten times over,
 // as three.js does by default, they made up a third of what the driver has to compile.
 const lights=T.ShaderChunk.lights_fragment_begin.replace(/(PointLight pointLight;[\s\S]*?)#pragma unroll_loop_start([\s\S]*?)#if defined\( USE_SHADOWMAP \) && \( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS \)[\s\S]*?#endif([\s\S]*?)#pragma unroll_loop_end/,'$1$2$3');
 // A face turned away from a lamp gets nothing from it. Leave before the shadow and the highlight.
 const faces='dot( geometryNormal, directLight.direction ) > 0.';
 T.ShaderChunk.lights_fragment_begin=lights.replaceAll('( directLight.visible && receiveShadow )','( directLight.visible && receiveShadow && '+faces+' )')
  .replaceAll('RE_Direct( directLight,','if( directLight.visible && '+faces+' && directLight.color != vec3( 0. ) ) RE_Direct( directLight,');
 // The ceiling lamps share one real loop too, and with it the one place that softens a shadow.
 if(!device.handheld){
   const chunk=T.ShaderChunk.lights_fragment_begin,from=chunk.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'),to=chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
   if(from>=0&&to>from)T.ShaderChunk.lights_fragment_begin=chunk.slice(0,from)+`#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
 #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
 for(int i=0;i<int(shadeTurn.w);i++){
 #else
 for(int i=0;i<NUM_SPOT_LIGHTS;i++){
 #endif
   SpotLight overhead=spotLights[i];getSpotLightInfo(overhead,geometryPosition,directLight);
   if(!directLight.visible||directLight.color==vec3(0.)||${faces.replace(' > 0.','')}<=0.)continue;
   #if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
   if(receiveShadow)directLight.color*=softShade(i);
   #endif
   RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
 }
#endif
`+chunk.slice(to)
 }
 const seen=new WeakSet(),cuts=new Set();
 const textures=['map','roughnessMap','normalMap','metalnessMap','alphaMap','emissiveMap','bumpMap','aoMap','displacementMap'];
 function polish(o){
  if(!o.isMesh||!o.material||seen.has(o.material))return;
  const mat=o.material;seen.add(mat);
  for(let id of textures){
   const tex=mat[id];
   if(!tex?.isTexture||tex.isRenderTargetTexture||seen.has(tex)||!tex.image?.width)continue;
   seen.add(tex);
   if(tex.image.width<4||tex.image.height<4)continue;
   if(tex.type!==T.UnsignedByteType||tex.isCompressedTexture)continue;
   tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
   tex.anisotropy=anisotropy;tex.needsUpdate=true
  }
  if(mat.alphaTest>.001){cuts.add(mat);mat.alphaToCoverage=!!samples}
 }
 const biased=(key,map,bias)=>{
   const src=T.ShaderChunk[key];if(!src)return;
   const v='v'+map[0].toUpperCase()+map.slice(1)+'Uv';
   const from='texture2D( '+map+', '+v+' )';
   T.ShaderChunk[key]=src.replaceAll(from,'texture2D( '+map+', '+v+', '+bias+' )');
 };
 if(!disabled){
   biased('map_fragment','map','-0.09');
   biased('normal_fragment_maps','normalMap','0.24');
   biased('metalnessmap_fragment','metalnessMap','0.14');
   biased('roughnessmap_fragment','roughnessMap','0.21');
   scene.traverse(polish);view.traverse(polish)
 }
 const graded=new T.WebGLRenderTarget(2,2,{depthBuffer:false});
 let taa=null,valid=false,lastShow=false,sequence=0,lastScene='',lastPos=new T.Vector3(),lastDir=new T.Quaternion(),lastReactive=0;
 function halton(i,b){let f=1,v=0;while(i>0){f/=b;v+=f*(i%b);i=Math.floor(i/b)}return v}
 const resolution=new T.Vector2(1,1);
 const clearPass=stage(`uniform sampler2D src;uniform vec2 px;uniform float sharp;
 void main(){
   vec3 c=texture2D(src,v).rgb;
   vec3 n=texture2D(src,v+vec2(0.,px.y)).rgb,s=texture2D(src,v-vec2(0.,px.y)).rgb;
   vec3 e=texture2D(src,v+vec2(px.x,0.)).rgb,w=texture2D(src,v-vec2(px.x,0.)).rgb;
   vec3 lo=min(min(n,s),min(e,w)),hi=max(max(n,s),max(e,w));
   float head=clamp(min(lo.g,1.-hi.g)/max(.003,hi.g),0.,1.);
   vec3 edge=(c-(n+s+e+w)*.25)*sharp*(.11+.56*sqrt(head));
   gl_FragColor=vec4(clamp(c+clamp(edge,-.045,.045),0.,1.),1.);
 }`,{src:null,px:resolution,sharp:.65});
 let priorPath='',priorSamples=-1;
 function updateMode(path){
   if(path===priorPath&&samples===priorSamples)return;
   priorPath=path;priorSamples=samples;
   let label=path+(samples?' / '+samples+'x MSAA':'')+' / '+anisotropy+'x AF';
   if(document.body.dataset.aa!==label){
    document.body.dataset.aa=label;
    const host=document.getElementById('antialias');if(host)host.textContent=label;
   }
 }
 function jitter(c,dx,dy){
    c.projectionMatrix.elements[8]=dx;
    c.projectionMatrix.elements[9]=dy;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
 }

 // Draw the atmosphere as the last opaque primitive of the hand pass, at the far end of the depth
 // range. It fills what the weapon leaves open, and both share one MSAA resolve.
 const compositeQuad=new T.Mesh(quad.geometry,atmosphere);
 compositeQuad.renderOrder=1000000;atmosphere.depthTest=true;
 atmosphere.vertexShader=vs.replace('0.,1.)','1.,1.)');compositeQuad.frustumCulled=false;
 view.add(compositeQuad);
 const down=stage(`uniform sampler2D src;uniform vec2 d;uniform float cut;
 void main(){
 vec3 c=(texture2D(src,v+d).rgb+texture2D(src,v-d).rgb+texture2D(src,v+vec2(-d.x,d.y)).rgb+texture2D(src,v+vec2(d.x,-d.y)).rgb)*.25;
 gl_FragColor=vec4(min(vec3(8.),max(vec3(0.),c-cut)),1.);}`,{src:null,d:new T.Vector2(),cut:0});
 const grade=stage(`uniform sampler2D src,a,b,c,e;uniform float hurt,venom,dash,t,exposure;uniform vec2 px;uniform bool halo,blurOn,hasGun;uniform sampler2D weaponZ;uniform mat4 previousRotation;
 void main(){
 vec2 q=v-.5;vec3 col=texture2D(src,v).rgb;
 if(blurOn && (!hasGun || texture2D(weaponZ,v).r>.999999)){
   vec4 old=previousRotation*vec4(v*2.-1.,1.,1.);
   vec2 drift=(old.xy/max(old.w,.05)*.5-q);
   drift*=min(.24,.014/max(length(drift),.0001));
   if(dot(drift,drift)>px.x*px.x){
     vec3 smear=vec3(0.);
     for(int j=1;j<=4;j++)smear+=texture2D(src,v+drift*(float(j)*.25)).rgb;
     col=mix(col,smear*.25,.44);
   }
 }
 if(halo){
 vec3 glow=texture2D(a,v).rgb*.13+texture2D(b,v).rgb*.17+texture2D(c,v).rgb*.21+texture2D(e,v).rgb*.31;
 col+=glow*.82;
 // Lateral halation at the brightest highlights.
 vec3 streaks=vec3(0.);
 for(int i=1;i<5;i++){float k=float(i);vec2 offset=vec2(k*k*.0016,0.);streaks+=(texture2D(b,v+offset).rgb+texture2D(b,v-offset).rgb)/k;}
 col+=streaks*vec3(.015,.016,.021);
 }
 float luma=dot(col,vec3(.2126,.7152,.0722));
 col=mix(vec3(luma),col,.86);
 col*=mix(vec3(.93,1.,1.06),vec3(1.05,1.,.955),smoothstep(.03,.42,luma));
 if(dash>.01){
  vec3 streak=vec3(0.);
  for(int i=1;i<=5;i++)streak+=texture2D(src,v-q*.021*float(i)).rgb;
  col=mix(col,streak*.2,dash*dot(q,q)*.39);
 }
 float r=dot(q,q);
 col=col*(1.-.95*r)*exposure*vec3(.91,.879,.87);
 col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
 col=pow(max(col,vec3(0.)),vec3(.49));
 col=clamp((col-.036)*1.05,0.,1.);
 col+=vec3(.006,.008,.010)*(1.-col);
 col+=col*(1.-col)*(col-.43)*.27;
 col+=vec3(.82,-.18,-.19)*hurt*smoothstep(.022,.48,r);
 if(venom>.002){
   // Poisoned sight: the edges turn to bile and swim a little.
   float swim=.5+.25*sin(q.x*9.+t*1.7+3.*sin(q.y*7.-t))+.25*sin(q.y*13.-t*2.1+2.*sin(q.x*11.+t*.7));
   float veil=venom*smoothstep(.13,.47,r+.07*(swim-.5));
   col=mix(col,col*vec3(.62,.60,.30)+vec3(.092,.078,.006)*(.35+.65*swim),veil*.9);
 }
 col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.545)-.5)*.006;
 gl_FragColor=vec4(col,1.);}`,{src:mix.texture,a:bl[0].texture,b:bl[1].texture,c:bl[2].texture,e:bl[3].texture,hurt:0,venom:0,dash:0,t:0,exposure:.94,halo:true,blurOn:false,hasGun:false,previousRotation:new T.Matrix4(),weaponZ:mix.depthTexture,px:atmosphere.uniforms.px.value});
 renderer.autoClear=false;renderer.info.autoReset=false;
 let smaa,lastFog=-1;
 const q=new T.Quaternion(),rot=new T.Matrix4();
 let worldDepth,handDepth,round=0;
 function renderColor(root,camera){
   const auto=root.matrixWorldAutoUpdate;
   root.matrixWorldAutoUpdate=false;
   try{renderer.render(root,camera)}finally{root.matrixWorldAutoUpdate=auto}
 }
 function pass(mat,output){quad.material=mat;renderer.setRenderTarget(output);renderer.render(base,lens)}
 const parallel=renderer.extensions.has('KHR_parallel_shader_compile');
 return {
 // Hands the shaders of part of a scene to the driver ahead of the first draw. Compile against the
 // real render targets so the color-space variants match.
 prepare(root){
  if(!parallel)return;
  const hand=root===view,before=renderer.getRenderTarget();root.traverse(polish);
  renderer.setRenderTarget(hand?mix:world);renderer.compile(root,hand?gun:cam,hand?view:scene);
  if(hand){
    (worldDepth??=depthFirst(renderer,scene,1.6)).prepare(cam);(handDepth??=depthFirst(renderer,view)).prepare(gun);
    for(const [mat,to] of [[air,fogBuffer],[nook,nooks[0]],[still,nooks[1]],[down,bl[0]],[grade,null],[grade,graded],[clearPass,null]]){quad.material=mat;renderer.setRenderTarget(to);renderer.compile(base,lens)}
  }
  renderer.setRenderTarget(before)
 },
 // The page keeps breathing while the driver works. A blocked one looks frozen on a slow machine.
 async ready(){
  const limit=performance.now()+30000;
  if(parallel)while(performance.now()<limit&&renderer.info.programs.some(p=>!p.isReady()))await new Promise(done=>setTimeout(done,12))
 },
 invalidate(){valid=false},
 resize(w,h){
  valid=false;lastFog=-1;sequence=0;graded.setSize(w,h);resolution.set(1/w,1/h);taa?.resize(w,h);
  renderer.setSize(w,h,false);world.setSize(w,h);mix.setSize(w,h);fogBuffer.setSize(Math.ceil(w/3.25),Math.ceil(h/3.25));atmosphere.uniforms.px.value.set(1/w,1/h);
  for(const t of nooks)t.setSize(Math.ceil(w/2),Math.ceil(h/2));nook.uniforms.px.value.set(1/w,1/h);
  bl.forEach((r,i)=>r.setSize(Math.ceil(w/(2<<i)),Math.ceil(h/(2<<i))));
 },
 draw(t,hurt,dash,show,exposure,opts={},state=''){
  const mode=disabled||scene.userData.thrift&&opts.aa==='smaa'?'off':opts.aa;
  const temporal=mode==='taa'||mode==='hybrid';
  // Without a history there is nothing to melt them together, so the looks stand still.
  shadeTurn.x=temporal?(sequence%16)*.61803%1:0;
  const count=(mode==='hybrid'||mode==='msaa')?maximum:0;
  if(samples!==count){
    valid=false;samples=count;
    for(let target of [world,mix]){target.dispose();target.samples=samples}
    for(let m of cuts){m.alphaToCoverage=!!samples;m.needsUpdate=true}
  }
  if(lastFog!==opts.fog){
    lastFog=opts.fog;const k=[8,5.5,4,3.25][lastFog];
    fogBuffer.setSize(Math.ceil(world.width/k),Math.ceil(world.height/k));
    air.uniforms.layers.value=[1,8,14,22][lastFog]
  }
  const sharp=(opts.sharpness??76)/100;
  const useGPU=!!(hardware?.healthy&&temporal&&opts.gpu!==false&&!scene.userData.single);
  cam.updateMatrixWorld();gun.updateMatrixWorld();
  let reset=!valid||lastShow!==show||lastScene!==state||lastPos.distanceToSquared(cam.position)>5||Math.abs(lastDir.dot(cam.quaternion))<.97;
  if(reset)sequence=0;
  if(temporal){
    const i=(sequence++%16)+1;
    const jx=(halton(i,2)-.47)*1.22/world.width,jy=(halton(i,3)-.48)*1.22/world.height;
    jitter(cam,jx,jy);jitter(gun,jx,jy)
  }
  // Late arrivals only. A handful of frames of delay cannot be seen.
  if(!disabled&&(state==='preload'||!(round++&15))){scene.traverseVisible(polish);view.traverseVisible(polish)}
  // Every pass below reads the same pose.
  scene.updateMatrixWorld();if(show)view.updateMatrixWorld();
  // What is behind a wall of the next room is left out of this picture. Its shadow is not.
  const veil=scene.userData.veil;veil?.(true);
  if(useGPU)hardware.begin(scene,cam,view,gun,show,reset,samples||1);
   renderer.info.reset();scene.userData.heading=cam.rotation.y;renderer.setRenderTarget(world);renderer.clear();
   worldDepth??=depthFirst(renderer,scene,1.6);handDepth??=depthFirst(renderer,view);
   worldDepth(cam);renderColor(scene,cam);veil?.(false);
  const a=air.uniforms,F=scene.userData.flash,B=scene.userData.blast;
  a.time.value=t;a.flash.value.set(F.position.x,F.position.y,F.position.z,F.intensity*.026);a.flashTint.value.copy(F.color);
  if(B)a.blast.value.set(B.position.x,B.position.y,B.position.z,B.intensity*.046);
  const bolt=scene.userData.bolt||0;
  a.strike.value=bolt;
  const low=scene.userData.lowest?.(cam.position)??0,k=a.ground_.value;a.ground_.value=Math.abs(low-k)>6?low:k+(low-k)*.04;
  if(opts.fog)pass(air,fogBuffer);
  if(opts.contact){const from=world.depthTexture;nook.uniforms.depth.value=still.uniforms.depth.value=from;nook.uniforms.turn.value=shadeTurn.x;pass(nook,nooks[0]);still.uniforms.src.value=nooks[0].texture;pass(still,nooks[1])}
  const lit=atmosphere.uniforms;
  lit.t.value=t;lit.strike.value=bolt;lit.occlusion.value=opts.contact;lit.ssr.value=opts.reflections===2;
  lit.haze.value=opts.fog>0;lit.wet.value=scene.userData.field.rainUniform.value;
  if(show){renderer.setRenderTarget(mix);renderer.clearDepth();handDepth(gun);renderColor(view,gun)}
  else {renderer.setRenderTarget(mix);renderer.clearDepth();pass(atmosphere,mix)}
  if(opts.bloom)for(let i=0;i<bl.length;i++){let r=i?bl[i-1]:mix;down.uniforms.src.value=r.texture;down.uniforms.cut.value=i?0:hdr?.8:.69;down.uniforms.d.value.set(.87/r.width,.87/r.height);pass(down,bl[i])}
  let u=grade.uniforms;u.hurt.value=hurt;u.venom.value=scene.userData.venom||0;u.dash.value=dash;u.exposure.value=exposure;u.t.value=t;
  u.halo.value=opts.bloom;u.blurOn.value=opts.blur&&lastScene===state&&lastPos.distanceToSquared(cam.position)<5;
  u.hasGun.value=show;
  if(u.blurOn.value){
    q.copy(lastDir).invert().multiply(cam.quaternion);
    u.previousRotation.value.copy(cam.projectionMatrix).multiply(rot.makeRotationFromQuaternion(q)).multiply(cam.projectionMatrixInverse)
  }
  const energy=Math.min(1,bolt*1.4+F.intensity*.012+(B?.intensity||0)*.0015);
  const reactive=Math.max(lastReactive*.93,energy,Math.min(.62,dash*.65),Math.min(.42,hurt*.57));lastReactive=energy;
  let native=false;
  if(useGPU){
    pass(grade,null);
    native=hardware.draw(reset,reactive,sharp);
  }
  if(native)updateMode('WebGPU TAA');
  else {
    hardware?.hide();
    if(disabled){pass(grade,null);updateMode('Control')}
    else {
      pass(grade,graded);
      if(temporal&&!taa){taa=temporalGL(renderer,stage,pass,hdr);taa.resize(world.width,world.height)}
      if(mode==='smaa'&&!smaa)smaa=morphological(stage,pass);
      const filtered=temporal?taa.resolve(graded.texture,world.depthTexture,mix.depthTexture,cam,gun,show,reset||useGPU,reactive):mode==='smaa'?smaa(graded.texture):graded.texture;
      const u=clearPass.uniforms;u.src.value=filtered;u.sharp.value=sharp*(1-.48*reactive);
      pass(clearPass,null);
      updateMode(temporal?'GLSL TAA':mode==='smaa'?'SMAA':mode==='msaa'?'Spatial':'AA off')
    }
  }
  jitter(cam,0,0);jitter(gun,0,0);
  valid=temporal;lastShow=show;lastScene=state;lastPos.copy(cam.position);lastDir.copy(cam.quaternion);

 }
 }
}
