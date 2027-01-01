// Plates that come off a body: real pieces of its armour, with weight. They fly, strike the floor and the
// walls, turn over and stay where they come to rest until the place is left behind.
import * as T from 'three';
import {floor,solid} from 'terrain';
const V=T.Vector3,{abs,min,max,hypot,exp}=Math,R=Math.random;
export function makeScrap(scene,hear=()=>{}){
 const list=[],way=new V(),turn=new T.Quaternion(),flat=new T.Quaternion(),face=new V(),up=new V(0,1,0);
 // `pieces` come from rig.shed(). `from` is the middle of the body: everything flies away from it.
 function toss(pieces,from,dir,force=1){
   for(const {mesh,thin,size} of pieces){
     way.copy(mesh.position).sub(from);way.y=0;way.normalize().multiplyScalar(2.6+2.4*R()).addScaledVector(dir,1.6);
     scene.add(mesh);
     list.push({mesh,thin,size,v:new V(way.x,3.4+3.2*R(),way.z).multiplyScalar(force),w:new V(R()-.5,R()-.5,R()-.5).multiplyScalar(13),rest:0,hits:0});
   }
   while(list.length>40)drop(0)
 }
 function drop(i){const {mesh}=list[i];scene.remove(mesh);mesh.geometry.dispose();list.splice(i,1)}
 function tick(dt){
   for(const o of list){
     if(o.rest>1)continue;
     const p=o.mesh.position,{v,w}=o;v.y-=19*dt;
     // The size of a plate across the floor, and how thick it lies.
     for(const k of ['x','z']){const was=p[k];p[k]+=v[k]*dt;if(solid(p.x,p.y+.1,p.z)){p[k]=was;v[k]*=-.36}}
     p.y+=v.y*dt;const ground=floor(p.x,p.z,p.y+.5)+o.thin.thick*.5+.012;
     if(p.y<=ground){
       const fall=-v.y;p.y=ground;v.y=fall>1.1?fall*.30:0;v.x*=.62;v.z*=.62;w.multiplyScalar(.52);
       if(fall>1.6&&o.hits++<3)hear(p,min(1,o.size*fall*.11),o.size)
       // On the floor it settles on its broad side.
       face.copy(o.thin.axis).applyQuaternion(o.mesh.quaternion);if(face.y<0)face.negate();
       flat.setFromUnitVectors(face,up);turn.identity().slerp(flat,1-exp(-dt*(fall<1.1?16:60)));o.mesh.quaternion.premultiply(turn);
       if(hypot(v.x,v.z)<.12&&face.y>.995&&!v.y)o.rest+=dt*4
     }
     const spin=w.length();if(spin>.05)o.mesh.quaternion.premultiply(turn.setFromAxisAngle(way.copy(w).divideScalar(spin),spin*dt));
     o.mesh.updateMatrixWorld()
   }
 }
 return {list,toss,tick,clear(){while(list.length)drop(0)}}
}
