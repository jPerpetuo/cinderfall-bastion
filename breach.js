// Where the horde comes in. The air tears like hide: ribs push out of the crack and pry it open,
// sinew stretches across and snaps, and the body walks up a throat of meat until it is through.
// Then the ribs shut behind it. One clock drives the wound, the light, the blood and the body.
import * as T from 'three';
import {device} from 'device';
import {floor} from 'terrain';
import {RAIN} from 'passage';
import {film} from 'hide';
const V=T.Vector3,{PI,min,max,sin,cos,exp}=Math;
// Half width, half height and centre of the wound in metres. The body starts `deep` behind it and
// stops `gap` in front. `walk` holds the seconds when it starts to move and when it is free.
export const GATE={
 reaper:{w:1.28,h:1.92,y:1.42,gap:1.35,deep:2.7,walk:[.95,2.45]},
 hound:{w:1.30,h:1.36,y:.84,gap:1.9,deep:2.5,walk:[.95,1.85],rush:true},
 weaver:{w:1.72,h:1.50,y:.92,gap:1.8,deep:2.7,walk:[.95,2.35]},
 seer:{w:1.55,h:1.85,y:4.55,gap:1.6,deep:2.6,walk:[.95,2.35]},
 titan:{w:2.35,h:3.15,y:2.42,gap:2.3,deep:3.9,walk:[1.25,3.65]},
 // The way on: no more than a man needs.
 way:{w:1.12,h:1.50,y:1.46,gap:0,deep:2,walk:[1.25,3.65]}
};
const SHUT=.85,ease=(a,b,x)=>{x=min(1,max(0,(x-a)/(b-a)));return x*x*x*(x*(x*6-15)+10)};
// Metres from the plane of the wound. Most of them reach the mouth, wait a breath and step out.
export function emerge(k,t,gap){
 const [a,b]=k.walk,u=(t-a)/(b-a);
 return k.rush?-k.deep+(k.deep+gap)*ease(-.25,1.05,u):-k.deep+(k.deep+.12)*ease(-.12,.60,u)+(gap-.12)*ease(.50,1.04,u)
}

// The outline, shared by the wound and by whatever is still behind it. Straight breaks, no curves:
// it has to look broken open. v runs from -1 at the foot to 1 at the top.
export const TEAR=`
 float tearSaw(float x){return abs(fract(x)-.5)*4.-1.;}
 float tearMid(float v,float seed){return .13*tearSaw(v*.83+seed)+.06*tearSaw(v*2.3+seed*1.7);}
 float tearWidth(float v,float side,vec4 tear,float grow){
   float e=min(1.,abs(v)/max(grow,.02)),s=tear.w+side*.37;
   float body=pow(1.-pow(e,1.95),.86);
   return tear.x*tear.z*body*(1.04+.22*tearSaw(v*1.7+s*3.)+.13*tearSaw(v*4.3+s*5.)+.05*tearSaw(v*10.7+s*9.))+.014*(1.-e);
 }`;
// The same outline for the hands: where the edge is on one side, in metres from the middle, at height v.
const saw=x=>Math.abs(x-Math.floor(x)-.5)*4-1;
export function edgeAt({tear:{x,z,w}},side,v){
 const e=min(1,Math.abs(v)),s=w+side*.37;
 return (.13*saw(v*.83+w)+.06*saw(v*2.3+w*1.7))*x*min(1,z*3+.35)+side*(x*z*Math.pow(1-Math.pow(e,1.95),.86)*(1.04+.22*saw(v*1.7+s*3)+.13*saw(v*4.3+s*5)+.05*saw(v*10.7+s*9))+.014*(1-e))
}
const NOISE=`
 float h1(float x){return fract(sin(x*127.1)*43758.5453);}
 float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}`;
