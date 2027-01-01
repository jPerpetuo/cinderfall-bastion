import {bestiary} from 'bestiary';
import {cast,createPlayer} from 'reaper';
import {bytes} from 'packed';
import {flay,kindle} from 'hide';
import {makeHover,ORB} from 'seer';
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
// The iron of the Warden lies over whole flesh, every plate an island of its own. So it can come off: each
// level of detail has further indices without it, and each plate is kept as a piece that can fall.
// 1 the arms, 2 the hips and the legs, 3 the collar, the cage and the helm. The gun and its hoses stay.
const STRAPS={'arm-1':1,'arm1':1,'elbow1':1,'clav-1':1,'clav1':1,hips:2,'thigh-1':2,thigh1:2,'shin-1':2,shin1:2,chest:3,neck:3,skull:3};
function islands(g,bones){
  const uv=g.attributes.uv,p=g.attributes.position,J=g.attributes.skinIndex,W=g.attributes.skinWeight,index=g.index.array,n=p.count;
  const rep=new Int32Array(n),seen=new Map(),up=Int32Array.from({length:n},(_,i)=>i),root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i};
  for(let i=0;i<n;i++){const k=p.getX(i)+','+p.getY(i)+','+p.getZ(i);if(!seen.has(k))seen.set(k,i);rep[i]=seen.get(k)}
  const metal=i=>uv.getX(i)<.5&&uv.getY(i)>=.5;
  for(let t=0;t<index.length;t+=3)if(metal(index[t]))for(let k=1;k<3;k++){const a=root(rep[index[t]]),b=root(rep[index[t+k]]);if(a!==b)up[a]=b}
  const found=new Map(),of=new Int32Array(index.length/3).fill(-1);
  for(let t=0;t<index.length;t+=3){
    if(!metal(index[t]))continue;const r=root(rep[index[t]]);of[t/3]=r;
    if(!found.has(r))found.set(r,{tris:[],weight:{},box:new T.Box3(),stage:0,bone:''});const o=found.get(r);o.tris.push(t);
    for(let k=0;k<3;k++){const i=index[t+k];o.box.expandByPoint(new V().fromBufferAttribute(p,i));for(let m=0;m<4;m++){const w=W.getComponent(i,m);if(w){const b=bones[J.getComponent(i,m)][0];o.weight[b]=(o.weight[b]||0)+w}}}
  }
  for(const o of found.values()){
    const [a,b]=Object.entries(o.weight).sort((a,b)=>b[1]-a[1]),all=Object.values(o.weight).reduce((x,y)=>x+y,0);
    // A hose hangs from three bones at once, a plate from one or two. What rides on the back is no armour.
    o.bone=a[0];if((a[1]+(b?.[1]||0))/all>.95&&o.box.max.z>-.30&&!(b&&/^(elbow-1|hand)/.test(b[0])))o.stage=STRAPS[a[0]]||0
  }
  return {of,found}
}
function unstrap(base,bones,anchors){
  base.bare=['opaque','medium','distant'].map(name=>{
    const g=base[name],{of,found}=islands(g,bones),index=g.index.array;
    if(name==='opaque')base.plates=pieces(g,found,anchors);
    return [1,2,3].map(stage=>{
      const left=[];for(let t=0;t<index.length;t+=3){const o=found.get(of[t/3]);if(!(o&&o.stage&&o.stage<=stage))left.push(index[t],index[t+1],index[t+2])}
      const out=new T.BufferGeometry();for(const k in g.attributes)out.setAttribute(k,g.attributes[k]);out.setIndex(left);out.boundingSphere=g.boundingSphere;return out
    })
  })
}
function pieces(g,found,anchors){
  const all=[...found.values()].filter(o=>o.stage),big=all.filter(o=>o.tris.length>90),at=new V();
  // Rivets go with the plate they hold.
  for(const o of all)if(!big.includes(o)){o.box.getCenter(at);let best=null,near=.16;for(const b of big){const d=b.box.distanceToPoint(at);if(d<near&&b.stage===o.stage){near=d;best=b}}if(best)best.tris.push(...o.tris)}
  return big.map(o=>{
    const map=new Map(),index=[],src=[];for(const t of o.tris)for(let k=0;k<3;k++){const i=g.index.array[t+k];if(!map.has(i)){map.set(i,src.length);src.push(i)}index.push(map.get(i))}
    const out=new T.BufferGeometry(),mid=o.box.getCenter(new V());
    for(const k of ['position','normal','color','uv']){const a=g.attributes[k],s=a.itemSize,data=new Float32Array(src.length*s);src.forEach((i,j)=>{for(let c=0;c<s;c++)data[j*s+c]=a.getComponent(i,c)-(k==='position'?mid.getComponent(c):0)});out.setAttribute(k,new T.BufferAttribute(data,s))}
    out.setIndex(index);const size=o.box.getSize(new V()),thick=Math.min(size.x,size.y,size.z);
    return {geometry:out,stage:o.stage,bone:o.bone,at:mid.clone().sub(anchors[o.bone]),thin:{axis:thick===size.x?new V(1,0,0):thick===size.y?new V(0,1,0):new V(0,0,1),thick},size:Math.cbrt(size.x*size.y*size.z)}
  })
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
  const base={root,opaque,medium,distant,emissive:cast[kind]?emissive:rounded(emissive)};
  if(kind==='titan')unstrap(base,(cast[kind]||source).bones,anchors);
  return base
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
export function makeFiend(kind='reaper',variant=0,size=1){
  if(kind!=='reaper')variant=0;
  const key=kind+variant;
  if(!cache.has(key))cache.set(key,build(kind,variant));
  const base=cache.get(key),root=base.root.clone();
  const huge=kind==='titan',ghost=kind==='seer',sy=huge?cast.titan.scale:ghost?.88:size,sx=huge?sy:ghost?.82:size*(variant===1?1.08:variant===2?.96:1);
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
    shader.uniforms.wounds={value:wounds};shader.uniforms.rise={value:rise};Object.assign(shader.uniforms,gaze);
    shader.vertexShader='varying vec3 anatomical;uniform float rise;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nanatomical=position-vec3(0.,rise,0.);');
    shader.fragmentShader='varying vec3 anatomical; uniform vec4 wounds[3],orb; uniform vec3 look; uniform float perfusion,glare;\n'+shader.fragmentShader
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
        // The Seer's eye. The model holds a plain ball: iris, vessels and light are drawn on it
        // here, around the direction it is looking at.
        if(orb.w>0.){
          vec3 ball=(anatomical-orb.xyz)/orb.w;float far=length(ball),onBall=1.-smoothstep(1.02,1.05,far);
          if(onBall>0.){
            ball/=far;vec3 ax=normalize(cross(vec3(0.,1.,0.),look)),ay=cross(look,ax);
            vec2 p=vec2(dot(ball,ax),dot(ball,ay));float r=length(p),turn=atan(p.y,p.x),ahead=step(0.,dot(ball,look));
            vec4 wetted=tissueAt(anatomical*7.,ball),veins=tissueAt(anatomical*4.3+.27,ball);
            float jag=(veins.r-.5)*.10+(wetted.g-.5)*.05;
            // Yellowed white, shot with blood that thickens towards the lids.
            float thread=1.-smoothstep(.0,.16,abs(veins.a+.35*(wetted.r-.5)-.5)),rim=smoothstep(.55,.98,r+jag);
            vec3 white=mix(vec3(.205,.150,.088),vec3(.125,.038,.024),clamp(rim+.55*(wetted.b-.35),0.,1.));
            white=mix(white,vec3(.15,.006,.004),clamp(thread*(.60+.4*rim)+.85*smoothstep(.74,1.0,r+jag),0.,1.));
            // Iris: torn fibres around a slit that opens as the light builds.
            float wide=.505,at=clamp(r/wide,0.,1.);
            float fibre=texture2D(tissueSet,vec2(turn*.95493+.02*sin(r*40.),r*.42)).g,band=texture2D(tissueSet,vec2(turn*.31831,r*.9+.4)).r;
            float open=.115+.10*min(1.,glare)+.03*fibre,slit=length(vec2(p.x/open,p.y/(.40+.05*band)));
            float pupil=1.-smoothstep(.82,1.08,slit),inIris=(1.-smoothstep(wide-.035,wide+.02,r+jag*.35))*ahead;
            vec3 iris=mix(vec3(.020,.004,.002),vec3(.165,.040,.010),fibre*(.35+.65*smoothstep(.2,.9,at)))*(.55+.6*band);
            iris*=1.-.85*smoothstep(.74,1.,at);
            vec3 eye=mix(white,mix(iris,vec3(.0015),pupil),inIris);
            float lidShade=smoothstep(1.12,.62,length((anatomical.xy-orb.xy)/orb.w)+.08*jag);
            diffuseColor.rgb=mix(diffuseColor.rgb,eye*(.25+.75*lidShade),onBall);
            roughnessFactor=mix(roughnessFactor,.07+.10*rim,onBall);metalnessFactor*=1.-onBall;
            normal=normalize(mix(normal,nonPerturbedNormal,onBall*.93));
            // The light sits behind the iris. It shows through the slit first, then along the fibres.
            float seep=exp(-max(0.,slit-.9)*3.4)*inIris,strand=fibre*fibre*(1.-.8*smoothstep(.72,1.,at))*inIris;
            float low=min(1.,glare),hard=max(0.,glare-1.);
            vec3 heat=vec3(1.9,.085,.012)*(pupil*inIris*(.10*low+2.*low*low)+seep*.55*low+strand*2.6*low*low);
            heat+=vec3(5.2,1.35,.33)*hard*(pupil*inIris*1.8+strand*1.4+seep*.8)+vec3(.55,.022,.006)*(low*low*.35+hard*.5)*(1.-inIris)*(1.-rim*.5);
            totalEmissiveRadiance+=heat*onBall*lidShade;
          }
          // Lids and bone around it catch the light.
          float near=1.-smoothstep(1.03,2.3,far);
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.6,.10,.02)*near*near*(1.-onBall)*(min(1.,glare)*glare*.8);
          // A burning eye also reddens the shoulders, the arms and the inside of the wings.
          vec3 away=anatomical-orb.xyz;
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.35,.07,.015)*glare*glare*(1.-onBall)*(.35+.65*smoothstep(-.35,.25,away.z))/(1.+9.*dot(away,away));
        }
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
  let fall=null,sink=0,level=0,bared=0;
  // Takes the iron off up to this stage and hands over the plates, each where it was on the body.
  function shed(stage){
    const out=[];if(!base.bare||stage<=bared)return out;root.updateMatrixWorld(true);
    for(const o of base.plates)if(o.stage>bared&&o.stage<=stage){
      const mesh=new T.Mesh(o.geometry.clone(),surf);mesh.name='Warden / plate';mesh.castShadow=mesh.receiveShadow=true;
      const at=o.at.clone();rig[o.bone].localToWorld(at);rig[o.bone].matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.position.copy(at);
      out.push({mesh,thin:{axis:o.thin.axis,thick:o.thin.thick*sy},size:o.size*sy})
    }
    bared=stage;opaque.geometry=base.bare[level][bared-1];return out
  }
  const {hips,chest,skull,jaw,spine,tail,heart,viscera}=rig;
  const sides=[1,-1].map(s=>({s,arm:rig['arm'+s],elbow:rig['elbow'+s],hand:rig['hand'+s],
      graft:rig['graft'+s],wing:rig['wing'+s],claws:rig['claws'+s],
      thigh:rig['thigh'+s],shin:rig['shin'+s],paw:rig['paw'+s]}));
  root.scale.set(sx,sy,sx);
  let gait=0,opening=0;
  const feet=ghost?[]:[new V(),new V()];
  if(!ghost)for(const leg of sides){
    if(cast[kind]?.scale)leg.hock=rig['hock'+leg.s];
    else leg.solve=legSolver(hips,leg);
    leg.lift=leg.pitch=leg.roll=0;
  }
  const previous=new V(),velocity=new V(),delta=new V();
  let firstFrame=true,previousYaw=0,bank=0,lastFoot=-1,interval=0,plantedIndex=ghost?-1:0;
  let pace=0,air=0,landing=0,fallSpeed=0,gazeX=0,gazeY=0;
  let sideways=0;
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
  // The Seer has no clips. seer.js flies it and turns its eye.
  const flight=ghost?makeHover(rig,root):null,gaze={orb:{value:new T.Vector4(...(ghost?ORB:[0,0,0,0]))},look:{value:new V(0,0,1)},glare:{value:0}};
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
    if(radius>17.2)level=2;
    else if(radius<6.9)level=0;
    else if(radius>7.8&&radius<15.1||level===0&&radius>7.8||level===2&&radius<15.1)level=1;
    opaque.geometry=bared?base.bare[level][bared-1]:level===2?base.distant:level?base.medium:base.opaque;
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
      emissive.visible=elapsed<1.22;if(flight)gaze.glare.value=flight.fade(dt);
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
    const t=time+seed,a=clamp(attack);
    const action=state.action || '';
    const sweep=action==='sweep', lunge=action==='charge', jump=action==='leap',
      crush=action==='slam';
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
      sideways+=(lateral-sideways)*damping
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
    const focus=1-.7*strike;
    const yawError=(state.targetYaw??yaw)-yaw;
    const seekYaw=limit(Math.atan2(sin(yawError),cos(yawError)),.57)*focus;
    const seekPitch=state.targetY==null?0:limit(Math.atan2(pos.y+2.57*sy-state.targetY,Math.max(1.5,distance)),.55)*focus;
    gazeY+=(seekYaw-gazeY)*(1-Math.exp(-dt*15));
    gazeX+=(seekPitch-gazeX)*(1-Math.exp(-dt*11));
    if(play){firstFrame=false;return animate(dt,state,reset,damping,offFloor)}
    const {pulse,draw,burn}=flight.hover(dt,{t,pos,yaw,velocity,spin:turn,twist,backlash,hitBias,reset,seed},state);
    perfusion.value=(pulse+.6*draw+.93*(state.open?1:0))*(1-.6*burn);
    gaze.look.value.copy(flight.look);gaze.glare.value=flight.glare;muzzle.copy(flight.muzzle);
    marker(weak.set(0,0,.091),heart);
    marker(head.set(0,.031,.097),skull);
    firstFrame=false;
    skin.emissive.setRGB(hurt*.163,hurt*.022,hurt*.007);
    opening+=((state.open?1:0)-opening)*(1-Math.exp(-dt*14));
    const intensity=(.80+.29*pulse+.75*draw+hurt*.51+1.1*opening)*(1-.62*burn);
    glow.color.setRGB(intensity,intensity*(1+.95*opening),intensity*(1+1.12*opening));
  }
  return {root,height,weak,head,muzzle,torso,belly,feet,eyes,get plantedIndex(){return plantedIndex},radius,coreRadius,headRadius,update,wound,shed,chest,dispose(){skeleton.dispose();skin.dispose();glow.dispose();}};
}
