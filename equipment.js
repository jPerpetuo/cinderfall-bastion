import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {spot} from 'terrain';
import {footprint,groundBuffer} from 'ground';

// A view-aligned cut through a refracting amber plasma shell. The cartridges are
// etched into the centre, so the icon stays legible from the floor or gallery.
function ammoCell(field,clock){
 return new T.ShaderMaterial({
   uniforms:{field:{value:field},clock},transparent:true,depthWrite:false,
   vertexShader:`
     varying vec2 st; varying float phase,fade;
     uniform float clock;
     void main(){
    vec4 p=modelViewMatrix*instanceMatrix[3];
    float size=length(instanceMatrix[0].xyz);
    phase=clock*2.86+dot(instanceMatrix[3].xz,vec2(.201,.371));
       // Grow gently in the distance without letting the glow cover a doorway.
       float radius=.307*size*(1.+.019*sin(phase))*clamp(.94-.038*p.z,1.,2.1);
       st=(2.*uv-1.)*2.04;
       p.xy+=radius*st;
       fade=smoothstep(.17,.74,-p.z)*(1.-smoothstep(31.,46.,-p.z));
       gl_Position=projectionMatrix*p;
     }`,
   fragmentShader:`
     uniform sampler2D field;
     uniform float clock;
     varying vec2 st; varying float phase,fade;
     float cartridge(vec2 p){
       float body=max(abs(p.x)-.108,max(abs(p.y-.012)-.331,abs(p.x)+.63*p.y-.282));
       float foot=max(abs(p.x)-.121,abs(p.y+.403)-.035);
       return min(body,foot);
     }
     void main(){
       float d=length(st),aa=clamp(fwidth(st.x),.004,.16);
       if(d>2.03)discard;
       float z=sqrt(max(0.,1.-d*d));
       vec3 N=vec3(st,z);
       vec2 spin=vec2(cos(phase*.54),sin(phase*.54));
       vec2 p=mat2(spin.x,-spin.y,spin.y,spin.x)*st;
       vec2 ripple=texture2D(field,p*.19+vec2(.012,-.043)*clock+.11*z).rg-.5;
       float seam=texture2D(field,p*.62+.24*ripple+vec2(-.083,.11)*clock).b;
       float wave=dot(p,vec2(.72,.69))+.16*ripple.x;
       float flux=1.-smoothstep(.004,.042+aa,abs(wave-.33*z+.06));
       float fresnel=pow(1.-z,1.45);
       float rim=1.-smoothstep(.004,.045+aa,abs(d-.944+.093*ripple.y));
       float glow=exp(-max(0.,d-.94)*4.65);
       float flare=pow(max(0.,dot(N,vec3(-.503,.707,.495))),48.);
       float lens=1.-smoothstep(.966-aa,1.002+aa,d);
       float mask=smoothstep(.38,.91,d);
       float intensity=.10+.94*fresnel+.36*seam+flux*.42;
       float spark=.22+.78*smoothstep(.37,.67,seam);
       vec3 col=vec3(.052,.016,.004)+vec3(2.75,.76,.032)*(mask*intensity*spark+rim*1.04);
       col+=vec3(5.1,2.13,.47)*flare;
       // Triple-case silhouette. Opaque backing prevents the bright furnace
       // behind a pickup from washing out the icon.
       vec2 q=vec2(abs(st.x),st.y+.007-.033*sin(phase));
       float icon=min(cartridge(q-vec2(0.,.14)),cartridge(q-vec2(.314,0.)));
       float glyph=1.-smoothstep(-aa*.57,aa*.57,icon);
       col=mix(col,vec3(.057,.022,.006),1.-smoothstep(.03,.075+aa,icon));
       col+=vec3(4.65,2.58,.65)*glyph;
       col=mix(vec3(1.43,.422,.016)*glow,col,lens);
       gl_FragColor=vec4(col,fade*mix(.55*glow,1.,lens));
     }`
 })
}

