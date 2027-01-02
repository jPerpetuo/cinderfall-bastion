// The workshop of the closed rooms: surfaces made from photographs, small pieces from Poly Haven, marks
// left by people and creatures, cables, pipes, flesh. rooms.js decides where everything goes.
import * as T from 'three';
import {stock} from 'stock';
import {bytes} from 'packed';
import {relief,micro} from 'surfaces';
import {chamfer,spot} from 'terrain';
const V=T.Vector3,{PI,min,max,abs,sin,cos,floor,hypot,round}=Math;

// Pictures come as WebP, half the size of anything else the browser reads by itself.
export async function pictures(){
 const out={};
 await Promise.all(Object.entries(stock.tex).flatMap(([name,t])=>{
   out[name]={metal:t.metal};
   return ['c','n'].map(async kind=>{
     const bitmap=await createImageBitmap(new Blob([bytes(t[kind])],{type:'image/webp'}),{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
     const tex=new T.Texture(bitmap);tex.flipY=false;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;
     tex.wrapS=tex.wrapT=name==='marks'?T.ClampToEdgeWrapping:T.RepeatWrapping;if(kind==='c')tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;out[name][kind]=tex;t[kind]=null
   })
 }));
 return out
}

// The grain everything gets when one stands close to it. Made once.
let grain_=null;
const grain=()=>{if(!grain_){const {n,N}=micro();grain_=new T.DataTexture(N,n,n,T.RGBAFormat);grain_.wrapS=grain_.wrapT=T.RepeatWrapping;grain_.magFilter=T.LinearFilter;grain_.minFilter=T.LinearMipmapLinearFilter;grain_.generateMipmaps=true;grain_.anisotropy=4;grain_.needsUpdate=true}return grain_};

// World noise lays dirt over everything, so no two metres of a wall look alike and no object looks new.
// The colour of a copy carries three numbers: shade, height of its floor over 8, and blood.
// Everything a material differs in is a uniform. A driver needs more than a second for one of these programs, so
// forty pictures share the same few: flat on the world or wrapped round a piece, with or without an older coat.
//
// `lay` says how a flat picture is laid, so that it never turns into wallpaper.
//   'free'       no courses or joints in it. Three-cornered fields of the wall each show another part of it.
//   [nx,ny,x,y]  so many tiles to a picture, the first joint at x, y. Every tile is another one of the picture.
//                With nx=0 a whole course is moved along instead: brick.
// `even` takes the large light and dark out of a picture. What is left is its grain; the stains come from the world.
// `under` is what shows where the first coat came off: a picture, its span, its tint and how much is gone.
// `painted` is for a mesh of its own instead of copies: the three numbers then sit in its corners.
const LOOK=`
     vec2 dice(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
     // One look at the picture. Its large stains are measured where nothing small is left of it, and taken out.
     void glance(vec2 at,vec2 dx,vec2 dy,float mirror,float weight,inout vec3 tone,inout vec3 slope){
       vec3 c=textureGrad(map,at,dx,dy).rgb,n=textureGrad(normalMap,at,dx,dy).xyz;n.x=.5+(n.x-.5)*mirror;
       if(dialB.w>.01){vec3 wide=textureLod(map,at,5.6).rgb,whole=textureLod(map,at,12.).rgb;c*=mix(vec3(1.),whole/max(wide,vec3(.004)),dialB.w);}
       tone+=c*weight;slope+=n*weight;
     }\n`;
const uni=(...v)=>({value:v.length===3?new V(...v):new T.Vector4(...v)});
export function surface(m,pics,name,{box=false,span=1,tint=0xffffff,grime=1,wet=0,fade=.35,gloss=1,glow=false,metal=1,lift=1,gain=1,under=null,lay=null,even=0,fine=1,painted=false}={}){
 const p=pics[name],mat=new T.MeshStandardMaterial({map:p.c,normalMap:p.n,color:tint,metalness:p.metal*metal,roughness:gloss,vertexColors:painted});
 mat.name='Photo / '+name;
 const old=under&&{gone:.5,low:.25,fade:.35,gain:1,...under},shade=old&&new T.Color(old.tint??0xffffff).multiplyScalar(old.gain);
 const dials={dialA:uni(span,grime,wet,fade),dialB:uni(lift,gain,fine,even),laid:uni(...(Array.isArray(lay)?lay:[0,0,0,0])),laidHow:{value:Array.isArray(lay)?2:lay?1:0},grimeField:{value:m.field},grainMap:{value:grain()}};
 if(old)Object.assign(dials,{oldMap:{value:pics[old.name].c},oldSlope:{value:pics[old.name].n},oldA:uni(old.span,1.06-.62*old.gone-.42,old.low,old.fade),oldTone:uni(shade.r,shade.g,shade.b)});
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,dials);
   const vary='varying vec3 vAt,vFace;varying vec2 vFlat;varying float vGlow;uniform vec4 dialA,dialB;\n';
   shader.vertexShader=vary+(box?'attribute vec3 inset;\n':'')+(glow?'attribute float glow;\n':'')+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     mat4 unit=modelMatrix;
     #ifdef USE_INSTANCING
       unit=modelMatrix*instanceMatrix;
       ${box?chamfer(false):''}
     #endif
     vAt=(unit*vec4(transformed,1.)).xyz;mat3 un=mat3(unit);vFace=normalize(un*(normal/vec3(dot(un[0],un[0]),dot(un[1],un[1]),dot(un[2],un[2]))));vGlow=${glow?'glow':'0.'};
     vec3 way=abs(vFace);
     vFlat=way.y>.7?vAt.xz:(way.x>way.z?vAt.zy:vAt.xy);
     ${box?'vMapUv=vNormalMapUv=vFlat/dialA.x;':''}`);
   shader.fragmentShader=vary+'uniform sampler2D grimeField,grainMap;uniform vec4 laid;uniform int laidHow;\n'+(old?'uniform sampler2D oldMap,oldSlope;uniform vec4 oldA;uniform vec3 oldTone;\n':'')+shader.fragmentShader
    .replace('#include <clipping_planes_pars_fragment>',`#include <clipping_planes_pars_fragment>
${box?LOOK:''}`)
    .replace('#include <map_fragment>',`
     vec3 broad=texture2D(grimeField,vFlat*.061+.13).rgb,fine=texture2D(grimeField,vFlat*.43+broad.rg*.08).rgb,tone=vec3(0.),pic=vec3(0.);
     ${box?`{
       // Up to three looks at the picture, each moved and some of them mirrored. Most surfaces need one.
       vec2 uv=vMapUv,dx=dFdx(uv),dy=dFdy(uv),p0=vec2(0.),p1=p0,p2=p0;vec3 w=vec3(1.,0.,0.),turn=vec3(1.);
       if(laidHow==1){
         // Three fields meet in every point. One of them wins almost everywhere, and the noise frays the border.
         vec2 s=mat2(1.,0.,-.57735,1.15470)*(uv*1.55),id=floor(s),f=fract(s);float c=1.-f.x-f.y;
         w=c>0.?vec3(c,f.y,f.x):vec3(-c,1.-f.y,1.-f.x);vec2 a=c>0.?id:id+1.,b=c>0.?id+vec2(0.,1.):id+vec2(1.,0.),d=c>0.?id+vec2(1.,0.):id+vec2(0.,1.);
         w=max(w+(vec3(fine.r,fine.b,broad.b)-.5)*.9,.001);w*=w;w*=w;w*=w;w/=w.x+w.y+w.z;w*=step(.02,w);w/=w.x+w.y+w.z;
         p0=dice(a+7.);p1=dice(b+7.);p2=dice(d+7.);turn=sign(vec3(p0.x,p1.x,p2.x)-.4999);p0*=9.7;p1*=9.7;p2*=9.7;
       }else if(laidHow==2){
         vec2 n=max(laid.xy,1.),cell=floor((uv-laid.zw)*n);if(laid.x<.5)cell.x=0.;vec2 h=dice(cell+19.);
         p0=laid.x<.5?vec2(h.x,floor(h.y*n.y)/n.y):floor(h*n)/n;
       }
       vec2 m=vec2(turn.x,1.);glance(uv*m+p0,dx*m,dy*m,turn.x,w.x,tone,pic);
       if(w.y>0.){m.x=turn.y;glance(uv*m+p1,dx*m,dy*m,turn.y,w.y,tone,pic);}
       if(w.z>0.){m.x=turn.z;glance(uv*m+p2,dx*m,dy*m,turn.z,w.z,tone,pic);}
     }`:'tone=texture2D(map,vMapUv).rgb;pic=texture2D(normalMap,vNormalMapUv).xyz;'}
     pic.xy=(pic.xy*2.-1.)*dialB.x;diffuseColor.rgb*=tone;
     float stand=length(vViewPosition),close=(1.-smoothstep(3.,11.,stand))*dialB.z;
     vec3 grit=close>.004?texture2D(grainMap,${box?'vFlat.yx*1.82':'vMapUv*3.1'}).xyz:vec3(.5);grit.xy=(grit.xy*2.-1.)*close;grit.z=(grit.z-.5)*close;
     float bare=0.,wallFoot=0.;
     #ifdef USE_COLOR
       wallFoot=vColor.g*8.;
     #endif
     ${old?`{
       // The broken edge follows three sizes of noise. Low on the wall more of it is gone.
       vec2 st=vFlat/oldA.x;float grain=texture2D(grimeField,vFlat*1.9+.37).b,wall=1.-smoothstep(.35,.8,abs(vFace.y));
       float m=broad.r*.58+fine.g*.30+grain*.12+oldA.z*wall*(1.-smoothstep(.0,2.2,vAt.y-wallFoot))-oldA.y;
       float soft=fwidth(m);bare=smoothstep(-soft,.014+soft,m);float lip=smoothstep(-.05,0.,m)*(1.-bare),deep=bare*(1.-smoothstep(.0,.07,m));
       vec3 raw=texture2D(oldMap,st).rgb,cut=texture2D(oldSlope,st).xyz;cut.xy=(cut.xy*2.-1.)*1.25;
       float grey0=dot(raw,vec3(.3,.55,.15));raw=mix(raw,vec3(grey0),oldA.w)*oldTone;
       vec2 tilt=vec2(dFdx(m),dFdy(m));tilt=length(tilt)>1e-7?normalize(tilt):vec2(0.);
       diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.35*lip),raw*(1.-.62*deep),bare);pic=mix(pic,cut,bare);pic.xy+=tilt*(.42*lip-.5*deep)*(1.-smoothstep(.02,.09,soft));
     }`:''}
     pic.xy+=grit.xy;diffuseColor.rgb*=1.+1.15*grit.z;`)
    .replace('#include <color_fragment>',`
     vec3 told=vec3(1.,0.,0.);
     #ifdef USE_COLOR
       told=vColor.rgb;
     #endif
     vec3 dial=${glow?'vec3(.8,0.,0.)':'told'};
     float level=vFace.y,tread=smoothstep(.72,.95,level),side=1.-smoothstep(.35,.8,abs(level));
     float base=dial.g*8.,run=texture2D(grimeField,vec2(vFlat.x*.31+broad.b*.03,vFlat.y*.031+.4)).g;
     float foot=side*(1.-smoothstep(0.,1.25,vAt.y-base+(fine.r-.5)*1.1));
     float dirt=clamp(dialA.y*(.74*smoothstep(.47,.68,run)*smoothstep(.36,.58,broad.g*.7+fine.b*.3)*side+.72*foot+.66*smoothstep(.47,.64,broad.r*.62+fine.g*.38)),0.,.93);
     float grey=dot(diffuseColor.rgb,vec3(.3,.55,.15));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey)*vec3(1.03,1.,.95),dialA.w)*dial.r*mix(.66,1.26,broad.g)*dialB.y;
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.25,.19,.15)+vec3(.0060,.0043,.0032)*fine.b,dirt);
     // Old blood sinks in from the largest stains outward.
     float soak=dial.b>.001?smoothstep(1.02-dial.b*.62,1.20-dial.b*.62,broad.b*.62+fine.r*.38+.22):0.;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.0040,.0030)*(.35+1.1*fine.g),soak*.94);
     // Water stays in the hollows. Around it the floor is only damp.
     float damp=dialA.z*tread*smoothstep(.47,.60,broad.b*.66+fine.r*.24+pic.z*.10),film=dialA.z*tread*smoothstep(.605,.625,broad.b*.70+fine.r*.20+pic.z*.10);
     diffuseColor.rgb*=1.-.26*damp-.30*film;`)
    .replace('#include <roughnessmap_fragment>',`float roughnessFactor=clamp(roughness*(.38+.72*pic.z)+.22*dirt-.10*damp-.35*grit.z,.20,1.);
     roughnessFactor=mix(roughnessFactor,.23+.22*fine.b,soak*.85);roughnessFactor=mix(roughnessFactor,.17+.10*fine.g,film);`)
    .replace('#include <metalnessmap_fragment>','float metalnessFactor=metalness*(1.-.85*dirt)*(1.-soak)*(1.-film)*(1.-bare);')
    .replace('#include <normal_fragment_maps>',`vec3 carved=vec3(pic.xy*(1.-.85*film)*(1.-.4*soak),0.);carved.z=sqrt(max(.04,1.-dot(carved.xy,carved.xy)));
     normal=normalize(tbn*carved);
     // A slope finer than a pixel would sparkle. It counts as roughness instead.
     {vec3 du=dFdx(normal),dv=dFdy(normal);roughnessFactor=sqrt(min(1.,roughnessFactor*roughnessFactor+min(.20,.4*(dot(du,du)+dot(dv,dv)))));}`)
    .replace('#include <emissivemap_fragment>',glow?`#include <emissivemap_fragment>
     if(vGlow>.5){totalEmissiveRadiance+=told*(.55+.45*pic.z);diffuseColor.rgb=vec3(.02);}`:'#include <emissivemap_fragment>');
 };
 mat.customProgramCacheKey=()=>'photo-v4'+[box,glow,!!old].join();
 return mat
}

export function piece(name){
 const g=stock.geo[name],raw=bytes(g.data).slice().buffer,{v,i}=g,q=new Uint16Array(raw,0,v*3),t=new Uint16Array(raw,v*6,v*2),idx=new Uint16Array(raw,v*10,i),n=new Int8Array(raw,v*10+i*2,v*3),glow=new Uint8Array(raw,v*13+i*2,v);
 const pos=new Float32Array(v*3),uv=new Float32Array(v*2);
 for(let k=0;k<v;k++){for(let j=0;j<3;j++)pos[k*3+j]=q[k*3+j]*g.s+g.lo[j];for(let j=0;j<2;j++)uv[k*2+j]=t[k*2+j]*g.us[j]+g.u0[j]}
 const out=new T.BufferGeometry();
 out.setAttribute('position',new T.BufferAttribute(pos,3));out.setAttribute('normal',new T.BufferAttribute(n,3,true));out.setAttribute('uv',new T.BufferAttribute(uv,2));out.setAttribute('glow',new T.BufferAttribute(glow,1));
 out.setIndex(new T.BufferAttribute(idx,1));out.computeBoundingSphere();return {geometry:out,mat:g.mat,size:g.size}
}

// Sixteen marks on one sheet. The colour of a copy carries which one, its strength and its shade.
export const MARK={pool:0,spill:1,drag:2,crawl:3,wall:4,spray:5,hands:6,steps:7,shots:8,craters:9,blast:10,claws:11,rage:12,scorch:13,grime:14,brick:15};
export function markMaterial(pics){
 const p=pics.marks,mat=new T.MeshStandardMaterial({map:p.c,normalMap:p.n,transparent:true,depthWrite:false,metalness:0,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 mat.name='Marks';
 mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec2 vShade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     float id=floor(instanceColor.r*16.+.5),row=floor(id/4.);
     vMapUv=vNormalMapUv=(vec2(id-row*4.,3.-row)+.006+uv*.988)*.25;vShade=instanceColor.gb;`);
   shader.fragmentShader='varying vec2 vShade;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`vec4 ink=texture2D(map,vMapUv);vec3 pic=texture2D(normalMap,vNormalMapUv).xyz;pic.xy=pic.xy*2.-1.;
     diffuseColor.rgb*=ink.rgb*vShade.y;diffuseColor.a*=smoothstep(0.,1.,ink.a*(.35+.65*vShade.x)*1.05)*min(1.,vShade.x*1.6);if(diffuseColor.a<.012)discard;`)
    .replace('#include <color_fragment>','')
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(pic.z,.12,1.);')
    .replace('#include <normal_fragment_maps>','vec3 carved=vec3(pic.xy,0.);carved.z=sqrt(max(.04,1.-dot(carved.xy,carved.xy)));normal=normalize(tbn*carved);')
 };
 mat.customProgramCacheKey=()=>'marks-v1';return mat
}
// Soft darkness where two surfaces meet, and below whatever stands on a floor.
export function shadeMaterial(){
 const c=document.createElement('canvas');c.width=128;c.height=128;const x=c.getContext('2d'),g=x.createLinearGradient(0,128,0,0);
 for(const [t,a] of [[0,.86],[.12,.60],[.34,.27],[.65,.07],[1,0]])g.addColorStop(t,'rgba(0,0,0,'+a+')');x.fillStyle=g;x.fillRect(0,0,128,128);
 return {edge:new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
   blob:new T.MeshBasicMaterial({map:spot(),color:0,transparent:true,opacity:.92,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})}
}
// Rubber, vinyl and cloth: one plain colour, grain from the shared noise and folds from the shape itself.
export function plain(m,color,rough,{metal=0,bump=.002,scale=1,name='Plain',paint=false}={}){
 const mat=new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,side:T.DoubleSide,vertexColors:paint});mat.name=name;
 mat.onBeforeCompile=shader=>{
   shader.uniforms.grimeField={value:m.field};shader.uniforms.weave={value:new T.Vector2(1.7*scale,bump)};
   shader.vertexShader='varying vec3 vAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;\n#ifdef USE_INSTANCING\nvAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#endif');
   shader.fragmentShader='varying vec3 vAt;uniform sampler2D grimeField;uniform vec2 weave;\n'+relief+shader.fragmentShader
    .replace('#include <map_fragment>',`vec2 flat_=vAt.xz+vAt.y*vec2(.7,.9);vec3 broad=texture2D(grimeField,flat_*.21).rgb,fine=texture2D(grimeField,flat_*weave.x).rgb;
     diffuseColor.rgb*=.45+.75*broad.g+.35*(fine.r-.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.020,.015,.011),.75*smoothstep(.50,.66,broad.r*.6+fine.b*.4));`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(roughness+.35*(fine.g-.5)+.2*smoothstep(.5,.66,broad.r),.12,1.);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nnormal=reliefNormal(normal,-vViewPosition,fine.g*weave.y*(1.-smoothstep(5.,14.,length(vViewPosition))),faceDirection);`)
 };
 mat.customProgramCacheKey=()=>'plain-v2';return mat
}

