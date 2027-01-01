// Living surfaces shared by every creature. One periodic height set is projected from the bind
// pose, so folds, fibres and grain stay glued to the tissue while the joints move.
// Channels: R skin folds, G muscle fibre running along V, B bone and horn grain, A slow moisture.
import * as T from 'three';
import {relief} from 'surfaces';

let shared;
export function tissue(){
 if(shared)return shared;
 const n=512,out=new Uint8Array(n*n*4),{floor,abs,min,max,sqrt}=Math;
 const table=new Float32Array(65536);let seed=71993;
 for(let i=0;i<65536;i++)table[i]=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
 const at=(x,y,s)=>table[(Math.imul(x,1619)+Math.imul(y,31337)+Math.imul(s,6971))&65535];
 const step=(a,b,x)=>{x=(x-a)/(b-a);x=x<0?0:x>1?1:x;return x*x*(3-2*x)};
 // Value noise with kx by ky cells per tile.
 function noise(u,v,kx,ky,s){
   const x=u*kx,y=v*ky,i=floor(x),j=floor(y);let f=x-i,g=y-j;f*=f*(3-2*f);g*=g*(3-2*g);
   const a=(i%kx+kx)%kx,b=(a+1)%kx,c=(j%ky+ky)%ky,d=(c+1)%ky;
   return (at(a,c,s)*(1-f)+at(b,c,s)*f)*(1-g)+(at(a,d,s)*(1-f)+at(b,d,s)*f)*g
 }
 // Distance from the border between two neighbouring cells: zero in the crease.
 function crease(u,v,k,s){
   const x=u*k,y=v*k,i=floor(x),j=floor(y);let one=9,two=9;
   for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){
     const p=((i+a)%k+k)%k,q=((j+b)%k+k)%k,dx=i+a+at(p,q,s)-x,dy=j+b+at(q,p,s+7)-y,d=dx*dx+dy*dy;
     if(d<one){two=one;one=d}else if(d<two)two=d
   }
   return sqrt(two)-sqrt(one)
 }
 for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k+=4){
   const u=x/n,v=y/n,w1=noise(u,v,5,5,1)-.5,w2=noise(u,v,13,13,2)-.5;
   const U=u+.05*w1+.014*w2,W=v+.05*(noise(u,v,5,5,3)-.5);
   const fold=step(0,.34,crease(U,W*1,15,4)),scale=step(0,.42,crease(u+.01*w2,v,47,5));
   const skin=.50*fold+.24*scale+.26*noise(u,v,29,29,6);
   const r1=1-abs(2*noise(U+.045*w1,v,30,3,8)-1),r2=1-abs(2*noise(U+.03*w2,v,71,7,9)-1);
   const strand=.60*r1*r1+.40*r2,tear=step(.70,.80,noise(U,W,11,15,10));
   const grain=noise(u+.02*w1,v,58,5,11),crack=step(.0,.045,abs(noise(U,W,8,5,12)-.5)),pit=step(.20,.34,noise(u,v,61,61,13));
   const mineral=(.34*grain+.30*noise(u,v,17,17,14)+.36)*(.45+.55*crack)*(.62+.38*pit);
   out[k]=255*skin;out[k+1]=255*min(1,strand*(1-.55*tear)+.04);out[k+2]=255*min(1,mineral*1.12);
   out[k+3]=255*(.5*noise(u,v,4,4,15)+.3*noise(u,v,9,9,16)+.2*noise(u,v,23,23,17))
 }
 const t=new T.DataTexture(out,n,n);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
 t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
 return shared={value:t}
}
const project=`
uniform sampler2D tissueSet;
vec4 tissueAt(vec3 p,vec3 n){
 vec3 w=pow(abs(n)+.001,vec3(5.));w/=w.x+w.y+w.z;
 return texture2D(tissueSet,p.zy)*w.x+texture2D(tissueSet,p.xz)*w.y+texture2D(tissueSet,p.xy)*w.z;
}
`;
// The same set, and how each channel rises along the three axes. Read from the set itself: a slope taken
// from the screen is one value for every block of four pixels, and wet skin turns into little tiles.
export const form=project+`
vec4 tissueForm(vec3 p,vec3 n,out vec3 X,out vec3 Y,out vec3 Z){
 vec3 w=pow(abs(n)+.001,vec3(5.));w/=w.x+w.y+w.z;
 float e=max(.003,.6*length(fwidth(p)));vec2 u=vec2(e,0.),v=vec2(0.,e);
 vec4 a=texture2D(tissueSet,p.zy),b=texture2D(tissueSet,p.xz),c=texture2D(tissueSet,p.xy);
 X=((texture2D(tissueSet,p.xz+u)-b).rgb*w.y+(texture2D(tissueSet,p.xy+u)-c).rgb*w.z)/e;
 Y=((texture2D(tissueSet,p.zy+v)-a).rgb*w.x+(texture2D(tissueSet,p.xy+v)-c).rgb*w.z)/e;
 Z=((texture2D(tissueSet,p.zy+u)-a).rgb*w.x+(texture2D(tissueSet,p.xz+v)-b).rgb*w.y)/e;
 return a*w.x+b*w.y+c*w.z;
}
`;
// Dead meat is dull. What shines on it is a broken film: specks and short runs that stand in the hollows, never
// one long gleam, which is what rubber does. `a` and `b` are two sizes of noise, `low` is 1 at the bottom of a fold.
export const film=`
float filmOf(vec3 a,vec3 b,float low){return smoothstep(.60,.74,.46*a.b+.54*b.r+.20*low)*smoothstep(.34,.56,a.g*.6+b.g*.4);}
// Old blood, bruises and dirt lie over it in patches of their own, whatever the shape underneath.
vec3 foul(vec3 c,vec3 a,vec3 b){
 float grey=dot(c,vec3(.45,.40,.15)),rot=smoothstep(.44,.62,a.r*.7+b.b*.3),bruise=smoothstep(.50,.66,a.b*.65+b.g*.35);
 c=mix(c,vec3(grey)*vec3(1.05,.80,.66),.30);
 c=mix(c,c*vec3(.34,.40,.46),bruise*.75);
 return mix(c,c*vec3(.20,.17,.15)+vec3(.0022,.0012,.0008),rot*.85)*(.50+1.0*b.r);
}
`;
// Creatures read bone, metal and tissue from the quarters of their atlas.
const quarters=`vec2 quarter=step(.5,vMapUv);
   float mineral=quarter.x,forged=(1.-quarter.x)*quarter.y,living=(1.-quarter.x)*(1.-quarter.y),soak=.86;`;
