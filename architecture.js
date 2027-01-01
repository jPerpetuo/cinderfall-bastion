// Ares / Bastion. Shared casts are exported from the linked Blender stage.
// UV density is local to each face, so normals stay stable on angled flanges.
import {bytes} from 'packed';
import * as T from 'three';
import {bastion} from 'bastion';
import {relief} from 'surfaces';
import {device,packer} from 'device';

function decode([count,text],palette){
 const raw=bytes(text),d=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
 const pos=new Float32Array(3*count),norm=new Int8Array(3*count);
 const color=new Float32Array(3*count),uv=new Float32Array(2*count),paint=new Float32Array(4*count);
 const offset=count*11,idx=new Uint16Array((raw.byteLength-offset)/2);
 for(let i=0;i<idx.length;i++)idx[i]=d.getUint16(offset+i*2,true);
 for(let i=0;i<count;i++){
   const k=i*11,p=i*3,u=i*2,s=i*4;
   for(let j=0;j<3;j++){
     pos[p+j]=d.getInt16(k+2*j,true)*.001;
     norm[p+j]=d.getInt8(k+6+j)
   }
   const nx=Math.abs(norm[p]),ny=Math.abs(norm[p+1]),nz=Math.abs(norm[p+2]);
   const x=nx>=ny&&nx>=nz,y=ny>nx&&ny>=nz;
   uv[u]=pos[p+(x?2:0)]*.52;uv[u+1]=pos[p+(y?2:1)]*.52;
   const finish=d.getUint8(k+9),[col,metal,rough,light]=palette[finish];
   col.toArray(color,p);
   paint[s]=d.getUint8(k+10)/255;
   paint[s+1]=metal;
   paint[s+2]=rough;
   // Negative flags mark copper seals and thermal sources in the cryo variant.
   // Banked coals only live on the hot side. Lamp glass takes its colour from the fixture.
   paint[s+3]=finish===4?-100:finish===19?-200-light:finish===9||finish===13||finish===17?-light:light
 }
 const g=new T.BufferGeometry();
 for(const [id,a,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',color,3],['finish',paint,4]])
   g.setAttribute(id,new T.BufferAttribute(a,n,id==='normal'));
 g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingBox();g.computeBoundingSphere();
 return g
}

function steel(m){
 const mat=m.steel.clone();
 mat.name='Foundry iron / linked castings';mat.color.set(0xffffff);mat.normalScale.set(1,1);
 mat.vertexColors=true;mat.metalness=1;mat.roughness=.95;
 mat.onBeforeCompile=shader=>{
   const vars=`
     varying vec3 vCasting;
     varying vec4 vFinish;
     varying vec3 vForgeN;
   `;
   shader.uniforms.forgeField={value:m.field};shader.uniforms.rainCoat=m.field.rainUniform;
   shader.vertexShader=vars+'attribute vec4 finish;\n'+shader.vertexShader
     .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       mat4 unit=modelMatrix*instanceMatrix;
       vCasting=(unit*vec4(position,1.)).xyz;
       vForgeN=normalize(mat3(unit)*normal);
       vFinish=finish;
       bool ice=false;
       if(finish.w<0.){
         if(finish.w< -150.){
            if(ice)vColor.rgb=vec3(.012,.014,.016);
            vFinish.w=ice?0.:-finish.w-200.;
         }else if(finish.w< -30.){
            if(ice)vColor.rgb=vec3(.035,.107,.182);
            vFinish.w=0.;
         }else{
            if(ice)vColor.rgb=vec3(.124,.586,1.);
            vFinish.w=-finish.w;
         }
       }
     `);
   shader.fragmentShader=vars+relief+'uniform sampler2D forgeField;uniform float rainCoat;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
       #include <map_fragment>
       vec3 posF=vCasting;
       vec3 Nf=abs(vForgeN);
       vec2 stationUV=(Nf.y>.68)?posF.xz:(Nf.x>Nf.z?posF.zy:posF.xy);
       vec2 stainUV=stationUV+.178*vec2(posF.x+posF.z,posF.y+.42*posF.x);
       vec3 scaleF=texture2D(forgeField,stainUV*.087).rgb;
       vec3 patinaF=texture2D(forgeField,stainUV*.916).rgb;
       float leak=texture2D(forgeField,stainUV*vec2(.695,.057)+.017*scaleF.rb).g;
       float oilF=smoothstep(.503,.687,leak*.56+scaleF.b*.32+patinaF.b*.12);
       float skinF=smoothstep(.545,.652,.45*patinaF.r+.38*scaleF.g+.17*leak);
       float wetF=rainCoat*(1.-smoothstep(29.,31.,abs(posF.x)))*(.18+.7*Nf.y+.19*oilF);
       float access=mix(.26,1.,vFinish.x);
       float soilF=1.-smoothstep(-.013,.56,posF.y);
       diffuseColor.rgb*=clamp(.59+scaleF.r*1.35,.76,1.49)*(1.-.54*oilF)*(1.-.51*soilF)*access;
       diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2))),diffuseColor.rgb,.74);
    `)
    .replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       float rustF=skinF*(.46+.52*vFinish.y);
       diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.034,.018,.012),vec3(.088,.036,.018),smoothstep(.40,.60,patinaF.b))*access*(.46+patinaF.g),rustF*.81);
       roughnessFactor=clamp(roughnessFactor*vFinish.z+.19*rustF-.09*oilF-.39*wetF,.149,.95);
    `)
    .replace('#include <metalnessmap_fragment>',`
       #include <metalnessmap_fragment>
       metalnessFactor*=vFinish.y*(1.-.76*rustF);
    `)
    .replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       normal=reliefNormal(normal,-vViewPosition,(.0013*patinaF.g-.0019*rustF)*(1.-smoothstep(5.,17.,length(vViewPosition))),faceDirection);
    `)
    .replace('#include <emissivemap_fragment>',`
       #include <emissivemap_fragment>
       // Coals are lumpy: most of the bed is ash, a few seams still burn.
       float coalF=texture2D(forgeField,stainUV*2.3).r*.6+texture2D(forgeField,stainUV*6.1).g*.4;
       float bedF=vFinish.w<1.3?.05+2.2*smoothstep(.50,.66,coalF):.84+patinaF.g*.31;
       totalEmissiveRadiance+=vColor.rgb*vFinish.w*bedF;
       // Just enough bounce to keep a silhouette in the unlit bays.
       totalEmissiveRadiance+=diffuseColor.rgb*access*vec3(.030,.033,.037);
    `);
 };
 mat.customProgramCacheKey=()=>'forge-casting-v5';
 return mat
}

