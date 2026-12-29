import {device} from 'device';
import {practicals,probes} from 'lamps';
import {surfacePack} from 'compression';
import {plate,deck} from 'surfaces';
import {morphological} from 'smaa';
import {temporalGL} from 'temporal-gl';
import * as T from 'three';
const rand=(s)=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
const clamp=(v)=>Math.min(255,Math.max(0,v));
// Bake periodic fractal fields once. Their values drive the finish, corrosion, pitting and clouds.
async function bake(n){
 const out=new Float32Array(n*n);
 if(navigator.gpu&&!location.search.includes('cpu')){
 try{
 const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)throw Error('No WebGPU adapter');
 const d=await adapter.requestDevice(), size=out.byteLength;
 const src=d.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
 const dst=d.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
 const module=d.createShaderModule({code:`
 @group(0) @binding(0) var<storage,read_write> field:array<f32>;
 fn h(i:vec2u,m:u32)->f32{
 var u=(i.x%m)*2166136261u+(i.y%m)*668265263u+311u;
 u=(u^(u>>13u))*1274126177u;return f32(u^(u>>16u))*2.3283064e-10;}
 fn value(uv:vec2f,m:u32)->f32{
 let p=uv*f32(m);let i=vec2u(floor(p));let a=fract(p);let t=a*a*(3.-2.*a);
 return mix(mix(h(i,m),h(i+vec2u(1,0),m),t.x),mix(h(i+vec2u(0,1),m),h(i+vec2u(1,1),m),t.x),t.y);}
 @compute @workgroup_size(8,8)
 fn main(@builtin(global_invocation_id) id:vec3u){
 let uv=vec2f(id.xy)/1024.;var f=0.;var w=.345;
 for(var i=4u;i<=1024u;i=i*2u){f+=w*value(uv,i);w*=.68;}
 field[id.y*1024u+id.x]=f;
 }`});
 const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
 const group=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:src}}]});
 const enc=d.createCommandEncoder(),pass=enc.beginComputePass();
 pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.dispatchWorkgroups(n/8,n/8);pass.end();
 enc.copyBufferToBuffer(src,0,dst,0,size);d.queue.submit([enc.finish()]);
 await dst.mapAsync(GPUMapMode.READ);out.set(new Float32Array(dst.getMappedRange()));dst.unmap();d.destroy();
 if(out[75]>0){document.body.dataset.compute='WebGPU';return out;}
 }catch(e){console.warn('Material bake',e.message)}
 }
 const r=rand(23877);
 for(let m=4,w=.345;m<=1024;m*=2,w*=.68){
   const a=Float32Array.from({length:m*m},r),k=n/m;
   for(let i=0;i<out.length;i++){
     const px=i%n/k,py=(i/n|0)/k,x=px|0,y=py|0,X=(x+1)%m,Y=(y+1)%m;
     let u=px-x,v=py-y;u=u*u*(3-2*u);v=v*v*(3-2*v);
     out[i]+=w*((a[x+y*m]*(1-u)+a[X+y*m]*u)*(1-v)+(a[x+Y*m]*(1-u)+a[X+Y*m]*u)*v);
   }
 }
 document.body.dataset.compute='CPU';return out;
}
// Periodic three-dimensional density volume. Each voxel's octaves are baked at
// startup, leaving the fragment stage to advect and sample it along the ray.
async function densityVolume(){
 const size=64,bytes=new Uint8Array(size**3);
 let done=false;
 if(document.body.dataset.compute==='WebGPU'){
  let d;
  try{
    const adapter=await navigator.gpu.requestAdapter();
    d=await adapter.requestDevice();
    const len=bytes.length*4;
    const out=d.createBuffer({size:len,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    const read=d.createBuffer({size:len,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const code=`
    @group(0) @binding(0) var<storage,read_write> field:array<u32>;
    fn noise(q:vec3u,m:u32)->f32{
     let id=q%vec3u(m);
     var u=id.x*0x3ca9af2du+id.y*0x52b6e5a9u+id.z*0x498b3bcdu+142u;
     u=(u^(u>>16u))*0x7feb352du;u=(u^(u>>15u))*0x846ca68bu;
     return f32(u^(u>>16u))*2.3283064e-10;
    }
    fn wave(p:vec3f,m:u32)->f32{
     let q=p*f32(m);let i=vec3u(floor(q));let t=smoothstep(vec3f(0.),vec3f(1.),fract(q));
     let u=vec3u(1,0,0);let v=vec3u(0,1,0);let w=vec3u(0,0,1);
     let a=mix(mix(noise(i,m),noise(i+u,m),t.x),mix(noise(i+v,m),noise(i+v+u,m),t.x),t.y);
     let b=mix(mix(noise(i+w,m),noise(i+u+w,m),t.x),mix(noise(i+v+w,m),noise(i+u+v+w,m),t.x),t.y);
     return mix(a,b,t.z);
    }
    @compute @workgroup_size(4,4,4)
    fn main(@builtin(global_invocation_id) id:vec3u){
     let p=vec3f(id)/64.;
     let h=wave(p,4u)*.48+wave(p,8u)*.276+wave(p,16u)*.155+wave(p,32u)*.089;
     field[id.z*4096u+id.y*64u+id.x]=u32(h*255.);
    }`;
    const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module:d.createShaderModule({code}),entryPoint:'main'}});
    const enc=d.createCommandEncoder(),pass=enc.beginComputePass();pass.setPipeline(pipe);
    pass.setBindGroup(0,d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:out}}]}));
    pass.dispatchWorkgroups(16,16,16);pass.end();enc.copyBufferToBuffer(out,0,read,0,len);
    d.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ);
    bytes.set(new Uint32Array(read.getMappedRange()));read.unmap();done=bytes[764]>0;
  }catch(err){console.warn('Smoke bake fallback',err.message)}finally{d?.destroy()}
 }
 if(!done){
   const R=rand(331),a=new Float32Array(bytes.length);
   for(let [m,amp] of [[4,.48],[8,.276],[16,.155],[32,.089]]){
    const samples=Float32Array.from({length:m**3},R),mask=m-1;
    const f=(x,y,z)=>samples[(x&mask)+m*((y&mask)+m*(z&mask))],step=t=>t*t*(3-2*t);
    for(let i=0;i<a.length;i++){
      let x=(i&63)*m/64,y=(i>>6&63)*m/64,z=(i>>12)*m/64,X=x|0,Y=y|0,Z=z|0;
      let u=step(x-X),v=step(y-Y),w=step(z-Z);
      for(let j=0;j<2;j++)for(let k=0;k<2;k++)
       a[i]+=(k?w:1-w)*(j?v:1-v)*(f(X,Y+j,Z+k)*(1-u)+f(X+1,Y+j,Z+k)*u)*amp
    }
   }
   for(let i=0;i<a.length;i++)bytes[i]=255*a[i]
 }
 document.body.dataset.volumes=done?'WebGPU':'CPU';
 let tex=new T.Data3DTexture(bytes,64,64,64);
 tex.minFilter=tex.magFilter=T.LinearFilter;tex.format=T.RedFormat;
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.unpackAlignment=1;tex.needsUpdate=true;
 return tex
}

