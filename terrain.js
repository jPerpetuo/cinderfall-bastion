import * as T from 'three';
import {relief} from 'surfaces';
const {abs,min,max,sin,cos,PI}=Math, V=T.Vector3;
let seed=81224;const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
export const stations=[0,-62,0,62,0], sectors=['The Foundry','Slag Vault','The Foundry','Cryo Vault','The Foundry'];
import {boxes,underpass,solid,floor,move,clearance} from 'collision';
import {roomAt} from 'atlas';
export {boxes,underpass,solid,floor,move,clearance};
const track=z=>z<4.05||abs(z-16)<4.05;
function image(w,h,fn){
 let c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
export function spot(){
 const m=image(128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.46,'#ffffff9a');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,w,h)});
 return m
}
// Spatially continuous oxidation and coating loss. Fasteners, duct housings
// and deck segments keep separate tangent detail but share weather exposure.
// Unit box with chamfers of constant width. The corner loops sit on the plain
// box until agedMetal pulls them in, so shadows and other materials see a cube.
export function chamferBox(){
 const p=[],n=[],u=[],q=[],idx=[],at={},ax=[0,1,2];
 for(const a of ax)for(const s of [-1,1]){
   const b=(a+1)%3,c=(a+2)%3,first=p.length/3;
   for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     const P=[0,0,0],N=[0,0,0],Q=[1,1,1];
     P[a]=s*.5;P[b]=i*.5;P[c]=j*.5;N[a]=s;Q[a]=0;
     at[a+':'+P.map(Math.sign)]=p.length/3;
     p.push(...P);n.push(...N);q.push(...Q);
     // Same axes as the size lookup in agedMetal.
     u.push(...(a===0?[P[2],P[1]]:a===1?[P[0],P[2]]:[P[0],P[1]]).map(v=>v+.5))
   }
   const f=[first,first+1,first+2,first,first+2,first+3];idx.push(...(s>0?f:f.reverse()))
 }
 const tri=(i,j,k)=>{
   const P=x=>new V(p[x*3]-.1*q[x*3]*Math.sign(p[x*3]),p[x*3+1]-.1*q[x*3+1]*Math.sign(p[x*3+1]),p[x*3+2]-.1*q[x*3+2]*Math.sign(p[x*3+2]));
   const A=P(i),out=P(j).sub(A).cross(P(k).sub(A)).dot(A);idx.push(...(out>0?[i,j,k]:[i,k,j]))
 };
 for(const c of ax)for(const s of [-1,1])for(const t of [-1,1]){
   const a=(c+1)%3,b=(c+2)%3,k=(face,e)=>{const P=[0,0,0];P[a]=s;P[b]=t;P[c]=e;return at[face+':'+P]};
   tri(k(a,-1),k(a,1),k(b,1));tri(k(a,-1),k(b,1),k(b,-1))
 }
 for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1])tri(...ax.map(a=>at[a+':'+[i,j,k]]));
 const g=new T.BufferGeometry();
 for(const [id,v,k] of [['position',p,3],['normal',n,3],['uv',u,2],['inset',q,3]])g.setAttribute(id,new T.Float32BufferAttribute(v,k));
 g.setIndex(idx);return g
}
// The same buffers under a name of their own. Batches that share one geometry object make three.js
// describe the vertex layout again before every single draw.
export function share(g){
 const own=new T.BufferGeometry();own.index=g.index;Object.assign(own.attributes,g.attributes);
 if(!g.boundingSphere)g.computeBoundingSphere();own.boundingSphere=g.boundingSphere;return own
}
// Pulls the corner strips of a box in by a fixed width, whatever the size of the box.
export const chamfer=walk=>`
       vec3 shopSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
       float lip=min(${walk?'.010':'.017'},.24*min(shopSize.x,min(shopSize.y,shopSize.z)));
       transformed-=sign(position)*inset*lip/shopSize;`;