// Only the shell of the yard, plus the thick door frames of the lanes that are open.
const around=bastion.stage.filter(([d,name,x,y,z])=>{
 if(Math.abs(x)>37)return false;
 if(d===0)return name!=='Rail foundation'||Math.abs(z)>4;
 return Math.abs(x)===32.5&&(Math.abs(z)<4||z*x<0===false&&Math.abs(z)>12)
}).map(row=>{
 const a=[...row],[,name,x,,z]=a;a[0]=0;
 // The upper lanes need headroom over the gallery.
 if(Math.abs(Math.abs(z)-16)<.1&&/^(Lock throat|Chiller roof)$/.test(name)&&x*z>0)a[3]+=1;
 return a
});
// The same castings again, for the machines of the closed rooms.
export function castings(m){
 const palette=bastion.palette.map(([,hex,mt,r,l])=>[new T.Color('#'+hex),mt,r,l]),mat=steel(m);
 return {mat,all:bastion.lamps,lamps:bastion.lamps.filter(([x])=>Math.abs(x)<31),get:name=>bastion.kit[name].map(data=>decode(data,palette))}
}
export function architecture(scene,m,camera,stage=around){
 const practical=scene.userData.lamps,fixtures=[],tint=new T.Color(),wide=new T.Box3(),part=new T.Box3();
 const palette=bastion.palette.map(([,hex,mt,r,l])=>[new T.Color('#'+hex),mt,r,l]),kits=new Map(),draws=new Map();
 const mat=steel(m);
 for(const [name,parts] of Object.entries(bastion.kit)){
   kits.set(name,parts.map(data=>decode(data,palette)))
 }
 // Only the copies in view are drawn. They never move, so the velocity pass takes their motion
 // from the camera alone and does not mind the order they are in.
 for(const row of stage){
   const [district,name,x,y,z,angle,sx,sy,sz,variant,pitch]=row;
   const xf=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,angle,0,'YXZ'));
   xf.scale(new T.Vector3(sx,sy,sz));
   xf.setPosition(x,y,z);
   // The spires in the corners stay inside the wall between the yard and the closed rooms.
   if(name==='Venting spire'&&Math.abs(x)>=28&&Math.abs(z)<45){
     // The narrow castings of a spire reach further out than its body.
     wide.makeEmpty();for(const g of kits.get(name))wide.union(part.copy(g.boundingBox).applyMatrix4(xf));
     const out=(x>0?wide.max.x:-wide.min.x)-Math.abs(x);xf.setPosition(Math.sign(x)*Math.min(Math.abs(x)===28?33.9:Math.abs(x),35.8-out),y,z)
   }
   kits.get(name).forEach((geometry,level)=>{
     const bin=level===0?'':Math.floor(x/24)+','+Math.floor(z/24);
     const key=district+':'+name+':'+level+':'+bin;
     if(!draws.has(key))draws.set(key,{district,level,name,geometry,placements:[],ids:[]});
     draws.get(key).placements.push(xf);draws.get(key).ids.push(variant)
   })
 }
 const batches=[],groups=new Map(),packs=[],frustum=new T.Frustum(),clip=new T.Matrix4();
 for(const [key,{district,level,name,geometry,placements,ids}] of draws){
   let layer=groups.get(district);
   if(!layer){layer=new T.Group();layer.name='Foundry shell '+district;scene.add(layer);groups.set(district,layer)}
   const mesh=new T.InstancedMesh(geometry,mat,placements.length);
   mesh.name=key;mesh.userData.staticBatch=true;mesh.userData.mass='plain';mesh.matrixAutoUpdate=false;
   mesh.castShadow=level===0&&name!=='Venting spire'&&name!=='Vault rafters'&&name!=='Supply catenary'&&name!=='Chiller roof'&&!/^(Pendant|Bulkhead)/.test(name);
   mesh.receiveShadow=true;
   const spheres=placements.map((xf,i)=>{mesh.setMatrixAt(i,xf);return geometry.boundingSphere.clone().applyMatrix4(xf)});
   mesh.computeBoundingSphere();layer.add(mesh);
   // Working fixtures glow with the lamp they belong to, flicker included.
   if(practical&&level===0&&(name==='Pendant'||name==='Bulkhead'))fixtures.push({mesh,ids,layer});
   else if(placements.length>1)packs.push({mesh,layer,spheres,batch:packer(mesh,placements.length,(slot,i)=>mesh.setMatrixAt(slot,placements[i]))});
   const radius=level===1?(name==='Venting spire'?31:36):13.5;
   if(level)batches.push({mesh,spheres,radius,layer})
 }
 return (time,lock,wing=0,seen=null)=>{
   // A closed shutter hides both lateral loops and the opposing halls.
   for(const [district,group] of groups)
     group.visible=lock==null?(!wing||!district||Math.sign(district)===wing):district===Math.sign(lock);
   for(const {mesh,ids,layer} of fixtures){
     if(!layer.visible)continue;
     ids.forEach((id,i)=>{const l=practical.lamps.find(l=>l.cast===id)||practical.idle;mesh.setColorAt(i,tint.copy(l.color).multiplyScalar(.05+.95*l.level))});
     mesh.instanceColor.needsUpdate=true
   }
   for(const part of batches){
     if(!part.layer.visible)continue;
     const distance=part.radius*(device.lean?.6:1)+(part.mesh.visible?1.9:0);
     let near=false;
     for(const s of part.spheres){
       const r=distance+s.radius;
       if(s.center.distanceToSquared(camera.position)<r*r){near=true;break}
     }
     part.mesh.visible=near
   }
   if(device.pack)frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const {mesh,layer,spheres,batch} of packs){
     if(!device.pack)batch.restore();
     else if(layer.visible&&mesh.visible)batch.show(i=>frustum.intersectsSphere(spheres[i])&&(!seen||seen(spheres[i])))
   }
 }
}