export function fieldKits(scene,m,clock={value:0},camera){
 const metal=m.steel.clone();metal.vertexColors=true;metal.color.set(0xffffff);metal.metalness=.51;
 const bright=new T.MeshBasicMaterial({vertexColors:true});
 const shade=new T.PlaneGeometry(1.44,1.44),gradient=spot();
 const black=0x1a2228,gun=0x4c5963,chrome=0xc3b7a7;
 const forms=new Map();
 function armor(paint,flux){
   const merged=[[],[]];
   const p=new T.Vector3(),n=new T.Vector3(),q=new T.Quaternion();
   function part(mesh,x,y,z,id,ax=0,ay=0,az=0){
     const col=id===0?flux:new T.Color(id);
     const g=merged[id===0?1:0],a=mesh.attributes;
     q.setFromEuler(new T.Euler(ax,ay,az));
     for(let j=0;j<(mesh.index?.count||a.position.count);j++){
       let i=mesh.index?mesh.index.getX(j):j;
       p.fromBufferAttribute(a.position,i).applyQuaternion(q);n.fromBufferAttribute(a.normal,i).applyQuaternion(q);
       p.x+=x;p.y+=y;p.z+=z;
       g.push(p.x,p.y,p.z,n.x,n.y,n.z,col.r,col.g,col.b,
         (Math.abs(n.x)>.65?p.z:p.x)*1.4,(Math.abs(n.y)>.65?p.z:p.y)*1.4)
     }
   }
   function slab(x,y,z,a,b,c,id,r=.009,roll=0){
     const key=[a,b,c,r].join('/');
     if(!forms.has(key))forms.set(key,r?new RoundedBoxGeometry(a,b,c,1,r):new T.BoxGeometry(a,b,c));
     part(forms.get(key),x,y,z,id,0,0,roll)
   }
   function drum(x,y,z,r,h,c){
     const key='d'+[r,h].join('/');
     if(!forms.has(key))forms.set(key,new T.CylinderGeometry(r,r,h,10));
     part(forms.get(key),x,y,z,c)
   }
   slab(0,-.158,0,.69,.188,.365,black,.042);
   slab(0,-.22,0,.704,.066,.363,gun,.023);
   slab(0,-.183,0,.705,.019,.375,0,0);
   slab(0,.018,0,.62,.397,.326,gun,.048);
   slab(0,.048,0,.565,.332,.38,paint,.04);
   slab(0,.207,0,.46,.061,.302,black,.018);
   slab(0,.263,0,.277,.045,.079,chrome,.011);
   slab(0,.272,0,.19,.04,.084,black);
   for(let s of [-1,1]){
     slab(.13*s,.229,0,.044,.11,.07,black);
     drum(.321*s,.018,0,.071,.319,0x297ab1);
     drum(.321*s,.016,0,.074,.168,0);
     for(let j of [-1,1])drum(.321*s,.02+j*.155,0,.082,.082,black);
     slab(0,.045,.188*s,.338,.31,.025,black,.011);
     for(let j of [-1,1]){
       slab(.094*j,.075,.205*s,.029,.136,.018,0,0);
       slab(.047*j,-.032,.205*s,.028,.133,.018,0,0,-.89*j);
       slab(.049*j,.145,.205*s,.118,.025,.018,0,0);
       slab(.027*j,.043,.205*s,.057,.088,.019,0,0);
       slab(.286*j,-.134,.164*s,.086,.174,.074,gun);
       drum(.286*j,-.104,.202*s,.024,.017,chrome);
       slab(.213*j,.053,.186*s,.054,.332,.043,gun);
       slab(.213*j,.122,.215*s,.064,.056,.03,chrome);
       for(let k=0;k<3;k++)slab(.213*j,-.055+.03*k,.211*s,.037,.012,.011,0,0)
     }
   }
   const model=new T.Group();
   merged.forEach((array,i)=>{
     const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(new Float32Array(array),11);
     for(const [name,size,offset] of [['position',3,0],['normal',3,3],['color',3,6],['uv',2,9]])
       g.setAttribute(name,new T.InterleavedBufferAttribute(data,size,offset));
     const part=new T.Mesh(g,i?bright:metal);part.receiveShadow=!i;model.add(part)
   });
   return model
 }
 const cells=new T.InstancedMesh(shade,ammoCell(m.field,clock),32);
 cells.renderOrder=7;cells.name='Ammunition / flux cells';
 cells.instanceMatrix.setUsage(T.DynamicDrawUsage);
 // One projected batch for both pickup types. The light stays on the
 // surface while the cell bobs or the shield spins above it.
 const lights=groundBuffer(true),pools=new T.Mesh(lights.geometry,new T.MeshBasicMaterial({
   map:gradient,vertexColors:true,depthWrite:false,transparent:true,blending:T.AdditiveBlending
 }));
 const gold=new T.Color(2.71,.71,.038).multiplyScalar(.16),blue=new T.Color(.03,2.58,6);
 pools.name='Ammunition / floor';cells.count=0;
 for(const mesh of [cells,pools]){mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh)}
 const shield=armor(0x1c6cac,blue),shieldLight=blue.clone().multiplyScalar(.16),active=[];
 let dirty=false;
 const byDepth=(a,b)=>a.userData.depth-b.userData.depth;
 forms.clear();
 function sync(){
   cells.count=0;
   const e=camera?.matrixWorldInverse.elements;
   if(e&&active.length>1){
     for(const item of active){
       const p=item.position;item.userData.depth=e[2]*p.x+e[6]*p.y+e[10]*p.z
     }
     active.sort(byDepth)
   }
   let count=0;
   for(const item of active){
     const data=item.userData,p=item.position;
     if(data.cell){item.updateMatrix();cells.setMatrixAt(cells.count++,item.matrix)}
     if(!data.grounded){
       if(data.patch){data.patch=null;dirty=true}
       continue
     }
     if(!data.patch||p.x!==data.patch.x||p.z!==data.patch.z){
       data.patch=footprint(p.x,p.z,p.y,.72);dirty=true
     }
     count+=data.patch.tiles.length
   }
   cells.visible=cells.count>0;
   if(cells.visible)cells.instanceMatrix.needsUpdate=true;
   if(dirty){
     pools.visible=count>0;lights.begin(count);
     for(const item of active){
       const {patch,cell}=item.userData;
       if(patch)lights.write(patch,pools.position,.037,cell?gold:shieldLight)
     }
     lights.finish();dirty=false
   }
 }
 function removed(event){
   const i=active.indexOf(event.target);
   if(i>=0){active.splice(i,1);dirty=true;sync()}
 }
 function supply(type,p){
   const g=type==='ammo'?new T.Object3D():shield.clone();
   g.position.copy(p);scene.add(g);
   g.userData.cell=type==='ammo';g.userData.grounded=true;
   if(g.userData.cell)g.matrixAutoUpdate=false;
   g.addEventListener('removed',removed);active.push(g);sync();
   return g
 }
 supply.sync=sync;return supply
}
