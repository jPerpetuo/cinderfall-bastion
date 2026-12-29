import * as T from 'three';
import vessel from 'vessel';
import {createFragmentPhysics} from 'fragment-physics';
import {floor,solid} from 'terrain';
const V=T.Vector3,random=Math.random,{abs,min,max,hypot}=Math;
export function makeBreakage(scene,mat){
 const origin=new V(),axis=new V(),face=new V(),A=new V(),B=new V(),C=new V();
 const tankMat=mat.steel.clone();tankMat.color.set(0xffffff);
 tankMat.vertexColors=true;tankMat.metalness=.63;tankMat.roughness=.84;
 tankMat.side=T.DoubleSide;
 tankMat.onBeforeCompile=shader=>{
   shader.vertexShader='attribute float heat; varying float vHeat;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHeat=heat;');
   shader.fragmentShader='varying float vHeat;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vHeat*vec3(7.,.43,.016);')
 };
 const locations=[[-5.58,5.85],[5.59,-6],[-12.64,-12.31],[12.8,11.15],[24.8,-5.6],[-24.8,8.4],[-68.6,-8.71],[-56.61,6.17],[55.45,-5.1],[66.61,8.7]];
 const targets=locations.map(([x,z])=>({p:new V(x,floor(x,z,4),z),hp:1,parts:[],age:0}));
 const batches=vessel.parts.map(part=>{
   const p=[],n=[],c=[],f=[],uv=[],idx=[],mid=new V(...part.pivot);
   for(let [type,i] of part.faces){
     A.fromArray(part.xyz[i]);B.fromArray(part.xyz[i+1]);C.fromArray(part.xyz[i+2]);
     face.crossVectors(B.sub(A),C.sub(A)).normalize();
     const color=new T.Color('#'+vessel.palette[type]),k=p.length/3;
     for(let j=i;j<i+4;j++){
       const q=part.xyz[j];p.push(...q);n.push(face.x,face.y,face.z);
       let y=q[1]+mid.y,x=q[0]+mid.x,z=q[2]+mid.z;
       const g=min(1,.57+y*1.07)*(.93+.12*Math.sin(y*5+x*3));
       c.push(color.r*g,color.g*g,color.b*g);f.push(type==='hot'?1:0);
       uv.push((abs(face.x)>.6?z:x)*1.06,(abs(face.y)>.6?z:y)*.83)
     }
     idx.push(k,k+1,k+2,k,k+2,k+3)
   }
   const geo=new T.BufferGeometry();
   for(let [name,array,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',c,3],['heat',f,1]])geo.setAttribute(name,new T.Float32BufferAttribute(array,size));
   geo.setIndex(idx);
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
 for(const name of Object.keys(panels[0].batch.geometry.attributes)){
   const data=[];let base=0;
   for(const {batch,mid} of panels){
     const g=batch.geometry,a=g.attributes[name],v=a.array;
     if(name==='position'){
       for(let j=0;j<v.length;j+=3)data.push(v[j]+mid.x,v[j+1]+mid.y,v[j+2]+mid.z);
       for(const k of g.index.array)index.push(k+base);
       base+=a.count
     }else for(const x of v)data.push(x)
   }
   hull.setAttribute(name,new T.Float32BufferAttribute(data,panels[0].batch.geometry.attributes[name].itemSize))
 }
 hull.setIndex(index);
 const shell=new T.InstancedMesh(hull,tankMat,targets.length);
 shell.name='Vessels / intact shells';shell.castShadow=shell.receiveShadow=true;
 shell.frustumCulled=false;scene.add(shell);
 function showFragments(moving){
   shell.visible=!moving;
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
   physics?.reset();
   for(let o of targets){o.hp=1;o.age=0;for(let part of o.parts){part.p.copy(o.p).add(part.mid);part.done=false;part.q.identity();sync(part)}}
   showFragments(false)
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
   o.hp=0;showFragments(true);
   for(let a of o.parts){
    if(a.foot){a.done=true;continue}
    a.v.copy(a.mid);a.v.y=0;
    a.v.normalize().multiplyScalar(3+random()*7).addScaledVector(dir,1+random()*4);a.v.y+=4+random()*5;
    a.spin.set(random()-.5,random()-.5,random()-.5).multiplyScalar(32);
    physics?.launch(a)
   }
 }
 const temp=new V(),offset=new V();
 function tick(dt){
   if(shell.visible)return;
   physics?.step(dt);
   let moving=false;
   for(let o of targets){
     if(o.hp||o.age>=8)continue;
     o.age+=dt;
     moving=moving||o.age<8;
    for(let a of o.parts){
     if(a.foot)continue;
     if(physics)physics.read(a,o.age>=8);
     if(a.done&&o.age<7.6)continue;
     if(!physics&&!a.done){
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
 return {targets,batches,probe,tick,reset,breakTank,collide,dispose(){physics?.dispose()}}
}