export function agedMetal(source,field,walk=false,quiet=false){
 const out=source.clone();
 out.onBeforeCompile=shader=>{
   shader.uniforms.patinaField={value:field};shader.uniforms.drizzle=field.rainUniform;
   const vary=`
     varying vec3 vShopPos;
     varying vec3 vShopNormal;
     varying vec2 vCorner;
     varying vec2 vSize;
     varying vec3 vBox;
   `;
   shader.vertexShader='attribute vec3 inset;\n'+vary+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vCorner=uv-.5;
     vSize=vec2(0.);
     vBox=vec3(1.,0.,0.);
     #ifdef USE_INSTANCING
       mat4 shopInstance=modelMatrix*instanceMatrix;
       vec3 orientation=abs(normal);
       vBox=normal;
       ${chamfer(walk)}
       if(max(orientation.x,max(orientation.y,orientation.z))>.999){
         vSize=orientation.x>.9?shopSize.zy:(orientation.y>.9?shopSize.xz:shopSize.xy);
         // Same texel density on every box, whatever its size. Floor modules span 4 m.
         vec2 plateUv=uv*vSize*${walk?'.25':'.52+fract(instanceMatrix[3].xz*vec2(.37,.53))'};
         vMapUv=vNormalMapUv=vRoughnessMapUv=vMetalnessMapUv=plateUv;
       }
     #else
       mat4 shopInstance=modelMatrix;
     #endif
     vShopPos=(shopInstance*vec4(position,1.)).xyz;
     vShopNormal=abs(normalize(mat3(shopInstance)*normal));
   `);
   shader.fragmentShader='uniform float drizzle;uniform sampler2D patinaField;\n'+vary+relief+shader.fragmentShader
   .replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 local=vShopPos;
     vec2 sheet=vShopNormal.y>.67?local.xz:(vShopNormal.x>.7?local.zy:local.xy);
     float facing=1.-smoothstep(.4,.86,vShopNormal.y);
     vec2 feed=sheet+vec2(local.y+local.z*.29,local.x*.18)*.112;
     // The broad field is centimetres per texel. Fine grain keeps its borders crisp at arm's length.
     vec3 grit=texture2D(patinaField,sheet*1.43+vec2(.31,.67)).rgb;
     vec3 pits=clamp(texture2D(patinaField,feed*.496).rgb+(grit-.5)*.42,0.,1.);
     vec3 exposure=texture2D(patinaField,feed*.079).rgb;
     float streaks=texture2D(patinaField,feed*mix(vec2(.6,.062),vec2(.92,.11),facing)+exposure.rb*.026).r;
     float moisture=streaks*.42+exposure.b*.34+pits.g*.24+(grit.b-.5)*.05;
     float soot=smoothstep(.524,.675,moisture);
     float scaleMetal=smoothstep(.572,.640,pits.r*.48+exposure.g*.52+(grit.r-.5)*.06);
     float foot=1.-smoothstep(-.11,.38,local.y);
     float undercut=smoothstep(.46,.615,streaks*.48+pits.b*.35+exposure.r*.17);
     vec2 toEdge=vec2(.5)-abs(vCorner);
     vec2 edgeDistance=toEdge*vSize;
     float edge=0.;
     if(vSize.x>.005&&vSize.y>.005){
       float dist=min(edgeDistance.x,edgeDistance.y);
       edge=(1.-smoothstep(.0004,.009,dist))*(.29+.71*undercut);
     }
     // Chamfers rub bare first.
     float lipWear=smoothstep(.02,.2,1.-max(abs(vBox.x),max(abs(vBox.y),abs(vBox.z))));
     edge=max(edge,lipWear*(.25+.75*undercut)${walk?'*.45':''});
     float oxidized=scaleMetal*mix(.65,1.,facing);
     float paint=clamp(exposure.r*1.83+.122,.65,1.32);
     diffuseColor.rgb*=paint*(1.-soot*.62)*(1.-foot*.64*facing);
     diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.5,.2))),diffuseColor.rgb,.66);
     diffuseColor.rgb=mix(diffuseColor.rgb,mix(${quiet?'vec3(.026,.018,.014),vec3(.058,.034,.023)':'vec3(.030,.016,.011),vec3(.086,.036,.018)'},smoothstep(.36,.62,grit.g))*(.45+pits.b),oxidized*.88);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.352,.324,.258),edge*.77);
     ${walk?'float basin=sampledDiffuseColor.a;':''}
   `)
   .replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     float rainFilm=drizzle*(1.-smoothstep(28.,30.,abs(local.x)))*(.31+.66*vShopNormal.y);
     float tread=smoothstep(.63,.94,vShopNormal.y);
     float abrasion=texture2D(patinaField,sheet*vec2(1.72,.078)+exposure.gr*.064).g;
     float aggregate=smoothstep(.37,.628,exposure.r*.5+pits.g*.28+streaks*.22);
     float dust=tread*mix(.25,.95,aggregate);
     float scuff=tread*smoothstep(.55,.71,abrasion)*(.55+.45*undercut);
     float puddle=rainFilm*smoothstep(.475,.687,moisture)*(1.-dust*.79);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.047,.044)*(.26+pits.g),dust*.53);
     diffuseColor.rgb*=1.-.23*dust+.19*scuff;
     diffuseColor.rgb*=1.-.38*rainFilm;
     roughnessFactor=clamp(roughnessFactor+.38*oxidized+.09*soot-edge*.205-.17*puddle+.087*scuff,.23,.975);
     roughnessFactor=mix(roughnessFactor,clamp(.681+.22*dust-.22*puddle+.081*scuff,.48,.962),tread*${walk?'.35':'.91'});
     ${walk?`// Standing water starts in the joints and low parts. The map alpha marks where it stays.
     float pool=clamp(rainFilm*1.35,0.,1.)*smoothstep(.585,.655,moisture+(.5-basin)*.75)*smoothstep(.95,.985,vShopNormal.y);
     diffuseColor.rgb*=1.-.5*pool;
     roughnessFactor=mix(roughnessFactor,.13,pool);`:''}
   `)
   .replace('#include <metalnessmap_fragment>',`
     #include <metalnessmap_fragment>
     metalnessFactor=mix(metalnessFactor*(1.-oxidized*.78)*(1.-dust*.78),.74,edge);
     ${walk?'metalnessFactor*=1.-.9*pool;':''}
   `)
   .replace('#include <normal_fragment_maps>',`
     #include <normal_fragment_maps>
     normal=reliefNormal(normal,-vViewPosition,(.0008*pits.g+.0007*grit.g-.0017*oxidized-.0008*scaleMetal)*(1.-smoothstep(5.,17.,length(vViewPosition))),faceDirection);
     ${walk?'normal=normalize(mix(normal,nonPerturbedNormal,pool*.93));':''}
   `);
 };
 out.customProgramCacheKey=()=>'oxidized-plate-v7'+(walk?'-walk':'')+(quiet?'-quiet':'');
 return out
}

// How each 4 m deck module was laid: quarter turns and shade. A broken plate reads it
// back so that it still matches the floor it came from.
const COLS=40,ROWS=20,laid=new Uint8Array(COLS*ROWS*4);
export const deckTable=new T.DataTexture(laid,COLS,ROWS);
const lay=(x,z,turn,tint)=>{
 const shifted=abs(x)>30&&abs(x)<46?2:0,i=4*(Math.round(x/4)+20+COLS*(Math.round((z-shifted)/4)+9));
 laid[i]=turn*64;laid[i+1]=tint/1.275*255;laid[i+3]=255;deckTable.needsUpdate=true
};
// The walking surface, cut into loose plates. Everything is looked up from where the
// plate rests, so the finish travels with it and closes without a seam.
export function brokenDeck(source,field){
 const out=agedMetal(source,field,true),aged=out.onBeforeCompile;
 const dials=out.userData.dials={beat:{value:0},shut:{value:0},span:{value:3},ember:{value:0}};
 // Blended materials stay out of the motion pass, which cannot see this displacement.
 out.transparent=true;
 out.onBeforeCompile=shader=>{
   aged(shader);Object.assign(shader.uniforms,dials,{deckTable:{value:deckTable}});
   shader.vertexShader=`attribute vec4 home;attribute vec2 rest;uniform float beat,shut,span;
     varying vec3 vFlat;varying vec2 vSide;
     vec3 plateAt;mat3 plateTurn;
     void heave(){
       float far=home.w,k=home.z,k2=fract(k*5.71),k3=fract(k*11.3);
       float late=beat-.13*far,up=smoothstep(0.,.17,late);
       // The rim heals first and the middle closes last.
       float back=smoothstep((1.-far)*.5,(1.-far)*.5+.5,shut);
       float loose=(1.-smoothstep(.6,1.,far))*.93+.07;
       float amt=up*(1.-back)*loose;
       float u=clamp(late/.44,0.,1.),hop=u*(1.-u)*4.*(.12+.42*k3)*loose;
       vec2 dir=normalize(home.xy+vec2(k-.5,k2-.5)*.5+1e-4);
       vec2 hinge=normalize(vec2(dir.y,-dir.x)+(vec2(k3,k)-.5)*1.1);
       float tip=(.07+.42*k2*k2)*amt+hop*.55,c=cos(tip),s=sin(tip);
       vec3 a=vec3(hinge.x,0.,hinge.y);
       plateTurn=mat3(c+a.x*a.x*(1.-c),0.+a.z*s,a.z*a.x*(1.-c),
                      -a.z*s,c,a.x*s,
                      a.x*a.z*(1.-c),-a.x*s,c+a.z*a.z*(1.-c));
       vec3 arm=vec3((position.x-home.x)*span*(1.-.035*amt),position.y+rest.x-rest.y,(position.z-home.y)*span*(1.-.035*amt));
       plateAt=vec3(home.x*span,rest.y+.006+(.03+.3*k*k)*amt+hop,home.y*span)+plateTurn*arm;
       if(rest.y<-50.)plateAt=vec3(0.,-80.,0.);
       vFlat=(modelMatrix*vec4(position.x*span,rest.x,position.z*span,1.)).xyz;
       vSide=vec2(position.y<-.001?1.:0.,-position.y);
     }
