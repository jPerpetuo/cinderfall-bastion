import * as T from 'three';
import {trace} from 'collision';
const V=T.Vector3,{min,max,sin}=Math;
const maxReach=52, axis=new V(0,0,1);
export function makeTether(scene,camera,s,sound,fx,vessels){
 const group=new T.Group();group.name='Retrieval cable';group.visible=false;scene.add(group);
 const dark=new T.MeshStandardMaterial({color:0x424953,roughness:.43,metalness:.81});
 const nickel=new T.MeshStandardMaterial({color:0xb1bcc6,roughness:.32,metalness:.78,emissive:0x08111a});
 const band=new T.MeshBasicMaterial({color:new T.Color(.34,2.05,3.2)});
 const links=new T.InstancedMesh(new T.TorusGeometry(.024,.006,5,10),nickel,512);
 links.frustumCulled=false;links.instanceMatrix.setUsage(T.DynamicDrawUsage);
 group.add(links);
 const tip=new T.Group();group.add(tip);
 function part(geo,mat,z){
   const m=new T.Mesh(geo,mat);m.position.z=z;m.rotation.x=Math.PI/2;tip.add(m);return m
 }
 part(new T.CylinderGeometry(.058,.042,.27,10),dark,-.123);
 part(new T.CylinderGeometry(.076,.062,.042,12),nickel,-.099);
 part(new T.CylinderGeometry(.059,.059,.033,12),band,-.168);
 const claws=[];
 for(let j=0;j<3;j++){
   const hinge=new T.Group(),jaw=new T.Mesh(new T.ConeGeometry(.039,.195,5),nickel);
   hinge.rotation.z=j*Math.PI*2/3;hinge.position.z=-.105;
   jaw.position.y=.073;jaw.position.z=.034;hinge.add(jaw);tip.add(hinge);claws.push(jaw)
 }
 const start=new V(),end=new V(),delta=new V(),to=new V(),center=new V(),travel=new V(),norm=new V(),dir=new V(),scratch=new V();
 const temp=new T.Object3D();
 let nextScan=-1;
 function inspect(){
   camera.getWorldDirection(dir);
   const hit=trace(camera.position,dir,maxReach,s.lock);
   if(!hit||hit.distance<2.35||hit.type==='seal')return null;
   // Never lock onto breakable tanks or onto a sealed passage across a transition.
   if(vessels.probe(new T.Ray(camera.position,dir),hit.distance))return null;
   const point=camera.position.clone().addScaledVector(dir,hit.distance);
   if(point.y>(Math.abs(point.x)<30?13.3:16)||s.travel&&point.x*s.wing< -29.5)return null;
   if(s.gate&&s.gate.open&&s.t-s.gate.t<.94&&(point.x*s.gate.side-s.gate.x)*(s.p.x*s.gate.side-s.gate.x)<0)return null;
   return {point,len:hit.distance,normal:new V(hit.nx,hit.ny,hit.nz)}
 }
 function clear(){
   s.hook=null;group.visible=false;s.hookReady=false;nextScan=-1
 }
 function release(carry=true){
   if(!s.hook)return;
   clear();s.hookCD=.31;s.coast=carry?.67:0;sound.play('unhook')
 }
 function fire(){
   if(s.hook){release();return}
   if(s.hookCD>0||!s.alive)return;
   const a=inspect();
   if(!a){s.hookCD=.16;sound.play('dryHook');return}
   s.hook={point:a.point,normal:a.normal,length:a.len,age:0,flight:min(.195,.031+a.len/184),attached:false,stall:0};
   s.coast=s.dash=0;s.hookReady=false;group.visible=true;sound.play('hook')
 }
 function tick(dt,input){
   const h=s.hook;
   if(!h)return;
   h.age+=dt;
   if(h.age<h.flight)return;
   center.copy(s.p);center.y+=1.18;
   to.subVectors(h.point,center);
   const distance=to.length();
   if(distance<1.44||h.age>2.55){release();return}
   to.multiplyScalar(1/distance);
   if(!h.attached){
     h.attached=true;h.length=distance;
     fx.burst(h.point,'fire',8,h.normal);sound.play('clamp',h.point);
     if(h.point.y>s.p.y+.75&&s.grounded){s.v.y=max(s.v.y,4.42);s.grounded=false}
   }
   // A slack rope cannot push. The reel acts only on radial speed, leaving
   // the tangential component to gravity, strafing and the initial velocity.
   const v=s.v,radial=v.dot(to),speed=min(29,7+distance*2.45);
   const reel=min(speed,10+74*(h.age-h.flight));
   h.length=max(1.12,h.length-dt*reel);
   const pull=min(117,max(0,10.3*(reel-radial)+31*(distance-h.length)));
   v.addScaledVector(to,pull*dt);
   scratch.copy(input).addScaledVector(to,-input.dot(to));
   v.addScaledVector(scratch,dt*33).clampLength(0,36);
   if(h.age>h.flight+.14){
     const obstruction=trace(center,to,distance-.27,s.lock);
     if(obstruction||v.lengthSq()<2.6)h.stall+=dt;else h.stall=0;
     if(h.stall>.12)release()
   }
 }
 function draw(){
   if(!s.hook){
     group.visible=false;
     if(s.hookCD>0)s.hookReady=false;
     else if(s.t>=nextScan){s.hookReady=!!inspect();nextScan=s.t+.062}
     return
   }
   const h=s.hook;group.visible=true;
   start.set(-.267,-.258,-.558).applyQuaternion(camera.quaternion).add(camera.position);
   const a=min(1,h.age/h.flight);
   end.lerpVectors(start,h.point,a);
   delta.subVectors(end,start);const l=delta.length(),count=links.count=min(512,max(1,Math.ceil(l/.103)));
   const slack=min(.72,l*.03)*(h.attached?.125+.52*Math.exp(-12*(h.age-h.flight)):1-a);
   for(let i=0;i<count;i++){
     const u=(i+.5)/count;
     temp.position.copy(start).addScaledVector(delta,u);
     temp.position.y-=slack*4*u*(1-u);
     travel.copy(delta);travel.y-=slack*4*(1-2*u);travel.normalize();
     temp.quaternion.setFromUnitVectors(axis,travel);
     temp.rotateZ((i&1)*Math.PI/2+.24*sin(h.age*5));temp.rotateY(Math.PI/2);
     temp.scale.set(l/count/.045+1,1,1);
     temp.updateMatrix();links.setMatrixAt(i,temp.matrix)
   }
   links.instanceMatrix.needsUpdate=true;
   tip.position.copy(end);
   norm.copy(h.attached?h.normal:travel);if(h.attached)norm.negate();
   tip.quaternion.setFromUnitVectors(axis,norm);
   for(const jaw of claws)jaw.rotation.x=h.attached?.87:-.78
 }
 function warm(){
   group.visible=true;tip.position.set(0,1.34,7);temp.position.copy(tip.position);temp.updateMatrix();
   links.count=1;links.setMatrixAt(0,temp.matrix);links.instanceMatrix.needsUpdate=true
 }
 return {tick,fire,release,draw,clear,warm}
}
