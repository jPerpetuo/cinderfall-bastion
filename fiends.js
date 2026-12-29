import {bestiary} from 'bestiary';
import {cast,createPlayer} from 'reaper';
import {bytes} from 'packed';
import {flay,kindle} from 'hide';
import {device} from 'device';
import * as T from 'three';

// The pelt, calcified plates, foundry iron and black horn share a UV atlas.
// Blender-authored tissue and glowing organs share the character's bone palette.
const V = T.Vector3, PI = Math.PI, sin = Math.sin, cos = Math.cos;
const flesh=0, bone=1, iron=2, horn=3, heat=4;
const cache=new Map();
let surf,fire;
function materials(){
  if(surf) return;
  const n=512, w=2*n, rgb=new Uint8Array(w*w*4), packed=new Uint8Array(rgb.length),height=new Float32Array(w*w);
  const saturate=v=>Math.min(255,Math.max(0,v|0));
  let randSeed=952;
  function rnd(){randSeed=(Math.imul(1664525,randSeed)+1013904223)>>>0;return randSeed/4294967296;}
  const a=Float32Array.from({length:65536},rnd);
  function noise(u,v){
    const x=Math.floor(u),y=Math.floor(v),f=u-x,g=v-y;
    const at=(i,j)=>a[(i&255)+256*(j&255)];
    return (1-g)*((1-f)*at(x,y)+f*at(x+1,y))+g*((1-f)*at(x,y+1)+f*at(x+1,y+1));
  }
  for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    let u=(x%n)*.5,v=(y%n)*.5,m=(x>>9)+(y>>9)*2,k=y*w+x;
    let grain=rnd()-.5, broad=noise(x/81,y/67)-.5,warp=noise(u/21,v/23+32*m)-.5,
      micro=noise(x/6,y/7)-.5,rough,bump,val,metal,rust=0;
    const pore=noise(x*.49,y*.47)-.5;
    const ridge=noise((u+5*warp+10*broad)*.73,v/16)-.5;
    if(m===flesh){
      const capillary=Math.max(0,1-67*Math.abs(noise((x+3*micro+6*warp)/13,(y+5*warp)/18)-.54));
      const tear=Math.max(0,1-22*Math.abs(noise((x+5*warp)/16,(y+4*broad)/23)-.27-.053*micro));
      const islands=Math.min(1,Math.max(0,(warp+broad*.53+micro*.21+grain*.06-.055)*5.4));
      const fat=Math.min(1,Math.max(0,(noise((u+7*warp)/4,v/19)-.69+.11*pore)*7.5));
      const fibre=sin(.91*u+6*broad+11*warp+micro*1.45),vein=Math.max(0,1-21*Math.abs(broad+.27*warp+.07*micro));
      const duct=Math.max(0,1-88*Math.abs(warp+.074*micro+.054*ridge));
      val=177+53*ridge+77*micro+109*broad+grain*24+fibre*16-vein*87-duct*61-fat*39+islands*46-86*capillary-37*tear;
      rough=86+45*warp+68*micro+grain*13+ridge*18+fat*51+islands*27;metal=0;rust=41*vein+66*duct+51*warp+87*fat+15*tear-42*islands;
      bump=2.1*ridge+.67*micro+.32*pore+.07*grain+.19*fibre+.59*vein+.45*duct-.35*capillary+.47*fat-.51*tear+.63*islands;
    }else if(m===bone){
      const crack=Math.max(0,1-25*Math.abs(warp+.35*broad+.05*micro));
      const marrow=Math.min(1,Math.max(0,5*(broad-.31*warp+.25*micro+.17*grain-.16)));
      const stain=Math.min(1,Math.max(0,7*(warp+.38*broad+.39*micro+grain*.095-.257)));
      const pits=+ (pore+grain*.34>.421);
      val=187+grain*26+93*broad+37*ridge+71*micro-crack*95-marrow*42-stain*69-pits*64; rough=129+grain*41+61*micro-58*stain-53*marrow;
      bump=.69*ridge+.85*micro+.31*pore+.14*grain-.94*crack-.48*marrow+.27*stain-.58*pits;metal=6;
      rust=70*Math.max(0,warp+.29*micro)+27*crack+91*marrow+100*stain;
    }else if(m===iron){
      const cut=+ (noise(y*.82,x*.02)<.05 || noise((x+2*y)*.61,y*.04)>.96);
      const corrosion=Math.min(1,Math.max(0,5*(-warp-broad*.8-micro*.6-pore*.3-.325)));
      const blood=Math.min(1,Math.max(0,13*(noise((x+11*warp)/18,y/43)+micro*.29+broad*.33+grain*.061-.791)));
      rust=99*corrosion+118*blood;
      val=198+grain*44+37*ridge+48*warp+72*micro+cut*82-corrosion*44-blood*81;
      rough=102+39*grain+56*broad+55*micro-cut*46+corrosion*81-blood*62;metal=Math.max(0,205-corrosion*151-blood*192);
      bump=.33*ridge+.29*micro+.16*pore+.11*grain-.65*cut-.83*corrosion;
    }else{
      const ring=sin(v*.36+2*warp+ridge);
      val=182+47*grain+39*ridge+ring*21+39*micro;
      rough=94+34*ring+23*grain;metal=52;
      bump=.41*ridge+.25*micro+.12*grain+.36*ring;
    }
    rgb[4*k]=saturate(val+.17*rust);rgb[4*k+1]=saturate(val-.59*rust);rgb[4*k+2]=saturate(val-.8*rust);rgb[4*k+3]=255;
    packed[4*k]=255;packed[4*k+1]=saturate(rough);packed[4*k+2]=metal;packed[4*k+3]=255;
    height[k]=bump;
  }
  const normals=new Uint8Array(rgb.length);
  for(let y=1;y<w-1;y++) for(let x=1;x<w-1;x++){
    const k=y*w+x,dx=height[k-1]-height[k+1],dy=height[k-w]-height[k+w],s=127/Math.hypot(dx,dy,1);
    normals[k*4]=128+s*dx;normals[k*4+1]=128+s*dy;normals[k*4+2]=128+s;normals[k*4+3]=255;
  }
  function tex(arr){const t=new T.DataTexture(arr,w,w);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=16;t.needsUpdate=true;return t}
  let mr=tex(packed);
  surf=new T.MeshStandardMaterial({vertexColors:true,map:tex(rgb),roughness:1,metalness:1,roughnessMap:mr,metalnessMap:mr,normalMap:tex(normals),normalScale:new T.Vector2(.81,.81)});
  // Porous radiant tissue retains detail in the highlights.
  const flush=new Uint8Array(256*256*4);
  for(let i=0;i<256*256;i++){
    const x=i&255,y=i>>8,f=noise(x/37,y/37),g=noise(x/13+f*3,y/17),z=noise(x/4+g,y/6+f*3);
    const value=.45*f+.33*g+.22*z;
    const veins=Math.max(0,1-23*Math.abs(value-.412));
    const a=4*i;
    flush[a]=saturate(91+209*value-veins*82);
    flush[a+1]=saturate(4+292*value-veins*104);
    flush[a+2]=saturate(350*value*value-veins*63);flush[a+3]=255;
  }
  const glowMap=new T.DataTexture(flush,256,256);
  glowMap.magFilter=T.LinearFilter;glowMap.minFilter=T.LinearMipmapLinearFilter;glowMap.generateMipmaps=true;glowMap.needsUpdate=true;
  fire=new T.MeshBasicMaterial({vertexColors:true,map:glowMap});
}
// Import the Blender armature in bind order. Bone traversal order changes
// when a branch is added, so the bind list itself indexes the skin palette.
const linear=Float32Array.from({length:256},(_,i)=>{const s=i/255;return s<.04045?s/12.92:((s+.055)/1.055)**2.4});
// Reaper strains share topology, UVs, joint indices and weights.
const skinBuffers=new WeakMap();
function surface(data,variant,hot,skin4){
  const p=bytes(data[0],Int16Array),tint=bytes(data[1],Uint8Array),uv=bytes(data[2],Uint16Array),weight=skinBuffers.has(data)?null:bytes(skin4||data[3],Uint8Array);
  const n=p.length/3,xyz=new Float32Array(p.length),color=new Float32Array(p.length);
  const shared=skinBuffers.get(data);
  const joints=shared?null:new Uint16Array(4*n),influence=shared?null:new Float32Array(4*n);
  const burned=variant===1,pale=variant===2;
  for(let i=0;i<n;i++){
    const j=3*i,k=4*i;
    const x=p[j]/8000,y=p[j+1]/8000,z=p[j+2]/8000;
    let a=x,b=y,c=z;
    const horn=Math.max(0,y-2.726)*smooth((Math.abs(x)-.134)/.123);
    if(burned){
      // Broader cranium and heavy forward-curved, broken horns.
      a*=1+.18*smooth((Math.abs(x)-.127)/.092)*smooth((y-2.671)/.187);
      c+=.92*horn;b-=horn*.24
    }else if(pale){
      // The ashen strain has a taller, swept-back crest and long antlers.
      a*=1-.25*smooth((y-2.698)/.245);
      b+=.071*smooth((y-2.691)/.31);
      c-=horn*.52
    }
    xyz[j]=a;xyz[j+1]=b;xyz[j+2]=c;
    const r=linear[tint[j]],g=linear[tint[j+1]],f=linear[tint[j+2]];
    if(hot){
      color[j]=r*2.95;color[j+1]=g*2.61;color[j+2]=f*2.42
    }else{
      color[j]=r*(burned?.68:pale?.96:.86);
      color[j+1]=g*(burned?.51:pale?1.27:.79);
      color[j+2]=f*(burned?.48:pale?1.42:.80)
    }
    if(!shared&&skin4){
      for(let m=0;m<4;m++){
        joints[k+m]=weight[8*i+m];influence[k+m]=weight[8*i+4+m]/255
      }
    }else if(!shared){
      joints[k]=weight[j];joints[k+1]=weight[j+1];
      influence[k+1]=weight[j+2]/255;influence[k]=1-influence[k+1]
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(shared?shared.index:new T.BufferAttribute(bytes(data[4],Uint16Array),1));
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  g.setAttribute('color',new T.BufferAttribute(color,3));
  if(!shared)skinBuffers.set(data,g);
  g.setAttribute('uv',shared?shared.attributes.uv:new T.BufferAttribute(uv,2,true));
  g.setAttribute('skinIndex',shared?shared.attributes.skinIndex:new T.BufferAttribute(joints,4));
  g.setAttribute('skinWeight',shared?shared.attributes.skinWeight:new T.BufferAttribute(influence,4));
  g.computeVertexNormals();g.computeBoundingSphere();
  return g
}
// Organs are packed with few triangles. Split each one in four and pull the new points towards
// the tangent planes of their neighbours, so the iris and the heart keep a round outline up close.
// The Reaper's and the Warden's organs come dense enough and stay exactly as packed.
function rounded(g){
  const index=g.index.array,names=Object.keys(g.attributes),n=g.attributes.position.count,edges=new Map(),pairs=[],tris=[];
  const mid=(a,b)=>{
    const key=a<b?a*65536+b:b*65536+a;
    let i=edges.get(key);
    if(i===undefined){edges.set(key,i=n+pairs.length);pairs.push([a,b])}
    return i
  };
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[index[i],index[i+1],index[i+2]],u=mid(a,b),v=mid(b,c),w=mid(c,a);
    tris.push(a,u,w,u,b,v,w,v,c,u,v,w)
  }
  const out=new T.BufferGeometry(),P=g.attributes.position.array,N=g.attributes.normal.array;
  for(const name of names){
    const src=g.attributes[name],k=src.itemSize,rigid=name==='skinIndex'||name==='skinWeight';
    const data=new src.array.constructor((n+pairs.length)*k);data.set(src.array);
    // A shared edge point follows one of its ends, blending palettes could mix bones.
    pairs.forEach(([a,b],i)=>{for(let j=0;j<k;j++)data[(n+i)*k+j]=rigid?src.array[a*k+j]:(src.array[a*k+j]+src.array[b*k+j])/2});
    out.setAttribute(name,new T.BufferAttribute(data,k,src.normalized))
  }
  const p=out.attributes.position.array;
  pairs.forEach(([a,b],i)=>{
    const m=(n+i)*3,A=a*3,B=b*3;let da=0,db=0,same=0;
    for(let j=0;j<3;j++){da+=(P[A+j]-p[m+j])*N[A+j];db+=(P[B+j]-p[m+j])*N[B+j];same+=N[A+j]*N[B+j]}
    const k=.31*smooth((same-.1)/.4);
    for(let j=0;j<3;j++)p[m+j]+=k*(da*N[A+j]+db*N[B+j])
  });
  out.setIndex(tris);out.computeVertexNormals();out.computeBoundingSphere();
  return out
}
function build(kind,variant){
  materials();
  const source=bestiary[kind],root=new T.Group(),anchors={},nodes={};
  root.name=kind;
  for(const [name,parent,x,y,z] of (cast[kind]||source).bones){
    const j=nodes[name]=new T.Bone();
    j.name=name;anchors[name]=new V(x*.001,y*.001,z*.001);
    j.position.copy(anchors[name]);
    if(parent)j.position.sub(anchors[parent]);
    (nodes[parent]||root).add(j)
  }
  const [opaque,medium,distant,emissive]=source.skins.map((d,i)=>surface(d,variant,i===3,cast[kind]?.skins?.[i]));
  return {root,opaque,medium,distant,emissive:cast[kind]?emissive:rounded(emissive)};
}

// Position-based articulated death simulation in local bind units. Each skeletal
// articulation retains its own velocity. Cross-links keep the shoulder girdle,
// rib cage, skull and pelvis rigid; limb bend limits allow twisting on impact.
function collapse(root,rig,sides,sy,sx,impulse,groundY,seed,momentum){
 const inv=new T.Quaternion().copy(root.quaternion).invert();
 const force=(impulse?.isVector3?impulse.clone():new V(.1,.2,-1)).applyQuaternion(inv).normalize();
 const particles=[],links=[],bones=[],lookup=new Map(),temp=new V();
 const ground=((groundY??0)-root.position.y)/sy,gravity=24/sy;
 const giant=root.name==='titan',ghost=root.name==='seer';
 const margins={hips:.241,chest:.25,arm:giant?.265:.214,skull:.224,jaw:.161,
   elbow:giant?.192:.14,hand:giant?.168:.129,shin:.177,paw:.117,thigh:.19,spine:.117,tail:.089,neck:.135,clav:.134,toe:.064};
 let elapsed=0,resting=0;
 function particle(p,r,invMass){
   let d=p.y-1,scale=(2.27+d*.74)/Math.sqrt(sy);
   const velocity=new V(force.x*scale+.24*sin(5*p.x+seed)*d,1.32+.48*cos(7*p.x)+force.y*scale,force.z*scale+.41*p.x);
   velocity.add(momentum);
   const a={p:p.clone(),r,w:invMass,prev:p.clone().addScaledVector(velocity,-1/100)};
   particles.push(a);return a;
 }
 function constraint(a,b,lo=1,hi=lo,stiff=1){
   let dist=a.p.distanceTo(b.p);
   if(dist<1e-5)return;
   links.push({a,b,lo:lo*dist,hi:hi*dist,k:stiff/(a.w+b.w)});
 }
 function traverse(o,p,q,prev){
   const first=o.name.replace(/-?\d+$/,'');
   const here=o.position.clone().applyQuaternion(q).add(p),orientation=q.clone().multiply(o.quaternion);
   const a=particle(here,margins[first]||.09,first==='chest'||first==='hips'?.62:1);
   if(prev)constraint(prev.a,a);
   const item={o,a,q:orientation,prev,first};
   bones.push(item);lookup.set(o,item);
   // Secondary articulation remains attached to the simulated weight-bearing bones.
   for(const c of o.children)if(c.isBone&&!/^(heart|viscera|wing|claws|graft|thumb|link|barrel)/.test(c.name))traverse(c,here,orientation,item);
 }
 traverse(rig.hips,new V(),new T.Quaternion(),null);
 const get=o=>lookup.get(o).a,hips=get(rig.hips),chest=get(rig.chest),skull=get(rig.skull);
 const [r,l]=sides;
 constraint(hips,skull,.8,1.08);constraint(get(r.arm),get(l.arm));
 constraint(skull,get(r.arm),.9,1.09);constraint(skull,get(l.arm),.9,1.09);
 if(r.thigh)constraint(get(r.thigh),get(l.thigh));
 for(const side of sides){
   const {arm,elbow,hand,thigh,shin,paw}=side;
   constraint(hips,get(arm));constraint(skull,get(elbow),.57,1.83,.7);
   constraint(get(arm),get(hand),.46,1.33);
   constraint(get(elbow),chest,.69,1.44);
   if(thigh){
     constraint(chest,get(thigh));constraint(get(thigh),get(paw),.43,1.12);
     constraint(hips,get(shin),.85,1.45);constraint(get(arm),get(thigh),.91,1.09);
     constraint(get(paw),get(shin));
   }
 }
 // Brace the center of mass across the whole thorax, including its back.
 constraint(get(r.arm),chest);constraint(get(l.arm),chest);
 constraint(get(r.arm),get(l.elbow),.74,1.53,.57);
 constraint(get(l.arm),get(r.elbow),.74,1.53,.57);
 let sternum,spine;
 const end=(item,v,rad)=>{
   let p=particle(v.applyQuaternion(item.q).add(item.a.p),rad,1.2);
   constraint(item.a,p);return p;
 };
 for(const item of bones){
   let other;
   const {o,a,first}=item,s=o.name.endsWith('-1')?-1:1;
   if(first==='skull'){
     other=end(item,new V(0,.044,.255),.119);
     constraint(other,chest,.83,1.16);
     constraint(other,get(rig.jaw),.89,1.09);
     for(let i of [-1,1]){
       const h=end(item,new V(i*(giant?.382:ghost?.233:.295),.408,giant?.195:-.17),.09);
       constraint(other,h);constraint(h,get(rig.jaw));
       constraint(h,get((i>0?r:l).arm),.82,1.13);
     }
   }else if(first==='jaw'){
     other=end(item,new V(0,-.113,.167),.103);
     constraint(other,skull,.93,1.05);
   }else if(first==='paw'){
     other=end(item,new V(.015*s,-.032,.288),.09);constraint(other,item.prev.a,.83,1.11);
     const heel=end(item,new V(.034*s,-.035,-.149),.091);
     constraint(heel,other);constraint(heel,item.prev.a,.83,1.11);
   }else if(first==='hand'){
     other=end(item,new V(-.026*s,-.269,.147),.131);constraint(other,item.prev.a,.71,1.15);
     if(ghost){
       const hook=end(item,new V(.088*s,-.55,.134),.094);
       constraint(hook,other);constraint(hook,item.prev.a,.66,1.18);
     }
   }else if(first==='toe')other=end(item,new V(.01*s,-.012,.11),.042);
   else if(first==='tail'&&o.children.length===0)other=end(item,root.name==='reaper'?new V(0,.05,-.12):new V(-.016,-.39,.09),.06);
   else other=get(o.children.find(c=>lookup.has(c)));
   if(first==='elbow'&&giant){
     // The right forearm is the gun. It keeps its whole length off the floor.
     if(s<0){
       const muzzle=end(item,new V().fromArray(cast.titan.sockets.muzzle,1).multiplyScalar(.92),.19);
       constraint(muzzle,other);constraint(muzzle,item.prev.a,.74,1.12);
     }
   }
   if(first==='chest'){
     const [up,behind,ahead]=root.name==='reaper'?[.194,-.269,.348]:giant?[.31,-.35,.42]:[.754,-.269,.348];
     const back=end(item,new V(0,up,behind),.149);
     spine=back;constraint(back,skull);constraint(back,get(r.arm));constraint(back,get(l.arm));
     const ribs=end(item,new V(0,up-.099,ahead),.132);
     sternum=ribs;constraint(ribs,hips,.94,1.07);constraint(back,hips,.94,1.07);
     constraint(ribs,skull);constraint(ribs,get(r.arm));constraint(ribs,get(l.arm));constraint(back,ribs);
     if(ghost)for(let i of [-1,1]){
       const wing=end(item,new V(i*1.23,1.38,-.421),.127);
       constraint(wing,back);constraint(wing,get((i>0?r:l).arm));constraint(wing,skull);
     }
   }
   item.target=other;
   item.original=other.p.clone().sub(a.p).normalize();
   item.world=new T.Quaternion();item.inverse=new T.Quaternion();
 }
 const ux=new V(),uy=new V(),uz=new V(),frame=new T.Matrix4();
 const chestTilt=new T.Quaternion().setFromAxisAngle(new V(1,0,0),-Math.atan2(.099,.617));
 function simulate(){
   let motion=0;
   for(const a of particles){
     temp.copy(a.p).sub(a.prev).multiplyScalar(.991);
     motion+=temp.lengthSq();
     a.prev.copy(a.p);a.p.add(temp);a.p.y-=gravity*.0001;
   }
   for(let pass=0;pass<6;pass++){
     for(let {a,b,lo,hi,k} of links){
       temp.subVectors(b.p,a.p);
       const d=temp.length();
       if(d<1e-6||d>=lo&&d<=hi)continue;
       const amount=k*(d-(d<lo?lo:hi))/d;
       a.p.addScaledVector(temp,a.w*amount);b.p.addScaledVector(temp,-b.w*amount)
     }
     for(let {p,prev,r} of particles){
       if(p.y>=ground+r)continue;
       p.y=ground+r;prev.y=p.y+Math.min(0,p.y-prev.y)*.06;
       prev.x+=(p.x-prev.x)*.16;prev.z+=(p.z-prev.z)*.16;
     }
   }
   resting=motion<.000022?resting+1:0;
 }
 return time=>{
   if(resting>=17)return;
   let steps=0;
   while(elapsed<time&&steps++<16){simulate();elapsed+=.01}
   for(const item of bones){
     const {o,a,target,world,original,q,prev}=item;
     if(o===rig.chest||o===rig.hips&&r.thigh){
       const pos=get(o===rig.chest?r.arm:r.thigh).p,neg=get(o===rig.chest?l.arm:l.thigh).p;
       ux.subVectors(pos,neg).normalize();
       if(o===rig.chest){
         uz.subVectors(sternum.p,spine.p);
         uy.crossVectors(uz,ux).normalize();uz.crossVectors(ux,uy);
         world.setFromRotationMatrix(frame.makeBasis(ux,uy,uz)).multiply(chestTilt);
       }else{
         uy.subVectors(chest.p,a.p);
         uz.crossVectors(ux,uy).normalize();uy.crossVectors(uz,ux);
         world.setFromRotationMatrix(frame.makeBasis(ux,uy,uz));
       }
     }else world.setFromUnitVectors(original,temp.subVectors(target.p,a.p).normalize()).multiply(q);
     item.inverse.copy(world).invert();
     o.position.copy(a.p);o.quaternion.copy(world);
     if(prev){
       o.position.sub(prev.a.p).applyQuaternion(prev.inverse);
       o.quaternion.premultiply(prev.inverse);
     }
   }
 }
}

const clamp=t=>Math.min(1,Math.max(0,t));
const smooth=t=>(t=clamp(t),t*t*(3-2*t));
const limit=(v,k)=>Math.max(-k,Math.min(k,v));
const windowed=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
const Q=T.Quaternion;

// Solve a leg using the imported bind vectors rather than an idealized
// planar skeleton. The knee pole faces forwards and slightly away from the
// midline, even when crossing a ramp diagonally or backpedalling.
function legSolver(hips,leg){
  const {thigh,shin,paw,s}=leg;
  const A=shin.position.length(),B=paw.position.length();
  const upper=shin.position.clone().normalize(),lower=paw.position.clone().normalize();
  const hip=new V(),axis=new V(),knee=new V(),ankle=new V(),pole=new V();
  const thighFrame=new Q(),shinFrame=new Q(),inv=new Q(),soleAngles=new T.Euler(0,0,0,'YXZ');
  return (x,y,z,pitch,yaw,roll,out,scale)=>{
    hip.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);
    axis.set(x,y,z).sub(hip);
    const length=axis.length();
    if(length<1e-7)axis.set(0,-1,0);else axis.multiplyScalar(1/length);
    // Ease towards full extension to avoid a one-frame knee snap at a ledge.
    const stiff=A+B-.053;
    const d=Math.max(.31,length<stiff?length:stiff+.051*(1-Math.exp((stiff-length)/.051)));
    const k=(A*A-B*B+d*d)/(2*d);
    pole.set(.179*s,0,1);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    knee.copy(axis).multiplyScalar(k).addScaledVector(pole,Math.sqrt(Math.max(0,A*A-k*k)));
    ankle.copy(axis).multiplyScalar(d);
    shinFrame.setFromUnitVectors(lower,axis.subVectors(ankle,knee).normalize());
    thighFrame.setFromUnitVectors(upper,knee.normalize());
    thigh.quaternion.copy(hips.quaternion).invert().multiply(thighFrame);
    shin.quaternion.copy(thighFrame).invert().multiply(shinFrame);
    paw.quaternion.setFromEuler(soleAngles.set(pitch,yaw,roll)).premultiply(inv.copy(shinFrame).invert());
    out.copy(hip).add(ankle);
    out.y-=.134;
    out.multiply(scale)
  }
}
export function makeFiend(kind='reaper',variant=0){
  if(kind!=='reaper')variant=0;
  const key=kind+variant;
  if(!cache.has(key))cache.set(key,build(kind,variant));
  const base=cache.get(key),root=base.root.clone();
  const huge=kind==='titan',ghost=kind==='seer',sy=huge?cast.titan.scale:ghost?.88:1,sx=huge?sy:ghost?.82:variant===1?1.08:variant===2?.96:1;
  const rig={},skin=surf.clone(),glow=fire.clone();
// Position the cuts in the undeformed skin coordinate system. The wounds
  // remain attached as the joints twist, clench and fold into a ragdoll.
  const wounds=Array.from({length:3},()=>new T.Vector4(0,-9,0,0));
  // The Warden stands taller on its hooves than the anatomy the shaders were drawn on.
  const rise=huge?.17:0;
  let woundIndex=0,twist=0,backlash=0;
  const localHit=new V(),hitBias=new V(),hitVelocity=new V();
  function wound(point,damage,core){
    localHit.copy(point).sub(root.position).applyAxisAngle(new V(0,1,0),-root.rotation.y).divide(root.scale);localHit.y-=rise;
    if(core)localHit.set(localHit.x*.84,1.996+.69*(localHit.y-1.996),.324);
    localHit.z=Math.min(localHit.y>2.35?(huge?.58:.421):huge?.40:.279,Math.max(huge?-.40:-.274,localHit.z));
    const torque=(localHit.x||.018)*Math.min(2.9,.83+.047*damage);
    twist=T.MathUtils.clamp(twist+torque,-.92,.92);
    backlash=Math.min(1,backlash+damage*(huge?.004:.021));
    // Distinct whiplash, shoulder and abdominal recoil. Bounded impulses
    // keep a point-blank group of pellets from unhinging the skeleton.
    const impulse=Math.min(1.35,damage*(huge?.008:.027));
    hitVelocity.x=limit(hitVelocity.x+impulse*(localHit.y>2.32?10:1.6),14);
    hitVelocity.y=limit(hitVelocity.y+impulse*limit(localHit.x*2.4,1)*10,15);
    hitVelocity.z=limit(hitVelocity.z+impulse*(localHit.y<1.74?9:core?6:1.5),10);
    const hit=wounds[woundIndex++%3];
    hit.set(localHit.x,localHit.y,localHit.z,.139+Math.min(.127,.0024*damage))
  }
  const perfusion={value:0};
  glow.onBeforeCompile=shader=>{
    shader.uniforms.rise={value:rise};
    shader.vertexShader='varying vec3 organPos;uniform float rise;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\norganPos=position-vec3(0.,rise,0.);');
    shader.fragmentShader='varying vec3 organPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 tissueUV=vec2(organPos.x+.23*organPos.z,organPos.y+.46*organPos.z);
      float vessels=texture2D(map,fract(tissueUV*2.7+vec2(.23,.58))).g;
      float crease=texture2D(map,fract(tissueUV*1.71+vessels*.13)).b;
      float core=1.-smoothstep(.19,.32,abs(organPos.y-2.));
      float heat=smoothstep(.21,.77,vessels*.57+.74*crease);
      diffuseColor.rgb*=mix(1.,.29+heat*1.11,core);
      diffuseColor.g+=core*heat*heat*.27;
    `);
    kindle(shader,'organPos',4.6)
  };
  glow.customProgramCacheKey=()=>'vascular-organ-2';
  skin.onBeforeCompile=shader=>{
    shader.uniforms.perfusion=perfusion;
    shader.uniforms.wounds={value:wounds};shader.uniforms.rise={value:rise};
    shader.vertexShader='varying vec3 anatomical;uniform float rise;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nanatomical=position-vec3(0.,rise,0.);');
    shader.fragmentShader='varying vec3 anatomical; uniform vec4 wounds[3]; uniform float perfusion;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        // Derive the tear film from the undistorted jaw volume. Shiny
        // connecting threads keep their material as the jaw opens.
        float dermis=float(vMapUv.x<.5&&vMapUv.y<.5);
        float mouthBand=(1.-smoothstep(.056,.088,abs(anatomical.y-2.472)))*
          (1.-smoothstep(.112,.155,abs(anatomical.x)))*smoothstep(.33,.414,anatomical.z);
        float tearFilm=mouthBand*(.41+.59*dermis);
        float ripped=0.,wetEdge=0.;
        if(wounds[0].w>0.){
          float r=0.;
          for(int k=0;k<3;k++){
            vec3 d=anatomical-wounds[k].xyz;
            d*=vec3(1.07,.92,.68);
            r=max(r,1.-length(d)/max(.001,wounds[k].w));
          }
          float crust=sampledDiffuseColor.r-.54;
          float split=r+crust*.86+.055*sin(dot(anatomical,vec3(91.,-48.,52.)));
          ripped=smoothstep(.21,.48,split)*smoothstep(.01,.15,r);
          wetEdge=smoothstep(.04,.26,split)*smoothstep(.0,.19,r);
          vec3 tissue=mix(vec3(.17,.006,.002),vec3(.026,.001,.002),smoothstep(.53,.68,split));
          tissue*=.76+crust*1.61;
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.74,.092,.071),wetEdge);
          diffuseColor.rgb=mix(diffuseColor.rgb,tissue,ripped);
        }`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.21,wetEdge);roughnessFactor=mix(roughnessFactor,.132,tearFilm);')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.-wetEdge;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        // Thick tissue absorbs light while thin membranes pick up red
        // backscatter. The blood supply pulses outward from the heart.
        vec3 radial=anatomical-vec3(.0,1.996,.339);
        float depth=dot(radial,radial*vec3(1.,1.35,2.2));
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float heartLight=exp(-depth*12.)*(.073+.171*perfusion);
        vec2 vesselUV=anatomical.xy*vec2(1.2,.72)+anatomical.z*vec2(.6,.4);
        vec2 vesselBand=texture2D(map,fract(vesselUV*.83)*.48+.009).rg;
        float capillary=smoothstep(.038,.155,vesselBand.r-vesselBand.g);
        float muscle=dermis*smoothstep(.014,.18,diffuseColor.r-diffuseColor.g);
        float vessel=muscle*capillary*exp(-depth*1.7);
        totalEmissiveRadiance+=vec3(1.,.067,.016)*(
          muscle*rim*.012+heartLight*(.24+.65*muscle)+vessel*(.023+.073*perfusion));
        totalEmissiveRadiance+=vec3(.162,.12,.096)*tearFilm*rim;
        // Reflected cool light from the firing line and warm ground light reveal
        // form even against the aperture. Use the deformed skin normals here.
        vec3 kilnKey=normalize(vec3(-.54,.61,.73));
        vec3 floorFill=normalize(vec3(.6,-.7,.41));
        float high=pow(max(0.,.74*dot(normal,kilnKey)+.26),1.31);
        float low=max(.0,.71*dot(normal,floorFill)+.29);
        float cranium=smoothstep(2.25,2.51,anatomical.y);
        vec3 transmission=max(vec3(0.),diffuseColor.rgb);
        vec3 fibre=mix(transmission,sqrt(transmission),.34);
        vec3 skyKick=vec3(.47,.59,.76)*high;
        vec3 rustKick=vec3(.48,.172,.063)*low;
        float veinRelief=.57+.66*sampledDiffuseColor.g;
        // The lamps of each hall do the lighting. This only keeps the mass readable.
        totalEmissiveRadiance+=fibre*(skyKick+rustKick*.6+vec3(.05,.055,.062))*
             (.30+.16*cranium)*veinRelief*(1.-.72*hollow);
        float wetHighlight=pow(max(0.,dot(normal,normalize(kilnKey+normalize(vViewPosition)))),23.);
        totalEmissiveRadiance+=vec3(.030,.037,.046)*wetHighlight*(1.13-roughnessFactor);
        // A short-range fit to the red channel of a diffusion profile.
        // Thick muscle scatters mainly at the terminator. Thin torn edges
        // transmit a second lobe from lights on the far side of the skin.
        float film = max(tearFilm,wetEdge);
        float thickness = clamp(.27 + .6 * sampledDiffuseColor.g - .32*film,.1,.87);
        vec3 scatterTint = vec3(.86,.114,.034)*sqrt(max(.0,diffuseColor.r))*
          (.087 + .04*perfusion)*max(muscle,film);
      `)
      .replace('#include <lights_fragment_begin>',T.ShaderChunk.lights_fragment_begin.replace(
          /RE_Direct\([^;]+;/g,call=>call+`
          {
            float cosine = dot(normal, directLight.direction);
            float edgeFlux = max(0.,1.-abs(cosine)*1.67);
            float trans = max(0.,-dot(geometryViewDir,directLight.direction + .31*normal));
            float back = trans*trans*trans*(1.-thickness)*(1.-thickness);
            reflectedLight.directDiffuse += directLight.color*scatterTint*(edgeFlux*edgeFlux+.67*back);
          }

      `));
    flay(shader,'anatomical')
  };

  root.traverse(o=>{if(o.isBone)rig[o.name]=o});
  const joints=(cast[kind]||bestiary[kind]).bones.map(row=>rig[row[0]]);
  root.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(joints);
  const opaque=new T.SkinnedMesh(base.opaque,skin),emissive=new T.SkinnedMesh(base.emissive,glow);
  for(const mesh of [opaque,emissive]){
    root.add(mesh);mesh.bind(skeleton,new T.Matrix4());
    mesh.boundingSphere=new T.Sphere(new V(0,1.53,0),2.78);
  }
  opaque.castShadow=opaque.receiveShadow=true;
  let fall=null,sink=0;
  const {hips,chest,skull,jaw,spine,tail,heart,viscera}=rig;
  const sides=[1,-1].map(s=>({s,arm:rig['arm'+s],elbow:rig['elbow'+s],hand:rig['hand'+s],
      graft:rig['graft'+s],wing:rig['wing'+s],claws:rig['claws'+s],
      thigh:rig['thigh'+s],shin:rig['shin'+s],paw:rig['paw'+s]}));
  root.scale.set(sx,sy,sx);
  let gait=0, brace=0, stagger=0, opening=0;
  const feet=ghost?[]:[new V(),new V()];
  if(!ghost)for(const leg of sides){
    if(cast[kind]?.scale)leg.hock=rig['hock'+leg.s];
    else leg.solve=legSolver(hips,leg);
    leg.anchor=new V();leg.locked=false;leg.lift=leg.pitch=leg.roll=leg.pivot=0;
  }
  const previous=new V(),velocity=new V(),delta=new V();
  let firstFrame=true,previousYaw=0,bank=0,lastFoot=-1,interval=0,plantedIndex=ghost?-1:0;
  let pace=0,air=0,landing=0,fallSpeed=0,gazeX=0,gazeY=0,afterSwing=0;
  let forward=1,sideways=0,lastAction='',lastAttack=0;
  const drag=[];
  // Delayed distal motion also blends interruptions into the next action.
  if(!cast[kind])for(const bone of joints){
    if(/^(thigh|paw|shin|heart)/.test(bone.name))continue;
    const rate=/^(hand|tail|claws)/.test(bone.name)?26:/^(elbow|wing|viscera)/.test(bone.name)?34:55;
    drag.push({bone,rate,q:new Q(),p:new V()});
  }
  // Hit volumes in metres. The Warden keeps the ones its fight was balanced on.
  const height=huge?4.8:2.84*sy,radius=huge?.884:.47*sx,coreRadius=huge?.404:.215*sx,headRadius=huge?.357:.19*sx;
  const weak=new V(0,1.996*sy,.34*sx),head=new V(0,2.611*sy,.291*sx);
  // Local weak spots follow the skinned pose. root.position and yaw are
  // intentionally applied in combat code, once, after root movement.
  function marker(v,bone){
    for(let b=bone;b!==root;b=b.parent)
      v.multiply(b.scale).applyQuaternion(b.quaternion).add(b.position);
    v.multiply(root.scale)
  }
  const character=cast[kind],play=character?createPlayer(joints,character):null;
  // Both eyes of the Warden in world space, for the light that trails behind them.
  const eyes=huge?[new V(),new V()]:null;
  const barrel=rig['barrel-1'],breech=barrel&&barrel.position.clone(),bore=huge&&new V().fromArray(character.sockets.bore);
  // Raise or lower a planted hoof under a goat leg. The clip already bent it, so only the
  // knee moves: two swings carry the hock to its new height and the cannon bone stays upright.
  const hipAt=new V(),kneeAt=new V(),hockAt=new V(),goal=new V(),upper=new V(),lower=new V(),bend=new V(),turned=new Q(),thighW=new Q(),shinW=new Q(),hockW=new Q(),pawW=new Q();
  function footing(leg){
    const {thigh,shin,hock,paw}=leg;
    hipAt.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);thighW.copy(hips.quaternion).multiply(thigh.quaternion);
    kneeAt.copy(shin.position).applyQuaternion(thighW).add(hipAt);shinW.copy(thighW).multiply(shin.quaternion);
    hockAt.copy(hock.position).applyQuaternion(shinW).add(kneeAt);hockW.copy(shinW).multiply(hock.quaternion);pawW.copy(hockW).multiply(paw.quaternion);
    upper.subVectors(kneeAt,hipAt);lower.subVectors(hockAt,kneeAt);
    const a=upper.length(),b=lower.length();
    goal.copy(hockAt);goal.y+=leg.lift;goal.sub(hipAt);
    const reach=Math.min(goal.length(),a+b-.01);goal.normalize();
    const along=(a*a-b*b+reach*reach)/(2*reach);
    bend.copy(upper).addScaledVector(goal,-upper.dot(goal)).normalize().multiplyScalar(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(goal,along);
    thighW.premultiply(turned.setFromUnitVectors(upper.normalize(),hockAt.copy(bend).normalize()));
    goal.multiplyScalar(reach).sub(bend).normalize();
    shinW.premultiply(turned.setFromUnitVectors(lower.normalize(),goal));
    thigh.quaternion.copy(hips.quaternion).invert().multiply(thighW);
    shin.quaternion.copy(thighW).invert().multiply(shinW);
    hock.quaternion.copy(shinW).invert().multiply(hockW);
    pawW.premultiply(turned.setFromEuler(angles.set(leg.pitch,0,leg.roll,'YXZ')));
    paw.quaternion.copy(hockW).invert().multiply(pawW)
  }
  const muzzle=new V(),torso=new V(),belly=new V();
  const footQ=new Q(),angles=new T.Euler(0,0,0,'YXZ');
  function plant(leg,out,floor,grounded,damping){
    const {paw}=leg,pos=root.position;
    marker(out.set(0,0,0),paw);
    const yaw=root.rotation.y,sn=sin(yaw),c=cos(yaw);
    let rise=0,pitch=0,roll=0;
    if(floor&&grounded){
      const x=pos.x+c*out.x+sn*out.z,z=pos.z+c*out.z-sn*out.x;
      const h=floor(x,z,pos.y),step=huge?.42:.24;
      if(Math.abs(h-pos.y)<.48){
        const front=floor(x+sn*step,z+c*step,pos.y)-h,right=floor(x+c*step,z-sn*step,pos.y)-h;
        const contact=1-smooth((out.y-(huge?.34:.15))/.31);
        rise=(h-pos.y)*contact;
        if(Math.abs(front)<.75*step)pitch=-Math.atan(front/step)*contact;
        if(Math.abs(right)<.75*step)roll=Math.atan(right/step)*contact
      }
    }
    leg.pitch+=(pitch-leg.pitch)*damping;leg.roll+=(roll-leg.roll)*damping;
    leg.lift+=((rise/sy)-leg.lift)*damping;
    if(leg.hock){
      if(grounded&&Math.abs(leg.lift)+Math.abs(leg.pitch)+Math.abs(leg.roll)>.001){footing(leg);out.y+=leg.lift*sy}
      out.y-=.18*sy
    }else if(grounded&&Math.abs(leg.lift)+Math.abs(leg.pitch)+Math.abs(leg.roll)>.001){
      footQ.copy(hips.quaternion).multiply(leg.thigh.quaternion).multiply(leg.shin.quaternion).multiply(paw.quaternion);
      angles.setFromQuaternion(footQ,'YXZ');
      leg.solve(out.x/sx,out.y/sy+leg.lift,out.z/sx,angles.x+leg.pitch,angles.y,angles.z+leg.roll,out,root.scale)
    }else out.y-=.134*sy
  }
  function animate(dt,state,reset,damping,offFloor){
    const {dead,hurt=0,open,guard}=state;
    const moving=pace>.12;
    const power=play(dt,state,(state.strideDistance??gait/PI*(huge?2.44:1.78))/character.clips.run.distance,moving);
    if(dead){
      const t=state.deathTime??dead*3.18;
      perfusion.value=Math.exp(-3.9*t);
      emissive.visible=t<1.4;
      opaque.boundingSphere.radius=emissive.boundingSphere.radius=5;
      hips.position.y-=(huge?1.1:.6)*smooth((dead-.92)/.08)
    }else{
      const aim=state.stagger?0:state.action?.42:1;
      rig.neck.rotation.y+=.45*aim*gazeY;skull.rotation.y+=.55*aim*gazeY;
      rig.neck.rotation.x+=.4*aim*gazeX;skull.rotation.x+=.6*aim*gazeX-hitBias.x;
      jaw.rotation.x+=.72*hitBias.x;
      chest.rotation.x+=.61*hitBias.z-.079*backlash;
      chest.rotation.y+=.34*hitBias.y+.23*twist;
      viscera.rotation.x-=.62*hitBias.z;
      if(!state.action){
        hips.rotation.z-=.085*bank+.08*sideways*pace;
        hips.rotation.y+=.19*sideways*pace;
        hips.position.y+=.07*air-.108*landing;
        rig.spine1.rotation.x+=.11*air+.075*landing
      }
      for(let i=0;i<2;i++)plant(sides[i],feet[i],state.floor,!offFloor,reset?1:damping);
      marker(weak.set(0,0,.091),heart);
      marker(huge?head.set(0,.04,.17):head.set(0,.031,.097),skull);
      marker(huge?torso.set(0,.16,.08):torso.set(0,0,.06),chest);
      marker(belly.set(0,0,.04),rig.spine1);
      if(barrel){
        // The barrel slams back into its sleeve with every shell and crawls out again.
        const shots=state.action==='volley'&&(state.enraged?character.clips.barrage:character.clips.volley).marks.shots;
        let slide=0;
        if(shots)for(const t of shots){const u=(state.attack||0)*(state.wind||1)-t;if(u>0)slide=Math.max(slide,Math.min(1,u*40)*Math.exp(-u*5.5))}
        barrel.position.copy(breech).addScaledVector(bore,-.15*slide);
        for(let i=0;i<2;i++)marker(eyes[i].set(i?-.088:.088,.038,.262),skull)
      }
      const socket=character.sockets.muzzle;
      marker(muzzle.fromArray(socket,1),rig[socket[0]]);
      opening+=((open?1:0)-opening)*damping;
      perfusion.value=power*(guard?.19:1)+.68*opening
    }
    skin.emissive.setRGB(hurt*.163,hurt*.022,hurt*.007);
    const intensity=dead?power*perfusion.value:power*(guard?.26:1)+.51*hurt+.82*opening;
    glow.color.setRGB(intensity,intensity*(1+.95*opening),intensity*(1+1.12*opening))
  }
  function update(dt,state){
    const {time=0,speed=0,attack=0,hurt=0,dead=0,seed=0,distance=0}=state;
    // Hysteresis prevents popping when circling a monster near an LOD boundary.
    const reach=distance/sy+(dead>.42?4:0),radius=device.lean?Math.max(8,reach*1.35):reach;
    if(radius>17.2)opaque.geometry=base.distant;
    else if(radius<6.9)opaque.geometry=base.opaque;
    else if(radius>7.8&&radius<15.1||opaque.geometry===base.opaque&&radius>7.8||opaque.geometry===base.distant&&radius<15.1)opaque.geometry=base.medium;
    if(dead>0){
      if(play&&state.flatDeath)return animate(dt,state,false,0,false);
      if(!fall){
        const carry=velocity.clone().applyQuaternion(root.quaternion.clone().invert()).divide(root.scale);
        carry.y=limit(carry.y,5);
        fall=collapse(root,rig,sides,sy,sx,state.impulse,state.groundY,seed,carry.clampLength(0,5.6));
        opaque.boundingSphere.radius=emissive.boundingSphere.radius=7;
      }
      const elapsed=state.deathTime??dead*2.75;
      hips.position.y+=sink;
      fall(elapsed);
      const flop=Math.exp(-3.9*elapsed),clench=Math.sin(19*elapsed)*flop;
      perfusion.value=flop;heart.scale.setScalar(.79+.21*flop);
      viscera.rotation.x=.43*clench-.17;
      for(const {s,wing,claws,graft} of sides){
        if(claws)claws.rotation.x=.24+.66*clench;
        if(wing)wing.rotation.z=s*(.86*(1-flop)+.24*clench);
        if(graft)graft.position.z=.127-.047*clench;
      }
      emissive.visible=elapsed<1.22;
      glow.color.setScalar(Math.exp(-5*elapsed));
      skin.emissive.setRGB(hurt*.43,hurt*.06,hurt*.01);
      if(dead>.92){
        const h=smooth((dead-.92)/.08);
        sink=h*.6;hips.position.y-=sink;
      }
      return;
    }
    twist*=Math.exp(-8.4*dt);
    backlash*=Math.exp(-6.7*dt);
    // Closed form of the underdamped response, independent of render rate.
    const omega=huge?17:23,dragRate=huge?10:13;
    const ring=sin(omega*dt)/omega,damp=Math.exp(-dragRate*dt),co=cos(omega*dt);
    delta.copy(hitBias);
    hitBias.multiplyScalar((co+dragRate*ring)*damp).addScaledVector(hitVelocity,ring*damp);
    hitVelocity.multiplyScalar((co-dragRate*ring)*damp)
      .addScaledVector(delta,-(omega*omega+dragRate*dragRate)*ring*damp);
    const t=time+seed,a=clamp(attack),twitch=sin(t*47)*hurt;
    const driveSide=sin(seed*1.35)<0?-1:1;
    const action=state.action || '';
    const sweep=action==='sweep', lunge=action==='charge', jump=action==='leap',
      crush=action==='slam', cast=action==='hex', volley=action==='volley';
    const wind=sweep?windowed(a,.019,.377,.451,.583):jump?windowed(a,.002,.143,.151,.256):lunge?windowed(a,.02,.29,.452,.524):
      windowed(a,0,.34,.394,.524);
    const strike=sweep?windowed(a,.422,.596,.651,.977):
      lunge?windowed(a,.41,.533,.852,1):jump||crush?windowed(a,.407,.532,.592,.91):
      windowed(a,.371,.535,.599,.825);
    const pos=root.position,yaw=root.rotation.y,c=cos(yaw),sn=sin(yaw),invDt=1/Math.max(.0001,dt);
    const damping=1-Math.exp(-dt*24);
    delta.subVectors(pos,previous);
    const reset=firstFrame||delta.lengthSq()>4||dt>.16;
    if(reset){delta.set(0,0,0);previousYaw=yaw;velocity.set(0,0,0)}
    previous.copy(pos);
    velocity.lerp(delta.multiplyScalar(invDt),damping);
    const turn=Math.atan2(sin(yaw-previousYaw),cos(yaw-previousYaw))*invDt;
    bank+=(limit(turn*.11,1)-bank)*(1-Math.exp(-dt*10));
    previousYaw=yaw;
    const speedXZ=Math.hypot(velocity.x,velocity.z);
    if(speedXZ>.23){
      const lateral=limit((velocity.x*c-velocity.z*sn)/speedXZ,.55);
      sideways+=(lateral-sideways)*damping;
      forward+=((velocity.z*c+velocity.x*sn)/speedXZ-forward)*damping
    }
    const vy=state.vy||0,soaring=jump&&a>=.19&&a<.55,offFloor=!ghost&&(soaring||vy!==0);
    if(!offFloor&&fallSpeed>5)landing=clamp((fallSpeed-4)/12);
    else landing*=Math.exp(-dt*10.5);
    fallSpeed=soaring?18:Math.max(0,-vy);
    air+=((offFloor?1:0)-air)*(1-Math.exp(-dt*(offFloor?18:42)));
    pace+=(clamp(speed)*(1-air)-pace)*(reset?1:1-Math.exp(-dt*(speed>pace?15:9)));
    // The step clock comes from distance actually travelled (including
    // collision response), so the heel and the impact sound land together.
    if(!ghost&&Number.isFinite(state.foot)){
      if(reset||lastFoot<0)interval=Math.max(.01,state.stepLength||1.78,state.foot);
      else if(state.foot>lastFoot+.001){plantedIndex=1-plantedIndex;interval=state.foot}
      lastFoot=state.foot;
      gait=(plantedIndex+clamp(1-lastFoot/interval))*PI;
    }else{
      gait+=dt*(huge?6.4:9.8)*pace;
      if(!ghost)plantedIndex=Math.floor(gait/PI)%2;
    }
    const cycle=gait,wave=cos(cycle-.17)*forward, stride=pace*(1-.52*strike*(lunge?0:1))*(1-air);
    const breath=sin(t*(huge?2.61:3.9)+.35*sin(t*1.41))*(1-pace*.57);
    const focus=1-.7*strike-.76*stagger;
    const yawError=(state.targetYaw??yaw)-yaw;
    const seekYaw=limit(Math.atan2(sin(yawError),cos(yawError)),.57)*focus;
    const seekPitch=state.targetY==null?0:limit(Math.atan2(pos.y+2.57*sy-state.targetY,Math.max(1.5,distance)),.55)*focus;
    gazeY+=(seekYaw-gazeY)*(1-Math.exp(-dt*15));
    gazeX+=(seekPitch-gazeX)*(1-Math.exp(-dt*11));
    if(play){firstFrame=false;return animate(dt,state,reset,damping,offFloor)}
    // The second rake lands very late. Let the return stroke carry through
    // the transition to recovery, even if the tick stepped over the key.
    if(lastAction==='sweep'&&lastAttack>.89&&action==='')afterSwing=.245;
    afterSwing=Math.max(0,afterSwing-dt);
    const counter=sweep?smooth((a-.863)/.159):smooth(afterSwing/.233);
    const lift=jump?windowed(a,.168,.312,.387,.525):0;
    lastAction=action;lastAttack=a;
    brace+=((state.guard||action==='guard'?1:0)-brace)*(1-Math.exp(-dt*19));
    stagger+=((state.stagger>0||action==='stagger'?1:0)-stagger)*(1-Math.exp(-dt*18));
    opening+=((state.open?1:0)-opening)*(1-Math.exp(-dt*14));
    const recoil=volley?windowed(a,.544,.588,.594,.705)+.68*windowed(a,.723,.754,.763,.842)+
      (state.enraged?.71*windowed(a,.846,.881,.898,.997):0):windowed(a,.547,.616,.649,.828);
    const pulse=Math.max(0,sin(8.3*t))**6+.31*Math.max(0,sin(8.3*t-1.88))**8;
    const torsion=.014*sin(t*5.13+seed)+.019*sin(cycle*2.1);
    chest.scale.set(1+.021*breath+.006*pulse,1,1+.038*breath+.014*pulse);
    // Valves contract before the heavy outer wall. Exposed intestine hangs
    // freely during an attack and whips through its rest position on recovery.
    perfusion.value=(pulse+.48*wind+.31*strike+.93*opening)*(1-.83*brace);
    const inflate=1+.3*opening-.28*brace;
    heart.scale.set((1+.107*pulse)*inflate,(1-.051*pulse)*inflate,(1+.137*pulse)*inflate);
    heart.position.z=.312+pulse*.017+.011*wind;
    viscera.rotation.set(.098*sin(cycle*2-.61)*stride+.162*wind-.313*strike+.12*recoil+.19*backlash,
      .071*sin(2.17*t),.083*sin(cycle-.52)*stride+.114*twist+.06*sin(3.9*t));
    const load=cos(cycle-.82),bob=(-.047*cos(2*cycle-1.58)-.057)*stride+.008*breath-.065*strike;
    hips.position.y=1.313+bob-.059*backlash-.024*wind-.156*landing-.069*counter;
    hips.position.z=-.083+.048*strike-.051*backlash+.055*counter;
    hips.position.x=ghost?.044*sin(t*2.4):.063*load*stride-.033*bank+driveSide*(.058*wind-.092*strike+.071*counter);
    hips.rotation.set(0,-.096*wave*stride,ghost?.071*sin(t*2.31):-.043*stride*load+torsion-.05*bank);
    chest.rotation.set(.096+.031*breath+.155*stride-.271*wind+.218*strike-.27*hurt+.17*landing,
      .21*wave*stride+(ghost?0:(huge?.21:.43)*(wind-strike))+.02*sin(2*t),.044*twitch-torsion*1.14+.033*stride*load);
    chest.rotation.y+=twist*.41+driveSide*(.11*wind-.19*strike);
    chest.rotation.x-=backlash*.168+.081*recoil;
    chest.rotation.z+=twist*.17+.09*driveSide*strike;
    skull.rotation.set(-.013-.092*stride+.16*wind-.18*strike+.033*sin(t*3.1)-.15*hurt,
      -.113*wave*stride+.033*sin(t*2.8),.058*sin(t*1.52)+twitch*.12);
    skull.rotation.z+=twist*.26+.079*driveSide*wind;
    skull.rotation.y-=twist*.17+.124*driveSide*(wind-strike);
    const pant=sin(t*(huge?3.26:4.13)-.41+.51*sin(t*2.84));
    jaw.rotation.set(.093+.066*pant+.017*sin(8*t)+.12*wind+.397*strike+.28*hurt,
      .024*breath+.037*twitch,.024*sin(1.93*t));
    skull.position.z=.255+.021*breath-.045*wind+.092*strike-.045*backlash;
    chest.position.z=.022+.014*breath;

    // Shift the mass before articulating the shoulders. Planting IK below
    // uses this displaced pelvis, so an attack has a visible load phase.
    hips.position.y-=.196*stagger+.107*brace;
    chest.rotation.x+=.18*brace-.21*opening+.27*stagger;
    skull.rotation.x+=.52*stagger+.14*brace;
    jaw.rotation.x+=.23*stagger;
    if(sweep){
      chest.rotation.y=driveSide*(.72*wind-.97*strike+.88*counter);
      skull.rotation.y=-chest.rotation.y*.64;
      hips.rotation.y=.24*chest.rotation.y;hips.position.y-=.102*wind;
    }else if(afterSwing){
      chest.rotation.y+=driveSide*.88*counter;
      skull.rotation.y-=driveSide*.53*counter
    }
    chest.rotation.x+=.192*counter;
    chest.rotation.z-=driveSide*.147*counter;
    jaw.rotation.x+=.31*counter;
    if(lunge){
      hips.position.y-=.184*wind+.117*strike;
      hips.position.z+=.12*strike-.13*wind;
      chest.rotation.x=.16+.39*wind+.35*strike;chest.rotation.y=.23*driveSide*(wind+strike);
      skull.rotation.x=-.66*chest.rotation.x;
    }
    if(jump || crush){
      hips.position.y-=(jump?.25:.12)*wind+.32*strike-.105*landing;
      hips.position.y-=(huge?.154:.068)*windowed(a,.47,.547,.565,.68);
      hips.position.z+=.11*strike-.05*wind;
      chest.rotation.x-=.18*wind-.33*strike-.25*lift;
      chest.rotation.y*=.23;
      chest.rotation.z*=.3;
      skull.rotation.x+=.12*wind-.16*strike;
    }
    if(cast || volley){
      chest.rotation.x+=.18*wind-.13*strike;
      chest.rotation.y=.16*driveSide*(wind-.64*strike)+.063*recoil;
      skull.rotation.x+=.15*wind-.26*strike;
    }
    const drift=limit((velocity.x*c-velocity.z*sn)*.21,1);
    const bankAngle=ghost?.34*drift+.19*bank:.118*bank+.075*drift;
    chest.rotation.z-=bankAngle;
    skull.rotation.y+=gazeY+.081*bank;
    skull.rotation.x+=gazeX-.069*landing;
    skull.rotation.z+=.71*bankAngle;
    skull.rotation.x-=hitBias.x;
    jaw.rotation.x+=.72*hitBias.x;
    chest.rotation.x+=.61*hitBias.z;
    chest.rotation.y+=.34*hitBias.y;
    viscera.rotation.x-=.62*hitBias.z;
    if(ghost){
      const rise=limit(velocity.y*.07,.34);
      chest.rotation.x+=rise-.114*recoil;
      spine.rotation.set(.235*sin(t*3)-rise,.09*cos(t*2),.22*sin(t*2.7)-.34*drift);
      tail.rotation.set(.42*sin(t*3-.5)-.25*strike,.102*cos(t*2.1)-.28*bank,.28*sin(t*2.7-.51)-.21*drift);
    }
    for(const p of sides){
      const {s,arm,elbow,hand,wing,graft,claws}=p;
      const drive=s*wave*stride;
      claws.rotation.set(.18+.107*sin(5*t+.94*s)+.13*drive+.46*wind-.35*strike+.27*backlash,
        -.061*s*wind,.057*s*cos(4*t));
      if(graft){
        graft.position.z=.127-.093*recoil;
        graft.rotation.set(.14*wind-.19*strike-.13*recoil,.062*s*sin(3*t-.6),s*(.11*wind-.064*recoil));
      }
      if(wing){
        const beat=3.41*t+.31*s+.17*sin(t*2);
        wing.rotation.set(.145*sin(beat)+.164*wind-.29*strike+.141*recoil,.096*s*sin(2.37*t)-.15*drift,
          s*(.185*cos(beat)-.165*wind+.29*strike+.23*backlash)+.23*drift);
      }
      if(ghost){
        arm.rotation.set(-.195+.12*sin(t*2+s)-.71*strike+.44*wind-.159*recoil,0,s*(.43+.102*sin(2.37*t)+.56*wind-.37*strike)+.183*drift);
        elbow.rotation.set(-.26-.19*cos(2.42*t)-.41*strike-.4*wind,s*(.13-.46*strike),s*(.07+.09*sin(t*2.3)));
      }else{
        const first=huge||s===driveSide;
        arm.rotation.set(.107+.638*drive+.071*sin(t*3.24+s)-(first?1.89:-.31)*wind-(first?1.3:.63)*strike,
          s*(.053+.3*wind-.38*strike),s*(.052+.09*pace+.041*breath+.61*wind-.12*strike));
        elbow.rotation.set(-.146-.19*Math.abs(drive)-.19*wind+.19*strike+.052*sin(cycle+.47*s),s*(-.14-.38*strike),s*(-.053-.12*wind));
        if(huge){
          // Brace the forearm grafts before the shot, then absorb the impulse.
          arm.rotation.x=.11+.39*drive-.59*wind-.86*strike-.19*recoil;
          elbow.rotation.x=-.166-.117*wind+.124*strike-.13*recoil;
          arm.rotation.z=s*(.09+.18*wind-.045*strike);
        }else{
          arm.rotation.z+=s*(.047*sin(cycle*2+.27*s)+.14*backlash);
          elbow.rotation.z+=s*(.092*sin(cycle-.49)+.12*backlash);
          elbow.rotation.x+=.118*sin(cycle+.63*s)*stride-.2*backlash;
        }
      }
      hand.rotation.set(.149*sin(4.4*t+s)+.13*drive-.31*wind+.12*strike,s*.06*cos(t*3+s),s*(.11-.09*strike));
    }
    // Counter-rotate through the joints. The committed part of a swing
    // follows its own trajectory, independent of enemy translation.
    for(const {s,arm,elbow,hand,claws,wing,graft} of sides){
      const focus=Math.min(1,wind+strike+lift), back=s===driveSide;
      if(sweep){
        arm.rotation.x+=(back?.52:.06)*wind+(back?.19:.61)*strike;
        arm.rotation.z+=s*(back?.36*wind+.29*strike:.62*strike);
        hand.rotation.y-=.38*s*strike;
      }
      // The opposite shoulder opens during the first hit and drives the
      // second rake. Do not return the arm to neutral at the recovery cut.
      if(counter>0){
        arm.rotation.x+=((back?.44:-1.05)-arm.rotation.x)*counter;
        arm.rotation.y+=s*(back?.3:-.63)*counter;
        arm.rotation.z+=s*(back?.84:.16)*counter;
        elbow.rotation.y-=s*.54*counter;
        elbow.rotation.x+=.28*counter;
        hand.rotation.y-=s*.48*counter;
        claws.rotation.x-=.43*counter
      }
      if(lunge || crush || jump){
        const overhead=crush||jump;
        const reach=overhead?-2.53*wind-2.76*lift-.54*strike:-.52*wind-(back?.9:-.18)*strike;
        arm.rotation.x+=(reach-arm.rotation.x)*focus;
        arm.rotation.y+=s*(.46*wind-.38*strike+.33*lift);
        arm.rotation.z+=(s*((overhead?.43:.18)*wind+.42*lift+.19*strike)-arm.rotation.z)*focus;
        elbow.rotation.x+=-.52*wind-.33*lift+(overhead?.66:-.13)*strike;
        hand.rotation.z+=s*.4*strike;
      }
      if(cast || volley){
        arm.rotation.z+=s*(cast?.62:.33)*wind;
        elbow.rotation.x-=.47*wind;
        if(wing)wing.rotation.z+=s*(-.27*wind+.21*strike);
        if(graft)graft.position.z-=.043*recoil;
      }
      const cross=brace*(1-stagger);
      arm.rotation.x+=(-.43-arm.rotation.x)*cross;
      arm.rotation.y+=(-s*.63-arm.rotation.y)*cross;
      arm.rotation.z+=(-s*.33-arm.rotation.z)*cross;
      elbow.rotation.x+=(-1.37-elbow.rotation.x)*cross;
      elbow.rotation.y+=(-s*.71-elbow.rotation.y)*cross;
      arm.rotation.z+=s*(.38*stagger+.45*opening);
      hand.rotation.x-=.47*stagger;
      claws.rotation.x+=.52*cross-.37*stagger;
      const kick=Math.max(0,s*hitBias.y)*(1-cross);
      arm.rotation.x+=kick;
      elbow.rotation.x-=.92*kick;
      hand.rotation.y+=s*.72*kick;
    }
    for(const {bone,rate,q,p} of drag){
      if(!reset){
        const keep=Math.exp(-dt*rate);
        bone.quaternion.slerp(q,keep);
        bone.position.lerp(p,keep)
      }
      p.copy(bone.position);q.copy(bone.quaternion)
    }
    firstFrame=false;
    // Resolve support after torso inertia so the foot stays in world space.
    // Each cycle has a short loaded stance, a toe roll, and a high return.
    // The Warden takes longer strides and the charge is a bounding sprint.
    if(!ghost)for(let i=0;i<2;i++){
      const leg=sides[i],{anchor,s}=leg;
      const ph=(cycle/PI+i)%2;
      const span=Math.max(.25,Math.min(.68,1.043*sx/(interval||(huge?2.44:1.78))));
      const u=clamp((ph-span)/(2-span)),swing=sin(PI*u);
      const liftOff=windowed(u,0,.27,.48,1);
      const travel=.49*pace*(ph<span?1-2*ph/span:-1+2*smooth(u)+.235*sin(PI*2*u+PI));
      const tumble=jump?lift:air,lead=s===driveSide;
      const raised=(.278+.053*pace)*swing*stride+(.26+(lead?.21:.04))*tumble;
      const pitch=.44*liftOff*stride-.14*windowed(u,.57,.83,.88,1)*stride+.32*tumble;
      let x=s*(.362+.044*pace+.064*brace+.08*stagger+.05*swing)+travel*sideways;
      let z=-.053+forward*travel+(lead?.28:-.31)*tumble+s*driveSide*.078*(1-pace);
      let toe=s*.093,push=0;
      // Take a short compensating step for a stationary pivot. The outer
      // leg crosses its turn limit first while the inner foot bears weight.
      if(reset||air>.1||pace>.31)leg.pivot=0;
      leg.pivot=Math.max(0,leg.pivot-dt*7.9);
      const planting=(ph<span||pace<.045)&&!offFloor&&!leg.pivot;
      if(planting){
        if(!leg.locked||reset){
          anchor.set(pos.x+(x*c+z*sn)*sx,0,pos.z+(z*c-x*sn)*sx);
          leg.heading=yaw;leg.locked=true
        }
        const dx=(anchor.x-pos.x)/sx,dz=(anchor.z-pos.z)/sx;
        const ax=dx*c-dz*sn,az=dz*c+dx*sn;
        // If the root pivots past the supporting foot, release it instead
        // of twisting the ankle through the knee or crossing the legs.
        const rotation=yaw-leg.heading;
        if(ax*s<.136||Math.abs(ax)>.708||Math.abs(az)>.659||Math.abs(rotation)>(rotation*s>0?.58:.97)){
          leg.locked=false;
          if(pace<.25&&!sides[1-i].pivot)leg.pivot=1;
        }else{x=ax;z=az;toe+=leg.heading-yaw}
      }else leg.locked=false;
      if(!reset&&!leg.locked){
        const blend=1-Math.exp(-dt*(20+26*u+35*air));
        x=leg.x+(x-leg.x)*blend;z=leg.z+(z-leg.z)*blend;
        toe=leg.toe+(toe-leg.toe)*blend
      }
      leg.x=x;leg.z=z;leg.toe=toe;
      let tilt=0,roll=0;
      if(state.floor&&!offFloor){
        const wx=pos.x+(x*c+z*sn)*sx,wz=pos.z+(z*c-x*sn)*sx;
        const floor=state.floor,H=floor(wx,wz,pos.y);
        if(Math.abs(H-pos.y)<.54*sy){
          push=(H-pos.y)/sy;
          const h=.31*sx,front=floor(wx+sn*h,wz+c*h,pos.y)-H,right=floor(wx+c*h,wz-sn*h,pos.y)-H;
          if(Math.abs(front)<.5*h)tilt=-Math.atan(front/(.31*sy));
          if(Math.abs(right)<.5*h)roll=Math.atan(right/(.31*sy))
        }
      }
      leg.pitch+=(tilt-leg.pitch)*(reset?1:damping);
      leg.roll+=(roll-leg.roll)*(reset?1:damping);
      leg.solve(x,.134+push+raised+.092*sin(PI*leg.pivot),z,pitch+leg.pitch,toe,leg.roll,feet[i],root.scale)
    }
    marker(weak.set(0,0,.091),heart);
    marker(head.set(0,.031,.097),skull);
    skin.emissive.setRGB(hurt*.163,hurt*.022,hurt*.007);
    const intensity=(.91+.29*pulse+wind*.89+strike*1.26+hurt*.51+1.35*opening)*(1-.86*brace);
    glow.color.setRGB(intensity,intensity*(1+.95*opening),intensity*(1+1.12*opening));

  }
  return {root,height,weak,head,muzzle,torso,belly,feet,eyes,get plantedIndex(){return plantedIndex},radius,coreRadius,headRadius,update,wound,dispose(){skeleton.dispose();skin.dispose();glow.dispose();}};
}
