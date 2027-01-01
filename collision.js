// Standing bodies use a vertical capsule footprint and explicit sole/crown
// planes for stepping and headroom. World coordinates are metres, Y is up.
import {W,H} from 'atlas';
const {min,max,abs,sqrt,sign}=Math, skin=.0012,step=.295;
const clamp=(x,l,r)=>min(r,max(l,x));
export const boxes=[];
const world=[],bins=new Map(),gates=[];let pushed=null,storeys=false;
// Small things that rooms.js leaves on a floor. A boot steps up on them, and they stop no route.
export function litter(plan){for(const [x0,x1,z0,z1,hi] of plan.lumps)block(x0,x1,z0,z1,hi-.3,hi,'litter')}
// A shut door is one more solid. An open one sinks below the ground.
export function bar(){for(const {d,box} of gates){box.lo=d.shut?-4:-9;box.hi=d.shut?ROOF:-9}}
// What a blast took away is gone the same way, and comes back with the next visit.
export function fell(s,gone){s.box.lo=gone?-9:s.lo;s.box.hi=gone?-9:s.hi}
const ROOF=16.6;
function block(x0,x1,z0,z1,lo,hi,type='steel',ramp=null){
 // A ramp keeps its own line: height where it starts, rise per metre, and the two heights it stays between.
 const a={x0:min(x0,x1),x1:max(x0,x1),z0:min(z0,z1),z1:max(z0,z1),lo,hi,type,gradient:ramp?abs(ramp.slope):0,ramp,stamp:0};
 world.push(a);pushed=a;
 for(let i=Math.floor(a.x0/6);i<=Math.floor(a.x1/6);i++)
 for(let j=Math.floor(a.z0/6);j<=Math.floor(a.z1/6);j++){
   let key=i+64*j;
   if(!bins.has(key))bins.set(key,[]);
   bins.get(key).push(a)
 }
}
const cell=(x,z)=>Math.floor(x/6)+64*Math.floor(z/6);
const none=[];
// The whole level comes from atlas.js. Loading another one forgets the last.
export function load(plan){
 world.length=boxes.length=gates.length=0;bins.clear();storeys=!!plan.made;
 // A level put together by maze.js brings its floors, walls and ceilings as a list.
 if(storeys){
   for(const b of plan.boxes)block(...b);
   const d=plan.way;block(d.x0,d.x1,d.z0-.2,d.z1+.2,-4,ROOF,'gate');gates.push({d,box:pushed})
 }else{
 // Closed rooms: a floor of their own, a ceiling, and four walls with the openings left out.
 for(const r of plan.rooms.values()){
   if(!r.head)continue;const {x,z,hx,hz,y,head}=r,t=3;
   if(r.pit){
     // Two shallow steps down to the water. Each ring is one slab on every side.
     const {x0,x1,z0,z1,step:s}=r.pit,ring=(a,b,c,d,e,f,g,h,top)=>{block(a,b,c,g,-4,top,'deck');block(a,b,h,d,-4,top,'deck');block(a,e,g,h,-4,top,'deck');block(f,b,g,h,-4,top,'deck')};
     ring(x-hx,x+hx,z-hz,z+hz,x0,x1,z0,z1,y);ring(x0,x1,z0,z1,x0+1,x1-1,z0+1,z1-1,y-s);block(x0+1,x1-1,z0+1,z1-1,-4,y-2*s,'deck')
   }else if(y)block(x-hx,x+hx,z-hz,z+hz,-4,y,'deck');
   block(x-hx-1,x+hx+1,z-hz-1,z+hz+1,y+head,y+head+3,'roof');
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const cuts=r.doors.filter(d=>d.across===!!dx&&(dx?d.x-x:d.z-z)*(dx+dz)>0).map(d=>dx?[d.z0,d.z1]:[d.x0,d.x1]).sort((a,b)=>a[0]-b[0]);
     const mid=dx?z:x,half=(dx?hz:hx)+1;let from=mid-half;
     const wall=(a,b)=>{if(b-a<.02)return;const e=(dx?x+dx*hx:z+dz*hz),f=e+(dx+dz)*(dz?1.02:t);if(dx)block(e,f,a,b,-4,y+head+1,'wall');else block(a,b,e,f,-4,y+head+1,'wall')};
     for(const [a,b] of cuts){wall(from,a);from=b}wall(from,mid+half)
   }
 }
 for(const d of plan.doors){
   // Ramp and sill are one body, so nothing wide catches on the seam at the top.
   const {x0,x1,z0,z1,lb,top,ramp}=d;
   if(ramp){const {from}=ramp;if(ramp.across)block(from<0?from:x0,from<0?x1:from,z0,z1,-4,lb,'ramp',ramp);else{const s=Math.sign(ramp.to-from);block(x0,x1,from,s>0?z1:z0,-4,lb,'ramp',ramp)}}
   block(x0,x1,z0-.5,z1+.5,top,ROOF,'wall');
   const across=x1-x0>5&&Math.abs((x0+x1)/2)<34,cx=(x0+x1)/2,cz=(z0+z1)/2;
   if(across)block(Math.sign(cx)*30.1,Math.sign(cx)*36,z0-.2,z1+.2,-4,ROOF,'gate');else block(x0-.2,x1+.2,cz-Math.abs(z1-z0)/2,cz+Math.abs(z1-z0)/2,-4,ROOF,'gate');
   gates.push({d,box:pushed})
 }
 }
 bar();
 for(const s of plan.solids){
   block(s.x0,s.x1,s.z0,s.z1,s.lo,s.hi,'cover');s.box=pushed;
   if(s.type==='hatch')block(s.x0,s.x1,s.z-.15,s.z+.15,s.base+2.25,s.base+4.6,'cover')
 }
 for(const s of plan.relief)block(s.x0,s.x1,s.z0,s.z1,s.lo,s.hi,'cover');
 // The yard keeps the solids of the first map.
 for(const s of [-1,1]){
   block(-31,31,s*32.49,s*37,-4,26);
   for(const t of [-1,1]){
     block(s*28.76,s*33,t*20.49,t*34,-4,24);
     block(s*28.47,s*30,t*19.49,t*34,5.95,18);block(s*28.47,s*30,t*3.46,t*12.54,5.95,18);
     // Between the lanes the wall is solid all the way to the rooms behind it.
     block(s*28.82,s*36,t*3.1,t*12.81,-3,18);block(s*28.82,s*36,t*19.1,t*21,-3,18);
     // One of the four upper lanes is shut for good.
     if(s>0&&t<0)block(s*30,s*36,t*12.8,t*19.2,-3,18,'seal');
     else block(s*30,s*36,t*12.8,t*(t>0?14.2:13),-3,18);
     // The ramp runs on level for a step past its top. Two bodies meeting right at the crest stop
     // whoever is wide: its flank reaches the edge of the deck before its middle is up.
     block(s*20.89,s*30,t*4,t*18.4,-3,4.2,'deck');
     block(s*21,s*30,t*18.4,t*30,-3,4.2,'ramp',{across:false,from:t*30,to:t*20,base:0,slope:-t*.42,lo:0,hi:4.2});
     for(const z of [6,10,14,18]){
       if(z<12)block(s*20.98,s*21.32,t*z-1.96,t*z+1.96,4.2,5.046,'rail');
       else for(const u of [-1,1]){const post=t*z+u*1.811;block(s*21.003,s*21.297,post-.134,post+.134,4.2,5.046,'rail')}
     }
     boxes.push([s*10,t*10,2.15,1.77,2.45],[s*18,t*22,1.78,2.29,3.35])
   }
   block(s*30,s*36,-3.1,3.1,7.02,20,'roof')
 }
 block(-16.1,16.1,-38,-31.17,-4,23,'furnace')
}
const span=(x,z,a)=>x>=a.x0&&x<=a.x1&&z>=a.z0&&z<=a.z1;
const top=(a,x,z)=>a.ramp?clamp(a.ramp.base+((a.ramp.across?x:z)-a.ramp.from)*a.ramp.slope,a.ramp.lo,a.ramp.hi):a.hi;
// Projected effects share the collision surfaces, but not overhead steel or rails.
export function visitFloorFaces(visit){
 for(const a of world)if(a.type==='deck'||a.type==='ramp'||a.type==='platform'||a.type==='cover')visit(a,top)
}
// Read-only access for the experimental debris world. Keep the broad phase
// and the floor profile in one place; no second hand-authored map.
export function visitTankSolids(visit){
 for(const box of world)visit(box,top)
}
export function underpass(){return false}
export function floor(x,z,y=0){
 let h=0;
 for(const a of bins.get(cell(x,z))||none)if((a.hi<7||storeys&&(a.type==='deck'||a.type==='ramp'||a.type==='litter'||a.type==='cover'&&a.hi-a.lo<4.5))&&span(x,z,a)&&(a.lo<0||y+.24>=a.lo))h=max(h,top(a,x,z));
 return h
}
export function solid(x,y,z,lock=null){
 if(y<0||abs(z)>H/2||abs(x)>W/2)return true;
 for(const a of bins.get(cell(x,z))||none)if(y>=a.lo&&span(x,z,a)&&y<top(a,x,z))return true;
 return false
}
// Reuse a local shortlist across penetration, sweeps and floor/crown queries.
const candidates=[];let sweepId=0;
function gather(p,x,z,r){
 candidates.length=0;sweepId++;
 for(let i=Math.floor((min(x,p.x)-r)/6);i<=Math.floor((max(x,p.x)+r)/6);i++)
 for(let j=Math.floor((min(z,p.z)-r)/6);j<=Math.floor((max(z,p.z)+r)/6);j++)
 for(const a of bins.get(i+64*j)||none)if(a.stamp!==sweepId){a.stamp=sweepId;candidates.push(a)}
}
const d2=(x,z,a)=>(x-clamp(x,a.x0,a.x1))**2+(z-clamp(z,a.z0,a.z1))**2;
// Earliest hit on the four straight sides or the cylindrical corner arcs.
// The flat-side solution alone would snag a capsule moving around a pillar.
let first,nx,nz,depth;
function contact(t,x,z){
 if(t< -1e-7||t>first)return;
 first=max(0,t);nx=x;nz=z
}
function rounded(x,z,dx,dz,r,a){
 const {x0,x1,z0,z1}=a;
 if(max(x,x+dx)+r<x0||min(x,x+dx)-r>x1||max(z,z+dz)+r<z0||min(z,z+dz)-r>z1)return;
 const ax=x-clamp(x,x0,x1),az=z-clamp(z,z0,z1),l=ax*ax+az*az;
 if(l<r*r-1e-9){
   if(l>1e-14){
     const d=sqrt(l);if(r-d>depth){depth=r-d;nx=ax/d;nz=az/d}
   }else{
     const d=min(x-x0,x1-x,z-z0,z1-z);
     if(r+d>depth){
       depth=r+d;nx=d===x-x0?-1:d===x1-x?1:0;nz=nx?0:d===z-z0?-1:1;
     }
   }
   return
 }
 if(depth)return;
 if(abs(dx)>1e-9){
   const t=((dx>0?x0-r:x1+r)-x)/dx,h=z+dz*t;
   if(h>=z0&&h<=z1)contact(t,-sign(dx),0)
 }
 if(abs(dz)>1e-9){
   const t=((dz>0?z0-r:z1+r)-z)/dz,h=x+dx*t;
   if(h>=x0&&h<=x1)contact(t,0,-sign(dz))
 }
 const speed=dx*dx+dz*dz;if(speed<1e-14)return;
 for(let i=0;i<4;i++){
   const u=x-(i&1?x1:x0),v=z-(i&2?z1:z0);
   const b=u*dx+v*dz,det=b*b-speed*(u*u+v*v-r*r);
   if(b>=0||det<=0)continue;
   const t=(-b-sqrt(det))/speed;
   if(t< -1e-7||t>first)continue;
   const q=u+t*dx,w=v+t*dz;
   if(q*(i&1?1:-1)>=0&&w*(i&2?1:-1)>=0)contact(t,q/r,w/r)
 }
}
const stopBox={x0:0,x1:0,z0:-50,z1:50},tankBox={};
export function move(p,dx,dz,r,lock=null,height=1.81,tanks=null,velocity=null,climb=step){
 // Small slope intervals preserve a stable step height even for long test
 // sweeps. Every interval still uses continuous time of impact.
 const steps=max(1,Math.ceil(Math.hypot(dx,dz)/.34));
 let blocked=false;
 for(let s=0;s<steps;s++){
   const safeX=p.x,safeZ=p.z;
   let u=dx/steps,v=dz/steps;
   gather(p,p.x+u,p.z+v,r+.58);
   // On a drawn level a ramp ends right at the floor it leads to. Whoever climbs it may touch that floor
   // before the middle of the body is up, or a wide one would catch on the edge and never arrive.
   let crest=-1;if(storeys)for(const a of candidates)if(a.gradient&&span(p.x,p.z,a))crest=max(crest,a.hi);
   for(let i=0;i<8;i++){
     first=1;depth=0;nx=nz=0;
     for(const a of candidates){
       if(a.lo>=p.y+height-.0001||a.hi<=p.y+climb+.0001)continue;
       if(crest>=0&&a.type==='deck'&&abs(a.hi-crest)<.01&&a.hi<p.y+climb+.43*r+.05)continue;
       if(a.gradient){
         const dest=top(a,p.x+u,p.z+v);
         if(dest<=p.y+max(.145,climb)+.0001)continue
       }
       rounded(p.x,p.z,u,v,r,a)
     }
     if(lock!==null){
       if(!lock||lock<0){stopBox.x0=lock? -46.33:29.67;stopBox.x1=90;rounded(p.x,p.z,u,v,r,stopBox)}
       if(!lock||lock>0){stopBox.x0=-90;stopBox.x1=lock?46.33:-29.67;rounded(p.x,p.z,u,v,r,stopBox)}
     }
     if(tanks)for(const o of tanks)if(o.hp&&p.y<o.p.y+1.83&&p.y+height>o.p.y){
       tankBox.x0=tankBox.x1=o.p.x;tankBox.z0=tankBox.z1=o.p.z;
       rounded(p.x,p.z,u,v,r+.42,tankBox)
     }
     if(!depth){
       p.x+=u*first;p.z+=v*first;
       if(first>=1)break;
       u*=1-first;v*=1-first
     }
     blocked=true;
     p.x+=nx*(depth+skin);p.z+=nz*(depth+skin);
     const speed=min(0,u*nx+v*nz);u-=speed*nx;v-=speed*nz;
     if(velocity){
       const k=min(0,velocity.x*nx+velocity.z*nz);velocity.x-=k*nx;velocity.z-=k*nz
     }
   }
   if(climb>0){
     let lift=p.y;
     for(const a of candidates){
       const h=top(a,p.x,p.z);
       // The maximum rise in one sweep interval is .34 * .42 metres.
       // The sole must follow it even on the first frame of a jump.
       if(h<=lift||h>p.y+(a.gradient?max(.145,climb):climb)+.0001)continue;
       if(a.gradient?span(p.x,p.z,a):d2(p.x,p.z,a)<r*r-.00001)lift=h
     }
     if(lift>p.y){
       // Commit the horizontal step and its rise together. A girder above
       // the lip can prevent a legal rise even if the old crown cleared it.
       let blockedAbove=false;
       for(const a of candidates)if(a.lo>=p.y+height-.0001&&a.lo<lift+height&&d2(p.x,p.z,a)<r*r){blockedAbove=true;break}
       if(blockedAbove){
         p.x=safeX;p.z=safeZ;blocked=true
       }else p.y=lift
     }
   }
 }
 return blocked
}
// How far a circle has to shift to stand clear of every wall, machine and closed gate.
// Anything lower than `over` can be walked onto and does not count.
const spot={x:0,z:0};
export function clearance(x,y,z,r,height,over,lock,out){
 spot.x=x;spot.z=z;gather(spot,x,z,r+.3);
 for(let i=0;i<6;i++){
   first=1;depth=0;nx=nz=0;
   for(const a of candidates)if(a.lo<y+height-.0001&&top(a,spot.x,spot.z)>y+over)rounded(spot.x,spot.z,0,0,r,a);
   if(lock!==null){
     if(!lock||lock<0){stopBox.x0=lock? -46.33:29.67;stopBox.x1=90;rounded(spot.x,spot.z,0,0,r,stopBox)}
     if(!lock||lock>0){stopBox.x0=-90;stopBox.x1=lock?46.33:-29.67;rounded(spot.x,spot.z,0,0,r,stopBox)}
   }
   if(!depth)break;
   spot.x+=nx*(depth+skin);spot.z+=nz*(depth+skin)
 }
 out.x=spot.x-x;out.z=spot.z-z;
 return out
}
// Return -1 for a floor, +1 for a ceiling. Height sweeps test the full
// footprint so a straddled ledge cannot put the camera inside the slab.
export function vertical(p,dy,r,height,tanks=null,snap=0){
 gather(p,p.x,p.z,r);
 let ground=0,roof=abs(p.x)<30&&abs(p.z)<38?15.5:40;
 for(const a of candidates){
   if(d2(p.x,p.z,a)>=r*r-1e-7)continue;
   const h=top(a,p.x,p.z);
   if(a.lo>=p.y+height-.002)roof=min(roof,a.lo);
   if(h<=p.y+.002&&(!a.gradient||span(p.x,p.z,a)))ground=max(ground,h)
 }
 if(tanks)for(const o of tanks)if(o.hp&&p.y>=o.p.y+1.829&&(p.x-o.p.x)**2+(p.z-o.p.z)**2<(r+.42)**2)ground=max(ground,o.p.y+1.83);
 if(dy<=0&&p.y+dy<=ground+snap){p.y=ground;return -1}
 if(p.y+dy>roof-height){p.y=max(ground,roof-height);return 1}
 p.y+=dy;return 0
}
// Ray against the same map, including sloping planes. Returns a normal for
// the decal projector. Closed seals and the sky limit are never hookable.
export function trace(origin,dir,len,lock=null){
 let dist=len,hit=null,norm=0,slope=null;
 if(dir.y<-.000001&&origin.y/-dir.y<dist){dist=origin.y/-dir.y;hit='deck';norm=2}
 // Short projectile segments usually stay in one cell. Every solid touching
 // that cell is indexed there, including ramps and walls crossing a boundary.
 const start=cell(origin.x,origin.z);
 const local=dist<6&&start===cell(origin.x+dir.x*dist,origin.z+dir.z*dist);
 for(const a of local?(bins.get(start)||none):world){
   let enter=-1e8,leave=dist,axis=0;
   for(let k=0;k<3;k++){
     const x=k===0?origin.x:k===1?origin.y:origin.z,d=k===0?dir.x:k===1?dir.y:dir.z;
     const low=k===0?a.x0:k===1?a.lo:a.z0,high=k===0?a.x1:k===1?a.hi:a.z1;
     if(abs(d)<1e-8){if(x<low||x>high){leave=-1e9;break}continue}
     const near=((d>0?low:high)-x)/d,far=((d<0?low:high)-x)/d;
     if(near>enter){enter=near;axis=-sign(d)*(k+1)}
     leave=min(leave,far);if(leave<enter)break
   }
   if(enter>leave||leave<.0001)continue;
   if(a.gradient){
     // A ray can start inside the bounding box but above the inclined face.
     // Clip the forward interval against that face before rejecting self-hits.
     enter=max(0,enter);
     const f=t=>origin.y+dir.y*t-top(a,origin.x+dir.x*t,origin.z+dir.z*t);
     const h=f(enter),end=f(leave);if(h>0&&end>0)continue;
     if(h>0){enter+=h*(leave-enter)/(h-end);axis=2}
   }
   if(enter<.0001)continue;
   dist=enter;hit=a.type;norm=axis;slope=a.gradient&&axis===2?a:null
 }
 if(lock!==null&&abs(dir.x)>1e-7){
   const border=lock?sign(lock)*46.33:sign(dir.x)*29.67;
   const d=(border-origin.x)/dir.x;
   if(d>0&&d<dist){dist=d;hit='seal';norm=-sign(dir.x)}
 }
 if(!hit)return null;
 if(slope&&norm===2){
   const ny=1/sqrt(1+slope.gradient*slope.gradient);
   const g=slope.ramp.slope,k=slope.ramp.across?origin.x+dir.x*dist:origin.z+dir.z*dist,h=slope.ramp.base+(k-slope.ramp.from)*g;
   if(h<slope.ramp.lo||h>slope.ramp.hi)return {distance:dist,type:hit,nx:0,ny:1,nz:0};
   const nx=slope.ramp.across?-g*ny:0,nz=slope.ramp.across?0:-g*ny;
   return {distance:dist,type:hit,nx,ny,nz}
 }
 return {distance:dist,type:hit,nx:abs(norm)===1?sign(norm):0,ny:abs(norm)===2?sign(norm):0,nz:abs(norm)===3?sign(norm):0}
}
