// Splinters of bone the Reaper tears out of its own glands. They fly point first, drag blood,
// and stay lodged in whatever they hit until they dry up. They are pale rather than bright: a trace
// of ambient light on the bone is all that gives them away in the dark.
import * as T from 'three';
import {device} from 'device';
import {horn} from 'upheaval';
import {floor} from 'terrain';
const V=T.Vector3,{max,min,sin,cos}=Math;
const FLYING=device.handheld?36:72,LODGED=device.handheld?24:72,STAY=9;

export function makeQuills(scene,m,clock,{roll:R,fling,mist,plume,puff,density}){
 const bone=new T.MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:0});
 bone.onBeforeCompile=shader=>{
   shader.uniforms.grime={value:m.field};
   shader.vertexShader='varying vec3 husk;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     husk=vec3(uv,position.y);
     #ifdef USE_INSTANCING
       husk.x+=dot(instanceMatrix[0].xyz,vec3(37.,61.,83.));
     #endif`);
   shader.fragmentShader='varying vec3 husk;uniform sampler2D grime;\n'+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 grain=texture2D(grime,husk.xy*vec2(1.7,.36)).rgb;
     float split=smoothstep(.52,.62,grain.r),gore=smoothstep(.34,.52,grain.b*.8+.36-husk.z*1.25);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.375,.27),.75)*(.45+.95*grain.g)*(1.-.72*split);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.006,.004)*(.4+grain.r),gore*.9);`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=mix(roughnessFactor+.2*split,.16,gore);`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(.34,.27,.22);`)
 };
 // A thorn on the deck hides its foot. A splinter shows it: pinch the foot into a snapped stub.
 const shape=horn(71,.16,5,.5),at=shape.attributes.position,st=shape.attributes.uv;
 for(let i=0;i<at.count;i++)if(!st.getY(i))at.setXYZ(i,at.getX(i)*.22,-.05,at.getZ(i)*.34);
 shape.computeVertexNormals();
 const mesh=new T.InstancedMesh(shape,bone,FLYING+LODGED);
 mesh.name='Reaper / bone splinters';mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
 const dummy=new T.Object3D(),up=new V(0,1,0),p=new V(),lodged=[];
 function place(at,dir,spin,size,sunk=.5,shrink=1){
   dummy.quaternion.setFromUnitVectors(up,dir);dummy.rotateY(spin);
   dummy.position.copy(at).addScaledVector(dir,-size*sunk);
   dummy.scale.set(size*.066*shrink,size*shrink,size*.050*shrink);dummy.updateMatrix()
 }
 // Six splinters: one down the middle, the rest in a loose ring around it.
 function volley(from,dir,speed){
   const a=new V().crossVectors(dir,Math.abs(dir.y)>.9?p.set(1,0,0):up).normalize(),b=new V().crossVectors(dir,a);
   const list=[],lead=R()*6.283;
   for(let i=0;i<6;i++){
     const t=lead+i*1.2566+.5*(R()-.5),wide=i?.030+.034*R():0;
     list.push({core:!i,p:from.clone(),d:dir.clone().addScaledVector(a,cos(t)*wide).addScaledVector(b,sin(t)*wide).normalize(),
       v:speed*(i?.84+.13*R():1),spin:R()*6.283,rate:9+14*R(),size:i?.44+.30*R():.86,drip:R()*.4})
   }
   // The gland bursts: meat, bone dust and a short red breath.
   mist(from,dir,44,8,.55,.017,floor(from.x,from.z,from.y)+.01);plume(from,'gore',.55,dir);plume(from,'dust',.22,dir);
   return list
 }
 // `q` struck a surface. It stays in, tilted a little by the blow.
 function lodge(q,normal){
   p.copy(q.d);if(normal){p.x+=.2*(R()-.5);p.y+=.2*(R()-.5);p.z+=.2*(R()-.5);p.normalize()}
   if(lodged.length>=LODGED)lodged.shift();
   lodged.push({at:q.p.clone(),d:p.clone(),spin:q.spin,size:q.size,born:clock.value,life:STAY*(.8+.4*R())});
   if(R()<.55*density()+.2){const c=puff(q.p);if(normal)c.v.copy(normal).multiplyScalar(1.2+R());c.max=.45+.4*R();c.size=.34+.3*R();c.k=7;c.opacity=.5}
 }
 function draw(bolts,dt){
   let n=0;
   if(bolts)for(const b of bolts)if(b.quills)for(const q of b.quills){
     if(n>=FLYING)break;
     q.spin+=q.rate*dt;place(q.p,q.d,q.spin,q.size);mesh.setMatrixAt(n++,dummy.matrix);
     q.drip+=dt*q.v*(q.core?2.6:1.1)*density();
     while(q.drip>1){q.drip--;p.copy(q.p).addScaledVector(q.d,-q.size*(.9+R()));
       fling(p,q.d.x*q.v*.25+(R()-.5)*.9,q.d.y*q.v*.25+(R()-.5)*.9,q.d.z*q.v*.25+(R()-.5)*.9,.008+.018*R()*R(),.35+.4*R(),floor(p.x,p.z,p.y)+.01)}
   }
   for(let i=lodged.length-1;i>=0;i--){
     const o=lodged[i],age=clock.value-o.born;
     if(age>o.life||age<0){lodged.splice(i,1);continue}
     place(o.at,o.d,o.spin,o.size,.62,min(1,(o.life-age)/.7));mesh.setMatrixAt(n++,dummy.matrix)
   }
   mesh.count=n;if(n)mesh.instanceMatrix.needsUpdate=true
 }
 return {volley,lodge,draw,lodged,clear(){lodged.length=0;mesh.count=0}}
}
