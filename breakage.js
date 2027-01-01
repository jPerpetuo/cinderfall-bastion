import * as T from 'three';
import vessel from 'vessel';
import {createFragmentPhysics} from 'fragment-physics';
import {floor,solid} from 'terrain';
import {device,packer} from 'device';
const V=T.Vector3,random=Math.random,{abs,min,max,hypot}=Math;
export function makeBreakage(scene,mat,stain=null){
 const origin=new V(),axis=new V(),face=new V(),A=new V(),B=new V(),C=new V();
 const tankMat=mat.steel.clone();tankMat.color.set(0xffffff);
 tankMat.vertexColors=true;tankMat.metalness=1;tankMat.roughness=1;
 // Metal and roughness of each swatch. Enamel also chips down to primer and steel.
 const COAT={enamel:[.10,.62],chip:[.2,.8],iron:[.72,.98],rim:[.9,.72],zinc:[.95,.62],gold:[.95,.58],seal:[0,1.05],warning:[.08,.8]};
 tankMat.side=T.DoubleSide;
 tankMat.onBeforeCompile=shader=>{
   shader.uniforms.tankField={value:mat.field};
   shader.vertexShader='attribute vec3 coat;attribute float tank;varying vec3 vCoat;varying vec2 vTank;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     vCoat=coat;vTank=uv;
     #ifdef USE_INSTANCING
       vTank+=tank*vec2(.37,.213);
     #endif`);
   shader.fragmentShader='varying vec3 vCoat;varying vec2 vTank;uniform sampler2D tankField;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`#include <map_fragment>
     vec3 broadT=texture2D(tankField,vTank*.31).rgb,fineT=texture2D(tankField,vTank*1.9).rgb;
     float runT=texture2D(tankField,vTank*vec2(2.1,.13)).g;
     float lossT=broadT.g*.42+fineT.r*.36+runT*.22;
     float primerT=vCoat.z*smoothstep(.536,.548,lossT),bareT=vCoat.z*smoothstep(.562,.574,lossT);
     float rustT=smoothstep(.50,.60,fineT.b*.5+runT*.5)*(.30+.55*bareT+.4*vCoat.x);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.040,.020,.016)*(.6+fineT.g),primerT);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.29,.27)*(.5+fineT.g),bareT);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.034,.012)*(.5+fineT.r),rustT*.8);
     diffuseColor.rgb*=.62+.62*broadT.b-.30*smoothstep(.52,.66,runT);`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor*mix(vCoat.y,.8,bareT)+.24*rustT,.2,.96);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
     metalnessFactor*=mix(vCoat.x,.85,bareT)*(1.-.7*rustT);`);
 };
 // The drawn map puts them down. Spare ones wait far below the floor.
 const targets=Array.from({length:10},()=>({p:new V(0,-40,0),hp:1,parts:[],age:0}));
 function place(list){targets.forEach((o,i)=>o.p.set(list[i].x,list[i].y,list[i].z));reset()}
 // The paint pattern belongs to the tank, not to its slot in the draw.
 function number(geo){geo.setAttribute('tank',new T.InstancedBufferAttribute(Float32Array.from(targets,(_,i)=>i),1))}
 const batches=vessel.parts.map(part=>{
   const p=[],n=[],c=[],f=[],uv=[],idx=[],mid=new V(...part.pivot);
   for(let [type,i,,soft] of part.faces){
     A.fromArray(part.xyz[i]);B.fromArray(part.xyz[i+1]);C.fromArray(part.xyz[i+2]);
     face.crossVectors(B.sub(A),C.sub(A)).normalize();
     const color=new T.Color('#'+vessel.palette[type]),k=p.length/3,coat=COAT[type]||[.6,.8];
     const round=hypot(face.x,face.z);
     for(let j=i;j<i+4;j++){
       const q=part.xyz[j];p.push(...q);
       let y=q[1]+mid.y,x=q[0]+mid.x,z=q[2]+mid.z;
       // Turned parts keep the slope of the face and follow the tank axis around.
       const turn=soft?round/max(1e-6,hypot(x,z))*(face.x*x+face.z*z<0?-1:1):0;
       if(turn)n.push(x*turn,face.y,z*turn);else n.push(face.x,face.y,face.z);
       const g=min(1,.57+y*1.07)*(.93+.12*Math.sin(y*5+x*3));
       c.push(color.r*g,color.g*g,color.b*g);f.push(coat[0],coat[1],type==='enamel'?1:0);
       uv.push((abs(face.x)>.6?z:x)*1.06,(abs(face.y)>.6?z:y)*.83)
     }
     idx.push(k,k+1,k+2,k,k+2,k+3)
   }
   const geo=new T.BufferGeometry();
   for(let [name,array,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',c,3],['coat',f,3]])geo.setAttribute(name,new T.Float32BufferAttribute(array,size));
   geo.setIndex(idx);number(geo);
   const batch=new T.InstancedMesh(geo,tankMat,targets.length);batch.castShadow=part.name==='Dome'||part.name.startsWith('Shell');
   batch.receiveShadow=true;batch.frustumCulled=false;scene.add(batch);
   const bounds=[];
   for(let k=0;k<p.length;k+=3)bounds.push(new V(p[k],p[k+1],p[k+2]));
   // Use radial extreme points for contacts on irregular moving panels.
   let samples=[];
   for(let u of [-1,1])for(let v of [-1,1])for(let w of [-1,1]){
     axis.set(u,v,w);
     const tip=bounds.reduce((a,b)=>a.dot(axis)>b.dot(axis)?a:b);
     if(!samples.includes(tip))samples.push(tip)
   }
   targets.forEach((o,i)=>o.parts.push({batch,i,mid,samples,p:new V(),v:new V(),spin:new V(),q:new T.Quaternion(),foot:part.name==='Foot',done:false}));
   return batch
 });
 const physics=createFragmentPhysics(vessel.parts,targets);
 const matrix=new T.Matrix4(),size=new V(1,1,1),dq=new T.Quaternion();
 // The shell panels and dome share a material, shadow policy and rest pose.
 // Use one indexed mesh per intact tank batch. Preserve the original per-panel
 // transforms, contact samples and physics while fragments are in motion.
 const panels=targets[0].parts.filter(a=>a.batch.castShadow);
 const hull=new T.BufferGeometry(),index=[];
 // Up to four lights redraw every tank for its shadow. A plain drum just inside the shell, stored
 // after the visible faces, throws the same one for a fraction of the triangles.
 const SIDES=18,drum=[[.425,.165],[.425,1.42],[.36,1.58],[.16,1.665]],cast=[];
 for(const [r,y] of drum)for(let i=0;i<SIDES;i++)cast.push(r*Math.cos(i*2*Math.PI/SIDES),y,r*Math.sin(i*2*Math.PI/SIDES));
 let full=0;
 for(const name of Object.keys(panels[0].batch.geometry.attributes)){
   if(name==='tank')continue;
   const data=[];let base=0;
   for(const {batch,mid} of panels){
     const g=batch.geometry,a=g.attributes[name],v=a.array;
     if(name==='position'){
       for(let j=0;j<v.length;j+=3)data.push(v[j]+mid.x,v[j+1]+mid.y,v[j+2]+mid.z);
       for(const k of g.index.array)index.push(k+base);
       base+=a.count
     }else for(const x of v)data.push(x)
   }
   if(name==='position'){
     full=index.length;data.push(...cast);
     for(let k=0;k<drum.length;k++)for(let i=0;i<SIDES;i++){
       const p=base+k*SIDES,j=(i+1)%SIDES;
       if(k<drum.length-1)index.push(p+i,p+SIDES+i,p+SIDES+j,p+i,p+SIDES+j,p+j);
       if(i>1&&(!k||k===drum.length-1))index.push(p,p+i-1,p+i)
     }
   }else for(let i=drum.length*SIDES*panels[0].batch.geometry.attributes[name].itemSize;i>0;i--)data.push(0);
   hull.setAttribute(name,new T.Float32BufferAttribute(data,panels[0].batch.geometry.attributes[name].itemSize))
 }
 hull.setIndex(index);hull.setDrawRange(0,full);number(hull);
 const shell=new T.InstancedMesh(hull,tankMat,targets.length);
 shell.name='Vessels / intact shells';shell.userData.mass='plain';shell.castShadow=shell.receiveShadow=true;
 shell.onBeforeShadow=()=>hull.setDrawRange(full,Infinity);shell.onAfterShadow=()=>hull.setDrawRange(0,full);
 shell.frustumCulled=false;scene.add(shell);
 // Fragments in flight always use the full, ordered batches.
 const frustum=new T.Frustum(),clip=new T.Matrix4(),ball=new T.Sphere(new V(),1.3);
 const packs=[shell,...batches.filter(b=>!panels.some(a=>a.batch===b))].map(mesh=>{
   const label=mesh.geometry.attributes.tank;
   const pack=packer(mesh,targets.length,(slot,i)=>{
     const o=targets[i],part=o.parts.find(a=>a.batch===mesh),k=o.hp||part?.foot?1:0;
     if(part)matrix.compose(part.p,part.q,size.setScalar(k));else matrix.makeScale(k,k,k).setPosition(o.p);
     mesh.setMatrixAt(slot,matrix);label.setX(slot,i);label.needsUpdate=true
   });
   return Object.assign(pack,{mesh})
 });
 const unpack=()=>{for(const p of packs)p.restore()};
 function cull(camera,sees=null){
   if(!device.pack||!shell.visible){unpack();return}
   frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   const inside=i=>{ball.center.copy(targets[i].p).y+=.9;return frustum.intersectsSphere(ball)&&(!sees||sees(ball.center,ball.radius))};
   for(const p of packs)p.show(inside)
 }
 function showFragments(moving){
   shell.visible=!moving;
   // Whole tanks stand still. The velocity pass follows single pieces only while they fly.
   for(const {mesh} of packs)mesh.userData.staticBatch=!moving;
   for(const {batch} of panels)batch.visible=moving;
   if(moving)return;
   for(let i=0;i<targets.length;i++){
     const tank=targets[i],k=tank.hp?1:0;
     shell.setMatrixAt(i,matrix.makeScale(k,k,k).setPosition(tank.p))
   }
   shell.instanceMatrix.needsUpdate=true
 }
 function sync(part,scale=1){
   matrix.compose(part.p,part.q,size.setScalar(scale));part.batch.setMatrixAt(part.i,matrix);part.batch.instanceMatrix.needsUpdate=true
 }
 function reset(){
   unpack();physics?.reset();sweep();
   for(let o of targets){o.hp=1;o.age=0;for(let part of o.parts){part.p.copy(o.p).add(part.mid);part.done=false;part.q.identity();sync(part)}}
   showFragments(false)
 }
 // Loose debris: torn steel, rubble and meat. A piece keeps one size for good, so its
 // Rapier box never changes. The oldest piece of a kind is thrown again when all are out.
 const LOTS={metal:[0,device.handheld?14:26],stone:[0,device.handheld?14:26],flesh:[0,device.handheld?10:20]};
 const shard=new T.DodecahedronGeometry(1,0),grit=shard.attributes.position;
 for(let i=0;i<grit.count;i++){
   // Shared corners move together, so the shard stays closed.
   const x=grit.getX(i),y=grit.getY(i),z=grit.getZ(i),w=.86+.3*Math.sin(9.1*x+5.3*y)*Math.cos(7.7*z-3.1*x);
   grit.setXYZ(i,x*w,y*w,z*w)
 }
 shard.computeVertexNormals();
 const rubble=mat.steel.clone();rubble.color.set(0xffffff);rubble.metalness=.42;rubble.roughness=.86;
 const meat=new T.MeshStandardMaterial({color:0x8f1512,emissive:0x1c0101,roughness:.24,metalness:.04,map:mat.rust?.map||null,normalMap:mat.rust?.normalMap||null});
 const scrap=[],litter=[];
 for(const [kind,lot] of Object.entries(LOTS)){
   const mesh=new T.InstancedMesh(shard,kind==='flesh'?meat:rubble,lot[1]),tint=new T.Color();
   mesh.name='Debris / '+kind;mesh.frustumCulled=mesh.visible=false;mesh.receiveShadow=true;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);litter.push(mesh);lot.push(scrap.length);scene.add(mesh);
   for(let i=0;i<lot[1];i++){
     // A fixed sequence, not random(): both builds and every run get the same shards.
     const a=(i*.618)%1,b=(i*.377+.21)%1,c=(i*.831+.47)%1;
     const size=kind==='metal'?new V(.045+.085*a*a,.009+.014*b,.035+.06*c):
       kind==='stone'?new V(.03+.075*a*a,.024+.05*a*b,.03+.06*a*c):new V(.045+.07*a,.035+.035*b,.045+.06*c);
     const v=kind==='metal'?.16+.34*b:.14+.2*b;
     if(kind!=='flesh')mesh.setColorAt(i,kind==='metal'?tint.setRGB(v,v*.96,v*.93):tint.setRGB(v,v*.86,v*.75));
     mesh.setMatrixAt(i,matrix.makeScale(0,0,0));
     const samples=[];
     for(const u of [-1,1])for(const w of [-1,1])samples.push(new V(u*size.x,-size.y,w*size.z),new V(u*size.x,size.y,w*size.z));
     scrap.push({mesh,i,size,samples,p:new V(),v:new V(),spin:new V(),q:new T.Quaternion(),age:9,life:8,done:true,live:false,wet:false})
   }
 }
 physics?.adopt(scrap);
 let loose=0;
 function scatter(p,kind,num,dir=null,force=1){
   const lot=LOTS[kind];num=Math.min(lot[1],Math.ceil(num*(scene.userData?.fxDensity??1)));
   for(let k=0;k<num;k++){
     const o=scrap[lot[2]+lot[0]++%lot[1]];
     if(!o.live)loose++;
     o.live=true;o.done=false;o.age=0;o.life=4.6+2.6*random();o.wet=kind==='flesh';
     o.p.set(random()-.5,random()*.7,random()-.5).multiplyScalar(.42).add(p);
     if(solid(o.p.x,o.p.y,o.p.z))o.p.copy(p);
     o.v.set(random()-.5,.28+random()*.72,random()-.5).normalize().multiplyScalar(force*(3.2+7.4*random()));
     if(dir)o.v.addScaledVector(dir,force*(1+5*random()));
     o.q.set(random()-.5,random()-.5,random()-.5,random()-.5).normalize();
     o.spin.set(random()-.5,random()-.5,random()-.5).multiplyScalar(34);
     o.mesh.visible=true;physics?.launch(o)
   }
 }
 function settle(dt){
   for(const o of scrap){
     if(!o.live)continue;
     o.age+=dt;const over=o.age>=o.life;
     if(physics)physics.read(o,over);else if(!over&&!o.done)tumble(o,dt);
     if(over){o.live=false;loose--;o.mesh.setMatrixAt(o.i,matrix.makeScale(0,0,0));o.mesh.instanceMatrix.needsUpdate=true;continue}
     if(o.wet&&o.p.y-floor(o.p.x,o.p.z,o.p.y)<.13){o.wet=false;stain?.(o.p)}
     if(o.done&&o.age<o.life-.5)continue;
     matrix.compose(o.p,o.q,size.copy(o.size).multiplyScalar(min(1,(o.life-o.age)*2.6)));
     o.mesh.setMatrixAt(o.i,matrix);o.mesh.instanceMatrix.needsUpdate=true
   }
   if(!loose)for(const mesh of litter)mesh.visible=false
 }
 function sweep(){
   for(const o of scrap)if(o.live){o.live=false;o.mesh.setMatrixAt(o.i,matrix.makeScale(0,0,0));o.mesh.instanceMatrix.needsUpdate=true}
   loose=0;for(const mesh of litter)mesh.visible=false
 }
 reset();
 function probe(ray,maxD){
  let target=null;
  const dir=ray.direction,a=dir.x*dir.x+dir.z*dir.z;
  for(const o of targets){
   if(!o.hp)continue;
   const d=origin.copy(ray.origin).sub(o.p),b=d.x*dir.x+d.z*dir.z,c=d.x*d.x+d.z*d.z-.405**2;
   const disc=b*b-a*c;if(disc<0)continue;
   let t=a>1e-7?(-b-Math.sqrt(disc))/a:Infinity;
   if(Math.abs(dir.y)>1e-6){
     const cap=((dir.y<0?1.83:0)-d.y)/dir.y;
     if(cap>0&&hypot(d.x+cap*dir.x,d.z+cap*dir.z)<.4)t=min(t,cap)
   }
   if(t<=0||t>=maxD)continue;
   const y=d.y+dir.y*t;if(y<-.001||y>1.831)continue;
   target=o;maxD=t
  }
  return target?{o:target,d:maxD}:null
 }
 function breakTank(o,dir){
   if(!o.hp)return;
   unpack();o.hp=0;showFragments(true);
   for(let a of o.parts){
    if(a.foot){a.done=true;continue}
    a.v.copy(a.mid);a.v.y=0;
    a.v.normalize().multiplyScalar(3+random()*7).addScaledVector(dir,1+random()*4);a.v.y+=4+random()*5;
    a.spin.set(random()-.5,random()-.5,random()-.5).multiplyScalar(32);
    physics?.launch(a)
   }
 }
 // Ballistic step used where the build has no Rapier.
 const temp=new V(),offset=new V();
 function tumble(a,dt){
   let p=a.p,v=a.v,w=a.spin;
   v.y-=22.6*dt;
   for(let k of ['x','z']){
     let prev=p[k];p[k]+=v[k]*dt;
     if(solid(p.x,p.y+.24,p.z)){p[k]=prev;v[k]*=-.39;w.multiplyScalar(.64)}
   }
   p.y+=v.y*dt;
   const speed=w.length();
   if(speed>1e-4)a.q.premultiply(dq.setFromAxisAngle(axis.copy(w).divideScalar(speed),speed*dt)).normalize();
   let low=0;
   for(let pt of a.samples){
     temp.copy(pt).applyQuaternion(a.q);
     if(temp.y<low){low=temp.y;offset.copy(temp)}
   }
   const ground=floor(p.x,p.z,p.y)+.011;
   if(p.y+low<ground){
     p.y=ground-low;
     const impulse=max(0,-v.y);
     v.y=impulse*.235;
     v.x*=.79;v.z*=.79;
     w.x-=offset.z*impulse*1.8;w.z+=offset.x*impulse*1.8;w.multiplyScalar(.69);
     if(v.lengthSq()<.036&&w.lengthSq()<.08)a.done=true
   }
 }
 function tick(dt){
   if(shell.visible&&!loose)return;
   physics?.step(dt);
   if(loose)settle(dt);
   if(shell.visible)return;
   let moving=false;
   for(let o of targets){
     if(o.hp||o.age>=8)continue;
     o.age+=dt;
     moving=moving||o.age<8;
    for(let a of o.parts){
     if(a.foot)continue;
     if(physics)physics.read(a,o.age>=8);
     if(a.done&&o.age<7.6)continue;
     if(!physics&&!a.done)tumble(a,dt);
     sync(a,min(1,max(0,(8-o.age)*2.5)))
    }
   }
   if(!shell.visible&&!moving)showFragments(false);
 }
 function collide(p,r,activeDash,callback){
   for(let o of targets)if(o.hp&&p.y<o.p.y+1.72&&p.y>o.p.y-.45){
      let x=p.x-o.p.x,z=p.z-o.p.z,d=hypot(x,z);
      if(d>=r+.405)continue;
      if(activeDash){callback(o);continue}
      d=max(.001,d);let push=(r+.405-d)/d;
      p.x+=x*push;p.z+=z*push
   }
 }
 return {targets,batches,probe,cull,get moving(){return !shell.visible},tick,reset,place,breakTank,scatter,collide,dispose(){physics?.dispose()}}
}