export async function finishes(renderer){
 // The volume chooses its backend from the material bake result. Start its
 // asynchronous work before filling the two surface maps, never before bake().
 const n=1024,f=await bake(n),volume=densityVolume();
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
 all.field=tex(cloud);all.field.rainUniform={value:.8};all.volume=await volume;return all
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
 const lamps=practicals(scene);scene.userData.lamps=lamps;let chambers=null,baking=false;
 const steelLight=direct(view,0xd3dde2,3.45,-4,7,1),hotLight=direct(view,0xff621e,3.48,6,3,-5);
 steelLight.castShadow=true;steelLight.shadow.mapSize.set(1024,1024);
 Object.assign(steelLight.shadow.camera,{left:-.78,right:.78,top:.78,bottom:-.78,near:4,far:11});steelLight.shadow.camera.updateProjectionMatrix();
 steelLight.shadow.normalBias=.0014;steelLight.shadow.radius=1.23;steelLight.shadow.bias=-.00013;
 steelLight.target.position.z=-.48;view.add(steelLight.target);
 view.add(new T.HemisphereLight(0xaebcc6,0x4a3a32,.22));
 const point=(sc,c,p,r,x,y,z)=>{const l=new T.PointLight(c,p,r,1.8);l.castShadow=false;l.position.set(x,y,z);sc.add(l);return l};
 const gate=point(scene,0xff7a34,900,48,0,7,-27);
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
 return {flash,muzzle,adjust(opts,bolt,pos){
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
   const open=Math.max(0,Math.min(1,(33-Math.abs(pos.x))/4)),lock=Math.abs(Math.abs(pos.x)-38);
   key.intensity=3.9*open+bolt*10.8*open;if(!key.intensity)key.shadow.needsUpdate=false;
   sky0.intensity=.52+.26*open+bolt*.5*open;
   // Captures lean on neutral bounce, so the furnace does not stain every metal in the forge.
   if(baking){sky0.intensity*=3.2;key.intensity*=1.5;gate.intensity*=.35}
   sky.material.uniforms.strike.value=bolt;
   // The swap between two chamber captures happens in the unlit middle of a sidelock.
   if(chambers)scene.environment=view.environment=chambers[Math.abs(pos.x)<38?0:pos.x<0?1:2];
   const reach=.55+.45*Math.min(1,lock/5);
   scene.environmentIntensity=(opts.reflections?(3.1+2.6*(1.-open))*reach:1.6)+bolt*.5*open;
   // Gun light follows the light around the player.
   const near=Math.min(1,.42+lamps.ambient*.03+open*.12+gate.intensity*open/(260+(pos.z+27)**2*2.6+pos.x**2*2));
   steelLight.intensity=steelLight.intensity*near+bolt*3.2*open;hotLight.intensity*=open*near;
   view.environmentIntensity=(opts.reflections?1.5:.8)*(.6+.6*near)+bolt*.26*open;
   scene.userData.field.rainUniform.value=open*opts.rain*.01;
   scene.fog.color.setRGB(.0065+bolt*.134*open,.0085+bolt*.225*open,.0115+bolt*.39*open)
 },capture(stops){baking=true;chambers=probes(renderer,scene,stops);baking=false},settle(pos){lamps.settle(pos)},update(t,pos,seal=0){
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
  sky.material.uniforms.t.value=t;sky.position.copy(pos);gate.color.set(0xff7430);if(seal)gate.color.lerp(new T.Color(0x55aaff),seal);gate.intensity=(900+Math.sin(t*18)*38+Math.sin(t*9)*64)*(1.-.45*seal);}}
}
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
 const air=stage(`
 uniform sampler2D depth;uniform highp sampler3D volume;
 uniform mat4 inv,cw;uniform vec4 flash,blast;uniform vec3 flashTint;uniform float time,strike;uniform int layers;uniform vec4 beamAt[8],beamTint[8];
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
   float heightFog=exp(-abs(q.y-1.23)*.38);
   float mask=1.-smoothstep(28.,31.,abs(q.x));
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
   mist*=q.x>0.?2.87:.7;
   float slag=exp(-1.6*length(vec3(q.x+75.30,(q.y-2.9)*.25,abs(q.z)-6.59)));
   vec2 whorl=vec2(sin(q.z*.64+time*.73),cos(q.x*.75-time*.84))*.083;
   float ground=exp(-abs(q.y-.41)*1.61)*(.68+.32*mask);
   float curl=smoothstep(.33,.67,noise(q*.14+vec3(whorl.x+time*.115,large*.25,whorl.y-time*.052)));
   // Shear between warm furnace exhaust and cold air trapped under the galleries.
   float drift=exp(-abs(q.y-(2.8+2.9*large+.54*sin(.21*q.z+time*.35)))*.92);
   float bank=smoothstep(.28,.78,large*.51+detail*.28+curl*.21);
   float mantle=drift*(.26+.74*bank);
   float coolant=exp(-.228*dot(ducts.xz,ducts.xz)-.102*pow(max(0.,abs(q.y-4.7)),2.))*step(0.,q.x);
   mist+=coolant*1.73*bank;
   float gas=ground*(.027+.121*curl)+.058*mist+.0024+.014*heightFog*f+.0056*f+.049*plume*f+.003*sky+.024*mantle;
   gas*=mix(.44,1.,smoothstep(1.,8.,begin));
   // Unlit air is nearly black. What you see in it is the light of real sources.
   vec3 lamp=vec3(.010,.0125,.0155)*(1.+2.2*ground*mask+1.1*mantle)+vec3(.29,.49,.88)*strike*mask+vec3(.030,.037,.045)*shafts;
   lamp+=vec3(.52,.082,.011)*(furnace*.8+plume);
   float vent=exp(-1.36*abs(abs(q.x)-13.33)-.86*abs(q.y));
   lamp+=vec3(.62,.085,.006)*vent*mask+vec3(9.,1.2,.17)*slag*step(q.x,0.);
   for(int j=0;j<8;j++){
     float power=beamAt[j].w;if(power<.01)continue;
     vec3 away=q-beamAt[j].xyz;float d2=dot(away,away);
     float inside=smoothstep(beamTint[j].w,beamTint[j].w+.42,-away.y/sqrt(d2+.0001));
     if(beamTint[j].w<-1.)inside=1.;
     lamp+=beamTint[j].rgb*power*inside*.013/(.55+d2);
   }
   vec3 m=q-flash.xyz,b=q-blast.xyz;
   lamp+=flashTint*flash.w/(.43+dot(m,m))+vec3(1.,.28,.031)*blast.w/(1.+dot(b,b));
   float absorb=1.-exp(-stepL*gas);
   sum+=transmission*absorb*lamp;
   transmission*=1.-absorb;
  }
  gl_FragColor=vec4(sum,transmission);
 }`,{depth:world.depthTexture,volume:scene.userData.volume,inv:cam.projectionMatrixInverse,cw:cam.matrixWorld,time:0,strike:0,layers:14,beamAt:scene.userData.lamps.beams.at,beamTint:scene.userData.lamps.beams.tint,flash:new T.Vector4(),blast:new T.Vector4(),flashTint:new T.Color()});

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
 uniform sampler2D src,depth,noiseF,fogMap; uniform mat4 inv,cw,proj; uniform vec2 px;uniform float t,strike,wet;uniform bool ssr,occlusion,haze;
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
 float ao=0.;vec2 sep=clamp(100./z,1.5,10.)*px;
 if(occlusion)for(int i=0;i<6;i++){
 float a=float(i)*2.39996;vec2 d=vec2(cos(a),sin(a))*sep*(.5+.16*float(i));
 float m=z-zAt(v+d);ao+=smoothstep(.026,.17,m)*(1.-smoothstep(.25,1.5,m));}
 c*=1.-ao*.088;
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
 float deckY=(loc.x>20.98&&loc.x<30.)?clamp((30.-loc.y)*.42,0.,4.2):0.;
 if(loc.x>=54.&&loc.x<=76.&&loc.y>=13.&&loc.y<20.)deckY=clamp((loc.x-54.)*.345,0.,3.45);
 float sheet=wet*(1.-smoothstep(29.,30.,loc.x));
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
 }`,{tracks:scene.userData.footfalls.latest,lens:scene.userData.lens,beam:scene.userData.beam,src:world.texture,fogMap:fogBuffer.texture,depth:world.depthTexture,noiseF:scene.userData.field,inv:cam.projectionMatrixInverse,cw:cam.matrixWorld,proj:cam.projectionMatrix,px:new T.Vector2(),t:0,ssr:true,wet:1,strike:0,occlusion:true,haze:true});
const gl=renderer.getContext(),disabled=location.search.includes('noaa');
 const supported=gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
 const maximum=disabled?0:(Array.from(supported||[]).find(s=>s===4)||0);
 const anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
 let samples=0;world.samples=mix.samples=samples;
 mix.depthTexture=new T.DepthTexture(10,10,T.UnsignedIntType);
 // Apply distance-dependent trilinear filtering independently of texture aspect.
 // Small positive slopes on the normals and gloss maps prevent distant glints.
 // A weighted 3x3 PCF kernel avoids seventeen independent depth fetches.
 const shadowChunk=T.ShaderChunk.shadowmap_pars_fragment,taps=device.handheld?4:8;
 const start=shadowChunk.indexOf('#if defined( SHADOWMAP_TYPE_PCF )',shadowChunk.indexOf('float getShadow('));
 const end=shadowChunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )',start);
 if(start>=0&&end>start)T.ShaderChunk.shadowmap_pars_fragment=shadowChunk.slice(0,start)+`#if defined( SHADOWMAP_TYPE_PCF )
   vec2 d=vec2(shadowRadius*.73)/shadowMapSize;
   shadow=texture2DCompare(shadowMap,shadowCoord.xy,shadowCoord.z)*.22;
   for(int k=0;k<${taps};k++){
     float t=float(k)*${(2*Math.PI/taps).toFixed(6)};
     shadow+=texture2DCompare(shadowMap,shadowCoord.xy+vec2(cos(t),sin(t))*d,shadowCoord.z)*${(.78/taps).toFixed(4)};
   }
 `+shadowChunk.slice(end);
 const lights=T.ShaderChunk.lights_fragment_begin;
 T.ShaderChunk.lights_fragment_begin=lights.replace('RE_Direct( directLight,','if(directLight.visible) RE_Direct( directLight,');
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

 // Draw the atmosphere as the first opaque primitive of the hand pass. Both
 // the environment composite and the viewmodel now share one MSAA resolve.
 const compositeQuad=new T.Mesh(quad.geometry,atmosphere);
 compositeQuad.renderOrder=-1000000;compositeQuad.frustumCulled=false;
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
 let compileQueued=false;
 function renderColor(root,camera,prepared){
   if(!prepared){renderer.render(root,camera);return}
   const auto=root.matrixWorldAutoUpdate;
   root.matrixWorldAutoUpdate=false;
   try{renderer.render(root,camera)}finally{root.matrixWorldAutoUpdate=auto}
 }
 function pass(mat,output){quad.material=mat;renderer.setRenderTarget(output);renderer.render(base,lens)}
 return {
 invalidate(){valid=false},
 resize(w,h){
  valid=false;lastFog=-1;sequence=0;graded.setSize(w,h);resolution.set(1/w,1/h);taa?.resize(w,h);
  renderer.setSize(w,h,false);world.setSize(w,h);mix.setSize(w,h);fogBuffer.setSize(Math.ceil(w/3.25),Math.ceil(h/3.25));atmosphere.uniforms.px.value.set(1/w,1/h);
  bl.forEach((r,i)=>r.setSize(Math.ceil(w/(2<<i)),Math.ceil(h/(2<<i))));
 },
 draw(t,hurt,dash,show,exposure,opts={},state=''){
  const mode=disabled||scene.userData.thrift&&opts.aa==='smaa'?'off':opts.aa;
  const temporal=mode==='taa'||mode==='hybrid';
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
  const useGPU=!!(hardware?.healthy&&temporal&&opts.gpu!==false);
  cam.updateMatrixWorld();gun.updateMatrixWorld();
  let reset=!valid||lastShow!==show||lastScene!==state||lastPos.distanceToSquared(cam.position)>5||Math.abs(lastDir.dot(cam.quaternion))<.97;
  if(reset)sequence=0;
  if(temporal){
    const i=(sequence++%16)+1;
    const jx=(halton(i,2)-.47)*1.22/world.width,jy=(halton(i,3)-.48)*1.22/world.height;
    jitter(cam,jx,jy);jitter(gun,jx,jy)
  }
  if(!disabled){scene.traverseVisible(polish);view.traverseVisible(polish)}
  // Queue independent shader programs before the first blocking draw. Compile
  // against the real render targets so the color-space variants match.
  if(state==='preload'&&!compileQueued&&renderer.extensions.has('KHR_parallel_shader_compile')){
    compileQueued=true;
    renderer.setRenderTarget(world);renderer.compile(scene,cam);
    renderer.setRenderTarget(mix);renderer.compile(view,gun)
  }
  if(useGPU){
    scene.updateMatrixWorld();if(show)view.updateMatrixWorld();
    hardware.begin(scene,cam,view,gun,show,reset,samples||1)
  }
   renderer.info.reset();scene.userData.heading=cam.rotation.y;renderer.setRenderTarget(world);renderer.clear();
   // The velocity pass already propagated the scene graph for this exact pose.
   renderColor(scene,cam,useGPU);
  const a=air.uniforms,F=scene.userData.flash,B=scene.userData.blast;
  a.time.value=t;a.flash.value.set(F.position.x,F.position.y,F.position.z,F.intensity*.026);a.flashTint.value.copy(F.color);
  if(B)a.blast.value.set(B.position.x,B.position.y,B.position.z,B.intensity*.046);
  const bolt=scene.userData.bolt||0;
  a.strike.value=bolt;
  if(opts.fog)pass(air,fogBuffer);
  const lit=atmosphere.uniforms;
  lit.t.value=t;lit.strike.value=bolt;lit.occlusion.value=opts.contact;lit.ssr.value=opts.reflections===2;
  lit.haze.value=opts.fog>0;lit.wet.value=scene.userData.field.rainUniform.value;
  if(show){renderer.setRenderTarget(mix);renderer.clearDepth();renderColor(view,gun,useGPU)}
  else pass(atmosphere,mix);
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