`+shader.vertexShader
     .replace('#include <beginnormal_vertex>','heave();\n#include <beginnormal_vertex>\nobjectNormal=plateTurn*objectNormal;')
     .replace('#include <project_vertex>','transformed=plateAt;vShopPos=vFlat;vShopNormal=abs(normal);\n#include <project_vertex>');
   shader.fragmentShader=shader.fragmentShader
     .replace('void main() {',`
     varying vec3 vFlat;varying vec2 vSide;uniform sampler2D deckTable;uniform float ember;
     vec2 plateCorner,plateSize,plateUv;vec3 plateBox;float plateTint;
     void layPlate(){
       float ax=abs(vFlat.x),shifted=ax>30.&&ax<46.?2.:0.;
       vec2 cell=floor(vec2(vFlat.x,vFlat.z-shifted)*.25+.5),in_=vFlat.xz-cell*4.-vec2(0.,shifted);
       vec4 entry=texture2D(deckTable,(cell+vec2(20.5,9.5))/vec2(40.,20.));
       plateSize=vec2(3.992);plateTint=entry.a>.5?entry.g*1.275:.8;
       // Plates beside the floor channel are narrower.
       if(abs(cell.x)==3.&&abs(cell.y)<7.5){in_.x+=sign(cell.x)*.54;plateSize=vec2(2.92,3.99);}
       float q=floor(entry.r*3.985+.01)*1.5707963,c=cos(q),s=sin(q);
       in_=vec2(c*in_.x-s*in_.y,s*in_.x+c*in_.y);
       plateCorner=in_/plateSize;plateUv=(plateCorner+.5)*plateSize*.25;plateBox=vec3(0.,1.,0.);
     }
     #define vCorner plateCorner
     #define vSize plateSize
     #define vBox plateBox
     #define vMapUv plateUv
     #define vNormalMapUv plateUv
     #define vRoughnessMapUv plateUv
     #define vMetalnessMapUv plateUv
     void main() {
       layPlate();`)
     .replace('#include <color_fragment>',`#include <color_fragment>
       diffuseColor.rgb*=plateTint;
       // The raw break: dull aggregate and torn rebar, no finish.
       vec3 crumb=texture2D(patinaField,vec2(vFlat.x+vFlat.z,vSide.y*1.6+vFlat.x*.4)*1.9).rgb;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.125,.108)*(.2+1.5*crumb.r*crumb.g),vSide.x);`)
     .replace('#include <normal_fragment_begin>',`roughnessFactor=mix(roughnessFactor,.96,vSide.x);metalnessFactor*=1.-vSide.x;
       #include <normal_fragment_begin>`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
       totalEmissiveRadiance+=vec3(1.05,.115,.014)*ember*ember*vSide.x*smoothstep(.05,.3,vSide.y)*crumb.b*crumb.b*2.;`)
 };
 out.customProgramCacheKey=()=>'broken-deck-v1';
 return out
}

export function terrain(scene,m){
 const aged={};for(const name of ['black','dark','steel','trim','paint','rust','concrete','deck'])aged[name]=agedMetal(m[name],m.field,name==='deck');
 
 const batches=new Map(),cube=chamferBox(),plane=new T.PlaneGeometry(1,1),cyl=new T.CylinderGeometry(1,1,1,12);
 function add(id,x,y,z,w,h,d,ax=0,ay=0,az=0,geo=cube,tint=1){
   let mat=typeof id==='string'?(aged[id]||m[id]):id;
   // A closed pressure door occludes the sectors behind it, including
   // their shadow geometry. Keep long crossing slabs in a shared batch.
   const sector=abs(x)>=46?Math.sign(x):abs(x)>30?2:0;
   let key=mat.uuid+geo.uuid+sector;
   if(!batches.has(key))batches.set(key,{geo,mat,sector,arr:[]});
   const A=new T.Matrix4().makeRotationFromEuler(new T.Euler(ax,ay,az,'YXZ')).scale(new V(w,h,d)).setPosition(x,y,z);
   batches.get(key).arr.push([A,tint]);
 }
 const face=(id,x,y,z,w,h,angle=-PI/2,ry=0)=>add(id,x,y,z,w,h,1,angle,ry,0,plane);
 const pipe=(id,x,y,z,w,h,d,ax=0,az=0)=>add(id,x,y,z,w,h,d,ax,0,az,cyl);
 const basic=(a,b,c)=>new T.MeshBasicMaterial({color:new T.Color(a,b,c)});
 m.hot=basic(2.6,.2,.03);
 // The high-gloss pool, drag marks and spray have separate scales. Keep the
 // construction sequence local so that changing a paint stroke never moves props.
 let stainSeed=71022;
 const dice=()=>((stainSeed=Math.imul(stainSeed,1664525)+1013904223>>>0)/4294967296);
 const puddle=image(768,768,c=>{
   c.translate(384,384);
   const dot=(x,y,w,h,angle,col)=>{
     c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,angle,0,2*PI);c.fill()
   };
   for(let i=0;i<390;i++){
     let x=74*(dice()+dice()-1),y=31*(dice()+dice()-1),n=12+280*dice()**1.6;
     c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x-47,n*.3,x+n*.04-14,n);
     c.strokeStyle=dice()<.6?'#56050589':'#23010647';c.lineWidth=1+dice()*3;c.stroke()
   }
   for(let i=0;i<1100;i++){
     let a=dice()*PI*2,t=dice()**1.63,l=(150+32*sin(7*a)+19*cos(5*a))*t;
     let size=(1.1+44*dice()**4)*(1.2-t);
     dot(cos(a)*l*.81,sin(a)*l,size*1.45,size,a,dice()>.76?'#72100596':'#3d0104df')
   }
   for(let i=0;i<45;i++){
     let a=dice()*6.283,len=57+dice()*290,bx=(dice()-.5)*75,by=(dice()-.5)*75;
     for(let j=0;j<53;j++){
       let t=dice(),d=t*len,b=a+(dice()-.5)*.246,k=.45+dice()**6*(1-t*.8)*9;
       dot(bx+cos(b)*d,by+sin(b)*d,k*(1+t*1.25),k,b,dice()<.56?'#5c0304d8':'#890d08df')
     }
   }
 });
 const dry={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1};
 m.blood=new T.MeshStandardMaterial({...dry,map:puddle,roughness:.49,metalness:.025,normalMap:m.steel.normalMap,normalScale:new T.Vector2(.13,.13)});
 const charTex=image(512,512,c=>{
   const f=m.field.image.data;
   let im=c.createImageData(512,512);
   for(let j=0;j<512*512;j++){
     const u=(j%512-256)/256,v=((j>>9)-256)/256,dist=Math.hypot(u,v);
     const ii=(j%512)*2+(j>>9)*2048;const w=f[ii*4]/255,k=f[ii*4+2]/255,a=Math.atan2(v,u);
     let p=(.74-dist)*1.84+(w-.47)*2.4+(k-.54)*1.17+(.5-dice())*.24+.11*cos(a*17)+.037*cos(a*75);
     const t=11+w*12+floorNoise(p);
     im.data[j*4]=t;im.data[j*4+1]=t*.84;im.data[j*4+2]=t*.78;
     im.data[j*4+3]=212*min(1,max(0,p))*min(1,max(0,4.5-dist*4.5))
   }
   function floorNoise(p){return p>0&&p<.23?18:0}
   c.putImageData(im,0,0)
 });
 m.soot=new T.MeshStandardMaterial({...dry,map:charTex,metalness:.09,roughness:.91});
 const oil=new T.MeshStandardMaterial({...dry,map:charTex,color:0x777e82,opacity:.64,metalness:.34,roughness:.53,normalMap:m.steel.normalMap,normalScale:new T.Vector2(.16,.16)});
 m.shadow=new T.MeshBasicMaterial({map:spot(),color:0,transparent:true,opacity:.94,depthWrite:false});
 const chevron=new T.MeshStandardMaterial({map:image(512,64,c=>{
   c.fillStyle='#171c22';c.fillRect(0,0,512,64);c.fillStyle='#8a6a3a';
   for(let i=-1;i<9;i++){c.beginPath();c.moveTo(i*64,0);c.lineTo(i*64+32,0);c.lineTo(i*64,64);c.lineTo(i*64-32,64);c.fill()}
   for(let i=0;i<3000;i++){c.fillStyle=r()>.6?'#11131a49':'#62462c99';c.fillRect(r()*512,r()*64,r()*6,r()*3)}
 }),roughness:.64,metalness:.47});
 let grate=image(256,256,c=>{
   c.strokeStyle='#acb6bd';c.lineWidth=5;
   for(let i=-10;i<22;i++)for(let s of [-1,1]){c.beginPath();c.moveTo(i*24,0);c.lineTo(i*24+s*132,256);c.stroke()}
 });
 const grid=new T.MeshStandardMaterial({map:grate,alphaTest:.43,metalness:.85,roughness:.52,side:T.DoubleSide});
 const lava=new T.ShaderMaterial({uniforms:{f:{value:m.field},t:{value:0}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 v;uniform sampler2D f;uniform float t;void main(){vec2 p=v*vec2(.47,1.8);float h=texture2D(f,p+vec2(t*.03,t*.19)).r;h+=texture2D(f,p*2.-vec2(t*.07,t*.11)).g*.36;gl_FragColor=vec4(mix(vec3(.022,.004,.002),vec3(2.7,.40,.022),smoothstep(.66,1.,h)),1.);}'});
 function deck(x,z,nx,nz){
   add('black',x,-.55,z,4*nx,.58,4*nz);
   for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
     let a=x+(i-(nx-1)*.5)*4,b=z+(j-(nz-1)*.5)*4;
     if(x===0&&abs(a)===12&&abs(b)<29){
       add('deck',a-Math.sign(a)*.54,-.18,b,2.92,.35,3.99,0,0,0,cube,.88);lay(a,b,0,.88);
       let k=a+Math.sign(a)*1.45;
       face(lava,k,-.141,b,1.08,4);
       face(grid,k,-.006,b,1.03,3.96);
       for(let o of [-1,1])add('trim',k+o*.517,-.058,b,.096,.116,4);
       for(let o=-1;o<=1;o++)add('dark',k,-.067,b+o*1.333,1.05,.126,.095);
     }else{
       const turn=r()*4|0,tint=.69+.39*r();
       add('deck',a,-.15,b,3.992,.3,3.992,0,turn*PI/2,0,cube,tint);lay(a,b,turn,tint)
     }
     if(r()<.106)stains.push([0,a,b,.22*(3+r()*4),.22*(2+r()*4),r()*6.28,.8]);
     if(dice()<.28&&abs(abs(a)-13)>.85)face(dice()<.63?oil:m.soot,a+.65,.01,b-.54,2+dice()*3,4+dice()*6,-PI/2,dice()*6.28);
   }
 }

 const stains=scene.userData.stains=[];deck(0,0,15,17);
 // The lane runs on through the thick walls at both sides, and so does each open gallery.
 for(const s of [-1,1]){
   for(const z of [-2,2])add('deck',s*33,-.15,z,5.98,.3,3.992,0,0,0,cube,.7);
   for(const z of [17.4,14.4])add('deck',s*33,4.05,s*z,5.98,.3,2.98,0,0,0,cube,.72);
 }
 stains.push([0,-2.62,8.22,1.3,2.0,2.46,.8],[0,4.53,2.3,1.5,1.2,-1.57,.8]);
 face(m.soot,3.35,.013,9.11,3.46,5.77,-PI/2,.54);

 // Longitudinal truss decks. Between each pair of intake blocks is a traversable
 // underpass, with a continuous fighting platform four metres above it.
 // Rule for anything walked on beside a wall with relief: it ends short of the deepest part of the wall,
 // behind the plane that already stops the player, and a kerb closes the edge. EDGE is that line. The
 // castings of these walls come out to 29.12, and collision.js holds a body at 28.76.
 const EDGE=28.86,WIDE=EDGE-21,mid=21+WIDE/2,col=WIDE/3;
 function kerb(s,t,a,b,y,lean){
   const c=(a+b)/2,l=(b-a)/cos(lean),q=t*lean;
   add('dark',s*(EDGE-.03),y+.05,c*t,.10,.34,l,q);add('steel',s*(EDGE-.09),y+.235,c*t,.16,.05,l,q);
   for(let i=0,n=Math.max(2,Math.round(l/1.1));i<n;i++){const z=a+(b-a)*(i+.5)/n;add('trim',s*(EDGE-.095),y+.10+(c-z)*Math.tan(lean),z*t,.05,.07,.07,q)}
 }
 for(const s of [-1,1]){
   const x=s*25.5,xm=s*mid;
   for(const t of [-1,1]){

     // The intakes close the whole flank below the gallery, and a plate closes the end by the lane.
     add('steel',x,1.78,t*4.03,8.98,3.56,.14);for(let j=-3;j<=3;j++)add(j%2?'dark':'rust',x+j*1.26,1.7,t*3.93,.16,3.4,.14);
     add('dark',x,.42,t*3.93,8.9,.8,.18);add('trim',x,3.3,t*3.94,8.9,.09,.14);
     for(let j=0;j<8;j++){
       const z=(5+2*j)*t;
       add('steel',s*21.08,1.76,z,.28,3.53,1.96);
       add('black',s*20.94,1.68,z,.12,2.92,1.61);
       for(let k=0;k<11;k++)add(k===0?'rust':'dark',s*20.82,.51+k*.232,z,.2,.119,1.69,0,0,s*.24);
       add('rust',s*20.91,1.73,z+t*.876,.36,3.46,.135);
       add('trim',s*20.74,3.22,z,.04,.075,1.33);
     }
     // ramp from the outer cross aisle
     const a=Math.atan(.42);
     // A thin slab carries the deck. Upright blocks fill the wedge, so nothing leans into the cross aisle.
     add('dark',xm,2.10-.29*cos(a),t*(25-.29*sin(a)),WIDE-.006,.5,10.846,t*a);
     for(let j=0;j<9;j++){const h=(9-j)*.42-.08;add('dark',xm,h/2,t*(20.72+j*.97),WIDE-.01,h,.968)}
     for(let j=0;j<20;j++){
       let z=20+(j+.5)*.5,y=(30-z)*.42;
       // Cleats stand proud of the tread plate and catch the lamps edge on.
       for(const l of [-1,0,1])add(j%5===2?'rust':'steel',xm+l*(col-.05),y+.006,z*t,col-.24,.03,.056,t*a);
       for(const l of [-1,1])add('paint',xm+l*(WIDE/2-.24),y+.015,z*t,.135,.052,.54,t*a);
     }
     for(let j=0;j<3;j++)for(let k=-1;k<=1;k++){
       const z=20+(j+.5)*10/3;
       add('deck',xm+k*col,(30-z)*.42-.054,z*t,col-.008,.1,3.606,t*a,0,0,cube,.62+.3*r());
     }
     kerb(s,t,20.05,29.7,2.15,a);
     // Welded stiffeners and a kerb close the open flank of the ramp.
     for(let j=0;j<7;j++){
       const z=21.2+j*1.24,h=(30-z)*.42-.07;
       if(h<.2)continue;
       add('steel',s*20.955,h/2,z*t,.10,h,.085);add('dark',s*20.98,h*.5,(z+.62)*t,.045,h*.62,.86);
       add('trim',s*20.915,.09,z*t,.06,.16,.24);
     }
     add('steel',s*20.95,2.02,24.95*t,.13,.17,10.7,t*a);
     add('rust',s*20.93,.055,25*t,.11,.11,9.7);
   }
   for(let i=-5;i<5;i++){
     const z=4*i+2;if(abs(z)<4)continue;
     for(let k=-1;k<=1;k++){
       if(k*s<1){add('deck',x+k*3,4.05,z,2.987,.3,3.988);continue}
       // The strip along the wall: full width only where a passage leads through it.
       const t=Math.sign(z),lo=abs(z)-2,hi=abs(z)+2;
       for(const [a,b,out] of [[4,12.8,EDGE],[12.8,19.2,30],[19.2,20,EDGE]]){const p=Math.max(a,lo),q=Math.min(b,hi);if(q-p<.05)continue;add('deck',s*(27.006+out)/2,4.05,t*(p+q)/2,out-27.006,.3,q-p-.012);if(out===EDGE)kerb(s,t,p,q,4.2,0)}
     }
     add(chevron,s*20.839,4.013,z,.038,.173,1.883);
     if(!track(abs(z)))for(const h of [4.63,4.99])pipe('rust',s*21.14,h,z,.045,3.81,.045,PI/2);

   }
 }
 const sleeve=new T.CylinderGeometry(1,1,1,8);
 const hex=new T.CylinderGeometry(1,1,1,6);
 function hose(knots,width,id,count){
    const path=new T.CatmullRomCurve3(knots.map(a=>new V(...a)));
    let p=path.getPoint(0);
    for(let k=1;k<=count;k++){
      const q=path.getPoint(k/count),v=q.clone().sub(p),t=v.length(),o=p.clone().lerp(q,.5);
      const angle=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),v.normalize()),'YXZ');
      add(id,o.x,o.y,o.z,width,t+.032,width,angle.x,angle.y,angle.z,sleeve);
      if(k===2||k===count-1||k%9===0)add('steel',o.x,o.y,o.z,width*1.24,width*1.52,width*1.24,angle.x,angle.y,angle.z,sleeve);
      p=q
    }
 }
// Bent braces, broken conduit and fragments from failed die-cast parts.
 // Scatter clusters around local impacts. The center of the drive lane stays clear.
 const shards=new T.BufferGeometry(),trianglePoints=[];
 const PROFILE=[[-.54,-.23],[-.21,-.44],[.41,-.14],[.31,.35],[-.33,.31]];
 for(let j=0;j<5;j++){
   const k=(j+1)%5,[x,z]=PROFILE[j],[u,v]=PROFILE[k];
   const a=[x,0,z],b=[u,0,v],c=[x*.79,.29+.32*sin(j*4),z*.82],d=[u*.79,.29+.32*sin(k*4),v*.82];
   trianglePoints.push(...a,...c,...b,...b,...c,...d,...c,-.04,.91,.093,...d)
 }
 shards.setAttribute('position',new T.Float32BufferAttribute(trianglePoints,3));
 shards.computeVertexNormals();
 const mapCoords=[];
 for(let k=0;k<trianglePoints.length;k+=3)mapCoords.push(trianglePoints[k]+.5,trianglePoints[k+2]+.5);
 shards.setAttribute('uv',new T.Float32BufferAttribute(mapCoords,2));
 const slag=aged.steel.clone();slag.color.set(0x625650);slag.roughness=.93;slag.metalness=.31;
 const glass=m.trim.clone();glass.color.set(0x91bac8);glass.roughness=.21;glass.metalness=.81;
 const brass=m.trim.clone();brass.color.set(0xbf8e57);brass.roughness=.62;
 const shadow=new T.MeshBasicMaterial({map:spot(),color:0,transparent:true,opacity:.68,depthWrite:false});
 for(const [X,Z,n] of [[4.62,9.63,64],[-5.92,11.09,63],[-7.5,-5.6,32],[3.96,-9.19,29],[13.72,-13.05,68],[-14,12.83,57],[-20.1,25.31,38],[17.59,-25.4,57],[29.4,2.45,40],[-32,-2.2,40],[1.61,22.14,24],[3.22,-23.16,36]]){
   face(m.soot,X,.019,Z,3.81,3.71,-PI/2,dice()*(PI*2));
   face(shadow,X,.021,Z,2.65,2.22,-PI/2,dice()*(PI*2));
   for(let j=0;j<n;j++){
      const a=dice()*(PI*2),l=(j%3===0?1.15:1.91)*dice()**1.5,x=X+cos(a)*l,z=Z+sin(a)*l;
      const w=(.049+dice()**2*.39)*(1-l*.33),d=w*(.35+dice()*.82),h=clampRock(w*(.13+dice()*.38));
      const y=floor(x,z)+.009;
      if(y>.25)continue;
      add(j%11?slag:glass,x,y,z,w,h,d,0,dice()*(PI*2),0,shards,.45+dice()*.87);
      if(w>.124)face(shadow,x,y+.003,z,w*1.5,d*1.75,-PI/2,a)
   }
   for(let j=0;j<6;j++){
      let x=X+dice()*.93-.45,z=Z+dice()*.96-.48;
      let angle=dice()*PI;
      add(j%3?'rust':'steel',x,.102,z,.29+dice()*.61,.04,.09,dice()*.18,angle,dice()*.38);
      if(j%2===0)add('dark',x,.162,z,.46,.04,.079,-.23,angle,.34)
   }
 }
 // Small debris only where the floor is flat and open.
 function clampRock(h){return min(.16,h)}
 for(let [x,z] of [[2.94,9.21],[-5.18,10.44],[11.85,-6.05],[-4.16,23.16],[-.63,11.58],[-31.76,-2.12],[31.11,2.3]]){
   for(let i=0;i<15;i++){
     const a=6.28*dice(),w=.14+dice()**1.2*1.4,b=dice()*PI;
     let px=x+cos(a)*w,pz=z+sin(a)*w;
     add(i%4===0?'rust':brass,px,.018,pz,.016,.071,.016,PI/2,b,0,hex);
     add(brass,px+.026*sin(b),.018,pz+.026*cos(b),.019,.014,.019,PI/2,b,0,hex)
   }
 }
 // From a disconnected coupler, the flex snakes along the floor, exposing
 // crushed copper at the separated ends where the insulation was torn.
 for(let [x,z,s] of [[5.39,8.15,1],[-5.4,9.2,-1],[-8.04,-9.81,-1]]){
   let tip=[x-.823*s,.133,z+1.28];
   hose([[x,.071,z],[x-.41*s,.076,z+.34],[x-1.23*s,.093,z+.81],tip],.047,'black',19);
   add('steel',tip[0],tip[1],tip[2],.074,.195,.074,PI/2,s*.62,0,sleeve);
   for(let j=0;j<6;j++)hose([tip,[tip[0]+s*.18,.15,tip[2]+.091],[tip[0]+s*(dice()*.39+.14),.024+dice()*.11,tip[2]+.17+dice()*.39]],.012,j%2?'rust':'paint',4)
 }
 for(let j=0;j<238;j++){
   let x=(r()-.5)*45,z=(r()-.5)*51;
   if(abs(x)<6&&r()<.81)continue;
   const k=.018+.154*r()**2;
   add(j%7?slag:glass,x,floor(x,z)+.014,z,k*2,k*.64,.83*k,0,r()*PI,.012,shards)
 }


 // One of the upper lanes is shut. The leaves were hit so hard that they no longer meet.
 for(const side of [1]){
   const lane=-16*side,bent=.05*side;
   for(const j of [-1,1]){
     const x=side*30.2,at=(id,y,z,w,h,d,lean=0)=>add(id,x+side*(y-5.9)*bent*j*.6,y,lane+j*z,w,h,d,lean+j*.035,j*side*.05,bent*j);
     at('black',5.9,1.66,.2,3.5,3.2);
     for(let i=0;i<3;i++){
       const y=4.86+i*1.12;at('dark',y,1.66,.3,1.08,3.16);at('steel',y,1.62,.35,.84,2.74);at('dark',y,1.62,.38,.6,2.5);
       at('black',y,3.0,.4,1.06,.22);at('trim',y,3.0,.43,.36,.18);at('rust',y,.13,.45,1.08,.2);
       for(const k of [-1,1])at('trim',y+.3*k,.36,.44,.08,.08)
     }
     at('black',5.9,3.3,.52,3.5,.22);at(chevron,5.86,2.3,.42,.2,1.1)
   }
 }
 const court=new T.Group();court.name='Yard / plates';scene.add(court);
 for(let {geo,mat,sector,arr} of batches.values()){
   const obj=new T.InstancedMesh(share(geo),mat,arr.length);
   arr.forEach(([a,t],i)=>{obj.setMatrixAt(i,a);if(t!==1)obj.setColorAt(i,new T.Color(t,t,t))});
   obj.castShadow=geo===cube&&mat.isMeshStandardMaterial&&mat!==aged.deck;obj.receiveShadow=mat.isMeshStandardMaterial;obj.userData.staticBatch=true;obj.matrixAutoUpdate=false;court.add(obj);
   if((geo===cube||geo===cyl)&&Object.values(aged).includes(mat))obj.userData.mass=geo===cyl?'plain':mat===aged.deck?'deck':'lip'
 }

 return t=>{lava.uniforms.t.value=t}
}

// Shared with the horizontal capsule test. Initial takeup, powered travel,
// then a short damped rebound as the doors seat on their stops.
export function aperture(gate,t){
 const a=t-gate.t;
 if(gate.open)return 3.81*T.MathUtils.smootherstep(a,.067,.973);
 return 3.81*(1-T.MathUtils.smoothstep(a,0,.538))+
   (a>.538?.042*sin((a-.538)*PI/.14)**2*max(0,1-(a-.538)/.14):0)
}