export function noise3(seed){
 const t=new Float32Array(4096);let s=seed|0;for(let i=0;i<4096;i++)t[i]=(s=Math.imul(s,1664525)+1013904223|0,(s>>>0)/4294967296);
 const at=(x,y,z)=>t[(Math.imul(x,1619)+Math.imul(y,31337)+Math.imul(z,6971))&4095],e=v=>v*v*(3-2*v),mix=(a,b,k)=>a+(b-a)*k;
 const one=(x,y,z)=>{const i=floor(x),j=floor(y),k=floor(z),u=e(x-i),v=e(y-j),w=e(z-k);return mix(mix(mix(at(i,j,k),at(i+1,j,k),u),mix(at(i,j+1,k),at(i+1,j+1,k),u),v),mix(mix(at(i,j,k+1),at(i+1,j,k+1),u),mix(at(i,j+1,k+1),at(i+1,j+1,k+1),u),v),w)};
 one.fbm=(x,y,z)=>.55*one(x,y,z)+.29*one(x*2.1+3,y*2.1,z*2.1)+.16*one(x*4.3,y*4.3+7,z*4.3);
 one.cord=(x,y,z)=>1-abs(2*one.fbm(x,y,z)-1);return one
}
// A tube along a path. `width` gives the radius at each point from 0 to 1.
export function tube(points,width,steps=24,sides=7,paint=null){
 const curve=new T.CatmullRomCurve3(points.map(p=>p.isVector3?p:new V(...p)),false,'catmullrom',.5),p=[],n=[],u=[],c=[],iron=[],idx=[];
 const frames=curve.computeFrenetFrames(steps,false),at=new V(),out=new V(),long=curve.getLength();
 for(let i=0;i<=steps;i++){
   const t=i/steps,r=typeof width==='function'?width(t):width;curve.getPointAt(t,at);
   for(let k=0;k<=sides;k++){
     const a=k/sides*2*PI;out.copy(frames.normals[i]).multiplyScalar(cos(a)).addScaledVector(frames.binormals[i],sin(a));
     p.push(at.x+out.x*r,at.y+out.y*r,at.z+out.z*r);n.push(out.x,out.y,out.z);u.push(k/sides*2*PI*r,t*long);if(paint)c.push(...paint(t,k/sides)),iron.push(0)
   }
   if(i)for(let k=0;k<sides;k++){const a=(i-1)*(sides+1)+k,b=a+sides+1;idx.push(a,a+1,b,b,a+1,b+1)}
 }
 return pack(p,n,u,idx,c,iron)
}
export function pack(p,n,u,idx,c=[],iron=[]){
 if(p.some(v=>v!==v))throw Error('Shape without a place');
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));if(u.length)g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
 if(c.length){g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setAttribute('iron',new T.Float32BufferAttribute(iron,1))}
 g.setIndex(idx);if(n)g.setAttribute('normal',new T.Float32BufferAttribute(n,3));else g.computeVertexNormals();return g
}
export function weld(list){
 if(list.length===1)return list[0];
 let v=0,i=0;for(const g of list){v+=g.attributes.position.count;i+=g.index.count}
 const out=new T.BufferGeometry(),idx=new Uint32Array(i);
 for(const [name,a] of Object.entries(list[0].attributes)){if(list.some(g=>!g.attributes[name]))continue;const all=new Float32Array(v*a.itemSize);let at=0;for(const g of list){all.set(g.attributes[name].array,at);at+=g.attributes[name].array.length}out.setAttribute(name,new T.BufferAttribute(all,a.itemSize))}
 let a=0,b=0;for(const g of list){const s=g.index.array;for(let k=0;k<s.length;k++)idx[b+k]=s[k]+a;b+=s.length;a+=g.attributes.position.count}
 out.setIndex(new T.BufferAttribute(idx,1));return out
}
// A living sheet over a flat surface. Where `depth` falls below zero it sinks into what is behind it,
// so its border follows the noise and never shows a cut edge.
export function sheet(origin,across,up,wide,high,step,depth,tone){
 const nu=max(2,round(wide/step)),nv=max(2,round(high/step)),out=new V().crossVectors(across,up).normalize(),p=[],u=[],c=[],iron=[],idx=[],live=[];
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
   const a=i/nu*wide,b=j/nv*high,d=max(-.12,depth(a,b));live.push(d>-.1);
   p.push(origin.x+across.x*a+up.x*b+out.x*d,origin.y+across.y*a+up.y*b+out.y*d,origin.z+across.z*a+up.z*b+out.z*d);u.push(a,b);c.push(...tone(a,b,d));iron.push(0)
 }
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,d=a+nu+1,e=d+1;if(live[a]||live[b]||live[d]||live[e])idx.push(a,b,d,b,e,d)}
 return pack(p,null,u,idx,c,iron)
}
// A body in a bag: head, shoulders and feet push the vinyl up between them.
export function bag(open,shape){
 const p=[],u=[],idx=[],ns=44,na=22;
 for(let i=0;i<=ns;i++){
   const s=i/ns,end=Math.pow(max(0,1-Math.pow(abs(2*s-1),7)),.5),bump=(a,w)=>Math.exp(-(((s-a)/w)**2));
   const w=end*(.17+.10*bump(.08,.07)+.17*bump(.26,.12)+.13*bump(.50,.16)+.06*bump(.93,.06)),h=end*(.10+.12*bump(.08,.07)+.13*bump(.28,.14)+.09*bump(.50,.16)+.05*bump(.74,.13)+.13*bump(.94,.045));
   for(let k=0;k<=na;k++){
     const a=k/na*2*PI,c=cos(a),q=sin(a),fold=.016*(shape.fbm(s*9,c*2.2+4,q*2.2)-.5)*2+.012*sin(s*46+3*shape(s*5,c*2,1))*max(0,1-abs(q));
     const slit=open&&s>.12&&s<.52?Math.exp(-(((a-PI/2)/.42)**2))*Math.sin(PI*(s-.12)/.40):0;
     p.push(c*(w+fold)*(1+.10*slit)+(slit*.06*Math.sign(c||1)),max(.004,(q<0?q*.12:q)*h*(1-.72*slit)+.05+fold*.8+(q>0?.04*Math.sin(s*31)*.12:0)),(s-.5)*1.98);u.push(k/na,s*2)
   }
   if(i)for(let k=0;k<na;k++){const a=(i-1)*(na+1)+k,b=a+na+1;idx.push(a,b,a+1,b,b+1,a+1)}
 }
 return pack(p,null,u,idx)
}
