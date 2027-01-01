// The view models are built in centimetres, with the breech at z=0.
// Each articulated assembly is batched down to one draw per surface type.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { device } from 'device';
// On a phone the whole weapon is a few centimetres of glass. Fewer sides, and bevels only where they show.
const facets=n=>device.handheld?Math.max(6,Math.round(n*.55)):n;

export function makeWeapons(scene, camera) {
  const V=T.Vector3, PI=Math.PI, H=PI/2, sides=[-1,1], clamp=T.MathUtils.clamp;
  let seed=998765;
  function rnd(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  const metal=0, rubber=1, light=2, paint=3;
  const steel=0x667380,gun=0x3d4955,black=0x17202b,shadow=0x0b0d11,ring=0x85949a,
    bronze=0xae733d,gold=0xe9b36a,red=0xa6341e,green=0x505944,ash=0xb0afa2,
    fire=new T.Color(5,0.12,0.003),hot=new T.Color(8,.7,0.02),ice=new T.Color(.72,.88,1.06),white=new T.Color(3.6,4.7,5.9);
  // Correlated grain, oil stains, polishing marks and directional scratches.
  const n=512, field=new Float32Array(n*n), cuts=new Float32Array(n*n);
  function noise(step,k){
    const size=n/step, f=Float32Array.from({length:size*size},()=>rnd()-.5);
    const at=(x,y)=>f[(x%size)+size*(y%size)];
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i/step,v=j/step,x=u|0,y=v|0,a=u-x,b=v-y;
      field[i+j*n]+=k*((at(x,y)*(1-a)+a*at(x+1,y))*(1-b)+(at(x,y+1)*(1-a)+a*at(x+1,y+1))*b);
    }
  }
  noise(128,94);noise(32,73);noise(8,47);noise(2,28);noise(1,41);
  const oxide=field.slice();
  for(let i=0;i<2580;i++){
    let x=rnd()*n,y=rnd()*n,a=rnd()<.6?PI*(rnd()-.5):.03*(rnd()-.5),l=rnd()**3*91+2;
    let v=rnd()*131-48;
    for(let j=0;j<l;j++){
      const index=(Math.floor(x)&511)+n*(Math.floor(y)&511);
      cuts[index]+=v*(1-j/l);
      field[index]+=cuts[index];
      x+=Math.cos(a);y+=Math.sin(a);
    }
  }
  // One coherent wear field drives reflected metal, grain, chipped edges,
  // pits and machining scratches. Leather gets its own crossed twill normal.
  function surface(fabric){
    const albedo=new Uint8Array(n*n*4),orm=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),height=new Float32Array(n*n);
    const u=x=>clamp(x|0,0,255);
    const lines=Float32Array.from({length:n},()=>rnd()-.5);
    for(let i=0;i<n*n;i++){
      const x=i&511,y=i>>9,q=i*4,g=rnd()-.5;
      const grind=lines[(x+Math.round(oxide[i]*.02))&511]*19;
      const pits=Math.max(0,-oxide[i]-47)*1.5;
      const chipped=Math.max(0,oxide[i]-42)*2;
      const oil=clamp((oxide[(i+2346)&262143]+14)/86,0,1);
      const fibre=Math.sin(Math.PI*(x+y)/3)*Math.cos(Math.PI*(x-y)/4);
      const surface=fabric?143+.65*oxide[i]+fibre*32:179+field[i]*.57+grind*.64+.19*cuts[i]-pits*.63;
      albedo[q]=u(surface+oil*5);
      albedo[q+1]=u(surface-oil*13);
      albedo[q+2]=u(surface-oil*30);
      albedo[q+3]=255;
      orm[q]=u(108+oxide[i]*1.94+g*30+chipped*.82+1.9*cuts[i]);
      orm[q+1]=u(fabric?210-fibre*16:153+g*17-.77*field[i]+pits*.59+oil*38);
      orm[q+2]=u(250-oil*59-pits);orm[q+3]=255;
      height[i]=fabric?fibre*.53+.18*g+oxide[i]*.005:
        g*.032+field[i]*.00094+grind*.00154-Math.abs(cuts[i])*.0035-pits*.0054;
    }
    for(let i=0;i<n*n;i++){
      let a=height[(i-1)&262143]-height[(i+1)&262143],b=height[(i-512)&262143]-height[(i+512)&262143],k=127/Math.hypot(a,b,1);
      const p=4*i;normal[p]=128+k*a;normal[p+1]=128+k*b;normal[p+2]=128+k;normal[p+3]=255;
    }
    const tex=d=>{const t=new T.DataTexture(d,n,n);
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;t.generateMipmaps=true;
      t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t};
    const roughnessMap=tex(orm);
    return {vertexColors:true,map:tex(albedo),normalMap:tex(normal),roughnessMap,metalnessMap:roughnessMap};
  }
  const shared=surface(false);
  const mats=[
    new T.MeshStandardMaterial({...shared,metalness:.88,roughness:.69}),
    new T.MeshStandardMaterial({...surface(true),metalness:.09,roughness:1}),
    // Tell-tales, toned down for a dark world.
    new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(.42,.42,.42)}),
    new T.MeshStandardMaterial({...shared,metalness:.46,roughness:.86})
  ];
  // Compact bind-space atlas. A maximal-coverage raster of the two assembled
  // weapons provides soft, directional contact occlusion under bolts and plates.
  const nx=80,ny=52,nz=148,voxels=new Uint8Array(nx*2*ny*nz);
  const cavity=new T.Data3DTexture(voxels,nx*2,ny,nz);
  cavity.format=T.RedFormat;cavity.minFilter=cavity.magFilter=T.LinearFilter;
  cavity.generateMipmaps=false;cavity.needsUpdate=true;
  function deposit(geo,owner){
    const attr=geo.attributes.bindPose.array,tri=geo.index.array;
    const X=new V(),Y=new V(),Z=new V(),a=new V(),b=new V(),c=new V();
    for(let i=0;i<tri.length;i+=3){
      X.fromArray(attr,tri[i]*3);Y.fromArray(attr,tri[i+1]*3);Z.fromArray(attr,tri[i+2]*3);
      const count=Math.min(76,Math.ceil(1.47*Math.max(X.distanceTo(Y),X.distanceTo(Z),Y.distanceTo(Z))));
      if(!count)continue;
      for(let j=0;j<=count;j++){
        a.lerpVectors(X,Y,j/count);b.lerpVectors(X,Z,j/count);
        const num=Math.max(1,Math.ceil(a.distanceTo(b)*1.54));
        for(let q=0;q<=num;q++){
          c.lerpVectors(a,b,q/num);
          let x=Math.floor(c.x*1.5+nx*.5),y=Math.floor(c.y*1.5+ny*.65),z=Math.floor(c.z*1.5+nz*.74);
          if(x>0&&x<nx-1&&y>0&&y<ny-1&&z>0&&z<nz-1)voxels[owner*nx+x+nx*2*(y+ny*z)]=255;
        }
      }
    }
  }
  // Pre-bake streaks and coalesced drops. One set of coordinates is shared by
  // the glove, sleeve, receiver and moving parts, even while the action cycles.
  function sprayMask(){
    const a=document.createElement('canvas');a.width=a.height=1024;
    const c=a.getContext('2d');c.fillStyle='black';c.fillRect(0,0,1024,1024);c.fillStyle='#fff';
    const drop=(x,y,w,d,r)=>{
      c.beginPath();c.ellipse(x,y,w,d,r,0,PI*2);c.fill();
    };
    for(let j=0;j<27;j++){
      const x=42+940*rnd(),y=63+854*rnd(),heading=-.12+rnd()*.53;
      let k=4.1+rnd()**2.5*19;
      drop(x,y,k*.63,k*1.08,heading);
      for(let i=0;i<94;i++){
        let u=(rnd()-.5)*2,v=(rnd()-.45)*2;
        let scale=.88+rnd()**4*k*.44;
        let dx=u*Math.abs(u)*k*4,dy=v*Math.abs(v)*k*7;
        drop(x+dx-dy*heading,y+dy,scale*.78,scale*(1.26+Math.abs(dy)*.017),heading+.63*u);
      }
      for(let i=0;i<5;i++){
        let dist=k*(.64+rnd()*1.44),x1=x+(rnd()-.5)*k*.64;
        drop(x1-heading*dist,y+dist*.8,k*.12,dist,heading+.06*rnd());
      }
    }
    for(let i=0;i<2200;i++)drop(rnd()*1024,rnd()*1024,.48+rnd(),.75+rnd()**4*4.21,rnd()*.46);
    const tex=new T.CanvasTexture(a);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=16;return tex;
  }
  const stains={value:sprayMask()},blood={value:new T.Vector3(0,0,0)},radiance={value:new T.Vector2()};
  for(const m of [metal,paint,rubber]){
    const material=mats[m];
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{cavity:{value:cavity},stains,blood,radiance});
      shader.vertexShader='attribute float edgeBias;attribute vec3 bindPose,bindN;attribute float batchId;varying float vEdgeBias; varying vec3 vBind,vOcc; varying float vOcclusion; uniform highp sampler3D cavity;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
         vEdgeBias=edgeBias;vBind=bindPose;
         vec3 r=bindPose*1.5+vec3(40.+80.*batchId,33.8,109.52);
         vec3 d=vec3(160.,52.,148.);
         float nearContact=texture(cavity,(r+bindN*1.27)/d).r;
         float farContact=texture(cavity,(r+bindN*2.32)/d).r;
         vOcclusion=1.-.44*nearContact-.23*farContact;
         vOcc=bindN;
        `);
      shader.fragmentShader='uniform sampler2D stains;uniform vec3 blood;uniform vec2 radiance;varying float vEdgeBias; varying float vOcclusion; varying vec3 vBind,vOcc;\n'+shader.fragmentShader
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          vec3 nBind=normalize(vOcc);
          vec2 uvW=vRoughnessMapUv;
          float abrasion=texelRoughness.r+.23*texture2D(roughnessMap,uvW*4.67).r;
          float edge=clamp(vEdgeBias,0.,1.);
          float exposed=smoothstep(1.09,1.34,abrasion+edge*.55);
          float burnished=smoothstep(.05,.93,edge)*.17;
          float soot=1.-smoothstep(.07,.44,abrasion);
          float brush=texture2D(roughnessMap,uvW*vec2(1.7,.081)).r-.49;
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-soot*.46),vec3(.387,.379,.354),min(1.,burnished+exposed*.72));
          roughnessFactor=clamp(mix(roughnessFactor,.242,exposed)+soot*.083+brush*.195-edge*.065,.18,.97);
          metalnessFactor=mix(metalnessFactor,.94,exposed);
          vec3 spr=vBind*.022;
          vec2 trail=vec2(spr.x+.25*spr.z,spr.z+.46*spr.y)+blood.xy;
          vec2 secondary=vec2(spr.x+.5*spr.y,spr.y-.48*spr.z)+blood.yx;
          float liquid=max(texture2D(stains,trail).r*(.22+.78*abs(nBind.y)),
            texture2D(stains,secondary*1.61).r*(1.-.38*abs(nBind.y)));
          liquid=max(liquid,texture2D(stains,trail*3.33+secondary*.51).r*.79);
          float soaked=max(0.,blood.z-1.),wet=smoothstep(.245-.235*soaked,.56-.38*soaked,liquid)*min(1.,blood.z)*mix(smoothstep(-.8,.1,nBind.y),1.,soaked);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.124,.0027,.002)*(.59+abrasion*.92),wet*.95);
          roughnessFactor=mix(roughnessFactor,.152,wet);
          metalnessFactor*=1.-wet*.91;
          diffuseColor.rgb*=vOcclusion;
        `)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          vec3 fromBarrel=vec3(abs(vBind.x)-3.47,vBind.y-4.8,max(abs(vBind.z+8.)-2.,0.));
          vec3 fromCore=vec3(vBind.xy-vec2(0.,6.2),max(abs(vBind.z+20.)-9.,0.));
          float thermal=radiance.x/(1.+dot(fromBarrel,fromBarrel));
          float electric=radiance.y/(1.+.34*dot(fromCore,fromCore));
          vec3 source=vec3(.47,.064,.005)*thermal+vec3(.27,.36,.5)*electric;
          totalEmissiveRadiance+=source*(.11+diffuseColor.rgb*1.9)*vOcclusion;
        `)
        .replace('#include <aomap_fragment>',`#include <aomap_fragment>
          reflectedLight.indirectSpecular*=vOcclusion;
          reflectedLight.indirectDiffuse*=mix(1.,vOcclusion,.32);
        `);
    };
    material.customProgramCacheKey=()=> 'basalt_finish_r8';
  }
  const group=(parent,x=0,y=0,z=0)=>{
    const v=new T.Group();parent.add(v);v.position.set(x,y,z);return v;
  };
  const cache=new Map();
  const get=(key,create)=>{
    if(!cache.has(key))cache.set(key,create());return cache.get(key);
  };
  const batches=new Map();
  const euler=new T.Euler(),pos=new V(),nor=new V(),color=new T.Color();
  function add(g,geo,c,x,y,z,rx=0,ry=0,rz=0,mat=metal,wear=false){
    if(!batches.has(g))batches.set(g,new Map());
    const parts=batches.get(g);
    if(!parts.has(mat))parts.set(mat,{p:[],n:[],uv:[],c:[],e:[],i:[]});
    const b=parts.get(mat),off=b.p.length/3,A=geo.attributes;
    euler.set(rx,ry,rz,'YXZ');color.set(c);
    const patina=mat===light?1:.85+rnd()*.23;
    const du=rnd(),dv=rnd();
    for(let j=0;j<A.position.count;j++){
      pos.fromBufferAttribute(A.position,j);nor.fromBufferAttribute(A.normal,j);
      const ax=Math.abs(nor.x),ay=Math.abs(nor.y),az=Math.abs(nor.z);
      const edge=A.edgeBias?A.edgeBias.getX(j):wear&&Math.max(ax,ay,az)<.963?.45+.55*rnd():0;
      b.e.push(edge);
      b.uv.push(du+(ax>=ay&&ax>az?pos.z:pos.x)*.034,dv+(ay>az&&ay>ax?pos.z:pos.y)*.034);
      pos.applyEuler(euler);nor.applyEuler(euler);
      b.p.push(pos.x+x,pos.y+y,pos.z+z);b.n.push(nor.x,nor.y,nor.z);
      const k=patina*(mat===light?1:1+Math.min(0,nor.y)*.32);
      b.c.push(color.r*k,color.g*k,color.b*k);
    }
    if(geo.index) for(const i of geo.index.array)b.i.push(off+i);
    else for(let i=0;i<A.position.count;i++)b.i.push(off+i);
  }
  function box(g,c,x,y,z,w,h,d,bevel=.1,mat=metal,rx=0,ry=0,rz=0){
    const geo=get([w,h,d,bevel].join(),()=>bevel>0&&!(device.handheld&&Math.max(w,h,d)<4.5)?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d));
    add(g,geo,c,x,y,z,rx,ry,rz,mat,bevel>0&&mat!==rubber&&mat!==light);
  }
  function tube(g,c,x,y,z,r,d,mat=metal,rx=0,ry=0,count=24,r2=r){
    count=facets(count);
    const geo=get('c'+[r,r2,d,count].join(),()=>new T.CylinderGeometry(r2,r,d,count).rotateX(H));
    add(g,geo,c,x,y,z,rx,ry,0,mat);
  }
  function arc(g,c,x,y,z,r,t,mat=metal,rx=0,ry=0){
    add(g,get('r'+[r,t].join(),()=>new T.TorusGeometry(r,t,facets(6),facets(28))),c,x,y,z,rx,ry,0,mat);
  }
  function hose(g,c,coords,r,mat=rubber){
    const curve=new T.CatmullRomCurve3(coords.map(a=>new V(...a)));
    add(g,new T.TubeGeometry(curve,Math.max(12,coords.length*5),r,facets(8),false),c,0,0,0,0,0,0,mat);
  }
  function screw(g,x,y,z,r=.42,rx=-H,ry=0){
    const dir=new V(0,0,1).applyEuler(new T.Euler(rx,ry,0,'YXZ'));
    for(const [c,h,k,count] of [[shadow,0,1.22,16],[ring,.06,.88,12],[black,.14,.51,6]]){
      tube(g,c,x+dir.x*h,y+dir.y*h,z+dir.z*h,r*k,.16,metal,rx,ry,count);
    }
  }
  // Draw a metal stamping between a sequence of sections: center X, center Y,
  // longitudinal position, half width, half height, corner truncation.
  // The wide faces stay flat; the shoulders and machined ends carry edge wear.
  function press(g,c,profiles,mat=metal){
    const p=[],n=[],e=[],idx=[];
    function face(a,b,c,d,shine){
      const first=p.length/3,ab=b.clone().sub(a),ac=c.clone().sub(a);
      const norm=ab.cross(ac).normalize();
      for(const v of d?[a,b,c,d]:[a,b,c]){p.push(v.x,v.y,v.z);n.push(norm.x,norm.y,norm.z);e.push(shine*(.55+rnd()*.45));}
      idx.push(first,first+1,first+2);
      if(d)idx.push(first,first+2,first+3);
    }
    let prev=null;
    for(let i=0;i<profiles.length;i++){
      const [x,y,z,w,h,k]=profiles[i],corner=Math.min(w*.92,h*.98,k);
      const outer=[[w-corner,h],[-w+corner,h],[-w,h-corner],[-w,-h+corner],[-w+corner,-h],[w-corner,-h],[w,-h+corner],[w,h-corner]].map(([u,v])=>new V(u+x,v+y,z));
      const loop=[];
      // Two narrow highlight strips turn each sharp stamping into a rolled edge.
      // Interpolate rings in section space so the fillets stay continuous.
      for(let j=0;j<8;j++){
        const v=outer[j],l=outer[(j+7)%8],r=outer[(j+1)%8];
        const offset=Math.min(.143,corner*.28,h*.188),A=v.clone().lerp(l,Math.min(.29,offset/v.distanceTo(l))),B=v.clone().lerp(r,Math.min(.29,offset/v.distanceTo(r)));
        loop.push(A,A.clone().lerp(B,.5).lerp(v,.5),B);
      }
      for(let j=0;j<24;j++){
        const l=(j+1)%24;
        if(prev)face(prev[j],prev[l],loop[l],loop[j],j%3<2?1.24:j%6===5?.26:i===1||i===profiles.length-1?.36:.028);
        if(i===0)face(new V(x,y,z),loop[l],loop[j],null,.16);
        if(i===profiles.length-1)face(new V(x,y,z),loop[j],loop[l],null,.26);
      }
      prev=loop;
    }
    const geo=new T.BufferGeometry();
    for(const [k,v,s] of [['position',p,3],['normal',n,3],['edgeBias',e,1]])geo.setAttribute(k,new T.Float32BufferAttribute(v,s));
    geo.setIndex(idx);add(g,geo,c,0,0,0,0,0,0,mat);
  }
  function pin(g,c,x,y,z,w,h,mat=metal){
    tube(g,c,x,y,z,w,h,mat,-H,0,16);
  }
  function socket(g,x,y,z,glow,r=.4){
    pin(g,shadow,x,y,z,r*1.35,.25);
    pin(g,steel,x,y+.14,z,r*1.15,.09);
    pin(g,glow,x,y+.205,z,r*.78,.08,light)
  }
  function knurl(g,x,y,z,r,len,col,count=16){
    const unit=get(['h',r,len,count].join(),()=>new T.CylinderGeometry(r,r,len,facets(count),1,true).rotateX(H));
    for(let j=0;j<4;j++)add(g,unit,j%2?black:col,x,y,z+j*len*1.01,0,0,0);
  }
  // Reverse-stenciled part numbers are drawn onto distinct plaques.
  function stencil(g,label,x,y,z,width,height,rx=-H,ry=0,col='#efdaba'){
    const cv=document.createElement('canvas');cv.width=512;cv.height=96;
    const ct=cv.getContext('2d');ct.fillStyle=col;ct.font='900 81px monospace';
    ct.textBaseline='middle';ct.textAlign='center';ct.fillText(label,256,51,507);
    ct.globalCompositeOperation='destination-out';ct.fillStyle='#0008';
    for(let i=0;i<4500;i++)ct.fillRect(rnd()*512,rnd()*96,1+rnd()*4,1+rnd()*2);
    const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=16;
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshStandardMaterial({map:tex,transparent:true,depthWrite:false,roughness:.59}));
    mesh.rotation.set(rx,ry,0,'YXZ');mesh.position.set(x,y,z);g.add(mesh);
  }
  function finish(){
    // Fold rigid child nodes into their nearest moving parent.
    const articulated=new Set([shotgun,plasma,...bare,...quick,...joints,barrel,pump,rotor,latch,meter,carrier,extractor,shutters,locks,...hammers,...rounds,...ejected,...gauges,...arms.flatMap(a=>[a.arm,a.thumb,a.tip,a.slider,...a.fingers].filter(o=>o.isObject3D)),...feed]);
    rig.updateMatrixWorld(true);fists.updateMatrixWorld(true);
    for(const [g,parts] of Array.from(batches)){
      if(articulated.has(g))continue;
      let owner=g.parent;
      while(!articulated.has(owner))owner=owner.parent;
      const relative=owner.matrixWorld.clone().invert().multiply(g.matrixWorld);
      if(!batches.has(owner))batches.set(owner,new Map());
      const combined=batches.get(owner);
      for(const [m,b] of parts){
        if(!combined.has(m))combined.set(m,{p:[],n:[],uv:[],c:[],e:[],i:[]});
        const dst=combined.get(m),offset=dst.p.length/3;
        for(let i=0;i<b.p.length;i+=3){
          pos.fromArray(b.p,i).applyMatrix4(relative);nor.fromArray(b.n,i).transformDirection(relative);
          dst.p.push(pos.x,pos.y,pos.z);dst.n.push(nor.x,nor.y,nor.z);
        }
        for(const i of b.i)dst.i.push(i+offset);
        for(const i of b.c)dst.c.push(i);
        for(const i of b.e)dst.e.push(i);
        for(const i of b.uv)dst.uv.push(i);
      }
      batches.delete(g);
    }
    for(const [g,parts] of batches){
      for(const [m,b] of parts){
        const geo=new T.BufferGeometry();
        for(const [name,data,k] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.c,3],['edgeBias',b.e,1]]){
          geo.setAttribute(name,new T.Float32BufferAttribute(data,k));
        }
        geo.setIndex(b.i);
        const vp=[],vn=[];
        const owner=(()=>{for(let o=g;o;o=o.parent)if(o===plasma)return 1;return 0})();
        const pose=rig.matrixWorld.clone().invert().multiply(g.matrixWorld);
        for(let i=0;i<b.p.length;i+=3){
          pos.fromArray(b.p,i).applyMatrix4(pose);
          nor.fromArray(b.n,i).transformDirection(pose);
          vp.push(pos.x,pos.y,pos.z);vn.push(nor.x,nor.y,nor.z)
        }
        geo.setAttribute('bindPose',new T.Float32BufferAttribute(vp,3));
        geo.setAttribute('bindN',new T.Float32BufferAttribute(vn,3));
        geo.setAttribute('batchId',new T.Float32BufferAttribute(new Float32Array(b.p.length/3).fill(owner),1));
        if(m!==light&&!ejected.includes(g))deposit(geo,owner);
        const mesh=new T.Mesh(geo,mats[m]);mesh.frustumCulled=mesh.matrixAutoUpdate=false;g.add(mesh);
        // What can be cut off behind an edge must not lie in the depth before it is drawn.
        if(m!==light&&!felt.has(g))mesh.userData.mass='plain';
      }
    }
    quick.forEach((g,i)=>{const own=new Map();g.traverse(o=>{if(!o.isMesh||o.material.transparent)return;let k=own.get(o.material);if(!k){const from=o.material;k=from.clone();k.onBeforeCompile=from.onBeforeCompile;k.customProgramCacheKey=from.customProgramCacheKey;k.clippingPlanes=[];k.clipIntersection=true;own.set(from,k)}o.material=k});edges.push([...own.values()])});
    cache.clear();batches.clear();
  }
  const rig=group(scene);rig.scale.setScalar(.01);
  const shotgun=group(rig),plasma=group(rig);
  const hinge=group(shotgun,0,-3.8,-3.6),barrel=group(hinge,0,3.8,3.6);
  const latch=group(shotgun,0,4.1,4),pump=group(plasma),rotor=group(plasma,0,3.65,-20);
  const meter=group(plasma);
  const arms=[],gauges=[],joints=[],edges=[],felt=new Set();
  const fists=group(scene);fists.scale.setScalar(.01);fists.visible=false;const bare=[group(fists),group(fists)],quick=[group(fists),group(fists)];
  // Armoured glove. Each finger is made of three curled phalanges with
  // overlapping plated caps. The elbow is driven independently of the wrist.
  function hand(parent,sign,z,soft=false){
    const forward=sign<0;
    const x=forward?(parent===plasma?-7.8:-6.84):5.18,g=group(parent,x,forward?-4.52:-6,z);
    const arm=group(g),thumb=group(g,sign*2.8,2.6,2.1),slider=group(arm);
    const fingers=[],tip=group(thumb,sign*1.1,4.5,-.81);
    arms.push({arm,sign,thumb,slider,fingers,tip,owner:parent===plasma?1:0});
    arm.rotation.y=sign*1.04;arm.rotation.x=.57;
    tube(arm,black,0,0,10,4.35,21,rubber,0,0,16,6.5);
    // Fitted pressure sleeve continuing to the elbow, across the view border.
    tube(arm,black,0,0,39,6.8,39,rubber,0,0,16,9.4);
    for(let i=0;i<8;i++)tube(arm,gun,0,0,21.2+i*.97,7.1+i*.083,.55,rubber,0,0,18);
    tube(arm,gun,0,0,35,8.25,14,metal,0,0,12,9.1);
    for(let i=-2;i<3;i++){
      const cap=group(arm);cap.rotation.z=i*PI/4;
      const cut=i===0?2:0;
      press(cap,gun,[[0,7.32,25-cut,1.61,.45,.34],[0,7.53,26-cut,2.54,.97,.62],[0,7.72,30,3.41,1.5,.87],[0,8.49,39,3.57,1.44,.69],[0,8.45,42,2.71,1.12,.39]]);
      press(cap,i===0?green:0x4c5445,[[0,8.04,25.4-cut,1.56,.31,.24],[0,8.29,26.6-cut,2.15,.71,.39],[0,8.6,30,3.36,1.04,.61],[0,9.25,39,3.36,.91,.47],[0,9.24,40.4,2.71,.42,.25]],paint);
      if(i===0){
        press(cap,black,[[0,9.1,28,1.27,.32,.2],[0,9.52,29.4,2.38,.61,.49],[0,9.9,36.51,2.66,.59,.47],[0,9.86,37.5,1.73,.36,.27]]);
        for(let j=0;j<5;j++){
          box(cap,steel,0,9.95+j*.07,30+j*1.15,3.99,.52,.74,.14,metal,-.19,.17);
          box(cap,black,0,10.17+j*.07,30+j*1.15,3.4,.17,.49,.08,rubber,-.19,.17);
        }
        for(const s of sides) screw(cap,s*1.64,9.31,27.2,.38);
      }else{
        for(let j=0;j<2;j++)box(cap,j?red:ash,0,9.59+j*.07,29.6+j*.87,5.26,.23,j?1.24:.36,.08,paint,-.072);
        for(const s of sides)screw(cap,s*2,9.93,33,.39);
      }
    }
    // Telescoping hydraulic braces glide independently from the glove.
    for(const s of sides){
      tube(arm,shadow,s*3.34,6.66,23.5,.96,10,rubber);
      tube(arm,ring,s*3.34,6.74,23.5,.63,9.4);
      tube(slider,steel,s*3.34,6.74,25.45,.83,4.84);
      tube(slider,bronze,s*3.34,6.74,23.47,.9,.54);
      knurl(slider,s*3.34,6.74,24.3,.91,.36,gun);
    }
    for(const s of sides){
      hose(arm,black,[[s*3.87,5.78,17],[s*4.05,6.49,22],[s*4.22,6.72,26],[s*4.19,6.54,30]],.51);
      hose(arm,bronze,[[s*3.87,6.18,17],[s*4.05,6.89,22],[s*4.22,7.12,26],[s*4.19,6.94,30]],.19);
    }
    for(let j=0;j<6;j++) tube(arm,gun,0,0,j*.9+2,4.85+j*.09,.55,rubber);
    tube(arm,shadow,0,0,8,6,3,rubber,0,0,16);
    for(const [k,r,c] of [[6.6,6.25,steel],[7.3,6.1,bronze],[8.6,6.5,gun],[10,6.86,steel],[19,7.8,gun],[20,7.6,black]]){
      tube(arm,c,0,0,k,r,.65,metal,0,0,16);
    }
    for(let i=1;i<8;i++){
      const a=PI*i/4,plate=group(arm);
      plate.rotation.z=a;
      press(plate,i%2?gun:green,[[0,5.87,8.7,1.48,.54,.41],[0,6.13,9.7,2.31,.83,.63],[0,6.91,18.2,2.87,1.09,.66],[0,6.7,21.4,2.45,.98,.56],[0,6.62,21.9,1.81,.63,.37]],paint);
      box(plate,black,0,7.32,12.4,4.8,.34,1.1,.09,paint,-.122);
      screw(plate,0,7.36,11,.37);
      screw(plate,0,7.97,20,.34);
      if(i%2===1){
        box(plate,black,0,7.54,16.26,3.89,.47,5.82,.14,rubber,-.122);
        for(let j=0;j<3;j++)box(plate,j===1?bronze:gun,0,7.74+j*.15,15+j*1.22,3.82,.46,.79,.11,metal,-.122,.18);
      }
      if(i%2===0)for(let j=0;j<4;j++)box(plate,shadow,0,7.46+j*.133,15+j*1.1,3,.25,.5,.08,rubber,-.122);
    }
    press(arm,shadow,[[0,5.95,7.1,2.59,.68,.48],[0,6.24,8.3,3,.94,.67],[0,6.8,17,3.42,1.16,.67],[0,7.14,22.44,2.26,1.27,.52],[0,7.1,22.71,1.84,.71,.44]]);
    press(arm,0x4f5844,[[0,6.14,7.13,1.81,.54,.46],[0,6.68,8.11,2.83,.93,.71],[0,7.07,11.36,3.02,1.01,.69],[.34*sign,7.5,17.65,3.08,1.02,.65],[0,7.69,21.96,2.22,.73,.41],[0,7.61,22.43,1.98,.5,.26]],paint);
    for(const s of sides){
      screw(arm,s*2,7.86,10.54,.33);screw(arm,s*1.46,8.45,20.84,.32);
      box(arm,bronze,s*2.45,8.18,14.98,.22,.3,6.88,.08,metal,-.06);
    }
    const face=group(arm,0,8.28,15);face.rotation.x=-.057;
    box(face,black,0,0,0,4.32,.68,8.08,.32);
    box(face,steel,0,.26,0,4.06,.36,7.91,.165);
    box(face,shadow,0,.51,0,3.7,.23,7.56,.096,rubber);
    // Recessed inertial dial and protector strips sunk into the cuff.
    if(forward){
      const pod=group(face,0,.67,.21);
      pin(pod,black,0,0,0,1.79,.32);
      pin(pod,ring,0,.22,0,1.69,.18);
      pin(pod,bronze,0,.329,0,1.579,.12);
      pin(pod,shadow,0,.413,0,1.47,.092);
      pin(pod,0x1a3536,0,.482,0,1.01,.092);
      for(let j=0;j<30;j++){
        const rad=j*PI/15,w=j%5===0,xx=Math.sin(rad),zz=Math.cos(rad);
        box(pod,j>=26?fire:w?ash:ring,xx*1.26,.49,zz*1.26,w?.11:.05,.047,w?.38:.18,0,j>=26?light:paint,0,rad);
      }
      const needle=group(pod);gauges[parent===plasma?1:0]=needle;
      box(needle,red,-.19,.571,-.36,.14,.065,1.93,0,paint,0,.46);
      box(needle,ash,-.31,.607,-.67,.09,.028,1.15,0,paint,0,.46);
      pin(pod,gold,0,.62,0,.222,.073);
      pin(pod,gun,0,.677,0,.124,.041);
      for(const j of sides){
        box(face,steel,j*1.89,.65,.25,.25,.44,5.97,.096);
        box(face,black,j*1.9,.869,.28,.151,.068,5.2,.026);
        pin(face,bronze,j*1.47,.751,-2.21,.159,.09);
      }
      stencil(face,'M-07',0,.652,2.492,2.72,.856,-H,0,'#e8d4b8');
      for(let i=0;i<7;i++)box(face,i<3?red:ash,-.81+.27*i,.648,-1.798,.123,.076,.32,0,paint,0,.34);
    }else stencil(face,'M-07',0,.65,.84,4.29,1.96,-H,-sign*H,'#eedac2');
    for(let j=0;j<3;j++)box(face,j<2?fire:hot,0,.628,-3.19+j*.56,2.88,.075,.24,.022,light,0,-.16);
    for(let i=0;i<3;i++)pin(face,i===0?black:bronze,-.92+i*.92,.64,3.27,.21,.07);
    for(let i=0;i<2;i++)box(arm,i?red:ash,0,7.84+i*.11,8.74+i*.64,4.33,.26,i?.61:.27,.06,paint,-.14);
    if(forward){
      // A worn fibre-reinforced restraint band across the forearm.
      for(let j=-7;j<=6;j++){
        const strap=group(arm,0,0,33.6);strap.rotation.z=j*.179;
        const r=j===0?10.62:10.18+.15*Math.cos(j*.91);
        box(strap,black,0,r,0,1.96,.539,2.96,.185,rubber);
        for(const k of sides){
          box(strap,0x4f4539,0,r+.31,k*1.19,1.94,.212,.36,.072,rubber);
          for(let u=0;u<3;u++)box(strap,0x847664,u*.57-.61,r+.423,k*1.19,.34,.061,.083,0,paint);
        }
      }
      const clampBody=group(arm,0,0,33.61);clampBody.rotation.z=-.38;
      box(clampBody,black,0,10.64,0,5.28,.77,4.12,.265);
      box(clampBody,steel,0,11.021,0,4.98,.57,3.68,.19);
      box(clampBody,shadow,0,11.36,0,4.43,.36,2.68,.11,rubber);
      for(let k=-1;k<=1;k++)box(clampBody,k===0?bronze:gun,k*1.18,11.59,0,.72,.41,2.54,.113);
      for(const k of sides)screw(clampBody,k*2.03,11.471,0,.334);
    }
    if(soft){glove(g,sign,fingers);return}
    box(g,black,0,0,0,7.4,6.2,9.8,2.2,rubber,0,0,sign*.4);
    box(g,green,sign*3,.63,0,3.6,5.8,8.7,1.05,paint,0,0,-sign*.48);
    // Couple the three load-bearing fingers and give the trigger its own flexion.
    const gripPad=group(g),indexFinger=group(g);
    fingers.push(indexFinger,gripPad);
    for(let i=0;i<4;i++){
      const d=i*2.05-3.4,m=group(i?gripPad:indexFinger,0,0,d);m.rotation.y=sign*(i-2)*.09;
      const rise=.5*Math.sin(i*1.16);
      box(m,black,-sign*3.1,-2+rise,0,6.6,2.8,2.4,1.05,rubber,0,0,sign*.27);
      box(m,black,-sign*6.6,-.9+rise,0,3.6,2.75,2.19,.93,rubber,0,0,-sign*.83);
      box(m,gun,sign*3.9,1.72+rise,0,2.8,3.3,2.02,.55,metal,0,0,sign*.28);
      box(m,steel,sign*3.7,3.12+rise,0,2.36,.8,1.76,.23,metal,0,0,sign*.28);
    }
    // A sculpted thumb with a flexible bellows joint between outer
    // scales. Three knuckle pads flank the leather fold as the grip tightens.
    const bone=(owner,c,x,y,z,a,b,d,roll,rx,mat)=>{
      const geo=get(['gp',a,b,d].join(),()=>new T.SphereGeometry(1,14,10).scale(a,b,d));
      add(owner,geo,c,x*sign,y,z,rx,0,roll*sign,mat)
    };
    bone(thumb,black,.57,1.41,0,2.11,3.88,1.97,-.294,-.15,rubber);
    bone(thumb,gun,.92,2.01,-.03,2.04,2.76,1.987,-.22,-.11,metal);
    for(let j=0;j<4;j++){
      const y=3.12+.307*j;
      bone(thumb,black,.94,y,-.43-.113*j,1.982,.395,1.92,-.1,-.36,rubber)
    }
    const plateThumb=group(thumb,sign*2.61,1.67,.04);plateThumb.rotation.z=-sign*H;
    box(plateThumb,black,0,0,0,3.94,.76,3.03,.33);
    box(plateThumb,green,0,.24,0,3.65,.76,2.95,.33,paint);
    for(let j=0;j<3;j++)box(plateThumb,gun,-1.19+j*.58,.68,0,.21,.18,2.04,.078,metal,0,.22);
    screw(plateThumb,1.04,.68,.03,.44);
    bone(tip,black,-.27,1.29,-1.63,1.82,2.84,1.84,.14,-.74,rubber);
    bone(tip,green,-.08,1.59,-1.37,1.89,2.42,1.74,.16,-.97,paint);
    const top=group(tip,sign*.51,2.43,-1.08);
    top.rotation.set(.37,0,-sign*.53);
    press(top,black,[[0,.29,-2.59,.58,.24,.16],[0,.57,-2.14,.99,.36,.18],[0,.87,-1.29,1.28,.49,.32],[0,.74,.68,1.28,.46,.31],[0,.18,1.56,.84,.33,.24]]);
    press(top,0x71755a,[[0,.69,-2.09,.63,.13,.09],[0,.99,-1.53,1.04,.34,.25],[0,1.04,.58,1.15,.39,.21],[0,.76,1.04,.72,.29,.25]],paint);
    screw(top,0,1.43,.188,.377);
    for(let i=0;i<3;i++)box(top,i===1?red:gun,0,1.34+i*.039,-1.4+i*.32,1.56,.19,.18,.061,paint,.064);
    for(let i=0;i<3;i++){
      const q=group(g,sign*3.9,2.12+i*.16,-2.49+i*2.71);
      bone(q,black,.13,0,0,1.65,1.92,1.42,.48,.05,rubber);
      bone(q,gun,.6,.19,0,1.66,1.79,1.42,.48,.05,metal);
      tube(q,bronze,sign*1.93,.38,0,.773,.37,metal,0,sign*H,12);
      screw(q,sign*2.09,.38,0,.511,0,sign*H);
    }
    for(let i=0;i<4;i++){
      box(g,gun,sign*4.48,1.27-i*.54,3.58-i*2.28,3.11,2.85,1.98,.72,metal,0,0,-sign*.52);
      screw(g,sign*5.82,1.66-i*.54,3.58-i*2.28,.405,0,sign*H);
    }
  }
  // A skin over rings along z: middle x and y, half width, half height, and how square the ring is.
  function sock(g,c,rings,mat=rubber,sides=18){
    sides=facets(sides);const p=[],idx=[];
    for(const [x,y,z,w,h,e=2.2] of rings)for(let j=0;j<sides;j++){
      const a=j/sides*2*PI,u=Math.cos(a),v=Math.sin(a),k=(Math.abs(u)**e+Math.abs(v)**e)**(-1/e);p.push(x+w*u*k,y+h*v*k,z)
    }
    for(let i=0;i<rings.length-1;i++)for(let j=0;j<sides;j++){const l=(j+1)%sides,a=i*sides;idx.push(a+j,a+l,a+sides+l,a+j,a+sides+l,a+sides+j)}
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setIndex(idx);geo.computeVertexNormals();
    add(g,geo,c,0,0,0,0,0,0,mat)
  }
  // A hand that can feel its way: every finger has its three joints and the thumb two. From the wrist the
  // fingers point to -z, the palm looks down. Leather all around, plates only where they do not stop a bend.
  const FINGER=[[-3.55,.25,-9.3,3.9,2.55,2.05,1.13],[-1.15,.50,-9.8,4.35,2.90,2.15,1.18],[1.25,.38,-9.4,4.05,2.70,2.10,1.12],[3.45,.02,-8.5,3.25,2.10,1.85,1.00]];
  function glove(g,s,fingers){
    // Lighter than the gun: in the dark every finger has to be told from the next.
    const hide=0x434b52,fold=0x22272d,plate=0x77838c,pad=0x6a6f73;
    const hull=group(g);
    sock(hull,hide,[[0,0,2.4,3.9,3.6],[0,.05,.6,3.75,3.15],[-.1*s,.10,-1.4,4.25,2.75,2.4],[-.2*s,.10,-3.8,4.95,2.45,2.7],[-.1*s,.15,-6.6,5.05,2.2,2.9],[0,.18,-8.6,4.85,1.95,2.8],[0,.15,-9.9,4.5,1.55,2.6],[0,.12,-10.6,3.9,.95,2.4],[0,.10,-10.8,2.4,.2,2.2]],rubber,26);
    // The ball of the thumb and the heel of the palm.
    sock(hull,fold,[[-3.0*s,-1.3,-1.0,.5,.4],[-3.1*s,-1.35,-1.5,1.7,1.35],[-3.2*s,-1.35,-3.4,2.05,1.65],[-2.9*s,-1.25,-5.6,1.6,1.25],[-2.7*s,-1.1,-6.6,.4,.3]],rubber,14);
    sock(hull,fold,[[2.5*s,-1.3,-.8,.5,.4],[2.6*s,-1.35,-1.3,1.6,1.15],[2.7*s,-1.3,-4.2,1.75,1.25],[2.8*s,-1.15,-7.2,1.3,.95],[2.8*s,-1.0,-8.0,.3,.2]],rubber,14);
    for(let j=0;j<4;j++)sock(hull,fold,[[0,-1.72-.02*j,-8.9-.02*j,0,0],[FINGER[j][0]*s,-1.45,-8.1,.9,.50],[FINGER[j][0]*s,-1.5,-9.0,1.05,.62],[FINGER[j][0]*s,-1.25,-9.8,.7,.45]].slice(1),rubber,10);
    // Cuff.
    for(const [z,r,c,m] of [[1.9,4.15,gun,metal],[2.9,4.35,bronze,metal],[1.2,3.95,shadow,rubber]])tube(hull,c,0,.05,z,r,.6,m,0,0,20);
    // The back of it: one broad plate, a raised spine, and a ridge over each knuckle.
    press(hull,gun,[[0,2.10,-.9,1.9,.45,.34],[0,2.35,-1.7,3.0,.62,.5],[-.05*s,2.42,-4.6,3.75,.62,.55],[0,2.28,-6.9,3.6,.55,.5],[0,2.1,-7.6,2.7,.36,.3]]);
    press(hull,green,[[0,2.75,-1.5,1.5,.3,.26],[0,2.98,-2.1,2.2,.38,.34],[0,3.02,-5.0,2.65,.36,.34],[0,2.85,-6.5,2.2,.28,.26]],paint);
    press(hull,black,[[0,3.35,-2.5,.55,.2,.16],[0,3.5,-3.0,.85,.28,.22],[0,3.48,-5.2,.85,.26,.22],[0,3.3,-5.9,.5,.16,.14]]);
    for(const u of [-1,1]){screw(hull,u*1.72,3.28,-2.6,.26);box(hull,bronze,u*2.05,3.16,-4.5,.16,.18,2.2,.05)}
    for(let j=0;j<2;j++)box(hull,j?red:ash,0,3.72,-3.45-j*.75,1.15,.10,j?.42:.18,.03,paint);
    FINGER.forEach(([x,y,z,a,b,c,r],i)=>{
      const root=group(g,x*s,y,z),mid=group(root,0,0,-a),tip=group(mid,0,0,-b);joints.push(root,mid,tip);
      sock(root,hide,[[0,-.05,1.3,r*.55,r*.5],[0,0,.8,r*.95,r*.92],[0,.02,-.2,r*1.10,r*1.08],[0,0,-a*.5,r*.97,r*.95],[0,0,-a+.5,r*1.0,r*1.0],[0,0,-a-.15,r*1.02,r*1.02],[0,0,-a-.75,r*.7,r*.7],[0,0,-a-1,r*.1,r*.1]],rubber,14);
      sock(mid,hide,[[0,0,1.0,r*.1,r*.1],[0,0,.75,r*.7,r*.7],[0,0,.1,r*1.03,r*1.02],[0,0,-b*.5,r*.90,r*.88],[0,0,-b+.35,r*.94,r*.93],[0,0,-b-.15,r*.95,r*.95],[0,0,-b-.7,r*.65,r*.65],[0,0,-b-.95,r*.1,r*.1]],rubber,14);
      sock(tip,hide,[[0,0,.9,r*.1,r*.1],[0,0,.65,r*.65,r*.65],[0,0,.1,r*.95,r*.94],[0,-.02,-c*.5,r*.90,r*.86],[0,-.06,-c*.85,r*.80,r*.74],[0,-.10,-c*1.05,r*.56,r*.50],[0,-.12,-c*1.15,r*.25,r*.22],[0,-.12,-c*1.18,.02,.02]],rubber,14);
      // Where it touches: a paler, worn pad. It is the last thing that leaves what it felt.
      sock(tip,pad,[[0,-.28,-.35,r*.35,r*.3],[0,-.30,-.6,r*.72,r*.66],[0,-.32,-c*.7,r*.74,r*.62],[0,-.30,-c*1.02,r*.45,r*.36],[0,-.28,-c*1.1,r*.1,r*.1]],rubber,12);
      sock(mid,fold,[[0,-.25,-.5,r*.4,r*.4],[0,-.27,-.8,r*.74,r*.74],[0,-.25,-b+.7,r*.70,r*.72],[0,-.22,-b+.4,r*.3,r*.3]],rubber,12);
      for(const [o,l,k] of [[root,a,1],[mid,b,.88],[tip,c*.86,.78]]){
        const w=r*k;
        press(o,plate,[[0,w*.86,-.35,w*.52,.16,.12],[0,w*.98,-.65,w*.80,.28,.2],[0,w*.96,-l+.85,w*.76,.27,.2],[0,w*.82,-l+.5,w*.46,.14,.1]]);
        if(k>.8)press(o,i===1||i===2?green:steel,[[0,w*1.18,-.95,w*.36,.11,.08],[0,w*1.24,-1.2,w*.52,.15,.11],[0,w*1.22,-l+1.25,w*.48,.14,.1],[0,w*1.14,-l+1.0,w*.3,.09,.07]],i===1||i===2?paint:metal)
      }
      // Folds of the leather on both sides of a joint.
      for(const [o,l] of [[root,a],[mid,b]])for(const q of [-.42,.02])sock(o,fold,[[0,0,-l+q+.14,r*.98,r*.98],[0,0,-l+q,r*1.07,r*1.07],[0,0,-l+q-.14,r*.98,r*.98]],rubber,14);
      press(g,plate,[[x*s,1.55,z+1.7,.55,.28,.2],[x*s,1.78,z+1.2,.98,.42,.3],[x*s,1.72,z-.1,.95,.40,.3],[x*s,1.42,z-.7,.5,.22,.16]]);
      fingers.push({root,mid,tip,reach:[a,b,c]})
    });
    // The thumb stands off the side of the palm and folds across it.
    const r=1.28,root=group(g,-3.9*s,-.55,-2.6),mid=group(root,0,0,-4.3),tip=group(mid,0,0,-3.1);joints.push(root,mid,tip);root.rotation.order='YXZ';
    sock(root,hide,[[0,0,1.6,r*.5,r*.5],[0,0,.9,r*1.15,r*1.1],[0,0,-1,r*1.32,r*1.22],[0,0,-2.8,r*1.1,r*1.05],[0,0,-4.2,r*1.05,r*1.04],[0,0,-4.9,r*.7,r*.7],[0,0,-5.2,r*.1,r*.1]],rubber,16);
    sock(mid,hide,[[0,0,1,r*.1,r*.1],[0,0,.7,r*.7,r*.7],[0,0,.1,r*1.05,r*1.04],[0,0,-1.5,r*.94,r*.92],[0,0,-3.0,r*.97,r*.97],[0,0,-3.6,r*.65,r*.65],[0,0,-3.9,r*.1,r*.1]],rubber,16);
    sock(tip,hide,[[0,0,.9,r*.1,r*.1],[0,0,.6,r*.65,r*.65],[0,0,.1,r*.98,r*.96],[0,-.03,-1.3,r*.94,r*.84],[0,-.08,-2.1,r*.76,r*.64],[0,-.10,-2.6,r*.46,r*.38],[0,-.10,-2.85,.03,.03]],rubber,16);
    sock(tip,pad,[[0,-.32,-.3,r*.3,r*.3],[0,-.36,-.6,r*.72,r*.62],[0,-.38,-1.6,r*.74,r*.56],[0,-.34,-2.4,r*.3,r*.25]],rubber,12);
    press(root,plate,[[0,1.25,-.4,.7,.2,.15],[0,1.42,-.8,1.05,.3,.22],[0,1.25,-3.2,.95,.28,.2],[0,1.08,-3.6,.55,.15,.1]]);
    press(mid,plate,[[0,1.10,-.5,.6,.17,.12],[0,1.22,-.8,.92,.27,.2],[0,1.15,-2.3,.86,.25,.2],[0,1.02,-2.6,.5,.14,.1]]);
    press(tip,plate,[[0,.95,-.45,.5,.15,.1],[0,1.05,-.75,.8,.22,.16],[0,.92,-1.8,.66,.18,.14],[0,.74,-2.15,.35,.1,.08]]);
    fingers.push({root,mid,tip,reach:[4.3,3.1,2.4]})
  }
  // M-12 "Basilisk" tandem-bore breaching gun
  hand(barrel,-1,-24.5);hand(shotgun,1,9.2);
  box(shotgun,black,0,-5.8,9.3,6,15,7.1,1.8,rubber,-.38);
  press(shotgun,black,[[0,-.86,-.2,6.1,3.91,1.63],[0,-.81,.49,6.83,4.37,1.58],[0,-.58,9.1,7.14,4.71,1.89],[0,-.73,14.6,5.54,3.65,1.88]]);
  press(shotgun,gun,[[0,.32,.24,6.24,3.46,1.8],[0,.21,1.14,6.93,4.03,1.64],[0,.43,7.01,7.19,4.16,1.56],[0,.4,8,6.83,3.93,1.29]]);
  press(shotgun,bronze,[[0,.7,7.42,6.36,3.61,1.71],[0,.7,7.99,7.09,3.93,1.21],[0,.7,9.71,6.51,3.94,1.11],[0,.7,10.8,6.23,3.45,1.02]]);
  press(shotgun,gun,[[0,.71,9.13,6.02,3.57,1.24],[0,.82,10.1,6.49,3.78,1.02],[0,.87,12.1,6.38,3.74,1.05],[0,1,14.52,5.66,3.47,1.52],[0,1,14.94,5.41,3.11,1.28]]);
  box(shotgun,shadow,0,.78,14.91,10.34,5.96,.63,.28,rubber);
  box(shotgun,steel,0,.82,15.16,9.81,5.5,.76,.29);
  box(shotgun,gun,0,.82,15.42,9.28,5,.61,.23);
  box(shotgun,black,0,.87,15.77,5.23,4.79,.34,.16);
  box(shotgun,bronze,0,.78,15.94,.31,3.43,.11,.04);
  for(const s of sides){
    for(const y of [-.42,2.29])screw(shotgun,s*3.57,y,15.77,.51,0,0);
    for(let i=0;i<3;i++)box(shotgun,i===0?bronze:steel,s*1.14,2.15-i*1.14,15.955,.31,1.98,.14,.04,metal,0,0,s*1.03);
    press(shotgun,shadow,[[s*4.57,4.01,8.21,.54,.22,.16],[s*4.62,4.57,9.11,1.08,.69,.31],[s*4.49,4.79,11.9,.78,.63,.38],[s*4.19,4.34,14.01,.54,.33,.24]]);
    box(shotgun,steel,s*4.5,5.28,11.77,1.21,.43,2.49,.18);
    screw(shotgun,s*4.56,5.64,12.28,.49);
    box(shotgun,bronze,s*3.59,4.62,12.56,.195,.21,3.01,.069);
    for(let i=0;i<5;i++){
      box(shotgun,i%2?bronze:gun,s*(5.38+.37*Math.sin(i*.6)),4.19,9.32+i*.59,1.56,.35,.34,.11,metal,0,-s*.24,-s*.41);
    }
    tube(shotgun,black,s*6.79,2.81,7.17,.79,6.13);
    tube(shotgun,steel,s*6.79,2.81,7.51,.64,6.13);
    for(let j=0;j<3;j++)arc(shotgun,bronze,s*6.79,2.81,8.36+.57*j,.73,.096);
    tube(shotgun,gun,s*6.79,2.81,10.6,.47,.22,metal,0,0,6);
    socket(shotgun,s*4.64,5.39,10.22,fire,.27);
    box(shotgun,black,s*6.41,.86,12.07,1.09,5.44,3.94,.37);
    tube(shotgun,steel,s*6.41,3.09,12.07,.47,3.75);
  }
  box(shotgun,shadow,0,4.32,7.8,8.4,.7,7,.36,rubber);
  press(shotgun,steel,[[0,4.31,6.19,2.19,.36,.19],[0,4.63,7.45,3.46,.48,.33],[0,4.79,9.97,3.47,.49,.31],[0,4.52,10.99,2.92,.31,.24]]);
  box(shotgun,shadow,0,5.21,8.74,5.5,.41,2.86,.14,rubber,-.082);
  for(let i=0;i<4;i++)for(let side of sides)box(shotgun,gun,side*1.36,5.37+.025*i,7.8+i*.63,2.49,.31,.399,.08,metal,-.12,-side*.17);
  press(shotgun,black,[[0,4.47,10.31,2.87,.17,.11],[0,4.67,10.74,3.52,.22,.11],[0,4.62,13.61,3.32,.23,.17],[0,4.44,14.1,2.89,.17,.12]]);
  for(const s of sides)for(let j=0;j<4;j++)
    box(shotgun,j===2?bronze:steel,s*(j*.12+2.37),4.75,13.83,.24,.173,.84,.063,metal,.34,s*.31);
  tube(shotgun,gun,0,-3.8,-3.6,2,15.25,metal,0,H,16);
  box(shotgun,black,0,-4,-1.8,12.84,4.55,9,.93);
  box(barrel,black,0,-3.2,-23,11,3.63,34,.78);
  box(barrel,gun,0,-4.3,-27,8.32,3.75,20,.7);
  for(let i=0;i<12;i++)box(barrel,black,0,-5.1,-36+i*1.55,9,2.31,1.13,.42,rubber);
  const rounds=[],hammers=[],ejected=[],feed=[];
  const carrier=group(barrel,0,-5,4),extractor=group(barrel),locks=group(shotgun);
  const shutters=group(plasma);
  function shell(g,spent=false){
    tube(g,spent?0x952917:0xc43a1d,0,0,-3.5,1.91,6.6,paint);
    tube(g,shadow,0,0,-6.83,1.58,.12,paint);
    arc(g,red,0,0,-6.84,1.76,.16,paint);
    for(let i=0;i<3;i++)arc(g,i===1?ash:black,0,0,-4.6+i*.42,1.88,.053);
    for(let i=0;i<12;i++){
      const a=i*PI/6;
      box(g,spent?black:red,1.76*Math.cos(a),1.76*Math.sin(a),-6.68,.189,.79,.86,.078,paint,0,0,a);
    }
    tube(g,bronze,0,0,-1.24,1.98,2.35);
    tube(g,gold,0,0,-.19,2.19,.38);
    arc(g,bronze,0,0,.03,1.76,.07);
    arc(g,black,0,0,.037,.68,.11);
    tube(g,ring,0,0,.025,.59,.11);
    tube(g,gun,0,0,.09,.22,.06);
  }
  for(const s of sides){
    const x=s*3.48;
    // Turned barrels, stepped heat shield, and machined muzzle brake.
    tube(barrel,gun,x,0,-33,3.03,65,metal,0,0,44);
    tube(barrel,steel,x,0,-43,3.092,29,metal,0,0,40);
    for(const [z,r,d,c] of [[-65.6,3.25,2.5,gun],[-64.7,3.36,.48,ring],[-63.5,3.38,.79,black],[-62.5,3.25,.42,bronze],[-59.9,3.37,3.8,black],[-57.32,3.39,1,gun],[-46,3.22,1.28,gun],[-45.36,3.32,.39,bronze],[-38.24,3.33,1.17,black],[-37.48,3.47,.68,steel],[-5.1,3.34,9,steel],[-1,3.46,.9,bronze],[-.44,3.42,.55,gun]]){
      tube(barrel,c,x,0,z,r,d,metal,0,0,36);
    }
    for(let i=0;i<3;i++)arc(barrel,black,x,0,-42.08+i*.73,3.08,.14);
    for(let i=0;i<5;i++){
      const plate=group(barrel,x,0,0);plate.rotation.z=(i-2)*.53;
      box(plate,steel,0,3.27,-59.8,1.08,.4,4.75,.12);
      box(plate,bronze,0,3.28,-24.8,1.33,.41,23,.15);
      for(let j=0;j<8;j++)box(plate,black,0,3.49,-34+j*2.64,1.08,.13,1.49,.065,rubber);
    }
    tube(barrel,black,x,0,-21.9,3.24,24.55);
    for(let i=0;i<7;i++){
      tube(barrel,gun,x,0,-33.7+i*3.26,3.58,1.84,metal,0,0,24);
      tube(barrel,i%3===0?bronze:steel,x,0,-32.82+i*3.26,3.6,.27);
    }
    // Split, cut-away throat. Scraped rails retain the blackened gas jacket.
    press(barrel,black,[[x,2.47,-49,1.28,.42,.27],[x,2.7,-46,2.24,.91,.72],[x,2.79,-23.7,2.49,1.18,.79],[x,2.81,-16,2.98,1.31,.98],[x,2.69,-12.67,2.72,.78,.47]]);
    press(barrel,gun,[[x,2.74,-45.1,1.82,.46,.39],[x,2.92,-43.2,2.61,.93,.69],[x,3.13,-25,2.73,1.19,.87],[x,3.4,-15.46,3.05,1.17,.82],[x,3.11,-13.43,2.92,.74,.71]]);
    tube(barrel,bronze,x+s*2.56,3.19,-29,.34,28.84);
    for(let i=0;i<8;i++){
      const zp=-42.41+i*3.38,yp=3.88+i*.098;
      box(barrel,shadow,x,yp,zp,3.49,.45,2.79,.201,rubber,-.027);
      box(barrel,steel,x,yp+.11,zp-.78,3.71,.57,1.01,.15,metal,-.26,s*.17);
      if(i>=5)box(barrel,bronze,x,yp+.25,zp+.62,2.89,.14,.26,.06,metal,-.03,s*.17);
      tube(barrel,black,x+s*2.56,3.21,zp,.46,.7,metal,0,0,8);
    }
    for(let j=0;j<2;j++){
      const zp=-35.72+j*16.66;
      press(barrel,steel,[[x,2.38,zp-1.41,2.99,1.55,1.24],[x,2.58,zp-.92,3.24,1.99,1.42],[x,2.62,zp+.92,3.24,2.07,1.47],[x,2.41,zp+1.39,3.06,1.83,1.19]]);
      screw(barrel,x,4.76,zp,.53);
      pin(barrel,j?bronze:gun,x+s*.99,4.72,zp,.24,.077);
    }
    // Receiver collars and exposed cooling channels.
    press(barrel,black,[[x,0,-13.84,2.73,3.34,1.76],[x,0,-12.45,3.54,3.96,1.52],[x,.04,-3.94,3.69,3.77,1.69],[x,0,-1.51,2.68,3.23,1.43]]);
    press(barrel,steel,[[x,.01,-12.72,3.22,3.59,1.62],[x,.33,-11.63,3.63,3.81,1.57],[x,.27,-4.11,3.73,3.85,1.74],[x,.31,-3.64,3.52,3.57,1.45]]);
    press(barrel,gun,[[x,.26,-10.55,3.38,3.79,1.33],[x,.29,-10.16,3.79,3.86,1.34],[x,.32,-4.36,3.84,3.93,1.46],[x,.26,-3.31,3.45,3.84,1.64]]);
    box(barrel,shadow,x,4.12,-7.51,4.95,.31,4.41,.19,rubber);
    for(let j=0;j<4;j++){
      box(barrel,red,x,4.36,-9.22+j*1.11,3.98,.13,.55,.05,paint);
      box(barrel,j===0?fire:hot,x,4.441,-9.22+j*1.11,3.3,.061,.19,0,light);
      box(barrel,steel,x,4.33,-8.67+j*1.11,4.57,.34,.44,.1);
    }
    screw(barrel,x,4.12,-10.76,.51);
    tube(barrel,black,x,0,-.08,3.21,.2);
    arc(barrel,steel,x,0,.04,2.97,.19);
    tube(barrel,0x040405,x,0,.01,2.49,.13,paint);
    arc(barrel,ring,x,0,.089,2.48,.11);
    tube(shotgun,gun,x,-4.68,-.56,2.51,8.73);
    tube(shotgun,steel,x,-4.68,-4.42,2.69,1.18);
    box(carrier,steel,x,-2.17,0,4.75,1.04,6.21,.27);
    box(carrier,gun,x,-2.84,.83,3.14,.88,4.43,.23);
    for(const side of sides)box(carrier,bronze,x+side*2.04,-1.25,.54,.48,1.41,4.9,.14);
    const eject=group(barrel,x,0,0);
    rounds.push(eject);shell(eject);
    const spent=group(scene);
    spent.scale.setScalar(.01);spent.visible=false;spent.userData.live=false;
    ejected.push(spent);shell(spent,true);
    // Side drive cylinders, scalloped locks, spring plates.
    tube(shotgun,steel,s*7,-3.8,-3.6,1.83,1.67,metal,0,H,12);
    tube(shotgun,bronze,s*7.92,-3.8,-3.6,1.28,.21,metal,0,H,12);
    screw(shotgun,s*8.1,-3.8,-3.6,.78,0,s*H);
    box(shotgun,steel,s*7,0,5.41,1.33,5.61,9.42,.51);
    box(shotgun,black,s*7.25,.3,5.41,1.31,4.84,8.79,.39);
    for(let j=0;j<2;j++)screw(shotgun,s*7.98,.12,2.01+j*6.79,.47,0,s*H);
    tube(shotgun,gun,x,.88,3.31,3.38,6.33,metal,0,0,36);
    tube(shotgun,ring,x,.88,1.1,3.41,.72);
    tube(shotgun,bronze,x,.88,1.82,3.51,.82);
    tube(shotgun,steel,x,.88,5.87,3.44,1);
    const hammer=group(shotgun,s*5.17,3.56,3.7);
    hammers.push(hammer);
    press(hammer,black,[[0,.78,-1.41,1.08,.36,.24],[0,.81,-.69,1.56,.77,.48],[0,.82,3.38,1.46,.81,.34],[0,.72,4.27,1.11,.41,.27]]);
    press(hammer,steel,[[0,1.03,-.67,1.23,.51,.28],[0,1.54,.62,1.37,.78,.47],[0,1.88,3.67,1.42,.69,.54],[0,1.69,4.1,1.15,.55,.43]]);
    press(hammer,gun,[[0,1.76,.17,1.02,.46,.32],[0,2.01,.77,1.24,.65,.38],[0,2.26,3.48,1.16,.77,.52],[0,2.24,4.09,.97,.54,.29]]);
    tube(hammer,bronze,s*1.17,1.74,1.98,.27,3.71,metal,-.15);
    tube(hammer,black,0,.42,.51,.89,3.37,metal,0,H,12);
    screw(hammer,s*1.71,.42,.51,.51,0,s*H);
    box(hammer,bronze,0,1.72,2.03,.48,.32,3,.11);
    for(let j=0;j<5;j++)box(hammer,black,0,2.74+j*.073,1.06+j*.59,2.16,.286,.36,.08,metal,-.085);
    screw(hammer,0,1.67,-.17,.5);
    // Safety clasps and illuminated U-notch.
    box(latch,gun,s*2.28,.86,-.22,1.65,2.2,4,.4);
    box(latch,bronze,s*2.25,1.32,.61,1.23,2.19,1.53,.19);
    box(latch,black,s*2.25,1.37,1.41,1,1.69,.19,.085);
    box(latch,fire,s*2.23,1.77,1.54,.66,.48,.13,.055,light);
    box(barrel,gun,s*6.84,-1.35,-25,1,2.41,25,.28);
    tube(barrel,bronze,s*6.84,.25,-25,.35,23.63);
    for(let j=0;j<4;j++)tube(barrel,steel,s*6.84,.25,-34+6*j,.49,.81);
    // Heavy braided gas return.
    hose(barrel,black,[[s*7.2,-1,-5],[s*8.6,-.72,-9],[s*8.47,-1,-14],[s*7,-1,-19]],.67);
    hose(barrel,bronze,[[s*7.2,-.44,-5],[s*8.6,-.17,-9],[s*8.47,-.45,-14],[s*7,-.45,-19]],.18);
  }
  // Recessed chamber collars, broken-up jacket and a milled breech bridge.
  for(const s of sides){
    const x=s*3.48;
    for(let j=0;j<3;j++){
      const z=-65.78+.51*j;
      tube(barrel,j===1?bronze:black,x,0,z,3.377,.253,metal,0,0,36);
    }
    for(let j=0;j<5;j++){
      const strip=group(barrel,x,0,0);strip.rotation.z=(j-2)*.41;
      box(strip,black,0,3.181,-51.61,.79,.21,8.91,.092);
      box(strip,gun,0,3.27,-51.47,.51,.12,8.08,.054);
      for(let u=0;u<3;u++)box(strip,bronze,0,3.34,-52.07+u*.42,.59,.104,.164,.042)
    }
    tube(barrel,steel,x,0,-56.35,3.41,.811,metal,0,0,36);
    tube(barrel,steel,x,0,-50.26,3.42,.94,metal,0,0,36);
    arc(barrel,black,x,0,-50.01,3.44,.093);
    // A chromed extractor shoulder and shielded case catch.
    tube(barrel,gun,x,0,-.52,3.57,.58,metal,0,0,40);
    arc(barrel,bronze,x,0,.088,3.27,.112);
    for(let j=0;j<9;j++){
      const a=PI*(j-4)/9;
      tube(barrel,j%2?black:steel,x+Math.sin(a)*2.742,Math.cos(a)*2.742,.252,.112,.081,metal,0,0,8)
    }
    // Linked twin extractor. The claws travel with the rims before the
    // ejectors kick. The ground steel guide rods stay in the breech block.
    box(extractor,gun,x+s*2.79,.12,.17,1.05,1.98,.53,.201);
    screw(extractor,x+s*2.79,.19,.48,.351,0);
    tube(extractor,ring,x+s*2.81,.1,-1.47,.42,3.23,metal,0,0,12);
    tube(extractor,ring,x,-2.45,-1.47,.28,3.23,metal,0,0,10);
    box(extractor,bronze,x,-2.46,.202,1.27,.41,.388,.093);
    box(extractor,bronze,x+s*2.26,.12,.014,.46,1.16,.19,.048);
    // Serrated heel, machined checking and contrasting recoil witness marks.
    for(let j=0;j<7;j++){
      box(shotgun,j===2||j===3?bronze:steel,s*(2.97+.021*j),4.95-.014*j,11.31+j*.31,.53,.17,.15,.051,metal,.039,-s*.43);
    }
    box(shotgun,ring,s*3.19,4.68,13.1,.173,.28,1.5,.062);
    for(let j=0;j<6;j++)box(shotgun,gun,s*4.44,5.51,11.06+j*.18,1.14,.121,.092,.042,metal,0,-s*.29);
    const slide=group(shotgun,s*7.48,1.96,6.31);
    tube(slide,shadow,0,0,0,.96,9.27);
    tube(slide,gun,0,0,0,.82,9.79);
    tube(slide,ring,0,0,.24,.72,10.59);
    for(let j=0;j<7;j++)arc(locks,j===5?bronze:gun,s*7.48,1.96,2.49+j*.51,.89,.131,metal,.14);
    tube(locks,steel,s*7.48,1.96,4.02,.861,3.18,metal,0,0,14);
    for(const j of sides){
      tube(slide,black,0,0,j*4.25,1.12,1.116,metal,0,0,10);
      tube(slide,bronze,0,0,j*4.77,1.14,.234,metal,0,0,10);
    }
    screw(slide,0,0,5.57,.62,0);
    const lock=group(barrel,s*7.66,.88,-7.41);
    press(lock,black,[[0,0,-5,.52,1.18,.41],[0,0,-4.36,.64,1.78,.67],[0,0,3.28,.81,1.93,.47],[0,.12,4.1,.47,1.18,.34]]);
    tube(lock,steel,0,.57,0,1.637,1.62,metal,0,H,16);
    tube(lock,black,s*.89,.57,0,1.48,.358,metal,0,H,18);
    tube(lock,bronze,s*1.08,.57,0,1.28,.34,metal,0,H,14);
    screw(lock,s*1.3,.57,0,.67,0,s*H);
    for(let j=0;j<10;j++){
      const angle=PI*j/5;
      tube(lock,shadow,s*1.31,.57+Math.sin(angle)*1.057,Math.cos(angle)*1.057,.14,.135,metal,0,H,7);
    }
    for(const j of sides){
      screw(lock,s*.672,.44,j*2.82,.38,0,s*H);
      box(lock,ring,0,1.739,j*2.86,1.25,.4,.763,.142)
    }
    box(barrel,gun,s*6.97,2.14,-7.28,1.446,1.27,8.42,.18);
    for(let j=0;j<8;j++)box(barrel,j===1||j===2?bronze:gun,s*7.38,2.79,-10.81+j*.92,1.02,.58,.47,.156,metal,-.329);
  }
  box(barrel,black,0,1.12,-35.1,2.17,1.84,61,.314);
  box(barrel,gun,0,2.35,-34,1.58,.65,61,.171);
  for(let j=0;j<11;j++)box(barrel,steel,0,2.78,-58+j*2.15,1.49,.27,1.15,.075);
  tube(barrel,black,0,3.36,-28,.84,25.08);
  tube(barrel,steel,0,3.65,-28,.77,23.59);
  for(let j=0;j<13;j++)arc(barrel,j%3===0?bronze:gun,0,3.59,-39+j*1.69,.916,.17,metal,.19);
  box(barrel,gun,0,3.17,-62.55,1.74,1.91,4.94,.294);
  box(barrel,black,0,4.31,-62.74,.99,1.37,3.73,.28);
  tube(barrel,hot,0,4.49,-62.22,.316,3.44,light);
  box(barrel,bronze,0,4.12,-11.44,3.31,.83,8.61,.23);
  box(barrel,black,0,4.39,-11.32,2.93,.62,7.7,.17);
  for(let j=0;j<3;j++)for(const s of sides)box(barrel,j===2?bronze:ash,s*.49,4.75,-13+j*1.64,.39,.085,1.72,.03,paint,0,s*.71);
  for(const j of sides){
    box(barrel,bronze,j*.82,3.33,-61.17,.167,.187,3.541,.071);
    box(barrel,black,j*3.49,3.54,-63.1,1.44,.42,4.06,.15);
    box(barrel,steel,j*3.49,3.79,-63.1,.987,.18,3.68,.081);
  }
  box(latch,steel,0,.37,-1.12,6.17,1.42,6.42,.41);
  box(latch,gun,0,.87,-1.19,5.77,.63,5.21,.22);
  box(latch,black,0,1.15,-1.34,4.99,.48,3.32,.17);
  stencil(latch,'12 GA',0,1.42,-1.33,4.52,1.84);
  stencil(shotgun,'BASILISK',0,4.931,12.1,5.98,1.52,-H+.046);
  // R-9 "Deluge" induction lance. A current pulse spins the top impeller
  // and drives the compensator against its rails for each round.
  hand(plasma,-1,-25.5);hand(plasma,1,8);
  press(plasma,black,[[0,-1,-39,5.38,3.74,1.92],[0,-.4,-31,6.45,4.82,2.05],[0,-.71,-8.3,6.95,5.26,1.71],[0,-.29,9.17,5.67,4.16,1.48],[0,-.87,12.36,4.42,3.78,.93]]);
  press(plasma,gun,[[0,-1,-13,6.32,4.37,2.3],[0,-.3,-11,7.19,4.62,1.99],[0,-.3,8.8,7.13,4.7,1.78],[0,-.66,11.9,5.93,3.81,1.68]]);
  box(plasma,black,0,-1.2,10.42,10.23,7.8,10.3,1.4);
  box(plasma,shadow,0,-5.6,-25,8,5.57,19,1.24,rubber);
  box(plasma,black,0,-6,8.2,6.1,15,6.8,1.47,rubber,-.21);
  tube(plasma,shadow,0,0,-42,4.5,32,rubber);
  tube(pump,gun,0,0,-52,4.69,23,metal,0,0,12);
  for(const [z,r,d,c,m] of [[-67,4.93,5,gun,metal],[-64,5.29,1,steel,metal],[-63,4.84,.89,ice,light],[-61,5.32,2.7,black,metal],[-57.7,4.85,3,ice,light],[-54,5.22,3.5,gun,metal],[-51,5.42,2,black,rubber],[-47,4.9,6,bronze,metal]]){
    tube(pump,c,0,0,z,r,d,m,0,0,16);
  }
  for(let i=0;i<12;i++){
    const a=i*PI/6,x=-Math.sin(a),y=Math.cos(a);
    box(pump,steel,x*4.91,y*4.91,-62,1.32,1.45,14,.27,metal,0,0,a);
    box(pump,black,x*5.56,y*5.56,-61.5,.72,.22,10,.11,rubber,0,0,a);
  }
  // Inner core, rotor teeth, fixed return yoke.
  tube(plasma,shadow,0,3.65,-21,3.05,33,rubber);
  tube(rotor,ice,0,0,0,3.16,21.8,light);
  for(let j=0;j<8;j++){
    const a=j*PI/4;
    tube(rotor,white,Math.sin(a)*3.04,Math.cos(a)*3.04,0,.27,20,light);
  }
  for(let j=0;j<8;j++){
    const a=j*PI/4;
    tube(rotor,gun,0,0,-9+j*2.62,3.52,1.75,metal,.128*Math.cos(a),.128*Math.sin(a),12);
    arc(rotor,bronze,0,0,-9+j*2.62,3.46,.24,metal,.128*Math.cos(a),.128*Math.sin(a));
  }
  // Twisted windings around the rotating charged core.
  for(let w=0;w<3;w++){
    let turns=[];
    for(let j=0;j<65;j++){
      const a=j*.287+w*2*PI/3;
      turns.push([3.68*Math.cos(a),3.68*Math.sin(a),-10.67+j*.329]);
    }
    hose(rotor,w===0?ice:bronze,turns,.167,w===0?light:metal);
  }
  for(const z of [-33.3,-7.7]){
    tube(plasma,gun,0,3.65,z,4.23,4.6,metal,0,0,12);
    for(const s of sides){
      tube(plasma,steel,0,3.65,z+s*1.9,4.33,.48,metal,0,0,12);
      tube(plasma,ice,0,3.65,z+s*1.39,4.25,.29,light,0,0,12);
    }
    box(plasma,black,0,7.58,z,3.94,1.22,4.08,.27);
    box(plasma,ice,0,8.21,z,.96,.09,2.42,.045,light);
  }
  for(const s of sides){
    box(plasma,black,s*4.67,.5,-27,5.16,9.68,33.7,.77);
    box(plasma,steel,s*5.2,.98,-29.5,5.41,9.64,29.7,.81);
    press(plasma,0x9a978e,[[s*5.52,.8,-44.48,1.71,3.26,.88],[s*5.62,1.27,-42.04,2.32,4.82,1.07],[s*5.64,1.2,-37.15,2.44,4.95,.93],[s*5.62,1.16,-20.04,2.57,4.98,.82],[s*5.61,1.21,-16.66,2.42,4.89,.71],[s*5.61,1,-14.9,1.89,4.21,.72]],paint);
    box(plasma,red,s*5.63,1.4,-36.84,4.94,9.57,3.21,.54,paint);
    box(plasma,black,s*5.63,1.42,-34.42,4.89,9.59,.88,.22);
    box(plasma,shadow,s*5.63,6,-25.46,3.15,.47,14,.24,rubber);
    for(let j=0;j<7;j++){
      // Two linked sliding vent shutters over the heated emitter fins.
      const z=-31.35+1.88*j;
      box(shutters,steel,s*5.63,6.45,z,2.71,.38,1.17,.13,metal,.23);
      box(shutters,gun,s*5.63,6.65,z-.21,2.44,.091,.24,.038,metal,.23);
      box(plasma,ice,s*5.63,6.25,z-.28,2.43,.1,.46,.045,light);
      box(plasma,bronze,s*5.63,6.31,z+.82,2.43,.1,.29,.045);
    }
    for(const z of [-40.8,-17])screw(plasma,s*5.63,6.2,z,.53);
    // Side fins, moving damper and lateral exposed coolant loops.
    box(plasma,gun,s*8.04,1.47,-30,1.35,6.54,20,.35);
    tube(plasma,black,s*8.76,1,-30.4,1.86,14.1);
    tube(plasma,steel,s*8.76,1,-30.4,2,11.55);
    for(let j=0;j<4;j++)tube(plasma,gun,s*8.76,1,-34+j*2.61,2.16,.63);
    tube(pump,ring,s*5.17,2.12,-48.19,.87,13.2);
    tube(pump,gun,s*5.17,2.12,-54,1.27,5.6);
    tube(pump,ice,s*5.17,2.12,-52.27,1.29,.46,light);
    press(plasma,black,[[s*5,.05,-14.4,2.44,4.8,1.23],[s*5.45,.19,-12.98,2.91,5.21,1.32],[s*5.49,.14,4.88,3.09,5.24,1.09],[s*5.13,.12,7.01,2.16,4.94,.81]]);
    press(plasma,gun,[[s*5.42,.37,-11.79,2.53,4.97,1.41],[s*5.44,.29,-10.52,3.18,5.21,1.55],[s*5.49,.3,2.97,3.33,5.25,1.32],[s*5.15,.12,6.74,2.52,5.19,.98]]);
    box(plasma,steel,s*5.45,.58,-8.24,6.24,10.36,3.82,.64);
    box(plasma,red,s*5.45,.69,-7.72,6.27,10.37,2.15,.54,paint);
    for(const z of [-11.19,-1.81,3])screw(plasma,s*6.88,5.45,z);
    const loop=[[s*8.55,1,1],[s*10.4,1,-.67],[s*10.77,2.7,-9],[s*10.2,3.4,-15],[s*8.67,1,-25]];
    hose(plasma,black,loop,1.06);
    hose(plasma,ice,loop.map(([x,y,z])=>[x,y+.99,z]),.164,light);
    for(const z of [-1,-22.81]){
      tube(plasma,bronze,s*9.01,1.5,z,1.6,2.7);
      tube(plasma,gun,s*9.01,1.5,z,1.66,.86,metal,0,0,8);
    }
    tube(plasma,bronze,s*3.98,6.23,-20,.46,24);
    const actuator=group(plasma,s*5.54,5.93,-3.58);feed.push(actuator);
    press(actuator,shadow,[[0,-.64,-4.41,1.12,.48,.35],[0,-.41,-3.11,1.66,.67,.58],[0,-.34,3.78,1.61,.77,.41],[0,-.4,4.42,1.42,.56,.45]]);
    tube(actuator,ring,0,.36,.55,.63,8.76);
    tube(actuator,bronze,0,.36,-2.31,.76,2.67,metal,0,0,14);
    for(let i=0;i<6;i++)arc(actuator,gun,0,.36,-.8+.68*i,.77,.151);
    tube(actuator,black,0,.36,4.64,.81,1.55,metal,0,0,10);
    tube(plasma,gun,s*5.54,6.29,1.88,1.02,2.11,metal,0,0,12);
    tube(plasma,ice,s*5.54,6.29,2.99,.59,.19,light,0,0,12);
    arc(plasma,bronze,s*5.54,6.29,3.08,.75,.128);
    for(let i=0;i<4;i++){
      const cz=-27.4+3.26*i;
      box(plasma,steel,s*8.39,3.21,cz,1.16,2.64,1.83,.28,metal,-.21);
      screw(plasma,s*8.92,3.48,cz,.43,0,s*H);
    }
    box(plasma,steel,s*2.44,6.23,-5,1.59,3.12,5.56,.31);
    box(plasma,black,s*2.44,6.4,-4.13,1.19,3,4.79,.21);
    box(plasma,ice,s*2.44,7.12,-1.67,.58,.42,.21,.08,light);
  }
  press(plasma,black,[[0,4.31,-3.72,3.78,1.72,.57],[0,4.54,-2.27,4.97,1.92,1.03],[0,4.5,6.98,5.2,2.14,1.09],[0,4.18,9.27,4.62,1.68,.66]]);
  box(plasma,steel,0,5.12,4.79,9.42,2.79,7.85,.4,metal,.28);
  box(plasma,shadow,0,5.5,4.84,8.72,2.26,7.3,.29,rubber,.28);
  for(let i=0;i<9;i++)box(plasma,i<2?hot:ice,-3.36+i*.84,6.47,5.65,.62,.23,2.55,.06,light,.28);
  box(meter,shadow,0,6.57,5.65,7.57,.41,2.79,.09,rubber,.28);
  for(const s of sides){
    press(plasma,steel,[[s*4.22,6.41,.41,.42,.69,.24],[s*4.36,6.36,1.13,.54,.99,.31],[s*4.39,5.81,6.28,.58,.77,.27],[s*4.24,5.29,8.37,.54,.65,.24]]);
    socket(plasma,s*4.48,6.47,5.43,ice,.244);
    box(plasma,steel,s*5.69,5.11,1.76,.43,.79,5.14,.14);
    box(plasma,black,s*5.68,5.62,1.66,.54,.33,2.97,.08);
    for(let i=0;i<3;i++)box(plasma,bronze,s*5.66,5.81,.72+i*.81,.44,.15,.37,.05);
    box(plasma,gun,s*2.97,3.49,11.82,2.45,2.18,4.93,.64);
    screw(plasma,s*2.93,4.57,12.12,.62);
  }
  // Recessed exhaust beside the rear retaining lugs.
  box(plasma,steel,0,4.51,9.24,8.91,1.82,.68,.26);
  box(plasma,shadow,0,4.61,9.59,8.21,1.63,.37,.09,rubber);
  for(const s of sides){
    for(let i=0;i<6;i++){
      const x=s*(.39+.45*i);
      box(plasma,steel,x,4.63,9.82,.18,1.36,.32,.06,metal,0,0,-s*.29);
    }
    screw(plasma,3.39*s,4.61,9.87,.42,0,0);
    box(plasma,bronze,s*3.52,5.32,9.51,1.33,.31,.54,.07);
  }
  box(plasma,black,0,3.47,11.03,3.26,1.4,3.31,.21);
  for(let i=0;i<3;i++)box(plasma,steel,0,4.16,10.11+i*.89,2.93,.41,.55,.14);
  for(const s of sides)screw(plasma,s*4.1,7.03,1.74,.34);
  stencil(plasma,'R9  DELUGE',0,7.19,3.32,7.1,1.23,-H+.28);
  // Segmented insulation wraps, expansion joints and nickel faceplates.
  for(const s of sides){
    for(let i=0;i<7;i++){
      const z=-5.01-i*1.342, y=2.12+.149*i, x=s*(10.66-.18*Math.sin(i*.61));
      arc(plasma,i===0||i===6?bronze:steel,x,y,z,1.095,.098,metal,.097,-s*.046);
    }
    for(let j=0;j<4;j++){
      box(plasma,j===1?red:steel,s*8.84,2,1.94-j*1.23,.71,2.31,.854,.13,metal,.294);
      screw(plasma,s*9.14,2.08,1.96-j*1.23,.27,0,s*H)
    }
    // Tiny steel insulators flank the exposed sapphire contact.
    arc(plasma,gun,s*5.54,6.29,3.151,.533,.066);
    tube(plasma,black,s*5.54,6.29,3.18,.417,.233,metal,0,0,16);
    tube(plasma,white,s*5.54,6.29,3.31,.269,.076,light,0,0,16);
    box(plasma,black,s*6.31,5.38,3.73,2.03,.28,2.53,.123,metal,.087);
    for(let k=-2;k<=2;k++)box(plasma,k===-1?bronze:gun,s*(6.34+k*.589),5.69,3.79,.277,.33,2.276,.109,metal,.15,s*.316);
    box(plasma,gun,s*4.25,5.41,8.413,.931,.496,2.26,.179);
    for(let k=-1;k<=1;k++)box(plasma,bronze,s*4.25,5.688,8.331+k*.373,.71,.126,.173,.046);
    box(plasma,steel,s*4.11,4.83,10.16,.401,.821,2.797,.14,metal,.184);
    box(plasma,black,s*4.01,4.53,11.848,.763,.673,2.51,.137);
    socket(plasma,s*3.37,5.586,8.13,ice,.19);
    for(let j=0;j<4;j++)box(plasma,steel,s*(4.9+.382*j),5.49,-13.89,.138,.258,2.11,.04,metal,0,s*.138)
  }
  box(plasma,black,0,6.10,7.91,7.18,.59,1.61,.17,metal,.237);
  box(plasma,steel,0,6.35,7.91,6.94,.31,1.31,.123,metal,.237);
  box(plasma,shadow,0,6.476,7.912,6.44,.161,1.03,.064,rubber,.237);
  for(let i=-9;i<=9;i++)box(plasma,i%3===0?bronze:steel,i*.32,6.586,7.918,.162,.127,.847,.039,metal,.237,-.37);
  // The same two gloves with nothing in them, for what is done by hand.
  {const kept=[...gauges];hand(bare[0],-1,0);hand(bare[1],1,0);for(const a of arms.slice(-2)){a.owner=2;a.arm.parent.position.set(0,0,0)}
  // And two that can do more than hold on: these feel, take hold and push.
  hand(quick[0],-1,0,true);hand(quick[1],1,0,true);for(const a of arms.slice(-2)){a.owner=2;a.arm.parent.position.set(0,0,0);joints.push(a.arm,a.slider)}for(const o of [...quick,...joints])felt.add(o);gauges.length=0;gauges.push(...kept)}
  finish();
  // Project two expanding pressure fronts from the shotgun muzzles. A moving
  // turbulence field breaks up the flame sheet while sparks travel past it.
  const gasField=new T.DataTexture(Uint8Array.from(oxide,v=>clamp(128+v*2.5,0,255)),n,n,T.RedFormat);
  gasField.wrapS=gasField.wrapT=T.RepeatWrapping;
  gasField.anisotropy=16;gasField.generateMipmaps=true;
  gasField.minFilter=T.LinearMipmapLinearFilter;gasField.magFilter=T.LinearFilter;
  gasField.needsUpdate=true;
  function flame(blue){
    const cv=document.createElement('canvas');cv.width=cv.height=384;
    const ctx=cv.getContext('2d');ctx.translate(192,192);
    ctx.globalCompositeOperation='lighter';
    const gr=ctx.createLinearGradient(0,0,0,19);
    gr.addColorStop(0,'transparent');gr.addColorStop(.83,'white');gr.addColorStop(1,'transparent');
    ctx.fillStyle=gr;
    for(let j=0;j<81;j++){
      ctx.save();ctx.rotate(rnd()*2*PI);ctx.translate(0,43+118*rnd());
      ctx.globalAlpha=.07+.89*rnd()**3;
      ctx.scale(.38+.61*rnd(),.25+rnd()**3);ctx.fillRect(-.8,0,1.6,19);ctx.restore();
    }
    const mat=new T.ShaderMaterial({
      uniforms:{cloud:{value:gasField},spark:{value:new T.CanvasTexture(cv)},phase:{value:0},seed:{value:0},ion:{value:+blue}},
      blending:T.AdditiveBlending,depthWrite:false,transparent:true,
      vertexShader:`
        varying vec2 q;
        void main(){
          q=2.*uv-1.;
          vec4 center=modelViewMatrix[3];
          center.xy+=position.xy*length(modelViewMatrix[0].xyz);
          gl_Position=projectionMatrix*center;
        }
      `,
      fragmentShader:`
        varying vec2 q;
        uniform sampler2D cloud,spark;
        uniform float phase,seed,ion;
        void main(){
          vec2 p=q;
          p.y-=phase*phase*.092;
          float radius=length(p);
          float angle=seed*39.27;
          vec2 a=vec2(cos(angle),sin(angle));
          mat2 rot=mat2(a,vec2(-a.y,a.x));
          vec2 st=rot*p+seed;
          float gas=texture2D(cloud,st*.98+vec2(phase*.13,0.),.64).r;
          float detail=texture2D(cloud,st*2.31+gas*.06-phase*.19,.19).r;
          float warp=texture2D(cloud,st*.69+detail*.073+phase*.16,.42).r;
          float f=(.52*warp+.32*gas+.16*detail)-.5;
          float bore=length(vec2(abs(p.x)-mix(.102,0.,ion),p.y));
          float heat=max(0.,.52-bore+f*.92-phase*.174);
          heat*=1.-smoothstep(.64,.99,radius);
          float glare=exp2(-radius*radius*9.);
          float ember=texture2D(spark,rot*q*.5+.5).a;
          float life=1.-smoothstep(.09,.98,phase);
          float pulse=exp2(-abs(radius-.48+f*.09)*37.)*ion;
          vec3 tint=mix(vec3(1.,.108,.007),vec3(.43,.6,.92),ion);
          vec3 white=mix(vec3(1.,.73,.26),vec3(.86,.94,1.),ion);
          vec3 c=tint*(heat*4.7+pulse+glare*.32)+white*(pow(heat,3.)*66.+ember*3.3);
          gl_FragColor=vec4(c,life);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    const obj=new T.Mesh(new T.PlaneGeometry(1,1),mat);
    (blue?pump:barrel).add(obj);obj.position.set(0,0,blue?-72:-71);obj.visible=false;
    return obj;
  }
  const bursts=[flame(false),flame(true)];
  const age=[5,5],sway=new T.Vector2();
  let last=0,previous=0,swap=0,switchTime=0,bob=0,pace=0,air=0,spin=0,roll=0;
  // Analytic damped-spring step is stable for variable refresh and slow motion.
  function spring(){
    return {x:0,v:0,step(dt,k,f){
      const a=Math.exp(-k*dt),sn=Math.sin(f*dt),cs=Math.cos(f*dt);
      const x=this.x,vel=this.v,b=(vel+k*x)/f;
      this.x=a*(x*cs+b*sn);
      this.v=a*(vel*cs-(f*x+b*k)*sn);
      return this.x
    },zero(){this.x=this.v=0}}
  }
  const boltSpring=spring(),wristSpring=spring(),stepSpring=spring();
  const stock=spring(),cant=spring(),flinch=spring(),shoulder=spring(),hammerStop=spring();
  const springs=[boltSpring,wristSpring,stepSpring,stock,cant,flinch,shoulder,hammerStop];
  let previousStep=0,lastHurt=0,drive=0,side=0,slide=0,reach=0,brace=0;
  let breathPhase=0,effort=0,gripPressure=0,heat=0,port=1,previousAge=5;
  let lastSpray=0,plume=0,barrelTemp=0;
  let lastGround=true,fallSpeed=0,lateral=0;
  const inverse=new T.Quaternion(),twist=new T.Quaternion();
  const lastCam=new V(),launchVelocity=new V(),up=new V(0,1,0);
  let tracking=false;
  const release=[.208,.227];
  for(const shell of ejected)Object.assign(shell.userData,{
    origin:new V(),rot:new T.Quaternion(),toss:new V(),axis:new V(),exit:new V()
  });
  function eject(i,t,cam,spent){
    const u=t-release[i],s=2*i-1;
    if(u<0||u>.56){spent.visible=false;spent.userData.live=false;return}
    const data=spent.userData;
    if(!data.live){
      if(!shotgun.visible||u>.09)return;
      data.live=true;
      barrel.localToWorld(data.origin.set(3.48*s,0,2.48));
      barrel.getWorldQuaternion(data.rot);
      data.toss.set(s*(1.84+.27*rnd()),2.12+.44*rnd(),.37+.19*rnd());
      data.axis.set(1.2+rnd(),s*(1.15+rnd()),s*.69).normalize();
      data.spin=17+rnd()*7;
      if(cam){
        data.origin.applyQuaternion(cam.quaternion).add(cam.position);
        data.rot.premultiply(cam.quaternion);
        data.toss.applyQuaternion(cam.quaternion);
      }
      // The base first slides along the bore. Once the hull is clear,
      // the extractor side-load tips it outward and sets it spinning.
      data.exit.set(0,0,2.42).applyQuaternion(data.rot).sub(data.toss);
      if(cam)data.toss.add(launchVelocity);
    }
    const slideTime=Math.min(.019,u);
    spent.position.copy(data.origin).addScaledVector(data.toss,u).addScaledVector(data.exit,slideTime).addScaledVector(up,-4.905*u*u);
    spent.quaternion.copy(data.rot).multiply(twist.setFromAxisAngle(data.axis,(u-slideTime)*data.spin));
    if(cam){
      inverse.copy(cam.quaternion).invert();
      spent.position.sub(cam.position).applyQuaternion(inverse);spent.quaternion.premultiply(inverse);
    }
    spent.visible=spent.position.z<-.105;
  }
  const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
  const damp=(a,b,lambda,dt)=>T.MathUtils.damp(a,b,lambda,dt);
  // Two-link inverse kinematics in the grip frame. The fingers stay fixed on
  // the weapon and the authored elbow pose chooses which way the joint bends.
  const towardShoulder=new V(),pole=new V(),desired=new V(),wrist=new V(),ikTurn=new T.Quaternion();
  function solveElbow(arm,sign){
    const grip=arm.parent;
    grip.getWorldQuaternion(inverse).invert();
    wrist.setFromMatrixPosition(grip.matrixWorld);
    towardShoulder.set(sign*.21,-.18,-.086).sub(wrist).applyQuaternion(inverse);
    const forearm=.38,upper=.391,d=clamp(towardShoulder.length(),.025,forearm+upper-.001);
    towardShoulder.normalize();
    pole.set(0,0,1).applyQuaternion(arm.quaternion);
    const along=(forearm*forearm-upper*upper+d*d)/(2*d);
    const lateral=Math.sqrt(Math.max(0,forearm*forearm-along*along));
    desired.copy(pole).addScaledVector(towardShoulder,-pole.dot(towardShoulder)).normalize();
    desired.multiplyScalar(lateral).addScaledVector(towardShoulder,along).normalize();
    ikTurn.setFromUnitVectors(pole,desired);
    // Allow soft shoulder travel at the extremes of a weapon swap.
    if(ikTurn.w<.982)ikTurn.identity().rotateTowards(twist.setFromUnitVectors(pole,desired),.38);
    arm.quaternion.premultiply(ikTurn);
  }
  function fireShot(index){
    age[index]=0;
    if(!index){barrelTemp=Math.min(3.1,barrelTemp+1.2);previousAge=0}
    else{heat=Math.min(1.25,heat+.19);port=-port}
    roll=(rnd()-.5)*(index?.045:.14);
    boltSpring.v+=index?22:48;
    wristSpring.v+=index?11:30;
    stock.v+=index?18:68;
    cant.v+=index?port*.41:roll*24;
    if(!index)for(const c of ejected)c.userData.live=false;
    bursts[index].material.uniforms.seed.value=rnd();
  }
  function update(dt,state){
    const {time=0,weapon:requested=0,grounded=true,speed=0,vy=0,dash=0,lookX=0,lookY=0}=state;
    // Keep the old rig on-screen through the lowering phase. Swap only below
    // the lower edge, with the new wrist settled before fire is enabled.
    if(requested!==last){
      previous=last;last=requested;swap=.203;
      // Let the outgoing weapon keep its momentum as it leaves the frame.
      // The new one is brought up from low ready with a soft shoulder stop.
    }
    const previousSwap=swap,lowering=swap>.125;
    swap=Math.max(0,swap-dt);
    if(lowering&&swap<=.125){boltSpring.zero();wristSpring.zero();stock.zero();cant.zero()}
    if(swap<=.049&&previousSwap>.049&&dt<.09)shoulder.v+=7;
    const weapon=swap>.125?previous:last;
    switchTime=swap>.125?1-smooth(.125,.203,swap):smooth(.0,.125,swap);
    if((state.spray||0)>lastSpray){
      plume=1;blood.value.set(rnd(),rnd(),1)
    }
    lastSpray=state.spray||0;
    plume=Math.max(0,plume-dt*.119);
    blood.value.z=Math.max(smooth(.02,.68,plume),Math.min(1,3*(state.soak||0)))+smooth(.1,1,state.soak||0);
    barrelTemp*=Math.exp(-dt*1.32);
    heat*=Math.exp(-dt*1.18);
    radiance.value.set(weapon?0:.3+barrelTemp,weapon?.47+(state.charge??1)*1.25+.2*Math.cos(time*12)+2*(1-smooth(0,.11,age[1])):0);
    // The case inherits the shooter's velocity only at separation. Turns, dashes
    // or landings after that point should leave it on its own ballistic arc.
    if(state.worldCam){
      if(tracking&&dt>0)launchVelocity.subVectors(state.worldCam.position,lastCam).multiplyScalar(1/dt).clampLength(0,34);
      lastCam.copy(state.worldCam.position);
    }
    tracking=!!state.worldCam;
    shotgun.visible=weapon===0;plasma.visible=weapon===1;
    const missing=1-Math.ceil(9*clamp(state.charge??1,0,1))/9;
    meter.visible=missing>0;meter.scale.x=Math.max(.01,missing);meter.position.x=3.78*(1-missing);
    const kick=clamp(boltSpring.step(dt,weapon?35:17,weapon?59:27),-.17,1.12);
    const stockTravel=stock.step(dt,weapon?41:29,weapon?73:39);
    const flex=wristSpring.step(dt,18,26);
    const t=age[0],p=age[1];
    // Receiver stop, lift stop and locking shoulder. These impulses belong
    // to the mechanical timeline and do not depend on the render rate.
    if(!weapon&&t<.79){
      if(previousAge<.239&&t>=.239){hammerStop.v+=16;cant.v+=.41}
      if(previousAge<.46&&t>=.46)hammerStop.v-=7;
      if(previousAge<.638&&t>=.638){hammerStop.v-=27;wristSpring.v+=7;cant.v-=.97}
    }
    previousAge=t;
    const stop=hammerStop.step(dt,23,45);
    const impact=state.hurt||0;
    if(impact>lastHurt+.22){
      const angle=state.impactYaw||0;
      flinch.v-=Math.sin(angle)*43;
      cant.v+=Math.sin(angle)*2.28;
      shoulder.v-=19+Math.cos(angle)*8;
    }
    lastHurt=impact;
    const deflect=flinch.step(dt,13,22),shoulderTravel=shoulder.step(dt,16,25);
    const twistAngle=cant.step(dt,17,31);
    if(!lastGround&&grounded)stepSpring.v-=Math.min(66,fallSpeed*4.25);
    if(!grounded)fallSpeed=Math.max(0,-vy);
    lastGround=grounded;
    // One half-stride per boot sound. Correct the step phase at contact,
    // retaining the residual error in the inertial layers below.
    if(grounded)bob+=dt*speed*PI/.31;
    if(grounded&&state.step>previousStep+.12){
      bob=Math.round(bob/PI)*PI;
      stepSpring.v-=speed*(6.5+1.5*Math.cos(bob));
    }
    previousStep=state.step||0;
    const compression=stepSpring.step(dt,15,23);
    // A fast and slow response to the same velocity give a bounded
    // inertial offset on starting, stopping, reversing or air-dashing.
    const forward=clamp(state.forward??speed,-1.35,1.35),strafe=clamp(state.strafe||0,-1,1);
    side=damp(side,strafe,31,dt);lateral=damp(lateral,strafe,9,dt);
    drive=damp(drive,forward,27,dt);reach=damp(reach,forward,9,dt);
    const drift=side-lateral,thrust=drive-reach;
    slide=damp(slide,Math.sin(PI*.65*dash),dash?30:14,dt);
    brace=damp(brace,state.held?1:0,14,dt);
    gripPressure=damp(gripPressure,Math.max(impact*.86,slide,brace*.55,speed*.24),12,dt);
    pace=damp(pace,grounded?speed:0,11,dt);
    air=damp(air,clamp(vy*.122,-1.3,1.3),8,dt);
    const refresh=clamp(1/(Math.max(dt,.002)*60),.41,3.52);
    sway.x=damp(sway.x,clamp(lookX*refresh*49,-2.5,2.5),14,dt);
    sway.y=damp(sway.y,clamp(lookY*refresh*35,-1.7,1.7),14,dt);
    const fatigue=Math.max(speed,slide,1-smooth(8,65,state.hp??100));
    effort=damp(effort,fatigue,fatigue>effort?2.4:.67,dt);
    breathPhase+=dt*(1.84+effort*1.74+.14*Math.sin(time*.87));
    const breath=(Math.sin(breathPhase)-.17*Math.sin(breathPhase*2-.4))*(1+.57*effort-.47*brace);
    const movement=pace*(1-.35*brace-.4*slide);
    const b=(Math.sin(bob+.18)+.12*Math.sin(3*bob-.71))*movement;
    const rise=(Math.cos(bob*2-1.94)+.17*Math.cos(bob*4+.17))*movement;
    // The support hand first breaks the barrels down, rotates the gun
    // to expose the feed, then drives it home ahead of the wrist return.
    const unlatch=smooth(.062,.133,t)-smooth(.599,.688,t);
    const cycle=smooth(.097,.244,t)-smooth(.527,.638,t);
    const torque=weapon?0:smooth(.077,.275,t)-smooth(.53,.726,t);
    const heave=weapon?0:smooth(.145,.25,t)-smooth(.279,.443,t);
    const seat=weapon?0:smooth(.459,.563,t)-smooth(.57,.689,t);
    const lower=swap>.125?1:-1;
    const base=weapon?18.7:17.2;
    rig.position.set(13.6+b*1.09+.19*Math.sin(breathPhase*.79)+sway.x-2.4*torque-lateral*.78-drift*1.24+deflect+switchTime*(1.6+lower*1.9)-.64*heave,
      -base+breath*.28+rise*.57-air*.85+sway.y-18*switchTime-2.43*slide+4.51*torque+compression*1.29+shoulderTravel+.28*flex+.51*heave-.73*seat+.3*brace,
      -39.53+stockTravel*5.4+kick*1.26-1.44*pace-.32*rise+.27*b-1.38*torque+6*switchTime+thrust*2.17+slide*1.2+.42*breath-1.24*heave+.73*seat+stop).multiplyScalar(.01);
    rig.rotation.set(.039+kick*.157+flex*.026-air*.026+.003*breath+torque*.02-.31*switchTime-.077*slide+compression*.023+shoulderTravel*.045+.006*rise-.018*thrust+.032*stop,
      .121+.008*b-sway.x*.009-.079*torque+.019*drift-deflect*.009+.027*switchTime*lower+.013*seat,
      -.024+b*.025+roll*kick*.53+twistAngle+torque*.302-.26*switchTime-.12*slide+lateral*.04+drift*.046+.041*heave-.04*seat,'YXZ');
    const pivot=cycle+.033*stop;
    hinge.rotation.x=-.395*pivot;
    hinge.position.set(0,-3.8+5.72*pivot,-3.6-8.8*pivot+.26*stockTravel);
    const lift=smooth(.373,.46,t)-smooth(.551,.601,t);
    carrier.position.set(0,-5.86*(1-lift),4.2);
    latch.rotation.y=-.64*unlatch;
    latch.rotation.x=-.066*unlatch+.041*stop;
    extractor.position.z=2.3*(smooth(.158,.208,t)-smooth(.238,.33,t));
    locks.position.z=1.44*unlatch+.55*stockTravel+.18*stop;
    for(let i=0;i<2;i++){
      const hammerTime=t-i*.008;
      hammers[i].rotation.x=-.85*(smooth(0,.036,hammerTime)-smooth(.198,.311,hammerTime))+.066*stop;
      const r=rounds[i],s=i*2-1;
      eject(i,t,state.worldCam,ejected[i]);
      const ejectTime=release[i];
      r.visible=t<ejectTime||t>=.334;
      if(t<ejectTime){
        r.position.set(3.48*s,0,.18+extractor.position.z);
        r.rotation.set(0,0,0);
      }else{
        const load=1-smooth(.462+i*.012,.529+i*.012,t),rise=smooth(.373,.46,t);
        r.position.set(3.48*s,-5.86*(1-rise),.18+load*7.16-2.32*(1-smooth(.334,.377,t)));
        r.rotation.set(-.065*(1-rise),0,s*.12*load);
      }
      const f=bursts[i],u=age[i]/(i?.059:.092);
      f.visible=u<1;
      if(f.visible){f.material.uniforms.phase.value=u;f.scale.setScalar((i?34:63)*(1+.73*u));}
      age[i]+=dt;
    }
    for(const {arm,sign,thumb,slider,fingers,tip,owner} of arms){
      if(owner!==weapon)continue;
      const support=sign<0,lever=support?1:.49;
      const exert=gripPressure+.22*seat;
      arm.rotation.y=sign*(1.04+.03*b-.19*torque-.07*flex+.016*lateral+.042*drift+.052*switchTime);
      arm.rotation.x=.57+flex*.196-.15*air+.034*compression+.043*thrust+.08*slide+lever*(.057*seat-.059*heave+.055*stop);
      arm.rotation.z=sign*(.017*b+.064*flex+lever*(.063*exert+.057*torque-.055*seat)+.046*shoulderTravel);
      solveElbow(arm,sign);
      slider.position.z=1.23*flex-.71*torque+.26*compression+.49*stockTravel+.23*exert+stop*.35;
      thumb.rotation.x=.027*breath+flex*.18-.17*torque+.055*exert-.074*heave;
      thumb.rotation.z=sign*((support?.24:.076)+flex*.083+.15*torque+.11*switchTime+.044*exert-.096*seat);
      tip.rotation.x=-.123-.12*flex+.031*breath+.23*torque-.12*exert+.08*heave;
      tip.rotation.z=sign*(.084+.09*torque-.11*flex+.042*stop);
      for(let i=0;i<fingers.length;i++){
        const trigger=sign>0&&i===0;
        const squeeze=trigger?Math.max(.27*brace,.32*(1-smooth(.03,.124,age[owner]))):.036+flex*.073+.042*exert;
        fingers[i].rotation.z=sign*(squeeze-.082*torque+.042*switchTime+.013*Math.sin(breathPhase+i*.67));
      }
    }
    const target=weapon?(.9-(state.charge??1))*3.2:Math.min(1.15,barrelTemp*.47)*1.69;
    const index=gauges[weapon];
    index.rotation.y=damp(index.rotation.y,target+.175*flex+.023*b+.021*Math.sin(time*24),17,dt);
    // The opposing capacitors fire alternately. Pressure opens the shutters
    // over the cooling fins and runs the rotor down gradually after a volley.
    const discharge=smooth(0,.019,p)*(1-smooth(.019,.086,p));
    pump.position.z=2.03*discharge+(weapon?kick*1.67:0);
    shutters.position.z=damp(shutters.position.z,.84*smooth(.04,.85,heat)+.13*discharge,17,dt);
    shutters.position.y=.52*shutters.position.z;
    for(let i=0;i<feed.length;i++){
      const primary=port===i*2-1;
      const u=primary?p:p-.015;
      feed[i].position.z=-3.58-(primary?1.41:.59)*smooth(0,.021,u)*(1-smooth(.021,.079,u));
    }
    const rpm=p<.12?22+4*heat:1.4+heat*6;
    const initial=spin;
    spin=damp(spin,rpm,p<.12?17:5,dt);
    rotor.rotation.z=(rotor.rotation.z+(initial+spin)*dt*.5)%(2*PI);
    // Out of the way while the hands are busy.
    const stow=state.stow||0;rig.visible=stow<.97;rig.position.y-=.40*stow;rig.position.z+=.10*stow;rig.rotation.x-=.55*stow;
    grasp(state.hands)
  }
  // Each hand: where the palm is in metres, how it is turned, and how hard it is closed. The gloves were made
  // to lie under a gun. With the palm turned to the floor the thumb is on the other side, so then each arm
  // wears the glove of the other: `far`.
  function grasp(list){
    fists.visible=!!list;if(!list)return;
    const fine=!!list[0].curl;for(const g of bare)g.visible=!fine;for(const g of quick)g.visible=fine;if(fine)return feel(list);
    arms.slice(-4,-2).forEach(({arm,sign,thumb,tip,slider,fingers},i)=>{
      const o=list[i],g=bare[i];g.position.set(o.x,o.y,o.z).multiplyScalar(100);g.rotation.set(o.rx,o.ry,o.rz,'YXZ');
      arm.rotation.set(.57,sign*1.04,0);g.updateMatrixWorld(true);solveElbow(arm,o.far?-sign:sign);slider.position.z=1.6*o.grip;
      thumb.rotation.set(.05,0,sign*(.10+.5*o.grip));tip.rotation.set(-.15-.4*o.grip,0,sign*.1);for(const f of fingers)f.rotation.z=sign*(.02+.32*o.grip)
    })
  }
  // Shoulder, elbow and wrist of an arm without a gun. The elbow stands off to the side, `lift` radians over the
  // level of the line between the other two, and the forearm turns with the hand. No wrist bends past a third of a turn.
  const elbow=new V(),upArm=new V(),across=new V(),axes=new T.Matrix4(),UPPER=.391,FORE=.38;
  function bend(arm,sign,lift){
    const g=arm.parent;wrist.setFromMatrixPosition(g.matrixWorld);g.getWorldQuaternion(inverse);
    elbow.set(sign*.21,-.20,-.06);towardShoulder.copy(wrist).sub(elbow);const d=clamp(towardShoulder.length(),.12,UPPER+FORE-.004);towardShoulder.normalize();
    const along=(UPPER*UPPER-FORE*FORE+d*d)/(2*d),off=Math.sqrt(Math.max(0,UPPER*UPPER-along*along));
    pole.set(sign*Math.cos(lift),Math.sin(lift),.12);pole.addScaledVector(towardShoulder,-pole.dot(towardShoulder)).normalize();
    elbow.addScaledVector(towardShoulder,along).addScaledVector(pole,off);desired.copy(elbow).sub(wrist).normalize();
    pole.set(0,0,1).applyQuaternion(inverse);const turn=Math.acos(clamp(pole.dot(desired),-1,1));if(turn>1.1)desired.lerp(pole,1-1.1/turn).normalize();
    upArm.set(0,1,0).applyQuaternion(inverse);upArm.addScaledVector(desired,-upArm.dot(desired)).normalize();across.crossVectors(upArm,desired);
    arm.quaternion.setFromRotationMatrix(axes.makeBasis(across,upArm,desired)).premultiply(inverse.invert())
  }
  // The hands that feel. `curl` bends each finger at the knuckle, `hook` only its two outer joints, `fan` spreads
  // them, `thumb` is how far it is folded and how far it stands off. The place given is that of the wrist.
  function feel(list){
    arms.slice(-2).forEach(({arm,sign,slider,fingers},i)=>{
      const o=list[i],g=quick[i];g.position.set(o.x,o.y,o.z).multiplyScalar(100);g.rotation.set(o.rx,o.ry,o.rz,'YXZ');
      g.updateMatrixWorld(true);bend(arm,sign,o.lift||0);slider.position.z=1.1*o.hook;
      fingers.forEach((f,j)=>{
        if(j>3){const [fold,off]=o.thumb;f.root.rotation.set(-.30-.35*fold,sign*(1.02*off+.12-.55*fold),sign*-.75);f.mid.rotation.x=-.12-.55*fold;f.tip.rotation.x=-.08-.75*fold;return}
        const c=o.curl[j],h=o.hook;f.root.rotation.set(-1.25*c+.10*h,-sign*(j-1.35)*(.035+.16*o.fan),0);f.mid.rotation.x=-.06-1.45*c-1.15*h;f.tip.rotation.x=-.04-.85*c-.80*h
      })
    })
  }
  function reset(){
    age[0]=age[1]=5;
    lastSpray=plume=barrelTemp=0;
    swap=previous=switchTime=bob=air=pace=last=spin=roll=fallSpeed=lateral=0;
    for(const n of gauges)n.rotation.y=0;
    tracking=false;launchVelocity.set(0,0,0);
    for(const s of springs)s.zero();
    previousStep=lastHurt=drive=side=slide=reach=brace=0;
    breathPhase=effort=gripPressure=heat=rotor.rotation.z=0;
    port=1;previousAge=5;shutters.position.set(0,0,0);lastGround=true;
    sway.set(0,0);update(0,{});
  }
  reset();
  // The gun is drawn by its own camera, with its own field of view. Find the point of
  // the world, a given distance ahead, that shares a pixel with the end of the barrel.
  function muzzle(index,cam,out,depth=.9){
    bursts[index].updateWorldMatrix(true,false);
    out.setFromMatrixPosition(bursts[index].matrixWorld)
      .applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    const lens=cam.projectionMatrix.elements;
    return out.set(out.x/lens[0]*depth,out.y/lens[5]*depth,-depth).applyQuaternion(cam.quaternion).add(cam.position)
  }
  return {update,fire:fireShot,reset,muzzle,rip:null,edges};
}