// Call last, after the species has painted its own wounds. `rest` names its bind space varying.
export function flay(shader,rest,matter=quarters){
 shader.uniforms.tissueSet=tissue();
 shader.vertexShader='varying vec3 restN;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrestN=normal;');
 shader.fragmentShader='varying vec3 restN;\n'+relief+form+shader.fragmentShader
  .replace('#include <roughnessmap_fragment>',`
   vec3 riseX,riseY,riseZ,restQ=${rest}*3.1;
   vec4 tissueH=tissueForm(restQ,normalize(restN),riseX,riseY,riseZ);
   ${matter}
   float raw=living*smoothstep(.24,.62,(diffuseColor.r-diffuseColor.g)/(diffuseColor.r+.012));
   float slime=living*smoothstep(.36,.60,tissueH.a+.20*raw);
   // Dry hide cracks into scales, hide that stays wet swells and closes over them.
   float soft=smoothstep(.40,.60,tissueH.a),hideH=mix(tissueH.r,.60+.34*(tissueH.r-.5)+.22*(tissueH.g-.5),soft);
   float sculpt=mix(mix(hideH,tissueH.g,raw),tissueH.b,mineral+forged);
   float hollow=1.-smoothstep(.14,.66,sculpt);
   vec3 share=vec3(mix(1.,.34,soft)*(1.-raw),.22*soft*(1.-raw)+raw,0.)*(1.-mineral-forged)+vec3(0.,0.,mineral+forged);
   vec3 climb=vec3(dot(riseX,share),dot(riseY,share),dot(riseZ,share));
   // Blood and lymph pool in the folds, bone keeps old stains in its pits.
   diffuseColor.rgb*=mix(vec3(1.14),mix(vec3(.40,.27,.27),vec3(.50,.41,.34),mineral),hollow*(1.-.6*forged));
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,.17+.26*sculpt,slime*soak);
   roughnessFactor=clamp(roughnessFactor+mineral*(.10-.30*hollow),.12,1.);
  `)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   normal=reliefAlong(normal,-vViewPosition,vec2(dot(climb,dFdx(restQ)),dot(climb,dFdy(restQ)))*mix(mix(.0040,.0052,raw),mix(.0034,.0007,forged),mineral+forged)
     *(1.-smoothstep(7.,19.,length(vViewPosition))),faceDirection);
  `)
  .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
   material.specularColor=max(material.specularColor,vec3(.04+.040*slime*soak));
  `)
  .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   float buried=smoothstep(.0,.05,dot(vColor.rgb,vec3(.333)))*mix(1.,.34,hollow);
   reflectedLight.indirectSpecular*=buried;reflectedLight.directSpecular*=mix(.45,1.,buried);
   // Haze behind the body separates its outline from a dark hall.
   // It widens and firms up with distance where no lamp reaches: a threat across the arena must read before it closes in.
   float away=smoothstep(5.,14.,length(vViewPosition))*step(.5,soak)
     *(1.-smoothstep(.004,.045,dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.333))));
   float outline=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),mix(3.5,1.7,away));
   reflectedLight.indirectDiffuse+=vec3(.030,.036,.044)*outline*(.4+.6*max(0.,normal.y))*(1.+5.*away)
     +(diffuseColor.rgb+.035)*vec3(.150,.166,.190)*away;
  `)
}
// Organs burn beneath a wet membrane: strands cross the light and the rim closes over it.
export function kindle(shader,rest,scale){
 shader.uniforms.tissueSet=tissue();
 shader.vertexShader='varying vec3 restN,organN,organV;\n'+shader.vertexShader
  .replace('#include <begin_vertex>','#include <begin_vertex>\nrestN=normal;organN=transformedNormal;')
  .replace('#include <project_vertex>','#include <project_vertex>\norganV=-mvPosition.xyz;');
 shader.fragmentShader='varying vec3 restN,organN,organV;\n'+project+shader.fragmentShader
  .replace('#include <alphamap_fragment>',`
   vec3 oN=normalize(organN),oV=normalize(organV),oR=normalize(restN);
   float square=abs(dot(oN,oV));
   vec4 film=tissueAt(${rest}*${scale.toFixed(1)},oR);
   vec4 deep=tissueAt((${rest}-oR*.022/(.35+square))*${(scale*.62).toFixed(1)}+.31,oR);
   float strand=smoothstep(.30,.62,film.g),ember=smoothstep(.28,.74,.55*deep.r+.6*deep.a);
   diffuseColor.rgb*=mix(vec3(.13,.05,.05),vec3(1.),smoothstep(.06,.62,square))*mix(.34,1.22,ember)*mix(.36,1.12,strand);
   diffuseColor.rgb+=vec3(.36,.30,.27)*pow(max(0.,dot(oN,normalize(oV+vec3(-.35,.78,.42)))),42.);
   #include <alphamap_fragment>
  `)
}
