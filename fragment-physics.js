// Only linked by --rapier. Units match collision.js: metres, Y up.
// Nothing in this world can drive players, hit tests, enemies or intact tanks.
import * as R from 'rapier';
import {visitTankSolids} from 'collision';

function addArena(world){
 const fixed=world.createRigidBody(R.RigidBodyDesc.fixed());
 const add=desc=>world.createCollider(desc.setFriction(.74).setRestitution(.15),fixed);
 add(R.ColliderDesc.cuboid(92,.5,47).setTranslation(0,-.5,0));
 visitTankSolids((box,top)=>{
   const {x0,x1,z0,z1,lo,hi,gradient}=box;
   if(!gradient){
     add(R.ColliderDesc.cuboid((x1-x0)/2,(hi-lo)/2,(z1-z0)/2)
       .setTranslation((x0+x1)/2,(lo+hi)/2,(z0+z1)/2));
     return
   }
   // Use the game's exact ramp heights, including mirrored vaults.
   const corners=[];
   for(const x of [x0,x1])for(const z of [z0,z1]){
     corners.push(x,lo,z,x,top(box,x,z),z)
   }
   add(R.ColliderDesc.convexHull(new Float32Array(corners)))
 })
}

// A thin oriented box for each curved shell, a cylinder for the dome and
// a smaller hub for the protruding manifold. Leave clearance at the seams.
function shapeFor(part){
 if(part.name==='Dome')return R.ColliderDesc.cylinder(.105,.395);
 if(part.name==='Manifold')return R.ColliderDesc.cylinder(.067,.21);
 const angle=Math.atan2(part.pivot[0],part.pivot[2]),s=Math.sin(angle),c=Math.cos(angle);
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
 for(const [x,y,z] of part.xyz){
   const u=c*x-s*z,v=s*x+c*z;
   x0=Math.min(x0,u);x1=Math.max(x1,u);
   y0=Math.min(y0,y);y1=Math.max(y1,y);
   z0=Math.min(z0,v);z1=Math.max(z1,v)
 }
 const u=(x0+x1)/2,v=(z0+z1)/2;
 return R.ColliderDesc.cuboid((x1-x0)*.42,(y1-y0)*.48,(z1-z0)*.41)
   .setTranslation(c*u+s*v,(y0+y1)/2,c*v-s*u)
   .setRotation({x:0,y:Math.sin(angle/2),z:0,w:Math.cos(angle/2)})
}

export function createFragmentPhysics(parts,targets){
 const world=new R.World({x:0,y:-22.6,z:0});
 addArena(world);
 // The number of tanks and pieces is fixed. Reuse the same handles for
 // repeated fights instead of building a rigid body during each explosion.
 const desc=R.RigidBodyDesc.dynamic().setAngularDamping(.55).setLinearDamping(.09)
   .setSoftCcdPrediction(.06);
 const bodies=[],shapes=new Map();
 // A piece owns a collider only while it is in play. Rapier 0.19 keeps the contacts of a
 // body that is disabled on the floor, and they push it through the air on its next flight.
 function rest(shape){
   const body=world.createRigidBody(desc);
   body.setEnabled(false);shapes.set(body,shape);bodies.push(body);
   return body
 }
 for(let i=0;i<parts.length;i++){
   if(parts[i].name==='Foot')continue;
   const shape=shapeFor(parts[i]).setRestitution(.27).setFriction(.68);
   for(const tank of targets)tank.parts[i].body=rest(shape)
 }
 // Loose shards, rubble and meat meet the arena and the tank panels, never each other.
 function adopt(pieces){
   for(const o of pieces)o.body=rest(R.ColliderDesc.cuboid(o.size.x,o.size.y,o.size.z)
     .setRestitution(.31).setFriction(.72).setCollisionGroups(0x00020001))
 }
 let active=0;
 function launch(a){
   const b=a.body;
   if(!b.isEnabled()){world.createCollider(shapes.get(b),b);b.setEnabled(true);active++}
   b.setTranslation(a.p,true);b.setRotation(a.q,true);
   b.setLinvel(a.v,true);b.setAngvel(a.spin,true)
 }
 function retire(b){
   world.removeCollider(b.collider(0),false);b.setEnabled(false);active--
 }
 function step(dt){
   if(!active||dt<=0)return;
   world.timestep=dt;
   world.step()
 }
 function read(a,expired){
   const b=a.body;
   if(expired){if(b.isEnabled())retire(b);return}
   // A sleeping panel may be woken by another panel.
   const sleeping=b.isSleeping();
   if(!sleeping||!a.done){
     a.p.copy(b.translation());
     a.q.copy(b.rotation()).normalize()
   }
   a.done=sleeping
 }
 function reset(){
   if(active)for(const b of bodies)if(b.isEnabled())retire(b)
 }
 return {adopt,launch,step,read,reset,dispose(){world.free()}}
}
