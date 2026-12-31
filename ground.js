import * as T from 'three';
import {visitFloorFaces} from 'collision';

// A deck and the passage below it occupy the same XZ footprint. Pick the
// supporting surface first, then follow only edges that meet at both ends.
const faces=[];
// Crates stand on raised floors here, so the highest face has to come first.
export function survey(){
  faces.length=0;visitFloorFaces((box,top)=>faces.push({...box,height:(x,z)=>top(box,x,z)}));faces.sort((a,b)=>b.hi-a.hi)
}
const base={hi:0,height:()=>0};
function faceAt(x,z,y){
  for(const f of faces){
    if(x>=f.x0&&x<=f.x1&&z>=f.z0&&z<=f.z1&&(f.lo<0||y+.24>=f.lo))return f
  }
  return base
}
export function groundHeight(x,z,y){return faceAt(x,z,y).height(x,z)}

// Clearance includes the whole pickup footprint. A cell grows at distance
// and armor can turn a corner uphill as it spins. Never use the rail as
// ground, or snap a magnetized pickup onto an overhead gallery.
function pickupGrade(x,z){
  for(const f of faces)if(f.gradient&&x>=f.x0-.75&&x<=f.x1+.75&&z>=f.z0-.75&&z<=f.z1+.75)return f.gradient;
  return 0
}

export function pickupLift(type,x,z){
  const grade=pickupGrade(x,z);
  return (type==='ammo'?.54:.395)+.42*grade
}
// ammoCell expands its billboard at range. Bound the radius including the
// pulse, steepest slope, bottom of the bob and a little camera headroom.
export function cellLift(lift,distance){
  const radius=.307*1.019*Math.min(2.1,.94+.038*(distance+1));
  return Math.max(lift,.123+radius*1.09)
}
function divide(cuts,a,b){
  if(a>cuts[0]&&a<cuts[1]&&!cuts.includes(a))cuts.push(a);
  if(b>cuts[0]&&b<cuts[1]&&!cuts.includes(b))cuts.push(b)
}
const order=(a,b)=>a-b;
export function footprint(x,z,y,r){
  const support=faceAt(x,z,y),h=support.height(x,z);
  const xs=[x-r,x+r],zs=[z-r,z+r];
  for(const f of faces){
    if(f.x1<=x-r||f.x0>=x+r||f.z1<=z-r||f.z0>=z+r)continue;
    divide(xs,f.x0,f.x1);divide(zs,f.z0,f.z1);
    // The ramp of a door levels out inside its own block. The bend needs an edge there too.
    if(f.ramp)divide(f.ramp.across?xs:zs,f.ramp.from,f.ramp.to)
  }
  xs.sort(order);zs.sort(order);
  const nx=xs.length-1,nz=zs.length-1,grid=[],tiles=[];
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x0=xs[i],x1=xs[i+1],z0=zs[j],z1=zs[j+1];
    const face=faceAt((x0+x1)/2,(z0+z1)/2,support.hi);
    const tile={i,j,x0,x1,z0,z1,face,live:false};
    grid.push(tile);
    if(face===support&&x>=x0&&x<=x1&&z>=z0&&z<=z1){tile.live=true;tiles.push(tile)}
  }
  function join(a,b,x0,z0,x1,z1){
    if(b.live)return;
    const dx=Math.max(0,x0-x,x-x1),dz=Math.max(0,z0-z,z-z1);
    if(dx*dx+dz*dz>=r*r)return;
    if(Math.abs(a.face.height(x0,z0)-b.face.height(x0,z0))>.001||
       Math.abs(a.face.height(x1,z1)-b.face.height(x1,z1))>.001)return;
    b.live=true;tiles.push(b)
  }
  for(let k=0;k<tiles.length;k++){
    const a=tiles[k],{i,j,x0,x1,z0,z1}=a,n=j*nx+i;
    if(i>0)join(a,grid[n-1],x0,z0,x0,z1);
    if(i+1<nx)join(a,grid[n+1],x1,z0,x1,z1);
    if(j>0)join(a,grid[n-nx],x0,z0,x1,z0);
    if(j+1<nz)join(a,grid[n+nx],x0,z1,x1,z1)
  }
  function height(px,pz){
    for(const t of tiles)if(px>=t.x0&&px<=t.x1&&pz>=t.z0&&pz<=t.z1)return t.face.height(px,pz);
    return NaN
  }
  return {x,z,h,r,tiles,height}
}

// One quad per planar piece. Preserve the original horizontal UV projection,
// so the apparent radius agrees with the combat test even across a ramp lip.
// Grow only when a pooled mesh encounters more pieces than before.
export function groundBuffer(tinted=false){
  const geometry=new T.BufferGeometry();
  let capacity=0,cursor=0,pos,uv,color;
  function begin(count){
    cursor=0;
    if(count<=capacity)return;
    if(capacity)geometry.dispose();
    capacity=Math.max(4,count*2);
    pos=new T.BufferAttribute(new Float32Array(capacity*12),3);
    uv=new T.BufferAttribute(new Float32Array(capacity*8),2);
    geometry.setAttribute('position',pos);geometry.setAttribute('uv',uv);
    if(tinted){
      color=new T.BufferAttribute(new Float32Array(capacity*12),3);
      geometry.setAttribute('color',color)
    }
    const index=[];
    for(let i=0;i<capacity*4;i+=4)index.push(i,i+1,i+2,i+2,i+1,i+3);
    geometry.setIndex(index)
  }
  function write(patch,origin,lift,tint){
    const {x,z,r}=patch;
    for(const t of patch.tiles){
      for(let k=0;k<4;k++){
        const px=k&1?t.x1:t.x0,pz=k&2?t.z0:t.z1;
        pos.setXYZ(cursor,px-origin.x,t.face.height(px,pz)+lift-origin.y,pz-origin.z);
        uv.setXY(cursor,.5+(px-x)/(2*r),.5-(pz-z)/(2*r));
        if(tinted)color.setXYZ(cursor,tint.r,tint.g,tint.b);
        cursor++
      }
    }
  }
  function finish(){
    geometry.setDrawRange(0,cursor*1.5);
    if(!cursor)return;
    pos.needsUpdate=uv.needsUpdate=true;
    if(tinted)color.needsUpdate=true;
    geometry.computeBoundingSphere()
  }
  return {geometry,begin,write,finish}
}