// Turn a material into one of the solid parts. `shape` gives the point and the side it faces.
function flesh(mat,shape,[skin,swell],uniforms,name){
 mat.transparent=true;mat.depthWrite=true;mat.side=T.DoubleSide;mat.forceSinglePass=true;
 mat.customProgramCacheKey=()=>'breach-v3-'+name;
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader='uniform vec4 tear;uniform float grow,time,spread,torn;varying vec3 meat;varying vec4 part;\n'+TEAR+NOISE+shape+'\n'+shader.vertexShader
     .replace('#include <beginnormal_vertex>','vec3 objectNormal,place;part=vec4(0.);form(place,objectNormal);meat=place;')
     .replace('#include <begin_vertex>','vec3 transformed=place;');
   shader.fragmentShader='uniform sampler2D field;uniform vec4 tear;uniform float beat,time;varying vec3 meat;varying vec4 part;\n'+NOISE+film+`
     vec3 grainAt(vec3 m){return texture2D(field,m.xy*.43+m.z*.31+tear.w).rgb;}
     vec3 fineAt(vec3 m){return texture2D(field,m.yx*1.35+m.z*.8+tear.w*2.).rgb;}
     vec3 tinyAt(vec3 m){return texture2D(field,m.xy*4.7+m.z*vec2(3.1,-2.6)).rgb;}
     float swell(vec3 m,vec4 q){vec3 grain=grainAt(m),fine=fineAt(m),tiny=tinyAt(m);return ${swell}+.0075*tiny.g+.004*tiny.b;}
     // The height is asked for beside the pixel, never read off the screen: that gives four pixels one slope.
     vec3 dent(vec3 at,vec3 n){
       vec3 sx=dFdx(at),sy=dFdy(at),r1=cross(sy,n),r2=cross(n,sx),x=dFdx(meat),y=dFdy(meat);float det=dot(sx,r1),h=swell(meat,part);
       float k=max(1.,.006/max(length(x),1e-6)),l=max(1.,.006/max(length(y),1e-6));
       return normalize(abs(det)*n-sign(det)*((swell(meat+x*k,part+dFdx(part)*k)-h)/k*r1+(swell(meat+y*l,part+dFdy(part)*l)-h)/l*r2));
     }\n`+shader.fragmentShader
     .replace('#include <color_fragment>',`#include <color_fragment>
       vec3 grain=grainAt(meat),fine=fineAt(meat),tiny=tinyAt(meat);
       float wet=0.,lit=0.;
       ${skin}`)
     .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
       float moist=wet*filmOf(fine,tiny,1.-tiny.r);roughnessFactor=mix(mix(.86,.70,wet),.28,moist);`)
     .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=mix(.40,1.,moist);')
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
       normal*=dot(normal,vViewPosition)<0.?-1.:1.;normal=dent(-vViewPosition,normal);`)
     .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=vec3(.80,.036,.010)*lit;')
 };
 return mat
}
// A strip of quads: `along` steps by `around` steps, as [0..1, 0..1] in x and y.
function strip(along,around,halves=1){
 const at=[],index=[];
 for(let h=0;h<halves;h++){
   const base=at.length/3;
   for(let i=0;i<=along;i++)for(let j=0;j<=around;j++)at.push(i/along,j/around,h);
   for(let i=0;i<along;i++)for(let j=0;j<around;j++){const a=base+i*(around+1)+j,b=a+around+1;index.push(a,b,a+1,b,b+1,a+1)}
 }
 const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(at.length),3));g.setIndex(index);g.instanceCount=1;return g
}

