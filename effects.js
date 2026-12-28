import * as T from 'three';
import {bow,sections,width} from 'reaper';
import {fieldKits} from 'equipment';
import {floor} from 'terrain';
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
 const tissue=new T.MeshStandardMaterial({color:0xa51a17,metalness:.07,roughness:.216,map:m.rust.map,normalMap:m.rust.normalMap,normalScale:new T.Vector2(.16,.16)});
 const pools=[pool(chunk,tissue,980),pool(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xffffff}),980)];
 const red=new T.Color(13,1.79,.088),cyan=new T.Color(.06,5.5,11),orange=new T.Color(14,5.5,.68);
 // Prime the colored spark shader during the existing warmup draws.
 pools[1].setColorAt(0,orange);pools[1].setMatrixAt(0,dummy.matrix);pools[1].count=1;
 const freeParticles=[],freeSmoke=[];
 function particle(p){
   const o=freeParticles.pop()||{p:new V(),v:new V()};
   o.p.copy(p);o.len=0;o.float=false;o.big=false;o.bounces=0;particles.push(o);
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
    o.big=big;o.size=(gore?.043:.013)*(.45+R())*(big?2.7:1);
    o.i=gore?0:1;o.color=plasma?cyan:R()<.6?orange:red;
   }
 }
 function trace(a,b,plasma){
   const o=particle(a);o.p.lerp(b,.5);o.v.subVectors(b,a);o.len=o.v.length()*.54;o.v.normalize();
   o.life=plasma?.056:.023;o.max=.056;o.size=plasma?.018:.006;o.i=1;o.color=plasma?cyan:orange;
 }
 const splashGeo=new T.PlaneGeometry(1,1);
 const stain=m.soot;
 const poolsOfBlood=pool(splashGeo,m.blood,58),charring=pool(splashGeo,stain,14);
 function splat(p,scale=1,dir=null,scorch=false){
   const mesh=scorch?charring:poolsOfBlood,max=scorch?14:58;
   const id=(mesh.userData.next||0)%max;
   mesh.userData.next=id+1;
   dummy.position.set(p.x,floor(p.x,p.z,p.y)+.017+R()*.004,p.z);
   dummy.scale.set(scale*(2.8+R()*1.63),scale*(dir?4.6+R()*1.62:3.32),1);
   dummy.rotation.set(-Math.PI/2,0,dir?Math.atan2(dir.x,dir.z):Math.PI*R());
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
      center.xy+=position.xy*diameter;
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
    if(typ<.5)base+=vec3(.93,.23,.015)*spark;
    else if(typ<1.5)base=vec3(.29,.008,.005)*noise;
    else if(typ<2.5)base+=vec3(.03,1.65,3.2)*spark;
    else if(typ<3.5){
      float heat=smoothstep(.28,.64,noise+.25-r*.65-age*.83);
      base=base*.28+vec3(9.7,2.1,.045)*heat*heat+vec3(2.,3.,1.)*pow(heat,8.);
    }else base*=.45;
    gl_FragColor=vec4(base,clamp(alpha,0.,.99));
   }`});
 const cloud=pool(fogGeo,fogMat,156),attrs=new T.InstancedBufferAttribute(new Float32Array(156*4),4);
 fogGeo.setAttribute('detail',attrs);cloud.renderOrder=5;
 const illumination=new T.PointLight(0xff5e18,0,15,1.76),projectile=new T.PointLight(0xff4313,0,7,1.8);
 illumination.castShadow=projectile.castShadow=false;scene.add(illumination,projectile);scene.userData.blast=illumination;
 let hot=0;
 function plume(p,kind,size=1,dir){
   let k={gun:0,gore:1,ion:2,blast:3,impact:4}[kind],big=k===3;
   let n=big?25:k===0?5:k===1?3:2;
   for(let i=0;i<n;i++){
    const o=smoke.length>=154?smoke.shift():freeSmoke.pop()||{p:new V(),v:new V()};
    o.p.copy(p);o.v.set(R()-.5,R()*.8+.26,R()-.5).multiplyScalar(big?5:1.63);
    if(dir)o.v.addScaledVector(dir,1+4*R());
    o.age=0;o.max=(big?1.44:k===2?.235:k===1?.43:.78)*(.61+R()*.7);
    o.start=5*R();o.size=size*(.68+R()*.64);o.k=k;o.opacity=big?1.15:k===1?.82:k===4?.51:.46;
    smoke.push(o);
   }
 }
 function explode(p){
   illumination.position.copy(p);hot=.55;
   burst(p,'fire',128);plume(p,'blast',3.88);splat(p,1.65,null,true);
 }
 function update(dt,t,bolts){
   g.setDrawRange(0,Math.floor(n*(scene.userData.fxDensity??1)*.56));
   ash.material.uniforms.time.value=fogMat.uniforms.tm.value=t;ash.material.uniforms.scale.value=innerHeight*.018;
   hot=Math.max(0,hot-dt);
   illumination.color.setHex(0xff5e18);illumination.intensity=1400*(hot/.55)**2;
   volley(t,bolts);ingress(dt);supply.sync();
   cloud.count=0;
   for(let i=smoke.length-1;i>=0;i--){
      const c=smoke[i];c.age+=dt;
    if(c.age>c.max){freeSmoke.push(c);for(let j=i;j<smoke.length-1;j++)smoke[j]=smoke[j+1];smoke.pop();continue}
      const u=c.age/c.max;
      c.v.multiplyScalar(Math.exp(-1.55*dt));c.v.y+=dt*.79;
      c.p.addScaledVector(c.v,dt);
      dummy.quaternion.identity();dummy.scale.setScalar(c.size*(.43+1.39*Math.sqrt(u)));dummy.position.copy(c.p);dummy.updateMatrix();
      attrs.setXYZW(cloud.count,u,c.start,c.k,c.opacity);cloud.setMatrixAt(cloud.count++,dummy.matrix)
   }
   cloud.instanceMatrix.needsUpdate=attrs.needsUpdate=true;
   for(let q of pools)q.count=0;
   for(let i=particles.length-1;i>=0;i--){
     let o=particles[i],mesh=pools[o.i];o.life-=dt;
    if(o.life<=0||o.p.y<-.3){particles[i]=particles[particles.length-1];particles.pop();freeParticles.push(o);continue}
     if(!o.len&&o.float){o.p.addScaledVector(o.v,dt)}else if(!o.len&&o.bounces<3){
       o.v.y-=21.2*dt;o.p.addScaledVector(o.v,dt);
       let h=floor(o.p.x,o.p.z,o.p.y);
       if(o.p.y<=h+o.size*.8&&o.v.y<=0){
         o.p.y=h+o.size*.8;o.v.y*=-.31;
         o.v.x*=.58;o.v.z*=.58;o.bounces++;
         if(o.big&&o.bounces===1)splat(o.p,.11+R()*.14);
         if(!o.i&&!o.big)o.life=Math.min(o.life,.072)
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
 const tyrant=boltFinish(1.27,[1.72,.218,.022],[3.7,1.53,.074]);
 const ichor=boltFinish(.96,[.74,.041,1.11],[2.45,.367,3.21]);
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
   const mat=kind==='reaper'?gold:kind==='weaver'?ichor:kind==='titan'?tyrant:sear;
   const mesh=new T.Mesh(shotGeo,mat);
   mesh.name='Projectile / '+kind;mesh.position.copy(p);mesh.userData.start=p.clone();
   mesh.scale.z=.001;mesh.frustumCulled=false;mesh.renderOrder=8;
   scene.add(mesh);return mesh
 }
 let litBolt=null;
 function volley(t,bolts){
   rate.value=Math.min(1,Math.max(0,scene.userData.fxDensity??1));
   const eye=scene.userData.flash?.position;
   let next=null,best=Infinity;
   if(bolts)for(const b of bolts){
     const mesh=b.mesh,p=mesh.position;
     if(!b.arc){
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
     projectile.color.copy(next.material.uniforms.fire.value).multiplyScalar(.64);
     projectile.intensity=(36+Math.sin(t*31)*4)*next.material.uniforms.size.value;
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
   if(kind==='weaver')u.tint.value.setRGB(.59,.041,.95);
   else if(kind==='seer')u.tint.value.setRGB(1.28,.027,.22);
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
   poolsOfBlood.userData.next=charring.userData.next=poolsOfBlood.count=charring.count=hot=0;
   for(const e of portals){e.mesh.visible=false;e.hit=false;e.age=2}
   for(const mesh of pools)mesh.count=0;
   litBolt=null;cloud.count=illumination.intensity=projectile.intensity=0;
 }
 return {burst,trace,plume,explode,splat,update,orb,arc,supply,collect,arrive,impact,clear}
}
