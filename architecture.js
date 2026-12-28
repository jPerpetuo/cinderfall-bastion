// Ares / Bastion. Shared casts are exported from the linked Blender stage.
// UV density is local to each face, so normals stay stable on angled flanges.
import * as T from 'three';
import {bastion} from 'bastion';

function decode([count,text],palette){
 const raw=atob(text),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 const d=new DataView(bytes.buffer),pos=new Float32Array(3*count),norm=new Float32Array(3*count);
 const color=new Float32Array(3*count),uv=new Float32Array(2*count),paint=new Float32Array(4*count);
 const offset=count*11,idx=new Uint16Array((bytes.byteLength-offset)/2);
 for(let i=0;i<idx.length;i++)idx[i]=d.getUint16(offset+i*2,true);
 for(let i=0;i<count;i++){
   const k=i*11,p=i*3,u=i*2,s=i*4;
   for(let j=0;j<3;j++){
     pos[p+j]=d.getInt16(k+2*j,true)*.001;
     norm[p+j]=d.getInt8(k+6+j)/127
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
   paint[s+3]=finish===4?-100:finish===9||finish===13||finish===17?-light:light
 }
 const g=new T.BufferGeometry();
 for(const [id,a,n] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',color,3],['finish',paint,4]])
   g.setAttribute(id,new T.BufferAttribute(a,n));
 g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();
 return g
}

function steel(m){
 const mat=m.steel.clone();
 mat.name='Foundry iron / linked castings';mat.color.set(0xffffff);mat.normalScale.set(.405,.405);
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
       bool ice=instanceMatrix[3].x>28.||abs(instanceMatrix[3].x-30.)<.1;
       if(finish.w<0.){
         if(finish.w< -30.){
            if(ice)vColor.rgb=vec3(.035,.107,.182);
            vFinish.w=0.;
         }else{
            if(ice)vColor.rgb=vec3(.124,.586,1.);
            vFinish.w=-finish.w;
         }
       }
     `);
   shader.fragmentShader=vars+'uniform sampler2D forgeField;uniform float rainCoat;\n'+shader.fragmentShader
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
    `)
    .replace('#include <roughnessmap_fragment>',`
       #include <roughnessmap_fragment>
       float rustF=skinF*(.46+.52*vFinish.y);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.109,.034,.012)*access*(.46+patinaF.g),rustF*.81);
       roughnessFactor=clamp(roughnessFactor*vFinish.z+.19*rustF-.09*oilF-.39*wetF,.149,.95);
    `)
    .replace('#include <metalnessmap_fragment>',`
       #include <metalnessmap_fragment>
       metalnessFactor*=vFinish.y*(1.-.76*rustF);
    `)
    .replace('#include <emissivemap_fragment>',`
       #include <emissivemap_fragment>
       // Low-frequency indirect kick from open slag channels and vault lamps.
       float lightF=1.-smoothstep(.03,5.8,posF.y);
       vec3 bounceF=posF.x>30.?vec3(.094,.197,.36):vec3(.39,.084,.017);
       totalEmissiveRadiance+=vColor.rgb*vFinish.w*(.84+patinaF.g*.31);
       totalEmissiveRadiance+=diffuseColor.rgb*access*(vec3(.053,.074,.116)+lightF*bounceF);
    `);
 };
 mat.customProgramCacheKey=()=>'forge-casting-v1';
 return mat
}

export function architecture(scene,m,camera){
 const palette=bastion.palette.map(([,hex,mt,r,l])=>[new T.Color('#'+hex),mt,r,l]),kits=new Map(),draws=new Map();
 const mat=steel(m);
 for(const [name,parts] of Object.entries(bastion.kit)){
   kits.set(name,parts.map(data=>decode(data,palette)))
 }
 // Never compact or reorder a visible batch. Immutable instance matrices keep
 // the velocity pass coherent through sharp turns and when districts reopen.
 for(const [district,name,x,y,z,angle,sx,sy,sz,variant,pitch] of bastion.stage){
   const xf=new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,angle,0,'YXZ'));
   xf.scale(new T.Vector3(sx,sy,sz));
   // Keep older baked stages clear of both southern access ramps.
   const setback=name==='Venting spire'&&Math.abs(x)===28&&z>25;
   xf.setPosition(setback?Math.sign(x)*33.9:x,y,z);
   kits.get(name).forEach((geometry,level)=>{
     const bin=level===0?'':Math.floor(x/24)+','+Math.floor(z/24);
     const key=district+':'+name+':'+level+':'+bin;
     if(!draws.has(key))draws.set(key,{district,level,name,geometry,placements:[]});
     draws.get(key).placements.push(xf)
   })
 }
 const batches=[],groups=new Map();
 for(const [key,{district,level,name,geometry,placements}] of draws){
   let layer=groups.get(district);
   if(!layer){layer=new T.Group();layer.name='Foundry shell '+district;scene.add(layer);groups.set(district,layer)}
   const mesh=new T.InstancedMesh(geometry,mat,placements.length);
   mesh.name=key;mesh.userData.staticBatch=true;mesh.matrixAutoUpdate=false;
   mesh.castShadow=level===0&&name!=='Venting spire'&&name!=='Vault rafters'&&name!=='Supply catenary'&&name!=='Chiller roof';
   mesh.receiveShadow=true;
   const spheres=placements.map((xf,i)=>{mesh.setMatrixAt(i,xf);return geometry.boundingSphere.clone().applyMatrix4(xf)});
   mesh.computeBoundingSphere();layer.add(mesh);
   const radius=level===1?(name==='Venting spire'?31:36):13.5;
   if(level)batches.push({mesh,spheres,radius,layer})
 }
 return (time,lock,wing=0)=>{
   // A closed shutter hides both lateral loops and the opposing halls.
   for(const [district,group] of groups)
     group.visible=lock==null?(!wing||!district||Math.sign(district)===wing):district===Math.sign(lock);
   for(const part of batches){
     if(!part.layer.visible)continue;
     const distance=part.radius+(part.mesh.visible?1.9:0);
     let near=false;
     for(const s of part.spheres){
       const r=distance+s.radius;
       if(s.center.distanceToSquared(camera.position)<r*r){near=true;break}
     }
     part.mesh.visible=near
   }
 }
}

