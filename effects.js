import * as T from 'three';
import {bow,sections,width} from 'reaper';
import {fieldKits} from 'equipment';
import {floor,solid} from 'terrain';
import {device} from 'device';
const V=T.Vector3,R=Math.random;
const vert=`attribute vec3 color;attribute float w;varying vec3 tint;uniform float time,scale;
void main(){vec3 p=position;float u=time*(.28+fract(w*7.))*1.36;
 float cryo=step(38.,p.x); p.y=mod(p.y+u*(1.-1.65*cryo),21.)-.45;
 p.x+=sin(u+p.z)*.95+sin(u*3.+p.x)*.2;p.z+=sin(p.y*.43+p.x)*.7;
 vec4 mv=modelViewMatrix*vec4(p,1.);float s=clamp(1.-length(mv.xyz)*.024,0.,1.);
 gl_PointSize=clamp(w*scale/-mv.z,1.,8.);gl_Position=projectionMatrix*mv;tint=mix(color,vec3(.68,1.19,1.68),cryo)*s*(.55+.45*sin(u*3.+p.x));
}`;
const frag=`varying vec3 tint;void main(){vec2 d=gl_PointCoord-.5;
float l=1.-length(d*vec2(2.7,1.8));gl_FragColor=vec4(tint*max(l,0.),1.);}`;
export function makeEffects(scene,m,camera){
 const g=new T.BufferGeometry(),n=690,ar=new Float32Array(n*3),colors=new Float32Array(n*3),sizes=new Float32Array(n);
 for(let i=0;i<n;i++){
   let x=R()<.7?(R()-.5)*60:(R()-.5)*156;
   ar.set([x,R()*21,(R()-.5)*(Math.abs(x)<30?68:44)],i*3);
   colors.set(R()>.31?[5+6*R(),.32+R(),.04]:[.78,.9,1.2],i*3);sizes[i]=.6+R()*3;
 }
 g.setAttribute('position',new T.BufferAttribute(ar,3));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setAttribute('w',new T.BufferAttribute(sizes,1));
 let ash=new T.Points(g,new T.ShaderMaterial({uniforms:{time:{value:0},scale:{value:16}},vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));ash.frustumCulled=false;scene.add(ash);

 const particles=[],smoke=[],color=new T.Color(),origin=new V(),dummy=new T.Object3D(),axis=new V(0,0,1),vec=new V();
 function pool(g,m,n){
   let a=new T.InstancedMesh(g,m,n);a.frustumCulled=false;a.count=0;a.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(a);return a
 }
 const chunk=new T.IcosahedronGeometry(1,1);
 const pos=chunk.attributes.position;
 for(let i=0;i<pos.count;i++){
   let x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),w=.89+.18*Math.cos(6*x+y)*Math.sin(8*z+x);
   pos.setXYZ(i,x*w,y*w,z*w)
 }
 chunk.computeVertexNormals();
 const tissue=new T.MeshStandardMaterial({color:0x6b100d,emissive:0x100101,metalness:.04,roughness:.31,map:m.rust.map,normalMap:m.rust.normalMap,normalScale:new T.Vector2(.16,.16)});
 const pools=[pool(chunk,tissue,980),pool(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xffffff}),980)];
 const red=new T.Color(13,1.79,.088),volt=new T.Color(6.4,7.9,9.8),orange=new T.Color(14,5.5,.68);
 // Prime the colored spark shader during the existing warmup draws.
 pools[1].setColorAt(0,orange);pools[1].setMatrixAt(0,dummy.matrix);pools[1].count=1;
 const freeParticles=[],freeSmoke=[];
 function particle(p){
   const o=freeParticles.pop()||{p:new V(),v:new V()};
   o.p.copy(p);o.len=0;o.tie=null;o.float=o.big=o.stain=false;o.trail=o.bounces=0;particles.push(o);
   return o
 }
 function burst(p,kind,num,dir=null){
   const gore=kind==='flesh'||kind==='gib',gib=kind==='gib',plasma=kind==='plasma';
   num=Math.ceil(num*(scene.userData.fxDensity??1));
   for(let i=0;i<num&&particles.length<916;i++){
    const big=gib&&i%7===0;
    const o=particle(p);
    o.v.set(R()-.5,R()-.36,R()-.5).normalize().multiplyScalar(1+R()*(gore?6.6:16));
    if(dir)o.v.addScaledVector(dir,(gore?4:7)*R());
    o.life=o.max=big?3.35+R()*1.8:(gore?.99:.31)*(.52+1.45*R());
    o.big=big;o.size=(gore?.043:.0088)*(.45+R())*(big?2.7:1);
    o.i=gore?0:1;o.color=plasma?volt:R()<.6?orange:red;
   }
 }
 const spread=new V(),knee=new V(),last=new V();
 // Blood is hundreds of thin drops. The GPU flies each one from the instant it left,
 // so a spray costs nothing after it is written. Drag slows the small ones and a
 // moving drop smears along its path, the way a shutter sees it.
 const DROPLETS=device.handheld?560:1900;
 const sprayGeo=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);
 sprayGeo.index=quad.index;sprayGeo.setAttribute('position',quad.attributes.position);
 const lane=k=>new T.InstancedBufferAttribute(new Float32Array(DROPLETS*k),k).setUsage(T.DynamicDrawUsage);
 const from=lane(4),go=lane(4),fate=lane(3);
 sprayGeo.setAttribute('from',from);sprayGeo.setAttribute('go',go);sprayGeo.setAttribute('fate',fate);sprayGeo.instanceCount=DROPLETS;
 const spray=new T.Mesh(sprayGeo,new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{time:{value:0}},
   vertexShader:`
    attribute vec4 from,go;attribute vec3 fate;uniform float time;
    varying vec2 q;varying vec3 look;varying float near;
    const float drag=1.35,pull=15.5;
    void main(){
      q=position.xy;
      float t=time-from.w,left=exp(-drag*max(t,0.));
      vec3 v=go.xyz*left,p=from.xyz+go.xyz*(1.-left)/drag;
      v.y-=pull/drag*(1.-left);p.y-=pull/drag*(t-(1.-left)/drag);
      float live=step(0.,t)*step(t,fate.y)*step(fate.x,p.y);
      vec4 at=viewMatrix*vec4(p,1.);
      vec2 path=(mat3(viewMatrix)*v).xy;float pace=length(path);
      vec2 along=pace>.001?path/pace:vec2(0.,1.);
      // Never thinner than a pixel or so. Distant drops fade instead of flickering.
      float thin=-at.z*.0011,fat=max(go.w,thin);
      at.xy+=(along*q.y*(fat+min(.17,pace*.0125))+vec2(along.y,-along.x)*q.x*fat)*live;
      look=vec3(t/fate.y,exp(-24.*t),fate.z);
      near=mix(1.,smoothstep(.45,1.7,-at.z),fate.z);
      gl_Position=projectionMatrix*at;
    }`,
   fragmentShader:`
    varying vec2 q;varying vec3 look;varying float near;
    void main(){
      // A round head with a drawn-out tail.
      float w=q.y>.35?sqrt(max(0.,1.-pow((q.y-.35)/.65,2.))):mix(.06,1.,(q.y+1.)/1.35);
      float x=abs(q.x),a=1.-smoothstep(w*.62,w,x);
      if(a<.02)discard;
      vec3 c=mix(vec3(.70,.018,.011),vec3(.16,.0045,.003),x/max(w,.01));
      // Venom is the same liquid in another ink.
      c=mix(c,mix(vec3(.205,.150,.012),vec3(.026,.022,.002),x/max(w,.01)),look.z);
      c*=1.+1.9*look.y;
      c+=vec3(.34,.13,.11)*(1.-smoothstep(.05,.42,length(q-vec2(-.24,.42))));
      gl_FragColor=vec4(c,a*near*(1.-smoothstep(.78,1.,look.x)));
    }`
 }));
 spray.name='Blood / spray';spray.frustumCulled=false;spray.renderOrder=4;scene.add(spray);
 let drop=0,moment=0,wet=0,ink=0;
 function fling(p,x,y,z,size,life,base){
   const i=drop;drop=(drop+1)%DROPLETS;
   from.setXYZW(i,p.x,p.y,p.z,moment);go.setXYZW(i,x,y,z,size);fate.setXYZ(i,base,life,ink);
   for(const a of [from,go,fate])a.addUpdateRange(i*a.itemSize,a.itemSize);
   wet=1
 }
 const thinned=n=>{n*=scene.userData.fxDensity??1;return Math.floor(n)+(R()<n%1?1:0)};
 const aimed=new V();
 function mist(p,dir,num,speed,cone,size,base){
   for(let i=thinned(num);i>0;i--){
     // Most drops are tiny and slow down early. A few heavy ones go far.
     const heavy=R()**3,pace=speed*(.3+.95*R());
     aimed.set(R()-.5,R()-.42,R()-.5).multiplyScalar(2*cone).add(dir).multiplyScalar(pace);
     fling(p,aimed.x,aimed.y,aimed.z,size*(.3+1.5*heavy),.28+.62*R(),base)
   }
 }
 // One string of drops thrown by the same motion. It opens into an arc as it travels.
 function string(p,dir,speed,size,base){
   const n=device.handheld?6:11,swing=.05+.1*R(),a=R()-.5,b=R()-.5,c=R()-.5;
   for(let i=0;i<n;i++){
     const u=i/(n-1),pace=speed*(.34+.72*u);
     fling(p,(dir.x+a*swing*u)*pace+.16*(R()-.5),(dir.y+b*swing*u)*pace+.16*(R()-.5),(dir.z+c*swing*u)*pace+.16*(R()-.5),
       size*(1.25-.8*u)*(.6+.7*R()),.62+.5*R(),base)
   }
 }
 const sideways=new V();
 function strings(p,dir,num,speed,size,base){
   for(let i=thinned(num);i>0;i--){
     // Off to the sides and up, where the body does not hide them.
     sideways.set(R()-.5,.12+.5*R(),R()-.5).normalize();
     sideways.addScaledVector(dir,R()<.62?.75:-.5).normalize();
     string(p,sideways,speed*(.6+.7*R()),size,base)
   }
 }
 // Venom leaves a mouth as a jet, or bursts where it lands into a low crown.
 function spill(p,dir,num){
   const base=floor(p.x,p.z,p.y)+.01;ink=1;
   if(dir){
     last.copy(dir).normalize();mist(p,last,num,9,.42,.011,base);strings(p,last,num*.07,5.6,.012,base)
   }else{
     for(let i=thinned(num);i>0;i--){
       const a=R()*6.283,out=1.1+4.6*R(),heavy=R()**3;
       fling(p,Math.cos(a)*out,1.2+4.4*R()*(1-out*.1),Math.sin(a)*out,.0085*(.4+1.9*heavy),.34+.6*R(),base)
     }
     for(let i=thinned(num*.13);i>0;i--){
       const a=R()*6.283;sideways.set(Math.cos(a),.5+.9*R(),Math.sin(a)).normalize();
       string(p,sideways,3.4+4.2*R(),.0115,base)
     }
     for(let i=0;i<2;i++)plume(p,'fume',.55+.012*num)
   }
   ink=0
 }
 // A handful of solid drops land and stain the deck.
 function drip(p,dir,num,speed){
   for(let i=thinned(num);i>0&&particles.length<916;i--){
     const o=particle(p);
     o.v.copy(dir).multiplyScalar(speed*(.3+.8*R())).add(spread.set(R()-.5,R()-.3,R()-.5).multiplyScalar(speed*.7));
     o.life=o.max=.6+.7*R();o.size=.006+.009*R();o.i=0;o.stain=R()<.62
   }
 }
 // Shots go through meat: most of it exits behind the target, the rest crowns the
 // wound and comes back. Sixteen pellets share one breath of fine haze.
 const HAZE=device.handheld?1:2;let haze=HAZE;
 function bleed(p,dir,damage,critical=false){
   const k=Math.min(3.2,Math.sqrt(damage/14))*(critical?1.4:1),base=floor(p.x,p.z,p.y)+.01;
   mist(p,dir,12*k,9.5,.34,.0125,base);
   last.copy(dir).multiplyScalar(-.4);mist(p,last,13*k,6.1,1.05,.0125,base);
   strings(p,dir,1.05*k,7.2,.0165,base);
   drip(p,dir,1.5*k,5.4);
   if(haze>=1){haze--;const o=puff(p);o.v.copy(dir).multiplyScalar(1.6);o.max=.2+.12*R();o.size=.2+.07*k;o.k=1;o.opacity=.34}
 }
 // An opened body keeps pumping while it falls. Each beat is weaker than the last.
 const veins=[];
 function gush(at,dir,seconds){
   if(veins.length>3)veins.shift();
   veins.push({at,dir:dir.clone(),left:seconds,all:seconds,next:.05})
 }
 function pump(dt){
   for(let i=veins.length-1;i>=0;i--){
     const v=veins[i];v.left-=dt;v.next-=dt;
     if(v.left<=0){veins.splice(i,1);continue}
     if(v.next>0)continue;
     v.next=.11+.05*R();const k=v.left/v.all,base=floor(v.at.x,v.at.z,v.at.y)+.01;
     strings(v.at,v.dir,3.2*k+.6,5.2*(.45+.55*k),.0175,base);
     mist(v.at,v.dir,9*k,4.2,.8,.014,base);drip(v.at,v.dir,2*k,2.6)
   }
 }
 // Fine hot grains leave the bore ahead of the smoke.
 function muzzle(p,aim){
   for(let i=0;i<15&&particles.length<916;i++){
     const o=particle(p);
     o.v.copy(aim).multiplyScalar(9+17*R()).add(spread.set(R()-.5,R()-.5,R()-.5).multiplyScalar(7));
     o.life=o.max=.05+.13*R();o.size=.0026+.0026*R();o.i=1;o.color=R()<.75?orange:red
   }
 }
 // Hot spall and chips thrown back along the reflected ray.
 function glance(p,dir,normal=null,num=9){
   const back=dir.clone();
   if(normal)back.addScaledVector(normal,.35-2*dir.dot(normal)).normalize();else back.negate();
   burst(p,'fire',num,back);plume(p,'dust',.27,back)
 }
 // Slow coals outlive the flash, bounce and die on the deck.
 function coals(p,num,speed){
   num*=scene.userData.fxDensity??1;
   for(let i=0;i<num&&particles.length<916;i++){
     const o=particle(p);
     o.v.set(R()-.5,.15+R()*.75,R()-.5).normalize().multiplyScalar(speed*(.3+R()));
     o.life=o.max=.9+1.9*R();o.size=.008+.011*R();o.i=1;o.color=R()<.7?red:orange
   }
 }
 // A tracer hangs from the barrel for as long as it is seen. `ua` and `ub` say how far
 // along the shot each end sits: 0 follows the bore, 1 stays at the impact.
 const bore=new V(),shift=new V(),ends=[new V(),new V()];
 function link(a,b,size,life,tint,ua=1,ub=1){
   const o=particle(a);o.life=o.max=life;o.size=size;o.i=1;o.color=tint;o.len=1;
   o.tie=ua<1?{a:a.clone(),b:b.clone(),bore:muzzled.clone(),ua,ub}:null;stretch(o,a,b)
 }
 function stretch(o,a,b){
   o.p.lerpVectors(a,b,.5);o.v.subVectors(b,a);o.len=o.v.length()*.54;o.v.normalize()
 }
 const muzzled=new V();
 // A pellet draws one streak. The ray gun draws a thin core and a broken arc around it.
 function trace(a,b,plasma){
   muzzled.copy(a);
   if(!plasma){link(a,b,.0075,.045,orange,0);return}
   link(a,b,.011,.058,volt,0);
   const span=a.distanceTo(b),n=Math.min(9,3+Math.ceil(span*.55));
   last.copy(a);
   for(let i=1;i<=n;i++){
     knee.lerpVectors(a,b,i/n);
     if(i<n)knee.add(spread.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.06+.016*Math.min(span,14)));
     link(last,knee,.0065,.04+.045*R(),volt,(i-1)/n,i/n);last.copy(knee)
   }
 }
 // Short forks crawl over whatever the ray touches.
 function fork(p,num=4){
   for(let i=0;i<num;i++){
     last.copy(p);
     for(let j=0;j<2;j++){
       knee.copy(last).add(spread.set(R()-.5,R()-.5,R()-.5).multiplyScalar(.52-.17*j));
       link(last,knee,.005,.05+.07*R(),volt);last.copy(knee)
     }
   }
 }
 const splashGeo=new T.PlaneGeometry(1,1);
 const stain=m.soot;
 const DROPS=device.handheld?64:132,PITS=device.handheld?28:56;
 const poolsOfBlood=pool(splashGeo,m.blood,DROPS),charring=pool(splashGeo,stain,14),pits=pool(splashGeo,stain,PITS);
 function splat(p,scale=1,dir=null,scorch=false){
   const mesh=scorch?charring:poolsOfBlood,max=scorch?14:DROPS;
   const id=(mesh.userData.next||0)%max;
   mesh.userData.next=id+1;
   dummy.position.set(p.x,floor(p.x,p.z,p.y)+.017+R()*.004,p.z);
   dummy.scale.set(scale*(2.8+R()*1.63),scale*(dir?4.6+R()*1.62:3.32),1);
   dummy.rotation.set(-Math.PI/2,0,dir?Math.atan2(dir.x,dir.z):Math.PI*R());
   dummy.updateMatrix();mesh.setMatrixAt(id,dummy.matrix);
   mesh.count=Math.min(max,mesh.count+1);mesh.instanceMatrix.needsUpdate=true
 }
 // Marks on the surface behind the target. A decal that would hang over an edge shrinks.
 const plane=new V(),side=new V(),rim=new V();
 function mark(p,normal,size,pit=false){
   const mesh=pit?pits:poolsOfBlood,max=pit?PITS:DROPS;
   plane.copy(normal);
   if(Math.abs(plane.y)<.9)for(let i=0;i<4;i++){
     side.set(-plane.z,0,plane.x).normalize();
     if(i>1)side.cross(plane);
     rim.copy(p).addScaledVector(side,(i%2?1:-1)*size*.4).addScaledVector(plane,-.07);
     if(!solid(rim.x,rim.y,rim.z))size*=.55
   }
   const id=(mesh.userData.next||0)%max;mesh.userData.next=id+1;
   dummy.position.copy(p).addScaledVector(plane,.014+R()*.006);
   dummy.quaternion.setFromUnitVectors(axis,plane);dummy.rotateZ(R()*Math.PI*2);
   dummy.scale.set(size*(.8+.4*R()),size*(.8+.4*R()),1);
   dummy.updateMatrix();mesh.setMatrixAt(id,dummy.matrix);
   mesh.count=Math.min(max,mesh.count+1);mesh.instanceMatrix.needsUpdate=true
 }
 const fogGeo=new T.PlaneGeometry(1,1);
 const fogMat=new T.ShaderMaterial({
   transparent:true,depthWrite:false,uniforms:{field:{value:m.field},tm:{value:0}},
   vertexShader:`
    attribute vec4 detail;
    varying vec4 params;varying vec2 st;varying float fading;
    void main(){
      vec4 center=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
      float diameter=instanceMatrix[0].x;
      float a=detail.y+detail.x*.84;
      st=mat2(cos(a),-sin(a),sin(a),cos(a))*(uv-.5);
      params=detail;
      fading=smoothstep(.12,.65,-center.z)*clamp(1.-detail.x,0.,1.);
      center.xy+=position.xy*diameter*vec2(1.,detail.z>8.5?.36:1.);
      gl_Position=projectionMatrix*center;
    }`,
   fragmentShader:`
   uniform sampler2D field;uniform float tm;varying vec4 params;varying vec2 st;varying float fading;
   void main(){
    float r=length(st);if(r>.5)discard;
    float age=params.x,typ=params.z;
    vec2 co=st*.74+params.y+vec2(age*.13,age*.285);
    vec3 w=texture2D(field,co*.61).rgb;
    float noise=texture2D(field,co*1.16+(w.gb-.5)*.61).r*.62+w.b*.38;
    float density=smoothstep(.22,.59,noise+.235-r*.94);
    float alpha=density*(1.-smoothstep(.18,.5,r))*fading*params.w;
    float spark=max(0.,1.-age*4.);
    vec3 base=mix(vec3(.016,.018,.025),vec3(.41,.44,.47),smoothstep(.29,.87,noise));
    if(typ<.5)base=base*vec3(.34,.32,.3)+vec3(.93,.23,.015)*spark;
    else if(typ<1.5)base=vec3(.36,.011,.007)*noise;
    else if(typ<2.5)base=base*.5+vec3(1.55,1.95,2.5)*spark;
    else if(typ<3.5){
      float heat=smoothstep(.28,.64,noise+.25-r*.65-age*.83);
      base=base*.28+vec3(9.7,2.1,.045)*heat*heat+vec3(2.,3.,1.)*pow(heat,8.);
    }else if(typ<4.5)base*=.45;
    else if(typ<5.5){
      // Flash: a soft white-hot core with no smoke in it.
      float core=exp(-17.*r*r)*(1.-smoothstep(.3,.5,r));
      base=vec3(15.,6.2,1.7)*core;alpha=core*fading;
    }else if(typ<6.5){
      // Oil smoke. The fire below lights it for the first moments only.
      float ember=max(0.,1.-age*3.6);
      base=base*vec3(.33,.275,.235)+vec3(1.9,.36,.03)*ember*ember*smoothstep(.4,.7,noise);
    }else if(typ<7.5)base=base*vec3(.46,.4,.34);
    else if(typ>9.5){
      // Venom vapour: thin, low and a little sick.
      base=mix(vec3(.022,.021,.008),vec3(.080,.074,.028),smoothstep(.3,.8,noise));
      alpha=smoothstep(.24,.78,noise+.2-r*.95)*(1.-smoothstep(.12,.5,r))*sin(3.1416*min(1.,age))*params.w;
      alpha*=smoothstep(.12,.65,fading*4.);
    }else if(typ>8.5){
      // Ground mist. It swells and thins with no hard side, and the heat below tints it.
      base=mix(vec3(.10,.056,.047),vec3(.36,.19,.15),smoothstep(.3,.8,noise));
      alpha=smoothstep(.2,.75,noise+.2-r*.9)*(1.-smoothstep(.12,.5,r))*sin(3.1416*min(1.,age))*params.w;
      alpha*=smoothstep(.12,.65,fading*4.);
    }else{
      // Loose flame on burning ground and behind hot shards.
      float heat=smoothstep(.3,.66,noise+.3-r*.8-age*.62);
      base=base*.06+vec3(5.6,1.15,.05)*heat*heat+vec3(3.,1.9,.5)*pow(heat,7.);
      alpha*=.35+.65*heat;
    }
    gl_FragColor=vec4(base,clamp(alpha,0.,.99));
   }`});
 const PUFFS=212,cloud=pool(fogGeo,fogMat,PUFFS),attrs=new T.InstancedBufferAttribute(new Float32Array(PUFFS*4),4);
 fogGeo.setAttribute('detail',attrs);cloud.renderOrder=5;
 const illumination=new T.PointLight(0xff5e18,0,15,1.76),projectile=new T.PointLight(0xff4313,0,7,1.8);
 illumination.castShadow=projectile.castShadow=false;scene.add(illumination,projectile);scene.userData.blast=illumination;
 let hot=0;
 function puff(p){
   const o=smoke.length>=PUFFS-2?smoke.shift():freeSmoke.pop()||{p:new V(),v:new V()};
   o.p.copy(p);o.age=0;o.start=5*R();o.heavy=false;smoke.push(o);return o
 }
 function plume(p,kind,size=1,dir){
   let k={gun:0,gore:1,ion:2,blast:3,impact:4,dust:7,flame:8,mist:9,fume:10}[kind],big=k===3;
   if(k>8){
     const o=puff(p);o.v.set(R()-.5,k>9?.45+.5*R():.1*R(),R()-.5).multiplyScalar(.7);
     o.max=.8+.6*R();o.size=size*(.8+.5*R());o.k=k;o.opacity=.6;return
   }
   if(k>6){
     const o=puff(p);
     o.v.set(R()-.5,k===8?1.1+R():R()*.7,R()-.5);if(dir)o.v.addScaledVector(dir,.6+1.9*R());
     o.max=k===8?.42+.4*R():.5+.5*R();o.size=size*(.75+.6*R());o.k=k;o.opacity=k===8?.92:.62;return
   }
   let n=big?25:k===0?5:k===1?3:2;
   for(let i=0;i<n;i++){
    const o=smoke.length>=PUFFS-2?smoke.shift():freeSmoke.pop()||{p:new V(),v:new V()};
    o.p.copy(p);o.v.set(R()-.5,R()*.8+.26,R()-.5).multiplyScalar(big?5:1.63);
    if(dir)o.v.addScaledVector(dir,1+4*R());
    o.heavy=false;o.age=0;o.max=(big?1.44:k===2?.235:k===1?.43:.78)*(.61+R()*.7);
    o.start=5*R();o.size=size*(.68+R()*.64);o.k=k;o.opacity=big?1.15:k===1?.82:k===4?.51:k===0?.27:.46;
    smoke.push(o);
   }
 }
 // Fuel keeps burning where a vessel stood.
 const fires=[];
 function burn(p,seconds,reach){
   if(fires.length>5)fires.shift();
   fires.push({p:p.clone(),left:seconds,all:seconds,reach,next:0})
 }
 function smoulder(dt){
   for(let i=fires.length-1;i>=0;i--){
     const f=fires[i];f.left-=dt;f.next-=dt*(scene.userData.fxDensity??1);
     if(f.left<=0){fires.splice(i,1);continue}
     if(f.next>0||smoke.length>PUFFS-40)continue;
     f.next=.055;const k=f.left/f.all,a=R()*6.283,d=f.reach*Math.sqrt(R())*(.4+.6*k);
     const o=puff(f.p);o.p.x+=Math.cos(a)*d;o.p.z+=Math.sin(a)*d;o.p.y+=.1;
     o.v.set(R()-.5,1+1.3*R(),R()-.5);o.max=.4+.45*R();o.size=(.5+.55*R())*(.45+.55*k);o.k=8;o.opacity=.95;
     if(R()<.16){const c=puff(f.p);c.p.y+=.7;c.v.set(R()-.5,1.7,R()-.5);c.max=1.6+R();c.size=.9+.5*R();c.k=6;c.opacity=.6*k}
   }
 }
 // Flash, fireball, oil smoke, a skirt of dust along the deck, coals and burning shards.
 function explode(p,glareSize=1){
   const thin=scene.userData.fxDensity??1,h=floor(p.x,p.z,p.y);
   illumination.position.copy(p);hot=.62*Math.sqrt(glareSize);
   let o=puff(p);o.v.set(0,0,0);o.p.y+=.35;o.max=.085;o.size=5.4*glareSize;o.k=5;o.opacity=1;
   burst(p,'fire',128);coals(p,58,9.5);plume(p,'blast',3.88*Math.sqrt(glareSize));splat(p,1.65,null,true);
   vec.copy(p);vec.y=h+.05;burn(vec,3.6,.95);
   for(let i=0,n=Math.ceil(11*thin);i<n;i++){
     o=puff(p);o.p.add(spread.set(R()-.5,R()*.9,R()-.5));
     o.v.set(R()-.5,1.1+1.5*R(),R()-.5).multiplyScalar(1.7);
     o.max=2.8+2.6*R();o.size=1.9+1.5*R();o.k=6;o.opacity=.95
   }
   for(let i=0,n=Math.ceil(15*thin);i<n;i++){
     const a=(i+R())/n*Math.PI*2;
     o=puff(p);o.p.y=h+.24;o.p.x+=Math.cos(a)*.6;o.p.z+=Math.sin(a)*.6;
     o.v.set(Math.cos(a),.05+.1*R(),Math.sin(a)).multiplyScalar(6.4+4.6*R());
     o.max=.95+.7*R();o.size=1+.8*R();o.k=7;o.opacity=.66
   }
   for(let i=0,n=Math.ceil(8*thin);i<n;i++){
     const s=particle(p);
     s.v.set(R()-.5,.3+.62*R(),R()-.5).normalize().multiplyScalar(9+7*R());
     s.life=s.max=.8+.5*R();s.size=.017;s.i=1;s.color=orange;s.trail=.001
   }
 }
 // One curtain of flame rolls out from a slam. Each column is stopped by the first
 // thing in its way, so there is no fire in the shadow of cover, where nothing burns.
 const COLUMNS=224,rows=[[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]];
 const curtain=new T.BufferGeometry(),rays=[],places=[],faces=[];
 for(let i=0;i<=COLUMNS;i++)for(const row of rows){
   const a=i/COLUMNS*Math.PI*2;rays.push(Math.cos(a),0,Math.sin(a));places.push(...row)
 }
 for(let i=0;i<COLUMNS;i++)for(let k=0;k<3;k++){
   const a=i*6+k*2,b=a+6;faces.push(a,b,a+1,a+1,b,b+1)
 }
 const reach=new T.BufferAttribute(new Float32Array((COLUMNS+1)*6).fill(99),1).setUsage(T.DynamicDrawUsage);
 curtain.setAttribute('position',new T.Float32BufferAttribute(rays,3));
 curtain.setAttribute('place',new T.Float32BufferAttribute(places,2));
 curtain.setAttribute('reach',reach);curtain.setIndex(faces);
 const blaze=new T.Mesh(curtain,new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,premultipliedAlpha:true,
   uniforms:{vol:{value:m.volume},time:{value:0},radius:{value:.4},fade:{value:1}},
   vertexShader:`
     attribute vec2 place;attribute float reach;
     uniform float radius,time;
     varying vec3 at;varying vec3 code;
     void main(){
       // Sheets: tall front, lower second row, and the scorched floor that trails it.
       float up=place.x,sheet=place.y;
       float r=sheet<.5?radius+.42*up:sheet<1.5?radius-.62-.1*up:radius+.2-3.9*up;
       float y=sheet<.5?1.72*up:sheet<1.5?1.05*up:.03;
       vec3 p=vec3(position.x*max(.02,r),y,position.z*max(.02,r));
       vec4 w=modelMatrix*vec4(p,1.);
       at=w.xyz;code=vec3(up,sheet,1.-smoothstep(-.1,.3,radius-reach));
       gl_Position=projectionMatrix*viewMatrix*w;
     }`,
   fragmentShader:`
     uniform highp sampler3D vol;uniform float time,fade;
     varying vec3 at;varying vec3 code;
     void main(){
       float up=code.x,open=code.z*fade;
       if(open<.01)discard;
       if(code.y>1.5){
         float d=up*3.9;
         float n=texture(vol,vec3(at.xz*.31,time*.11)).r*.6+texture(vol,vec3(at.xz*.93,time*.23)).r*.4;
         float coal=smoothstep(.43,.7,n+.16-d*.06)*exp(-d*.92)*smoothstep(0.,.22,d);
         float char_=smoothstep(.0,.3,d)*(1.-smoothstep(1.7,3.9,d))*smoothstep(.3,.6,n+.12);
         gl_FragColor=vec4(vec3(3.4,.46,.03)*coal*open,char_*.62*open);return;
       }
       float n=texture(vol,vec3(at.xz*.27,at.y*.3-time*.62)).r;
       float f=texture(vol,vec3(at.xz*.79+n*.35,at.y*.72-time*1.35)).r;
       float body=n*.95+f*.72;
       float heat=smoothstep(.13,.56,body-.34-up*(code.y<.5?.78:.66));
       heat*=smoothstep(0.,.05,up)*.35+.65;
       float soot=smoothstep(.0,.3,body-.36-up*.52)*(1.-heat);
       vec3 c=mix(vec3(1.15,.055,.006),vec3(5.2,1.18,.06),heat)*heat;
       c+=vec3(6.2,3.7,1.15)*pow(heat,5.)*(1.-.72*up);
       gl_FragColor=vec4(c*open,(heat*.72+soot*.42)*open);
     }`
 }));
 blaze.name='Warden / fire wave';blaze.frustumCulled=false;blaze.renderOrder=7;blaze.visible=false;scene.add(blaze);
 const stopped=new Uint8Array(COLUMNS+1);let marched=0,front=0;
 const wave={
   start(p){
     blaze.position.copy(p);blaze.position.y-=.1;blaze.visible=true;
     stopped.fill(0);reach.array.fill(99);reach.needsUpdate=true;marched=0;wave.reach(.4)
   },
   reach(radius,lock=null){
     const u=blaze.material.uniforms,p=blaze.position;
     front=u.radius.value=radius;u.fade.value=Math.max(0,Math.min(1,(29-radius)/6));
     // March only the new ring, in short steps, at the height of the damage test.
     while(marched<radius){
       marched=Math.min(radius,marched+.17);
       for(let i=0;i<=COLUMNS;i++){
         if(stopped[i])continue;
         const x=p.x+rays[i*18]*marched,z=p.z+rays[i*18+2]*marched;
         if(!solid(x,p.y+.34,z,lock)&&Math.abs(floor(x,z,p.y+.3)-p.y)<.72)continue;
         stopped[i]=1;reach.array.fill(marched,i*6,i*6+6);reach.needsUpdate=true;
         if(i%7===0){
           vec.set(x-rays[i*18]*.3,p.y+.3,z-rays[i*18+2]*.3);
           plume(vec,'flame',.95);burst(vec,'fire',3)
         }
       }
     }
   },
   stop(){blaze.visible=false},
   // Distance along a bearing where cover ended the fire.
   limit(angle){return reach.array[(Math.round(angle/Math.PI/2*COLUMNS)+COLUMNS)%COLUMNS*6]},
   burning(p){return front<=wave.limit(Math.atan2(p.z-blaze.position.z,p.x-blaze.position.x))+.3}
 };
 function update(dt,t,bolts){
   g.setDrawRange(0,Math.floor(n*(scene.userData.fxDensity??1)*.56));
   ash.material.uniforms.time.value=fogMat.uniforms.tm.value=t;ash.material.uniforms.scale.value=innerHeight*.018;
   hot=Math.max(0,hot-dt);
   illumination.color.setHex(0xff5e18);illumination.intensity=1500*Math.min(1,(hot/.55)**2);
   if(blaze.visible){
     blaze.material.uniforms.time.value=t;
     // Light the player from the nearest part of the front that is still burning.
     const eye=scene.userData.flash?.position,p=blaze.position;
     if(eye){
       const x=eye.x-p.x,z=eye.z-p.z,d=Math.hypot(x,z)||1;
       const k=(Math.round(Math.atan2(z,x)/Math.PI/2*COLUMNS)+COLUMNS)%COLUMNS;
       const glow=(stopped[k]?.25:1)*150*blaze.material.uniforms.fade.value;
       if(illumination.intensity<glow){
         const r=Math.min(front,reach.array[k*6]-.4);
         illumination.position.set(p.x+x/d*r,p.y+.9,p.z+z/d*r);illumination.intensity=glow*(.86+.14*Math.sin(t*37))
       }
     }
   }
   volley(t,bolts);streak();ingress(dt);supply.sync();smoulder(dt);
   spray.material.uniforms.time.value=moment=t;pump(dt);haze=Math.min(HAZE,haze+dt*HAZE*9);
   if(wet){from.needsUpdate=go.needsUpdate=fate.needsUpdate=true;wet=0}
   cloud.count=0;
   for(let i=smoke.length-1;i>=0;i--){
      const c=smoke[i];c.age+=dt;
    if(c.age>c.max){freeSmoke.push(c);for(let j=i;j<smoke.length-1;j++)smoke[j]=smoke[j+1];smoke.pop();continue}
      const u=c.age/c.max;
      c.v.multiplyScalar(Math.exp(-1.55*dt));c.v.y+=dt*(c.heavy?-7.5:.79);
      c.p.addScaledVector(c.v,dt);
      dummy.quaternion.identity();dummy.scale.setScalar(c.size*(.43+1.39*Math.sqrt(u)));dummy.position.copy(c.p);dummy.updateMatrix();
      attrs.setXYZW(cloud.count,u,c.start,c.k,c.opacity);cloud.setMatrixAt(cloud.count++,dummy.matrix)
   }
   cloud.instanceMatrix.needsUpdate=attrs.needsUpdate=true;
   for(let q of pools)q.count=0;
   for(let i=particles.length-1;i>=0;i--){
     let o=particles[i],mesh=pools[o.i];o.life-=dt;
    if(o.life<=0||o.p.y<-.3){particles[i]=particles[particles.length-1];particles.pop();freeParticles.push(o);continue}
     if(o.tie){
       const tie=o.tie;shift.subVectors(bore,tie.bore);
       stretch(o,ends[0].copy(tie.a).addScaledVector(shift,1-tie.ua),ends[1].copy(tie.b).addScaledVector(shift,1-tie.ub))
     }
     if(!o.len&&o.float){o.p.addScaledVector(o.v,dt)}else if(!o.len&&o.bounces<3){
       o.v.y-=21.2*dt;o.p.addScaledVector(o.v,dt);
       let h=floor(o.p.x,o.p.z,o.p.y);
       if(o.p.y<=h+o.size*.8&&o.v.y<=0){
         o.p.y=h+o.size*.8;o.v.y*=-.31;
         o.v.x*=.58;o.v.z*=.58;o.bounces++;
         if(o.big&&o.bounces===1)splat(o.p,.11+R()*.14);
         if(o.stain){o.stain=false;splat(o.p,.022+R()*.05)}
         if(!o.i&&!o.big)o.life=Math.min(o.life,.072)
       }
     }
     if(o.trail){
       o.trail+=dt;
       if(o.trail>.034&&smoke.length<PUFFS-26){
         o.trail=.001;const c=puff(o.p);
         c.v.set(R()-.5,.4,R()-.5).multiplyScalar(.5);c.max=.34+.5*R();c.size=.3+.24*R();c.k=o.life>o.max*.55?8:6;c.opacity=.72
       }
     }
     let w=o.size*Math.min(1,o.life*18),spd=o.v.length();
     dummy.position.copy(o.p);dummy.scale.set(w,w*(o.big?.71:1),o.len||(o.i?Math.min(.246,.014+spd*.013):w*(o.big?1.19:1+spd*.24)));
     dummy.quaternion.setFromUnitVectors(axis,vec.copy(o.v).normalize());
     if(o.big)dummy.rotateX(o.bounces?1.41:o.life*10.7);
     dummy.updateMatrix();
     if(o.i)mesh.setColorAt(mesh.count,color.copy(o.color).multiplyScalar(.18+.82*o.life/o.max));
     mesh.setMatrixAt(mesh.count++,dummy.matrix)
   }
   for(let mesh of pools){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
 }
 // A bolt is one instanced draw: sheared smoke slices, cooling sparks and
 // a volume-integrated incandescent head. Local +Z follows the trajectory.
 // Model Z scale carries the travelled distance and caps the initial tail.
 const clock=ash.material.uniforms.time,rate={value:1};
 const shotGeo=new T.InstancedBufferGeometry();
 shotGeo.setIndex(splashGeo.index);
 shotGeo.setAttribute('position',splashGeo.attributes.position);
 shotGeo.setAttribute('uv',splashGeo.attributes.uv);
 shotGeo.setAttribute('lane',new T.InstancedBufferAttribute(Float32Array.from({length:31},(_,i)=>i),1));
 shotGeo.instanceCount=31;
 const shotVertex=`
  uniform float time,rate,size;
  attribute float lane;
  varying vec2 st;varying vec3 code;
  float rand(float p){return fract(sin(p*17.731)*4751.729);}
  void main(){
   st=2.*uv-1.;
   float travel=max(.001,length(modelMatrix[2].xyz));
   vec3 dir=modelMatrix[2].xyz/travel;
   vec3 centre=modelMatrix[3].xyz;
   float seed=lane+dot(centre-dir*travel,vec3(.37,.81,1.19));
   vec3 p=centre;
   float radius=.65*size;
   bool fleck=lane>=11.&&lane<30.;
   float layer=0.,phase=0.,alpha=1.;
   if(lane<30.){
     // Keep the thermal tail pinned to distance travelled, including slow-motion.
     float age;
     if(fleck)age=fract(rand(seed)*.769+travel*(.24+.19*rand(seed-.63)));
     else age=(10.-lane+fract(travel*4.6))/11.;
     float back=age*(fleck?3.34:2.48)*size;
     if(back>travel||rand(lane+8.)>rate){
       gl_Position=vec4(0.,0.,-3.,1.);return;
     }
     vec3 drift=modelMatrix[0].xyz*(rand(seed+.23)-.5)+modelMatrix[1].xyz*(rand(seed+.72)-.5);
     p-=dir*back;
     if(fleck){
       p+=drift*(.12+age*.99)*size;
       p.y+=.17*age-.63*age*age;layer=1.;
     }else{
       p+=vec3(.055*sin(3.6*back-time*3.),age*.28,.068*cos(3.2*back+time*2.));
       radius=size*(.21+.41*age);layer=2.;
     }
     alpha=1.-smoothstep(.55,1.,age);
     phase=age;
   }
   vec4 view=viewMatrix*vec4(p,1.);
   alpha*=smoothstep(.16,.88,-view.z);
   if(fleck){
     vec2 forward=(mat3(viewMatrix)*dir).xy;
     float stretch=length(forward);
     forward=(stretch<.001)?vec2(0.,1.):forward/stretch;
     float hw=max(.006,-view.z*.00082);
     view.xy+=forward*st.y*(hw+.047*stretch)+vec2(-forward.y,forward.x)*st.x*hw;
   }else{
     view.xy+=st*radius;
   }
   code=vec3(layer,phase,alpha);
   gl_Position=projectionMatrix*view;
  }`;
 const shotFragment=`
  uniform highp sampler3D vol;uniform float time;
  uniform vec3 fire,light;
  varying vec2 st;varying vec3 code;
  void main(){
   float r=length(st);
   if(r>1.)discard;
   if(code.x>.5){
     float f=code.y;
     if(code.x<1.5){
       gl_FragColor=vec4(mix(light,fire,f)*(3.1-2.2*f),code.z*(1.-smoothstep(.18,1.,r)));return;
     }
     vec3 uvw=vec3(st*.39+vec2(0.,f-time*.16),.93*f-.19*time);
     float plume=texture(vol,uvw).r;
     plume=.69*plume+.31*texture(vol,uvw*2.82+plume*.34).r;
     float mass=smoothstep(.18,.72,plume+.27-.64*r);
     vec3 smoke=mix(vec3(.012,.009,.016),vec3(.092,.082,.081),plume);
     float heat=smoothstep(.32,.79,plume+.24-.31*r-f*.67);
     smoke+=fire*heat*heat*(1.-f)*2.3;
     gl_FragColor=vec4(smoke,mass*code.z*(1.-smoothstep(.36,.986,r))*(.68-.32*f));return;
   }
   // Refract successive layers by the density gradient before compositing.
   // The envelope fades to transparent before the edge of the billboard.
   vec2 p=st*2.52;
   vec3 drift=vec3(.127,-.31,-.51)*time;
   vec3 q=vec3(p*.26,0.)+drift;
   float n=texture(vol,q).r;
   vec2 curl=vec2(texture(vol,q+vec3(.044,0.,0.)).r,texture(vol,q+vec3(0.,.044,0.)).r)-n;
   p+=curl*1.38;
   float d=length(p);
   float pass=1.,fireball=0.,vein=0.;
   if(d<1.47){
     for(int i=0;i<6;i++){
       float z=.925-.355*float(i);
       vec3 layer=vec3(p,z);
       float a=texture(vol,layer*.51+drift+vec3(curl*.49,0.)).r;
       float b=texture(vol,layer*1.47-drift*.83+a*.32).r;
       float noise=a*.71+b*.29;
       float shell=length(layer)+.92*(noise-.48);
       float uptake=1.-smoothstep(.41,1.17,shell);
       fireball+=pass*uptake*(.91+.67*(1.-noise));
       vein+=pass*max(0.,1.-abs(noise-.459)*28.)*(1.-smoothstep(.77,1.24,shell));
       pass*=1.-.72*uptake;
     }
   }
   float halo=exp(-1.98*d*d);
   float lightning=exp(-36.*abs(d-.897+.38*(n-.47)));
   float film=exp(-27.*abs(st.y))*(1.-smoothstep(.01,.93,abs(st.x)));
   vec3 col=fire*(1.21+2.84*fireball+1.29*lightning);
   col+=light*(.61*vein+2.45*halo+film*.16);
   col+=vec3(8.,6.7,5.4)*halo*halo;
   float opacity=clamp(1.-pass+1.07*halo+.5*lightning+.16*film,0.,1.);
   gl_FragColor=vec4(col,code.z*opacity*(1.-smoothstep(.82,1.,r)));
  }`;
 function boltFinish(size,fire,light){
   return new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{
     vol:{value:m.volume},time:clock,rate,size:{value:size},fire:{value:new T.Color(...fire)},light:{value:new T.Color(...light)}
   },vertexShader:shotVertex,fragmentShader:shotFragment})
 }
 const sear=boltFinish(1,[1.95,.046,.013],[3.33,.71,.023]);
 const ichor=boltFinish(.96,[1.12,.011,.024],[2.7,.2,.075]);
 // Two crossed ribbons keep the cut readable head-on and edge-on. The
 // bright ridge and the collision sweep use the same bowed centerline.
 const gold=boltFinish(1,[2.24,1.05,.012],[3.7,3.14,.15]);
 const ribbon=new T.BufferGeometry(),points=[],coords=[],indices=[];
 for(let sheet=0;sheet<2;sheet++){
   for(let j=0;j<=sections;j++){
     const u=2*j/sections-1,k=points.length/3;
     for(const side of [-1,1]){
       points.push(u,side*(sheet?.045:.25),bow(u)+(sheet?side*.52-.43:0));
       coords.push(u,side+sheet*4)
     }
     if(j)indices.push(k-2,k-1,k,k,k-1,k+1)
   }
 }
 ribbon.setAttribute('position',new T.Float32BufferAttribute(points,3));
 ribbon.setAttribute('uv',new T.Float32BufferAttribute(coords,2));ribbon.setIndex(indices);
 const edge=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
   blending:T.AdditiveBlending,uniforms:gold.uniforms,
   vertexShader:`varying vec2 st;
     void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 st;
     uniform vec3 fire,light;uniform float time;
     void main(){
       float u=st.x,v=st.y,tip=1.-smoothstep(.8,1.,abs(u));
       float torn=sin(53.*u+time*22.)*.15+cos(89.*u-time*33.)*.09;
       float trailing=step(2.,v);
       float d=mix(abs(v),abs(v-4.8)*.68,trailing);
       float heat=exp(-d*11.),halo=exp(-d*3.4)*(1.-smoothstep(.56+torn,1.2,d));
       vec3 color=fire*halo+light*heat+vec3(8.,6.7,5.4)*heat*heat;
       gl_FragColor=vec4(color,tip*mix(1.,.49,trailing));
     }`
 });
 function arc(p,forward,spec){
   const mesh=new T.Mesh(ribbon,edge);
   const long=new V(spec.axis[0]*forward.z,spec.axis[1],-spec.axis[0]*forward.x).normalize();
   mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(long,new V().crossVectors(forward,long),forward));
   mesh.name='Reaper / claw wave';mesh.position.copy(p);
   mesh.scale.x=width(spec,0);mesh.renderOrder=8;
   scene.add(mesh);return mesh
 }
 function orb(p,kind='seer'){
   const mat=kind==='reaper'?gold:kind==='weaver'?ichor:sear;
   const mesh=new T.Mesh(shotGeo,mat);
   mesh.name='Projectile / '+kind;mesh.position.copy(p);mesh.userData.start=p.clone();
   mesh.scale.z=.001;mesh.frustumCulled=false;mesh.renderOrder=8;
   scene.add(mesh);return mesh
 }
 // An iron shell with bands still red from the bore. Fire and oil smoke peel off behind it.
 const slug=new T.LatheGeometry([[0,-.44],[.15,-.44],[.17,-.40],[.17,-.30],[.205,-.28],[.205,-.21],[.17,-.19],[.178,.02],[.205,.04],[.205,.10],[.176,.12],[.158,.25],[.112,.37],[.05,.45],[0,.47]].map(p=>new T.Vector2(...p)),device.lean?12:20).rotateX(Math.PI/2);
 const casing=new T.MeshStandardMaterial({color:0x2c2622,metalness:.72,roughness:.52,map:m.rust.map});
 casing.onBeforeCompile=shader=>{
   shader.uniforms.time=clock;
   shader.vertexShader='varying vec3 hull;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhull=position;');
   shader.fragmentShader='varying vec3 hull;uniform float time;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     float bands=smoothstep(.186,.203,length(hull.xy)),base=smoothstep(-.33,-.45,hull.z);
     float scale=sin(hull.x*61.+hull.z*23.)*sin(hull.y*57.-hull.z*31.)*sin((hull.x+hull.y)*37.),nose=smoothstep(.10,.47,hull.z+.05*scale);
     float beat=.8+.2*sin(time*41.+hull.z*9.);
     totalEmissiveRadiance+=(vec3(2.6,.31,.03)*bands+vec3(9.,2.4,.32)*base+mix(vec3(.55,.03,.004),vec3(5.2,1.05,.12),nose*nose)*nose*(.72+.5*scale))*beat;`)
 };
 function shell(p,dir){
   const mesh=new T.Mesh(slug,casing);mesh.name='Projectile / shell';mesh.position.copy(p);
   mesh.userData.heat={fire:new T.Color(1.9,.42,.06),size:1.9};mesh.userData.left=0;
   mesh.quaternion.setFromUnitVectors(axis,vec.copy(dir).normalize());scene.add(mesh);return mesh
 }
 function wake(b){
   const {position:p,userData:u}=b.mesh,step=.34/Math.max(.3,scene.userData.fxDensity??1);
   b.mesh.rotateZ(.09);
   const last=u.last||(u.last=p.clone());vec.subVectors(p,last);
   const far=vec.length();if(far<1e-4)return;vec.divideScalar(far);
   for(u.left+=far;u.left>step;u.left-=step){
     spread.copy(p).addScaledVector(vec,-.42-u.left);
     const c=puff(spread);c.v.copy(vec).multiplyScalar(3.5);c.v.x+=R()-.5;c.v.y+=R()-.3;c.v.z+=R()-.5;
     u.beat=!u.beat;c.k=u.beat?8:6;c.max=u.beat?.24+.2*R():.75+.5*R();c.size=u.beat?.62+.3*R():.55+.3*R();c.opacity=u.beat?.95:.5;
     if(R()<.35)coals(spread,1,2)
   }
   last.copy(p)
 }
 // Venom in flight: a clot of bile dragging a beaded string behind it. Thin parts let light through.
 const bead=new T.BufferGeometry();
 {
   const rings=52,around=20,at=[],index=[];
   for(let i=0;i<=rings;i++)for(let j=0;j<=around;j++)at.push(j/around*Math.PI*2,(i/rings)**1.25,0);
   for(let i=0;i<rings;i++)for(let j=0;j<around;j++){const a=i*(around+1)+j,b=a+around+1;index.push(a,b,a+1,a+1,b,b+1)}
   bead.setAttribute('position',new T.Float32BufferAttribute(at,3));bead.setIndex(index)
 }
 const slick=new T.ShaderMaterial({
   side:T.DoubleSide,uniforms:{time:clock,field:{value:m.field}},
   vertexShader:`
    uniform float time;varying vec3 at,out_,body;varying float thin;
    vec3 skin(float a,float u,float s,float pull){
      float z=1.-u*pull,t=time*9.+s*40.,back=max(0.,-z);
      float head=z>0.?pow(max(0.,1.-z*z),.62):exp(-1.7*back*back-.2*back);
      // Clots hang on the string and slide back along it.
      float knots=pow(.5+.5*sin(back*2.9-time*7.+s*9.),4.)*.30+pow(.5+.5*sin(back*5.3-time*4.+s*3.),6.)*.16;
      float r=max(head*(.88+.21*sin(2.*a+z*2.3+t*.7)+.11*sin(3.*a-z*3.7-t*.5)+.05*sin(5.*a+z*6.1+t*.9)),(.055+knots)*(1.-u)*smoothstep(-.1,.7,back));
      vec2 sway=vec2(sin(back*1.5-t*.45),cos(back*1.2-t*.37+s*6.))*.17*back/(1.+.3*back);
      return vec3(cos(a)*r+sway.x,sin(a)*r+sway.y,z);
    }
    void main(){
      float s=fract(length(modelMatrix[0].xyz)*97.),pull=2.+4.6*min(1.,length(modelMatrix[2].xyz)/max(length(modelMatrix[0].xyz),.001)-1.);
      float a=position.x,u=position.y;
      vec3 p=skin(a,u,s,pull),q=skin(a+.09,u,s,pull)-p,r=skin(a,u+.012,s,pull)-p;
      p.z/=max(1.,length(modelMatrix[2].xyz)/max(length(modelMatrix[0].xyz),.001));
      vec3 n=u<.004?vec3(0.,0.,1.):normalize(cross(r,q)+vec3(0.,0.,1e-6));
      vec4 w=modelMatrix*vec4(p,1.);at=w.xyz;body=vec3(p.xy,1.-u*pull);
      thin=smoothstep(.2,1.6,-body.z);
      out_=normalize(mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz))*n);
      gl_Position=projectionMatrix*viewMatrix*w;
    }`,
   fragmentShader:`
    uniform float time;uniform sampler2D field;varying vec3 at,out_,body;varying float thin;
    void main(){
      vec3 n=normalize(out_),v=normalize(cameraPosition-at);if(dot(n,v)<0.)n=-n;vec3 l=reflect(-v,n);
      float facing=max(dot(n,v),0.),rim=pow(1.-facing,2.);
      float clot=texture2D(field,vec2(body.x+body.z*.55,body.y-body.z*.35)*.15+vec2(0.,time*.03),2.5).r;
      float fine=texture2D(field,vec2(body.x-body.z*.4,body.y+body.z*.6)*.42-vec2(time*.05,0.),1.5).g;
      // Dark clotted core, a sick yellow where the wall is thin, a little blood through it.
      float lit=clamp(rim*.75+thin*.5+.42*smoothstep(.42,.66,fine)*facing,0.,1.);
      vec3 c=mix(vec3(.030,.028,.004),vec3(.52,.40,.030),lit);
      c=mix(c,vec3(.062,.008,.003),smoothstep(.50,.62,clot)*.6);
      c+=vec3(1.0,.70,.38)*pow(max(dot(l,normalize(vec3(.42,.80,-.43))),0.),44.)*.8;
      c+=vec3(.50,.55,.60)*pow(max(dot(l,normalize(vec3(-.55,.74,.38))),0.),90.);
      c+=vec3(.55,.12,.02)*pow(max(dot(l,normalize(vec3(.05,.12,-1.))),0.),14.)*.6;
      gl_FragColor=vec4(c,1.);
    }`
 });
 const BILE={fire:new T.Color(.62,.47,.04),size:.62};
 function glob(p,size=1){
   const mesh=new T.Mesh(bead,slick);mesh.name='Projectile / venom';mesh.position.copy(p);
   mesh.scale.setScalar(.17*size*(.93+.14*R()));mesh.userData.heat=BILE;mesh.frustumCulled=false;mesh.userData.left=0;
   scene.add(mesh);return mesh
 }
 // Drops shake loose along the arc and fall behind it.
 function drool(b){
   const {position:p,userData:u}=b.mesh,step=.17/Math.max(.3,scene.userData.fxDensity??1);
   if(b.v.lengthSq())b.mesh.quaternion.setFromUnitVectors(axis,vec.copy(b.v).normalize());
   const last=u.last||(u.last=p.clone());vec.subVectors(p,last);
   const far=vec.length();if(far<1e-4)return;vec.divideScalar(far);
   const base=floor(p.x,p.z,p.y)+.01,wide=b.mesh.scale.x;ink=1;
   // The string pays out as the clot leaves the mouth.
   b.mesh.scale.z=wide*(1+Math.min(1,p.distanceTo(u.start||(u.start=p.clone()))/2.2));
   for(u.left+=far;u.left>step;u.left-=step){
     spread.copy(p).addScaledVector(vec,-wide*1.4-u.left);
     const pace=.42+.3*R();
     fling(spread,b.v.x*pace+(R()-.5)*1.5,b.v.y*pace+(R()-.5)*1.5,b.v.z*pace+(R()-.5)*1.5,wide*(.035+.10*R()*R()),.3+.4*R(),base);
     if(R()<.12)plume(spread,'fume',wide*3)
   }
   ink=0;last.copy(p)
 }
 // A tongue of fire down the line of the bore and a collar of smoke around it.
 function blaze_(p,dir){
   illumination.position.copy(p);hot=Math.max(hot,.36);
   burst(p,'fire',46,dir);coals(p,18,7);plume(p,'gun',2.3,dir);
   for(let i=0;i<9;i++){
     const c=puff(p);c.p.addScaledVector(dir,.25+i*.22);c.v.copy(dir).multiplyScalar(9-i*.5);c.v.x+=R()-.5;c.v.y+=R()-.5;c.v.z+=R()-.5;
     c.k=i<6?8:6;c.max=i<6?.2+.16*R():.9+.5*R();c.size=.7+.13*i;c.opacity=i<6?1:.6
   }
 }
 // Eyes burn a line into the dark. Each eye keeps its last positions, and one additive
 // ribbon joins them, so a walking head draws its own sway.
 const LOOKS=6,KNOTS=18,SPAN=.52,streaks=new T.BufferGeometry(),gazes=[];
 {
   const n=LOOKS*2*(KNOTS*2+4),index=[];
   for(const [name,k] of [['position',3],['along',3],['look',4]])streaks.setAttribute(name,new T.BufferAttribute(new Float32Array(n*k),k).setUsage(T.DynamicDrawUsage));
   for(let r=0;r<LOOKS*2;r++){
     const a=r*(KNOTS*2+4);
     for(let j=0;j<KNOTS-1;j++){const i=a+2*j;index.push(i,i+1,i+2,i+2,i+1,i+3)}
     const q=a+KNOTS*2;index.push(q,q+1,q+2,q+2,q+1,q+3)
   }
   streaks.setIndex(index);streaks.setDrawRange(0,0)
 }
 const glare=new T.Mesh(streaks,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
   // look: across, age, strength, half width. A width below zero marks the flare on the eye itself.
   vertexShader:`attribute vec3 along;attribute vec4 look;varying vec3 st;
    void main(){
      st=vec3(look.xyz);
      vec4 view=viewMatrix*vec4(position,1.);
      if(look.w<0.){view.xy+=vec2(look.x,look.y)*-look.w*(1.+.05*-view.z);view.z+=.06;st.y=-9.+look.y;}
      else{
        vec3 dir=mat3(viewMatrix)*along;vec2 side=normalize(vec2(-dir.y,dir.x)+vec2(1e-5,0.));
        view.xy+=side*look.x*max(look.w,-view.z*.0011);
      }
      gl_Position=projectionMatrix*view;
      // Depth is tested half a metre nearer, so the skull does not swallow the light behind its own eyes.
      vec4 near=projectionMatrix*vec4(view.xy,min(view.z+.5,-.12),1.);
      gl_Position.z=near.z/near.w*gl_Position.w;
    }`,
   fragmentShader:`varying vec3 st;
    void main(){
      float d,heat;
      if(st.y<-4.){vec2 q=vec2(st.x,st.y+9.);d=dot(q,q);if(d>1.)discard;float s=exp(-abs(q.y)*13.)*(1.-abs(q.x));heat=exp(-d*7.)*(1.-d)+.5*s*(1.-d);}
      else{d=st.x*st.x;heat=exp(-d*5.)*(1.-d)*(1.-d)*pow(1.-st.y,2.3);}
      gl_FragColor=vec4(vec3(3.4,.62,.05)*heat*st.z+vec3(2.6,1.5,.5)*heat*heat*heat*st.z,1.);
    }`}));
 glare.name='Eyes / light trail';glare.frustumCulled=false;glare.renderOrder=7;scene.add(glare);
 function gaze(e,rig,dt){
   let g=gazes.find(x=>x.rig===rig);
   if(!g){
     if(gazes.length>=LOOKS)return;
     gazes.push(g={rig,clock:0,rows:[0,1].map(()=>Array.from({length:KNOTS},()=>new V())),power:0,fresh:true})
   }
   const yaw=rig.root.rotation.y,c=Math.cos(yaw),n=Math.sin(yaw);g.seen=true;
   for(let i=0;i<2;i++){
     const v=rig.eyes[i],row=g.rows[i];vec.set(v.x*c+v.z*n,v.y,v.z*c-v.x*n).add(rig.root.position);
     if(g.fresh||row[0].distanceToSquared(vec)>4)for(const p of row)p.copy(vec);
     row[0].copy(vec);
     // The light licks outward and up as it cools, clear of the temples.
     knee.set(rig.eyes[i].x-rig.eyes[1-i].x,0,rig.eyes[i].z-rig.eyes[1-i].z).normalize();
     spread.set(knee.x*c+knee.z*n,.62,knee.z*c-knee.x*n).multiplyScalar(dt*.62);
     for(let j=1;j<KNOTS;j++)row[j].add(spread)
   }
   g.fresh=false;g.clock+=dt;
   // Knots move down the ribbon at a fixed pace. In between, the head of it follows the eye.
   for(const beat=SPAN/KNOTS;g.clock>=beat;g.clock-=beat)for(const row of g.rows){const last=row.pop();last.copy(row[0]);row.unshift(last)}
   g.power+=((e.dead?0:e.open?1.5:e.hurt>.5?.6:1)-g.power)*(1-Math.exp(-dt*(e.dead?2.2:7)))
 }
 function streak(){
   const {position,along,look}=streaks.attributes;let r=0;
   for(let i=gazes.length-1;i>=0;i--){const g=gazes[i];if(!g.seen||!g.rig.root.parent)gazes.splice(i,1);else g.seen=false}
   for(const g of gazes)for(const row of g.rows){
     let k=r*(KNOTS*2+4);r++;
     for(let j=0;j<KNOTS;j++){
       const p=row[j],a=row[Math.max(0,j-1)],b=row[Math.min(KNOTS-1,j+1)],u=Math.min(1,(j?j-1+g.clock/(SPAN/KNOTS):0)/(KNOTS-1));
       // The same light spread over a longer path is dimmer, so a fast head leaves a haze and not a tube.
       const thin=1/(1+2.6*a.distanceTo(b));
       for(const side of [-1,1]){position.setXYZ(k,p.x,p.y,p.z);along.setXYZ(k,a.x-b.x,a.y-b.y,a.z-b.z);look.setXYZW(k,side,u,g.power*Math.min(1,1.3*thin),.058*(1-.75*u));k++}
     }
     for(let q=0;q<4;q++){position.setXYZ(k,row[0].x,row[0].y,row[0].z);along.setXYZ(k,0,0,1);look.setXYZW(k,q&1?1:-1,q&2?1:-1,g.power*.34,-.13);k++}
   }
   streaks.setDrawRange(0,r*((KNOTS-1)*6+6));glare.visible=r>0;
   if(r)position.needsUpdate=along.needsUpdate=look.needsUpdate=true
 }
 let litBolt=null;
 function volley(t,bolts){
   rate.value=Math.min(1,Math.max(0,scene.userData.fxDensity??1));
   const eye=scene.userData.flash?.position;
   let next=null,best=Infinity;
   if(bolts)for(const b of bolts){
     const mesh=b.mesh,p=mesh.position;
     if(b.shell)wake(b);
     else if(b.venom)drool(b);
     else if(!b.arc){
       mesh.scale.z=Math.max(.001,p.distanceTo(mesh.userData.start));
       if(b.v?.lengthSq())mesh.quaternion.setFromUnitVectors(axis,vec.copy(b.v).normalize())
     }
     const distance=(eye?p.distanceToSquared(eye):1)*(litBolt===mesh ? .72 : 1);
     if(distance<best){best=distance;next=mesh}
   }
   // One nearest-threat light with hysteresis; no shader variants as the
   // number of projectiles changes. Other bolts emit directly into bloom.
   litBolt=next;projectile.intensity=0;
   if(next){
     projectile.position.copy(next.position);
     const heat=next.userData.heat,fire=heat?heat.fire:next.material.uniforms.fire.value;
     projectile.color.copy(fire).multiplyScalar(.64);
     projectile.intensity=(36+Math.sin(t*31)*4)*(heat?heat.size:next.material.uniforms.size.value);
   }
 }
 // A pooled, ink-black fissure opens through a pair of rolling ember
 // fronts. The foot strike is synchronized to the start of AI at 650 ms.
 const portals=[];
 const portalVert=`
   varying vec2 st;varying float fade;
   void main(){
     st=uv*2.-1.;
     vec3 centre=modelMatrix[3].xyz;
     vec3 axis=cameraPosition-centre;
     vec3 side=normalize(vec3(axis.z,0.,-axis.x)+vec3(.00001,0.,0.));
     float h=length(modelMatrix[1].xyz),w=length(modelMatrix[0].xyz);
     vec3 p=centre+side*st.x*w;
     p.y+=st.y*h;
     vec4 view=viewMatrix*vec4(p,1.);
     fade=smoothstep(.38,1.26,-view.z);
     gl_Position=projectionMatrix*view;
   }`;
 const portalFrag=`
   uniform sampler2D field;
   uniform float age,seed;
   uniform vec3 tint;
   varying vec2 st;varying float fade;
   void main(){
     vec2 p=st;
     vec2 flow=p*vec2(.31,.22)+vec2(seed,seed-age*.27);
     vec3 a=texture2D(field,flow).rgb-.5;
     vec3 b=texture2D(field,flow*3.06+a.xy*.41+vec2(0.,age*.32)).rgb-.5;
     float noise=.75*a.r+.49*b.g;
     float split=smoothstep(.03,.43,age)*(1.-smoothstep(.61,.998,age));
     float breadth=.018+.44*split;
     float pulse=exp(-abs(age-.595)*18.);
     float y=abs(st.y+.153);
     float taper=sqrt(max(.01,1.-1.33*y*y));
     float x=abs(st.x+.14*a.x+.055*b.y+.05*sin(8.*st.y+age*10.));
     float rift=x-breadth*taper+.23*noise;
     float edge=abs(rift);
     float envelope=length(vec2(p.x*1.03,(p.y+.105)*1.096));
     float mask=(1.-smoothstep(.688,.851,y))*(1.-smoothstep(.59,.986,envelope));
     float voidMask=1.-smoothstep(-.094,.031,rift);
     float ignition=exp(-edge*35.);
     float filaments=max(0.,1.-abs(noise-.079)*23.)*exp(-edge*7.);
     float crack=exp(-121.*abs(rift+.045*b.r));
     float smoke=smoothstep(.24,.78,.72+noise-max(0.,rift));
     float ember=ignition+filaments*.92+.29*exp(-edge*9.)*smoke;
     vec3 c=mix(vec3(.004,.002,.006),vec3(.049,.028,.058),smoke)*(1.-voidMask);
     c+=tint*(ember*(1.42+2.31*pulse)+.37*pulse*exp(-2.9*edge));
     c+=vec3(3.55,1.02,.18)*(crack+.21*ignition)*(.45+pulse);
     float opacity=clamp(voidMask+ember+smoke*.61+pulse*.48,0.,.99);
     gl_FragColor=vec4(c,opacity*fade*mask*smoothstep(.002,.091,age)*(1.-smoothstep(.66,1.,age)));
   }`;
 for(let i=0;i<4;i++){
   const mesh=new T.Mesh(splashGeo,new T.ShaderMaterial({
     transparent:true,depthWrite:false,side:T.DoubleSide,
     uniforms:{field:{value:m.field},age:{value:0},seed:{value:0},tint:{value:new T.Color()}},
     vertexShader:portalVert,fragmentShader:portalFrag
   }));
   mesh.material.forceSinglePass=true;mesh.name='Breach / ingress';
   mesh.frustumCulled=false;mesh.renderOrder=6;mesh.visible=false;
   scene.add(mesh);portals.push({mesh,p:new V(),age:2,hit:false})
 }
 let portalIndex=0;
 function arrive(p,height=2.75,kind='reaper'){
   const entry=portals[portalIndex++%portals.length],mesh=entry.mesh,u=mesh.material.uniforms;
   entry.p.copy(p);entry.p.y=floor(p.x,p.z,p.y);
   entry.age=0;entry.hit=false;
   const airborne=Math.max(0,p.y-entry.p.y),h=height+airborne;
   entry.size=Math.max(.78,Math.min(1.71,height*.4));
   mesh.visible=true;mesh.scale.set(h*(kind==='hound'||kind==='weaver'?1.17:.83),h*.78,1);
   mesh.position.set(p.x,entry.p.y+h*.542,p.z);
   u.age.value=0;u.seed.value=R()*4;
   if(kind==='weaver')u.tint.value.setRGB(1.12,.036,.022);
   else if(kind==='seer')u.tint.value.setRGB(1.42,.034,.04);
   else u.tint.value.setRGB(1.63,.112,.018);
 }
 function ingress(dt){
   let strongest=0,gate=null;
   for(const entry of portals){
     const {mesh,p,size}=entry;if(!mesh.visible)continue;
     const age=entry.age+=dt;
     if(age>=1){mesh.visible=false;continue}
     mesh.material.uniforms.age.value=age;
     if(age>.59&&!entry.hit){
       entry.hit=true;burst(p,'fire',19);splat(p,.58*size,null,true);
       plume(p,'impact',1.57*size);
       for(let side of [-1,1]){
         vec.set(side,.054,.06);plume(p,'impact',size,vec);
       }
     }
     const surge=(.31+.76*Math.exp(-Math.abs(age-.587)*16))*Math.sin(Math.PI*age)*size;
     if(surge>strongest){gate=entry;strongest=surge}
   }
   if(gate&&illumination.intensity<strongest*93){
     illumination.position.copy(gate.p);illumination.position.y+=gate.size;
     illumination.color.copy(gate.mesh.material.uniforms.tint.value).multiplyScalar(.62);
     illumination.intensity=strongest*93;
   }
 }
 const faceNormal=new V(),facePoint=new V(),impactDir=new V();
 function impact(p,velocity,playerHit=false,normal=null){
   impactDir.copy(velocity).normalize().negate();
   facePoint.copy(p).addScaledVector(impactDir,.092);
   burst(facePoint,'fire',18,impactDir);
   plume(facePoint,'gun',.88,impactDir);
   plume(facePoint,'impact',1.38);
   if(hot<.218){hot=.218;illumination.position.copy(facePoint)}
   if(playerHit)return;
   const h=floor(p.x,p.z,p.y);
   if(!normal||normal.y>.98&&Math.abs(p.y-h)<.12){
     if(Math.abs(h-p.y)<.31)splat(p,.47,null,true);
     return
   }
   // Project on the supplied contact plane, including slopes and ceilings.
   faceNormal.copy(normal);
   if(faceNormal.lengthSq()<.001)return;
   faceNormal.normalize();
   if(faceNormal.dot(velocity)>0)faceNormal.negate();
   const id=(charring.userData.next||0)%14;
   charring.userData.next=id+1;
   dummy.position.copy(p).addScaledVector(faceNormal,.021);
   dummy.scale.set(1.37+R()*.28,1.15+R()*.73,1);
   dummy.quaternion.setFromUnitVectors(axis,faceNormal);dummy.rotateZ(R()*Math.PI);
   dummy.updateMatrix();charring.setMatrixAt(id,dummy.matrix);
   charring.count=Math.min(14,charring.count+1);charring.instanceMatrix.needsUpdate=true;
 }
 function collect(p){
   // Brief gold afterimage. Keep the emitter clear of the camera near plane.
   for(let i=0;i<9&&particles.length<916;i++){
   const a=i*2.4,o=particle(p);
   o.v.set(Math.cos(a),.42+Math.sin(a),Math.cos(i*.86)).multiplyScalar(1.1+R()*1.3);
   o.life=o.max=.13;o.float=true;o.size=.006;o.i=1;o.color=orange;
   }
 }
 const supply=fieldKits(scene,m,clock,camera);
 function clear(){
   while(smoke.length)freeSmoke.push(smoke.pop());
   while(particles.length)freeParticles.push(particles.pop());
   fires.length=veins.length=0;from.array.fill(-99);from.clearUpdateRanges();from.needsUpdate=true;
   for(const mesh of [poolsOfBlood,charring,pits])mesh.userData.next=mesh.count=0;
   hot=0;wave.stop();
   for(const e of portals){e.mesh.visible=false;e.hit=false;e.age=2}
   for(const mesh of pools)mesh.count=0;
   gazes.length=0;streaks.setDrawRange(0,0);
   litBolt=null;cloud.count=illumination.intensity=projectile.intensity=0;
 }
 return {roll:R,aim:p=>bore.copy(p),burst,muzzle,bleed,gush,glance,coals,fork,trace,plume,explode,splat,mark,wave,update,orb,shell,glob,spill,blaze:blaze_,gaze,arc,supply,collect,arrive,impact,clear}
}
