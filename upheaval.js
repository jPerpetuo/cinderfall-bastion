import * as T from 'three';
import {solid,brokenDeck} from 'terrain';
import {device} from 'device';

// A struck deck comes apart. The plates carry the real floor finish, heave up, tilt,
// and later settle back into the exact place they left.
const V=T.Vector3,{PI,cos,sin,min,max,hypot,floor:whole,abs}=Math;
const LOW=device.handheld;
function dice(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
const smooth=(a,b,x)=>{x=min(1,max(0,(x-a)/(b-a)));return x*x*(3-2*x)};

// Broken edges must agree on both sides, so a point's offset depends only on where it is.
function chip(x,z,k){
  const h=sin(whole(x*4096)*127.1+whole(z*4096)*311.7+k)*43758.5453;
  return h-whole(h)-.5
}
// Voronoi cells over the unit disc, smaller toward the middle. Lengths along y are metres.
function fracture(count,cuts){
  const r=dice(40961),sites=[];
  for(let i=0;i<count;i++){
    const d=((i+.5)/count)**.64*1.02,a=i*2.39996+(r()-.5)*.9;
    sites.push([d*cos(a)+(r()-.5)*.09,d*sin(a)+(r()-.5)*.09])
  }
  for(let i=0;i<27;i++){const a=(i+.4*r())/27*2*PI;sites.push([1.21*cos(a),1.21*sin(a)])}
  const position=[],normal=[],home=[],index=[];
  for(let i=0;i<count;i++){
    const [cx,cz]=sites[i];let cell=[[-2,-2],[2,-2],[2,2],[-2,2]];
    for(let j=0;j<sites.length&&cell.length;j++){
      if(j===i)continue;
      const [x,z]=sites[j],nx=x-cx,nz=z-cz,limit=(x*x+z*z-cx*cx-cz*cz)/2,next=[];
      for(let k=0;k<cell.length;k++){
        const a=cell[k],b=cell[(k+1)%cell.length],u=limit-a[0]*nx-a[1]*nz,v=limit-b[0]*nx-b[1]*nz;
        if(u>=0)next.push(a);
        if(u>=0!==v>=0){const t=u/(u-v);next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}
      }
      cell=next
    }
    // Split each edge and push the joints off the line.
    const ring=[];
    for(let k=0;k<cell.length;k++){
      const a=cell[k],b=cell[(k+1)%cell.length],l=hypot(b[0]-a[0],b[1]-a[1]);
      if(l<.004)continue;
      ring.push(a);
      for(let c=1;c<=cuts;c++){
        // Walk the edge in one agreed direction. Both neighbours then get the same points.
        const flip=a[0]>b[0]||a[0]===b[0]&&a[1]>b[1],u=c/(cuts+1),w=flip?1-u:u,p=flip?b:a,q=flip?a:b;
        const x=p[0]+(q[0]-p[0])*w,z=p[1]+(q[1]-p[1])*w;
        ring.push([x+chip(x,z,1.7)*l*.17,z+chip(x,z,5.3)*l*.17])
      }
    }
    const rank=r(),far=hypot(cx,cz),n=ring.length;
    const put=(x,y,z,nx,ny,nz)=>{
      position.push(x,y,z);normal.push(nx,ny,nz);home.push(cx,cz,rank,far);return position.length/3-1
    };
    const lip=.955,mid=put(cx,0,cz,0,1,0),first=mid+1;
    for(const [x,z] of ring)put(cx+(x-cx)*lip,0,cz+(z-cz)*lip,0,1,0);
    for(let k=0;k<n;k++)index.push(mid,first+(k+1)%n,first+k);
    // Chipped lip, then the raw break.
    for(let k=0;k<n;k++){
      const [x,z]=ring[k],[u,v]=ring[(k+1)%n],l=hypot(u-x,v-z)||1,nx=(v-z)/l,nz=(x-u)/l;
      const at=(px,pz,s,y,ax,ay,az)=>put(cx+(px-cx)*s,y,cz+(pz-cz)*s,ax,ay,az);
      const a=at(x,z,lip,0,nx*.7,.7,nz*.7),b=at(u,v,lip,0,nx*.7,.7,nz*.7);
      const c=at(x,z,1,-.022,nx*.7,.7,nz*.7),d=at(u,v,1,-.022,nx*.7,.7,nz*.7);
      const e=at(x,z,1,-.022,nx,0,nz),f=at(u,v,1,-.022,nx,0,nz);
      const g=at(x,z,.88,-.24-.1*rank,nx,-.2,nz),h=at(u,v,.88,-.24-.1*rank,nx,-.2,nz);
      index.push(a,b,c,c,b,d,e,f,g,g,f,h)
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geo.setAttribute('home',new T.Float32BufferAttribute(home,4));
  geo.setIndex(index);return geo
}

// A curved horn, or a splinter when it has few sides. Worn ridges, chips along the
// edges and dull bone at the point.
export function horn(seed,bend,sides,rough){
  const r=dice(seed),rings=LOW?5:9,p=[],c=[],uv=[],index=[];
  const flute=Array.from({length:sides},()=>.72+.5*r());
  for(let j=0;j<=rings;j++){
    const t=j/rings,w=(1-t)**.82*(1+.13*sin(t*23+seed))*(j?1:1.5),nick=Array.from({length:sides},()=>1+rough*(r()-.6));
    for(let i=0;i<=sides;i++){
      const k=i%sides,a=k/sides*2*PI+t*.9,s=w*flute[k]*nick[k];
      p.push(cos(a)*s+bend*t*t*7,t+(j&&j<rings?.05*rough*(nick[k]-1):0),sin(a)*s);uv.push(i/sides,t);
      const bone=smooth(.3,1,t);
      c.push(.07+.27*bone,.052+.2*bone,.042+.138*bone)
    }
  }
  for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
    const a=j*(sides+1)+i,b=a+sides+1;index.push(a,b,a+1,a+1,b,b+1)
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();return geo
}

export function upheaval(scene,mat){
  const pattern=fracture(LOW?30:54,LOW?1:2),points=pattern.attributes.position,homes=pattern.attributes.home;
  const idle=[],live=[],turn=new T.Vector2();
  // Plates on ramps and ledges start from the surface they belong to. A plate that
  // would cross an edge or a floor grate stays out.
  function seat(o,patch){
    const rest=o.mesh.geometry.attributes.rest,{x,z}=patch,ca=cos(o.turn),sa=sin(o.turn),s=o.span;
    const at=(px,pz)=>turn.set(x+(px*ca+pz*sa)*s,z+(pz*ca-px*sa)*s);
    for(let i=0;i<points.count;){
      let j=i;const cx=homes.getX(i),cz=homes.getY(i),k=homes.getZ(i);
      at(cx,cz);const level=patch.height(turn.x,turn.y);
      let whole_=level===level&&!(level<.01&&abs(turn.y)<30.2&&abs(abs(turn.x)-13.45)<.62+.13*s)&&!solid(turn.x,level+.25,turn.y);
      for(;j<points.count&&homes.getX(j)===cx&&homes.getY(j)===cz&&homes.getZ(j)===k;j++){
        at(points.getX(j),points.getZ(j));const h=patch.height(turn.x,turn.y);
        if(!(abs(h-level)<.42))whole_=false;
        rest.setXY(j,h-patch.h,level-patch.h)
      }
      if(!whole_)for(let q=i;q<j;q++)rest.setXY(q,0,-99);
      i=j
    }
    rest.needsUpdate=true
  }
  function plates(patch,span,seconds){
    let o=idle.pop();
    if(!o){
      const geo=new T.BufferGeometry();geo.index=pattern.index;
      for(const id of ['position','normal','home'])geo.setAttribute(id,pattern.attributes[id]);
      geo.setAttribute('rest',new T.BufferAttribute(new Float32Array(points.count*2),2).setUsage(T.DynamicDrawUsage));
      const finish=mat.deck?brokenDeck(mat.deck,mat.field):mat.steel.clone();
      o={mesh:new T.Mesh(geo,finish),dials:finish.userData.dials||{beat:{value:0},shut:{value:0},span:{value:1},ember:{value:0}}};
      o.mesh.name='Attack / plates';o.mesh.frustumCulled=false;o.mesh.receiveShadow=true;o.mesh.renderOrder=1
    }
    o.span=span;o.turn=(patch.x*1.7+patch.z*2.9)%(2*PI);o.age=0;o.life=seconds;
    o.mesh.position.set(patch.x,patch.h,patch.z);o.mesh.rotation.y=o.turn;
    seat(o,patch);o.dials.span.value=span;o.dials.beat.value=o.dials.shut.value=0;o.dials.ember.value=1;
    scene.add(o.mesh);live.push(o);return o
  }

  // Thorns. One instanced draw per horn shape for every thicket on the floor.
  const HORNS=LOW?36:120,bone=new T.MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:0});
  bone.onBeforeCompile=shader=>{
    shader.uniforms.grime={value:mat.field};
    shader.vertexShader='varying vec3 husk;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     husk=vec3(uv,position.y);
     #ifdef USE_INSTANCING
       husk.x+=instanceMatrix[3].x*.37+instanceMatrix[3].z*.61;
     #endif`);
    // Long cracks, soot in the hollows, and the meat it tore through on the way up.
    shader.fragmentShader='varying vec3 husk;uniform sampler2D grime;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 broad=texture2D(grime,husk.xy*vec2(.7,.33)).rgb,grain=texture2D(grime,husk.xy*vec2(3.1,.42)).rgb;
     float split=smoothstep(.55,.66,grain.r*.62+broad.g*.42);
     diffuseColor.rgb*=(.45+1.05*grain.g)*(1.-.72*split);
     float gore=smoothstep(.2,.42,broad.b*.75+grain.b*.3-husk.z*.72);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.082,.0045,.003)*(.4+grain.r),gore*.94);`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor+.2*split,.2,gore);`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     totalEmissiveRadiance+=vec3(.44,.037,.006)*exp(-husk.z*6.5);`)
  };
  const meshes=[horn(11,.34,LOW?5:7,.3),horn(29,.6,LOW?5:6,.42),horn(53,.1,4,.8)].map((geo,i)=>{
    const mesh=new T.InstancedMesh(geo,bone,HORNS);mesh.name='Attack / thorns '+i;
    mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=!device.lean;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh
  });
  const thickets=[],dummy=new T.Object3D();dummy.rotation.order='YXZ';
  // Rows run outward from the blade, with room to step between them.
  function thorns(patch,reach,seconds,clear=1.05){
    const r=dice(whole(patch.x*31+patch.z*977)+7919),spokes=LOW?6:8,list=[];
    const lead=r()*2*PI;
    for(let k=0;k<spokes;k++){
      const heading=lead+(k+.5*(r()-.5))/spokes*2*PI,steps=LOW?2:3;
      for(let j=0;j<steps;j++){
        const u=(j+.35+.5*r())/steps,far=clear+(reach-clear)*u,a=heading+(r()-.5)*.34;
        const px=patch.x+cos(a)*far,pz=patch.z+sin(a)*far,tall=(.62+.72*r())*(1.12-.42*u);
        const group=LOW?1:3;
        for(let q=0;q<=group;q++){
          // One tall horn and a few short ones crowding its root. Only the tall one cuts.
          const x=px+(q?(r()-.5)*.62:0),z=pz+(q?(r()-.5)*.62:0),y=patch.height(x,z);
          const h=q?tall*(.2+.3*r()):tall,lean=(q?.35:.16)+.42*r();
          if(!(y===y)||solid(x,y+.2,z))continue;
          list.push({x,y,z,h,w:h*(.062+.03*r())+.018,yaw:-a+(r()-.5)*(q?2.4:.7),lean,late:.02+.2*u+.05*r(),cuts:!q,kind:whole(r()*3)})
        }
      }
    }
    thickets.push({list,age:0,life:seconds,patch});return list
  }
  function tick(dt,ember){
    for(let i=live.length-1;i>=0;i--){
      const o=live[i];o.age+=dt;
      o.dials.beat.value=o.age;o.dials.shut.value=max(0,(o.age-o.life)/1.5);
      o.dials.ember.value=max(0,1-o.age/(o.life+.4));
      if(o.age>o.life+1.5){scene.remove(o.mesh);idle.push(o);live.splice(i,1)}
    }
    let moving=false;
    for(let i=thickets.length-1;i>=0;i--){
      const t=thickets[i];t.age+=dt;if(t.age<.6||t.age>t.life)moving=true;
      if(t.age>t.life+.7){thickets.splice(i,1);moving=true}
    }
    if(!moving&&!grown)return;
    grown=moving;
    for(const m of meshes)m.count=0;
    for(const t of thickets)for(const k of t.list){
      const mesh=meshes[k.kind];if(mesh.count>=HORNS)continue;
      // They burst out past their length, settle, and are later drawn back down.
      const u=(t.age-k.late)/.13,gone=smooth(0,1,(t.age-t.life-k.late)/.45);
      const up=u<=0?0:u<1?1.16*(1-(1-u)**3):1+.16*Math.exp(-(u-1)*2.2)*cos((u-1)*2.4);
      const f=up*(1-gone);if(f<.02)continue;
      dummy.position.set(k.x,k.y-.05-(1-f)*.12,k.z);dummy.rotation.set(0,k.yaw,-k.lean);
      dummy.scale.set(k.w*(.6+.4*f),k.h*f,k.w*(.6+.4*f));dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++,dummy.matrix)
    }
    for(const m of meshes)m.instanceMatrix.needsUpdate=true
  }
  let grown=false;
  // The first standing horn that a body of this radius touches.
  function touch(p,radius){
    for(const t of thickets){
      if(t.age>t.life||hypot(p.x-t.patch.x,p.z-t.patch.z)>t.patch.r+1)continue;
      for(const k of t.list){
        if(!k.cuts||t.age<k.late+.05||p.y>k.y+k.h*.8||p.y<k.y-.6)continue;
        const out=sin(k.lean)*k.h*.4,x=k.x+cos(k.yaw)*out,z=k.z-sin(k.yaw)*out;
        if(hypot(p.x-x,p.z-z)<radius+.13)return k
      }
    }
    return null
  }
  function clear(){
    while(live.length){const o=live.pop();scene.remove(o.mesh);idle.push(o)}
    thickets.length=0;grown=false;for(const m of meshes)m.count=0
  }
  return {plates,thorns,tick,touch,clear,thickets,live}
}