export function makeBreach(scene,m,clock,{roll:R,fling,plume,burst,splat,density}){
 const lean=device.handheld,RIBS=7,CORDS=lean?12:22;
 // Torn edge: a bead of meat, then rags bent back from the hole.
 const edgeGeo=strip(lean?72:144,lean?7:11);
 const ribGeo=strip(lean?9:16,lean?6:9),bone=new Float32Array(RIBS*2*4);
 for(let i=0;i<RIBS*2;i++){
   const k=i>>1,v=-.70+1.46*(k+.5)/RIBS;
   bone.set([i%2?1:-1,v+.05*sin(i*7.3),(.74+.22*sin(i*4.1+1))*(1-.42*v*v),i*1.7],i*4)
 }
 ribGeo.setAttribute('bone',new T.InstancedBufferAttribute(bone,4));ribGeo.instanceCount=RIBS*2;
 const cordGeo=strip(lean?6:9,lean?4:6,2),cord=new Float32Array(CORDS*4);
 for(let i=0;i<CORDS;i++){
   const v=-.86+1.74*(i+.5)/CORDS,h=x=>{x=sin(x*91.7)*4375.85;return x-Math.floor(x)};
   cord.set([v+.16*(h(i+1)-.5),v+.34*(h(i+31)-.5),Math.abs(v)>.74&&i%3===0?3:.16+.66*h(i+57),i+h(i+77)],i*4)
 }
 cordGeo.setAttribute('cord',new T.InstancedBufferAttribute(cord,4));cordGeo.instanceCount=CORDS;
 const sheet=new T.PlaneGeometry(2,2);

 const EDGE=`
   vec3 rim(float u,float j){
     float phi=6.2831853*u,v=-cos(phi)*grow,side=sin(phi)>=0.?1.:-1.,w=tearWidth(v,side,tear,grow);
     vec3 e=vec3(tearMid(v,tear.w)*tear.x*min(1.,tear.z*3.+.35)+side*w,v*tear.y,0.);
     vec2 o=normalize(vec2(side*(.22+w/tear.x),v*1.05));
     float rag=n1(v*17.+side*9.+tear.w*7.),fork=n1(v*41.+side*5.+tear.w*3.),r=(.022+.034*rag)*tear.x*(.4+.6*tear.z);
     if(j<.5){float a=mix(-1.9,1.8,j*2.);return e+vec3(o*r*(1.-cos(a)),r*1.25*sin(a));}
     float k=j*2.-1.,len=(.06+.40*rag*rag+.13*fork)*tear.x*(.25+.75*tear.z);
     // The rags are pulled back by whatever is on the other side.
     return e+vec3(o*(r*1.23+len*k),r*1.2-len*(.15*k+.75*k*k))+vec3(0.,-.10*len*k*k,.05*len*k*sin(time*2.3+v*9.+side));
   }
   void form(out vec3 p,out vec3 n){
     float u=position.x,j=position.y;p=rim(u,j);
     vec3 a=rim(u+.003,j)-rim(u-.003,j),b=rim(u,min(1.,j+.04))-rim(u,max(0.,j-.04));
     n=cross(a,b);n/=max(length(n),1e-7);part=vec4(j,-cos(6.2831853*u),sin(6.2831853*u),0.);
   }`;
 // Each skin comes with its height.
 const EDGESKIN=[`
   float k=part.x*2.-1.,shred=n1(part.y*64.+sign(part.z)*7.+tear.w*5.)*.7+fine.g*.7;
   if(k>.02+shred*1.05)discard;
   float thin=smoothstep(0.,.8,k);
   diffuseColor.rgb=mix(vec3(.088,.021,.016),vec3(.020,.011,.010),smoothstep(.26,.62,grain.r+.35*thin));
   diffuseColor.rgb=foul(diffuseColor.rgb*1.6,fine,tiny);
   wet=.80-.5*thin;
   lit=(1.-smoothstep(.0,.30,part.x))*.16*beat*smoothstep(.45,.75,fine.b+.15*beat);`,'.026*fine.g+.034*grain.b+.006*n1(q.y*190.+q.x*9.)'];
 const RIB=`
   attribute vec4 bone;
   void form(out vec3 p,out vec3 n){
     float t=position.x,ring=6.2831853*position.y,side=bone.x,v=bone.y*min(1.,grow*1.1),open=tear.z;
     float w=tearWidth(v,side,tear,grow),pry=clamp(open*1.08,0.,1.)+.03*sin(time*3.1+bone.w)*open;
     // Closed they hook through the crack like fingers. Open they stand around it like a trap.
     float a0=mix(1.95,.62,pry)+.16*sin(bone.w*2.3),bend=mix(1.65,1.42,pry),len=bone.z*tear.x*spread;
     float a=a0+bend*t;
     vec3 at=vec3(tearMid(v,tear.w)*tear.x+side*(w+.02+.10*tear.x*pry),v*tear.y,-.13*tear.x*pry-.02);
     at+=vec3(side*len/bend*(sin(a)-sin(a0)),len*t*(.42*bone.y+.10*sin(bone.w*5.)),len/bend*(cos(a0)-cos(a)));
     vec3 out_=vec3(side*sin(a),0.,-cos(a)),up=vec3(0.,1.,0.);
     float r=.058*tear.x*pow(max(0.,1.-t),.62)*(1.+.10*sin(t*9.+bone.w*3.)*(1.-t)+.55*exp(-t*9.))*min(1.,spread*2.);
     vec3 round_=out_*cos(ring)*.78+up*sin(ring)*1.28;
     p=at+round_*r;n=normalize(out_*cos(ring)/.78+up*sin(ring)/1.28);part=vec4(t,bone.w,cos(ring),sin(ring));
   }`;
 const RIBSKIN=[`
   float gore=smoothstep(.95,.05,part.x+.55*(grain.r-.5)+.35*(fine.g-.5)),crack=1.-smoothstep(.0,.09,abs(fine.r-.5));
   // Old bone: grooves along it, stained brown from the root, dry. Shreds of meat still cling to it.
   float groove=.5*n1(part.z*3.1+part.y*9.+.8*grain.b)+.5*n1(part.w*3.1+part.y*5.+.8*grain.r),shred=smoothstep(.50,.62,.55*n1(part.x*13.+part.y*5.+2.*grain.g)+.45*fine.b);
   vec3 ivory=mix(vec3(.205,.165,.115),vec3(.050,.034,.023),smoothstep(.30,.72,grain.g*.6+groove*.4));
   ivory*=mix(1.,.45,smoothstep(.85,.15,part.x))*(.60+.75*fine.g)*(1.-.65*crack);
   diffuseColor.rgb=mix(ivory,foul(vec3(.085,.020,.015),fine,tiny),max(gore*.94,shred*.8*(1.-part.x)));
   wet=.08+.60*gore;`,'.012*fine.r-.012*(1.-smoothstep(.0,.09,abs(fine.r-.5)))+.010*n1(q.z*3.1+q.y*9.+.8*grain.b)+.010*n1(q.w*3.1+q.y*5.+.8*grain.r)'];
 const CORD=`
   attribute vec4 cord;
   vec3 rope(float s,float side,float cut){
     float v0=cord.x*min(1.,grow*1.08),v1=cord.y*min(1.,grow*1.08);
     vec3 a=vec3(tearMid(v0,tear.w)*tear.x-tearWidth(v0,-1.,tear,grow)-.02,v0*tear.y,0.),b=vec3(tearMid(v1,tear.w)*tear.x+tearWidth(v1,1.,tear,grow)+.02,v1*tear.y,0.);
     float m=mix(s,1.-(1.-s)*(.30+.25*h1(cord.w)),cut),wide=length(b-a),free=1.-s;
     vec3 p=mix(a,b,.5+.5*side*m);
     p.y-=(1.-m*m)*wide*(.05+.10*h1(cord.w+3.))*(1.-cut)+free*free*cut*wide*(.10+.24*h1(cord.w+9.));
     p.x+=side*free*cut*.05*wide*sin(time*(3.+2.*h1(cord.w))+cord.w);
     p.z+=.03+(h1(cord.w+5.)-.5)*.16*tear.x*(1.-m*m)+free*cut*.07*wide*sin(time*2.7+cord.w*3.);
     return p;
   }
   void form(out vec3 p,out vec3 n){
     float s=position.x,side=position.z*2.-1.,ring=6.2831853*position.y,cut=smoothstep(cord.z,cord.z+.10,torn);
     p=rope(s,side,cut);
     vec3 d=rope(min(1.,s+.05),side,cut)-rope(max(0.,s-.05),side,cut);d=normalize(d+vec3(1e-5,0.,0.));
     vec3 x=normalize(cross(d,vec3(.13,.21,1.))),y=cross(d,x);
     float pull=clamp(tear.z,0.,1.),r=(.006+.019*pow(h1(cord.w+1.),2.))*tear.x*(mix(1.,.34+.66*s*s,pull*(1.-cut))+.9*pow(s,9.));
     r*=mix(1.,smoothstep(-.02,.30,s)*(1.+.8*exp(-pow((s-.22)*9.,2.))),cut)*min(1.,grow*3.);
     n=x*cos(ring)+y*sin(ring);p+=n*r;part=vec4(s,cord.w,cut,cos(ring));
   }`;
 const CORDSKIN=[`
   // Fibres run the length of it. Across it they would be the stripes of a sweet.
   float strand=n1(part.w*5.+part.y*31.+part.x*1.7+.9*grain.b);
   diffuseColor.rgb=mix(vec3(.22,.105,.080),vec3(.060,.012,.010),smoothstep(.25,.70,strand*.6+grain.r*.6));
   diffuseColor.rgb=foul(diffuseColor.rgb,fine,tiny);
   wet=.90;lit=.018*beat;`,'.007*n1(q.w*5.+q.y*31.+q.x*1.7+.9*grain.b)+.005*fine.g'];

 const VERT=`
   uniform vec4 tear;varying vec2 p;varying vec3 eye;
   void main(){
     p=position.xy*tear.xy*vec2(SPAN);
     eye=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,LAYER,1.);
   }`;
 const vert=(span,layer)=>VERT.replace('SPAN',span).replace('LAYER',layer);
 // The throat is drawn on the plane of the wound. Each ray is followed into a tube that sinks and
 // turns, with rings of muscle that travel outward and push the body along.
 const THROAT=TEAR+RAIN+`
   uniform sampler2D field;uniform samplerCube place;uniform vec4 tear,there;uniform vec3 lo,hi;uniform float grow,time,beat,glass;varying vec2 p;varying vec3 eye;
   vec3 swing(vec3 v){return vec3(there.y*v.x+there.x*v.z,v.y,there.y*v.z-there.x*v.x);}
   void main(){
     float v=p.y/tear.y;if(abs(v)>grow)discard;
     float x=p.x-tearMid(v,tear.w)*tear.x*min(1.,tear.z*3.+.35),edge=tearWidth(v,x<0.?-1.:1.,tear,grow)-abs(x);
     if(edge<0.)discard;
     vec3 ray=normalize(vec3(p,-.06)-eye);float into=max(.07,abs(ray.z));
     vec2 axes=vec2(tear.x*(.42+.86*tear.z),tear.y*1.10),q=vec2(x,p.y)/axes,d=ray.xy/axes/into;
     float a=max(1e-4,dot(d,d)),depth=0.;vec2 hit=q;
     for(int i=0;i<3;i++){
       vec2 o=q-vec2(.10*sin(depth*.55+tear.w),.055*depth)*min(1.,depth*.5);o*=min(1.,.96/max(.01,length(o)));
       float b=dot(o,d);depth=min(9.,(-b+sqrt(max(0.,b*b-a*(dot(o,o)-1.))))/a);hit=o+d*depth;
     }
     float ring=atan(hit.y,hit.x);
     vec3 slow=textureLod(field,vec2(ring*.3183,depth*.21-time*.030+tear.w),.5+depth*.4).rgb;
     vec3 fine=textureLod(field,vec2(ring*.9549+slow.r*.35,depth*.83-time*.055),.5+depth*.6).rgb;
     // Fibres run down the throat. Rings of muscle cross them, thick here and gone there.
     vec3 cord=textureLod(field,vec2(ring*2.2282+slow.g*.5,depth*.11+slow.b*.12-time*.012),.6+depth*.5).rgb;
     float fibre=pow(1.-abs(2.*cord.g-1.),2.2),wave=depth*4.1+time*1.9+slow.r*11.+1.6*sin(ring*2.+slow.g*7.);
     float amp=smoothstep(.30,.62,slow.b+.25*fine.r-.05),fold=mix(.42,.5+.5*sin(wave),amp),slope=cos(wave)*amp;
     float gate=exp(-depth*1.05),dusk=exp(-depth*.45),body=(.25+.95*fibre)*(.35+.9*fine.g)*(.40+.75*fold);
     vec3 c=mix(vec3(.0065,.0022,.0020),vec3(.150,.034,.025),body)*(.50*gate*(.55+.6*max(0.,slope))+.055*dusk);
     c=mix(c,vec3(.030,.006,.005)*gate*.5,smoothstep(.56,.72,fine.b)*.7);
     // Wet light catches the front of a fold where a fibre crosses it.
     c+=vec3(.34,.29,.27)*pow(max(0.,.35*slope+.75*fibre*fine.g+.15),9.)*gate*.8;
     // Something burns far down. It shows through the thin parts and beats.
     float thin=pow(1.-fold,2.)*smoothstep(.42,.72,slow.g+.25*fine.b)*(.3+.7*cord.r);
     c+=vec3(.78,.055,.014)*(thin*.34*exp(-abs(depth-2.9)*.9)+.13*fibre*fine.r*exp(-abs(depth-6.)*.6))*(.25+.85*beat);
     c*=smoothstep(-.03,.34*tear.x,edge+.12*(fine.g-.5));
     // A way out: past a lip of meat the next place stands there, seen from where one will step in.
     if(glass>0.){
       // Every direction of it was taken, so there is no border to run into from the side. The room is
       // a box around that point: the ray is followed to its walls, and the view shifts with the eye.
       vec3 way=ray;way.xy+=(fine.rg-.5)*.10*(1.-smoothstep(.0,.5*tear.x,edge));
       vec3 at=swing(eye-vec3(0.,there.z,0.)),to=swing(way),rate=1./(abs(to)+1e-4)*sign(to+1e-6),reach=max((lo-at)*rate,(hi-at)*rate);
       vec3 far=textureCube(place,at+to*min(reach.x,min(reach.y,reach.z))).rgb*(.62+.18*smoothstep(.9,.2,abs(eye.z)));
       if(there.w>0.)far+=vec3(.050,.058,.066)*there.w*streaks(normalize(to),time);
       // A narrow gap has a narrow lip, or nothing of the other side would show.
       float slit=min(1.,.12+tear.z*1.25),lip=smoothstep(.05*slit,.30*tear.x*slit,edge+slit*(.22*tear.x*(slow.g-.5)+.10*(fine.r-.5)))*glass;
       c=mix(c,far+vec3(.002,.0025,.003),lip);
     }
     gl_FragColor=vec4(c,1.);
   }`;
 // The air around the wound goes dark and splits along fine veins.
 const BRUISE=TEAR+`
   uniform sampler2D field;uniform vec4 tear;uniform float grow,time,beat,spread;varying vec2 p;varying vec3 eye;
   void main(){
     float v=p.y/tear.y,e=clamp(v,-grow,grow),x=p.x-tearMid(e,tear.w)*tear.x,w=tearWidth(e,x<0.?-1.:1.,tear,grow);
     float off=length(vec2(max(0.,abs(x)-w),(v-e)*tear.y))/tear.x;
     vec2 st=p*.17+tear.w;vec3 a=texture2D(field,st).rgb,b=texture2D(field,st*2.7+a.xy*.25).rgb;
     float reach=.10+.74*spread,fall=1.-smoothstep(0.,reach,off+.30*(a.r-.5)+.12*(b.g-.5));
     float vein=pow(max(0.,1.-abs(2.*b.r-1.)),22.)+.8*pow(max(0.,1.-abs(2.*a.g-1.)),40.);
     float smear=fall*fall*(.45+.5*a.b),dark=clamp(smear*1.25+vein*fall*.95,0.,.96);
     vec3 c=vec3(.0055,.0008,.0008)*dark+vec3(.55,.022,.006)*vein*fall*fall*(.10+.9*beat);
     vec2 rim=1.-smoothstep(vec2(.80),vec2(1.),abs(p)/(tear.xy*vec2(2.15,1.30)));
     float k=rim.x*rim.y*spread;gl_FragColor=vec4(c*k,dark*k);
   }`;

 const gates=[];
 // The last one never closes by itself: it is the rift of the match.
 for(let i=0;i<7;i++){
   const root=new T.Group(),tear=new T.Vector4(1,1,0,0),mouth=new T.Vector4();
   const u={tear:{value:tear},grow:{value:0},spread:{value:0},torn:{value:0},beat:{value:0},time:clock,field:{value:m.field},place:{value:null},there:{value:new T.Vector4(0,1,0,0)},lo:{value:new V(-9,-2,-9)},hi:{value:new V(9,6,9)},glass:{value:0}};
   const std=(shape,skin,name)=>flesh(new T.MeshStandardMaterial({color:0xffffff,roughness:.62,metalness:0}),shape,skin,u,name);
   const bruise=new T.Mesh(sheet,new T.ShaderMaterial({transparent:true,depthWrite:false,premultipliedAlpha:true,side:T.DoubleSide,forceSinglePass:true,uniforms:u,vertexShader:vert('2.15,1.30','-.16'),fragmentShader:BRUISE}));
   const throat=new T.Mesh(sheet,new T.ShaderMaterial({transparent:true,depthWrite:true,side:T.DoubleSide,forceSinglePass:true,uniforms:u,vertexShader:vert('1.55,1.02','-.06'),fragmentShader:THROAT}));
   const parts=[bruise,throat,new T.Mesh(edgeGeo,std(EDGE,EDGESKIN,'edge')),new T.Mesh(ribGeo,std(RIB,RIBSKIN,'rib')),new T.Mesh(cordGeo,std(CORD,CORDSKIN,'cord'))];
   // Whoever takes a picture of the place leaves the whole wound out by this name.
   root.name='Breach';parts.forEach((o,k)=>{o.name='Breach / '+['bruise','throat','edge','ribs','sinew'][k];o.frustumCulled=false;o.renderOrder=k?1:0;o.castShadow=o.receiveShadow=false;root.add(o)});
   root.visible=false;scene.add(root);
   gates.push({root,u,tear,mouth,at:new V(),way:new V(),spec:GATE.reaper,gap:1,age:99,shut:99,body:-9,live:false,ripped:false,snaps:0,owed:0,drip:0,power:0})
 }
 let next=0;const light={power:0,point:new V()},p=new V(),q=new V();
 // `p` is where the body will stand, `yaw` where it looks. The wound opens `gap` metres behind it.
 function open(at,yaw,kind,gap,hold=false){
   let g=gates[6];if(!hold)for(let i=0;i<6;i++){g=gates[next++%6];if(!g.live)break}
   g.hold=hold;g.wide=g.give=1;const k=g.spec=GATE[kind]||GATE.reaper;
   g.gap=gap??k.gap;g.way.set(sin(yaw),0,cos(yaw));g.at.copy(at).addScaledVector(g.way,-g.gap);
   g.base=floor(g.at.x,g.at.z,at.y+.3);g.foot=at.y;
   g.mouth.set(g.at.x,g.foot+(kind==='seer'?k.y-2.5:k.y),g.at.z,yaw);
   g.root.position.set(g.mouth.x,g.mouth.y,g.mouth.z);g.root.rotation.y=yaw;g.root.visible=true;
   g.tear.set(k.w,k.h,.02,R()*7);g.age=0;g.shut=99;g.body=-9;g.live=true;g.ripped=g.quiet=false;g.snaps=0;g.owed=g.drip=0;g.u.glass.value=g.u.torn.value=g.u.grow.value=g.u.spread.value=0;
   // The way on has no ribs: nothing forces it open but the hands.
   g.root.children[3].visible=kind!=='way';g.root.updateMatrixWorld(true);return g
 }
 // Close at once, wherever the clock stands.
 function shut(g){if(g.live&&g.shut>90)g.shut=g.age}
 const across=(g,v,x)=>p.set(g.mouth.x+cos(g.mouth.w)*x,g.mouth.y+v*g.spec.h,g.mouth.z-sin(g.mouth.w)*x);
 // A quiet one closes behind the back of whoever came through. Nothing of it may fly past his eyes.
 function spill(g,n,speed,size){
   if(g.quiet)return;
   for(let i=0;i<n;i++){
     const v=-.75+1.6*R(),x=(R()<.5?-1:1)*g.spec.w*g.tear.z*Math.pow(max(0,1-v*v),.6)*(.75+.3*R());across(g,v,x);
     if(p.y<g.base)continue;
     const out=speed*(.2+R()),side=(R()-.5)*speed*.7;
     fling(p,g.way.x*out+g.way.z*side,.6*speed*(R()-.25),g.way.z*out-g.way.x*side,size*(.4+1.3*R()*R()),.7+.7*R(),g.base+.01)
   }
 }
 function tick(dt){
   light.power=0;
   for(const g of gates){
     if(!g.live)continue;
     const k=g.spec,t=g.age+=dt,start=k.walk[0],u=g.u,thick=density();
     if(g.shut>90&&!g.hold&&t>k.walk[1]+.02)g.shut=t;
     const down=min(1,max(0,(t-g.shut)/SHUT));
     if(down>=1){g.live=false;g.root.visible=false;spill(g,14*thick,2.4,.022);continue}
     // The crack runs first. Then the ribs find it and pry, in two heaves.
     const crack=ease(-.05,start*.52,t),pry=.05*ease(.05,start*.4,t)+.42*ease(start*.42,start*.78,t)+.53*ease(start*.76,start*1.32,t);
     const close=1-ease(0,.86,down)**1.4;
     g.tear.z=max(.004,pry*close*g.wide*(1+.018*sin(t*5.3)));u.grow.value=crack*(1-.92*ease(.72,1,down));
     u.spread.value=ease(start*.16,start*.72,t)*(1-ease(.70,1,down));u.torn.value=max(u.torn.value,pry*g.give);
     const pulse=max(0,sin(t*7.1))**6,rip=exp(-Math.abs(t-start*.62)*7),through=exp(-((g.body-.1)**2)*3);
     u.beat.value=min(1.4,.30*pulse+.75*rip+.55*through)*close;
     // Blood: a thin line down the crack, a sheet when it gives way, and what the body drags out.
     g.owed+=dt*thick*(16+150*exp(-Math.abs(t-start*.70)*8)+(g.body>-.6&&g.body<g.gap?120*through+26:0)+(down>0?30:0));
     const n=Math.floor(g.owed);g.owed-=n;if(n)spill(g,n,1.1+2.8*(rip+through),.019);
     if(!g.ripped&&t>start*.66){
       g.ripped=true;p.set(g.at.x,g.base+.05,g.at.z).addScaledVector(g.way,.25);splat(p,.42*k.w);
       across(g,-.1,0);burst(p,'flesh',10,g.way);plume(p,'gore',.7*k.w)
     }
     if(g.body>.25&&!g.snaps){g.snaps=1;p.set(g.at.x,g.base+.05,g.at.z).addScaledVector(g.way,.55*g.gap+.3);splat(p,.50*k.w,g.way);plume(p,'dust',.8*k.w)}
     const power=(.22*crack+.75*g.tear.z+.9*rip+.35*through)*close*close*(.86+.14*sin(t*31)*sin(t*17))*k.w;
     if(!g.hold&&power>light.power){light.power=power;light.point.set(g.mouth.x,max(g.foot+2.3,g.mouth.y+.35*k.h),g.mouth.z).addScaledVector(g.way,-.7)}
   }
 }
 function clear(){for(const g of gates){g.live=false;g.root.visible=false;g.body=-9}light.power=0}
 return {open,shut,tick,clear,light,gates}
}
