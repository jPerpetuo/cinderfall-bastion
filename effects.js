import * as T from 'three';
import {fieldKits} from 'equipment';
import {spot,floor} from 'terrain';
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
export function makeEffects(scene,m){
 const g=new T.BufferGeometry(),n=690,ar=new Float32Array(n*3),colors=new Float32Array(n*3),sizes=new Float32Array(n);
 for(let i=0;i<n;i++){
   let x=R()<.7?(R()-.5)*60:(R()-.5)*156;
   ar.set([x,R()*21,(R()-.5)*(Math.abs(x)<30?68:44)],i*3);
   colors.set(R()>.31?[5+6*R(),.32+R(),.04]:[.78,.9,1.2],i*3);sizes[i]=.6+R()*3;
 }
 g.setAttribute('position',new T.BufferAttribute(ar,3));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setAttribute('w',new T.BufferAttribute(sizes,1));
 let ash=new T.Points(g,new T.ShaderMaterial({uniforms:{time:{value:0},scale:{value:16}},vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));ash.frustumCulled=false;scene.add(ash);
const glint=spot();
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
 function burst(p,kind,num,dir=null){
   const gore=kind==='flesh'||kind==='gib',gib=kind==='gib',plasma=kind==='plasma';
   num=Math.ceil(num*(scene.userData.fxDensity??1));
   for(let i=0;i<num&&particles.length<916;i++){
    const big=gib&&i%7===0;
    let v=new V(R()-.5,R()-.36,R()-.5).normalize().multiplyScalar(1+R()*(gore?6.6:16));
    if(dir)v.addScaledVector(dir,(gore?4:7)*R());
    const life=big?3.35+R()*1.8:(gore?.99:.31)*(.52+1.45*R());
    particles.push({p:p.clone(),v,life,max:life,big,bounces:0,size:(gore?.043:.013)*(.45+R())*(big?2.7:1),i:gore?0:1,color:plasma?cyan:R()<.6?orange:red})
   }
 }
 function trace(a,b,plasma){
   const v=b.clone().sub(a),len=v.length();v.normalize();
   particles.push({p:a.clone().lerp(b,.5),v,life:plasma?.056:.023,max:.056,size:plasma?.018:.006,i:1,color:plasma?cyan:orange,len:len*.54})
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
 scene.add(illumination,projectile);scene.userData.blast=illumination;
 let hot=0;
 function plume(p,kind,size=1,dir){
   let k={gun:0,gore:1,ion:2,blast:3,impact:4}[kind],big=k===3;
   let n=big?25:k===0?5:k===1?3:2;
   for(let i=0;i<n;i++){
     if(smoke.length>=154)smoke.shift();
     const v=new V(R()-.5,R()*.8+.26,R()-.5).multiplyScalar(big?5:1.63);
     if(dir)v.addScaledVector(dir,1+4*R());
     smoke.push({p:p.clone(),v,age:0,max:(big?1.44:k===2?.235:k===1?.43:.78)*(.61+R()*.7),start:5*R(),size:size*(.68+R()*.64),k,opacity:big?1.15:k===1?.82:k===4?.51:.46})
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
   illumination.intensity=1400*(hot/.55)**2;
   projectile.intensity=0;
   if(bolts?.length){
     projectile.position.copy(bolts[0].mesh.position);projectile.intensity=39+Math.sin(t*29)*7;
     for(const b of bolts)if(R()<dt*51)burst(b.mesh.position,'fire',1)
   }
   cloud.count=0;
   for(let i=smoke.length-1;i>=0;i--){
      const c=smoke[i];c.age+=dt;
      if(c.age>c.max){smoke.splice(i,1);continue}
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
     if(o.life<=0||o.p.y<-.3){particles[i]=particles[particles.length-1];particles.pop();continue}
     if(!o.len&&o.bounces<3){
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
 const orbGeo=new T.IcosahedronGeometry(.207,5);
 const orbM=new T.ShaderMaterial({
  uniforms:{vol:{value:m.volume},time:ash.material.uniforms.time},
  vertexShader:`uniform highp sampler3D vol;uniform float time;varying vec3 v;varying float rim;
    void main(){
     vec3 n=normalize(position);
     v=n*.33+modelMatrix[3].xyz*.039+vec3(.23,-.51,.15)*time;
     vec3 p=position*(.78+.45*texture(vol,v).r);
     vec4 local=modelViewMatrix*vec4(p,1.);
     rim=abs(dot(normalMatrix*n,normalize(-local.xyz)));
     gl_Position=projectionMatrix*local;
    }`,
  fragmentShader:`uniform highp sampler3D vol;varying vec3 v;varying float rim;
   void main(){
     float noise=texture(vol,v*.69).r;
     float detail=texture(vol,v*2.24+noise*.93).r;
     float a=smoothstep(.28,.78,noise*.33+detail*.48+rim*.38);
     vec3 c=mix(vec3(.39,.011,.004),vec3(10.,.91,.016),a);
     c+=vec3(1.9,4.2,.97)*pow(a,5.);
     gl_FragColor=vec4(c,1.);
   }`
 });
 const flareMat=new T.SpriteMaterial({map:glint,color:new T.Color(4,.19,.009),blending:T.AdditiveBlending,transparent:true,depthWrite:false});
 function orb(p){
  let mesh=new T.Mesh(orbGeo,orbM),light=new T.Sprite(flareMat);light.scale.setScalar(1.51);mesh.add(light);mesh.position.copy(p);scene.add(mesh);return mesh
 }
 const supply=fieldKits(scene,m);
 return {burst,trace,plume,explode,splat,update,orb,supply,clear(){poolsOfBlood.userData.next=charring.userData.next=poolsOfBlood.count=charring.count=hot=smoke.length=particles.length=0}}
}
